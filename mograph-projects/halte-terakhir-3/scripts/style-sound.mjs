#!/usr/bin/env node
// Original, dependency-free sound for the named styles (no third-party samples, nothing downloaded).
//
//   npm run style-sfx -- arsip|blueprint|sketsa|hikayat|geometrik|terminal|lantang|flatlife|cair|peta|kliping|lempung|kaset|piksel|titik|mabar|babad|semesta|tubuh|chat|angka|papan|orbit|tajuk|cuan|konglo|batin
//       -> public/audio/sfx/<style>/*.wav  (one-shots that match the look; reference them in audio-plan sfxCues)
//   npm run style-score -- <style> src/audio-plan.json public/audio/music/<name>.wav
//       -> a music bed in that style, following the plan's sections (mood + energy) and optional styleHits.
//
// audio-plan.json additions understood here (all optional):
//   "styleHits": [{"time": 12.4, "type": "hit"}, {"time": 30.1, "type": "riser", "duration": 1.6}]
//   A section with mood "hopeful" switches the harmony to major (use it for the resolution / payoff).
//   tubuh|chat|angka|papan also read "accents": [{"time": 53.9, "type": "land"|"sting"|"deflate"}] (warm landing,
//   soft tension sting, comedic wah-wah). papan treats mood "curious" as its modal (Mesopotamia/Egypt) colour.
//   orbit|tajuk|cuan|konglo|batin (v1.19) read the same accents plus "lift" (bright lift), "hit" (playful hit), "low"
//   (short cinematic low hit), "button" (sly two-note end button); optional "gain". A section may carry "tag":
//   cuan "epic" (mock-epic) / "stop" (comic stop-time), konglo "resolve" (hold the tonic for the ending).
// Moods: playful curious energetic hopeful (bright) · reflective warm neutral (calm) · suspense tense dramatic (dark) · silence.
// Like `npm run score`, this is an honest procedural fallback: audition it and say so in the handoff.
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';

const SR = 48000;
const STYLES = ['arsip', 'blueprint', 'sketsa', 'hikayat', 'geometrik', 'terminal', 'lantang', 'flatlife', 'cair', 'peta', 'kliping', 'lempung', 'kaset', 'piksel', 'titik', 'mabar', 'babad', 'semesta', 'tubuh', 'chat', 'angka', 'papan', 'orbit', 'tajuk', 'cuan', 'konglo', 'batin'];
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const noise = () => rnd() * 2 - 1;
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const buf = (sec) => ({L: new Float32Array(Math.ceil(sec * SR)), R: new Float32Array(Math.ceil(sec * SR))});
const put = (b, i, v, pan = 0) => { if (i < 0 || i >= b.L.length) return; b.L[i] += v * Math.min(1, 1 - pan); b.R[i] += v * Math.min(1, 1 + pan); };

function writeWav(file, b, peak = 0.85) {
  const n = b.L.length; let m = 1e-9;
  for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(b.L[i]), Math.abs(b.R[i]));
  const g = peak / m; const out = Buffer.alloc(44 + n * 4);
  out.write('RIFF', 0); out.writeUInt32LE(36 + n * 4, 4); out.write('WAVE', 8); out.write('fmt ', 12);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22); out.writeUInt32LE(SR, 24);
  out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    out.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(b.L[i] * g * 32767))), 44 + i * 4);
    out.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(b.R[i] * g * 32767))), 46 + i * 4);
  }
  mkdirSync(path.dirname(file), {recursive: true});
  writeFileSync(file, out);
}

// ---------- effects ----------
function reverb(b, mixAmt = 0.25, size = 1) {
  for (const ch of ['L', 'R']) {
    const x = b[ch]; const y = new Float32Array(x.length);
    [1557, 1617, 1491, 1422].map((d) => Math.round(d * size * SR / 44100)).forEach((d, k) => {
      const dd = d + (ch === 'R' ? 23 * (k + 1) : 0); const line = new Float32Array(dd); let idx = 0, lp = 0;
      for (let i = 0; i < x.length; i++) { const o = line[idx]; lp = o * 0.75 + lp * 0.25; line[idx] = x[i] + lp * 0.8; idx = (idx + 1) % dd; y[i] += o * 0.25; }
    });
    [225, 556].forEach((d) => { const line = new Float32Array(d); let idx = 0; for (let i = 0; i < y.length; i++) { const bv = line[idx]; const o = -y[i] + bv; line[idx] = y[i] + bv * 0.5; idx = (idx + 1) % d; y[i] = o; } });
    for (let i = 0; i < x.length; i++) x[i] = x[i] * (1 - mixAmt * 0.4) + y[i] * mixAmt;
  }
}
function echo(b, sec, fb = 0.35) {
  const d = Math.round(sec * SR);
  for (const ch of ['L', 'R']) { const x = b[ch]; const off = ch === 'R' ? Math.round(d * 1.5) : d; for (let i = off; i < x.length; i++) x[i] += x[i - off] * fb * 0.7; }
}
const lowpass = (x, fc) => { const a = 1 - Math.exp((-2 * Math.PI * fc) / SR); let y = 0; for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] = y; } };
const mix = (dst, src, g = 1) => { for (let i = 0; i < dst.L.length; i++) { dst.L[i] += src.L[i] * g; dst.R[i] += src.R[i] * g; } };

// ---------- instruments ----------
function pad(b, t0, dur, notes, g, bright = 1200) {
  const n = Math.round(dur * SR), s0 = Math.round(t0 * SR);
  for (const m of notes) {
    const f = mtof(m); const tmp = new Float32Array(n + Math.round(0.9 * SR));
    for (const det of [-0.006, 0, 0.007]) { let ph = rnd(); for (let i = 0; i < tmp.length; i++) { ph += (f * (1 + det)) / SR; tmp[i] += (2 * (ph % 1) - 1) / 3; } }
    lowpass(tmp, bright); lowpass(tmp, bright * 1.5);
    for (let i = 0; i < tmp.length; i++) { const tt = i / SR; put(b, s0 + i, tmp[i] * Math.min(1, tt / 0.7) * (i < n ? 1 : Math.exp(-(i - n) / SR / 0.3)) * g / notes.length, m % 2 ? 0.2 : -0.2); }
  }
}
function ep(b, t0, dur, notes, g) {
  const s0 = Math.round(t0 * SR); const n = Math.round((dur + 1.2) * SR);
  for (const m of notes) {
    const f = mtof(m);
    for (let i = 0; i < n; i++) {
      const tt = i / SR; const env = Math.min(1, tt / 0.012) * Math.exp(-tt / 1.3) * (tt > dur ? Math.exp(-(tt - dur) / 0.25) : 1);
      const v = Math.sin(2 * Math.PI * f * tt) + 0.28 * Math.sin(4 * Math.PI * f * tt) * Math.exp(-tt / 0.4) + 0.08 * Math.sin(6 * Math.PI * f * tt);
      put(b, s0 + i, v * env * (1 + 0.12 * Math.sin(2 * Math.PI * 4.6 * tt)) * g / notes.length);
    }
  }
}
function pluck(b, t0, m, g, decay = 0.996, pan = 0, dur = 1.6, bright = 0.5) {
  const N = Math.max(2, Math.round(SR / mtof(m))); const line = new Float32Array(N);
  for (let i = 0; i < N; i++) line[i] = noise();
  let lp = 0; for (let i = 0; i < N; i++) { lp += bright * (line[i] - lp); line[i] = lp; }
  const s0 = Math.round(t0 * SR); const n = Math.round(dur * SR); let idx = 0;
  for (let i = 0; i < n; i++) { const nx = (idx + 1) % N; const v = line[idx]; line[idx] = 0.5 * (line[idx] + line[nx]) * decay; idx = nx; put(b, s0 + i, v * g * Math.min(1, (n - i) / 2000), pan); }
}
function bass(b, t0, m, dur, g) {
  const f = mtof(m); const s0 = Math.round(t0 * SR);
  for (let i = 0; i < (dur + 0.15) * SR; i++) { const tt = i / SR; put(b, s0 + i, (Math.sin(2 * Math.PI * f * tt) + 0.25 * Math.sin(4 * Math.PI * f * tt)) * Math.min(1, tt / 0.01) * Math.exp(-tt / (dur * 0.9)) * (tt > dur ? Math.exp(-(tt - dur) / 0.05) : 1) * g); }
}
function kick(b, t0, g) { const s0 = Math.round(t0 * SR); let ph = 0; for (let i = 0; i < 0.35 * SR; i++) { const tt = i / SR; ph += (45 + 85 * Math.exp(-tt / 0.03)) / SR; put(b, s0 + i, Math.sin(2 * Math.PI * ph) * Math.exp(-tt / 0.12) * g); } }
function hat(b, t0, g, len = 0.03) { const s0 = Math.round(t0 * SR); let prev = 0; for (let i = 0; i < len * 4 * SR; i++) { const x = noise(); put(b, s0 + i, (x - prev) * Math.exp(-i / SR / len) * g, 0.25); prev = x; } }
function brush(b, t0, g) { const s0 = Math.round(t0 * SR); let lp = 0, prev = 0; for (let i = 0; i < 0.25 * SR; i++) { lp += 0.25 * (noise() - lp); put(b, s0 + i, (lp - prev) * Math.exp(-i / SR / 0.08) * g * 2, -0.15); prev = lp; } }
function tick(b, t0, g, f = 2400, pan = 0) { const s0 = Math.round(t0 * SR); for (let i = 0; i < 0.03 * SR; i++) { const tt = i / SR; put(b, s0 + i, (Math.sin(2 * Math.PI * f * tt) * 0.6 + noise() * 0.4) * Math.exp(-tt / 0.006) * g, pan); } }
function crackle(b, from, to, g) {
  for (let t = from; t < to; t += 0.02) if (rnd() < 0.12) { const s0 = Math.round(t * SR) + Math.floor(rnd() * 800); const a = (0.3 + rnd()) * g; for (let i = 0; i < 40; i++) put(b, s0 + i, noise() * a * Math.exp(-i / 8), rnd() - 0.5); }
  let lp = 0; for (let i = Math.round(from * SR); i < Math.min(b.L.length, to * SR); i++) { lp += 0.02 * (noise() - lp); put(b, i, lp * g * 0.6); }
}
function riser(b, t0, dur, g) { const s0 = Math.round(t0 * SR); let lp = 0; for (let i = 0; i < dur * SR; i++) { const k = i / (dur * SR); lp += (0.01 + 0.3 * k) * (noise() - lp); put(b, s0 + i, lp * k * k * g); } }
function hit(b, t0, g, root = 38) { pad(b, t0, 1.6, [root, root + 12, root + 19], g * 1.5, 700); kick(b, t0, g * 1.4); const s0 = Math.round(t0 * SR); for (let i = 0; i < 0.6 * SR; i++) put(b, s0 + i, noise() * Math.exp(-i / SR / 0.12) * g * 0.35); }

// ---------- styles: one instrument set each, driven by the plan's moods ----------
const GROUP = {playful: 'bright', curious: 'bright', energetic: 'bright', hopeful: 'major', reflective: 'calm', warm: 'calm', neutral: 'calm', suspense: 'dark', tense: 'dark', dramatic: 'dark', silence: 'silence'};

function scoreArsip(plan, b, wet, at) {
  const beat = 60 / 84, bar = beat * 4;
  const minor = [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]];
  const major = [[50, 54, 57], [55, 59, 62], [47, 50, 54], [45, 49, 52]];
  crackle(b, 0, plan.durationSeconds, 0.05);
  for (let t = 0, k = 0; t < plan.durationSeconds; t += bar, k++) {
    const s = at(t + 0.01); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const chord = (gr === 'major' ? major : minor)[k % 4];
    pad(b, t, bar, chord.map((m) => m + 12), 0.16 * e, gr === 'dark' ? 750 : 1100); pad(wet, t, bar, chord.map((m) => m + 12), 0.08 * e, 900);
    const eighths = gr === 'dark' && s.energy > 0.55;
    for (let q = 0; q < (eighths ? 8 : 4); q++) {
      const tt = t + q * (eighths ? beat / 2 : beat); const sq = at(tt); const g2 = GROUP[sq.mood]; if (g2 === 'silence') continue;
      if (g2 !== 'calm') pluck(b, tt, chord[0] - 12 + [0, 7, 12, 7][q % 4], 0.42 * (0.4 + 0.6 * sq.energy), 0.993, -0.1, 0.9, 0.35);
      tick(b, tt, 0.06 * (g2 === 'calm' ? 0.5 : 1), q % 2 ? 2600 : 2100, 0.3);
    }
    if (k % 2 === 0 && gr !== 'major') [[0, 74], [1.5, 77], [2.5, 76], [3, 69]].forEach(([o, m]) => { pluck(b, t + o * beat, m, 0.2 * e, 0.997, 0.25, 2, 0.7); pluck(wet, t + o * beat, m, 0.16 * e, 0.997, 0.25, 2, 0.7); });
    if (gr === 'major' && k % 2 === 0) [0, 0.5, 1, 1.5].forEach((o, i) => pluck(b, t + o, [74, 78, 81, 86][i], 0.22 * e, 0.998, 0.2, 2.5, 0.7));
  }
}
function scoreBlueprint(plan, b, wet, at) {
  const beat = 60 / 110, bar = beat * 4, s16 = beat / 4;
  const minor = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  const major = [[48, 52, 55], [53, 57, 60], [55, 59, 62], [48, 52, 55]];
  const tense = [[57, 60, 64], [58, 62, 65]];
  const pattern = [0, 2, 1, 2, 0, 2, 1, 3];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += bar, k++) {
    for (let n = 0; n < 16; n++) {
      const tt = t + n * s16; const s = at(tt); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
      const e = 0.4 + 0.6 * s.energy;
      const chord = gr === 'major' ? major[k % 4] : gr === 'dark' ? tense[k % 2] : minor[k % 4];
      const notes = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[0] + 24];
      const arp = gr === 'dark' ? 0.5 + 0.5 * ((tt % (bar * 2)) / (bar * 2)) : gr === 'calm' ? (n % 2 ? 0 : 0.6) : 1;
      if (arp > 0) pluck(wet, tt, notes[pattern[n % 8]], 0.16 * e * arp, 0.99, n % 2 ? 0.3 : -0.3, 0.4, 0.8);
      if (n % 4 === 0) {
        if ((gr === 'bright' || gr === 'major') && n % 8 === 0) kick(b, tt, 0.55 * e);
        bass(b, tt, chord[0] - 12, gr === 'dark' ? beat * 0.4 : beat * 0.8, 0.3 * e);
      }
      if (n % 4 === 2 && gr !== 'dark' && gr !== 'calm') hat(b, tt, 0.07 * e);
      if (gr === 'dark' && n % 2 === 0) tick(b, tt, 0.045, 3000, -0.2);
      if (n === 0) pad(b, tt, bar, chord.map((m) => m + 12), 0.1 * e, gr === 'dark' ? 1600 : 900);
    }
  }
  echo(wet, beat * 0.75, 0.35);
}
function scoreSketsa(plan, b, wet, at) {
  const beat = 60 / 80, bar = beat * 4;
  const prog = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
  const major = [[53, 57, 60, 64], [48, 52, 55, 59], [50, 53, 57, 60], [46, 50, 53, 57]];
  const melody = [72, 74, 76, 79, 76, 74, 72, 69];
  crackle(b, 0, plan.durationSeconds, 0.035);
  for (let t = 0, k = 0; t < plan.durationSeconds; t += bar, k++) {
    for (let q = 0; q < 8; q++) {
      const tt = t + q * beat / 2; const s = at(tt); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
      const e = 0.4 + 0.6 * s.energy; const chord = (gr === 'major' ? major : prog)[k % 4];
      if (q === 0) { ep(b, tt, beat * 1.5, chord.map((m) => m + 12), 0.28 * e); ep(wet, tt, beat * 1.5, chord.map((m) => m + 12), 0.15 * e); }
      if (q === 5 && gr !== 'dark') ep(b, tt, beat, chord.slice(1).map((m) => m + 12), 0.16 * e);
      if ((q === 0 || q === 5) && gr !== 'dark') bass(b, tt, chord[0] - 12, beat * 1.2, 0.28 * e);
      if (gr === 'bright' || gr === 'major') {
        if (q === 0 || q === 5) kick(b, tt + (q === 5 ? 0.04 : 0), 0.35 * e);
        if (q === 2 || q === 6) brush(b, tt + 0.02, 0.35 * e);
        hat(b, tt + (q % 2 ? 0.05 : 0), 0.035 * e, 0.02);
      }
      if ((gr === 'bright' || gr === 'major' || (gr === 'calm' && q % 4 === 0)) && (q % 2 === 0 || k % 2) && rnd() < 0.7) {
        const m = melody[(k * 3 + q) % melody.length];
        pluck(b, tt, m, 0.2 * e, 0.995, 0.3, 1.4, 0.6); pluck(wet, tt, m, 0.14 * e, 0.995, 0.3, 1.4, 0.6);
      }
      if ((gr === 'calm' || gr === 'dark') && q === 0) pad(b, tt, bar, chord.map((m) => m + 12), 0.08 * e, 800);
    }
  }
}


// ---------- v1.7 instruments: gamelan, wood, synth ----------
/** Metallophone (saron/gender/bonang): inharmonic partials, bright attack, ringing decay. */
function metal(b, t0, f, g, decay = 1.6, pan = 0, partials = [[1, 1], [2.76, 0.42], [5.4, 0.18], [8.93, 0.06]]) {
  const s0 = Math.round(t0 * SR); const n = Math.round(decay * 3 * SR);
  for (let i = 0; i < n; i++) {
    const tt = i / SR; let v = 0;
    partials.forEach(([m, amp], j) => { v += Math.sin(2 * Math.PI * f * m * tt + j) * amp * Math.exp(-tt / (decay / (1 + j * 1.4))); });
    put(b, s0 + i, v * g * Math.min(1, tt / 0.003) * (1 + 0.04 * Math.sin(2 * Math.PI * 5.5 * tt)), pan);
  }
}
/** Gong: low fundamental with slow beating partials and a long tail. */
function gong(b, t0, f, g, decay = 4) {
  const s0 = Math.round(t0 * SR); const n = Math.round(decay * 1.6 * SR);
  for (let i = 0; i < n; i++) {
    const tt = i / SR; const sw = 1 + 0.015 * Math.exp(-tt * 2);
    const v = Math.sin(2 * Math.PI * f * sw * tt) + 0.6 * Math.sin(2 * Math.PI * f * 1.003 * tt) * Math.sin(2 * Math.PI * 1.2 * tt) + 0.3 * Math.sin(2 * Math.PI * f * 2.02 * tt) * Math.exp(-tt / 1.2) + 0.12 * Math.sin(2 * Math.PI * f * 3.4 * tt) * Math.exp(-tt / 0.6);
    put(b, s0 + i, v * g * Math.min(1, tt / 0.02) * Math.exp(-tt / decay));
  }
}
/** Kendang: membrane thump with a pitch drop plus a slap. */
function kendang(b, t0, g, high = false) {
  const s0 = Math.round(t0 * SR); let ph = 0;
  for (let i = 0; i < 0.35 * SR; i++) { const tt = i / SR; ph += ((high ? 210 : 95) + (high ? 160 : 70) * Math.exp(-tt / 0.02)) / SR; put(b, s0 + i, (Math.sin(2 * Math.PI * ph) * Math.exp(-tt / (high ? 0.07 : 0.16)) + noise() * 0.25 * Math.exp(-tt / 0.01)) * g, high ? 0.2 : -0.1); }
}
/** Suling: breathy bamboo flute line (sine + breath noise + vibrato). */
function suling(b, t0, f, dur, g) {
  const s0 = Math.round(t0 * SR); let ph = 0, lp = 0;
  for (let i = 0; i < (dur + 0.3) * SR; i++) {
    const tt = i / SR; const env = Math.min(1, tt / 0.12) * (tt > dur ? Math.exp(-(tt - dur) / 0.12) : 1);
    ph += f * (1 + 0.006 * Math.sin(2 * Math.PI * 5.2 * tt) * Math.min(1, tt / 0.4)) / SR; lp += 0.08 * (noise() - lp);
    put(b, s0 + i, (Math.sin(2 * Math.PI * ph) + 0.15 * Math.sin(4 * Math.PI * ph) + lp * 0.5) * env * g, 0.15);
  }
}
/** Wooden mallet (marimba-like). */
function wood(b, t0, m, g, pan = 0) { const f = mtof(m); const s0 = Math.round(t0 * SR); for (let i = 0; i < 0.6 * SR; i++) { const tt = i / SR; put(b, s0 + i, (Math.sin(2 * Math.PI * f * tt) + 0.35 * Math.sin(2 * Math.PI * f * 4 * tt) * Math.exp(-tt / 0.02)) * Math.exp(-tt / 0.18) * g, pan); } }
function clap(b, t0, g) { const s0 = Math.round(t0 * SR); for (let k = 0; k < 3; k++) { let lp = 0, prev = 0; const o = Math.round((k * 0.011) * SR); for (let i = 0; i < 0.12 * SR; i++) { lp += 0.5 * (noise() - lp); put(b, s0 + o + i, (lp - prev) * Math.exp(-i / SR / (k === 2 ? 0.05 : 0.008)) * g, 0.1); prev = lp; } } }
/** Filtered saw voice for synth bass/lead. */
function synth(b, t0, m, dur, g, cutoff = 900, pan = 0, square = false) {
  const f = mtof(m); const s0 = Math.round(t0 * SR); const n = Math.round((dur + 0.08) * SR); let ph = 0, lp = 0, lp2 = 0;
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
  for (let i = 0; i < n; i++) {
    const tt = i / SR; ph += f / SR; const raw = square ? (ph % 1 < 0.5 ? 1 : -1) : 2 * (ph % 1) - 1;
    lp += a * (raw - lp); lp2 += a * (lp - lp2);
    put(b, s0 + i, lp2 * Math.min(1, tt / 0.005) * (tt > dur ? Math.exp(-(tt - dur) / 0.03) : Math.exp(-tt / (dur * 1.5))) * g, pan);
  }
}
const SLENDRO = (root, k) => root * 2 ** (Math.floor(k / 5) + (k % 5) * 0.24);

function scoreHikayat(plan, b, wet, at) {
  const beat = 60 / 70, gatra = beat * 4;
  const balungan = [2, 3, 2, 1, 2, 1, 5, 6, 5, 3, 2, 1, 6, 5, 3, 2];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += beat, k++) {
    const s = at(t + 0.01); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy;
    const note = balungan[k % balungan.length];
    if (k % 8 === 7 || k === 0) gong(b, t, gr === 'dark' ? 55 : 65, 0.55 * e, 4.5);
    if (k % 4 === 1 && gr !== 'dark') metal(b, t, SLENDRO(196, 5 + (note % 5)), 0.16 * e, 1.2, -0.2, [[1, 1], [1.5, 0.3], [3.9, 0.15]]);
    if (gr !== 'dark') { metal(b, t, SLENDRO(392, note), 0.22 * e, 1.0, 0.1); metal(wet, t, SLENDRO(392, note), 0.12 * e, 1.0, 0.1); }
    if (gr === 'dark') { if (k % 2 === 0) metal(b, t, SLENDRO(130, 1), 0.2 * e, 2.4, 0, [[1, 1], [2.1, 0.3]]); kendang(b, t + beat / 2, 0.4 * e, true); if (k % 4 === 3) kendang(b, t, 0.55 * e); }
    if (gr === 'bright' || gr === 'major') {
      [0, 0.5].forEach((o, j) => metal(b, t + o * beat, SLENDRO(784, (note + j * 2) % 10), 0.1 * e, 0.4, 0.3));
      if (k % 2 === 0) kendang(b, t, 0.35 * e); else kendang(b, t + beat / 2, 0.25 * e, true);
    }
    if ((gr === 'calm' || gr === 'major') && k % 8 === 0) suling(b, t + beat, SLENDRO(587, note % 5), beat * 3, 0.14 * e);
  }
  for (let t = 0; t < plan.durationSeconds; t += 0.05) { const s = at(t); if (GROUP[s.mood] === 'dark') { const i0 = Math.round(t * SR); for (let i = 0; i < 0.05 * SR; i++) put(b, i0 + i, Math.sin(2 * Math.PI * 49 * (t + i / SR)) * 0.06 * s.energy); } }
}
function scoreGeometrik(plan, b, wet, at) {
  const beat = 60 / 118, s16 = beat / 4;
  const prog = [[60, 64, 67], [57, 60, 64], [65, 69, 72], [67, 71, 74]];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s16, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 16); const chord = prog[bar % 4]; const n = k % 16;
    const drums = gr === 'bright' || gr === 'major';
    if (drums && n % 4 === 0) kick(b, t, 0.55 * e);
    if (drums && (n === 4 || n === 12)) clap(b, t, 0.35 * e);
    if (gr !== 'calm' && n % 2 === 1) hat(b, t, 0.05 * e, 0.015);
    if (gr === 'dark' && n % 4 === 0) { synth(b, t, chord[0] - 24, beat * 0.9, 0.35 * e, 300); tick(b, t, 0.05, 1800); }
    if (gr !== 'dark' && [0, 3, 6, 8, 11, 14].includes(n)) wood(wet, t, chord[[0, 1, 2, 1, 2, 0][[0, 3, 6, 8, 11, 14].indexOf(n)]] + 12, 0.2 * e, n % 2 ? 0.3 : -0.3);
    if (drums && n % 8 === 0) synth(b, t, chord[0] - 12, beat * 0.45, 0.32 * e, 700, 0, true);
  }
}
function scoreTerminal(plan, b, wet, at) {
  const beat = 60 / 96, s16 = beat / 4;
  const prog = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s16, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const chord = prog[Math.floor(k / 16) % 4]; const n = k % 16;
    if (n % 2 === 0) synth(b, t, chord[0] - 24, s16 * 1.6, 0.3 * e, gr === 'dark' ? 380 : 650);
    if (gr === 'bright' || gr === 'major') {
      synth(wet, t, [chord[0], chord[1], chord[2], chord[0] + 12][n % 4] + 12, s16 * 0.8, 0.09 * e, 2400, n % 2 ? 0.35 : -0.35, true);
      if (n % 4 === 0) kick(b, t, 0.5 * e); if (n === 4 || n === 12) clap(b, t, 0.28 * e); if (n % 2 === 1) hat(b, t, 0.05 * e, 0.012);
    }
    if (gr === 'dark' && n % 4 === 0) tick(b, t, 0.06, 3200, (rnd() - 0.5) * 0.6);
    if (gr === 'dark' && n === 0) pad(b, t, beat * 4, chord.map((m) => m - 12), 0.12 * e, 500);
    if (gr === 'calm' && n === 0) pad(b, t, beat * 4, chord, 0.1 * e, 900);
    if (rnd() < 0.04 * e) bells(wet, t, [1800 + rnd() * 2400], 0.05, 0.05);
  }
}

// ---------- v1.8 instruments + scores: LANTANG, FLATLIFE, CAIR, PETA, KLIPING ----------
/** Resonant water drop / bubble: a sine whose pitch rises fast while it dies away. */
function droplet(b, t0, f0, g, pan = 0, rise = 2.2, dur = 0.07) {
  const s0 = Math.round(t0 * SR); let ph = 0;
  for (let i = 0; i < dur * 3 * SR; i++) { const tt = i / SR; ph += f0 * (1 + rise * Math.min(1, tt / dur)) / SR; put(b, s0 + i, Math.sin(2 * Math.PI * ph) * Math.exp(-tt / (dur * 0.6)) * Math.min(1, tt / 0.001) * g, pan); }
}
function snare(b, t0, g, body = 190) {
  const s0 = Math.round(t0 * SR); let lp = 0, prev = 0;
  for (let i = 0; i < 0.25 * SR; i++) { const tt = i / SR; lp += 0.45 * (noise() - lp); put(b, s0 + i, ((lp - prev) * 0.9 * Math.exp(-tt / 0.06) + Math.sin(2 * Math.PI * body * tt) * 0.5 * Math.exp(-tt / 0.04)) * g, 0.05); prev = lp; }
}
/** 808-style sub: sine with a short pitch drop. */
function sub(b, t0, m, dur, g) {
  const f = mtof(m); const s0 = Math.round(t0 * SR); let ph = 0;
  for (let i = 0; i < (dur + 0.06) * SR; i++) { const tt = i / SR; ph += f * (1 + 0.7 * Math.exp(-tt / 0.018)) / SR; put(b, s0 + i, Math.sin(2 * Math.PI * ph) * Math.min(1, tt / 0.003) * (tt > dur ? Math.exp(-(tt - dur) / 0.02) : Math.exp(-tt / (dur * 1.4))) * g); }
}
const stab = (b, t, chord, dur, g, cutoff = 2200, pan = 0) => chord.forEach((m) => synth(b, t, m, dur, g / chord.length * 2, cutoff, pan, true));

function scoreLantang(plan, b, wet, at) {
  const beat = 60 / 120, s16 = beat / 4;
  const minor = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  const major = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s16, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 16); const n = k % 16;
    const chord = (gr === 'major' ? major : minor)[bar % 4];
    if (gr === 'bright' || gr === 'major') {
      if (n === 0 || n === 6 || n === 10) kick(b, t, 0.62 * e);
      if (n === 4 || n === 12) { clap(b, t, 0.36 * e); snare(b, t, 0.22 * e); }
      if (n % 2 === 0) hat(b, t, (n % 4 === 2 ? 0.07 : 0.04) * e, 0.012);
      if ([0, 3, 6, 10].includes(n)) sub(b, t, chord[0] - 24, s16 * 2.4, 0.5 * e);
      if ([0, 7, 10].includes(n) && (bar % 2 === 0 || n !== 7)) stab(wet, t, chord.map((m) => m + 12), s16 * 1.1, 0.11 * e, gr === 'major' ? 3200 : 2400, n === 7 ? 0.3 : -0.2);
    } else if (gr === 'dark') {
      if (n === 0) { kick(b, t, 0.6 * e); sub(b, t, chord[0] - 24, beat * 3, 0.45 * e); pad(b, t, beat * 4, chord.map((m) => m - 12), 0.1 * e, 600); }
      if (n === 8) { snare(b, t, 0.32 * e); clap(b, t, 0.2 * e); }
      if (n % 4 === 0) tick(b, t, 0.07, n % 8 ? 2100 : 2900, 0.25);
    } else {
      if (n === 0) { pad(b, t, beat * 4, chord, 0.2 * e, 1100); ep(b, t, beat * 3, chord.map((m) => m + 12), 0.2 * e); sub(b, t, chord[0] - 24, beat * 1.5, 0.3 * e); }
      if (n === 0 || n === 10) synth(wet, t, chord[n ? 2 : 1] + 12, s16 * 1.5, 0.2 * e, 1800, n ? 0.3 : -0.3, true);
      if (n === 8) kick(b, t, 0.25 * e);
      if (n % 4 === 2) hat(b, t, 0.035 * e, 0.01);
    }
  }
}
function scoreFlatlife(plan, b, wet, at) {
  const beat = 60 / 110, s8 = beat / 2;
  const prog = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
  const mel = [72, 76, 79, 76, 74, 72, 74, 67];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8; const chord = prog[bar % 4];
    if (gr === 'bright' || gr === 'major') {
      if (n === 0 || n === 3 || n === 4) bass(b, t, chord[0] - 12 + (n === 4 ? 7 : 0), s8 * 0.55, 0.32 * e);
      if (n === 2 || n === 6) chord.map((m) => m + 12).forEach((m, j) => pluck(b, t + j * 0.014, m, 0.15 * e, 0.992, -0.25 + j * 0.2, 0.6, 0.75));
      if (n === 0 || n === 4) kick(b, t, 0.36 * e);
      if (n === 4) clap(b, t, 0.22 * e);
      hat(b, t + (n % 2 ? 0.03 : 0), 0.028 * e, 0.012);
      if (n % 2 === 1 && rnd() < 0.75) wood(wet, t, mel[(bar * 3 + n) % 8] + (gr === 'major' ? 0 : 0), 0.2 * e, n % 4 === 1 ? -0.3 : 0.3);
    } else if (gr === 'dark') {
      if (n % 2 === 0) pluck(b, t, [chord[0] - 12, chord[2] - 12, chord[1] - 12, chord[2] - 12][(n / 2) % 4], 0.42 * e, 0.975, (n % 4 ? 0.2 : -0.2), 0.3, 0.5);
      if (n % 2 === 1) tick(b, t, 0.04, 2400, 0.3);
      if (n === 0 && bar % 2 === 0) pad(b, t, beat * 8, chord.map((m) => m - 12), 0.06 * e, 700);
    } else {
      if (n === 0) { ep(b, t, beat * 3, chord.map((m) => m + 12), 0.3 * e); ep(wet, t, beat * 3, chord.map((m) => m + 12), 0.14 * e); bass(b, t, chord[0] - 12, beat * 1.5, 0.3 * e); }
      if (n === 4) pluck(b, t, chord[1] + 12, 0.12 * e, 0.99, 0.2, 0.6, 0.6);
      if (n === 5 && rnd() < 0.7) wood(wet, t, mel[(bar + 2) % 8], 0.14 * e, 0.25);
    }
  }
}
function scoreCair(plan, b, wet, at) {
  const beat = 60 / 90, s8 = beat / 2;
  const prog = [[57, 60, 64, 67], [53, 57, 60, 64], [50, 53, 57, 60], [52, 55, 59, 62]];
  const major = [[53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65], [57, 60, 64, 67]];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8; const chord = (gr === 'major' ? major : prog)[bar % 4];
    if (gr === 'dark') {
      if (n === 0) { pad(b, t, beat * 4, chord.map((m) => m - 12), 0.13 * e, 520); sub(b, t, chord[0] - 24, beat * 2.5, 0.35 * e); }
      if (n === 4) droplet(wet, t, mtof(chord[1] + 12), 0.16 * e, -0.3, 1.6, 0.09);
      if (n % 2 === 1) tick(b, t, 0.025, 1800, 0.2);
      continue;
    }
    if (n === 0) { ep(b, t, beat * 3.6, chord.map((m) => m + 12), 0.22 * e); ep(wet, t, beat * 3.6, chord.map((m) => m + 12), 0.12 * e); }
    if (n === 0 || n === 5) bass(b, t, chord[0] - 12, beat * 1.6, 0.26 * e);
    if (gr === 'bright' || gr === 'major') {
      if (n === 0 || n === 5) kick(b, t, 0.34 * e);
      if (n === 4) snare(b, t, 0.12 * e, 260);
      if ([1, 3, 6, 7].includes(n) && rnd() < 0.8) droplet(wet, t, mtof(chord[(n * 3) % 4] + 24), 0.11 * e, (rnd() - 0.5) * 0.8, 1.4, 0.06);
      hat(b, t, 0.018 * e, 0.01);
    } else if (n === 6 && rnd() < 0.6) droplet(wet, t, mtof(chord[2] + 24), 0.1 * e, 0.3, 1.4, 0.07);
  }
}
function scorePeta(plan, b, wet, at) {
  const beat = 60 / 92, s16 = beat / 4;
  const minor = [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 48, 52]];
  const major = [[48, 52, 55], [53, 57, 60], [55, 59, 62], [57, 60, 64]];
  const pattern = [0, 1, 2, 1, 0, 1, 2, 3];
  const motif = [74, 72, 69, 72, 74, 77, 76, 72];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s16, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 16); const n = k % 16;
    const chord = (gr === 'major' ? major : minor)[bar % 4]; const notes = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[0] + 24];
    if (n === 0) { pad(b, t, beat * 4, chord, (gr === 'dark' ? 0.14 : 0.1) * e, gr === 'dark' ? 600 : 1000); pad(wet, t, beat * 4, chord.map((m) => m + 12), 0.05 * e, 1400); }
    if (n === 0 || n === 8) bass(b, t, chord[0] - 12, beat * 1.6, 0.28 * e);
    if (gr === 'bright' || gr === 'major') {
      if (n % 2 === 0) pluck(b, t, notes[pattern[(n / 2) % 8]], 0.18 * e, 0.985, n % 4 ? 0.25 : -0.25, 0.35, 0.45);
      if (n === 0 || n === 8) kick(b, t, 0.3 * e);
      if (n % 4 === 2) hat(b, t, 0.03 * e, 0.01);
      if ([0, 6, 10].includes(n) && (bar % 2 === 0 || n === 0)) { const m = motif[(bar * 3 + n) % 8] + (gr === 'major' ? 0 : -2); ep(b, t, beat, [m], 0.16 * e); ep(wet, t, beat, [m], 0.1 * e); }
    } else if (gr === 'dark') {
      if (n === 0 || n === 12) { kick(b, t, 0.5 * e); bass(b, t, chord[0] - 24, beat, 0.3 * e); }
      if (n % 2 === 0) pluck(b, t, chord[0] + (n % 4 ? 7 : 0), 0.16 * e, 0.98, 0, 0.25, 0.4);
      if (n % 4 === 0) tick(b, t, 0.05, 2200, -0.2);
    } else {
      if (n % 4 === 0) { const m = notes[(n / 4 + bar) % 4]; ep(b, t, beat * 1.2, [m], 0.16 * e); ep(wet, t, beat * 1.2, [m], 0.1 * e); }
    }
  }
}
function scoreKliping(plan, b, wet, at) {
  const beat = 60 / 86, s16 = beat / 4;
  const prog = [[57, 60, 64, 67], [50, 53, 57, 60], [55, 59, 62, 65], [52, 55, 59, 62]];
  const major = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [55, 59, 62, 65]];
  crackle(b, 0, plan.durationSeconds, 0.045);
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s16, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 16); const n = k % 16; const chord = (gr === 'major' ? major : prog)[bar % 4];
    const tt = t + (n % 4 === 2 ? s16 * 0.33 : 0);
    if (n === 0) { ep(b, t, beat * 3.6, chord.map((m) => m + 12), 0.2 * e); ep(wet, t, beat * 3.6, chord.map((m) => m + 12.1), 0.08 * e); }
    if (gr === 'bright' || gr === 'major') {
      if (n === 0 || n === 7 || n === 10) kick(b, t, 0.5 * e);
      if (n === 4 || n === 12) { snare(b, t, 0.3 * e, 170); clap(b, t, 0.12 * e); }
      if (n % 2 === 0) hat(b, tt, (n % 4 ? 0.045 : 0.03) * e, 0.014);
      if (n === 0 || n === 10) bass(b, t, chord[0] - 12, beat * 1.2, 0.3 * e);
    } else if (gr === 'dark') {
      if (n === 0) { kick(b, t, 0.45 * e); bass(b, t, chord[0] - 12, beat * 3, 0.26 * e); }
      if (n === 8) snare(b, t, 0.18 * e, 150);
      if (n % 4 === 2) tick(b, tt, 0.04, 2000, 0.2);
    } else {
      if (n === 0) { bass(b, t, chord[0] - 12, beat * 2, 0.28 * e); ep(b, t, beat * 3.6, chord.map((m) => m + 12), 0.12 * e); }
      if (n === 8) kick(b, t, 0.22 * e);
      if (n % 4 === 2) hat(b, tt, 0.03 * e, 0.012);
    }
  }
}

// ---------- v1.9 instruments + scores: LEMPUNG, KASET, PIKSEL, TITIK ----------
/** Toy piano / glockenspiel: bright inharmonic bell with a quick decay. */
const toy = (b, t0, m, g, pan = 0) => bells(b, t0, [mtof(m), mtof(m) * 2.76, mtof(m) * 5.4].map((f) => f), g, 0.35);
/** Reedy woodwind (clarinet-ish): odd harmonics, breathy attack, gentle vibrato. */
function reed(b, t0, m, dur, g, pan = 0.1) {
  const f = mtof(m); const s0 = Math.round(t0 * SR); let ph = 0, lp = 0;
  for (let i = 0; i < (dur + 0.15) * SR; i++) {
    const tt = i / SR; const env = Math.min(1, tt / 0.05) * (tt > dur ? Math.exp(-(tt - dur) / 0.06) : 1);
    ph += f * (1 + 0.005 * Math.sin(2 * Math.PI * 5 * tt) * Math.min(1, tt / 0.3)) / SR; lp += 0.05 * (noise() - lp);
    const v = Math.sin(2 * Math.PI * ph) + 0.33 * Math.sin(6 * Math.PI * ph) + 0.12 * Math.sin(10 * Math.PI * ph);
    put(b, s0 + i, (v * 0.8 + lp * 0.3) * env * g, pan);
  }
}
/** Triangle wave (chiptune bass). */
function tri(b, t0, m, dur, g, pan = 0) {
  const f = mtof(m); const s0 = Math.round(t0 * SR); let ph = 0;
  for (let i = 0; i < (dur + 0.01) * SR; i++) { const tt = i / SR; ph += f / SR; const x = ph % 1; put(b, s0 + i, (x < 0.5 ? 4 * x - 1 : 3 - 4 * x) * (tt > dur ? 0 : 1) * Math.min(1, tt / 0.002) * g, pan); }
}
/** Pulse wave with a duty cycle (chiptune lead), no filtering. */
function pulse(b, t0, m, dur, g, duty = 0.25, pan = 0, slide = 0) {
  const f = mtof(m); const s0 = Math.round(t0 * SR); let ph = 0;
  for (let i = 0; i < dur * SR; i++) { const tt = i / SR; ph += f * (1 + slide * tt) / SR; put(b, s0 + i, ((ph % 1) < duty ? 1 : -1) * Math.min(1, tt / 0.002) * Math.min(1, (dur - tt) / 0.01) * g, pan); }
}
/** 1-bit noise drum (chiptune hat/snare). */
function chipNoise(b, t0, dur, g, pan = 0) { const s0 = Math.round(t0 * SR); let v = 0; for (let i = 0; i < dur * SR; i++) { if (i % 6 === 0) v = rnd() < 0.5 ? 1 : -1; put(b, s0 + i, v * Math.exp(-i / SR / (dur / 3)) * g, pan); } }
/** Gated-reverb 80s snare. */
function gated(b, t0, g) { snare(b, t0, g); const s0 = Math.round(t0 * SR); let lp = 0; for (let i = 0; i < 0.22 * SR; i++) { lp += 0.3 * (noise() - lp); put(b, s0 + i, lp * g * 0.6 * (i < 0.18 * SR ? 1 : Math.exp(-(i - 0.18 * SR) / SR / 0.01)), 0.1); } }
/** Soft sine pluck for generative arps. */
function sinePluck(b, t0, m, g, decay = 0.9, pan = 0) { const f = mtof(m); const s0 = Math.round(t0 * SR); for (let i = 0; i < decay * 3 * SR; i++) { const tt = i / SR; put(b, s0 + i, (Math.sin(2 * Math.PI * f * tt) + 0.2 * Math.sin(4 * Math.PI * f * tt) * Math.exp(-tt / 0.1)) * Math.exp(-tt / decay) * Math.min(1, tt / 0.004) * g, pan); } }

function scoreLempung(plan, b, wet, at) {
  const beat = 60 / 100, s8 = beat / 2;
  const prog = [[60, 64, 67], [65, 69, 72], [62, 65, 69], [67, 71, 74]];
  const mel = [76, 79, 81, 79, 76, 74, 72, 74];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8; const chord = prog[bar % 4];
    if (gr === 'bright' || gr === 'major') {
      if (n === 0 || n === 4) pluck(b, t, chord[0] - 24 + (n === 4 ? 7 : 0), 0.4 * e, 0.985, -0.1, 0.5, 0.35);
      if (n === 2 || n === 6) wood(b, t, 84, 0.16 * e, 0.3);
      if (n % 2 === 1) hat(b, t, 0.025 * e, 0.012);
      if (n === 4) brush(b, t, 0.3 * e);
      if ((n === 1 || n === 3 || n === 5 || n === 7) && rnd() < 0.7) { toy(b, t, mel[(bar * 3 + n) % 8], 0.16 * e, 0.2); toy(wet, t, mel[(bar * 3 + n) % 8], 0.08 * e, 0.2); }
      if (gr === 'major' && n === 0 && bar % 2 === 0) reed(wet, t, chord[2], beat * 1.6, 0.08 * e);
    } else if (gr === 'dark') {
      if (n % 2 === 0) pluck(b, t, [chord[0] - 24, chord[1] - 24, chord[0] - 17, chord[1] - 24][(n / 2) % 4], 0.38 * e, 0.97, 0, 0.25, 0.3);
      if (n % 2 === 1) tick(b, t, 0.05, 2300, 0.25);
      if (n === 0 && bar % 2 === 0) reed(b, t, chord[0] - 12, beat * 3, 0.07 * e, -0.2);
    } else {
      if (n === 0) { reed(b, t, chord[1], beat * 1.8, 0.1 * e); reed(wet, t, chord[1], beat * 1.8, 0.05 * e); pluck(b, t, chord[0] - 24, 0.3 * e, 0.985, 0, 0.6, 0.35); }
      if (n === 4) toy(b, t, chord[2] + 12, 0.12 * e, 0.25);
      if (n === 6) reed(b, t, chord[0], beat * 0.9, 0.07 * e);
    }
  }
}
function scoreKaset(plan, b, wet, at) {
  const beat = 60 / 96, s16 = beat / 4;
  const minor = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]];
  const major = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]];
  for (let i = 0; i < plan.durationSeconds * SR; i += 1) if (i % 2 === 0) put(b, i, noise() * 0.006);
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s16, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 16); const n = k % 16; const chord = (gr === 'major' ? major : minor)[bar % 4];
    if (n === 0) { ep(b, t, beat * 3.6, chord.map((m) => m + 12), 0.2 * e); ep(wet, t, beat * 3.6, chord.map((m) => m + 12), 0.12 * e); }
    if (gr === 'bright' || gr === 'major') {
      if (n === 0 || n === 10) kick(b, t, 0.55 * e);
      if (n === 4 || n === 12) gated(b, t, 0.34 * e);
      if (n % 2 === 0) hat(b, t, 0.035 * e, 0.012);
      if ([0, 3, 6, 10, 12].includes(n)) synth(b, t, chord[0] - 24, s16 * 1.8, 0.32 * e, 600);
      if (gr === 'major' && n === 0) chord.forEach((m) => synth(wet, t, m + 12, beat * 1.5, 0.05 * e, 1800, 0, false));
    } else if (gr === 'dark') {
      if (n === 0) { pad(b, t, beat * 4, chord.map((m) => m - 12), 0.13 * e, 600); synth(b, t, chord[0] - 24, beat * 3, 0.3 * e, 300); }
      if (n % 4 === 0) tick(b, t, 0.07, n % 8 ? 2000 : 2800, 0.2);
      if (n === 8) kick(b, t, 0.35 * e);
    } else {
      if (n === 8) ep(b, t, beat * 1.5, [chord[1] + 12], 0.1 * e);
      if (n % 4 === 2) hat(b, t, 0.02 * e, 0.01);
    }
  }
}
function scorePiksel(plan, b, wet, at) {
  const beat = 60 / 132, s16 = beat / 4;
  const minor = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]];
  const major = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]];
  const lead = [0, 2, 4, 7, 4, 2, 0, -3];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s16, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 16); const n = k % 16; const chord = (gr === 'major' ? major : minor)[bar % 4];
    if (gr === 'bright' || gr === 'major') {
      if (n % 2 === 0) tri(b, t, chord[0] - 12 + (n % 4 === 2 ? 12 : 0), s16 * 1.6, 0.22 * e);
      pulse(wet, t, chord[n % 3] + 12, s16 * 0.8, 0.045 * e, 0.125, n % 2 ? 0.3 : -0.3);
      if (n === 0 || n === 8) chipNoise(b, t, 0.08, 0.12 * e);
      if (n === 4 || n === 12) chipNoise(b, t, 0.14, 0.16 * e, 0.1);
      if (n % 2 === 1) chipNoise(b, t, 0.025, 0.05 * e, 0.3);
      if (n % 4 === 0 && (bar % 2 === 0 || n < 8)) pulse(b, t, chord[0] + 12 + lead[(bar * 2 + n / 4) % 8], s16 * 3.2, 0.06 * e, gr === 'major' ? 0.5 : 0.25);
    } else if (gr === 'dark') {
      if (n % 4 === 0) tri(b, t, chord[0] - 12, s16 * 3, 0.22 * e);
      if (n % 2 === 0) pulse(wet, t, chord[(n / 2) % 3], s16 * 0.6, 0.04 * e, 0.125, (n % 4 ? 0.25 : -0.25));
      if (n === 8) chipNoise(b, t, 0.1, 0.1 * e);
    } else {
      if (n % 4 === 0) pulse(wet, t, chord[(n / 4) % 3] + 12, s16 * 2.5, 0.04 * e, 0.5, 0.2);
      if (n === 0) tri(b, t, chord[0] - 12, beat * 2, 0.18 * e);
    }
  }
}
function scoreTitik(plan, b, wet, at) {
  const beat = 60 / 84, s16 = beat / 4;
  const minor = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 66], [52, 55, 59, 62]];
  const major = [[60, 64, 67, 71], [65, 69, 72, 76], [57, 60, 64, 67], [67, 71, 74, 78]];
  const order = [0, 2, 1, 3, 2, 0, 3, 1];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s16, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 16); const n = k % 16; const chord = (gr === 'major' ? major : minor)[bar % 4];
    if (n === 0) { pad(b, t, beat * 4, chord.slice(0, 3), (gr === 'dark' ? 0.13 : 0.09) * e, gr === 'dark' ? 600 : 1300); sub(b, t, chord[0] - 24, beat * 2.5, 0.28 * e); }
    if (gr === 'bright' || gr === 'major') {
      if (n % 2 === 0) { const m = chord[order[(n / 2 + bar) % 8]] + 12; sinePluck(b, t, m, 0.12 * e, 0.6, n % 4 ? 0.3 : -0.3); sinePluck(wet, t, m, 0.08 * e, 0.6); }
      if (n % 4 === 1) tick(b, t, 0.03, 4200, 0.35);
      if (n === 8) kick(b, t, 0.25 * e);
    } else if (gr === 'dark') {
      if (n === 6 || n === 14) sinePluck(wet, t, chord[3] + 12, 0.1 * e, 1.6, 0.3);
      if (n % 8 === 4) tick(b, t, 0.04, 3600, -0.3);
    } else {
      if (n % 4 === 0) sinePluck(wet, t, chord[order[(n / 4 + bar) % 8]] + 12, 0.1 * e, 1.2, 0.2);
    }
  }
}

// ---------- v1.10 score: MABAR (bouncy game-lobby pop: octave bass, claps, marimba hook, offbeat stabs) ----------
function scoreMabar(plan, b, wet, at) {
  const beat = 60 / 120, s8 = beat / 2;
  const prog = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]];
  const hook = [0, 2, 1, 2, 0, 1, 2, 1];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8; const chord = prog[bar % 4];
    if (gr === 'bright' || gr === 'major') {
      bass(b, t, chord[0] - 24 + (n % 2 ? 12 : 0), s8 * 0.45, 0.3 * e);
      if (n === 0 || n === 4) kick(b, t, 0.4 * e);
      if (n === 2 || n === 6) clap(b, t, 0.24 * e);
      hat(b, t + (n % 2 ? 0.025 : 0), 0.026 * e, 0.01);
      if (n % 2 === 1) chord.map((m) => m + 12).forEach((m, j) => pluck(b, t + j * 0.006, m, 0.09 * e, 0.985, -0.2 + j * 0.2, 0.25, 0.85));
      if (bar % 2 === 0 || n < 4) wood(wet, t, chord[hook[n]] + 12 + (gr === 'major' && n === 7 ? 12 : 0), 0.19 * e, n % 2 ? 0.3 : -0.3);
      if (gr === 'major' && n === 0) sinePluck(wet, t, chord[2] + 24, 0.08 * e, 0.6, 0.25);
    } else if (gr === 'dark') {
      if (n % 2 === 0) pluck(b, t, [chord[0] - 12, chord[1] - 12, chord[2] - 12, chord[1] - 12][(n / 2) % 4], 0.38 * e, 0.97, n % 4 ? 0.25 : -0.25, 0.22, 0.45);
      if (n % 2 === 1) tick(b, t, 0.035, 2600, 0.3);
      if (n === 0 || n === 4) kick(b, t, 0.22 * e);
      if (n === 0 && bar % 2 === 0) pad(b, t, beat * 8, chord.map((m) => m - 12), 0.05 * e, 600);
    } else {
      if (n === 0) { ep(b, t, beat * 3, chord.map((m) => m + 12), 0.26 * e); bass(b, t, chord[0] - 24, beat * 1.5, 0.26 * e); }
      if (n === 3 || n === 6) wood(wet, t, chord[hook[(bar + n) % 8]] + 12, 0.13 * e, n === 3 ? -0.25 : 0.25);
      if (n === 4) hat(b, t, 0.02 * e, 0.01);
    }
  }
}

// BABAD: comic history march (104 BPM): tuba-ish bass on 1 & 3, snare on 2 & 4, pizzicato chords, a bonang-like toy-bell
// hook answered by a reed; dark sections = pizzicato ostinato + low drum; calm = pad + plucks.
function scoreBabad(plan, b, wet, at) {
  const beat = 60 / 104, s8 = beat / 2;
  const brightP = [[53, 57, 60], [48, 52, 55], [50, 53, 57], [46, 50, 53]];
  const darkP = [[50, 53, 57], [46, 50, 53], [53, 57, 60], [45, 49, 52]];
  const majorP = [[53, 57, 60], [46, 50, 53], [48, 52, 55], [53, 57, 60]];
  const hookB = [72, 69, 72, 74, 72, 69, 65, 67];
  const hookD = [69, 65, 62, 65, 64, 61, 57, 61];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8;
    if (gr === 'bright' || gr === 'major') {
      const ch = (gr === 'major' ? majorP : brightP)[bar % 4];
      if (n === 0) bass(b, t, ch[0] - 12, beat * 0.8, 0.42 * e);
      if (n === 4) bass(b, t, ch[0] - 5, beat * 0.8, 0.36 * e);
      if (n === 0 || n === 4) kick(b, t, 0.2 * e);
      if (n === 2 || n === 6) { snare(b, t, 0.18 * e); ch.forEach((m, j) => pluck(b, t + j * 0.008, m + 12, 0.1 * e, 0.982, -0.25 + j * 0.25, 0.3, 0.9)); }
      if (n === 7 && bar % 2 === 1) { snare(b, t, 0.07 * e); snare(b, t + s8 / 2, 0.09 * e); }
      tick(b, t + (n % 2 ? 0.02 : 0), 0.022 * e, 3000, 0.3);
      if (bar % 2 === 0) toy(wet, t, hookB[n] + (gr === 'major' && n === 7 ? 5 : 0), 0.11 * e, n % 2 ? 0.3 : -0.3);
      else if (n % 2 === 0) reed(wet, t, hookB[(n + 2) % 8] - 12, s8 * 1.6, 0.07 * e, 0.15);
      if (gr === 'major' && n === 0) stab(b, t, ch.map((m) => m + 12), beat * 0.6, 0.12 * e, 2600);
    } else if (gr === 'dark') {
      const ch = darkP[bar % 4];
      if (n % 2 === 0) pluck(b, t, [ch[0] - 12, ch[1] - 12, ch[2] - 12, ch[1] - 12][(n / 2) % 4], 0.34 * e, 0.975, n % 4 ? 0.25 : -0.25, 0.25, 0.45);
      if (n === 0 || n === 3 || n === 6) kick(b, t, 0.18 * e);
      if (n === 0 && bar % 2 === 0) pad(b, t, beat * 8, ch.map((m) => m - 12), 0.06 * e, 600);
      if (n === 4 && bar % 2 === 1) toy(wet, t, hookD[bar % 8], 0.08 * e, 0.2);
      tick(b, t, 0.018, 2600, 0.3);
    } else {
      const ch = brightP[bar % 4];
      if (n === 0) { pad(b, t, beat * 4, ch, 0.08 * e, 900); bass(b, t, ch[0] - 12, beat * 1.5, 0.25 * e); }
      if (n % 2 === 1) pluck(wet, t, ch[(n >> 1) % 3] + 12, 0.12 * e, 0.99, n % 4 === 1 ? -0.3 : 0.3, 0.6, 0.7);
      if (n === 0 && bar % 2 === 0) reed(wet, t, hookB[bar % 8] - 12, beat * 3, 0.08 * e, 0.1);
    }
  }
}

// SEMESTA: warm cinematic picture-book score (76 BPM). Bright = felt-piano arpeggios + soft pulse + celesta motif;
// major = fuller pad + octave celesta; calm = slow felt piano over strings; dark (night/myth) = low drone, soft gong,
// sparse slendro metallophone and a kendang heartbeat (Javanese colour for the Kala Rahu legend).
function felt(b, t0, m, g, dur = 2.2, pan = 0) {
  const f = mtof(m); const s0 = Math.round(t0 * SR); const n = Math.round(dur * SR); const tau = 0.7 + 180 / f;
  for (let i = 0; i < n; i++) {
    const tt = i / SR; const env = Math.min(1, tt / 0.006) * Math.exp(-tt / tau) * Math.min(1, (n - i) / 3000);
    const v = Math.sin(2 * Math.PI * f * tt) + 0.32 * Math.sin(4 * Math.PI * f * tt) * Math.exp(-tt / 0.45) + 0.1 * Math.sin(6 * Math.PI * f * tt) * Math.exp(-tt / 0.2);
    put(b, s0 + i, v * env * g, pan);
  }
  let lp = 0; for (let i = 0; i < 0.03 * SR; i++) { lp += 0.06 * (noise() - lp); put(b, s0 + i, lp * g * 1.2 * Math.exp(-i / SR / 0.008), pan); }
}
function scoreSemesta(plan, b, wet, at) {
  const beat = 60 / 76, s8 = beat / 2;
  const brightP = [[50, 54, 57, 61], [47, 50, 54, 57], [43, 47, 50, 54], [45, 49, 52, 57]];
  const majorP = [[50, 54, 57, 62], [43, 47, 50, 55], [47, 50, 54, 59], [45, 49, 52, 57]];
  const calmP = [[43, 47, 50, 54], [50, 54, 57, 61], [47, 50, 54, 57], [45, 50, 52, 57]];
  const arp = [0, 1, 2, 3, 2, 1, 2, 3];
  const theme = [74, 73, 71, 69, 71, 73, 76, 74];
  const balungan = [2, 3, 2, 1, 2, 1, 5, 6, 5, 3, 2, 1, 6, 5, 3, 2];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8;
    if (gr === 'dark') {
      if (n === 0 && bar % 2 === 0) { pad(b, t, beat * 8.2, [38, 45, 50], 0.12 * e, 520); pad(wet, t, beat * 8.2, [57, 62], 0.04 * e, 900); }
      if (n === 0 && bar % 4 === 0) gong(b, t, 73.4, 0.3 * e, 4.5);
      if (n % 2 === 0) { const note = balungan[(k / 2) % 16]; metal(wet, t, SLENDRO(293.7, note), 0.07 * e, 1.1, ((note % 3) - 1) * 0.3); }
      if (n === 0 || n === 3) kendang(b, t, 0.15 * e);
      if (n === 6 && bar % 2 === 1) kendang(b, t, 0.1 * e, true);
    } else if (gr === 'bright' || gr === 'major') {
      const ch = (gr === 'major' ? majorP : brightP)[bar % 4];
      if (n === 0) { pad(b, t, beat * 4.1, ch, (gr === 'major' ? 0.11 : 0.08) * e, gr === 'major' ? 1300 : 1000); bass(b, t, ch[0] - 12, beat * 1.8, 0.3 * e); }
      if (n === 4) bass(b, t, ch[0] - 12 + (bar % 2 ? 7 : 0), beat * 1.6, 0.24 * e);
      felt(b, t, ch[arp[n]] + 12, 0.13 * e, 1.6, n % 2 ? 0.25 : -0.25); felt(wet, t, ch[arp[n]] + 12, 0.06 * e, 1.6, 0);
      if (n === 0 || n === 4) kick(b, t, 0.15 * e);
      if (n === 2 || n === 6) brush(b, t, 0.08 * e);
      if (bar % 2 === 1 && n % 2 === 0) toy(wet, t, theme[(bar * 4 + n / 2) % 8] + (gr === 'major' ? 12 : 0), 0.07 * e, n % 4 ? 0.3 : -0.3);
    } else {
      const ch = calmP[bar % 4];
      if (n === 0) { pad(b, t, beat * 4.1, ch, 0.1 * e, 900); pad(wet, t, beat * 4.1, ch.map((m) => m + 12), 0.04 * e, 1500); bass(b, t, ch[0] - 12, beat * 3, 0.22 * e); }
      if (n % 2 === 0) felt(wet, t, ch[[3, 2, 1, 2][n / 2]] + 12, 0.11 * e, 2.4, n === 2 ? -0.3 : 0.3);
      if (n === 0 && bar % 2 === 0) toy(wet, t + s8, theme[bar % 8] + 12, 0.06 * e, 0.2);
    }
  }
}

// ---------- v1.15 scores: TUBUH, CHAT, ANGKA, PAPAN (beds under a VO: dark top, sparse 1–4 kHz, no hiss) ----------
const FULL4 = ['tubuh', 'chat', 'angka', 'papan'];
/** Riser without hiss: 2-pole filtered noise whose cutoff climbs to ~1.5 kHz, plus a soft rising sine swell. */
function darkRiser(b, t0, dur, g) { const s0 = Math.round(t0 * SR); let a = 0, c = 0, ph = 0; for (let i = 0; i < dur * SR; i++) { const k = i / (dur * SR); const co = 0.008 + 0.17 * k * k; a += co * (noise() - a); c += co * (a - c); ph += (110 + 330 * k * k) / SR; put(b, s0 + i, (c * 2.4 + Math.sin(2 * Math.PI * ph) * 0.12) * k * k * Math.min(1, (1 - k) * dur / 0.04) * g); } }
/** ~20 Hz DC blocker. */
function dcBlock(b) { const r = 1 - (2 * Math.PI * 20) / SR; for (const ch of ['L', 'R']) { const x = b[ch]; let px = 0, py = 0; for (let i = 0; i < x.length; i++) { const y = x[i] - px + r * py; px = x[i]; x[i] = y; py = y; } } }
/** Bed glue: RMS-relative compressor (5 ms attack, 150 ms release) then a 1 ms peak catcher, so transients don't set the level. */
function glue(b, ratio = 3, thrRel = 2.0, ceilRel = 3.2) {
  let sum = 0; const n = b.L.length; for (let i = 0; i < n; i++) sum += b.L[i] * b.L[i] + b.R[i] * b.R[i];
  const rms = Math.sqrt(sum / (2 * n)) || 1e-9;
  for (const [thr, r, att, rel] of [[rms * thrRel, ratio, 0.005, 0.15], [rms * ceilRel, 20, 0.001, 0.08]]) {
    const aA = 1 - Math.exp(-1 / (att * SR)), aR = 1 - Math.exp(-1 / (rel * SR)); let env = 0;
    for (let i = 0; i < n; i++) { const x = Math.max(Math.abs(b.L[i]), Math.abs(b.R[i])); env += (x > env ? aA : aR) * (x - env); const g = env > thr ? (thr / env) ** (1 - 1 / r) : 1; b.L[i] *= g; b.R[i] *= g; }
  }
}
/** Soft shaker grain. */
function shaker(b, t0, g, pan = 0.3) { const s0 = Math.round(t0 * SR); let lp = 0, prev = 0; for (let i = 0; i < 0.09 * SR; i++) { const tt = i / SR; lp += 0.3 * (noise() - lp); put(b, s0 + i, (lp - prev) * Math.min(1, tt / 0.012) * Math.exp(-tt / 0.03) * g, pan); prev = lp; } }
/** Progress 0..1 through the current section (for in-section builds). */
const prog01 = (s, t) => Math.max(0, Math.min(1, (t - s.start) / Math.max(0.001, s.end - s.start)));
/** Strummed chord (ukulele/guitar-ish): down = low→high, up = high→low and lighter. */
function strum(b, t0, notes, g, up = false, pan = 0, decay = 0.993, dur = 0.7, bright = 0.35) {
  (up ? [...notes].reverse() : notes).forEach((m, j) => pluck(b, t0 + j * 0.011, m, g * (up ? 0.75 : 1), decay, pan + (j - (notes.length - 1) / 2) * 0.12, dur, bright));
}
/** Story accents from plan.accents: land (warm low landing), sting (soft tension), deflate (comedic wah-wah). */
function full4Accents(plan, b, wet, root) {
  for (const a of plan.accents ?? []) {
    const t = a.time;
    if (a.type === 'land') { kick(b, t, 0.35); bass(b, t, root - 12, 1.4, 0.32); pad(wet, t, 1.6, [root + 12, root + 16, root + 19], 0.1, 1100); }
    else if (a.type === 'sting') { pad(b, t, 1.2, [root - 12, root - 9, root - 6], 0.12, 600); kick(b, t, 0.28); }
    else if (a.type === 'deflate') [7, 6, 5, 4].forEach((d, i) => synth(b, t + i * 0.26, root + d, i === 3 ? 0.7 : 0.22, 0.22, 800));
  }
}
// TUBUH: bouncy cartoon science (110 BPM): pizzicato bass bounce, marimba hook/answer, brush + shaker; curious = lighter;
// dark = staccato pizzicato creep (tense/dramatic build inside the section); hopeful = triumphant-cute brass pad + glock; calm = marimba arps.
function scoreTubuh(plan, b, wet, at) {
  const beat = 60 / 110, s8 = beat / 2;
  const brightP = [[60, 64, 67], [57, 60, 64], [65, 69, 72], [67, 71, 74]];
  const majorP = [[65, 69, 72], [67, 71, 74], [64, 67, 72], [67, 71, 74]];
  const darkP = [[57, 60, 64], [57, 60, 64], [53, 57, 60], [52, 56, 59]];
  const calmP = [[60, 64, 67, 71], [65, 69, 72, 76], [57, 60, 64, 67], [67, 71, 74, 77]];
  const hook = [0, 2, 1, 2, 3, -1, 2, 1];
  const answer = [3, -1, 2, -1, 1, 2, 0, -1];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8;
    if (gr === 'bright' || gr === 'major') {
      const ch = (gr === 'major' ? majorP : brightP)[bar % 4]; const light = s.mood === 'curious';
      const tones = [ch[0], ch[1], ch[2], ch[0] + 12];
      if (n === 0) pluck(b, t, ch[0] - 24, 0.42 * e, 0.98, -0.05, 0.4, 0.25);
      if (n === 3) pluck(b, t, ch[0] - 17, 0.28 * e, 0.98, 0.05, 0.3, 0.25);
      if (n === 4) pluck(b, t, ch[0] - 12, 0.32 * e, 0.98, 0, 0.3, 0.25);
      if (n === 6 && !light) pluck(b, t, ch[2] - 24, 0.26 * e, 0.98, 0, 0.3, 0.25);
      if (!light && (n === 0 || n === 4)) kick(b, t, 0.2 * e);
      if (n === 2 || n === 6) brush(b, t, (light ? 0.08 : 0.14) * e);
      if (!light || n % 2 === 1) shaker(b, t + (n % 2 ? 0.018 : 0), (n % 2 ? 0.05 : 0.03) * e);
      const idx = (bar % 2 === 0 ? hook : answer)[n];
      if (idx >= 0 && (!light || bar % 2 === 0)) { wood(b, t, tones[idx], 0.15 * e, n % 2 ? 0.25 : -0.25); wood(wet, t, tones[idx], 0.06 * e); }
      if (gr === 'major') {
        if (n === 0 || n === 3) ch.forEach((m) => synth(wet, t, m, n === 0 ? beat * 1.2 : s8 * 0.8, 0.05 * e, 1500, 0, false));
        if (n % 2 === 0) toy(wet, t, tones[(n / 2 + bar) % 4] + 24, 0.04 * e, n % 4 ? 0.3 : -0.3);
      }
    } else if (gr === 'dark') {
      const ch = darkP[bar % 4]; const hot = s.mood !== 'suspense'; const p = prog01(s, t); const ee = e * (hot ? 0.85 + 0.3 * p : 1);
      if (n % 2 === 0 || hot) pluck(b, t, [ch[0] - 12, ch[2] - 12, ch[1] - 12, ch[2] - 12][n % 4] + (bar % 4 === 3 && n >= 4 ? 1 : 0), 0.26 * ee, 0.95, n % 2 ? 0.2 : -0.2, 0.16, 0.25);
      if (n === 0) pad(b, t, beat * 4.1, ch.map((m) => m - 12), 0.07 * ee, 600);
      if (n === 0 || n === 4 || (s.mood === 'dramatic' && n % 2 === 0)) kick(b, t, (hot ? 0.22 : 0.14) * ee);
      if (n % 2 === 1) shaker(b, t, 0.03 * ee, 0.35);
      if (!hot && n === 5 && bar % 2 === 1) wood(wet, t, ch[1] + 12, 0.08 * e, 0.3);
      if (hot && (n === 3 || n === 7)) wood(wet, t, ch[2] + 12 + (n === 7 ? 1 : 0), 0.07 * ee, n === 3 ? -0.3 : 0.3);
    } else {
      const ch = calmP[bar % 4];
      if (n === 0) { pad(b, t, beat * 4.1, ch, 0.07 * e, 900); bass(b, t, ch[0] - 24, beat * 3, 0.24 * e); }
      if (n % 2 === 0) wood(wet, t, ch[[0, 2, 1, 3][n / 2]], 0.12 * e, n % 4 ? 0.25 : -0.25);
      if (n === 3 && bar % 2 === 0) toy(wet, t, ch[3] + 12, 0.05 * e, 0.2);
      if (n % 2 === 1) shaker(b, t, 0.015 * e);
    }
  }
  full4Accents(plan, b, wet, 48);
}
// CHAT: late-night lo-fi (84 BPM, light swing): Rhodes 7th chords, soft kick/rim, shaker; dark = low pad + muted heartbeat
// sub (suspense) → muted 8th synth pulse (tense) → doubled pulse + kicks (dramatic), never horror; hopeful = firmer major groove.
function scoreChat(plan, b, wet, at) {
  const beat = 60 / 84, s8 = beat / 2;
  const calmP = [[57, 60, 64, 67], [53, 57, 60, 64], [50, 53, 57, 60], [52, 55, 59, 62]];
  const brightP = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]];
  const darkP = [[57, 60, 64], [58, 62, 65], [57, 60, 64], [56, 59, 64]];
  const majorP = [[53, 57, 60, 64], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8;
    const tt = t + (n % 2 ? s8 * 0.12 : 0);
    if (gr === 'dark') {
      const ch = darkP[bar % 4]; const lvl = s.mood === 'suspense' ? 0 : s.mood === 'tense' ? 1 : 2; const p = prog01(s, t);
      if (n === 0) { pad(b, t, beat * 4.1, ch.map((m) => m - 12), 0.09 * e, 520); pad(wet, t, beat * 4.1, [ch[0], ch[2]], 0.03 * e, 800); }
      if (n === 0 || (lvl > 0 && n === 4)) { sub(b, t, ch[0] - 24, 0.16, 0.26 * e); sub(b, t + 0.21, ch[0] - 24, 0.12, 0.16 * e); }
      if (lvl >= 1 && n % 2 === 0) synth(b, t, ch[0] - 24, s8 * 0.7, (0.12 + 0.06 * p) * e, 380);
      if (lvl === 2) { if (n % 2 === 1) synth(b, t, ch[0] - 24, s8 * 0.6, 0.1 * e, 380); if (n === 3 || n === 6) kick(b, t, 0.16 * e); }
      if (n === 6 && bar % 2 === 1) ep(wet, t, beat * 1.5, [ch[1] + 12], 0.07 * e);
      if (lvl >= 1 && n === 2 && bar % 2 === 0) ep(wet, t, beat, [ch[2] + 12, ch[0] + 24], 0.06 * e);
      if (n % 2 === 1) shaker(b, t, 0.012 * e, 0.3);
    } else {
      const major = gr === 'major'; const calm = gr === 'calm';
      const ch = (major ? majorP : gr === 'bright' ? brightP : calmP)[bar % 4];
      if (n === 0) { ep(b, t, beat * 3.6, ch, 0.2 * e); ep(wet, t, beat * 3.6, ch, 0.09 * e); bass(b, t, ch[0] - 24, beat * 1.6, 0.27 * e); }
      if (n === 5) bass(b, tt, ch[0] - 24 + (bar % 2 ? 7 : 12), s8 * 1.2, 0.2 * e);
      if (n === 0 || (!calm && n === 3) || (major && n === 4)) kick(b, n === 3 ? tt : t, (calm ? 0.16 : 0.2) * e);
      if (n === 4) { if (major) brush(b, t, 0.12 * e); else wood(b, t, 77, 0.05 * e, -0.1); }
      if (n % 2 === 1 || major) shaker(b, tt, (n % 2 ? 0.03 : 0.02) * e);
      if (!calm && (n === 3 || n === 6) && bar % 2 === 1) ep(wet, tt, s8 * 1.5, [ch[3] + 12], 0.08 * e);
      if (calm && n === 6 && bar % 2 === 1) ep(wet, tt, beat, [ch[2] + 12], 0.06 * e);
      if (major && n === 0 && bar % 2 === 0) toy(wet, t, ch[2] + 24, 0.045 * e, 0.25);
    }
  }
  full4Accents(plan, b, wet, 45);
}
// ANGKA: quirky-clever (100 BPM): staccato pizz bass, woodblock, glockenspiel motif with rests, pizz chord answers;
// dark = the "× 0 machine": mechanical pizz ostinato + tick-tock woodblock clock that builds through the section; calm = glock arps.
function scoreAngka(plan, b, wet, at) {
  const beat = 60 / 100, s8 = beat / 2;
  const brightP = [[55, 59, 62], [52, 55, 59], [60, 64, 67], [62, 66, 69]];
  const majorP = [[60, 64, 67], [62, 66, 69], [55, 59, 62], [55, 59, 62]];
  const darkP = [[52, 55, 59], [48, 52, 55], [52, 55, 59], [47, 51, 54]];
  const calmP = [[55, 59, 62, 66], [52, 55, 59, 62], [48, 52, 55, 59], [50, 54, 57, 60]];
  const motif = [0, -1, 2, 1, -1, 3, -1, 2];
  const motif2 = [3, 2, -1, 1, 0, -1, 1, -1];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8;
    if (gr === 'bright' || gr === 'major') {
      const ch = (gr === 'major' ? majorP : brightP)[bar % 4]; const light = s.mood === 'curious';
      const tones = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24];
      if (n % 2 === 0 && !(light && n % 4 === 2)) pluck(b, t, ch[0] - 24 + (n === 4 ? 7 : n === 6 ? 12 : 0), 0.34 * e, 0.975, 0, 0.22, 0.25);
      if (n === 2 || n === 6) wood(b, t, n === 2 ? 80 : 77, (light ? 0.05 : 0.08) * e, 0.3);
      if (!light && n === 0) kick(b, t, 0.16 * e);
      if (!light && n % 2 === 1) shaker(b, t, 0.022 * e);
      const idx = (bar % 2 ? motif2 : motif)[n];
      if (idx >= 0 && (!light || bar % 2 === 0)) { toy(b, t, tones[idx], 0.07 * e, n % 2 ? 0.3 : -0.3); toy(wet, t, tones[idx], 0.035 * e); }
      if (n === 7 && bar % 2 === 1) ch.forEach((m, j) => pluck(b, t + j * 0.01, m + 12, 0.08 * e, 0.98, -0.2 + j * 0.2, 0.3, 0.45));
      if (gr === 'major' && n === 0) ch.forEach((m) => sinePluck(wet, t, m + 12, 0.05 * e, 1.0));
    } else if (gr === 'dark') {
      const ch = darkP[bar % 4]; const p = prog01(s, t); const hot = s.mood !== 'suspense'; const ee = e * (0.8 + 0.4 * p);
      pluck(b, t, [ch[0] - 12, ch[2] - 12, ch[1] - 12, ch[2] - 12][n % 4], (n % 2 ? 0.18 : 0.26) * ee, 0.96, n % 2 ? 0.2 : -0.2, 0.16, 0.25);
      if (n % 2 === 0) wood(b, t, n % 4 ? 79 : 84, 0.06 * ee, n % 4 ? 0.3 : -0.3);
      if (n === 0 || (hot && n === 4)) kick(b, t, 0.18 * ee);
      if (n === 0) pad(b, t, beat * 4.1, ch.map((m) => m - 12), 0.06 * ee, 600);
      if (hot && (n === 3 || n === 7)) toy(wet, t, ch[2] + 12 + (p > 0.5 ? 2 : 0), 0.04 * ee, 0.25);
      if (hot && n % 2 === 1) shaker(b, t, 0.02 * ee);
    } else {
      const ch = calmP[bar % 4];
      if (n === 0) { pad(b, t, beat * 4.1, ch, 0.07 * e, 900); bass(b, t, ch[0] - 24, beat * 3, 0.22 * e); }
      if (n % 2 === 0) sinePluck(wet, t, ch[[0, 2, 1, 3][n / 2]] + 12, 0.09 * e, 0.8, n % 4 ? 0.25 : -0.25);
      if (n === 4 && bar % 2 === 1) toy(wet, t, ch[3] + 12, 0.04 * e, 0.2);
    }
  }
  full4Accents(plan, b, wet, 43);
}
// PAPAN: warm classroom (96 BPM, D major): island-strum ukulele, plucked bass, shaker, marimba answers; mood "curious" =
// modal colour (D phrygian-dominant oud-ish ostinato over a D drone + frame drum) for Mesopotamia/Egypt; dark = deflated
// comedic vamp (pair with an "accents" deflate); calm = marimba arps + soft strums.
function scorePapan(plan, b, wet, at) {
  const beat = 60 / 96, s8 = beat / 2;
  const brightP = [[62, 66, 69], [57, 61, 64], [59, 62, 66], [55, 59, 62]];
  const modalLine = [62, 63, 66, 63, 67, 66, 63, 62, 69, 67, 66, 63, 66, 63, 62, 60];
  const calmP = [[55, 59, 62, 66], [62, 66, 69, 73], [59, 62, 66, 69], [57, 61, 64, 67]];
  const darkP = [[59, 62, 66], [55, 59, 62], [57, 61, 64], [57, 61, 64]];
  const strumPat = {0: 'd', 2: 'd', 3: 'u', 5: 'u', 6: 'd', 7: 'u'};
  const mel = [2, -1, 1, 2, -1, 0, 1, -1];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8;
    if (s.mood === 'curious') {
      if (n === 0) pad(b, t, beat * 4.1, [50, 57, 62], 0.07 * e, 700);
      if (n === 0) pluck(b, t, 38, 0.32 * e, 0.985, 0, 0.6, 0.25);
      pluck(b, t, modalLine[k % 16] - 12, (n % 4 === 0 ? 0.2 : 0.13) * e, 0.985, n % 2 ? 0.2 : -0.2, 0.35, 0.4);
      if (n === 0 || n === 3 || n === 6) kendang(b, t, 0.13 * e);
      if (n === 4) kendang(b, t, 0.07 * e, true);
      if (bar % 2 === 1 && (n === 2 || n === 6)) wood(wet, t, modalLine[(k + 5) % 16] + 12, 0.07 * e, n === 2 ? -0.25 : 0.25);
    } else if (gr === 'bright' || gr === 'major') {
      const ch = brightP[bar % 4]; const st = strumPat[n];
      if (st) strum(b, t, ch, (st === 'd' ? 0.11 : 0.08) * e, st === 'u', 0.05, 0.99, 0.5, 0.35);
      if (n === 0) pluck(b, t, ch[0] - 24, 0.36 * e, 0.985, 0, 0.5, 0.25);
      if (n === 4) pluck(b, t, ch[0] - 17, 0.28 * e, 0.985, 0, 0.4, 0.25);
      if (n === 0) kick(b, t, 0.15 * e);
      if (n === 4) brush(b, t, 0.1 * e);
      shaker(b, t + (n % 2 ? 0.015 : 0), (n % 2 ? 0.04 : 0.025) * e);
      const idx = mel[n];
      if (bar % 2 === 1 && idx >= 0) { wood(b, t, ch[idx] + 12, 0.05 * e, n % 2 ? 0.25 : -0.25); wood(wet, t, ch[idx] + 12, 0.04 * e); }
    } else if (gr === 'dark') {
      const ch = darkP[bar % 4];
      if (n === 0) pluck(b, t, ch[0] - 24, 0.3 * e, 0.985, 0, 0.5, 0.25);
      if (n === 4) pluck(b, t, ch[0] - 25, 0.24 * e, 0.985, 0, 0.4, 0.25);
      if (n === 2 || n === 6) strum(b, t, ch, 0.07 * e, false, 0, 0.95, 0.12, 0.3);
      if (n === 3 || n === 7) wood(wet, t, ch[2] + 12 - (n === 7 ? 1 : 0), 0.06 * e, n === 3 ? -0.25 : 0.25);
      if (n % 2 === 1) shaker(b, t, 0.015 * e);
    } else {
      const ch = calmP[bar % 4];
      if (n === 0) { pad(b, t, beat * 4.1, ch, 0.065 * e, 900); pluck(b, t, ch[0] - 24, 0.3 * e, 0.99, 0, 1.2, 0.25); }
      if (n % 2 === 0) { wood(b, t, ch[[0, 2, 1, 3][n / 2]], 0.11 * e, n % 4 ? 0.25 : -0.25); wood(wet, t, ch[[0, 2, 1, 3][n / 2]], 0.05 * e); }
      if (s.mood !== 'reflective' && (n === 2 || n === 6)) strum(b, t, ch.slice(0, 3), 0.05 * e, false, 0, 0.99, 0.6, 0.32);
      if (n % 2 === 1) shaker(b, t, 0.012 * e);
    }
  }
  full4Accents(plan, b, wet, 50);
}

// ---------- v1.19 scores: ORBIT, TAJUK, CUAN, KONGLO, BATIN (v1.19) — same bed rules as v1.15 ----------
const FULL5 = ['orbit', 'tajuk', 'cuan', 'konglo', 'batin'];
/** Tuba/bassoon-ish low reed: soft-attack saw through a 2-pole filter that closes after the attack, plus a sine body. Dry. */
function tuba(b, t0, m, dur, g, pan = 0) {
  const f = mtof(m); const s0 = Math.round(t0 * SR); const n = Math.round((dur + 0.1) * SR); let ph = 0, lp = 0, lp2 = 0;
  for (let i = 0; i < n; i++) {
    const tt = i / SR; ph += f * (1 + 0.004 * Math.sin(2 * Math.PI * 4.5 * tt)) / SR;
    const co = 1 - Math.exp((-2 * Math.PI * f * (1.6 + 3 * Math.exp(-tt / 0.07))) / SR); lp += co * (2 * (ph % 1) - 1 - lp); lp2 += co * (lp - lp2);
    const env = Math.min(1, tt / 0.03) * (tt > dur ? Math.exp(-(tt - dur) / 0.04) : 1 - 0.3 * Math.min(1, tt / Math.max(0.05, dur)));
    put(b, s0 + i, (lp2 * 1.4 + Math.sin(2 * Math.PI * ph) * 0.5) * env * g, pan);
  }
}
/** Frame drum: deep membrane with a small pitch drop and a soft palm slap; rim = higher, shorter edge stroke. */
function frameDrum(b, t0, g, rim = false, pan = 0) {
  const s0 = Math.round(t0 * SR); let ph = 0, lp = 0;
  for (let i = 0; i < 0.6 * SR; i++) { const tt = i / SR; ph += ((rim ? 190 : 66) + (rim ? 90 : 38) * Math.exp(-tt / 0.03)) / SR; lp += 0.12 * (noise() - lp); put(b, s0 + i, (Math.sin(2 * Math.PI * ph) * Math.exp(-tt / (rim ? 0.06 : 0.24)) + lp * 0.9 * Math.exp(-tt / (rim ? 0.02 : 0.035))) * g, pan); }
}
/** v1.19 story accents (plan.accents): lift, hit, low, button (land/sting/deflate still go through full4Accents). */
function full5Accents(plan, b, wet, root) {
  for (const a of plan.accents ?? []) {
    const t = a.time, g = a.gain ?? 1;
    if (a.type === 'lift') { kick(b, t, 0.22 * g); pad(wet, t, 1.8, [root + 12, root + 16, root + 19, root + 24], 0.1 * g, 1400); toy(wet, t, root + 31, 0.05 * g, 0.2); }
    else if (a.type === 'hit') { kick(b, t, 0.38 * g); bass(b, t, root - 12, 0.6, 0.3 * g); wood(b, t, root + 24, 0.12 * g, -0.2); wood(b, t + 0.11, root + 31, 0.1 * g, 0.2); toy(wet, t + 0.11, root + 36, 0.05 * g); }
    else if (a.type === 'low') { kick(b, t, 0.45 * g); sub(b, t, root - 24, 0.9, 0.35 * g); pad(b, t, 0.6, [root - 12, root - 5, root], 0.12 * g, 500); }
    else if (a.type === 'button') { tuba(b, t, root - 5, 0.1, 0.32 * g); tuba(b, t + 0.2, root - 12, 0.24, 0.36 * g); wood(b, t + 0.2, root + 31, 0.07 * g, 0.25); }
  }
}
// ORBIT: wondrous science-journey (92 BPM, D lydian): synth-marimba arps, warm pads, light pulse; curious = lighter;
// major = the orbit lift; calm = slow marimba + airy pad; dark (suspense) = the whispered hold: low drone + far twinkles, no pulse.
function scoreOrbit(plan, b, wet, at) {
  const beat = 60 / 92, s8 = beat / 2;
  const brightP = [[50, 54, 57, 61], [52, 56, 59, 62], [47, 50, 54, 57], [43, 47, 50, 54]];
  const majorP = [[43, 47, 50, 54], [45, 49, 52, 57], [50, 54, 57, 61], [52, 56, 59, 64]];
  const calmP = [[50, 54, 57, 61], [43, 47, 50, 54], [47, 50, 54, 57], [45, 50, 52, 57]];
  const arp = [0, 2, 1, 3, 2, 1, 3, 2];
  const star = [81, 85, 88, 86, 81, 80, 76, 78];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8; const first = t - s.start < s8;
    const len = (d) => Math.max(0.15, Math.min(d, s.end - t)); // pads stop at the section edge (clean hold/dropout)
    if (gr === 'dark') {
      if (first || (n === 0 && bar % 2 === 0)) { pad(b, t, len(beat * 8.2), [38, 45, 50], 0.05 * e, 450); pad(wet, t, len(beat * 8.2), [62, 69], 0.02 * e, 900); }
      if (n === 4 && bar % 2 === 1) sinePluck(wet, t, star[bar % 8], 0.05 * e, 1.2, 0.3);
    } else if (gr === 'bright' || gr === 'major') {
      const major = gr === 'major'; const ch = (major ? majorP : brightP)[bar % 4]; const light = s.mood === 'curious';
      if (n === 0 || first) { pad(b, t, len(beat * 4.1), ch, (major ? 0.14 : 0.11) * e, major ? 1300 : 1000); bass(b, t, ch[0] - 12, beat * 1.8, 0.2 * e); }
      if (n === 4 && !light) bass(b, t, ch[0] - 5, beat * 1.5, 0.15 * e);
      const m = ch[arp[n]] + 12; wood(b, t, m, (light && n % 2 ? 0.06 : 0.1) * e, n % 2 ? 0.25 : -0.25); sinePluck(wet, t, m, 0.04 * e, 0.5);
      if (!light && (n === 0 || n === 4)) kick(b, t, 0.14 * e);
      if (n % 2 === 1) shaker(b, t, (light ? 0.018 : 0.03) * e);
      if (major && n % 2 === 0) toy(wet, t, star[(bar * 4 + n / 2) % 8], 0.045 * e, n % 4 ? 0.3 : -0.3);
      if (!major && bar % 2 === 1 && n === 6) toy(wet, t, star[bar % 8], 0.04 * e, 0.25);
    } else {
      const ch = calmP[bar % 4];
      if (n === 0 || first) { pad(b, t, len(beat * 4.1), ch, 0.13 * e, 900); pad(wet, t, len(beat * 4.1), ch.map((x) => x + 12), 0.04 * e, 1400); bass(b, t, ch[0] - 12, beat * 3, 0.22 * e); }
      if (n % 2 === 0) wood(wet, t, ch[[0, 2, 1, 3][n / 2]] + 12, 0.09 * e, n % 4 ? 0.25 : -0.25);
      if (s.mood !== 'reflective' && (n === 0 || n === 4)) kick(b, t, 0.09 * e);
      if (n === 3 && bar % 2 === 0) toy(wet, t, star[bar % 8], 0.035 * e, 0.2);
      if (n % 2 === 1) shaker(b, t, 0.012 * e);
    }
  }
  full4Accents(plan, b, wet, 50); full5Accents(plan, b, wet, 50);
}
// TAJUK: editorial video-essay (100 BPM, C major): muted pizzicato bass + pizz chord answers, soft felt-piano motif,
// brushed percussion; major = the reveal lift; calm = felt arps (neutral/reflective keep a steady pizz pulse);
// dark (suspense) = hushed mystery: low pad, soft pizz heartbeat, sparse felt notes in A minor.
function scoreTajuk(plan, b, wet, at) {
  const beat = 60 / 100, s8 = beat / 2;
  const brightP = [[48, 52, 55, 60], [45, 48, 52, 57], [41, 45, 48, 53], [43, 47, 50, 55]];
  const majorP = [[41, 45, 48, 52], [43, 47, 50, 55], [48, 52, 55, 59], [45, 48, 52, 55]];
  const calmP = [[48, 52, 55, 59], [45, 48, 52, 55], [41, 45, 48, 52], [43, 47, 50, 53]];
  const darkP = [[45, 48, 52], [46, 50, 53], [45, 48, 52], [44, 47, 52]];
  const motif = [0, -1, 2, -1, 3, 2, -1, 1];
  const reply = [-1, -1, 1, -1, 2, -1, 0, -1];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8; const first = t - s.start < s8;
    if (gr === 'dark') {
      const ch = darkP[bar % 4];
      if (n === 0 || first) { pad(b, t, beat * 4.1, ch.map((x) => x - 12), 0.08 * e, 500); pad(wet, t, beat * 4.1, [ch[0] + 12, ch[2] + 12], 0.025 * e, 800); }
      if (n === 0 || n === 4) pluck(b, t, ch[0] - 12, 0.22 * e, 0.97, 0, 0.3, 0.3);
      if (n === 3 || n === 6) felt(wet, t, ch[n === 3 ? 1 : 2] + 24, 0.07 * e, 2.4, n === 3 ? -0.3 : 0.3);
      if (n % 4 === 2) shaker(b, t, 0.012 * e, 0.3);
    } else if (gr === 'bright' || gr === 'major') {
      const major = gr === 'major'; const ch = (major ? majorP : brightP)[bar % 4]; const light = s.mood === 'curious';
      if (n === 0 || first) pad(b, t, beat * 4.1, ch, 0.11 * e, 800);
      if (n === 0) pluck(b, t, ch[0] - 12, 0.34 * e, 0.97, -0.05, 0.25, 0.4);
      if (n === 4) pluck(b, t, ch[2] - 12, 0.26 * e, 0.97, 0.05, 0.22, 0.4);
      if (n === 6 && !light) pluck(b, t, ch[0], 0.2 * e, 0.97, 0, 0.2, 0.4);
      if ((n === 2 && !light) || (n === 6 && (!light || bar % 2 === 1))) strum(b, t, ch.slice(1).map((x) => x + 12), 0.06 * e, false, 0, 0.96, 0.2, 0.4);
      const idx = motif[n];
      if (idx >= 0 && bar % 2 === 0) { felt(b, t, ch[idx] + 24, 0.08 * e, 1.6, n % 2 ? 0.25 : -0.25); felt(wet, t, ch[idx] + 24, 0.04 * e, 1.6); }
      const ans = reply[n];
      if (ans >= 0 && bar % 2 === 1) { felt(b, t, ch[ans] + 24, 0.06 * e, 1.8, n % 2 ? -0.2 : 0.2); felt(wet, t, ch[ans] + 24, 0.035 * e, 1.8); }
      if (n === 2 || n === 6) brush(b, t, (light ? 0.04 : 0.07) * e);
      if (!light && n % 2 === 1) shaker(b, t, 0.02 * e);
      if (!light && n === 0) kick(b, t, 0.12 * e);
      if (major && n === 0) { pad(wet, t, beat * 4.1, ch.map((x) => x + 12), 0.04 * e, 1300); if (bar % 2 === 0) toy(wet, t, ch[3] + 24, 0.04 * e, 0.25); }
    } else {
      const ch = calmP[bar % 4];
      if (n === 0 || first) { pad(b, t, beat * 4.1, ch, 0.07 * e, 900); pluck(b, t, ch[0] - 12, 0.3 * e, 0.985, 0, 0.6, 0.35); }
      if (n % 2 === 0) felt(wet, t, ch[[0, 2, 1, 3][n / 2]] + 12, 0.09 * e, 1.8, n % 4 ? 0.25 : -0.25);
      if (s.mood !== 'warm') pluck(b, t, ch[0] - 12 + (n % 2 ? 12 : 0), 0.1 * e, 0.96, 0, 0.15, 0.35);
      else if (bar % 2 === 1 && (n === 3 || n === 5)) felt(b, t, ch[3] + 24, 0.06 * e, 1.6, 0.2);
      if (n === 4) brush(b, t, 0.05 * e);
    }
  }
  full4Accents(plan, b, wet, 48); full5Accents(plan, b, wet, 48);
}
// CUAN: deadpan finance cartoon (96 BPM, G major): tuba "oom" + dry pluck "pah", woodblock, bassoon-ish answers;
// tag "epic" = mock-epic brass stabs + frame drums (G–Eb–F–D); tag "stop" = comic stop-time (one hit per bar + a block);
// dark = serious minor dip in E minor at half density; calm = deadpan clock (woodblock ticks, sparse oom-pah).
function scoreCuan(plan, b, wet, at) {
  const beat = 60 / 96, s8 = beat / 2;
  const brightP = [[55, 59, 62], [52, 55, 59], [48, 52, 55], [50, 54, 57]];
  const epicP = [[55, 59, 62], [51, 55, 58], [53, 57, 60], [50, 54, 57]];
  const darkP = [[52, 55, 59], [48, 52, 55], [45, 48, 52], [47, 51, 54]];
  const calmP = [[55, 59, 62, 66], [52, 55, 59, 62], [48, 52, 55, 59], [50, 54, 57, 60]];
  const answer = [-1, -1, 0, -1, 2, 1, -1, 0];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8; const first = t - s.start < s8;
    if (s.tag === 'stop') {
      const ch = brightP[0];
      if (first) pad(b, t, s.end - t, [43, 50, 55], 0.06 * e, 450);
      if (n === 0) { tuba(b, t, ch[0] - 24, 0.16, 0.34 * e); strum(b, t, ch, 0.07 * e, false, 0, 0.94, 0.12, 0.35); }
      if (n === 4) wood(b, t, 80, 0.07 * e, 0.3);
    } else if (s.tag === 'epic') {
      const ch = epicP[bar % 4];
      if (n === 0 || n === 3 || n === 6) stab(b, t, ch, n === 0 ? beat * 0.9 : s8 * 0.8, 0.08 * e, 1400);
      if (n === 0) { tuba(b, t, ch[0] - 24, beat * 1.4, 0.36 * e); pad(wet, t, beat * 4.1, ch, 0.06 * e, 1100); kick(b, t, 0.2 * e); }
      if (n === 0 || n === 4) frameDrum(b, t, 0.22 * e); if (n === 3 || n === 6 || n === 7) frameDrum(b, t, 0.1 * e, true, 0.2);
      if (n === 4) toy(wet, t, ch[2] + 24, 0.04 * e, 0.25);
    } else if (gr === 'dark') {
      const ch = darkP[Math.floor(bar / 2) % 4];
      if (first || (n === 0 && bar % 2 === 0)) { pad(b, t, beat * 8.2, ch.map((x) => x - 12), 0.13 * e, 520); pad(wet, t, beat * 8.2, [ch[0], ch[2]], 0.03 * e, 800); tuba(b, t, ch[0] - 24, beat * 2, 0.3 * e); }
      if (n === 0 && bar % 2 === 1) tuba(b, t, ch[2] - 24, beat * 1.5, 0.22 * e);
      if (n % 4 === 0) pluck(b, t, ch[[0, 2, 1, 2][(bar * 2 + n / 4) % 4]], 0.12 * e, 0.985, n === 4 ? 0.2 : -0.2, 0.6, 0.35);
      if (n === 4) wood(b, t, 72, 0.035 * e, -0.2);
    } else if (gr === 'bright' || gr === 'major') {
      const ch = brightP[bar % 4]; const light = s.mood === 'curious';
      if (n === 0) tuba(b, t, ch[0] - 24, s8 * 1.8, 0.34 * e);
      if (n === 0 || first) pad(b, t, beat * 4.1, ch, 0.1 * e, 800);
      if (n === 4) tuba(b, t, ch[2] - 24, s8 * 1.4, (light ? 0.2 : 0.28) * e);
      if (light && n % 2 === 1) shaker(b, t, 0.01 * e);
      if (n === 6 || (!light && n === 2)) strum(b, t, ch, 0.07 * e, false, 0.05, 0.94, 0.14, 0.35);
      if ((n === 3 || n === 7) && (bar % 2 === 1 || n === 3)) wood(b, t, n === 3 ? 80 : 77, (light ? 0.04 : 0.06) * e, 0.3);
      if (!light && n % 2 === 1) shaker(b, t, 0.015 * e);
      const idx = answer[n];
      if (!light && bar % 2 === 1 && idx >= 0) tuba(b, t, ch[idx], s8 * 0.7, 0.1 * e, -0.15);
    } else {
      const ch = calmP[bar % 4];
      if (n === 0) tuba(b, t, ch[0] - 24, s8 * 1.8, 0.28 * e);
      if (n === 0 || first) pad(b, t, beat * 4.1, ch, 0.11 * e, 800);
      if (n === 4) tuba(b, t, ch[2] - 24, s8 * 1.2, 0.18 * e);
      if (n === 4) strum(b, t, ch.slice(0, 3), 0.05 * e, false, 0, 0.94, 0.14, 0.33);
      if (n === 2 || n === 6) wood(b, t, n === 2 ? 79 : 74, 0.035 * e, n === 2 ? -0.3 : 0.3);
    }
  }
  full4Accents(plan, b, wet, 43); full5Accents(plan, b, wet, 43);
}
// KONGLO: 2D business documentary (84 BPM, D minor): string-like pads, plucked lute ostinato, frame drum.
// bright = rising grand (Dm–Bb–F–C, builds inside the section); major = peak (D–Bb–C–D); dark = the fall: half-time harmony,
// lute in quarters, slow drum heartbeat (dramatic = heavier); calm = pads + slow lute; tag "resolve" holds the tonic.
function scoreKonglo(plan, b, wet, at) {
  const beat = 60 / 84, s8 = beat / 2;
  const grandP = [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]];
  const peakP = [[50, 54, 57], [46, 50, 53], [48, 52, 55], [50, 54, 57]];
  const darkP = [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]];
  const calmP = [[50, 53, 57, 60], [46, 50, 53, 57], [43, 46, 50, 53], [45, 49, 52, 57]];
  const ost = [0, 1, 2, 1, 0, 2, 1, 2];
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8; const first = t - s.start < s8; const p = prog01(s, t);
    if (gr === 'bright' || gr === 'major') {
      const major = gr === 'major'; const ch = (major ? peakP : grandP)[bar % 4]; const light = s.mood === 'curious'; const ee = e * (0.85 + 0.25 * p);
      if (n === 0 || first) { pad(b, t, beat * 4.1, ch, 0.12 * ee, major ? 1200 : 1000); pad(wet, t, beat * 4.1, ch.map((x) => x + 12), 0.03 * ee, 1300); bass(b, t, ch[0] - 12, beat * 3, 0.2 * ee); }
      pluck(b, t, ch[ost[n]] + 12, (n % 4 === 0 ? 0.16 : 0.11) * ee, 0.99, n % 2 ? 0.2 : -0.2, 0.5, 0.5);
      if (n === 0) frameDrum(b, t, 0.3 * ee);
      if (!light && n === 4) frameDrum(b, t, 0.2 * ee);
      if (n === 6 || (!light && n === 3)) frameDrum(b, t, 0.11 * ee, true, 0.2);
      if (major && (n === 2 || n === 7)) frameDrum(b, t, 0.08 * ee, true, -0.2);
      if (major && n === 0) { kick(b, t, 0.16 * ee); if (bar % 2 === 0) pad(b, t, beat * 4.1, [ch[0] - 12, ch[2] - 12], 0.05 * ee, 700); }
    } else if (gr === 'dark') {
      const ch = darkP[Math.floor(bar / 2) % 4]; const hot = s.mood === 'dramatic';
      if (first || (n === 0 && bar % 2 === 0)) { pad(b, t, beat * 8.2, ch.map((x) => x - 12), 0.13 * e, 600); pad(wet, t, beat * 8.2, [ch[0], ch[2]], 0.04 * e, 800); bass(b, t, ch[0] - 24, beat * 6, 0.22 * e); }
      if (n % 4 === 0) pluck(b, t, ch[[0, 2, 1, 2][(bar * 2 + n / 4) % 4]], 0.12 * e, 0.985, n === 4 ? 0.2 : -0.2, 0.8, 0.4);
      if (n === 0 && (hot || bar % 2 === 0)) frameDrum(b, t, (hot ? 0.3 : 0.24) * e);
      if (hot && n === 6) frameDrum(b, t, 0.1 * e, true, 0.2);
      if (!hot && n === 6 && bar % 2 === 1) pluck(wet, t, ch[2] + 12, 0.05 * e, 0.99, 0.3, 1.0, 0.4);
    } else {
      const ch = s.tag === 'resolve' ? [38, 45, 50, 53] : calmP[bar % 4];
      if (n === 0 || first) { pad(b, t, beat * 4.1, ch, 0.12 * e, 900); pad(wet, t, beat * 4.1, ch.map((x) => x + 12), 0.035 * e, 1200); bass(b, t, ch[0] - 12, beat * 3.5, 0.22 * e); }
      if (n % 2 === 0) pluck(b, t, ch[[0, 2, 1, 3][n / 2]] + 12, 0.1 * e, 0.99, n % 4 ? 0.2 : -0.2, 0.8, 0.45);
      if (n === 0 && bar % 2 === 0) frameDrum(b, t, 0.15 * e);
    }
  }
  full4Accents(plan, b, wet, 50); full5Accents(plan, b, wet, 50);
}
// BATIN: soft acoustic lo-fi (80 BPM, F major 7ths, light swing): felt-piano chords, plucked guitar-ish arps, soft kick,
// shaker; curious = lighter; major = the warm tips; calm = no kick (reflective) / felt + guitar only; dark (suspense) = a held
// suspended chord with two felt notes ("Tapi tunggu dulu").
function scoreBatin(plan, b, wet, at) {
  const beat = 60 / 80, s8 = beat / 2;
  const brightP = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [46, 50, 53, 57]];
  const majorP = [[46, 50, 53, 57], [48, 52, 55, 60], [53, 57, 60, 64], [50, 53, 57, 62]];
  const calmP = [[53, 57, 60, 64], [50, 53, 57, 60], [46, 50, 53, 57], [48, 52, 55, 58]];
  const gtr = {2: 1, 3: 2, 5: 3, 7: 2};
  for (let t = 0, k = 0; t < plan.durationSeconds; t += s8, k++) {
    const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
    const e = 0.4 + 0.6 * s.energy; const bar = Math.floor(k / 8); const n = k % 8; const first = t - s.start < s8;
    const tt = t + (n % 2 ? s8 * 0.15 : 0);
    if (gr === 'dark') {
      if (first || n === 0) { pad(b, t, beat * 4.1, [48, 53, 55, 60], 0.08 * e, 800); bass(b, t, 36, beat * 3, 0.18 * e); felt(wet, t, 77, 0.08 * e, 3); }
      if (n === 4) felt(wet, t, 72, 0.06 * e, 3, 0.2);
    } else {
      const major = gr === 'major'; const calm = gr === 'calm';
      const ch = (major ? majorP : gr === 'bright' ? brightP : calmP)[bar % 4]; const light = s.mood === 'curious';
      if (n === 0) { ch.forEach((x, j) => { felt(b, t + j * 0.012, x + 12, 0.055 * e, 2.6, (j - 1.5) * 0.15); felt(wet, t + j * 0.012, x + 12, 0.025 * e, 2.6); }); bass(b, t, ch[0] - 12, beat * 1.8, 0.22 * e); }
      if (n === 0 || first) pad(b, t, beat * 4.1, ch, 0.09 * e, 750);
      if (n === 5 && s.mood !== 'warm') bass(b, tt, ch[0] - 5, s8 * 1.4, 0.16 * e);
      if (gtr[n] !== undefined) pluck(b, tt, ch[gtr[n]], 0.09 * e, 0.993, n % 2 ? 0.25 : -0.25, 0.9, 0.35);
      if (!calm || s.mood === 'neutral') { if (n === 0) kick(b, t, 0.12 * e); if (n === 5 && !light) kick(b, tt, 0.08 * e); if (n === 4) wood(b, t, 72, 0.035 * e, -0.1); }
      if (n % 2 === 1 && s.mood !== 'warm') shaker(b, tt, 0.02 * e);
      if (major && n === 6 && bar % 2 === 1) sinePluck(wet, tt, ch[3] + 24, 0.05 * e, 0.9, 0.25);
      if (s.mood === 'warm' && n === 6 && bar % 2 === 1) felt(wet, tt, ch[2] + 24, 0.05 * e, 2.4, 0.2);
    }
  }
  full4Accents(plan, b, wet, 53); full5Accents(plan, b, wet, 53);
}

function score(style, planFile, outFile) {
  const plan = JSON.parse(readFileSync(path.resolve(planFile), 'utf8'));
  const dest = path.resolve(outFile);
  if (existsSync(dest)) { console.error(`Refusing to overwrite existing score: ${dest}`); process.exit(2); }
  const secs = Number(plan.durationSeconds); const sections = plan.sections;
  if (!(secs > 0 && secs <= 900) || !Array.isArray(sections) || !sections.length) throw new Error('audio-plan.json needs durationSeconds (0..900) and a nonempty sections array.');
  for (const s of sections) if (!Object.hasOwn(GROUP, s.mood)) throw new Error(`Unknown mood: ${s.mood} (use ${Object.keys(GROUP).join(', ')})`);
  seed = Number.isInteger(plan.seed) ? plan.seed : 7;
  const at = (t) => sections.find((s) => t >= s.start && t < s.end) ?? sections[sections.length - 1];
  const b = buf(secs + 0.5), wet = buf(secs + 0.5);
  (({arsip: scoreArsip, blueprint: scoreBlueprint, sketsa: scoreSketsa, hikayat: scoreHikayat, geometrik: scoreGeometrik, terminal: scoreTerminal,
    lantang: scoreLantang, flatlife: scoreFlatlife, cair: scoreCair, peta: scorePeta, kliping: scoreKliping,
    lempung: scoreLempung, kaset: scoreKaset, piksel: scorePiksel, titik: scoreTitik, mabar: scoreMabar, babad: scoreBabad, semesta: scoreSemesta,
    tubuh: scoreTubuh, chat: scoreChat, angka: scoreAngka, papan: scorePapan,
    orbit: scoreOrbit, tajuk: scoreTajuk, cuan: scoreCuan, konglo: scoreKonglo, batin: scoreBatin})[style] ?? PLUGINS[style].score)(plan, b, wet, at);
  for (const h of plan.styleHits ?? []) {
    if (h.type === 'hit') { if (style === 'hikayat') gong(b, h.time, 52, 0.7, 5); else hit(b, h.time, 0.28, style === 'blueprint' ? 33 : style === 'cair' ? 33 : style === 'babad' ? 41 : 38); }
    else if (h.type === 'riser') (FULL4.includes(style) || FULL5.includes(style) ? darkRiser : riser)(b, Math.max(0, h.time - (h.duration ?? 1.5)), h.duration ?? 1.5, 0.25);
  }
  const W3 = {lantang: [120, 0.25, 0.35, 1], flatlife: [0, 0, 0.45, 0.9], cair: [90, 0.4, 0.9, 0.8], peta: [0, 0, 0.7, 0.8], kliping: [0, 0, 0.4, 0.8],
    lempung: [0, 0, 0.4, 0.8], kaset: [96, 0.2, 0.6, 0.8], piksel: [132, 0.25, 0.25, 0.9], titik: [84, 0.35, 0.85, 0.8], mabar: [120, 0.2, 0.35, 0.9], babad: [104, 0.2, 0.4, 0.9], semesta: [0, 0, 0.55, 0.8],
    tubuh: [110, 0.15, 0.35, 0.85], chat: [84, 0.28, 0.55, 0.8], angka: [100, 0.18, 0.4, 0.85], papan: [96, 0.12, 0.4, 0.85],
    orbit: [92, 0.15, 0.45, 0.85], tajuk: [100, 0.12, 0.4, 0.85], cuan: [96, 0.1, 0.3, 0.85], konglo: [84, 0.15, 0.55, 0.8], batin: [80, 0.18, 0.5, 0.8]}[style] ?? PLUGINS[style]?.mix;
  if (W3) {
    if (W3[0]) echo(wet, (60 / W3[0]) * 0.75, W3[1]);
    reverb(wet, W3[2], 1.1); mix(b, wet, W3[3]); reverb(b, 0.12);
    if (style === 'kliping') { lowpass(b.L, 5200); lowpass(b.R, 5200); }
    if (FULL4.includes(style)) { const fc = style === 'chat' ? 4200 : 2600; lowpass(b.L, fc); lowpass(b.R, fc); if (style !== 'chat') { lowpass(b.L, fc * 1.4); lowpass(b.R, fc * 1.4); } dcBlock(b); glue(b); }
    if (FULL5.includes(style)) { const fc = style === 'konglo' ? 2400 : 2700; lowpass(b.L, fc); lowpass(b.R, fc); lowpass(b.L, fc * 1.4); lowpass(b.R, fc * 1.4); dcBlock(b); glue(b); }
  } else {
  if (style === 'geometrik' || style === 'terminal') echo(wet, (60 / (style === 'geometrik' ? 118 : 96)) * 0.75, 0.3);
  reverb(wet, style === 'blueprint' || style === 'geometrik' ? 0.3 : 0.85, 1.1); mix(b, wet, style === 'blueprint' || style === 'geometrik' ? 1 : 0.75); reverb(b, style === 'hikayat' ? 0.3 : 0.15);
  }
  PLUGINS[style]?.post?.(b);
  // intentional silences + head/tail fades
  for (let i = 0; i < b.L.length; i++) {
    const t = i / SR; const s = at(t);
    let g = Math.min(1, t / 0.25) * Math.max(0, Math.min(1, (secs - t) / 1.2));
    if (s.mood === 'silence') g *= Math.max(0, Math.min(1, (s.start + 0.25 - t) / 0.25, (t - s.end + 0.25) / 0.25));
    b.L[i] *= g; b.R[i] *= g;
  }
  writeWav(dest, b, 0.85);
  console.log(`Style score (${style}): ${dest} (${secs.toFixed(2)}s, 48kHz, stereo, ${sections.length} sections, ${(plan.styleHits ?? []).length} hits, ${(plan.accents ?? []).length} accents)`);
  console.log('Procedural fallback in the style\'s sound: audition and mix it; do not claim professional music quality without listening.');
}

// ---------- one-shot SFX ----------
const one = (sec, fn) => { const b = buf(sec); fn(b); return b; };
const sweep = (b, f0, f1, dur, g) => { let ph = 0; for (let i = 0; i < dur * SR; i++) { const k = i / (dur * SR); ph += f0 * (f1 / f0) ** k / SR; put(b, i, Math.sin(2 * Math.PI * ph) * g * Math.sin(Math.PI * Math.min(1, k * 1.05))); } };
const nburst = (b, t0, dur, g, lpA = 0.3, hp = true) => { const s0 = Math.round(t0 * SR); let lp = 0, prev = 0; for (let i = 0; i < dur * SR; i++) { lp += lpA * (noise() - lp); put(b, s0 + i, (hp ? lp - prev : lp) * g * Math.exp(-i / SR / (dur / 4))); prev = lp; } };
const swish = (b, dur, g, flutter = 0) => { let lp = 0, prev = 0; for (let i = 0; i < dur * SR; i++) { const k = i / (dur * SR); lp += (0.05 + 0.4 * Math.sin(Math.PI * k)) * (noise() - lp); const fl = flutter ? 0.6 + 0.4 * Math.sin(2 * Math.PI * flutter * i / SR) : 1; put(b, i, (lp - prev * 0.6) * g * Math.sin(Math.PI * k) * fl, (k - 0.5) * 0.6); prev = lp; } };
const bells = (b, t0, freqs, g, decay = 0.5) => { const s0 = Math.round(t0 * SR); for (let i = 0; i < decay * 4 * SR; i++) { const tt = i / SR; let v = 0; freqs.forEach((f, j) => { v += Math.sin(2 * Math.PI * f * tt) * Math.exp(-tt / (decay / (1 + j * 0.6))); }); put(b, s0 + i, v * g / freqs.length * Math.min(1, tt / 0.002)); } };
const tone = (b, dur, fn, g) => { let ph = 0; for (let i = 0; i < dur * SR; i++) { const tt = i / SR; const [f, a] = fn(tt); ph += f / SR; put(b, i, Math.sin(2 * Math.PI * ph) * a * g); } };
const whoosh = () => one(0.8, (b) => swish(b, 0.7, 0.8));
// v1.15 FULL4 helpers: one4 = one() + 25 ms tail fade (no end clicks); air = dark 2-pole filtered air (no >4 kHz hiss).
const one4 = (sec, fn) => { const b = one(sec, fn); const n = b.L.length, f = Math.round(0.025 * SR); for (let i = 0; i < f; i++) { const g = i / f; b.L[n - 1 - i] *= g; b.R[n - 1 - i] *= g; } return b; };
const soft = (b, fc) => { lowpass(b.L, fc); lowpass(b.R, fc); };
function air(b, t0, dur, g, cut = 0.09, p0 = -0.4, p1 = 0.4) { const s0 = Math.round(t0 * SR); let a = 0, c = 0; for (let i = 0; i < dur * SR; i++) { const k = i / (dur * SR); const co = 0.012 + cut * Math.sin(Math.PI * k); a += co * (noise() - a); c += co * (a - c); put(b, s0 + i, c * 2.6 * g * Math.sin(Math.PI * k) ** 1.5, p0 + (p1 - p0) * k); } }
function glide(b, t0, f0, f1, dur, g, pan = 0) { const s0 = Math.round(t0 * SR); let ph = 0; for (let i = 0; i < dur * SR; i++) { const k = i / (dur * SR); ph += f0 * (f1 / f0) ** k / SR; put(b, s0 + i, Math.sin(2 * Math.PI * ph) * g * Math.sin(Math.PI * Math.min(1, k * 1.05)), pan); } }
const airWhoosh = () => one4(0.9, (b) => { air(b, 0, 0.7, 1, 0.1); reverb(b, 0.15, 0.6); });
const softPop = () => one4(0.25, (b) => { glide(b, 0, 300, 1000, 0.08, 0.8); sinePluck(b, 0.02, 91, 0.12, 0.04); });
const softStamp = () => one4(0.6, (b) => { kick(b, 0, 0.9); nburst(b, 0.004, 0.09, 0.55, 0.12, false); nburst(b, 0, 0.025, 0.3, 0.7); });
const springBoing = () => one4(0.6, (b) => tone(b, 0.55, (tt) => [230 + 160 * Math.sin(tt * 40) * Math.exp(-tt * 6) + 240 * tt, Math.exp(-tt * 5)], 0.7));
const finalDong = (f, root) => () => one4(4.2, (b) => { metal(b, 0, f, 0.7, 2.0); metal(b, 0.01, f * 2, 0.25, 1.3, 0.2); pad(b, 0, 1.6, [root, root + 12, root + 19], 0.25, 700); reverb(b, 0.4, 1.2); });
/** Chalk on a board: stick-slip grains on band-limited noise; rate/dur give the variants. */
const chalkStroke = (dur, rate) => () => one4(dur + 0.05, (b) => {
  let lp = 0, prev = 0, ph = 0; wood(b, 0, 62, 0.08);
  for (let i = 0; i < dur * SR; i++) { const tt = i / SR; const k = tt / dur; ph += rate * (1 + 0.3 * Math.sin(tt * 37)) / SR; const grain = Math.max(0, Math.sin(2 * Math.PI * ph)) ** 6; lp += 0.4 * (noise() - lp); const x = lp - prev; prev = lp; put(b, i, x * (0.35 + 0.9 * grain) * Math.sin(Math.PI * Math.min(1, k)) ** 0.5, -0.1 + 0.2 * k); }
  soft(b, 5200);
});

// v1.19 SFX helpers: fadeOut = squared fade over the last `sec` (short tails); coins; heavy thud (as angka's).
const fadeOut = (b, sec) => { const n = b.L.length, f = Math.round(sec * SR); for (let i = 0; i < f; i++) { const g = (i / f) ** 2; b.L[n - 1 - i] *= g; b.R[n - 1 - i] *= g; } };
function coinClink(b, t0, f, g, pan = 0) { metal(b, t0, f, g, 0.22, pan, [[1, 1], [2.08, 0.55], [3.36, 0.3], [4.9, 0.12]]); tick(b, t0, g * 0.3, f * 1.3, pan); }
const coinSingle = () => one4(0.7, (b) => { coinClink(b, 0, 2750, 0.7, 0); coinClink(b, 0.09, 2900, 0.25, 0.1); soft(b, 7500); });
const coinPile = (f0) => () => one4(1.05, (b) => {
  for (let k = 0; k < 16; k++) coinClink(b, 0.75 * (k / 16) ** 1.6 + rnd() * 0.03, f0 * (0.85 + rnd() * 0.4), 0.5 * (1 - k * 0.035), rnd() * 0.8 - 0.4);
  for (let k = 0; k < 10; k++) nburst(b, k * 0.07 + rnd() * 0.03, 0.03, 0.15, 0.25);
  soft(b, 6500); fadeOut(b, 0.2);
});
const heavyThud = () => one4(0.32, (b) => { let ph = 0; for (let i = 0; i < 0.3 * SR; i++) { const tt = i / SR; ph += (52 + 90 * Math.exp(-tt / 0.025)) / SR; put(b, i, Math.sin(2 * Math.PI * ph) * Math.exp(-tt / 0.065) * Math.min(1, tt / 0.001)); } nburst(b, 0, 0.05, 0.5, 0.06, false); });
const papanDing = () => one4(1.6, (b) => { bells(b, 0, [1568, 2349, 3136], 0.7, 0.5); reverb(b, 0.3, 0.9); });
const ideaChime = () => one4(1.4, (b) => { bells(b, 0, [1568, 2349], 0.7, 0.45); reverb(b, 0.3, 0.9); });
const clockTick = () => one4(0.15, (b) => { wood(b, 0, 93, 0.35); tick(b, 0, 0.3, 1900); });

const SFX = {
  arsip: {
    type: ['typewriter burst (~7 keys)', () => one(0.75, (b) => { for (let k = 0; k < 7; k++) { const t0 = (k / 7) * 0.6 + rnd() * 0.03; nburst(b, t0, 0.02, 0.9, 0.9); bass(b, t0, 40 + Math.floor(rnd() * 4), 0.04, 0.22); } })],
    stamp: ['rubber stamp slam', () => one(0.6, (b) => { kick(b, 0, 1); nburst(b, 0.005, 0.08, 0.7, 0.15, false); nburst(b, 0, 0.03, 0.4, 0.8); })],
    paper: ['sheet slides / lands', () => one(0.5, (b) => swish(b, 0.42, 0.9))],
    scroll: ['parchment unrolls', () => one(0.8, (b) => swish(b, 0.7, 0.8, 18))],
    pin: ['push-pin', () => one(0.15, (b) => { tick(b, 0, 0.6, 3200); tick(b, 0.035, 0.3, 1800); })],
    marker: ['red marker squeak (circle / cross-out)', () => one(0.45, (b) => { let ph = 0; for (let i = 0; i < 0.4 * SR; i++) { const tt = i / SR; ph += (1700 + 300 * Math.sin(tt * 40) + 500 * tt) / SR; put(b, i, (Math.sin(2 * Math.PI * ph) * 0.3 + noise() * 0.25) * Math.sin(Math.PI * tt / 0.4) * 0.6); } })],
    string: ['red string pulled tight', () => one(1.0, (b) => pluck(b, 0, 55, 0.8, 0.994, 0, 0.9, 0.6))],
    bell: ['typewriter bell', () => one(1.6, (b) => bells(b, 0, [2093, 5274, 3136], 0.8, 0.4))],
    thud: ['dull thud', () => one(0.5, (b) => { kick(b, 0, 0.9); nburst(b, 0, 0.1, 0.3, 0.05, false); })],
    shutter: ['polaroid shutter', () => one(0.35, (b) => { tick(b, 0, 0.9, 1500); nburst(b, 0.02, 0.12, 0.5, 0.5); tick(b, 0.12, 0.6, 1100); })],
    tick: ['clock tick / evidence marker', () => one(0.1, (b) => tick(b, 0, 0.9, 2600))],
    whoosh: ['camera move between stations', whoosh],
  },
  blueprint: {
    blip: ['callout / label appears', () => one(0.15, (b) => { bells(b, 0, [1320], 0.6, 0.04); bells(b, 0.05, [1980], 0.4, 0.04); })],
    scribe: ['line draws itself', () => one(0.45, (b) => { let lp = 0, prev = 0; for (let i = 0; i < 0.4 * SR; i++) { const tt = i / SR; lp += 0.6 * (noise() - lp); put(b, i, (lp - prev) * 0.5 * (0.6 + 0.4 * Math.sin(tt * 90)) * Math.sin(Math.PI * tt / 0.4)); prev = lp; } })],
    confirm: ['check / spec confirmed', () => one(0.6, (b) => { bells(b, 0, [880], 0.6, 0.08); bells(b, 0.09, [1318], 0.6, 0.12); })],
    drop: ['falling tone', () => one(0.5, (b) => sweep(b, 620, 140, 0.45, 0.7))],
    whir: ['machine spins up', () => one(1.9, (b) => { let ph = 0; for (let i = 0; i < 1.8 * SR; i++) { const tt = i / SR; ph += (180 + 700 * (tt / 1.8) ** 1.5) / SR; put(b, i, ((2 * (ph % 1) - 1) * 0.3 + Math.sin(4 * Math.PI * ph) * 0.3) * (0.5 + 0.5 * Math.sin(tt * 60)) * Math.min(1, tt / 0.3) * 0.6); } })],
    clank: ['metal clamp / mechanism locks', () => one(1.4, (b) => { bells(b, 0, [320, 873, 1530, 2470, 3911], 1.0, 0.35); nburst(b, 0, 0.06, 0.9, 0.6); kick(b, 0, 0.8); })],
    snap: ['cable / line snaps', () => one(0.5, (b) => { nburst(b, 0, 0.05, 1, 0.8); bells(b, 0, [180, 410], 0.5, 0.15); })],
    chop: ['axe / cut', () => one(0.6, (b) => { nburst(b, 0, 0.05, 1, 0.7); kick(b, 0.01, 0.8); nburst(b, 0.02, 0.2, 0.3, 0.1, false); })],
    spring: ['spring compresses', () => one(1.0, (b) => tone(b, 0.9, (tt) => [260 + 60 * Math.sin(tt * 55) * Math.exp(-tt * 3), Math.exp(-tt / 0.35)], 0.8))],
    alarm: ['warning beep', () => one(0.7, (b) => { for (let k = 0; k < 2; k++) bells(b, k * 0.22, [1400], 0.6, 0.05); })],
    whoosh: ['camera move to a detail panel', whoosh],
  },
  sketsa: {
    scribble: ['pencil scribble', () => one(0.6, (b) => { let lp = 0, prev = 0; for (let i = 0; i < 0.55 * SR; i++) { const tt = i / SR; lp += 0.5 * (noise() - lp); put(b, i, (lp - prev) * 0.7 * Math.max(0, Math.sin(tt * 34)) ** 2 * Math.sin(Math.PI * tt / 0.55)); prev = lp; } })],
    flip: ['page flip', () => one(0.6, (b) => swish(b, 0.5, 1, 22))],
    pop: ['doodle pops in', () => one(0.2, (b) => tone(b, 0.12, (tt) => [400 + 1800 * tt, Math.exp(-tt / 0.03)], 0.8))],
    squeak: ['marker / highlighter squeak', () => one(0.45, (b) => { let ph = 0; for (let i = 0; i < 0.4 * SR; i++) { const tt = i / SR; ph += (2000 + 400 * Math.sin(tt * 50)) / SR; put(b, i, (Math.sin(2 * Math.PI * ph) * 0.25 + noise() * 0.2) * Math.sin(Math.PI * tt / 0.4) * 0.6); } })],
    boing: ['comic boing', () => one(0.8, (b) => tone(b, 0.7, (tt) => [520 * Math.exp(-tt * 1.6) + 90 * Math.sin(tt * 70) * Math.exp(-tt * 4), Math.exp(-tt / 0.3)], 0.7))],
    ding: ['idea / reveal ding', () => one(1.6, (b) => bells(b, 0, [1568, 2349, 3136], 0.9, 0.45))],
    chime: ['warm 3-note chime', () => one(2.2, (b) => { bells(b, 0, [1046], 0.7, 0.5); bells(b, 0.18, [1318], 0.7, 0.5); bells(b, 0.36, [1568], 0.7, 0.6); })],
    switch: ['light switch click', () => one(0.2, (b) => { tick(b, 0, 0.9, 1800); tick(b, 0.05, 0.6, 1200); })],
    bubble: ['bubbles / experiment', () => one(0.5, (b) => [0, 0.1, 0.2].forEach((o, i) => { const s0 = Math.round(o * SR); for (let k = 0; k < 0.08 * SR; k++) { const tt = k / SR; put(b, s0 + k, Math.sin(2 * Math.PI * (500 + i * 220 + 2400 * tt) * tt) * Math.exp(-tt / 0.03) * 0.7); } }))],
    tick: ['small tick', () => one(0.1, (b) => tick(b, 0, 0.9, 2600))],
    whoosh: ['page or object slides', whoosh],
  },
  hikayat: {
    gong: ['gong (scene opens / big moment)', () => one(6, (b) => gong(b, 0, 62, 0.9, 4.5))],
    kecrek: ['kecrek metal plates (dalang cue)', () => one(0.5, (b) => { for (let k = 0; k < 3; k++) { nburst(b, k * 0.045, 0.06, 0.9, 0.95); bells(b, k * 0.045, [3400 + k * 300, 5100], 0.25, 0.05); } })],
    swoosh: ['gunungan / puppet sweeps across', () => one(0.9, (b) => swish(b, 0.8, 0.9))],
    kendang: ['kendang drum hit', () => one(0.5, (b) => { kendang(b, 0, 0.9); kendang(b, 0.12, 0.6, true); })],
    chime: ['saron bell (gold, reveal)', () => one(2.4, (b) => { metal(b, 0, 784, 0.6, 1.2); metal(b, 0.14, 1176, 0.4, 1.2); })],
    magic: ['transformation shimmer', () => one(2.4, (b) => [0, 1, 2, 3, 4, 5].forEach((i) => metal(b, i * 0.07, SLENDRO(784, i * 2), 0.35, 0.9, (i % 2 ? 0.3 : -0.3))))],
    water: ['water ripple', () => one(1.6, (b) => { for (let k = 0; k < 9; k++) tone(b, 0.1, (tt) => [380 + k * 60 + 900 * tt, Math.exp(-tt / 0.03)], 0.3); swish(b, 1.4, 0.35); })],
    splash: ['fish splash', () => one(0.9, (b) => { nburst(b, 0, 0.35, 0.9, 0.5); swish(b, 0.6, 0.5); })],
    thunder: ['thunder', () => one(3.5, (b) => { nburst(b, 0, 0.15, 1, 0.6); let lp = 0; for (let i = 0; i < 3.2 * SR; i++) { const tt = i / SR; lp += 0.012 * (noise() - lp); put(b, i, lp * 6 * Math.exp(-tt / 1.1) * (0.6 + 0.4 * Math.sin(tt * 9))); } })],
    rain: ['rain (3 s)', () => one(3.2, (b) => { for (let i = 0; i < 3 * SR; i++) put(b, i, noise() * 0.18 * Math.min(1, i / SR / 0.4) * Math.min(1, (3 - i / SR) / 0.4), rnd() - 0.5); for (let k = 0; k < 90; k++) tick(b, rnd() * 3, 0.15, 2000 + rnd() * 3000, rnd() - 0.5); })],
    flood: ['rising water', () => one(2.6, (b) => { let lp = 0; for (let i = 0; i < 2.5 * SR; i++) { const k = i / (2.5 * SR); lp += (0.01 + 0.05 * k) * (noise() - lp); put(b, i, lp * 3 * Math.sin(Math.PI * k)); } })],
    boom: ['volcano eruption', () => one(4, (b) => { kick(b, 0, 1); gong(b, 0, 40, 0.8, 2); let lp = 0; for (let i = 0; i < 3.5 * SR; i++) { const tt = i / SR; lp += 0.02 * (noise() - lp); put(b, i, lp * 5 * Math.exp(-tt / 1.2)); } })],
    rumble: ['ground collapses', () => one(2.4, (b) => { let lp = 0; for (let i = 0; i < 2.2 * SR; i++) { const tt = i / SR; lp += 0.01 * (noise() - lp); put(b, i, lp * 7 * Math.sin(Math.PI * tt / 2.2) * (0.7 + 0.3 * Math.sin(tt * 23))); } })],
  },
  geometrik: {
    tick: ['digit tick', () => one(0.1, (b) => tick(b, 0, 0.9, 2900))],
    slam: ['number slams in', () => one(0.6, (b) => { kick(b, 0, 1); clap(b, 0, 0.6); })],
    pop: ['block pops', () => one(0.2, (b) => tone(b, 0.12, (tt) => [520 + 1400 * tt, Math.exp(-tt / 0.03)], 0.8))],
    click: ['operator click', () => one(0.12, (b) => { tick(b, 0, 0.9, 1600); tick(b, 0.02, 0.5, 2600); })],
    swipe: ['bar / label slides in', () => one(0.35, (b) => swish(b, 0.28, 0.9))],
    wipe: ['full-frame wipe', () => one(0.6, (b) => swish(b, 0.5, 1))],
    flip: ['frame flips red', () => one(0.7, (b) => { swish(b, 0.4, 0.9); kick(b, 0.35, 0.6); })],
    ding: ['result ding', () => one(1.2, (b) => bells(b, 0, [1318, 1976], 0.8, 0.3))],
    rise: ['value rises', () => one(0.8, (b) => sweep(b, 300, 1200, 0.7, 0.6))],
    down: ['value falls', () => one(0.8, (b) => sweep(b, 900, 220, 0.7, 0.6))],
    cut: ['shape sliced', () => one(0.3, (b) => { nburst(b, 0, 0.08, 1, 0.9); tone(b, 0.15, (tt) => [2400 - 6000 * tt, Math.exp(-tt / 0.05)], 0.4); })],
    thud: ['object lands', () => one(0.4, (b) => kick(b, 0, 0.8))],
  },
  terminal: {
    ting: ['phone notification', () => one(1.2, (b) => { bells(b, 0, [1760], 0.8, 0.25); bells(b, 0.12, [2637], 0.7, 0.35); })],
    msg: ['message bubble', () => one(0.3, (b) => tone(b, 0.15, (tt) => [880 + 600 * tt, Math.exp(-tt / 0.05)], 0.6))],
    keys: ['typing burst', () => one(0.8, (b) => { for (let k = 0; k < 8; k++) tick(b, k * 0.08 + rnd() * 0.02, 0.7, 1200 + rnd() * 1500, rnd() - 0.5); })],
    key: ['single key', () => one(0.08, (b) => tick(b, 0, 0.9, 1500))],
    blip: ['UI blip', () => one(0.15, (b) => { bells(b, 0, [1480], 0.6, 0.04); })],
    glitch: ['digital glitch', () => one(0.35, (b) => { for (let i = 0; i < 0.3 * SR; i++) { const step = Math.floor(i / 220); put(b, i, (rnd() < 0.5 ? 1 : -1) * 0.5 * ((step * 7919) % 3 === 0 ? 1 : 0.2) * Math.sign(Math.sin(i * 0.05 * (1 + (step % 5))))); } })],
    drone: ['dark synth drone', () => one(2.4, (b) => { synth(b, 0, 33, 2, 0.8, 300); synth(b, 0, 40, 2, 0.4, 500); })],
    ok: ['confirm', () => one(0.4, (b) => { bells(b, 0, [988], 0.6, 0.05); bells(b, 0.08, [1480], 0.6, 0.08); })],
    warn: ['warning beeps', () => one(0.7, (b) => { for (let k = 0; k < 2; k++) synth(b, k * 0.2, 69, 0.12, 0.6, 2000, 0, true); })],
    lock: ['lock click', () => one(0.5, (b) => { tick(b, 0, 0.9, 900); kick(b, 0.01, 0.4); bells(b, 0.08, [1320], 0.3, 0.06); })],
    granted: ['access granted', () => one(1.2, (b) => [0, 1, 2, 3].forEach((i) => synth(b, i * 0.09, 72 + [0, 4, 7, 12][i], 0.12, 0.5, 3000, 0, true)))],
    drain: ['balance drains', () => one(1.4, (b) => { sweep(b, 1400, 120, 1.2, 0.6); for (let k = 0; k < 14; k++) tick(b, k * 0.08, 0.3, 2500 - k * 120); })],
    alarm: ['alarm', () => one(0.9, (b) => { for (let k = 0; k < 3; k++) synth(b, k * 0.25, 76, 0.18, 0.6, 2500, 0, true); })],
    error: ['error buzz', () => one(0.5, (b) => synth(b, 0, 40, 0.4, 0.8, 1200, 0, true))],
    x: ['short buzz (✗)', () => one(0.25, (b) => synth(b, 0, 45, 0.16, 0.7, 1500, 0, true))],
  },
  lantang: {
    slam: ['word slams in', () => one(0.7, (b) => { kick(b, 0, 1); clap(b, 0, 0.7); nburst(b, 0, 0.12, 0.5, 0.1, false); })],
    whoosh: ['card / word flies', whoosh],
    swipe: ['colour card wipes', () => one(0.35, (b) => swish(b, 0.28, 0.9))],
    pop: ['small word pops', () => one(0.2, (b) => tone(b, 0.12, (tt) => [560 + 1500 * tt, Math.exp(-tt / 0.03)], 0.8))],
    stretch: ['letters stretch wide', () => one(0.6, (b) => { tone(b, 0.5, (tt) => [150 + 900 * tt ** 1.4 + 25 * Math.sin(tt * 90), Math.sin(Math.PI * tt / 0.5)], 0.6); swish(b, 0.45, 0.4); })],
    squeeze: ['letters squeeze narrow', () => one(0.45, (b) => { tone(b, 0.35, (tt) => [Math.max(110, 900 - 2300 * tt), Math.sin(Math.PI * tt / 0.35)], 0.6); nburst(b, 0.3, 0.05, 0.5, 0.6); })],
    tick: ['digit tick', () => one(0.1, (b) => tick(b, 0, 0.9, 2600))],
    thud: ['heavy word lands', () => one(0.5, (b) => { kick(b, 0, 0.9); nburst(b, 0, 0.1, 0.3, 0.05, false); })],
    riser: ['build-up (1.5 s, peak at end)', () => one(1.6, (b) => { riser(b, 0, 1.5, 0.9); sweep(b, 200, 1500, 1.5, 0.18); })],
    snap: ['finger snap / cut', () => one(0.25, (b) => { nburst(b, 0, 0.03, 1, 0.9); tick(b, 0, 0.6, 2200); })],
    ding: ['payoff ding', () => one(1.4, (b) => bells(b, 0, [1568, 2349], 0.8, 0.35))],
    clock: ['tick-tock', () => one(0.9, (b) => { tick(b, 0, 0.8, 2700); tick(b, 0.45, 0.7, 1900); })],
  },
  flatlife: {
    pop: ['cartoon pop', () => one(0.2, (b) => tone(b, 0.12, (tt) => [600 + 1700 * tt, Math.exp(-tt / 0.03)], 0.8))],
    boing: ['comic boing / squash', () => one(0.8, (b) => tone(b, 0.7, (tt) => [480 * Math.exp(-tt * 1.6) + 90 * Math.sin(tt * 70) * Math.exp(-tt * 4), Math.exp(-tt / 0.3)], 0.7))],
    step: ['soft footstep', () => one(0.25, (b) => { kick(b, 0, 0.35); nburst(b, 0, 0.06, 0.4, 0.08, false); })],
    bonk: ['hammer bonk', () => one(0.6, (b) => { tone(b, 0.3, (tt) => [700 * Math.exp(-tt * 9) + 170, Math.exp(-tt / 0.08)], 0.8); kick(b, 0, 0.5); bells(b, 0, [1240], 0.2, 0.06); })],
    squeak: ['rubber squeak / ouch', () => one(0.3, (b) => tone(b, 0.25, (tt) => [1350 + 650 * Math.sin(tt * 75), Math.sin(Math.PI * tt / 0.25)], 0.6))],
    ding: ['bright ding', () => one(1.4, (b) => bells(b, 0, [1318, 1976, 2637], 0.8, 0.35))],
    whoosh: ['character / prop slides', whoosh],
    iris: ['iris wipe', () => one(0.55, (b) => { swish(b, 0.45, 0.8); sweep(b, 380, 1100, 0.45, 0.15); })],
    clink: ['screw / small metal', () => one(0.6, (b) => { bells(b, 0, [2900, 4150, 6200], 0.7, 0.1); bells(b, 0.07, [3300, 5100], 0.35, 0.08); })],
    creak: ['shelf creaks / tilts', () => one(0.8, (b) => { let ph = 0; for (let i = 0; i < 0.7 * SR; i++) { const tt = i / SR; ph += (190 + 70 * Math.sin(tt * 6)) / SR; const pulse = Math.max(0, Math.sin(2 * Math.PI * 26 * tt)) ** 6; put(b, i, (2 * (ph % 1) - 1) * pulse * Math.sin(Math.PI * tt / 0.7) * 0.7); } })],
    sparkle: ['proud sparkle', () => one(1.2, (b) => [0, 1, 2, 3, 4, 5].forEach((i) => bells(b, i * 0.05, [2000 + i * 380 + rnd() * 200], 0.45, 0.15)))],
    fold: ['paper fold', () => one(0.3, (b) => { swish(b, 0.18, 0.8); tick(b, 0.16, 0.4, 900); })],
    kaching: ['price tag / register', () => one(1.2, (b) => { tick(b, 0, 0.8, 1200); tick(b, 0.03, 0.5, 900); bells(b, 0.07, [2637, 3520, 4186], 0.9, 0.45); })],
  },
  cair: {
    drip: ['water drop', () => one(0.3, (b) => droplet(b, 0, 900, 0.9, 0, 1.6, 0.05))],
    bloop: ['big liquid bloop', () => one(0.5, (b) => droplet(b, 0, 260, 0.9, 0, 2.5, 0.12))],
    bubble: ['bubbles rise', () => one(0.7, (b) => { for (let i = 0; i < 7; i++) droplet(b, i * 0.07 + rnd() * 0.03, 450 + rnd() * 800, 0.45, rnd() - 0.5, 2, 0.035); })],
    splash: ['splash', () => one(1.0, (b) => { nburst(b, 0, 0.35, 0.9, 0.5); swish(b, 0.6, 0.45); for (let i = 0; i < 5; i++) droplet(b, 0.12 + i * 0.07, 600 + rnd() * 900, 0.3, rnd() - 0.5, 1.8, 0.04); })],
    wave: ['liquid wave floods the frame', () => one(1.7, (b) => { let lp = 0; for (let i = 0; i < 1.6 * SR; i++) { const k = i / (1.6 * SR); lp += (0.02 + 0.06 * Math.sin(Math.PI * k)) * (noise() - lp); put(b, i, lp * 3.2 * Math.sin(Math.PI * k) ** 1.5, (k - 0.5) * 0.8); } })],
    glass: ['glass card chime', () => one(2.0, (b) => bells(b, 0, [2093, 4856, 8895], 0.7, 0.6))],
    swell: ['blob swells', () => one(1.4, (b) => { sweep(b, 110, 330, 1.3, 0.5); riser(b, 0, 1.3, 0.35); })],
    drain: ['liquid drains away', () => one(1.3, (b) => { tone(b, 1.2, (tt) => [500 * Math.exp(-tt * 2.2) + 70, (0.6 + 0.4 * Math.sin(tt * 55)) * Math.sin(Math.PI * Math.min(1, tt / 1.2))], 0.6); })],
    whoosh: ['liquid swish', () => one(0.8, (b) => swish(b, 0.7, 0.8, 9))],
    gulp: ['gulp', () => one(0.45, (b) => { droplet(b, 0, 170, 0.9, 0, 1.2, 0.1); droplet(b, 0.16, 210, 0.6, 0, 1.2, 0.08); })],
    pour: ['pouring water', () => one(1.6, (b) => { let lp = 0; for (let i = 0; i < 1.5 * SR; i++) { const tt = i / SR; lp += 0.08 * (noise() - lp); put(b, i, lp * 1.5 * (0.7 + 0.3 * Math.sin(tt * 37)) * Math.min(1, tt / 0.1) * Math.min(1, (1.5 - tt) / 0.3)); } for (let i = 0; i < 12; i++) droplet(b, rnd() * 1.4, 500 + rnd() * 1100, 0.18, rnd() - 0.5, 1.6, 0.04); })],
    pop: ['small bubble pop', () => one(0.2, (b) => droplet(b, 0, 1300, 0.8, 0, 0.8, 0.03))],
  },
  peta: {
    pin: ['map pin drops', () => one(0.5, (b) => { tick(b, 0, 0.7, 3200); kick(b, 0.01, 0.3); bells(b, 0.02, [1760], 0.3, 0.12); })],
    swoosh: ['camera flies over the map', () => one(1.0, (b) => swish(b, 0.9, 0.8))],
    draw: ['line draws on the map', () => one(0.9, (b) => { let lp = 0, prev = 0; for (let i = 0; i < 0.85 * SR; i++) { const tt = i / SR; lp += 0.55 * (noise() - lp); put(b, i, (lp - prev) * 0.5 * (0.65 + 0.35 * Math.sin(tt * 70)) * Math.sin(Math.PI * tt / 0.85)); prev = lp; } })],
    stamp: ['label stamp', () => one(0.6, (b) => { kick(b, 0, 0.9); nburst(b, 0.005, 0.08, 0.6, 0.15, false); nburst(b, 0, 0.03, 0.35, 0.8); })],
    click: ['UI click', () => one(0.12, (b) => { tick(b, 0, 0.9, 1600); tick(b, 0.02, 0.5, 2600); })],
    paper: ['card slides in', () => one(0.5, (b) => swish(b, 0.42, 0.9))],
    rumble: ['deep water rumble', () => one(2.2, (b) => { let lp = 0; for (let i = 0; i < 2.1 * SR; i++) { const tt = i / SR; lp += 0.012 * (noise() - lp); put(b, i, lp * 6 * Math.sin(Math.PI * tt / 2.1) * (0.75 + 0.25 * Math.sin(tt * 11))); } })],
    wave: ['sea washes / level changes', () => one(1.8, (b) => { let lp = 0; for (let i = 0; i < 1.7 * SR; i++) { const k = i / (1.7 * SR); lp += (0.03 + 0.05 * Math.sin(Math.PI * k)) * (noise() - lp); put(b, i, lp * 2.6 * Math.sin(Math.PI * k), (k - 0.5) * 0.6); } })],
    ding: ['reveal ding', () => one(1.3, (b) => bells(b, 0, [1318, 1976], 0.8, 0.3))],
    thud: ['icon lands', () => one(0.4, (b) => kick(b, 0, 0.8))],
    tick: ['counter tick', () => one(0.1, (b) => tick(b, 0, 0.9, 2600))],
    pop: ['icon pops', () => one(0.2, (b) => tone(b, 0.12, (tt) => [520 + 1400 * tt, Math.exp(-tt / 0.03)], 0.8))],
  },
  kliping: {
    tape: ['tape pulled + stuck', () => one(0.45, (b) => { let lp = 0, prev = 0; for (let i = 0; i < 0.35 * SR; i++) { const tt = i / SR; lp += 0.7 * (noise() - lp); put(b, i, (lp - prev) * 0.6 * (0.5 + 0.5 * Math.sign(Math.sin(tt * 900))) * Math.sin(Math.PI * tt / 0.35)); prev = lp; } tick(b, 0.36, 0.5, 900); })],
    tear: ['paper tears', () => one(0.55, (b) => { let lp = 0; for (let i = 0; i < 0.5 * SR; i++) { const tt = i / SR; lp += 0.35 * (noise() - lp); put(b, i, lp * 1.4 * (0.4 + 0.6 * (rnd() < 0.3 ? 1 : 0)) * Math.sin(Math.PI * tt / 0.5) * (1 - tt)); } })],
    slap: ['scrap slapped down', () => one(0.4, (b) => { nburst(b, 0, 0.06, 1, 0.6); kick(b, 0, 0.4); })],
    snip: ['scissors snip', () => one(0.3, (b) => { bells(b, 0, [3800, 5600], 0.6, 0.03); nburst(b, 0, 0.02, 0.7, 0.9); bells(b, 0.09, [4200], 0.4, 0.03); nburst(b, 0.09, 0.02, 0.5, 0.9); })],
    stamp: ['rubber stamp', () => one(0.6, (b) => { kick(b, 0, 1); nburst(b, 0.005, 0.08, 0.7, 0.15, false); nburst(b, 0, 0.03, 0.4, 0.8); })],
    marker: ['marker squeak', () => one(0.45, (b) => { let ph = 0; for (let i = 0; i < 0.4 * SR; i++) { const tt = i / SR; ph += (1700 + 300 * Math.sin(tt * 40) + 500 * tt) / SR; put(b, i, (Math.sin(2 * Math.PI * ph) * 0.3 + noise() * 0.25) * Math.sin(Math.PI * tt / 0.4) * 0.6); } })],
    crumple: ['paper crumple', () => one(0.7, (b) => { for (let k = 0; k < 26; k++) nburst(b, rnd() * 0.6, 0.015 + rnd() * 0.02, 0.5 + rnd() * 0.5, 0.5 + rnd() * 0.4); })],
    paper: ['paper slides', () => one(0.5, (b) => swish(b, 0.42, 0.9))],
    pop: ['sticker pops', () => one(0.2, (b) => tone(b, 0.12, (tt) => [520 + 1400 * tt, Math.exp(-tt / 0.03)], 0.8))],
    ding: ['idea ding', () => one(1.3, (b) => bells(b, 0, [1568, 2349], 0.8, 0.3))],
    buzz: ['phone buzz (2 pulses)', () => one(0.8, (b) => { for (let k = 0; k < 2; k++) synth(b, k * 0.32, 31, 0.2, 0.7, 400, 0, true); })],
    shutter: ['photocopy / camera shutter', () => one(0.35, (b) => { tick(b, 0, 0.9, 1500); nburst(b, 0.02, 0.12, 0.5, 0.5); tick(b, 0.12, 0.6, 1100); })],
  },
  lempung: {
    squish: ['clay squish', () => one(0.45, (b) => { let lp = 0; for (let i = 0; i < 0.4 * SR; i++) { const tt = i / SR; lp += 0.08 * (noise() - lp); put(b, i, lp * 2.2 * Math.sin(Math.PI * tt / 0.4) * (0.7 + 0.3 * Math.sin(tt * 90))); } tone(b, 0.3, (tt) => [260 - 400 * tt, Math.exp(-tt / 0.1)], 0.3); })],
    plop: ['clay plop / lands', () => one(0.4, (b) => { droplet(b, 0, 180, 0.8, 0, 1.4, 0.09); kick(b, 0, 0.4); })],
    boing: ['bouncy boing', () => one(0.8, (b) => tone(b, 0.7, (tt) => [430 * Math.exp(-tt * 1.4) + 80 * Math.sin(tt * 65) * Math.exp(-tt * 4), Math.exp(-tt / 0.3)], 0.7))],
    pop: ['small pop', () => one(0.2, (b) => tone(b, 0.12, (tt) => [480 + 1500 * tt, Math.exp(-tt / 0.03)], 0.8))],
    roll: ['rolling pin', () => one(1.2, (b) => { let lp = 0; for (let i = 0; i < 1.1 * SR; i++) { const tt = i / SR; lp += 0.03 * (noise() - lp); put(b, i, lp * 4 * (0.6 + 0.4 * Math.sin(tt * 38)) * Math.sin(Math.PI * tt / 1.1)); } })],
    slap: ['dough slap', () => one(0.45, (b) => { nburst(b, 0, 0.08, 1, 0.25, false); kick(b, 0, 0.6); })],
    stretch: ['dough stretch', () => one(0.7, (b) => tone(b, 0.6, (tt) => [140 + 500 * tt ** 1.3 + 20 * Math.sin(tt * 70), Math.sin(Math.PI * tt / 0.6)], 0.6))],
    puff: ['dough puffs up', () => one(0.9, (b) => { sweep(b, 120, 300, 0.8, 0.35); let lp = 0; for (let i = 0; i < 0.8 * SR; i++) { lp += 0.04 * (noise() - lp); put(b, i, lp * 1.5 * Math.sin(Math.PI * i / SR / 0.8)); } })],
    sizzle: ['oven heat sizzle', () => one(1.6, (b) => { for (let i = 0; i < 1.5 * SR; i++) { const tt = i / SR; put(b, i, noise() * 0.12 * Math.min(1, tt / 0.2) * Math.min(1, (1.5 - tt) / 0.3)); } for (let k = 0; k < 40; k++) tick(b, rnd() * 1.4, 0.15, 3000 + rnd() * 3000, rnd() - 0.5); })],
    ding: ['oven timer ding', () => one(1.6, (b) => bells(b, 0, [1760, 2637], 0.8, 0.5))],
    bubble: ['gas bubbles', () => one(0.7, (b) => { for (let i = 0; i < 6; i++) droplet(b, i * 0.08 + rnd() * 0.03, 300 + rnd() * 500, 0.45, rnd() - 0.5, 2, 0.05); })],
    thud: ['soft clay thud', () => one(0.4, (b) => { kick(b, 0, 0.7); nburst(b, 0, 0.06, 0.25, 0.06, false); })],
  },
  kaset: {
    click: ['deck button click', () => one(0.2, (b) => { tick(b, 0, 0.9, 1300); tick(b, 0.03, 0.6, 800); })],
    whir: ['tape motor whir', () => one(1.2, (b) => { let ph = 0; for (let i = 0; i < 1.1 * SR; i++) { const tt = i / SR; ph += (110 + 20 * Math.sin(tt * 9)) / SR; put(b, i, (Math.sin(2 * Math.PI * ph) * 0.3 + noise() * 0.05) * Math.min(1, tt / 0.15) * Math.min(1, (1.1 - tt) / 0.2) * 0.8); } })],
    rew: ['rewind squeal', () => one(1.0, (b) => { tone(b, 0.9, (tt) => [900 + 1800 * Math.abs(Math.sin(tt * 7)), 0.5 * Math.sin(Math.PI * tt / 0.9)], 0.5); for (let i = 0; i < 0.9 * SR; i++) put(b, i, noise() * 0.08 * Math.sin(Math.PI * i / SR / 0.9)); })],
    ff: ['fast-forward scrub', () => one(0.8, (b) => { tone(b, 0.7, (tt) => [600 + 1200 * tt, 0.5 * Math.sin(Math.PI * tt / 0.7)], 0.4); for (let i = 0; i < 0.7 * SR; i++) put(b, i, noise() * 0.07); })],
    pause: ['pause clunk', () => one(0.35, (b) => { kick(b, 0, 0.5); tick(b, 0, 0.8, 900); tick(b, 0.05, 0.4, 600); })],
    static: ['TV static burst', () => one(0.6, (b) => { for (let i = 0; i < 0.5 * SR; i++) put(b, i, noise() * 0.5 * Math.min(1, (0.5 - i / SR) / 0.1), rnd() - 0.5); })],
    beep: ['OSD beep', () => one(0.2, (b) => synth(b, 0, 88, 0.08, 0.5, 4000, 0, true))],
    glitch: ['tracking glitch', () => one(0.35, (b) => { for (let i = 0; i < 0.3 * SR; i++) { const step = Math.floor(i / 300); put(b, i, (rnd() < 0.5 ? 1 : -1) * 0.4 * ((step * 7919) % 3 === 0 ? 1 : 0.15)); } })],
    thunk: ['tape eject / insert', () => one(0.5, (b) => { kick(b, 0, 0.7); nburst(b, 0.01, 0.06, 0.6, 0.4); tick(b, 0.12, 0.5, 700); })],
    tvon: ['CRT power-on', () => one(1.0, (b) => { kick(b, 0, 0.6); tone(b, 0.9, (tt) => [9800, 0.08 * Math.exp(-tt / 0.6)], 1); sweep(b, 60, 40, 0.5, 0.4); })],
    chime: ['news sting', () => one(1.8, (b) => { bells(b, 0, [784, 1568], 0.7, 0.4); bells(b, 0.16, [988, 1976], 0.7, 0.4); bells(b, 0.32, [1175, 2349], 0.8, 0.7); })],
    whoosh: ['graphic swish', whoosh],
  },
  piksel: {
    blip: ['dialog text blip', () => one(0.06, (b) => pulse(b, 0, 84, 0.035, 0.5, 0.25))],
    select: ['menu cursor move', () => one(0.1, (b) => pulse(b, 0, 91, 0.05, 0.5, 0.5))],
    confirm: ['menu confirm', () => one(0.2, (b) => { pulse(b, 0, 88, 0.06, 0.5, 0.25); pulse(b, 0.06, 95, 0.09, 0.5, 0.25); })],
    hit: ['damage hit', () => one(0.35, (b) => { chipNoise(b, 0, 0.25, 0.9); pulse(b, 0, 50, 0.15, 0.5, 0.5, 0, -2); })],
    levelup: ['level up fanfare', () => one(1.0, (b) => [72, 76, 79, 84, 88].forEach((m, i) => pulse(b, i * 0.08, m, i === 4 ? 0.45 : 0.08, 0.45, 0.25)))],
    coin: ['coin / reward', () => one(0.5, (b) => { pulse(b, 0, 83, 0.07, 0.45, 0.5); pulse(b, 0.07, 88, 0.3, 0.45, 0.5); })],
    jump: ['jump', () => one(0.3, (b) => pulse(b, 0, 64, 0.22, 0.5, 0.25, 0, 3))],
    powerup: ['power up', () => one(1.0, (b) => { for (let i = 0; i < 12; i++) pulse(b, i * 0.06, 60 + i * 2 + (i % 3) * 4, 0.06, 0.4, 0.25); })],
    error: ['error buzz', () => one(0.35, (b) => pulse(b, 0, 40, 0.28, 0.6, 0.5))],
    warp: ['battle wipe warp', () => one(1.2, (b) => { for (let i = 0; i < 24; i++) pulse(b, i * 0.045, 84 - i * 1.5, 0.045, 0.35, 0.125); chipNoise(b, 0.9, 0.25, 0.3); })],
    step: ['step', () => one(0.08, (b) => chipNoise(b, 0, 0.05, 0.6))],
    heal: ['heal / save', () => one(1.0, (b) => [76, 79, 83, 88, 91].forEach((m, i) => pulse(b, i * 0.1, m, 0.18, 0.3, 0.5)))],
  },
  titik: {
    tick: ['counter tick', () => one(0.08, (b) => tick(b, 0, 0.9, 3800))],
    pop: ['dot pops in', () => one(0.15, (b) => sinePluck(b, 0, 96, 0.8, 0.04))],
    swish: ['dots swarm', () => one(0.7, (b) => swish(b, 0.6, 0.7))],
    ping: ['data ping', () => one(0.9, (b) => sinePluck(b, 0, 93, 0.8, 0.25))],
    chime: ['soft chime', () => one(1.8, (b) => { sinePluck(b, 0, 84, 0.6, 0.6); sinePluck(b, 0.12, 88, 0.6, 0.6); sinePluck(b, 0.24, 91, 0.6, 0.8); })],
    swell: ['rising swell', () => one(1.6, (b) => { sweep(b, 200, 800, 1.5, 0.35); riser(b, 0, 1.5, 0.5); })],
    click: ['UI click', () => one(0.08, (b) => { tick(b, 0, 0.9, 2000); tick(b, 0.015, 0.4, 3200); })],
    whoosh: ['formation change', whoosh],
    drop: ['dot drops', () => one(0.5, (b) => sweep(b, 1200, 300, 0.4, 0.6))],
    sparkle: ['collision sparkle', () => one(1.0, (b) => [0, 1, 2, 3, 4].forEach((i) => sinePluck(b, i * 0.05, 96 + i * 2, 0.35, 0.18, (i % 2 ? 0.3 : -0.3))))],
    hum: ['low hum', () => one(1.4, (b) => tone(b, 1.3, (tt) => [55, Math.sin(Math.PI * tt / 1.3)], 0.6))],
    ding: ['result ding', () => one(1.4, (b) => bells(b, 0, [1318, 1976], 0.8, 0.35))],
  },
  mabar: {
    click: ['UI button click', () => one(0.2, (b) => { tick(b, 0, 0.9, 1800); tick(b, 0.018, 0.5, 900); kick(b, 0, 0.25); })],
    pop: ['bubbly pop', () => one(0.25, (b) => { sweep(b, 320, 1100, 0.08, 0.8); tick(b, 0, 0.3, 2400); })],
    reveal: ['gacha reveal sparkle', () => one(1.2, (b) => { [84, 88, 91, 96].forEach((m, i) => sinePluck(b, i * 0.05, m, 0.5, 0.35, i % 2 ? 0.3 : -0.3)); for (let i = 0; i < 0.8 * SR; i++) put(b, i, noise() * 0.05 * Math.sin(Math.PI * i / SR / 0.8), 0.2); })],
    fail: ['dud result "wah wah"', () => one(1.2, (b) => { synth(b, 0, 67, 0.2, 0.45, 1400); synth(b, 0.22, 64, 0.2, 0.45, 1300); synth(b, 0.44, 60, 0.55, 0.45, 1100); })],
    boing: ['spring boing', () => one(0.6, (b) => tone(b, 0.55, (tt) => [230 + 160 * Math.sin(tt * 40) * Math.exp(-tt * 6) + 240 * tt, Math.exp(-tt * 5)], 0.7))],
    chat: ['chat message blip', () => one(0.35, (b) => { sinePluck(b, 0, 93, 0.6, 0.08); sinePluck(b, 0.06, 98, 0.5, 0.1); })],
    slam: ['card slam', () => one(0.7, (b) => { kick(b, 0, 1); nburst(b, 0, 0.12, 0.6, 0.2, false); tick(b, 0, 0.4, 1200); })],
    whoosh: ['whip pan swish', whoosh],
    wobble: ['magnet wobble', () => one(0.7, (b) => tone(b, 0.6, (tt) => [380 + 120 * Math.sin(tt * 34), Math.sin(Math.PI * tt / 0.6)], 0.45))],
    thud: ['soft landing thud', () => one(0.45, (b) => { kick(b, 0, 0.8); nburst(b, 0, 0.07, 0.3, 0.08, false); })],
    poof: ['cloud poof', () => one(0.8, (b) => { let lp = 0; for (let i = 0; i < 0.7 * SR; i++) { const tt = i / SR; lp += 0.06 * (noise() - lp); put(b, i, lp * 2.2 * Math.min(1, tt / 0.02) * Math.exp(-tt / 0.22)); } sweep(b, 420, 140, 0.35, 0.3); })],
    coo: ['pigeon coo', () => one(0.9, (b) => { tone(b, 0.8, (tt) => [tt < 0.32 ? 300 - 50 * tt : 270 - 60 * (tt - 0.32), (0.55 + 0.45 * Math.sin(tt * 2 * Math.PI * 26)) * Math.sin(Math.PI * Math.min(1, tt / 0.8)) * (tt > 0.3 && tt < 0.38 ? 0.2 : 1)], 0.5); })],
    peck: ['beak peck on button', () => one(0.15, (b) => { wood(b, 0, 86, 0.8); tick(b, 0, 0.4, 3200); })],
    grain: ['seed pellets drop', () => one(0.4, (b) => { for (let i = 0; i < 6; i++) tick(b, i * 0.035 + rnd() * 0.02, 0.5, 2400 + rnd() * 1800, rnd() - 0.5); })],
    buzzer: ['wrong buzzer', () => one(0.45, (b) => { synth(b, 0, 40, 0.32, 0.6, 900, 0, true); synth(b, 0, 41, 0.32, 0.4, 900, 0, true); })],
    levelup: ['level up / new term', () => one(1.2, (b) => { [72, 76, 79, 84].forEach((m, i) => sinePluck(b, i * 0.07, m, 0.55, i === 3 ? 0.6 : 0.2)); bells(b, 0.28, [2093, 3136], 0.4, 0.5); })],
    ding: ['correct ding', () => one(1.4, (b) => bells(b, 0, [1318, 1976], 0.8, 0.4))],
    zap: ['brain signal zap', () => one(0.5, (b) => { sweep(b, 2200, 260, 0.25, 0.4); for (let i = 0; i < 0.25 * SR; i++) put(b, i, noise() * 0.15 * Math.exp(-i / SR / 0.08)); })],
    rise: ['meter rise', () => one(1.2, (b) => { sweep(b, 220, 880, 1.0, 0.35); riser(b, 0, 1.0, 0.4); })],
    coin: ['coin / reward', () => one(0.6, (b) => { sinePluck(b, 0, 88, 0.6, 0.12); sinePluck(b, 0.07, 95, 0.6, 0.35); })],
    spin: ['slot reels spinning', () => one(1.4, (b) => { for (let k = 0; k < 30; k++) tick(b, k * 0.045, 0.35 * Math.min(1, (1.35 - k * 0.045) / 0.3), 1400 + (k % 2) * 300, (k % 2) - 0.5); })],
    stop: ['reel stop clunk', () => one(0.35, (b) => { kick(b, 0, 0.6); wood(b, 0, 62, 0.6); tick(b, 0, 0.5, 900); })],
    gavel: ['gavel knock ×2', () => one(0.6, (b) => { wood(b, 0, 48, 1); kick(b, 0, 0.7); wood(b, 0.17, 48, 0.7); kick(b, 0.17, 0.4); })],
    stamp: ['rubber stamp slam', () => one(0.6, (b) => { kick(b, 0, 1); nburst(b, 0.005, 0.08, 0.7, 0.15, false); nburst(b, 0, 0.03, 0.4, 0.8); })],
    chain: ['chain + lock clink', () => one(0.9, (b) => { for (let i = 0; i < 7; i++) metal(b, i * 0.07 + rnd() * 0.02, 1800 + rnd() * 1600, 0.25, 0.12, rnd() - 0.5); tick(b, 0.55, 0.8, 900); kick(b, 0.55, 0.3); })],
    pause: ['pause menu beep', () => one(0.5, (b) => { sinePluck(b, 0, 84, 0.6, 0.12); sinePluck(b, 0.1, 79, 0.6, 0.2); })],
  },
  babad: {
    whoosh: ['whip pan swish', whoosh],
    thud: ['scene drop thud', () => one(0.5, (b) => { kick(b, 0, 0.9); nburst(b, 0, 0.08, 0.3, 0.08, false); })],
    gong: ['court gong', () => one(4.5, (b) => gong(b, 0, 98, 0.9, 3))],
    slam: ['title slam', () => one(0.7, (b) => { kick(b, 0, 1); nburst(b, 0, 0.12, 0.6, 0.2, false); tick(b, 0, 0.4, 1200); })],
    banner: ['banner / ribbon unfurl', () => one(0.7, (b) => swish(b, 0.6, 0.8, 22))],
    draw: ['map route drawn (pen)', () => one(1.0, (b) => { for (let k = 0; k < 9; k++) nburst(b, k * 0.1 + rnd() * 0.03, 0.06, 0.35, 0.7); swish(b, 0.9, 0.25); })],
    pop: ['pin / label pop', () => one(0.25, (b) => { sweep(b, 320, 1100, 0.08, 0.8); tick(b, 0, 0.3, 2400); })],
    drum: ['war drum (bedug) hits', () => one(1.2, (b) => { kick(b, 0, 1); kendang(b, 0, 0.7); kick(b, 0.32, 0.8); kendang(b, 0.32, 0.5, true); })],
    march: ['marching snare roll', () => one(0.9, (b) => { for (let k = 0; k < 8; k++) snare(b, k * 0.06, 0.25 + k * 0.05); snare(b, 0.6, 0.8); kick(b, 0.6, 0.5); })],
    gulp: ['nervous gulp', () => one(0.35, (b) => tone(b, 0.3, (tt) => [620 - 1200 * tt, Math.sin(Math.PI * tt / 0.3)], 0.6))],
    chime: ['idea chime', () => one(1.4, (b) => bells(b, 0, [1568, 2349], 0.7, 0.45))],
    stamp: ['rubber stamp slam', () => one(0.6, (b) => { kick(b, 0, 1); nburst(b, 0.005, 0.08, 0.7, 0.15, false); nburst(b, 0, 0.03, 0.4, 0.8); })],
    sad: ['sad trombone "wah wah"', () => one(1.4, (b) => { synth(b, 0, 58, 0.24, 0.45, 1000); synth(b, 0.27, 57, 0.24, 0.45, 950); synth(b, 0.54, 56, 0.7, 0.45, 900); })],
    boing: ['spring boing', () => one(0.6, (b) => tone(b, 0.55, (tt) => [230 + 160 * Math.sin(tt * 40) * Math.exp(-tt * 6) + 240 * tt, Math.exp(-tt * 5)], 0.7))],
    clang: ['blade clang', () => one(1.2, (b) => { metal(b, 0, 1250, 0.7, 0.7, -0.2); metal(b, 0.01, 1930, 0.4, 0.5, 0.2); nburst(b, 0, 0.04, 0.4, 0.9); })],
    growl: ['stomach growl', () => one(1.1, (b) => { tone(b, 1.0, (tt) => [78 + 26 * Math.sin(tt * 23) + 18 * Math.sin(tt * 7), (0.55 + 0.45 * Math.sin(tt * 60)) * Math.sin(Math.PI * tt / 1.0)], 0.9); tone(b, 1.0, (tt) => [160 + 40 * Math.sin(tt * 19), 0.35 * Math.sin(Math.PI * tt / 1.0)], 0.5); })],
    wave: ['sea wash', () => one(1.6, (b) => { let lp = 0; for (let i = 0; i < 1.5 * SR; i++) { const tt = i / SR; lp += 0.03 * (noise() - lp); put(b, i, lp * 3 * Math.sin(Math.PI * tt / 1.5), Math.sin(tt * 2) * 0.4); } })],
    moo: ['cow moo', () => one(1.1, (b) => { tone(b, 1.0, (tt) => [150 - 40 * tt + 6 * Math.sin(tt * 30), Math.min(1, tt / 0.12) * Math.sin(Math.PI * Math.min(1, tt / 1.0))], 0.6); tone(b, 1.0, (tt) => [300 - 80 * tt, 0.3 * Math.sin(Math.PI * tt / 1.0)], 0.4); })],
    roll: ['coconuts tumbling', () => one(1.0, (b) => { for (let k = 0; k < 9; k++) wood(b, k * 0.08 + rnd() * 0.03, 48 + Math.floor(rnd() * 7), 0.5, rnd() - 0.5); })],
    shot: ['musket shot', () => one(1.0, (b) => { nburst(b, 0, 0.35, 1, 0.5, false); kick(b, 0, 0.8); tick(b, 0, 0.7, 1800); })],
    shout: ['crowd shout', () => one(1.0, (b) => { [50, 53, 55, 58].forEach((m, j) => synth(b, j * 0.02, m, 0.7, 0.3, 700, (j - 1.5) * 0.3)); let lp = 0; for (let i = 0; i < 0.8 * SR; i++) { lp += 0.15 * (noise() - lp); put(b, i, lp * 0.6 * Math.sin(Math.PI * i / SR / 0.8)); } })],
    barrel: ['hollow barrel knock', () => one(0.6, (b) => { wood(b, 0, 43, 0.9); kick(b, 0, 0.5); wood(b, 0.16, 45, 0.6); })],
    splat: ['wet splat', () => one(0.7, (b) => { nburst(b, 0, 0.22, 1, 0.08, false); sweep(b, 320, 70, 0.25, 0.5); for (let k = 0; k < 4; k++) sinePluck(b, 0.08 + k * 0.05, 74 + k * 3, 0.15, 0.04); })],
    flies: ['flies buzzing', () => one(1.6, (b) => tone(b, 1.5, (tt) => [210 + 30 * Math.sin(tt * 9) + 15 * Math.sin(tt * 31), (0.5 + 0.5 * Math.sin(tt * 140)) * Math.sin(Math.PI * tt / 1.5) * 0.6], 0.5))],
    sneak: ['sneaky pizzicato steps', () => one(1.0, (b) => { [57, 60, 57, 64].forEach((m, k) => pluck(b, k * 0.18, m, 0.5, 0.97, k % 2 ? 0.2 : -0.2, 0.25, 0.5)); })],
    sting: ['dramatic sting', () => one(1.6, (b) => { pad(b, 0, 1.0, [50, 53, 56], 0.5, 900); kick(b, 0, 0.7); nburst(b, 0, 0.3, 0.3, 0.1, false); })],
    fire: ['fire whoosh + crackle', () => one(2.0, (b) => { swish(b, 0.6, 0.9); crackle(b, 0.2, 1.9, 0.6); let lp = 0; for (let i = 0; i < 1.8 * SR; i++) { lp += 0.04 * (noise() - lp); put(b, i, lp * 1.6 * Math.min(1, i / SR / 0.3) * Math.exp(-i / SR / 1.2)); } })],
    buzz: ['mosquito whine', () => one(1.4, (b) => tone(b, 1.3, (tt) => [620 + 60 * Math.sin(tt * 13), (0.6 + 0.4 * Math.sin(tt * 90)) * Math.sin(Math.PI * tt / 1.3) * 0.5], 0.5))],
    bell: ['mourning bell toll', () => one(3.5, (b) => bells(b, 0, [392, 1013, 1567], 0.8, 1.4))],
  },
  semesta: {
    night: ['night crickets + soft wind', () => one(6.2, (b) => {
      for (const [pan, f, gap] of [[-0.5, 4300, 0.85], [0.45, 3900, 1.1]]) for (let t = rnd() * 0.4; t < 5.8; t += gap * (0.8 + rnd() * 0.4)) for (let p = 0; p < 3; p++) { const s0 = Math.round((t + p * 0.045) * SR); for (let i = 0; i < 0.025 * SR; i++) { const tt = i / SR; put(b, s0 + i, Math.sin(2 * Math.PI * f * tt) * Math.sin(Math.PI * tt / 0.025) * 0.22, pan); } }
      let lp = 0; for (let i = 0; i < 6.2 * SR; i++) { const tt = i / SR; lp += 0.004 * (noise() - lp); put(b, i, lp * 5 * (0.6 + 0.4 * Math.sin(tt * 0.9)) * Math.min(1, tt / 0.8, (6.2 - tt) / 0.8), Math.sin(tt * 0.5) * 0.3); }
    })],
    whoosh: ['soft camera air move (dark, no hiss)', () => one(1.0, (b) => { const dur = 0.85; let a = 0, c = 0; for (let i = 0; i < dur * SR; i++) { const k = i / (dur * SR); const co = 0.015 + 0.09 * Math.sin(Math.PI * k); a += co * (noise() - a); c += co * (a - c); put(b, i, c * 2.6 * Math.sin(Math.PI * k) ** 1.5, (k - 0.5) * 0.5); } reverb(b, 0.18, 0.6); })],
    swell: ['low cinematic swell', () => one(3.2, (b) => { riser(b, 0, 2.0, 0.35); pad(b, 0, 2.0, [38, 45, 50, 57], 0.7, 600); kick(b, 2.0, 0.35); bells(b, 2.0, [587, 880], 0.15, 0.6); reverb(b, 0.4, 1.2); })],
    lesung: ['wooden mortar "dug"', () => one(0.8, (b) => { tone(b, 0.35, (tt) => [150 - 60 * Math.min(1, tt / 0.08), Math.exp(-tt / 0.09)], 0.9); wood(b, 0, 47, 0.6); wood(b, 0.004, 59, 0.25, 0.1); nburst(b, 0, 0.03, 0.5, 0.6); reverb(b, 0.18, 0.8); })],
    gong: ['distant soft gong', () => one(5.5, (b) => { gong(b, 0, 82, 0.8, 3.5); reverb(b, 0.45, 1.3); })],
    shimmer: ['magic water sparkle', () => one(2.0, (b) => { for (let k = 0; k < 10; k++) bells(b, k * 0.09 + rnd() * 0.04, [1800 + k * 220 + rnd() * 200], 0.35 * (1 - k * 0.05), 0.25); reverb(b, 0.5, 1.1); })],
    cakra: ['spinning disc whirr + shing', () => one(1.6, (b) => { const n = Math.round(0.6 * SR); let lp = 0; for (let i = 0; i < n; i++) { const tt = i / SR; lp += 0.3 * (noise() - lp); const rate = 14 + 30 * tt / 0.6; put(b, i, lp * (0.5 + 0.5 * Math.sin(2 * Math.PI * rate * tt * (1 + tt))) * (tt / 0.6) * 0.8, -0.6 + 1.2 * tt / 0.6); } metal(b, 0.6, 2600, 0.5, 0.5, 0.4); metal(b, 0.61, 3900, 0.25, 0.35, 0.4); nburst(b, 0.6, 0.06, 0.6, 0.9); })],
    gulp: ['cartoon swallow', () => one(0.5, (b) => { tone(b, 0.32, (tt) => [430 - 760 * tt, Math.sin(Math.PI * tt / 0.32)], 0.7); kick(b, 0.12, 0.3); })],
    plop: ['moon drops out + bounce', () => one(0.8, (b) => { sweep(b, 640, 190, 0.14, 0.8); kick(b, 0.13, 0.4); const s0 = Math.round(0.32 * SR); let ph = 0; for (let i = 0; i < 0.12 * SR; i++) { const tt = i / SR; ph += (420 - 1500 * tt) / SR; put(b, s0 + i, Math.sin(2 * Math.PI * ph) * Math.sin(Math.PI * tt / 0.12) * 0.35); } })],
    pop: ['soft pill pop', () => one(0.3, (b) => { sweep(b, 300, 950, 0.07, 0.6); tick(b, 0, 0.2, 2600); })],
    chime: ['celesta info ding', () => one(1.6, (b) => { bells(b, 0, [1760, 2637], 0.6, 0.5); bells(b, 0.07, [2349], 0.3, 0.4); reverb(b, 0.4, 1); })],
    tick: ['calendar tick', () => one(0.2, (b) => { tick(b, 0, 0.6, 2800); wood(b, 0, 86, 0.25); })],
    stamp: ['soft stamp thud', () => one(0.6, (b) => { kick(b, 0, 0.8); nburst(b, 0.004, 0.09, 0.5, 0.12, false); nburst(b, 0, 0.025, 0.3, 0.7); })],
    shadow: ['earth shadow rumble sweep', () => one(2.4, (b) => { let lp = 0; for (let i = 0; i < 2.2 * SR; i++) { const tt = i / SR; lp += 0.012 * (noise() - lp); put(b, i, (lp * 4 + Math.sin(2 * Math.PI * 44 * tt) * 0.35) * Math.sin(Math.PI * tt / 2.2), -0.4 + 0.8 * tt / 2.2); } })],
    warm: ['warm low chord (moon turns red)', () => one(3.2, (b) => { pad(b, 0, 1.6, [38, 45, 50, 54, 57], 0.8, 800); kick(b, 0, 0.3); bells(b, 0.05, [440, 659], 0.15, 0.9); reverb(b, 0.45, 1.2); })],
    scatter: ['glassy blue scatter tinkles', () => one(2.0, (b) => { for (let k = 0; k < 14; k++) { bells(b, k * 0.08 + rnd() * 0.05, [2500 + rnd() * 3500], 0.28 * (1 - k * 0.05), 0.18); } reverb(b, 0.5, 1); })],
    ring: ['sunrise ring bell chord', () => one(3.6, (b) => { bells(b, 0, [880, 1109, 1319, 1760], 0.7, 1.3); bells(b, 0.25, [2217, 2637], 0.25, 0.8); pad(b, 0, 1.5, [50, 57, 62, 66], 0.3, 1200); reverb(b, 0.5, 1.2); })],
    dong: ['soft final bell', () => one(4.5, (b) => { metal(b, 0, 293.66, 0.7, 2.2); metal(b, 0.01, 587.3, 0.25, 1.4, 0.2); pad(b, 0, 1.8, [38, 50, 57], 0.25, 700); reverb(b, 0.45, 1.3); })],
  },
  tubuh: {
    pop: ['bubbly pop', softPop],
    squish: ['wet squish', () => one4(0.5, (b) => { tone(b, 0.38, (tt) => [240 - 260 * tt + 50 * Math.sin(tt * 95), Math.sin(Math.PI * tt / 0.38) * (0.6 + 0.4 * Math.sin(tt * 130))], 0.6); nburst(b, 0, 0.22, 0.7, 0.05, false); })],
    boing: ['spring boing', springBoing],
    whoosh: ['dark air whoosh', airWhoosh],
    slide: ['cartoon slide-whistle up', () => one4(0.6, (b) => { tone(b, 0.5, (tt) => [480 * 2 ** (tt / 0.5) * (1 + 0.012 * Math.sin(tt * 2 * Math.PI * 7)), Math.min(1, tt / 0.04, (0.5 - tt) / 0.06)], 0.5); air(b, 0, 0.5, 0.3, 0.05, 0, 0); })],
    alarm: ['short cartoon siren (~0.8 s)', () => one4(0.85, (b) => { let ph = 0; for (let i = 0; i < 0.8 * SR; i++) { const tt = i / SR; ph += (640 + 240 * Math.sin(2 * Math.PI * 2.5 * tt - Math.PI / 2)) / SR; const v = Math.sin(2 * Math.PI * ph) + 0.3 * Math.sin(6 * Math.PI * ph) + 0.1 * Math.sin(10 * Math.PI * ph); put(b, i, v * Math.min(1, tt / 0.02, (0.8 - tt) / 0.08) * (0.85 + 0.15 * Math.sin(2 * Math.PI * 18 * tt)) * 0.5); } soft(b, 3000); })],
    sizzle: ['fake fire crackle (~1 s)', () => one4(1.05, (b) => { crackle(b, 0, 0.95, 0.55); let lp = 0; for (let i = 0; i < SR; i++) { const tt = i / SR; lp += 0.03 * (noise() - lp); put(b, i, lp * 2.2 * Math.min(1, tt / 0.08, (1 - tt) / 0.25)); } soft(b, 5000); })],
    drip: ['sweat drop plink', () => one4(0.35, (b) => { droplet(b, 0, 950, 0.8, 0, 2.0, 0.05); droplet(b, 0.09, 1500, 0.2, 0.2, 1.2, 0.03); })],
    sniff: ['cartoon sniffle', () => one4(0.55, (b) => { for (const [t0, d] of [[0, 0.13], [0.2, 0.2]]) { const s0 = Math.round(t0 * SR); let lp = 0, prev = 0; for (let i = 0; i < d * SR; i++) { const k = i / (d * SR); lp += (0.08 + 0.12 * k) * (noise() - lp); put(b, s0 + i, (lp - prev * 0.7) * Math.sin(Math.PI * k) ** 0.7 * 1.2); prev = lp; } } glide(b, 0.2, 300, 420, 0.2, 0.08); })],
    splash: ['water wave wash (~1 s)', () => one4(1.2, (b) => { let a = 0, c = 0; for (let i = 0; i < 1.1 * SR; i++) { const tt = i / SR; const co = 0.02 + 0.12 * Math.exp(-tt / 0.25); a += co * (noise() - a); c += co * (a - c); put(b, i, c * 3 * Math.min(1, tt / 0.03) * Math.exp(-tt / 0.45), Math.sin(tt * 3) * 0.4); } for (let k = 0; k < 6; k++) droplet(b, 0.08 + k * 0.09 + rnd() * 0.05, 700 + rnd() * 700, 0.12, rnd() - 0.5, 1.8, 0.05); })],
    gulp: ['cartoon swallow', () => one4(0.5, (b) => { tone(b, 0.32, (tt) => [430 - 760 * tt, Math.sin(Math.PI * tt / 0.32)], 0.7); kick(b, 0.12, 0.3); })],
    bubble: ['bubbles rising', () => one4(0.7, (b) => [0, 0.12, 0.21, 0.36].forEach((t0, k) => droplet(b, t0, 420 + k * 110, 0.6 - k * 0.08, k % 2 ? 0.3 : -0.3, 2.4, 0.06)))],
    sparkle: ['soft sparkle', () => one4(1.2, (b) => { [84, 88, 91, 96, 100].forEach((m, i) => sinePluck(b, i * 0.05, m, 0.3, 0.2, i % 2 ? 0.3 : -0.3)); reverb(b, 0.3, 0.8); })],
    chime: ['idea chime', () => one4(1.4, (b) => { bells(b, 0, [1568, 2349], 0.7, 0.45); reverb(b, 0.3, 0.9); })],
    dong: ['soft final bell (C)', finalDong(261.63, 36)],
  },
  chat: {
    notif: ['incoming message ping', () => one4(0.8, (b) => { sinePluck(b, 0, 86, 0.6, 0.12, -0.1); sinePluck(b, 0.085, 93, 0.55, 0.22, 0.1); reverb(b, 0.2, 0.7); })],
    send: ['outgoing whoosh-pop', () => one4(0.45, (b) => { air(b, 0, 0.2, 0.8, 0.12, -0.3, 0.3); glide(b, 0.16, 420, 1250, 0.07, 0.6); sinePluck(b, 0.18, 93, 0.12, 0.04); })],
    typing: ['soft key taps (1.5 s)', () => one4(1.55, (b) => { for (let t = 0.02; t < 1.4; t += 0.07 + rnd() * 0.08) { const g = 0.4 + rnd() * 0.4; nburst(b, t, 0.018, g, 0.35); sinePluck(b, t, 50 + Math.floor(rnd() * 5), g * 0.25, 0.012, rnd() * 0.4 - 0.2); } soft(b, 4500); })],
    vibrate: ['phone buzz ×2 (~0.8 s)', () => one4(0.85, (b) => { for (const t0 of [0, 0.42]) { const s0 = Math.round(t0 * SR); let ph = 0; for (let i = 0; i < 0.32 * SR; i++) { const tt = i / SR; ph += (172 + 6 * Math.sin(tt * 60)) / SR; const v = ((ph % 1) < 0.5 ? 0.5 : -0.5) + Math.sin(2 * Math.PI * ph) * 0.6; put(b, s0 + i, v * Math.min(1, tt / 0.015, (0.32 - tt) / 0.03) * (0.85 + 0.15 * Math.sin(tt * 2 * Math.PI * 31))); } } soft(b, 1400); soft(b, 2000); })],
    file: ['attachment thunk', () => one4(0.45, (b) => { kick(b, 0, 0.6); wood(b, 0, 57, 0.5); sinePluck(b, 0.01, 81, 0.15, 0.05); })],
    alert: ['warning two-tone', () => one4(0.6, (b) => { synth(b, 0, 79, 0.15, 0.5, 1800, 0, true); synth(b, 0.18, 74, 0.22, 0.5, 1600, 0, true); soft(b, 4000); })],
    tap: ['button tap', () => one4(0.15, (b) => { tick(b, 0, 0.5, 1500); sinePluck(b, 0, 72, 0.4, 0.02); kick(b, 0, 0.1); })],
    install: ['install progress tick-run (1.2 s)', () => one4(1.35, (b) => { let t = 0; for (let k = 0; k < 16; k++) { tick(b, t, 0.35 + k * 0.02, 1300 + k * 70, (k % 2) - 0.5); t += 0.085 - k * 0.0025; } sinePluck(b, 1.08, 88, 0.5, 0.15); sinePluck(b, 1.13, 95, 0.4, 0.18); })],
    sneak: ['sneaky low pluck', () => one4(0.9, (b) => { pluck(b, 0, 45, 0.6, 0.97, -0.2, 0.3, 0.4); pluck(b, 0.22, 48, 0.5, 0.97, 0.2, 0.3, 0.4); pluck(b, 0.44, 44, 0.55, 0.96, 0, 0.4, 0.4); })],
    drain: ['money falling tones (~1 s)', () => one4(1.3, (b) => { for (let k = 0; k < 9; k++) sinePluck(b, k * 0.1, 93 - k * 2.2, 0.5 * (1 - k * 0.07), 0.12, k % 2 ? 0.3 : -0.3); glide(b, 0.1, 500, 180, 0.9, 0.15); })],
    stamp: ['rubber stamp thud', softStamp],
    trash: ['delete crumple', () => one4(0.75, (b) => { for (let k = 0; k < 12; k++) nburst(b, k * 0.035 + rnd() * 0.02, 0.03, 0.4 + rnd() * 0.5, 0.15 + rnd() * 0.2); air(b, 0.3, 0.35, 0.5, 0.08, 0, 0.3); kick(b, 0.5, 0.25); soft(b, 5000); })],
    lock: ['block clunk', () => one4(0.55, (b) => { kick(b, 0, 0.7); wood(b, 0, 43, 0.7); tick(b, 0.06, 0.5, 1100); metal(b, 0.06, 1500, 0.12, 0.05); })],
    whoosh: ['dark air whoosh', airWhoosh],
    dong: ['soft final bell (A)', finalDong(220, 33)],
  },
  angka: {
    thud: ['heavy number lands (deep, short, no boom)', () => one4(0.32, (b) => { let ph = 0; for (let i = 0; i < 0.3 * SR; i++) { const tt = i / SR; ph += (52 + 90 * Math.exp(-tt / 0.025)) / SR; put(b, i, Math.sin(2 * Math.PI * ph) * Math.exp(-tt / 0.065) * Math.min(1, tt / 0.001)); } nburst(b, 0, 0.05, 0.5, 0.06, false); })],
    tap: ['light land', () => one4(0.25, (b) => { wood(b, 0, 69, 0.6); kick(b, 0, 0.25); tick(b, 0, 0.15, 1800); })],
    whoosh: ['dark air whoosh', airWhoosh],
    pop: ['bubbly pop', softPop],
    beep: ['calculator key beep', () => one4(0.14, (b) => tone(b, 0.09, (tt) => [1850, Math.min(1, tt / 0.003, (0.09 - tt) / 0.01)], 0.5))],
    error: ['calculator error buzz (~0.5 s)', () => one4(0.55, (b) => { for (const t0 of [0, 0.17, 0.34]) { synth(b, t0, 45, 0.13, 0.6, 1100, 0, true); synth(b, t0, 46, 0.13, 0.4, 1100, 0, true); } })],
    boing: ['spring boing', springBoing],
    slice: ['blade shing', () => one4(0.9, (b) => { air(b, 0, 0.16, 0.6, 0.14, -0.5, 0.3); metal(b, 0.12, 2400, 0.45, 0.35, 0.2, [[1, 1], [1.51, 0.5], [2.3, 0.25]]); metal(b, 0.125, 3300, 0.2, 0.25, 0.3, [[1, 1], [1.7, 0.3]]); soft(b, 7000); })],
    crunch: ['squash crunch', () => one4(0.55, (b) => { for (let k = 0; k < 7; k++) nburst(b, k * 0.03 + rnd() * 0.015, 0.05, 0.6 + rnd() * 0.4, 0.1 + rnd() * 0.15, k % 2 === 0); kick(b, 0, 0.5); soft(b, 4500); })],
    clank: ['metal clank', () => one4(1.0, (b) => { metal(b, 0, 520, 0.6, 0.5, -0.1, [[1, 1], [2.4, 0.6], [3.9, 0.3], [5.6, 0.15]]); metal(b, 0.005, 1340, 0.25, 0.3, 0.15); kick(b, 0, 0.35); nburst(b, 0, 0.02, 0.4, 0.6); soft(b, 7000); })],
    suck: ['vacuum suck-in (~0.6 s)', () => one4(0.65, (b) => { let a = 0, c = 0; for (let i = 0; i < 0.6 * SR; i++) { const k = i / (0.6 * SR); const co = 0.01 + 0.12 * k; a += co * (noise() - a); c += co * (a - c); put(b, i, c * 3 * k ** 1.5 * Math.min(1, (1 - k) / 0.05), 0.3 - 0.6 * k); } glide(b, 0, 180, 620, 0.55, 0.12); })],
    stamp: ['rubber stamp thud', softStamp],
    ding: ['result ding', () => one4(1.4, (b) => bells(b, 0, [1318, 1976], 0.8, 0.35))],
    dong: ['soft final bell (G)', finalDong(196, 31)],
  },
  papan: {
    chalk: ['chalk scratch on board (~0.25 s)', chalkStroke(0.25, 55)],
    chalk2: ['chalk scratch variant: longer, slower grain (~0.3 s)', chalkStroke(0.3, 42)],
    chalk3: ['chalk scratch variant: short tick-stroke (~0.18 s)', chalkStroke(0.18, 70)],
    squeak: ['chalk squeak accent', () => one4(0.22, (b) => { tone(b, 0.18, (tt) => [1900 + 250 * Math.sin(tt * 2 * Math.PI * 23) + 400 * tt, Math.sin(Math.PI * tt / 0.18) * (0.7 + 0.3 * Math.sin(tt * 2 * Math.PI * 61))], 0.4); soft(b, 6000); })],
    erase: ['felt eraser sweep (~0.7 s)', () => one4(0.75, (b) => { let a = 0, c = 0; for (let i = 0; i < 0.7 * SR; i++) { const tt = i / SR; const st = Math.abs(Math.sin(2 * Math.PI * 2.2 * tt)) ** 0.8; const co = 0.06 + 0.05 * st; a += co * (noise() - a); c += co * (a - c); put(b, i, (c * 3 + (a - c) * 1.5) * st * Math.min(1, tt / 0.03, (0.7 - tt) / 0.06), Math.sin(2 * Math.PI * 2.2 * tt) * 0.35); } })],
    tap: ['wooden pointer tap on board', () => one4(0.3, (b) => { wood(b, 0, 76, 0.7); wood(b, 0.002, 64, 0.35); kick(b, 0, 0.15); })],
    pop: ['bubbly pop', softPop],
    ding: ['aha bell', () => one4(1.6, (b) => { bells(b, 0, [1568, 2349, 3136], 0.7, 0.5); reverb(b, 0.3, 0.9); })],
    tick: ['clock tick', () => one4(0.15, (b) => { wood(b, 0, 93, 0.35); tick(b, 0, 0.3, 1900); })],
    page: ['notebook page turn', () => one4(0.6, (b) => { air(b, 0, 0.45, 0.9, 0.18, -0.3, 0.3); for (let k = 0; k < 5; k++) nburst(b, 0.05 + k * 0.07 + rnd() * 0.03, 0.025, 0.25, 0.5); soft(b, 6000); })],
    whoosh: ['dark air whoosh', airWhoosh],
    stamp: ['rubber stamp thud', softStamp],
    bell: ['school bell ring (~1.5 s)', () => one4(1.9, (b) => { for (let k = 0; k * 0.045 < 1.25; k++) metal(b, k * 0.045, 1040, 0.22, 0.45, k % 2 ? 0.1 : -0.1, [[1, 1], [2.32, 0.45], [4.1, 0.2]]); soft(b, 5000); })],
    dong: ['soft final bell (D)', finalDong(293.66, 38)],
  },
  orbit: {
    whoosh: ['dark filtered air pass (no hiss)', () => one4(0.95, (b) => { air(b, 0, 0.8, 1, 0.075); glide(b, 0.1, 70, 120, 0.6, 0.08); soft(b, 3500); reverb(b, 0.15, 0.6); })],
    pop: ['bubbly pop', softPop],
    blip: ['soft UI blip', () => one4(0.3, (b) => { sinePluck(b, 0, 81, 0.5, 0.045, -0.1); sinePluck(b, 0.05, 88, 0.4, 0.06, 0.1); })],
    ping: ['soft bell ping', () => one4(1.5, (b) => { bells(b, 0, [1174.66, 2349.3, 3290], 0.7, 0.55); reverb(b, 0.3, 0.9); soft(b, 7000); })],
    swell: ['rising airy swell (~1 s)', () => one4(1.3, (b) => { darkRiser(b, 0, 1.05, 0.9); pad(b, 0.05, 1.0, [50, 57, 62, 66], 0.5, 900); reverb(b, 0.3, 0.9); fadeOut(b, 0.25); })],
    spin: ['gentle rotating hum (~1.2 s)', () => one4(1.25, (b) => { let p1 = 0, p2 = 0; for (let i = 0; i < 1.2 * SR; i++) { const tt = i / SR; const rot = 2 * Math.PI * (3 + 2 * tt) * tt; p1 += 110 * (1 + 0.02 * Math.sin(rot)) / SR; p2 += 165.4 / SR; const env = Math.min(1, tt / 0.15, (1.2 - tt) / 0.3); put(b, i, (Math.sin(2 * Math.PI * p1) * 0.6 + Math.sin(2 * Math.PI * p2) * 0.25 + Math.sin(4 * Math.PI * p1) * 0.12) * env * (0.7 + 0.3 * Math.sin(rot)), Math.sin(rot) * 0.5); } air(b, 0, 1.2, 0.25, 0.04, -0.3, 0.3); })],
    land: ['soft thump', () => one4(0.45, (b) => { kick(b, 0, 0.8); nburst(b, 0, 0.08, 0.4, 0.05, false); wood(b, 0, 50, 0.25); soft(b, 2500); })],
    sparkle: ['soft lydian sparkle', () => one4(1.3, (b) => { [86, 90, 93, 97, 98].forEach((m, i) => sinePluck(b, i * 0.055, m, 0.3, 0.22, i % 2 ? 0.3 : -0.3)); reverb(b, 0.35, 0.9); soft(b, 8000); })],
    pour: ['water pouring into a glass (~0.8 s)', () => one4(0.9, (b) => { let a = 0, c = 0; for (let i = 0; i < 0.8 * SR; i++) { const tt = i / SR; const co = 0.05 + 0.04 * Math.sin(tt * 23); a += co * (noise() - a); c += co * (a - c); put(b, i, c * 1.6 * Math.min(1, tt / 0.05, (0.8 - tt) / 0.12)); } for (let t = 0.02; t < 0.72; t += 0.018 + rnd() * 0.025) droplet(b, t, 380 + 700 * (t / 0.72) + rnd() * 160, 0.18 + rnd() * 0.12, rnd() * 0.4 - 0.2, 1.4, 0.025); soft(b, 4500); })],
    brake: ['soft cartoon skid (~0.8 s)', () => one4(0.85, (b) => { let ph = 0; for (let i = 0; i < 0.78 * SR; i++) { const tt = i / SR; ph += (720 - 260 * tt / 0.78 + 25 * Math.sin(2 * Math.PI * 31 * tt)) / SR; const v = Math.sin(2 * Math.PI * ph) + 0.25 * Math.sin(4 * Math.PI * ph); put(b, i, v * Math.min(1, tt / 0.03, (0.78 - tt) / 0.2) * (0.75 + 0.25 * Math.sin(2 * Math.PI * 47 * tt)) * 0.35); } air(b, 0, 0.75, 0.6, 0.06, 0.3, -0.3); soft(b, 2400); soft(b, 3400); })],
    chime: ['idea chime', ideaChime],
    dong: ['soft final bell (D)', finalDong(293.66, 38)],
  },
  tajuk: {
    paper: ['paper slide rustle (~0.35 s)', () => one4(0.4, (b) => { air(b, 0, 0.33, 1, 0.22, -0.3, 0.3); for (let k = 0; k < 4; k++) nburst(b, 0.03 + k * 0.07 + rnd() * 0.02, 0.02, 0.2, 0.45); soft(b, 5000); })],
    marker: ['felt-marker scribble (~0.4 s)', () => one4(0.45, (b) => { let lp = 0, prev = 0; for (let i = 0; i < 0.4 * SR; i++) { const tt = i / SR; const st = Math.abs(Math.sin(2 * Math.PI * 6.5 * tt + Math.sin(tt * 19))) ** 0.6; lp += 0.3 * (noise() - lp); const x = lp - prev * 0.85; prev = lp; put(b, i, x * st * Math.min(1, tt / 0.02, (0.4 - tt) / 0.05) * 0.9 + Math.sin(2 * Math.PI * (1250 + 90 * Math.sin(tt * 40)) * tt) * 0.03 * st, Math.sin(2 * Math.PI * 6.5 * tt) * 0.2); } soft(b, 4500); })],
    highlight: ['highlighter swipe (~0.3 s)', () => one4(0.35, (b) => { let a = 0, c = 0; for (let i = 0; i < 0.3 * SR; i++) { const tt = i / SR; const k = tt / 0.3; a += 0.16 * (noise() - a); c += 0.16 * (a - c); put(b, i, ((a - c) * 2.2 + c) * Math.sin(Math.PI * k) ** 0.6 + Math.sin(2 * Math.PI * (900 + 300 * k) * tt) * 0.02 * Math.sin(Math.PI * k), -0.3 + 0.6 * k); } soft(b, 5000); })],
    type: ['single typewriter key tick', () => one4(0.2, (b) => { nburst(b, 0, 0.018, 0.9, 0.8); bass(b, 0, 41, 0.04, 0.22); tick(b, 0.004, 0.25, 1700); metal(b, 0.006, 2100, 0.04, 0.05); soft(b, 6000); })],
    stamp: ['rubber stamp thud', softStamp],
    register: ['soft cash-register ka-ching (~0.8 s)', () => one4(0.85, (b) => { nburst(b, 0, 0.03, 0.6, 0.5); wood(b, 0, 55, 0.4); kick(b, 0, 0.2); tick(b, 0.06, 0.3, 1400); bells(b, 0.12, [2093, 2637, 3136], 0.55, 0.35); bells(b, 0.135, [1568], 0.25, 0.3); soft(b, 5500); reverb(b, 0.15, 0.6); })],
    drawer: ['cash drawer slide + clunk (~0.6 s)', () => one4(0.65, (b) => { let a = 0, c = 0; for (let i = 0; i < 0.4 * SR; i++) { const tt = i / SR; a += 0.03 * (noise() - a); c += 0.03 * (a - c); put(b, i, c * 4 * (0.7 + 0.3 * Math.sin(2 * Math.PI * 38 * tt)) * Math.min(1, tt / 0.04) * (1 - 0.3 * tt / 0.4), 0.2); } kick(b, 0.4, 0.55); wood(b, 0.4, 45, 0.5); metal(b, 0.402, 900, 0.12, 0.06, 0, [[1, 1], [2.3, 0.4]]); coinClink(b, 0.43, 2600, 0.12, 0.2); soft(b, 5000); })],
    coin: ['single coin clink', coinSingle],
    tick: ['clock tick', clockTick],
    whoosh: ['dark air whoosh', airWhoosh],
    pop: ['bubbly pop', softPop],
    dong: ['soft final bell (C)', finalDong(261.63, 36)],
  },
  cuan: {
    pop: ['bubbly pop', softPop],
    thud: ['soft heavy land (short)', heavyThud],
    boing: ['spring boing', springBoing],
    whoosh: ['dark air whoosh', airWhoosh],
    coin: ['single coin clink', coinSingle],
    coins: ['coin pile cascade (~0.8 s)', coinPile(2600)],
    press: ['printing machine ka-chunk ×2 (~1.2 s)', () => one4(1.25, (b) => { for (const t0 of [0, 0.55]) { tick(b, t0, 0.4, 1200); nburst(b, t0, 0.04, 0.5, 0.4); metal(b, t0 + 0.005, 700, 0.12, 0.06, -0.1, [[1, 1], [2.7, 0.4]]); kick(b, t0 + 0.13, 0.75); wood(b, t0 + 0.13, 40, 0.6); nburst(b, t0 + 0.13, 0.07, 0.45, 0.1, false); metal(b, t0 + 0.135, 420, 0.15, 0.08, 0.1, [[1, 1], [2.2, 0.5], [3.7, 0.2]]); } reverb(b, 0.12, 0.6); soft(b, 4800); })],
    sizzle: ['frying oil (~1 s)', () => one4(1.05, (b) => { crackle(b, 0, 1.0, 0.5); for (let t = 0; t < 0.95; t += 0.008 + rnd() * 0.02) nburst(b, t, 0.006, 0.15 + rnd() * 0.2, 0.6); let a = 0, c = 0; for (let i = 0; i < SR; i++) { const tt = i / SR; a += 0.18 * (noise() - a); c += 0.18 * (a - c); put(b, i, (a - c) * 0.8 * Math.min(1, tt / 0.1, (1 - tt) / 0.25)); } soft(b, 4500); })],
    scramble: ['cartoon scuffle rustle (~0.8 s)', () => one4(0.85, (b) => { for (let k = 0; k < 9; k++) { const t0 = k * 0.08 + rnd() * 0.03; air(b, t0, 0.09 + rnd() * 0.05, 0.6 + rnd() * 0.4, 0.2, rnd() - 0.5, rnd() - 0.5); if (k % 3 === 0) wood(b, t0, 48 + Math.floor(rnd() * 8), 0.25, rnd() * 0.6 - 0.3); if (k % 4 === 1) kick(b, t0, 0.2); } glide(b, 0.3, 500, 800, 0.08, 0.06); soft(b, 4500); })],
    gulp: ['cartoon swallow', () => one4(0.5, (b) => { tone(b, 0.32, (tt) => [430 - 760 * tt, Math.sin(Math.PI * tt / 0.32)], 0.7); kick(b, 0.12, 0.3); })],
    drip: ['sweat drop plink', () => one4(0.35, (b) => { droplet(b, 0, 950, 0.8, 0, 2.0, 0.05); droplet(b, 0.09, 1500, 0.2, 0.2, 1.2, 0.03); })],
    sting: ['deadpan comic sting: two low dry notes (~0.6 s)', () => one4(0.65, (b) => { tuba(b, 0, 43, 0.14, 0.7); pluck(b, 0, 55, 0.25, 0.95, 0, 0.2, 0.4); tuba(b, 0.27, 38, 0.22, 0.75); pluck(b, 0.27, 50, 0.25, 0.95, 0, 0.25, 0.4); wood(b, 0.27, 76, 0.1, 0.2); })],
    slam: ['soft slam', () => one4(0.6, (b) => { kick(b, 0, 1); wood(b, 0, 38, 0.6); nburst(b, 0, 0.12, 0.6, 0.06, false); nburst(b, 0, 0.02, 0.3, 0.5); reverb(b, 0.18, 0.7); soft(b, 3500); })],
    ding: ['result ding', () => one4(1.4, (b) => bells(b, 0, [1318, 1976], 0.8, 0.35))],
    dong: ['soft final bell (G)', finalDong(196, 31)],
  },
  konglo: {
    wave: ['sea wash (~2 s)', () => one4(2.1, (b) => { let a = 0, c = 0, a2 = 0, c2 = 0; for (let i = 0; i < 2.05 * SR; i++) { const tt = i / SR; const sw = tt < 0.8 ? Math.sin(Math.PI / 2 * tt / 0.8) ** 2 : Math.exp(-(tt - 0.8) / 0.5); const co = 0.01 + 0.07 * sw; a += co * (noise() - a); c += co * (a - c); a2 += 0.006 * (noise() - a2); c2 += 0.006 * (a2 - c2); put(b, i, c * 2.4 * sw + c2 * 6 * Math.min(1, tt / 0.3, (2.05 - tt) / 0.4), Math.sin(tt * 1.4) * 0.4); } for (let k = 0; k < 8; k++) droplet(b, 0.8 + rnd() * 0.8, 600 + rnd() * 600, 0.05, rnd() - 0.5, 1.6, 0.03); soft(b, 3500); })],
    creak: ['ship wood creak (~0.8 s)', () => one4(0.85, (b) => { let ph = 0; for (let i = 0; i < 0.78 * SR; i++) { const tt = i / SR; const k = tt / 0.78; const before = ph; ph += (38 + 40 * Math.sin(Math.PI * k) + 8 * Math.sin(tt * 23)) / SR; if (Math.floor(ph) !== Math.floor(before)) { const g = (0.4 + 0.6 * Math.sin(Math.PI * k)) * (0.7 + rnd() * 0.3); for (let j = 0; j < 0.012 * SR; j++) { const tj = j / SR; put(b, i + j, (Math.sin(2 * Math.PI * 410 * tj) + 0.5 * Math.sin(2 * Math.PI * 870 * tj) + 0.3 * Math.sin(2 * Math.PI * 190 * tj)) * Math.exp(-tj / 0.004) * g * 0.4, 0.15 - 0.3 * k); } } } wood(b, 0, 43, 0.15); soft(b, 3000); dcBlock(b); reverb(b, 0.2, 0.8); })],
    drum: ['deep frame-drum hit', () => one4(1.0, (b) => { frameDrum(b, 0, 1); reverb(b, 0.25, 0.9); soft(b, 3000); })],
    boom: ['soft cinematic low hit (tail ≤ 1.2 s)', () => one4(1.2, (b) => { kick(b, 0, 0.9); sub(b, 0, 26, 0.7, 0.8); pad(b, 0, 0.35, [26, 33, 38], 0.35, 450); nburst(b, 0, 0.25, 0.3, 0.03, false); reverb(b, 0.2, 0.9); soft(b, 1800); fadeOut(b, 0.45); })],
    scroll: ['parchment unroll (~0.8 s)', () => one4(0.85, (b) => { air(b, 0, 0.75, 0.6, 0.12, -0.4, 0.4); for (let t = 0.02; t < 0.7; t += 0.025 + rnd() * 0.035) nburst(b, t, 0.012 + rnd() * 0.015, 0.2 + rnd() * 0.25 * (1 - t), 0.35 + rnd() * 0.3); wood(b, 0.72, 52, 0.2); kick(b, 0.72, 0.12); soft(b, 5000); })],
    quill: ['quill pen scratch (~0.4 s)', () => one4(0.45, (b) => { let lp = 0, prev = 0, ph = 0; for (let i = 0; i < 0.4 * SR; i++) { const tt = i / SR; ph += (95 + 30 * Math.sin(tt * 31)) / SR; const grain = Math.max(0, Math.sin(2 * Math.PI * ph)) ** 8; const st = Math.abs(Math.sin(2 * Math.PI * 3.2 * tt)) ** 0.5; lp += 0.45 * (noise() - lp); const x = lp - prev; prev = lp; put(b, i, x * (0.15 + 0.85 * grain) * st * Math.min(1, tt / 0.02, (0.4 - tt) / 0.04) * 0.8, -0.15 + 0.3 * tt / 0.4); } soft(b, 5500); })],
    coins: ['gold coin pile cascade (~0.8 s)', coinPile(2200)],
    cannon: ['distant soft cannon thump + rumble', () => one4(2.0, (b) => { kick(b, 0, 0.9); sub(b, 0, 28, 0.5, 0.6); nburst(b, 0, 0.18, 0.6, 0.04, false); let a = 0, c = 0; for (let i = 0; i < 1.8 * SR; i++) { const tt = i / SR; a += 0.004 * (noise() - a); c += 0.004 * (a - c); put(b, i, c * 30 * Math.min(1, tt / 0.08) * Math.exp(-tt / 0.6), Math.sin(tt * 2) * 0.3); } soft(b, 900); reverb(b, 0.35, 1.2); })],
    crack: ['wood crack + crumble (~0.8 s)', () => one4(0.85, (b) => { nburst(b, 0, 0.03, 1, 0.7); wood(b, 0, 47, 0.7); kick(b, 0, 0.4); tick(b, 0.002, 0.4, 900); for (let k = 0; k < 14; k++) { const t0 = 0.06 + 0.65 * (k / 14) ** 1.3 + rnd() * 0.02; const g = 0.5 * (1 - k / 16); wood(b, t0, 50 + Math.floor(rnd() * 14), g * 0.4, rnd() - 0.5); nburst(b, t0, 0.015, g * 0.5, 0.4); } soft(b, 4500); reverb(b, 0.15, 0.7); })],
    sink: ['slow bubbling sink (~1.2 s)', () => one4(1.3, (b) => { for (let t = 0.02; t < 1.1; t += 0.05 + rnd() * 0.1) droplet(b, t, 160 + rnd() * 260, 0.35 * (1 - t / 1.4), rnd() * 0.6 - 0.3, 1.6, 0.06 + rnd() * 0.04); let a = 0, c = 0; for (let i = 0; i < 1.2 * SR; i++) { const tt = i / SR; a += 0.01 * (noise() - a); c += 0.01 * (a - c); put(b, i, c * 8 * Math.min(1, tt / 0.2, (1.2 - tt) / 0.3)); } glide(b, 0, 140, 60, 1.1, 0.12); soft(b, 2500); })],
    stamp: ['seal stamp thud', softStamp],
    whoosh: ['dark air whoosh', airWhoosh],
    riser: ['tension rise (1.5 s)', () => one4(1.6, (b) => { darkRiser(b, 0, 1.5, 1); pad(b, 0, 1.5, [38, 45, 50, 51], 0.25, 700); glide(b, 0, 73.4, 146.8, 1.5, 0.08); fadeOut(b, 0.08); })],
    dong: ['soft final bell (D)', finalDong(293.66, 38)],
  },
  batin: {
    pen: ['ink pen stroke (~0.3 s)', () => one4(0.35, (b) => { let a = 0, c = 0; for (let i = 0; i < 0.3 * SR; i++) { const tt = i / SR; const k = tt / 0.3; a += 0.25 * (noise() - a); c += 0.25 * (a - c); put(b, i, (a - c) * Math.sin(Math.PI * k) ** 0.7 * (0.8 + 0.2 * Math.sin(tt * 2 * Math.PI * 13)), -0.2 + 0.4 * k); } soft(b, 4500); })],
    page: ['paper page flip', () => one4(0.55, (b) => { air(b, 0, 0.4, 0.9, 0.18, -0.35, 0.35); for (let k = 0; k < 4; k++) nburst(b, 0.05 + k * 0.08 + rnd() * 0.03, 0.02, 0.22, 0.5); soft(b, 5500); })],
    pop: ['bubbly pop', softPop],
    bubble: ['thought-bubble pop (rounder)', () => one4(0.4, (b) => { glide(b, 0, 180, 460, 0.12, 0.8); sinePluck(b, 0.08, 79, 0.3, 0.08); droplet(b, 0.02, 520, 0.15, 0, 1.2, 0.04); soft(b, 3500); })],
    cup: ['café cup clink', () => one4(0.8, (b) => { const cer = [[1, 1], [2.32, 0.5], [4.25, 0.25], [6.8, 0.1]]; metal(b, 0, 2050, 0.5, 0.18, -0.1, cer); metal(b, 0.075, 2120, 0.2, 0.12, 0.1, cer); wood(b, 0, 64, 0.08); soft(b, 6500); })],
    bell: ['small café door bell (~0.8 s)', () => one4(1.1, (b) => { [0, 0.07, 0.13, 0.22, 0.34, 0.48].forEach((t0, k) => metal(b, t0, 2490 + (k % 2) * 210, 0.4 * (1 - k * 0.13), 0.3, k % 2 ? 0.2 : -0.2, [[1, 1], [2.44, 0.35], [4.6, 0.12]])); soft(b, 6000); reverb(b, 0.2, 0.7); fadeOut(b, 0.3); })],
    tick: ['clock tick', clockTick],
    scribble: ['fast writing (~0.8 s)', () => one4(0.85, (b) => { let a = 0, c = 0, ph = 0; for (let i = 0; i < 0.8 * SR; i++) { const tt = i / SR; ph += (7 + 3 * Math.sin(tt * 5.3)) / SR; const st = Math.abs(Math.sin(2 * Math.PI * ph)) ** 0.8 * (0.6 + 0.4 * Math.sin(tt * 17)); a += 0.28 * (noise() - a); c += 0.28 * (a - c); put(b, i, (a - c) * st * Math.min(1, tt / 0.03, (0.8 - tt) / 0.08), Math.sin(Math.PI * ph) * 0.2); } soft(b, 4500); })],
    ding: ['aha bell', papanDing],
    whoosh: ['dark air whoosh', airWhoosh],
    chime: ['idea chime', ideaChime],
    stamp: ['rubber stamp thud', softStamp],
    dong: ['soft final bell (F)', finalDong(174.61, 29)],
  },
};

function sfx(style) {
  const dir = path.resolve('public/audio/sfx', style);
  for (const [name, [desc, gen]] of Object.entries(SFX[style])) {
    seed = name.length * 31 + 5;
    writeWav(path.join(dir, `${name}.wav`), gen(), 0.8);
    console.log(`  audio/sfx/${style}/${name}.wav  — ${desc}`);
  }
  console.log(`Style SFX ready (${Object.keys(SFX[style]).length}). Reference them in src/audio-plan.json sfxCues as "audio/sfx/${style}/<name>.wav".`);
}

// ---------- looks added as plugins (v2.1): scripts/style-sound/<look>.mjs ----------
// A plugin file: `export default (lib) => ({ id, score(plan, b, wet, at), sfx: {name: [desc, () => buffer]}, mix: [bpm, fb, wetReverb, wetMix], post(b) })`.
// `lib` carries every instrument / effect / helper of this file (pad, ep, bass, reverb, gong, darkRiser, one4, …) and the
// shared random source, so a new look's sound is written in its own file and the named looks above stay byte-identical.
const LIB = {SR, GROUP, rnd, noise, mtof, buf, put, writeWav, reverb, echo, lowpass, mix, pad, ep, pluck, bass, kick, hat, brush, tick, crackle, riser, hit, scoreArsip, scoreBlueprint, scoreSketsa, metal, gong, kendang, suling, wood, clap, synth, SLENDRO, scoreHikayat, scoreGeometrik, scoreTerminal, droplet, snare, sub, stab, scoreLantang, scoreFlatlife, scoreCair, scorePeta, scoreKliping, toy, reed, tri, pulse, chipNoise, gated, sinePluck, scoreLempung, scoreKaset, scorePiksel, scoreTitik, scoreMabar, scoreBabad, felt, scoreSemesta, darkRiser, dcBlock, glue, shaker, prog01, strum, full4Accents, scoreTubuh, scoreChat, scoreAngka, scorePapan, tuba, frameDrum, full5Accents, scoreOrbit, scoreTajuk, scoreCuan, scoreKonglo, scoreBatin, one, sweep, nburst, swish, bells, tone, whoosh, one4, soft, air, glide, airWhoosh, softPop, softStamp, springBoing, finalDong, chalkStroke, fadeOut, coinClink, coinSingle, coinPile, heavyThud, papanDing, ideaChime, clockTick, rnd: () => rnd(), noise: () => noise()};
const PLUGINS = {};
const plugDir = path.join(path.dirname(new URL(import.meta.url).pathname), 'style-sound');
if (existsSync(plugDir)) {
  const {readdirSync} = await import('node:fs');
  for (const f of readdirSync(plugDir).filter((x) => x.endsWith('.mjs')).sort()) {
    const p = (await import(new URL(`style-sound/${f}`, import.meta.url).href)).default(LIB);
    PLUGINS[p.id] = p; if (!STYLES.includes(p.id)) STYLES.push(p.id); SFX[p.id] = p.sfx;
  }
}

const [cmd, style, a1, a2] = process.argv.slice(2);
if (!STYLES.includes(style) || !['sfx', 'score'].includes(cmd) || (cmd === 'score' && (!a1 || !a2))) {
  console.error(`Usage:\n  npm run style-sfx -- ${STYLES.join('|')}\n  npm run style-score -- ${STYLES.join('|')} src/audio-plan.json public/audio/music/<name>.wav`);
  process.exit(2);
}
if (cmd === 'sfx') sfx(style); else score(style, a1, a2);
