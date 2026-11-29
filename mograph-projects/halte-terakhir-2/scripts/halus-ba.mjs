#!/usr/bin/env node
// HALUS before/after sheet (v1.16): renders each look's demo twice — {halus: "off"} and the default — and puts them
// side by side (540×960 each) under a label strip.
//   npm run halus-ba -- MABAR CHAT          some looks
//   npm run halus-ba -- --all               every look (22 kits + KIT = MIDNIGHT/MINIATUR KitGallery) + one joined file
//   add --wide for the 16:9 demos (960×540 each)
// Output: out/halus-ba/<LOOK>.mp4 (and out/halus-ba/SEMUA.mp4 with --all). QA only, never a delivery.
import path from 'node:path';
import {mkdirSync, existsSync, writeFileSync, rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {browserOptions} from './remotion-env.mjs';

const args = process.argv.slice(2);
const wide = args.includes('--wide');
const all = args.includes('--all');
const LOOKS = ['ARSIP', 'BLUEPRINT', 'SKETSA', 'HIKAYAT', 'GEOMETRIK', 'TERMINAL', 'LANTANG', 'FLATLIFE', 'CAIR', 'PETA', 'KLIPING', 'LEMPUNG',
  'KASET', 'PIKSEL', 'TITIK', 'MABAR', 'BABAD', 'SEMESTA', 'TUBUH', 'CHAT', 'ANGKA', 'PAPAN', 'KIT'];
const ids = all ? LOOKS : args.filter((a) => !a.startsWith('--')).map((a) => a.toUpperCase());
if (!ids.length) { console.error('Usage: npm run halus-ba -- <LOOK…> | --all [--wide]'); process.exit(2); }

const {renderMedia, renderStill, selectComposition, openBrowser} = await import('@remotion/renderer');
const browser = browserOptions();
// own bundle per run (several people/agents may run this at once in the same project)
const {bundle} = await import('@remotion/bundler');
const bundleDir = path.resolve(`out/working/bundle-ba-${process.pid}`);
const serveUrl = await bundle({entryPoint: path.resolve('src/index.ts'), publicDir: path.resolve('public'), outDir: bundleDir, onProgress: () => {}});
const puppeteerInstance = await openBrowser('chrome', browser.browserExecutable ? {browserExecutable: browser.browserExecutable} : {});
const out = path.resolve('out/halus-ba' + (wide ? '-wide' : ''));
const tmp = path.join(out, `tmp-${process.pid}`);
mkdirSync(tmp, {recursive: true});
const ff = (argv) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...argv], {encoding: 'utf8'}); if (r.status !== 0) throw new Error(r.stderr); };
const half = wide ? '960:540' : '540:960';
const done = [];
for (const id of ids) {
  const comp = id === 'KIT' ? (wide ? 'KitGalleryWide' : 'KitGallery') : `Look-${id}${wide ? '-Wide' : ''}`;
  const title = id === 'KIT' ? 'MIDNIGHT+MINIATUR' : id;
  const t0 = Date.now();
  const files = [];
  for (const [tag, inputProps] of [['off', {halus: 'off'}], ['on', {}]]) {
    const composition = await selectComposition({serveUrl, id: comp, inputProps, puppeteerInstance, logLevel: 'error'});
    const file = path.join(tmp, `${id}_${tag}.mp4`);
    await renderMedia({composition, serveUrl, inputProps, codec: 'h264', outputLocation: file, muted: true, overwrite: true, scale: 0.5,
      crf: 18, x264Preset: 'veryfast', imageFormat: 'jpeg', jpegQuality: 92, puppeteerInstance, logLevel: 'error'});
    files.push(file);
  }
  const labelC = await selectComposition({serveUrl, id: 'HalusLabel', inputProps: {title}, puppeteerInstance, logLevel: 'error'});
  const label = path.join(tmp, `${id}_label.png`);
  await renderStill({serveUrl, composition: {...labelC, width: wide ? 1936 : 1096}, inputProps: {title}, output: label, puppeteerInstance, logLevel: 'error'});
  const dest = path.join(out, `${id}.mp4`);
  const w = wide ? 1936 : 1096;
  ff(['-i', files[0], '-i', files[1], '-i', label, '-filter_complex',
    `[0:v]scale=${half},setsar=1[a];[1:v]scale=${half},setsar=1[b];[a][b]hstack=2,pad=${w}:ih:8:0:0x1B1438[ab];[2:v]scale=${w}:70[l];[l][ab]vstack=2,format=yuv420p[v]`,
    '-map', '[v]', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-tune', 'animation', '-r', '60', dest]);
  done.push(dest);
  console.log(`${id}: ${((Date.now() - t0) / 1000).toFixed(0)}s → ${dest}`);
}
await puppeteerInstance.close({silent: true});
if (all && done.length > 1) {
  const list = path.join(tmp, 'list.txt');
  writeFileSync(list, done.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n') + '\n');
  const joined = path.join(out, 'SEMUA.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', joined]);
  console.log(`joined → ${joined}`);
}
if (existsSync(tmp) && !args.includes('--keep')) rmSync(tmp, {recursive: true, force: true});
rmSync(bundleDir, {recursive: true, force: true});
