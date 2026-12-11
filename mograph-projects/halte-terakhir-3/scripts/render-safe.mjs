#!/usr/bin/env node
// Safe, resumable, versioned render.
//
//   npm run render                       final video: picture + VO + music + SFX, mastered to -14 LUFS
//   npm run render -- --silent-draft     silent preview for design review only (never a delivery)
//   npm run render -- --redo 12-18       after a SMALL, LOCAL revision: re-render only chunks touching 12–18 s
//   npm run render -- --fresh            throw away every cached chunk and start over
//   npm run render -- --budget 600       seconds this command may work (0 = no limit)
//
// The picture is rendered in short chunks that stay on disk (out/working/render). When the time budget runs out
// the script prints NOT FINISHED and exits with code 2: run the SAME command again and it continues where it
// stopped. A Claude chat sandbox stops any command after about three minutes, so there the budget defaults to
// 165 s; on a local computer it is unlimited. Exit 0 = READY (final file written), 1 = error, 2 = not finished.
import {spawnSync} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {CHAT_OUTPUTS, browserOptions, concurrency, defaultBudget, getBundle, isChat, isOffline, isSandbox} from './remotion-env.mjs';

const t0 = Date.now();
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const silent = flag('--silent-draft');
const budget = option('--budget') !== undefined ? Number(option('--budget')) : defaultBudget();
const elapsed = () => (Date.now() - t0) / 1000;
const left = () => (budget > 0 ? budget - elapsed() : Infinity);

// ---------------------------------------------------------------- release checks (unchanged since v1.3)
const project = JSON.parse(readFileSync('src/project.json', 'utf8'));
const stop = (msg) => { console.error(msg); process.exit(2); };
if (!project.voiceoverFile && !silent) stop('No voice-over configured. Run npm run prepare-vo -- file.mp3, or use --silent-draft for preview only.');
if (project.voiceoverFile && !existsSync(path.resolve('public', project.voiceoverFile))) stop(`Configured audio is missing: public/${project.voiceoverFile}`);
if (project.needsStoryboard && !silent) stop('Storyboard not finalized. Replace the three placeholder beats with real story scenes, then set needsStoryboard=false in src/project.json.');
if (project.needsSoundDesign && !silent) stop('Sound department QC not finished. Create/mix a music bed and SFX (or document a justified intentional scoreless plan), then set needsSoundDesign=false in src/project.json.');
if (!silent && !project.musicFile && !(typeof project.scorelessReason === 'string' && project.scorelessReason.trim().length > 10)) {
  stop('No music/ambience bed configured. Add musicFile, or document the deliberate scoreless choice in scorelessReason in src/project.json.');
}
if (project.musicFile && !existsSync(path.resolve('public', project.musicFile))) stop(`Configured music bed is missing: public/${project.musicFile}`);
if (!existsSync(path.resolve('node_modules/@remotion/renderer'))) stop('Remotion is not installed. Run npm ci first.');

// v1.16 SFX guard: cap every sfxCues gain so no effect plays louder than the voice-over (writes gainMax, keeps gain).
if (!silent && project.voiceoverFile) {
  const g = spawnSync(process.execPath, ['scripts/sfx-guard.mjs', '--quiet'], {stdio: 'inherit', windowsHide: true});
  if (g.status !== 0) stop('sfx-guard failed; fix the audio plan (missing SFX asset?) and render again.');
}

const call = (cmd, argv) => {
  const r = spawnSync(cmd, argv, {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true});
  if (r.status !== 0) { console.error(`Failed: ${cmd} ${argv.slice(0, 3).join(' ')}\n${(r.stderr || r.error?.message || '').slice(-1500)}`); process.exit(1); }
  return r;
};
const notFinished = (what) => {
  console.log(`\nNOT FINISHED (${what}, ${elapsed().toFixed(0)} s used). Run the same command again to continue; finished parts are kept.`);
  process.exit(2);
};

// ---------------------------------------------------------------- bundle + composition
const {renderMedia, selectComposition} = await import('@remotion/renderer');
const browser = browserOptions();
if (isSandbox() && !browser.browserExecutable) {
  console.log('WARNING: no preinstalled Chromium found in this sandbox; Remotion will try to download one, which the sandbox may block.');
}
const {serveUrl, key} = await getBundle();
// Heavy looks render a cheaper 'lite' variant in a chat sandbox (no GPU, ~2 cores); see renderQuality() in src/styles/shared.tsx.
const inputProps = isSandbox() ? {quality: 'lite'} : {};
const composition = await selectComposition({serveUrl, id: 'Mograph', inputProps, ...browser, logLevel: 'error'});
// Format (v1.11): "format" in src/project.json — portrait 1080×1920 (default) or landscape 1920×1080.
const wantWide = project.format === 'landscape';
if (project.format && !['portrait', 'landscape'].includes(project.format)) stop(`Unknown format "${project.format}" in src/project.json: use "portrait" or "landscape".`);
const [wantW, wantH] = wantWide ? [1920, 1080] : [1080, 1920];
if (composition.width !== wantW || composition.height !== wantH) stop(`Mograph is ${composition.width}x${composition.height} but src/project.json asks for ${wantW}x${wantH}. Keep the Mograph size from src/format.ts in src/Root.tsx.`);
console.log(`Format: ${wantWide ? 'landscape 16:9' : 'portrait 9:16'} (${wantW}x${wantH}).`);
const fps = composition.fps;
const frames = composition.durationInFrames;

// ---------------------------------------------------------------- chunk cache
const CHUNK = Math.max(30, Number(option('--chunk') ?? 120));
const work = path.resolve('out/working/render');
const chunkDir = path.join(work, 'chunks');
const manifestPath = path.join(work, 'manifest.json');
mkdirSync(chunkDir, {recursive: true});
const name = (a, b) => path.join(chunkDir, `c_${String(a).padStart(6, '0')}_${String(b).padStart(6, '0')}.mp4`);
const ranges = [];
for (let a = 0; a < frames; a += CHUNK) ranges.push([a, Math.min(frames - 1, a + CHUNK - 1)]);
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
const clearChunks = (keep = () => false) => {
  for (const f of readdirSync(chunkDir)) {
    const m = f.match(/^c_(\d+)_(\d+)\.mp4$/);
    if (!m || !keep(Number(m[1]), Number(m[2]))) rmSync(path.join(chunkDir, f), {force: true});
  }
};
const redo = option('--redo');
if (flag('--fresh') || !manifest || manifest.frames !== frames || manifest.fps !== fps || manifest.chunk !== CHUNK) {
  clearChunks();
} else if (manifest.key !== key) {
  if (redo) {
    const [a, b] = redo.split('-').map(Number);
    if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) stop('--redo expects seconds like 12-18');
    const fa = Math.floor(a * fps), fb = Math.ceil(b * fps);
    clearChunks((ca, cb) => cb < fa || ca > fb);
    console.log(`--redo ${redo}: re-rendering only chunks that touch ${a}–${b} s.`);
  } else {
    clearChunks();
    console.log('Project changed since the last render: all chunks will be rendered again (use --redo A-B for small local fixes).');
  }
}
writeFileSync(manifestPath, JSON.stringify({key, fps, frames, chunk: CHUNK}, null, 2));

// ---------------------------------------------------------------- picture
const todo = ranges.filter(([a, b]) => !existsSync(name(a, b)));
let rendered = 0, msPerFrame = null;
const conc = concurrency();
console.log(`Picture: ${ranges.length - todo.length}/${ranges.length} chunks done (${frames} frames, ${fps} fps, ${conc} thread(s)${budget > 0 ? `, ${budget}s budget` : ''}).`);
for (const [a, b] of todo) {
  const need = msPerFrame ? (msPerFrame * (b - a + 1)) / 1000 + 8 : 45;
  if (rendered > 0 && need > left()) break;
  if (rendered === 0 && left() < 25) break;
  const tmp = name(a, b).replace(/\.mp4$/, '.part.mp4');
  const tc = Date.now();
  await renderMedia({
    composition, serveUrl, inputProps, codec: 'h264', outputLocation: tmp, frameRange: [a, b], muted: true,
    // v1.16 encode: CRF 15 + medium + tune animation keeps flat colour, thin outlines and soft shadows clean after
    // TikTok/Reels re-compress the upload (+2.5 dB SSIM over v1.15's CRF 17 veryfast for ~+18% render time;
    // 'slow' measured only +0.15 dB more for another ~+15%, so it is not worth it).
    crf: 15, x264Preset: 'medium', pixelFormat: 'yuv420p', imageFormat: 'jpeg', jpegQuality: 95,
    ffmpegOverride: ({args}) => { const i = args.indexOf('-preset'); return i >= 0 ? [...args.slice(0, i + 2), '-tune', 'animation', ...args.slice(i + 2)] : args; },
    colorSpace: 'bt709', concurrency: conc, ...browser, logLevel: 'error', overwrite: true,
  });
  renameSync(tmp, name(a, b));
  rendered++;
  const ms = (Date.now() - tc) / (b - a + 1);
  msPerFrame = msPerFrame ? msPerFrame * 0.5 + ms * 0.5 : ms;
  const done = ranges.length - todo.length + rendered;
  console.log(`  frames ${a}-${b} in ${((Date.now() - tc) / 1000).toFixed(1)}s  [${done}/${ranges.length}]`);
}
const missing = ranges.filter(([a, b]) => !existsSync(name(a, b)));
if (missing.length) {
  const pct = Math.round(((ranges.length - missing.length) / ranges.length) * 100);
  const eta = msPerFrame ? Math.ceil((missing.reduce((s, [a, b]) => s + b - a + 1, 0) * msPerFrame) / 1000 / 60) : null;
  notFinished(`picture ${pct}% done${eta ? `, about ${eta} min of rendering left` : ''}`);
}

// ---------------------------------------------------------------- sound (one pass, cached per project state)
const audio = path.join(work, `audio_${key}.wav`);
if (!silent && !existsSync(audio)) {
  if (left() < 40) notFinished('picture 100% done, sound mix and mastering next, about 2 min left');
  for (const f of readdirSync(work)) if (/^audio_.*\.wav$/.test(f)) rmSync(path.join(work, f), {force: true});
  const ta = Date.now();
  await renderMedia({composition, serveUrl, inputProps, codec: 'wav', outputLocation: audio + '.part.wav', ...browser, concurrency: conc, logLevel: 'error', overwrite: true});
  renameSync(audio + '.part.wav', audio);
  console.log(`Sound mixed in ${((Date.now() - ta) / 1000).toFixed(1)}s`);
}
if (left() < 25) notFinished('picture and sound done, final assembly next, about 1 min left');

// ---------------------------------------------------------------- assemble, master, deliver
const slug = (project.title || 'mograph').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'mograph';
const finalDir = path.resolve('out/final');
const workingDir = path.resolve('out/working');
mkdirSync(finalDir, {recursive: true});
let version = 1, raw, output;
const label = silent ? `silent-draft_${wantW}x${wantH}` : `${wantW}x${wantH}_60fps`;
do {
  raw = path.join(workingDir, `${slug}_raw_v${version}.mp4`);
  output = silent ? path.join(workingDir, `${slug}_${label}_v${version}.mp4`) : path.join(finalDir, `${slug}_${label}_v${version}.mp4`);
  version++;
} while (existsSync(raw) || existsSync(output));

const list = path.join(work, 'concat.txt');
writeFileSync(list, ranges.map(([a, b]) => `file '${name(a, b).replace(/'/g, "'\\''")}'`).join('\n') + '\n');
if (silent) {
  call('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-n', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', output]);
} else {
  // Picture + lossless mix in one file, then two-pass EBU R128 loudness normalisation (-14 LUFS, -2 dBTP).
  const mux = raw.replace(/\.mp4$/, '_mux.mov');
  rmSync(mux, {force: true});
  call('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-i', audio,
    '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'pcm_s16le', '-shortest', mux]);
  const measure = (file) => JSON.parse(call('ffmpeg', ['-hide_banner', '-i', file, '-af', 'loudnorm=I=-14:TP=-2:LRA=11:print_format=json', '-f', 'null', '-']).stderr.match(/\{\s*"input_i"[\s\S]*?\}/)?.[0] ?? 'null');
  let m = measure(mux);
  if (!m) { console.error('Could not read loudness measurements; nothing was overwritten.'); process.exit(1); }
  // Peak-to-loudness guard (v1.9): a linear gain to -14 LUFS cannot respect -2 dBTP when the mix has sharp peaks (synth
  // stabs, square-wave SFX, hits). Limit the peaks first so they sit ~10.5 dB above the integrated loudness, then normalise.
  if (Number(m.input_tp) - Number(m.input_i) > 11) {
    const limit = Math.min(1, Math.max(0.0625, 10 ** ((Number(m.input_i) + 10.5) / 20)));
    const limited = mux.replace(/_mux\.mov$/, '_lim.mov');
    rmSync(limited, {force: true});
    call('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', mux, '-c:v', 'copy', '-af', `alimiter=limit=${limit.toFixed(4)}:attack=2:release=60:level=disabled`, '-c:a', 'pcm_s16le', limited]);
    rmSync(mux, {force: true});
    renameSync(limited, mux);
    console.log(`Peak limiter: peaks were ${(Number(m.input_tp) - Number(m.input_i)).toFixed(1)} dB above loudness; limited before mastering.`);
    m = measure(mux);
    if (!m) { console.error('Could not read loudness measurements; nothing was overwritten.'); process.exit(1); }
  }
  // Loudness to -14 LUFS, then a 4x-oversampled -2.5 dBFS peak ceiling. AAC can still add 1–3 dB of overshoot on hard
  // synth/square waves (it is created after the limiter, so a lower ceiling does not help). The delivered file is measured
  // and, if its true peak is above -1.6 dBTP, re-encoded with a 16 kHz low-pass, and only if that is not enough, with the
  // whole mix lowered by the excess (at most 0.95 dB, which keeps the loudness inside -14 ±1 LU).
  const master = (gainDb, tame = false) => {
    const filters = `${tame ? 'lowpass=f=16000:p=2,' : ''}loudnorm=I=-14:TP=-2:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=192000,alimiter=limit=0.7499:attack=1:release=50:level=disabled,volume=${gainDb.toFixed(2)}dB,aresample=48000`;
    rmSync(output, {force: true});
    call('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-n', '-i', mux, '-c:v', 'copy', '-af', filters, '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-movflags', '+faststart', output]);
    const r = call('ffmpeg', ['-hide_banner', '-i', output, '-vn', '-af', 'loudnorm=I=-14:TP=-2:LRA=11:print_format=json', '-f', 'null', '-']);
    return Number(JSON.parse(r.stderr.match(/\{\s*"input_i"[\s\S]*?\}/)?.[0] ?? '{}').input_tp);
  };
  let tpOut = master(0);
  if (Number.isFinite(tpOut) && tpOut > -1.6) {
    console.log(`True peak ${tpOut.toFixed(2)} dBTP after AAC; re-mastering with a 16 kHz low-pass (tames AAC overshoot on square waves).`);
    tpOut = master(0, true);
  }
  if (Number.isFinite(tpOut) && tpOut > -1.6) {
    const gain = -Math.min(0.95, tpOut + 2.0);
    console.log(`True peak still ${tpOut.toFixed(2)} dBTP; re-mastering ${gain.toFixed(2)} dB lower.`);
    tpOut = master(gain, true);
  }
  if (Number.isFinite(tpOut)) console.log(`Master: -14 LUFS target, true peak ${tpOut.toFixed(2)} dBTP.`);
  call('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-n', '-i', mux, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', raw]);
  rmSync(mux, {force: true});
}
if (!existsSync(output)) { console.error('The final file was not written; cached chunks are kept.'); process.exit(1); }

const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,r_frame_rate:format=duration', '-of', 'compact', output], {encoding: 'utf8'});
console.log(probe.stdout.trim());
const dims = probe.stdout.match(/width=(\d+)\|height=(\d+)/);
if (!dims || Number(dims[1]) !== wantW || Number(dims[2]) !== wantH) {
  console.error(`FORMAT FAIL: the file is ${dims ? `${dims[1]}x${dims[2]}` : 'unreadable'}, expected ${wantW}x${wantH}. Do not deliver it.`);
  process.exit(1);
}
console.log(`${silent ? 'SILENT DRAFT READY (preview only, not a delivery)' : 'READY'}: ${output}`);
if (!silent) console.log(`Unmastered copy kept for recovery: ${raw}`);
if (!silent && project.voiceoverFile) {
  // Sync gate: the voice must sit at 0 ms in the delivered file and captions must start on the spoken phrases.
  const sc = spawnSync(process.execPath, [path.resolve('scripts/sync-check.mjs'), output, path.resolve('public', project.voiceoverFile),
    ...(existsSync(path.resolve('src/words.json')) ? [path.resolve('src/words.json')] : [])], {encoding: 'utf8'});
  process.stdout.write(sc.stdout ?? '');
  if (sc.status !== 0) console.log('SYNC FAIL: do not deliver this file. Fix the timing (re-run npm run align, check at()/endOf() cues) and render again.');
}
if (isChat() && existsSync(CHAT_OUTPUTS)) {
  const delivered = path.join(CHAT_OUTPUTS, path.basename(output));
  copyFileSync(output, delivered);
  console.log(`DELIVER: ${delivered}  (attach/present this file to the user in the chat)`);
} else if (isOffline()) {
  // v1.18 offline sandboxes (ChatGPT and other cloud agents): also drop a copy where their file panel looks.
  for (const dir of ['/mnt/data', '/mnt/user-data/outputs']) {
    try {
      if (!existsSync(dir)) continue;
      const delivered = path.join(dir, path.basename(output));
      copyFileSync(output, delivered);
      console.log(`DELIVER: ${delivered}  (attach/present this file to the user)`);
      break;
    } catch {}
  }
  console.log(`DELIVER FILE: ${output}  (offline sandbox: give the user this MP4 the way this app shares files)`);
}
console.log(`Total ${elapsed().toFixed(0)} s.`);
