#!/usr/bin/env node
// SFX guard (v1.16): no sound effect may play louder than the voice-over.
//   npm run sfx-guard            measure every sfxCues entry against the VO at that moment, write `gainMax` caps
//   npm run sfx-guard -- --check report only; exit 1 when a cue (at its current gain) is too loud
// render-safe runs it automatically before rendering. Never edits the VO or the `gain` you chose: SfxTrack plays
// min(gain, gainMax), so the plan stays readable and the cap can be removed by deleting gainMax.
//
// Measure (both VO and each SFX file the same way): mono 16 kHz, K-weighting approximation (high-pass 40 Hz +
// +4 dB shelf above 1.5 kHz), 400 ms RMS windows every 50 ms (≈ EBU "momentary") + sample peak.
// Reference = the VO's typical speech level (median momentary of its speech) and its speech peaks (p95), not the
// instantaneous VO level, so word tails and breaths don't over-tighten the cap. Per cue, over the time it sounds:
//   while the VO speaks:   SFX momentary ≤ speech − 6 dB   and   SFX peak ≤ speech peak − 3 dB
//   in VO pauses:          SFX momentary ≤ speech − 2 dB   and   SFX peak ≤ speech peak − 1 dB
import {spawnSync} from 'node:child_process';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const quiet = args.includes('--quiet');
const planPath = path.resolve('src/audio-plan.json');
const project = JSON.parse(readFileSync('src/project.json', 'utf8'));
if (!existsSync(planPath)) { if (!quiet) console.log('sfx-guard: no src/audio-plan.json, nothing to check.'); process.exit(0); }
const plan = JSON.parse(readFileSync(planPath, 'utf8'));
const cues = Array.isArray(plan.sfxCues) ? plan.sfxCues : [];
if (!project.voiceoverFile || cues.length === 0) { if (!quiet) console.log('sfx-guard: no VO or no SFX cues, nothing to check.'); process.exit(0); }

const SR = 16000, WIN = SR * 0.4, HOP = SR * 0.05;
const decode = (file) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(SR),
    '-af', 'highpass=f=40,treble=g=4:f=1500', '-f', 'f32le', 'pipe:1'], {encoding: null, maxBuffer: 1 << 30, windowsHide: true});
  if (r.status !== 0) throw new Error(`sfx-guard cannot decode ${file}: ${r.stderr?.toString().slice(-400)}`);
  const b = r.stdout;
  return new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4));
};
const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));
/** momentary (400 ms RMS, 50 ms hop) and peak per hop, in dB */
const envelope = (x) => {
  const n = Math.max(1, Math.ceil(x.length / HOP));
  const m = new Float64Array(n), pk = new Float64Array(n);
  // prefix sums of squares for O(1) windows
  const sq = new Float64Array(x.length + 1);
  for (let i = 0; i < x.length; i++) sq[i + 1] = sq[i] + x[i] * x[i];
  for (let k = 0; k < n; k++) {
    const a = k * HOP, b = Math.min(x.length, a + WIN);
    m[k] = db(Math.sqrt((sq[b] - sq[a]) / Math.max(1, b - a)));
    let p = 0;
    for (let i = a; i < Math.min(x.length, a + HOP); i++) p = Math.max(p, Math.abs(x[i]));
    pk[k] = db(p);
  }
  return {m, pk};
};
const pct = (arr, q) => { const s = [...arr].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : -120; };

const vo = envelope(decode(path.resolve('public', project.voiceoverFile)));
const loudest = Math.max(...vo.m);
const speechWins = [...vo.m].filter((v) => v > loudest - 20);
const voRef = pct(speechWins, 0.5);           // typical speech momentary
const voPk95 = pct([...vo.pk].filter((v, k) => vo.m[k] > loudest - 20), 0.95);
const speaking = (k) => vo.m[k] > voRef - 14;

const cache = new Map();
const sfxInfo = (asset) => {
  if (cache.has(asset)) return cache.get(asset);
  const file = path.resolve('public', asset);
  if (!existsSync(file)) { cache.set(asset, null); return null; }
  const e = envelope(decode(file));
  // where it is actually audible: hops within 30 dB of its own maximum
  const top = Math.max(...e.m);
  const active = [...e.m].map((v, k) => (v > top - 30 ? k : -1)).filter((k) => k >= 0);
  const info = {e, top, peak: Math.max(...e.pk), last: active.length ? active[active.length - 1] : 0};
  cache.set(asset, info);
  return info;
};

let changed = false;
const rows = [];
cues.forEach((c, i) => {
  const s = sfxInfo(c.asset);
  if (!s) { rows.push({i, time: c.time, asset: c.asset, note: 'MISSING asset'}); return; }
  const k0 = Math.round((c.time * SR) / HOP);
  let need = Infinity; // dB of gain allowed
  let reason = '';
  for (let j = 0; j <= s.last; j++) {
    const k = k0 + j;
    const sm = s.e.m[j], sp = s.e.pk[j];
    if (sm < s.top - 30) continue;
    const talk = k < vo.m.length && speaking(k);
    const lm = voRef - (talk ? 6 : 2);
    const lp = voPk95 - (talk ? 3 : 1);
    const allow = Math.min(lm - sm, lp - sp);
    if (allow < need) { need = allow; reason = talk ? 'over speech' : 'in a pause'; }
  }
  const capGain = Math.min(1, Math.pow(10, need / 20));
  const gain = c.gain ?? 0.25;
  const over = db(gain) - need; // >0 means the chosen gain alone would be too loud
  const eff = Math.min(gain, c.gainMax ?? Infinity);
  const overNow = db(eff) - need; // what actually plays now (gain capped by an existing gainMax)
  rows.push({i, time: c.time, asset: c.asset, gain, cap: capGain, over, overNow, reason});
  if (!check) {
    const want = over > 0.25 ? Number(capGain.toFixed(4)) : undefined;
    if (want !== c.gainMax) { changed = true; if (want === undefined) delete c.gainMax; else c.gainMax = want; }
  }
});

// --check: what plays now (after any gainMax) · write mode: which cues get capped
const loud = rows.filter((r) => (check ? r.overNow : r.over) > 0.25);
if (check) {
  console.log(`sfx-guard --check: ${cues.length} cues · ${loud.length ? `${loud.length} would play louder than the VO allows (run npm run sfx-guard)` : 'all under the voice-over'}`);
} else if (!quiet || loud.length) {
  console.log(`sfx-guard: ${cues.length} cues · VO speech ≈ ${voRef.toFixed(1)} dB momentary · ${loud.length} capped under the voice-over (gain kept, gainMax set)`);
}
for (const r of loud.sort((a, b) => (check ? b.overNow - a.overNow : b.over - a.over)).slice(0, quiet ? 5 : 12)) {
  console.log(`  ${r.time.toFixed(2)}s ${path.basename(r.asset)}  gain ${r.gain} → max ${r.cap.toFixed(3)}  (${(check ? r.overNow : r.over).toFixed(1)} dB over, ${r.reason})`);
}
for (const r of rows.filter((r) => r.note)) console.log(`  ${r.time}s ${r.asset}: ${r.note}`);
if (check) process.exit(loud.length ? 1 : 0);
if (changed) {
  writeFileSync(planPath, JSON.stringify(plan, null, 2) + '\n');
  console.log(`sfx-guard: wrote gainMax caps to src/audio-plan.json (SfxTrack plays min(gain, gainMax)).`);
}
