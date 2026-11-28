// Final delivery, cross-platform and restartable: bundle once, render the composition muted in
// segments (finished segments are kept and skipped when re-run — delete out/seg after a source
// edit), join them, lay the voice-over in at its offset, then master the audio to -14 LUFS.
// QA gate (scripts/qa-gate.mjs): before the first segment, the scene + clean-video gate runs on the preview twin of
// the composition (<Name>Final → <Name>Preview, or --qa-comp); a FAIL or an unreviewed CHECK stops here. After the
// join, the delivered file is scanned for hard glitches. Pass the film's planned cuts with --cuts.
//   node scripts/render-final.mjs --comp=<id> --out=out/film.mp4 [--vo=public/audio/vo.mp3 --offset=0.4]
//                                 [--bed=public/audio/ambience.wav] [--range=a-b] [--hd] [--props=props.json]
//                                 [--cuts=s,s,…] [--qa-comp=<PreviewId>] [--no-qa] [--force-qa]
//                                 [--sound | --no-sound]
//                                 [--parts=3] [--concurrency=<n>] [--crf=14] [--seg=out/seg]
// Render profile (scripts/perangkat.mjs prints one line "PROFIL RENDER: …" — relay it to the buyer as one plain
// sentence, e.g. "Render sekitar 6 menit."):
//   standar (default)  drawn at <comp>'s own size (1×), SMAA as the last post pass, x264 crf 14, audio aac 320k
//   hemat              standar without the heaviest passes (ambient occlusion, depth of field); chosen by itself on
//                      ≤ 8 GB RAM, or when the timed first second puts the film over KREATORLAB_BATAS_MENIT (20 min)
//   maks               --hd or KREATORLAB_QUALITY=maks ("kualitas maksimal", ≈2× slower): the HD layer (src/core/hd) —
//                      `<comp>HD` (the same component at 1.5×, e.g. 1620 × 2880) drawn at crf 10, lanczos-downscaled
//                      to <comp>'s size, x264 -preset slow -crf 14 -profile:v high yuv420p, audio aac 256k
// `--fast` = the default 1× path (kept for old commands). Concurrency comes from the profile; KREATORLAB_CONCURRENCY
// or --concurrency=<n> override it. The scenes read the profile from REMOTION_KREATORLAB_QUALITY (envVariables).
//   --range=a-b   only film seconds a..b (a clip): the gate runs on those frames, cuts are shifted for the scan
//   --bed=file    a second audio track from film time 0 (ambience / score) mixed under the VO, ducked while the VO speaks
//   --sound       classic and light styles: the bed is made from the film's own sound plan (useSoundPlan →
//                 scripts/sound.mjs → music + room + SFX, synthesised or the buyer's ElevenLabs effects); a film without a
//                 plan stops here. --no-sound: only when the buyer asked for the voice alone.
// Bounded concurrency + segments: one-pass high-concurrency 1080p renders have filled disks via swap. A started render
// keeps its profile in <seg>/profil.json, so a resumed render never mixes profiles.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { glMode, isWebGLError, switchToSoftware, tolerateClosedTargets } from "./gl.mjs";
import { deliveryScan, sceneGate } from "./qa-gate.mjs";
import { envRender, profil, rencanaFinal } from "./perangkat.mjs";

tolerateClosedTargets();

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d ?? ""}`).split("=").slice(1).join("=");

// Timing sample — a child run of this script, so rencanaFinal can time it synchronously: frames a..b of the already
// bundled composition at 1× with the profile in REMOTION_KREATORLAB_QUALITY, to a temp file that is thrown away.
if (process.argv.includes("--sampel")) {
  const [a, b] = arg("frames").split("-").map(Number);
  const inputProps = arg("props") ? JSON.parse(fs.readFileSync(arg("props"), "utf8")) : {};
  const envVariables = envRender(process.env.REMOTION_KREATORLAB_QUALITY || "standar");
  const serveUrl = arg("serve"), tmp = arg("to");
  const composition = await selectComposition({ serveUrl, id: arg("comp"), inputProps, envVariables });
  try {
    await renderMedia({
      composition, serveUrl, inputProps, envVariables, codec: "h264", crf: 23, pixelFormat: "yuv420p", muted: true, frameRange: [a, b], outputLocation: tmp,
      concurrency: Number(arg("concurrency", "1")), imageFormat: "jpeg", jpegQuality: 95, chromiumOptions: { gl: glMode() }, timeoutInMilliseconds: 300000,
    });
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  process.exit(0);
}

const comp = arg("comp"), out = arg("out"), vo = arg("vo"), offset = Number(arg("offset", "0"));
let bed = arg("bed");
const wantSound = process.argv.includes("--sound"), noSound = process.argv.includes("--no-sound");
const parts = Number(arg("parts", "3"));
const range = arg("range") ? arg("range").split("-").map(Number) : null;
if (!comp || !out) {
  console.error("usage: node scripts/render-final.mjs --comp=<id> --out=<file.mp4> [--vo=<audio> --offset=<s>] [--bed=<audio>] [--range=a-b] [--hd] [--parts=3] [--concurrency=<n>]");
  process.exit(1);
}
// --hd asks for "kualitas maksimal"; --fast (old commands) is the default 1× path and never HD
if (process.argv.includes("--hd")) process.env.KREATORLAB_QUALITY = "maks";
else if (process.argv.includes("--fast") && String(process.env.KREATORLAB_QUALITY).toLowerCase() === "maks") process.env.KREATORLAB_QUALITY = "standar";
const ff = (a) => {
  const r = spawnSync("ffmpeg", a, { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
};
const t0 = Date.now();
const segDir = arg("seg", path.join("out", "seg"));
fs.mkdirSync(segDir, { recursive: true });
// the film's sound bed, from its own plan (read on the preview twin: same component, cheaper to open)
if (wantSound && !bed && !noSound) {
  const soundComp = arg("sound-comp", comp.replace(/Final(Wide)?(HD)?$/, "Preview$1"));
  const soundOut = path.join(segDir, "sound.wav");
  const r = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), "sound.mjs"), `--comp=${soundComp}`, `--out=${soundOut}`], { stdio: "inherit" });
  if (r.status !== 0) { console.error("✗ the sound bed could not be made (see above) — add the film's sound plan, or --no-sound when the buyer asked for the voice alone"); process.exit(r.status || 1); }
  bed = soundOut;
}
if (vo && !bed && !noSound) console.log("! TANPA SFX: this final has the voice only. Classic and light styles: add --sound (the film's sound plan); kits that mix their own score pass it as --vo and can ignore this line.");
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
process.on("exit", () => fs.rmSync(serveUrl, { recursive: true, force: true }));
const propsFile = arg("props");
const inputProps = propsFile ? JSON.parse(fs.readFileSync(propsFile, "utf8")) : {};
const composition = await selectComposition({ serveUrl, id: comp, inputProps });
const fps = composition.fps;
const first = range ? Math.round(range[0] * fps) : 0;
const last = range ? Math.min(composition.durationInFrames, Math.round(range[1] * fps)) - 1 : composition.durationInFrames - 1;
const noQa = process.argv.includes("--no-qa");
// --cuts= (empty) means "no cuts at all", which is a plan too; no --cuts means no plan
const cuts = process.argv.some((a) => a.startsWith("--cuts=")) ? arg("cuts").split(",").filter(Boolean).map(Number) : null;
const qaOut = path.join(path.dirname(out), "qa", path.basename(out, path.extname(out)));
const hasParts = () => fs.readdirSync(segDir).some((f) => /^part\d+\.mp4$/.test(f));
// the gate runs once, before the first segment (a resumed render already passed it)
if (!noQa && !hasParts()) {
  const qaComp = arg("qa-comp", comp.replace(/Final(Wide)?$/, "Preview$1"));
  let found = qaComp !== comp, qc = null;
  try {
    if (found) qc = await selectComposition({ serveUrl, id: qaComp });
  } catch {
    found = false;
  }
  const extra = range && qc ? [`--from=${Math.round(range[0] * qc.fps)}`, `--to=${Math.min(qc.durationInFrames, Math.round(range[1] * qc.fps)) - 1}`] : [];
  if (found) sceneGate({ comp: qaComp, cuts, out: qaOut, props: propsFile || undefined, force: process.argv.includes("--force-qa"), extra });
  else console.log(`(QA gate skipped: no preview composition "${qaComp}" — pass --qa-comp=<id>, or run scripts/qa-gate.mjs)`);
}
const tGate = Date.now();
const N = last - first + 1;

// render profile; a resumed render keeps the profile its first parts were drawn with (unless another one is forced)
const p = profil();
if (arg("concurrency")) p.concurrency = Number(arg("concurrency")) || p.concurrency;
const profFile = path.join(segDir, "profil.json");
let saved = null;
try { saved = hasParts() ? JSON.parse(fs.readFileSync(profFile, "utf8")).kualitas : null; } catch {}
if (saved && p.dipaksa && saved !== p.kualitas) {
  console.log(`(the parts in ${segDir} were drawn with profile ${saved}; starting them again with ${p.kualitas})`);
  for (const f of fs.readdirSync(segDir)) if (/^part\d+\.mp4$/.test(f)) fs.rmSync(path.join(segDir, f));
  saved = null;
}
let r;
if (saved) {
  r = { kualitas: saved, hd: saved === "maks", concurrency: p.concurrency };
  console.log(`PROFIL RENDER: ${saved} · ${p.concurrency} tab · lanjutan render yang sudah dimulai · ${p.alasan}`);
} else {
  const self = fileURLToPath(import.meta.url);
  r = rencanaFinal({
    p,
    durasi: N / fps,
    sampel: (env, n = fps) => {
      const s = spawnSync(process.execPath, [self, "--sampel", `--serve=${serveUrl}`, `--comp=${comp}`, `--frames=${first}-${Math.min(last, first + n - 1)}`,
        `--to=${path.join(segDir, "sampel.tmp.mp4")}`, `--concurrency=${p.concurrency}`, ...(propsFile ? [`--props=${propsFile}`] : [])], { env, encoding: "utf8" });
      if (s.status !== 0) throw new Error((s.stderr || s.stdout || "sample render failed").trim().split("\n").pop());
    },
  });
}
fs.writeFileSync(profFile, JSON.stringify({ kualitas: r.kualitas }) + "\n");
const envVariables = envRender(r.kualitas);
const concurrency = r.concurrency;
// maks: the 1.5× twin (a film without one renders 1×)
let drawn = composition, hd = false;
if (r.hd) {
  try {
    drawn = await selectComposition({ serveUrl, id: arg("hd-comp", `${comp}HD`), inputProps, envVariables });
    hd = true;
  } catch {
    console.log(`(no ${comp}HD composition — rendering 1×; register one for the HD final)`);
  }
}
const crf = Number(arg("crf", hd ? "10" : "14"));
const count = (f) => Number(spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout.trim() || 0);
const list = [];
let gl = glMode();
for (let i = 0; i < parts; i++) {
  const a = first + Math.floor((N * i) / parts), b = first + Math.floor((N * (i + 1)) / parts) - 1;
  const part = path.join(segDir, `part${i}.mp4`);
  list.push(`file 'part${i}.mp4'`);
  if (fs.existsSync(part) && count(part) === b - a + 1) {
    console.log(`part ${i} (${a}-${b}) done, skipping`);
    continue;
  }
  console.log(`part ${i}: frames ${a}-${b}${hd ? ` at ${drawn.width}×${drawn.height}` : ""}`);
  let shown = 0;
  const tmp = path.join(segDir, `part${i}.tmp.mp4`);
  const renderPart = () => renderMedia({
    composition: drawn, serveUrl, inputProps, envVariables, codec: "h264", crf, pixelFormat: "yuv420p", muted: true, frameRange: [a, b], outputLocation: tmp,
    concurrency, imageFormat: "jpeg", jpegQuality: 95, chromiumOptions: { gl }, timeoutInMilliseconds: 300000,
    // a line per quarter (a \r counter floods logs that are read by an agent)
    onProgress: ({ progress }) => { const q = Math.floor(progress * 4); if (q > shown) { shown = q; process.stdout.write(`  ${q * 25}%`); } },
  });
  try {
    await renderPart();
  } catch (e) {
    if (gl === "swangle" || !isWebGLError(e)) throw e;
    gl = switchToSoftware();
    await renderPart();
  }
  process.stdout.write("\n");
  fs.renameSync(tmp, part);
}
fs.rmSync(serveUrl, { recursive: true, force: true });
const tRender = Date.now();
fs.writeFileSync(path.join(segDir, "list.txt"), list.join("\n") + "\n");
fs.mkdirSync(path.dirname(out), { recursive: true });
const start = first / fps;
const dur = (N / fps).toFixed(4);
const joined = path.join(segDir, "joined.mp4");
// video: copy (1×) or lanczos down + a high-quality encode (HD)
// downscale filter: lanczos for 1.5×; an integer factor uses a box (area) filter — exact on pixel art, no ringing;
// a twin drawn at the same size (pixel styles: PIXELSTORY) skips the scale and only gets the HD encode
const ratio = drawn.width / composition.width;
const down = ratio === 1 ? [] : ["-vf", `scale=${composition.width}:${composition.height}:flags=${Number.isInteger(ratio) ? "area" : "lanczos"}`];
const video = hd
  ? [...down, "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-profile:v", "high", "-pix_fmt", "yuv420p"]
  : ["-c:v", "copy"];
if (vo || bed) {
  const ins = ["-f", "concat", "-safe", "0", "-i", path.join(segDir, "list.txt")];
  const chains = [];
  let k = 1;
  if (vo) {
    // the VO starts at film time `offset`; in a clip that begins later, trim instead of delaying
    const lead = offset - start;
    ins.push(...(lead < 0 ? ["-ss", (-lead).toFixed(3)] : []), "-i", vo);
    chains.push(`[${k++}:a]${lead > 0 ? `adelay=${Math.round(lead * 1000)}:all=1,` : ""}apad[v]`);
  }
  if (bed) {
    // under a voice the bed sits ~17 LU below it (music and room 14–24 dB behind the narration, SFX still clear),
    // whatever level the VO and the bed were made at; the sidechain below ducks it further while the VO speaks
    const lufs = (f) => { const r = spawnSync("ffmpeg", ["-v", "info", "-i", f, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" }); const m = [...(r.stderr ?? "").matchAll(/^\s+I:\s+(-?[\d.]+) LUFS/gm)].pop(); return m ? Number(m[1]) : null; };
    const vI = vo ? lufs(vo) : null, bI = vo ? lufs(bed) : null;
    const gain = vI !== null && bI !== null && Number.isFinite(vI) && Number.isFinite(bI) ? Math.max(-30, Math.min(12, vI - 17 - bI)) : 0;
    if (vo) console.log(`mix: VO ${vI?.toFixed(1)} LUFS · bed ${bI?.toFixed(1)} LUFS → bed ${gain >= 0 ? "+" : ""}${gain.toFixed(1)} dB`);
    ins.push(...(start > 0 ? ["-ss", start.toFixed(3)] : []), "-i", bed);
    chains.push(`[${k++}:a]volume=${gain.toFixed(2)}dB,apad[b]`);
  }
  // the bed ducks under the voice (sidechain), then both are summed; deliver.mjs masters the sum to -14 LUFS
  const mix = vo && bed
    ? `${chains.join(";")};[v]aformat=channel_layouts=stereo,asplit[v1][v2];[b]aformat=channel_layouts=stereo[bs];[bs][v1]sidechaincompress=threshold=0.025:ratio=5:attack=20:release=380:makeup=1[bd];[v2][bd]amix=inputs=2:normalize=0:duration=first[a]`
    : `${chains[0].replace(/\[(v|b)\]$/, "[a]")}`;
  ff(["-v", "error", "-y", ...ins, "-filter_complex", mix, "-map", "0:v", "-map", "[a]", ...video, "-t", dur, "-c:a", "aac", "-b:a", hd ? "256k" : "320k", "-ar", "48000", joined]);
  const d = spawnSync("node", [path.join("scripts", "deliver.mjs"), joined, out], { stdio: "inherit" });
  if (d.status !== 0) process.exit(d.status ?? 1);
} else {
  ff(["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", path.join(segDir, "list.txt"), ...video, "-movflags", "+faststart", out]);
}
fs.rmSync(segDir, { recursive: true, force: true });
const tEnd = Date.now();
const filmS = N / fps;
console.log(`final: ${out} (${N} frames, ${composition.width}×${composition.height} @ ${fps} fps, profile ${r.kualitas}${hd ? (ratio === 1 ? ", HD encode (drawn 1×)" : `, drawn at ${drawn.width}×${drawn.height} + ${Number.isInteger(ratio) ? "area" : "lanczos"}`) : ", 1×"})`);
console.log(`cost: render ${((tRender - tGate) / 1000).toFixed(0)} s + encode/mux ${((tEnd - tRender) / 1000).toFixed(0)} s = ${((tEnd - tGate) / 1000 / filmS).toFixed(1)} s per film-second (gate ${((tGate - t0) / 1000).toFixed(0)} s)`);
// dead air: with a bed nothing should drop out for long (a VO-only film shows its gaps here)
if (vo || bed) {
  const sd = spawnSync("ffmpeg", ["-v", "info", "-i", out, "-af", "silencedetect=n=-50dB:d=0.7", "-f", "null", "-"], { encoding: "utf8" });
  const gaps = [...(sd.stderr ?? "").matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_duration: ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]).filter(([a]) => a < filmS - 1);
  if (gaps.length) console.log(`! SELA HENING: ${gaps.map(([a, d]) => `${a.toFixed(1)} s (${d.toFixed(1)} s)`).join(", ")} — a bed (--sound) fills these`);
  else console.log("audio: no dead air");
}
if (!noQa) {
  const shifted = cuts ? cuts.map((c) => c - start).filter((c) => c > 0 && c < filmS) : null;
  if (deliveryScan({ file: out, cuts: shifted, out: path.join(qaOut, "delivered") }) === "FAIL") {
    console.error(`✗ the delivered film has a hard glitch (see ${path.join(qaOut, "delivered")}) — fix it before delivery`);
    process.exit(1);
  }
}
// a part that failed on the GPU path leaves its timeout timer behind; do not wait for it
process.exit(0);
