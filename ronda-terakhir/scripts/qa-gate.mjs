import fs from "node:fs";
// The KREATORLAB QA gate in two steps, used by every make / render script (and runnable alone):
//   1. before the final render: scripts/qa-scene.mjs on the PREVIEW composition — tembus, one-frame jumps and blinks
//      of tagged solids, camera snaps, and a video scan of the 3D alone (captions left out) for kedip / loncat / flicker
//   2. after the final render: scripts/qa-video.mjs --hard-only on the delivered MP4 — black / white runs, full-frame
//      blinks, cuts that are not in the plan
//   node scripts/qa-gate.mjs --comp=<PreviewComp> [--cuts=s,s,…] [--out=dir] [--props=file] [--final=film.mp4]
//                            [--concurrency=1] [--from=f --to=f] [--gl=…]   (passed to the scene probe)
// A FAIL stops the build. A CHECK stops it too until every strip has a verdict in <out>/qa-video.review.json
// ("ok: <why it is intended>"); --force-qa goes on anyway and writes that into the review (never for a delivery
// the buyer has not seen).
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const node = (script, args) => spawnSync(process.execPath, [path.join(here, script), ...args], { stdio: "inherit" }).status;
const WORD = { 0: "PASS", 1: "FAIL", 2: "INCOMPLETE", 3: "CHECK" };

/** Step 1. `allow`: seconds of designed instant changes (a panel reveal, a page snap) the video scan should accept.
 *  Returns "PASS" | "CHECK" | "FAIL" | "INCOMPLETE" (and exits the process on FAIL / CHECK unless force). */
// A PASS is remembered per output folder: when the story, the code under src/, the props and the review notes are
// unchanged since then (e.g. --final right after a passing --preview), the gate does not render the preview again.
// KREATORLAB_QA_ULANG=1 forces a new run.
const sidik = (parts) => {
  const h = crypto.createHash("sha256");
  h.update(JSON.stringify(parts));
  const walk = (d) => {
    let names = [];
    try { names = fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)); } catch { return; }
    for (const e of names) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else { try { const st = fs.statSync(f); h.update(`${f}:${st.size}:${Math.round(st.mtimeMs)}\n`); } catch {} }
    }
  };
  walk(path.join(process.cwd(), "src"));
  for (const f of [parts.props, path.join(parts.out, "qa-video.review.json")]) { try { h.update(fs.readFileSync(f)); } catch {} }
  return h.digest("hex");
};

export const sceneGate = ({ comp, cuts, out, props, allow, force = false, extra = [] }) => {
  console.log(`\n▶ QA gate (scene + clean video scan) on ${comp}`);
  const cacheFile = path.join(out, "qa-cache.json");
  const key = sidik({ comp, cuts, allow, extra, props, out });
  if (process.env.KREATORLAB_QA_ULANG !== "1") {
    try {
      const c = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
      if (c.key === key && c.word === "PASS") {
        console.log("QA gate: PASS (hasil sebelumnya dipakai: cerita, kode dan catatan tidak berubah sejak QA terakhir)");
        return "PASS";
      }
    } catch {}
  }
  const code = node("qa-scene.mjs", [`--comp=${comp}`, ...(cuts ? [`--cuts=${cuts.map((t) => (+t).toFixed(3)).join(",")}`] : []), ...(allow?.length ? [`--allow=${allow.map((t) => (+t).toFixed(3)).join(",")}`] : []), `--out=${out}`, ...(props ? [`--props=${props}`] : []), ...extra]);
  const word = WORD[code] ?? "INCOMPLETE";
  if (word === "PASS") { try { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(cacheFile, JSON.stringify({ key, word, at: new Date().toISOString() }) + "\n"); } catch {} }
  if ((word === "FAIL" || word === "CHECK") && !force) {
    console.error(
      word === "FAIL"
        ? `\n✗ QA gate FAIL — open the images in ${out}, fix the cause (choreography, geometry, a z-fight), then run again. The final is not rendered.`
        : `\n✗ QA gate CHECK — open each qa-video_*.jpg in ${out}; for a change that is designed, write "ok: <why>" for its id in ${path.join(out, "qa-video.review.json")}; fix the rest; then run again.`,
    );
    process.exit(1);
  }
  return word;
};

/** Step 2. Returns "PASS" | "FAIL" | "INCOMPLETE". */
export const deliveryScan = ({ file, cuts, out, allow }) => {
  console.log(`\n▶ QA scan of the delivered film ${path.basename(file)}`);
  // allow: the same designed instant changes the 3D scan was given (PANELVERSE flashes, panel wipes) — optional
  // fast camera moves the scene gate already covered (saved in qa-scene.json next to this scan's folder): the
  // delivered film may smear more there in a wide frame, so skip them here too
  let skip = [];
  try { skip = JSON.parse(fs.readFileSync(path.join(path.dirname(out), "qa-scene.json"), "utf8")).fastCamera ?? []; } catch {}
  const code = node("qa-video.mjs", [file, "--hard-only", `--out=${out}`, ...(cuts ? [`--cuts=${cuts.map((t) => (+t).toFixed(3)).join(",")}`] : []), ...(allow?.length ? [`--allow=${allow.map((t) => (+t).toFixed(3)).join(",")}`] : []), ...(skip.length ? [`--skip=${skip.join(",")}`] : [])]);
  return WORD[code] ?? "INCOMPLETE";
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (k) => args.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3);
  const comp = opt("comp");
  if (!comp && !opt("final")) {
    console.error("usage: node scripts/qa-gate.mjs --comp=<PreviewComp> [--cuts=s,s,…] [--out=dir] [--props=file] [--final=film.mp4]");
    process.exit(2);
  }
  const cuts = opt("cuts") !== undefined ? opt("cuts").split(",").filter(Boolean).map(Number) : null;
  const out = opt("out") ?? path.join("out", "qa", comp ?? "final");
  // passed through to qa-scene.mjs: one tab (--concurrency=1) is what the make scripts use for the probe
  const extra = args.filter((x) => /^--(concurrency|from|to|gl)=/.test(x));
  const a = comp ? sceneGate({ comp, cuts, out, props: opt("props"), force: args.includes("--force-qa"), extra }) : "PASS";
  const b = opt("final") ? deliveryScan({ file: opt("final"), cuts, out: path.join(out, "delivered") }) : "PASS";
  console.log(`\nQA gate: scene ${a}${opt("final") ? `, delivered film ${b}` : ""}`);
  process.exit(b === "FAIL" ? 1 : 0);
}
