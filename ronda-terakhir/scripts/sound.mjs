// The film's sound bed (classic and light styles): reads the sound plan the composition registers with useSoundPlan
// (src/core/sound/plan.ts), synthesises music + room + SFX with scripts/sfx-engine.mjs and writes a stereo WAV.
//   node scripts/sound.mjs --comp=<Name>Preview [--out=out/sound/<Name>.wav]      plan from the film → bed
//   node scripts/sound.mjs --plan=plan.json --out=bed.wav                          a plan written by hand
//   node scripts/sound.mjs efek --comp=<id>|--plan=<file>                          ElevenLabs effects the plan asks for
//   node scripts/sound.mjs efek --comp=<id>|--plan=<file> --ya                     … make the missing ones (API key route)
// A cue with `prompt` (or any kind with a file kind-<kind>*.mp3) plays the buyer's own ElevenLabs effect from the library
// ~/.kreatorlab/sfx (./.kreatorlab/sfx when the home folder is read-only); everything else is synthesised. With the
// ElevenLabs connector in Claude, Claude makes the effect there (sound effects, eleven_text_to_sound_v3, 1 take) and saves
// it under the file name `efek` prints — no key needed. The plan is written next to the bed (<out>.plan.json).

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { renderPlan, writeWav, KINDS } from "./sfx-engine.mjs";

const args = process.argv.slice(2);
const cmd = args[0] && !args[0].startsWith("--") ? args[0] : "bed";
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const has = (k) => args.includes(`--${k}`);

const libDir = () => {
  for (const base of [os.homedir(), process.cwd()]) {
    const d = path.join(base, ".kreatorlab", "sfx");
    try { fs.mkdirSync(d, { recursive: true }); fs.accessSync(d, fs.constants.W_OK); return d; } catch {}
  }
  return null;
};
const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/** The plan: from --plan, or read from the composition (renders frame 0 with inputProps.kreatorlabSound). */
const loadPlan = async () => {
  if (opt("plan")) return JSON.parse(fs.readFileSync(opt("plan"), "utf8"));
  const id = opt("comp");
  if (!id) { console.error("usage: node scripts/sound.mjs --comp=<id> [--out=file.wav]  |  --plan=plan.json --out=file.wav"); process.exit(2); }
  const { bundle } = await import("@remotion/bundler");
  const { renderStill, selectComposition } = await import("@remotion/renderer");
  const { glMode, tolerateClosedTargets } = await import("./gl.mjs");
  tolerateClosedTargets();
  const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
  try {
    const inputProps = { kreatorlabSound: true };
    const composition = await selectComposition({ serveUrl, id, inputProps });
    let plan = null;
    const out = path.join(os.tmpdir(), `kreatorlab-sound-${process.pid}.png`);
    await renderStill({
      composition, serveUrl, output: out, frame: 0, inputProps, scale: 0.25, chromiumOptions: { gl: glMode() }, timeoutInMilliseconds: 180000,
      onBrowserLog: (l) => { const m = /KREATORLAB_SOUND (\{.*\})/s.exec(l.text); if (m) plan = JSON.parse(m[1]); },
    });
    fs.rmSync(out, { force: true });
    if (!plan) {
      console.error(`TANPA RENCANA SUARA: ${id} tidak memanggil useSoundPlan (src/core/sound/plan.ts). Tambahkan rencana suaranya di film — atau, kalau pembeli minta VO saja, render dengan --no-sound.`);
      process.exit(3);
    }
    return plan;
  } finally { fs.rmSync(serveUrl, { recursive: true, force: true }); }
};

/** Library lookup: the cue's own ElevenLabs effect, or a kind default the buyer saved. */
const sampler = (lib) => {
  if (!lib) return () => null;
  const files = fs.existsSync(lib) ? fs.readdirSync(lib) : [];
  const cache = new Map(), turn = new Map();
  const decode = (f) => {
    if (!cache.has(f)) {
      const raw = execFileSync("ffmpeg", ["-v", "error", "-i", path.join(lib, f), "-ac", "1", "-ar", "48000", "-f", "f32le", "-"], { maxBuffer: 1 << 28 });
      // trim the silence a generated effect often starts with, keep 5 ms before the onset
      const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
      let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v));
      let i0 = 0; while (i0 < x.length && Math.abs(x[i0]) < pk * 0.03) i0++;
      cache.set(f, x.slice(Math.max(0, i0 - 240)));
    }
    return cache.get(f);
  };
  return (c) => {
    if (c.prompt) { const f = `${slug(c.prompt)}.mp3`; if (files.includes(f)) return decode(f); }
    const own = files.filter((f) => f.startsWith(`kind-${c.kind}`) && f.endsWith(".mp3")).sort();
    if (!own.length) return null;
    const k = turn.get(c.kind) ?? 0; turn.set(c.kind, k + 1);
    return decode(own[k % own.length]);
  };
};

const plan = await loadPlan();
for (const c of plan.cues) if (!KINDS.includes(c.kind)) { console.error(`cue at ${c.t}s: unknown kind "${c.kind}" (use one of: ${KINDS.join(", ")})`); process.exit(2); }
const lib = libDir();

if (cmd === "efek") {
  // which ElevenLabs effects this plan can use, and which are missing from the library
  const want = [...new Map(plan.cues.filter((c) => c.prompt).map((c) => [slug(c.prompt), c])).values()];
  if (!want.length) { console.log("Rencana ini tidak meminta efek ElevenLabs (tidak ada cue dengan `prompt`): semua bunyi disintesis."); process.exit(0); }
  const files = lib && fs.existsSync(lib) ? fs.readdirSync(lib) : [];
  const missing = want.filter((c) => !files.includes(`${slug(c.prompt)}.mp3`));
  console.log(`EFEK ELEVENLABS: ${want.length} diminta · ${want.length - missing.length} sudah ada di ${lib} · ${missing.length} belum`);
  for (const c of missing) console.log(`  ${slug(c.prompt)}.mp3  ←  "${c.prompt}"${c.dur ? ` (±${c.dur} s)` : ""}`);
  if (!missing.length || !has("ya")) {
    if (missing.length) console.log("Konektor ElevenLabs di Claude: buat tiap efek (sound effects, eleven_text_to_sound_v3, 1 take), unduh, simpan dengan nama di atas.\nKunci API di komputer ini: jalankan lagi dengan --ya (kredit dipotong dari akun ElevenLabs-mu).");
    process.exit(0);
  }
  const keyFile = path.join(os.homedir(), ".kreatorlab", "elevenlabs.json");
  const key = process.env.ELEVENLABS_API_KEY?.trim() || (() => { try { return JSON.parse(fs.readFileSync(keyFile, "utf8")).key; } catch { return null; } })();
  if (!key) { console.log("BELUM TERSAMBUNG: belum ada kunci API ElevenLabs (node scripts/suara.mjs kunci <API-key>), atau buat lewat konektor."); process.exit(1); }
  const base = (process.env.ELEVENLABS_BASE_URL || "https://api.elevenlabs.io").replace(/\/+$/, "");
  for (const c of missing) {
    const res = await fetch(`${base}/v1/sound-generation`, { method: "POST", headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text: c.prompt, ...(c.dur ? { duration_seconds: Math.min(22, Math.max(0.5, c.dur)) } : {}), prompt_influence: 0.5 }) });
    if (!res.ok) { console.log(`GAGAL "${c.prompt}": ${res.status} ${(await res.text()).slice(0, 200)}`); process.exit(1); }
    fs.writeFileSync(path.join(lib, `${slug(c.prompt)}.mp3`), Buffer.from(await res.arrayBuffer()));
    console.log(`  ✓ ${slug(c.prompt)}.mp3`);
  }
  process.exit(0);
}

const out = opt("out", path.join("out", "sound", `${opt("comp") ?? "film"}.wav`));
fs.mkdirSync(path.dirname(out), { recursive: true });
const { L, R, sr, used } = renderPlan(plan, { samples: sampler(lib) });
writeWav(out, L, R, sr);
fs.writeFileSync(out.replace(/\.wav$/i, "") + ".plan.json", JSON.stringify(plan, null, 1));
const byKind = Object.entries(plan.cues.reduce((a, c) => ((a[c.kind] = (a[c.kind] ?? 0) + 1), a), {})).map(([k, n]) => `${k} ${n}`).join(", ");
const moods = (plan.music ?? []).map((s) => `${s.mood}@${s.t}s`).join(" → ") || "tanpa musik";
console.log(`SUARA: ${out} · ${(L.length / sr).toFixed(1)} s · ${plan.place ?? "ruangan"} · musik ${moods} · ${plan.cues.length} efek (${byKind})${used.sample ? ` · ${used.sample} dari ElevenLabs` : ""}`);
process.exit(0);
