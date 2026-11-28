#!/usr/bin/env node
// Kreatorlab — render profile for THIS computer, shared by every style's make / render script (Node built-ins only).
//
//   import { profil, rencanaFinal } from "./perangkat.mjs";
//   const p = profil();                                   // once per run
//   const r = rencanaFinal({ p, durasi, sampel: (env) => renderFirstSecond(env) });
//   → r = { kualitas: "hemat" | "standar" | "maks", hd, concurrency, env }
//
// Profiles (the final is always delivered at the composition's size, e.g. 1080 × 1920 @ 60):
//   standar  drawn 1×, SMAA at the end of the post chain, high-quality encode — the default
//   hemat    standar without the heaviest passes (ambient occlusion, depth of field); one browser tab on 8 GB machines
//   maks     the old HD path: drawn at 1.5× and lanczos-downscaled — only when the buyer asks for maximum quality
// Overrides: KREATORLAB_QUALITY=hemat|standar|maks, KREATORLAB_CONCURRENCY=<n>, KREATORLAB_BATAS_MENIT=<minutes>
// (default 20: a "standar" final estimated longer than that switches itself to "hemat"; a forced profile never switches).
// The scenes read the profile from REMOTION_KREATORLAB_QUALITY (src/core/render/kualitas.ts): pass `r.env` to the
// render's environment (CLI) or as `envVariables` (Node API).
//
//   node scripts/perangkat.mjs        prints the profile of this computer (one line for the log, then JSON)
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const GB = 1024 ** 3;
const run = (cmd, args) => {
  try {
    const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 6000 });
    return r.status === 0 ? r.stdout : "";
  } catch {
    return "";
  }
};

/** What this computer is: RAM, model name (macOS), GPU cores (Apple Silicon). Never throws. */
export function mesin() {
  const ram = os.totalmem() / GB;
  let model = "", gpu = 0;
  if (process.platform === "darwin") {
    model = (run("system_profiler", ["SPHardwareDataType"]).match(/Model Name:\s*(.+)/) ?? [])[1]?.trim() ?? "";
    gpu = Number((run("system_profiler", ["SPDisplaysDataType"]).match(/Total Number of Cores:\s*(\d+)/) ?? [])[1] ?? 0);
  }
  return { ram: Math.round(ram), model, gpu, cpu: os.cpus().length, platform: process.platform };
}

/** The profile to start from, before any timing. */
export function profil(m = mesin()) {
  const paksa = String(process.env.KREATORLAB_QUALITY ?? "").toLowerCase();
  const tanpaKipas = /macbook air/i.test(m.model);
  let kualitas = "standar", concurrency, alasan;
  if (m.ram <= 9) (kualitas = "hemat"), (concurrency = 1), (alasan = `RAM ${m.ram} GB`);
  else if (m.ram <= 17 || tanpaKipas) (concurrency = 2), (alasan = `${tanpaKipas ? m.model : `RAM ${m.ram} GB`}`);
  else (concurrency = m.gpu >= 14 ? 3 : 2), (alasan = `${m.model || m.platform}, RAM ${m.ram} GB${m.gpu ? `, GPU ${m.gpu} core` : ""}`);
  if (["hemat", "standar", "maks"].includes(paksa)) (kualitas = paksa), (alasan += ` · dipilih: ${paksa}`);
  if (process.env.KREATORLAB_CONCURRENCY) concurrency = Number(process.env.KREATORLAB_CONCURRENCY) || concurrency;
  return { kualitas, concurrency, dipaksa: ["hemat", "standar", "maks"].includes(paksa), alasan, mesin: m };
}

/** REMOTION_* variables the scenes read (pass to the CLI's environment, or as envVariables in the Node API). */
export const envRender = (kualitas) => ({ REMOTION_KREATORLAB_QUALITY: kualitas });

/**
 * Decide the final render. `sampel(env, n)` renders the first `n` frames (default 60 = one second at 60 fps) of the
 * final composition at 1× with that environment (output thrown away) and returns when done; it runs twice (n = 1 and
 * n = 60) so browser start-up is not counted as render time; it is skipped for "maks" (HD) and when
 * `durasi` is short. Prints one line the agent can relay in plain words.
 */
export function rencanaFinal({ p = profil(), durasi, sampel, batasMenit = Number(process.env.KREATORLAB_BATAS_MENIT ?? 20) }) {
  let kualitas = p.kualitas;
  let perkiraan = null;
  if (kualitas !== "maks" && typeof sampel === "function" && durasi > 6) {
    // Two timed renders: 1 frame (browser start-up, page load) and 60 frames (start-up + one second of film at 60 fps).
    // The difference is the real cost per second; start-up is counted once, not once per film-second (counting it per
    // second made a 1-minute render read as 10+ minutes). A sampel(env) that ignores the frame count renders a full
    // second twice: then the plain one-run estimate is used.
    const waktu = (n) => { const t = Date.now(); sampel({ ...process.env, ...envRender(kualitas) }, n); return (Date.now() - t) / 1000; };
    try {
      let awal = waktu(1);
      const satu = waktu(60);
      // the very first render on a fresh project is cold (shader / texture caches): time 1 frame again when it looks off
      if (!(satu - awal > 0.05 * satu && awal < 0.8 * satu)) awal = Math.min(awal, waktu(1));
      const perDetik = satu - awal > 0.05 * satu && awal < 0.8 * satu ? (satu - awal) * (60 / 59) : satu;
      perkiraan = ((perDetik * durasi + awal) * 1.1) / 60; // + encode / audio
      if (perkiraan > batasMenit && kualitas === "standar" && !p.dipaksa) {
        console.log(`PERKIRAAN RENDER: ±${Math.ceil(perkiraan)} menit di profil standar (> ${batasMenit}) → pindah ke profil hemat (tanpa efek terberat).`);
        kualitas = "hemat";
        perkiraan *= 0.75;
      }
    } catch (e) {
      console.log(`(perkiraan waktu dilewati: ${String(e?.message ?? e).split("\n")[0]})`);
    }
  }
  const menit = perkiraan ? `±${Math.max(1, Math.round(perkiraan))} menit` : "belum diukur";
  console.log(`PROFIL RENDER: ${kualitas} · ${p.concurrency} tab · perkiraan ${menit} · ${p.alasan}`);
  return { kualitas, hd: kualitas === "maks", concurrency: p.concurrency, env: { ...process.env, ...envRender(kualitas) }, perkiraanMenit: perkiraan };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const p = profil();
  console.log(`PROFIL RENDER: ${p.kualitas} · ${p.concurrency} tab · ${p.alasan}`);
  console.log(JSON.stringify(p, null, 2));
}
