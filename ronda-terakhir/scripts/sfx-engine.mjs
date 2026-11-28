// Kreatorlab sound engine (classic and light styles): one sound plan → a stereo 48 kHz bed = music + room ambience + SFX.
// Everything is synthesised (no samples, nothing to license). The SFX recipes were tuned against a reference set made with
// ElevenLabs sound effects: envelope (attack, decay to −20/−40 dB), spectral centroid and band balance of each kind
// (whoosh ≈ 350 Hz soft / ≈ 1,4 kHz fast; pop = 3,6 kHz click + 1 kHz body; metal impact = inharmonic 0,7–2,5 kHz
// partials; soft impact = 55 Hz thud; bell = 2,1 kHz + a 5,5 kHz cluster…). A buyer's own ElevenLabs effects can replace
// any cue (library in ~/.kreatorlab/sfx, see scripts/sound.mjs). Deterministic: the same plan gives the same file.
//   import { renderPlan, writeWav, KINDS, MOODS, PLACES } from "./sfx-engine.mjs"

import fs from "node:fs";
import { spawnSync } from "node:child_process";

export const KINDS = ["whoosh", "whoosh-fast", "pop", "click", "tick", "impact-hard", "impact-soft", "blade", "riser", "thump", "boom", "ding", "slide", "sparkle", "rain"];
export const MOODS = ["penasaran", "tegang", "kagum", "tenang", "ceria", "hangat", "misteri"];
export const PLACES = ["ruangan", "dapur", "teras", "luar", "jalan", "alam", "studio"];

const SR = 48000;
const TAU = Math.PI * 2;
const db = (d) => 10 ** (d / 20);
const mtof = (n) => 440 * 2 ** ((n - 69) / 12);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

/** Seeded random (Park–Miller), 0…1. */
const rng = (seed) => { let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

/** RBJ biquad with per-call coefficient updates (for sweeps). */
class Biquad {
  constructor() { this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set("lp", 1000, 0.7); }
  set(type, f, q) {
    const w = (TAU * clamp(f, 10, SR * 0.45)) / SR, c = Math.cos(w), s = Math.sin(w), a = s / (2 * q);
    let b0, b1, b2, a0, a1, a2;
    if (type === "lp") { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
    else if (type === "hp") { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    else { b0 = a; b1 = 0; b2 = -a; } // band-pass, 0 dB peak
    a0 = 1 + a; a1 = -2 * c; a2 = 1 - a;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
/** Pink-ish noise (Kellet) and brown noise from one seeded source. */
const noises = (r) => {
  let b0 = 0, b1 = 0, b2 = 0, br = 0;
  return {
    white: () => r() * 2 - 1,
    pink: () => { const w = r() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; return (b0 + b1 + b2 + w * 0.1848) * 0.18; },
    brown: () => { br = (br + (r() * 2 - 1) * 0.02) * 0.998; return br * 3.2; },
  };
};

// ------------------------------------------------------------------------------------------------ the mix buffer
class Mix {
  constructor(seconds) { this.n = Math.ceil(seconds * SR); this.L = new Float32Array(this.n); this.R = new Float32Array(this.n); }
  /** equal-power pan, −1 … 1 */
  add(i, v, pan = 0) { if (i < 0 || i >= this.n) return; const a = (clamp(pan, -1, 1) + 1) * (Math.PI / 4); this.L[i] += v * Math.cos(a); this.R[i] += v * Math.sin(a); }
}

// ------------------------------------------------------------------------------------------------ SFX recipes
// Each recipe writes one event at t0 (seconds). g = linear gain, r = seeded random for small per-hit variation.
const env = (t, attack, tau) => (t < attack ? (t / attack) ** 1.5 : Math.exp(-(t - attack) / tau));
/** 40 ms fade at the end of a recipe's window, so no event is ever cut off with a click. */
const tail = (j, n) => Math.min(1, (n - j) / (0.04 * SR));

const RECIPES = {
  /** Soft pass-by: ≈0,23 s swell, centre 500 → 360 → 330 Hz, sub layer, panned across. */
  whoosh(m, t0, g, r, o) {
    const N = noises(r), bp = new Biquad(), lp = new Biquad().set("lp", 1400, 0.7), sub = new Biquad().set("lp", 150, 0.7);
    const A = o.dur ? o.dur * 0.4 : 0.23, T = A + 0.9, s0 = Math.floor((t0 - A) * SR), p0 = o.pan ?? -0.6;
    for (let j = 0; j < T * SR; j++) {
      const t = j / SR; if (j % 32 === 0) bp.set("bp", t < A ? 500 - 140 * (t / A) : 360 - 30 * Math.min(1, (t - A) / 0.5), 0.75);
      const e = env(t, A, 0.15), x = lp.run(bp.run(N.pink())) * 2.4 + sub.run(N.brown()) * 0.16;
      m.add(s0 + j, x * e * g * tail(j, T * SR), p0 + (-2 * p0) * Math.min(1, t / T));
    }
  },
  /** Fast swipe: 0,09 s attack, centre 1,6 → 1,4 → 0,8 kHz, a little air on the peak. */
  "whoosh-fast"(m, t0, g, r, o) {
    const N = noises(r), bp = new Biquad(), lo = new Biquad().set("bp", 320, 0.8), air = new Biquad().set("hp", 3200, 0.7);
    const A = 0.09, T = 0.75, s0 = Math.floor((t0 - A) * SR), p0 = o.pan ?? 0.5;
    for (let j = 0; j < T * SR; j++) {
      const t = j / SR; if (j % 32 === 0) bp.set("bp", t < A ? 1600 - 200 * (t / A) : 1400 * Math.exp(-(t - A) / 0.35) + 600, 0.9);
      const e = env(t, A, 0.075 + 0.1 * sm(0.15, 0.5, t)), w = N.pink();
      const x = bp.run(w) * 1.0 + lo.run(N.pink()) * 1.9 + air.run(N.white()) * 0.07 * Math.exp(-Math.abs(t - A) / 0.05);
      m.add(s0 + j, x * e * g * tail(j, T * SR), p0 - 2 * p0 * Math.min(1, t / 0.4));
    }
  },
  /** Bubbly pop: a 3,6 kHz bright ring + a 1 kHz body that drops in pitch. */
  pop(m, t0, g, r, o) {
    const f1 = (o.f ?? 950) * (0.96 + r() * 0.08), f2 = 3600 * (0.97 + r() * 0.06), N = noises(r), bp = new Biquad().set("bp", f2, 10), s0 = Math.floor(t0 * SR);
    let ph1 = 0, ph2 = 0;
    for (let j = 0; j < 0.4 * SR; j++) {
      const t = j / SR; ph1 += (TAU * f1 * (1 + 0.25 * Math.exp(-t / 0.008))) / SR; ph2 += (TAU * f2) / SR;
      const a = Math.min(1, t / 0.0012);
      const x = Math.sin(ph1) * Math.exp(-t / 0.04) * 0.55 + (Math.sin(ph2) * 0.6 + bp.run(N.white()) * 2.2) * Math.exp(-t / 0.075);
      m.add(s0 + j, x * a * g, o.pan ?? 0);
    }
  },
  /** UI tap: tiny click + 1,2 kHz tone. */
  click(m, t0, g, r, o) {
    const N = noises(r), hp = new Biquad().set("hp", 2500, 0.7), f = (o.f ?? 1200) * (0.97 + r() * 0.06), s0 = Math.floor(t0 * SR);
    for (let j = 0; j < 0.12 * SR; j++) { const t = j / SR; m.add(s0 + j, (hp.run(N.white()) * Math.exp(-t / 0.002) * 0.9 + Math.sin(TAU * f * t) * Math.exp(-t / 0.015) * 0.5) * g, o.pan ?? 0); }
  },
  /** Clock tick: crisp click + wooden body modes (281 / 516 Hz) and two short high partials. */
  tick(m, t0, g, r, o) {
    const N = noises(r), hp = new Biquad().set("hp", 1500, 0.7), s0 = Math.floor(t0 * SR), d = 0.97 + r() * 0.06;
    const modes = [[281, 0.4, 0.025], [516, 0.35, 0.02], [1688, 0.8, 0.012], [4523, 0.75, 0.007]];
    for (let j = 0; j < 0.25 * SR; j++) {
      const t = j / SR; let x = hp.run(N.white()) * Math.exp(-t / 0.003) * 2.6;
      for (const [f, a, tau] of modes) x += Math.sin(TAU * f * d * t) * a * Math.exp(-t / tau);
      m.add(s0 + j, x * Math.min(1, t / 0.0005) * g, o.pan ?? 0);
    }
  },
  /** Hard hit on metal: a bright transient + inharmonic partials 0,7–2,5 kHz (−20 dB in ≈0,16 s) + a short low body. */
  "impact-hard"(m, t0, g, r, o) {
    const N = noises(r), hp = new Biquad().set("hp", 1800, 0.7), body = new Biquad().set("lp", 220, 0.8), s0 = Math.floor(t0 * SR), d = 0.95 + r() * 0.1;
    const parts = [[727, 0.4, 0.12], [1008, 0.5, 0.1], [1641, 0.65, 0.085], [2016, 1.0, 0.08], [2484, 0.9, 0.07], [3150, 0.75, 0.055], [4210, 0.6, 0.045], [5630, 0.45, 0.035]];
    for (let j = 0; j < 0.9 * SR; j++) {
      const t = j / SR; let x = hp.run(N.white()) * Math.exp(-t / 0.007) * 2.2 + body.run(N.white()) * Math.exp(-t / 0.03) * 1.6;
      for (const [f, a, tau] of parts) x += Math.sin(TAU * f * d * t + f) * a * 0.42 * Math.exp(-t / tau);
      m.add(s0 + j, x * Math.min(1, t / 0.0004) * g, o.pan ?? 0);
    }
  },
  /** Soft landing: a 75 → 48 Hz thud (−20 dB in ≈0,26 s), faint 160–470 Hz knock, a muffled noise puff. */
  "impact-soft"(m, t0, g, r, o) {
    const N = noises(r), lp = new Biquad().set("lp", 320, 0.7), s0 = Math.floor(t0 * SR); let ph = 0;
    for (let j = 0; j < 1.0 * SR; j++) {
      const t = j / SR; ph += (TAU * (48 + 27 * Math.exp(-t / 0.05))) / SR;
      let x = Math.sin(ph) * Math.exp(-t / 0.115) * 1.0 + lp.run(N.white()) * Math.exp(-t / 0.03) * 1.2;
      for (const [f, a] of [[164, 0.16], [211, 0.12], [281, 0.08]]) x += Math.sin(TAU * f * t) * a * Math.exp(-t / 0.07);
      m.add(s0 + j, x * Math.min(1, t / 0.008) * g, o.pan ?? 0);
    }
  },
  /** Blade through hard plastic: a scraping 3–8 kHz band with resonances at 3,6 / 5,5 / 6,8 kHz. */
  blade(m, t0, g, r, o) {
    const N = noises(r), hp = new Biquad().set("hp", 2800, 0.7), top = new Biquad().set("lp", 7500, 0.7), rs = [3600, 5500, 6800].map((f) => new Biquad().set("bp", f * (0.97 + r() * 0.06), 6));
    const T = o.dur ?? 0.16, s0 = Math.floor(t0 * SR);
    for (let j = 0; j < (T + 0.25) * SR; j++) {
      const t = j / SR, w = N.white(), scrape = 0.6 + 0.4 * Math.sin(TAU * (55 + 25 * Math.sin(t * 9)) * t);
      const e = t < 0.015 ? t / 0.015 : t < T ? 1 - 0.3 * (t / T) : 0.7 * Math.exp(-(t - T) / 0.03);
      const x = top.run(hp.run(w) * 0.6 + rs.reduce((s, b) => s + b.run(w), 0) * 1.6);
      m.add(s0 + j, x * e * scrape * g * tail(j, (T + 0.25) * SR), o.pan ?? 0);
    }
  },
  /** Tension riser: a 900 → 1450 Hz noise band and a rising tone, swelling to t0 + dur, then cut. */
  riser(m, t0, g, r, o) {
    const N = noises(r), bp = new Biquad(), T = o.dur ?? 1.6, s0 = Math.floor(t0 * SR); let ph = 0;
    for (let j = 0; j < T * SR; j++) {
      const u = j / (T * SR); if (j % 32 === 0) bp.set("bp", 900 * (1450 / 900) ** u, 3);
      ph += (TAU * (450 * 1.6 ** u)) / SR;
      const e = u ** 2.4 * (u > 0.985 ? (1 - u) / 0.015 : 1);
      m.add(s0 + j, (bp.run(N.white()) * 2.4 + Math.sin(ph) * 0.18) * e * g, (o.pan ?? 0) + 0.3 * Math.sin(u * 6));
    }
  },
  /** Low thump: 60 → 40 Hz, long tail (−40 dB at ≈1,2 s). */
  thump(m, t0, g, r, o) {
    const N = noises(r), lp = new Biquad().set("lp", 200, 0.7), s0 = Math.floor(t0 * SR); let ph = 0;
    for (let j = 0; j < 1.6 * SR; j++) {
      const t = j / SR; ph += (TAU * (40 + 20 * Math.exp(-t / 0.06))) / SR;
      const x = (Math.sin(ph) + 0.15 * Math.sin(2 * ph)) * (0.75 * Math.exp(-t / 0.12) + 0.25 * Math.exp(-t / 0.35)) + lp.run(N.white()) * Math.exp(-t / 0.02) * 0.8;
      m.add(s0 + j, x * Math.min(1, t / 0.004) * g * tail(j, 1.6 * SR), o.pan ?? 0);
    }
  },
  /** Big low hit: thump + a sub rumble for the end card or a reveal. */
  boom(m, t0, g, r, o) {
    RECIPES.thump(m, t0, g, r, o);
    const N = noises(r), lp = new Biquad().set("lp", 110, 0.7), s0 = Math.floor(t0 * SR);
    for (let j = 0; j < 2.4 * SR; j++) { const t = j / SR; m.add(s0 + j, (lp.run(N.white()) * 3 + Math.sin(TAU * 34 * t) * 0.5) * Math.exp(-t / 0.6) * Math.min(1, t / 0.01) * g * 0.8 * tail(j, 2.4 * SR), o.pan ?? 0); }
  },
  /** Small bell: 2,1 kHz fundamental (−20 dB in ≈0,43 s) + a 5,25–5,7 kHz cluster. */
  ding(m, t0, g, r, o) {
    const f = (o.f ?? 2109) * (0.99 + r() * 0.02), s0 = Math.floor(t0 * SR);
    const parts = [[1, 1, 0.19], [2.49, 0.18, 0.07], [2.61, 0.16, 0.075], [2.7, 0.14, 0.065], [0.5, 0.12, 0.25]];
    for (let j = 0; j < 1.2 * SR; j++) { const t = j / SR; let x = 0; for (const [k, a, tau] of parts) x += Math.sin(TAU * f * k * t) * a * Math.exp(-t / tau); m.add(s0 + j, x * Math.min(1, t / 0.002) * g * 0.6, o.pan ?? 0); }
  },
  /** A card or paper sliding in: an airy swish, then a small tap when it lands. */
  slide(m, t0, g, r, o) {
    const N = noises(r), bp = new Biquad(), T = o.dur ?? 0.32, s0 = Math.floor((t0 - T) * SR);
    for (let j = 0; j < T * SR; j++) { const u = j / (T * SR); if (j % 32 === 0) bp.set("bp", 7000 - 4000 * u, 1.2); m.add(s0 + j, bp.run(N.white()) * Math.sin(Math.PI * u) ** 1.5 * 0.4 * g, (o.pan ?? 0) - 0.4 + 0.8 * u); }
    RECIPES["impact-soft"](m, t0, g * 0.45, r, { ...o, pan: o.pan ?? 0 });
    RECIPES.click(m, t0, g * 0.25, r, o);
  },
  /** Rain from t0 for `dur` s (fades in 1 s, out 1,2 s): a bright hiss, a soft low body and the odd close drop, two
   *  decorrelated sides. Not from the reference set; for a shot where it starts to rain. */
  rain(m, t0, g, r, o) {
    const T = o.dur ?? 4, s0 = Math.floor(t0 * SR), n = Math.floor((T + 1.2) * SR);
    for (const side of [-0.7, 0.7]) {
      const N = noises(r), hp = new Biquad().set("hp", 1800, 0.7), lp = new Biquad().set("lp", 7000, 0.7), body = new Biquad().set("lp", 700, 0.7), drop = new Biquad().set("bp", 3200, 4);
      for (let j = 0; j < n; j++) {
        const t = j / SR, e = sm(0, 1, t) * (1 - sm(T, T + 1.2, t));
        const d = r() < 0.0006 ? (r() * 2 - 1) * 6 : 0;
        const x = lp.run(hp.run(N.white())) * 0.5 + body.run(N.pink()) * 0.9 + drop.run(d) * 0.6;
        m.add(s0 + j, x * e * g, side);
      }
    }
  },
  /** Light shimmer: a few staggered high pings. */
  sparkle(m, t0, g, r, o) { for (let k = 0; k < 7; k++) RECIPES.ding(m, t0 + k * 0.045 + r() * 0.03, g * (0.55 - k * 0.05), r, { f: 2600 + r() * 2600, pan: (r() * 2 - 1) * 0.6 }); },
};

// ------------------------------------------------------------------------------------------------ ambience
const AMBIENCE = {
  ruangan: { room: -50, breeze: -99, birds: 0, traffic: -99, hum: -60 },
  dapur: { room: -50, breeze: -99, birds: 0, traffic: -99, hum: -50 },
  teras: { room: -52, breeze: -47, birds: 0.22, traffic: -52, hum: -99 },
  luar: { room: -54, breeze: -45, birds: 0.18, traffic: -47, hum: -99 },
  jalan: { room: -54, breeze: -50, birds: 0.05, traffic: -41, hum: -99 },
  alam: { room: -56, breeze: -43, birds: 0.45, traffic: -99, hum: -99 },
  studio: { room: -58, breeze: -99, birds: 0, traffic: -99, hum: -99 },
};
const ambience = (m, place, seconds, r) => {
  const a = AMBIENCE[place] ?? AMBIENCE.ruangan, N = noises(r);
  const roomLp = new Biquad().set("lp", 260, 0.7), br = new Biquad().set("bp", 700, 0.6), tr = new Biquad().set("lp", 140, 0.7);
  for (let i = 0; i < m.n; i++) {
    const t = i / SR, fade = sm(0, 0.6, t) * (1 - sm(seconds - 0.8, seconds, t));
    let l = roomLp.run(N.brown()) * db(a.room) * 3;
    if (a.breeze > -90) l += br.run(N.pink()) * db(a.breeze) * 3 * (0.55 + 0.45 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1));
    if (a.traffic > -90) l += tr.run(N.brown()) * db(a.traffic) * 3 * (0.6 + 0.4 * Math.sin(t * 0.21 + 2));
    if (a.hum > -90) l += (Math.sin(TAU * 50 * t) + 0.5 * Math.sin(TAU * 100 * t)) * db(a.hum);
    m.L[i] += l * fade; m.R[i] += l * fade * (0.92 + 0.08 * Math.sin(t * 0.5));
  }
  // birds: short FM chirps in phrases of 2–4 every few seconds
  if (a.birds > 0) for (let t = 1 + r() * 2; t < seconds - 1; t += 2.2 + r() * 4 / (a.birds * 4 + 0.2)) {
    const pan = r() * 1.6 - 0.8, base = 2800 + r() * 1800, n = 2 + Math.floor(r() * 3), g = db(-40) * a.birds * 2.4 * (0.5 + r() * 0.5);
    for (let k = 0; k < n; k++) { const t1 = t + k * (0.09 + r() * 0.06), d = 0.04 + r() * 0.08, s0 = Math.floor(t1 * SR); let ph = 0;
      for (let j = 0; j < d * SR; j++) { const u = j / (d * SR); ph += (TAU * base * (1 + 0.35 * Math.sin(Math.PI * u) + 0.08 * Math.sin(TAU * 38 * j / SR))) / SR; m.add(s0 + j, Math.sin(ph) * Math.sin(Math.PI * u) ** 2 * g, pan); } }
  }
};

// ------------------------------------------------------------------------------------------------ music beds
// chords (MIDI), tempo, and which layers play. Quiet by design: the VO sits on top and ducks it further.
const SCORES = {
  penasaran: { chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], bpm: 96, arp: true, pulse: false, shimmer: false },
  tegang: { chords: [[50, 53, 57], [46, 50, 53], [50, 53, 57], [48, 52, 55]], bpm: 110, arp: false, pulse: true, shimmer: false },
  kagum: { chords: [[48, 55, 62, 64], [53, 60, 67, 69], [57, 60, 64, 67], [55, 62, 67, 71]], bpm: 72, arp: false, pulse: false, shimmer: true },
  tenang: { chords: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]], bpm: 76, arp: true, pulse: false, shimmer: false },
  ceria: { chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], bpm: 112, arp: true, pulse: false, shimmer: false },
  hangat: { chords: [[53, 57, 60], [48, 52, 55], [50, 53, 57], [46, 50, 53]], bpm: 84, arp: true, pulse: false, shimmer: false },
  misteri: { chords: [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]], bpm: 70, arp: false, pulse: false, shimmer: true },
};
const pluck = (m, t0, f, g, pan, r, len = 0.9) => { // Karplus–Strong
  const P = Math.max(2, Math.round(SR / f)), buf = Float32Array.from({ length: P }, () => r() * 2 - 1); let idx = 0; const s0 = Math.floor(t0 * SR);
  for (let j = 0; j < len * SR; j++) { const a = buf[idx], b = buf[(idx + 1) % P]; buf[idx] = (a + b) * 0.4985; idx = (idx + 1) % P; m.add(s0 + j, a * g * Math.min(1, j / 60), pan); }
};
/** A soft mallet (marimba-like): the fundamental + the 3,9× and 10× bar partials that die fast. */
const mallet = (m, t0, f, g, pan) => {
  const s0 = Math.floor(t0 * SR), n = Math.floor(0.9 * SR);
  for (let j = 0; j < n; j++) { const t = j / SR; m.add(s0 + j, (Math.sin(TAU * f * t) * Math.exp(-t / 0.26) + 0.35 * Math.sin(TAU * f * 3.93 * t) * Math.exp(-t / 0.045) + 0.1 * Math.sin(TAU * f * 10.2 * t) * Math.exp(-t / 0.012)) * g * Math.min(1, j / 40) * tail(j, n), pan); }
};
// which eighth notes of a bar the mallet melody plays, per mood (1 = a note); it carries the mid band (0,5–2 kHz) that the
// pad leaves out, so a film without a narrator does not sound dull
const MELODY = { penasaran: [1, 0, 0, 1, 0, 0, 1, 0], tegang: [1, 1, 0, 1, 1, 0, 1, 0], kagum: [1, 0, 0, 0, 1, 0, 0, 0], tenang: [1, 0, 0, 0, 0, 1, 0, 0], ceria: [1, 0, 1, 1, 0, 1, 0, 1], hangat: [1, 0, 0, 1, 0, 0, 1, 0], misteri: [1, 0, 0, 0, 0, 0, 1, 0] };
const music = (m, segs, seconds, r, level) => {
  // the pad stays out of the voice band: low-passed at 1,3 kHz (speech lives at 0,3–4 kHz, the VO ducks the rest)
  const lp = [new Biquad().set("lp", 1300, 0.7), new Biquad().set("lp", 1300, 0.7)];
  const pad = new Float32Array(m.n);
  segs.forEach((s, k) => {
    const sc = SCORES[s.mood] ?? SCORES.penasaran, a = s.t, b = segs[k + 1]?.t ?? seconds, B = 60 / sc.bpm, bar = 4 * B;
    const gate = (t) => sm(a - 0.8, a + 0.8, t) * (1 - sm(b - 0.8, b + 0.8, t)) * sm(0, 1.5, t) * (1 - sm(seconds - 1.5, seconds, t));
    // pad: detuned sines on the chord, slow swell per bar
    for (let i = Math.max(0, Math.floor((a - 0.8) * SR)); i < Math.min(m.n, Math.ceil((b + 0.8) * SR)); i++) {
      const t = i / SR, g = gate(t); if (g < 1e-4) continue;
      const ch = sc.chords[Math.floor(Math.max(0, t - a) / bar) % sc.chords.length], within = (Math.max(0, t - a) % bar) / bar;
      let x = 0; for (const n of ch) { const f = mtof(n); x += Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 1.004 * t + 1); }
      x += 0.45 * Math.sin(TAU * mtof(ch[0] - 12) * t);
      pad[i] += x * g * (0.75 + 0.25 * Math.sin(Math.PI * within)) * 0.017;
      if (sc.shimmer) pad[i] += Math.sin(TAU * mtof(ch[ch.length - 1] + 12) * t) * g * 0.012 * (0.5 + 0.5 * Math.sin(t * 2.1));
    }
    for (let t = a; t < b; t += B / 2) {
      const g = gate(t); if (g < 0.05) continue;
      const step = Math.round((t - a) / (B / 2)), ch = sc.chords[Math.floor((t - a) / bar) % sc.chords.length];
      if (sc.arp && step % 2 === 0) pluck(m, t, mtof(ch[(step / 2) % ch.length] + 12), 0.04 * g * level, (step % 4 ? 0.3 : -0.3), r, 0.8);
      if (sc.pulse) pluck(m, t, mtof(ch[0] - 12), (step % 2 ? 0.035 : 0.055) * g * level, 0, r, 0.35);
      const mel = MELODY[s.mood] ?? MELODY.penasaran;
      if (mel[step % 8]) { // a chord tone two octaves up, now and then the next scale step for a little line
        const n = ch[Math.floor(r() * ch.length)] + 24 + (r() < 0.25 ? 2 : 0);
        mallet(m, t, mtof(n), (step % 8 === 0 ? 0.075 : 0.058) * g * level * (0.85 + r() * 0.3), (r() * 2 - 1) * 0.45);
      }
    }
  });
  for (let i = 0; i < m.n; i++) { const x = pad[i] * level; m.L[i] += lp[0].run(x); m.R[i] += lp[1].run(x * 0.96); }
};

// ------------------------------------------------------------------------------------------------ the plan
/** Default level per kind (dBFS peak-ish before the VO is mixed on top). */
const LEVEL = { whoosh: -15, "whoosh-fast": -14, pop: -17, click: -20, tick: -19, "impact-hard": -10, "impact-soft": -11, blade: -14, riser: -16, thump: -12, boom: -11, ding: -16, slide: -18, sparkle: -20, rain: -24 };

/**
 * plan: { duration, place?, music?: [{ t, mood }], musicLevel?: dB, cues: [{ t, kind, g?: dB, pan?, dur?, f?, prompt? }], seed? }
 * samples(cue) → Float32Array (mono, 48 kHz) or null: a buyer's ElevenLabs effect that replaces the synthesised one.
 * Returns { L, R, sr, used: { synth, sample } }.
 */
export const renderPlan = (plan, { samples } = {}) => {
  const seconds = plan.duration + 0.4, m = new Mix(seconds), seed = plan.seed ?? 1;
  ambience(m, plan.place ?? "ruangan", seconds, rng(seed * 7 + 3));
  const segs = (plan.music?.length ? plan.music : [{ t: 0, mood: "penasaran" }]).slice().sort((a, b) => a.t - b.t);
  if (plan.music !== null) music(m, segs, seconds, rng(seed * 11 + 5), db(plan.musicLevel ?? 0));
  const used = { synth: 0, sample: 0 };
  plan.cues.slice().sort((a, b) => a.t - b.t).forEach((c, k) => {
    const g = db((LEVEL[c.kind] ?? -16) + (c.g ?? 0));
    const s = samples?.(c);
    if (s) { // a real recorded / generated effect: peak-normalised to the kind's level
      let pk = 1e-6; for (const v of s) pk = Math.max(pk, Math.abs(v));
      const s0 = Math.floor(c.t * SR) - (c.kind.startsWith("whoosh") || c.kind === "riser" || c.kind === "slide" ? Math.floor(Math.min(s.length, 0.3 * SR)) : 0);
      for (let j = 0; j < s.length; j++) m.add(s0 + j, (s[j] / pk) * g, c.pan ?? 0);
      used.sample++;
      return;
    }
    const rec = RECIPES[c.kind];
    if (!rec) throw new Error(`unknown sound cue kind "${c.kind}" (use one of: ${KINDS.join(", ")})`);
    rec(m, c.t, g, rng(seed * 1000 + k * 17 + 1), c);
    used.synth++;
  });
  // gentle safety limiter
  for (let i = 0; i < m.n; i++) { m.L[i] = Math.tanh(m.L[i] * 1.1) / 1.1; m.R[i] = Math.tanh(m.R[i] * 1.1) / 1.1; }
  return { L: m.L, R: m.R, sr: SR, used };
};

// ------------------------------------------------------------------------------------------------ directed styles
// The directed styles (BEDAH, CERDIK, NEGERI, …) keep their own engines and scores; their common effects (whoosh, pop,
// ding, tick, thud, riser, sparkle, boom) are swapped for the tuned recipes above AT THE SAME LOUDNESS: the style's own
// effect is drawn once, measured (K-weighted, loudest 100 ms), taken out again, and the recipe is written at that level.
// So the balance each style was mixed with stays, only the sound itself changes. Deterministic like the rest.

// ITU-R BS.1770 K-weighting at 48 kHz (shelf + RLB high-pass): b0 b1 b2 a1 a2
const KW = [[1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585], [1, -2, 1, -1.99004745483398, 0.99007225036621]];
const kLevel = (chs, from = 0, to = chs[0].length) => {
  const w = Math.round(0.1 * SR), e = new Float64Array(Math.max(0, to - from));
  for (const x of chs) {
    const st = [[0, 0, 0, 0], [0, 0, 0, 0]];
    for (let i = from; i < to; i++) {
      let v = x[i];
      for (let k = 0; k < 2; k++) { const [b0, b1, b2, a1, a2] = KW[k], s = st[k]; const y = b0 * v + b1 * s[0] + b2 * s[1] - a1 * s[2] - a2 * s[3]; s[1] = s[0]; s[0] = v; s[3] = s[2]; s[2] = y; v = y; }
      e[i - from] += v * v;
    }
  }
  let run = 0, best = 0;
  for (let i = 0; i < e.length; i++) { run += e[i]; if (i >= w) run -= e[i - w]; if (run > best) best = run; }
  return Math.sqrt(best / w);
};

/** A MIDI note moved by octaves to the one closest to `hz` (keeps a style's key, lands near the reference pitch). */
export const nearOctave = (midi, hz) => { const ref = 69 + 12 * Math.log2(hz / 440); return mtof(midi + 12 * Math.round((ref - midi) / 12)); };

/**
 * Swap one of a style's own effects for the tuned recipe(s), at the loudness the style's effect had.
 *   targets  [{ L, R, g? }]: the buffers the style's effect writes into; the first is measured, the recipe goes into every
 *            one with its g (a reverb send keeps its share). Arrays of the same length.
 *   cues     { t, kind, g?, pan?, dur?, f? } or a list (a composite: their own level offsets kept, the whole matched)
 *   old      () => void: draws the style's effect into the targets (it is measured, then removed). Calling it keeps the
 *            style's random sequence exactly as before, so everything after it sounds the same.
 *   o        { wrap? (a looping film: indices wrap around), after? (s the effect may last after t, default 4), seed? }
 * Returns the gain applied (0 when the style's effect was silent).
 */
export const swapCue = (targets, cues, old, o = {}) => {
  const list = (Array.isArray(cues) ? cues : [cues]).filter((c) => RECIPES[c.kind]);
  const n = targets[0].L.length;
  if (!list.length) { old(); return 0; }
  const t0 = Math.min(...list.map((c) => c.t)), t1 = Math.max(...list.map((c) => c.t));
  const a = Math.floor((t0 - 3) * SR), len = Math.max(1, Math.ceil((t1 + (o.after ?? 4)) * SR) - a);
  const idx = o.wrap ? (j) => (((a + j) % n) + n) % n : (j) => a + j;
  const ok = o.wrap ? () => true : (i) => i >= 0 && i < n;
  const snap = targets.map((tg) => { const l = new Float32Array(len), r = new Float32Array(len); for (let j = 0; j < len; j++) { const i = idx(j); if (ok(i)) { l[j] = tg.L[i]; r[j] = tg.R[i]; } } return [l, r]; });
  old();
  const d = [new Float32Array(len), new Float32Array(len)];
  let first = -1, last = -1;
  for (let j = 0; j < len; j++) { const i = idx(j); if (!ok(i)) continue; d[0][j] = targets[0].L[i] - snap[0][0][j]; d[1][j] = targets[0].R[i] - snap[0][1][j]; if (d[0][j] || d[1][j]) { if (first < 0) first = j; last = j; } }
  targets.forEach((tg, k) => { for (let j = 0; j < len; j++) { const i = idx(j); if (ok(i)) { tg.L[i] = snap[k][0][j]; tg.R[i] = snap[k][1][j]; } } });
  if (first < 0) return 0;
  if (last > len - 0.05 * SR && !swapCue.warned) { swapCue.warned = true; console.warn(`swapCue: the effect at ${t0.toFixed(2)} s runs past its window (pass a longer \`after\`)`); }
  const want = kLevel(d, first, last + 1);
  const m = { n: len, L: new Float32Array(len), R: new Float32Array(len), add: Mix.prototype.add };
  list.forEach((c, k) => RECIPES[c.kind](m, c.t - a / SR, db(c.g ?? 0), rng((o.seed ?? Math.round(c.t * 1000)) + k * 17 + 1), c));
  let m0 = 0, m1 = len - 1; while (m0 < len && !m.L[m0] && !m.R[m0]) m0++; while (m1 > m0 && !m.L[m1] && !m.R[m1]) m1--;
  const have = m0 < len ? kLevel([m.L, m.R], m0, m1 + 1) : 0;
  if (!(want > 1e-7 && have > 1e-9)) return 0;
  const s = want / have;
  targets.forEach((tg) => { const g = s * (tg.g ?? 1); for (let j = m0; j <= m1; j++) { const i = idx(j); if (ok(i)) { tg.L[i] += m.L[j] * g; tg.R[i] += m.R[j] * g; } } });
  return s;
};

/** ffmpeg volume (dB) that brings a voice-over to −16 LUFS before a style mixes it, so a quiet phone recording and a loud
 *  generated voice sit the same way over the music. 0 when it cannot be measured. */
export const voGainDb = (file, target = -16) => lufsGainDb(file, target);
/** dB that brings any audio file to `target` LUFS integrated (−12 … +18; 0 when it cannot be measured). */
export const lufsGainDb = (file, target) => {
  try {
    const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" }).stderr;
    const I = Number((r.match(/Integrated loudness:\s*\n\s*I:\s+(-?[\d.]+) LUFS/) ?? [])[1]);
    return Number.isFinite(I) && I > -70 ? clamp(target - I, -12, 18) : 0;
  } catch { return 0; }
};

/**
 * Master a mix into a video: the audio brought to `target` LUFS, a true-peak limiter at 192 kHz, AAC; the delivered
 * file is measured and, when the encoder pushed a peak over `tpMax` (square-wave music can add 2 dB), encoded again with
 * a lower ceiling. Video stream copied. Returns { lufs, tp }.
 */
export const masterInto = (video, audio, out, { dur, target = -14, tpMax = -1, bitrate = "256k" } = {}) => {
  const gain = lufsGainDb(audio, target);
  let ceiling = 0.79, meas = { lufs: NaN, tp: NaN };
  for (let k = 0; k < 4; k++) {
    const r = spawnSync("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", video, "-i", audio, "-filter_complex",
      `[1:a]volume=${gain.toFixed(2)}dB,aresample=192000,alimiter=limit=${ceiling.toFixed(4)}:level=false:attack=2:release=80,aresample=48000[a]`,
      "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", bitrate, "-ar", "48000", ...(dur ? ["-t", dur.toFixed(3)] : []), out], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`master failed: ${(r.stderr ?? "").slice(-400)}`);
    const e = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", out, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr;
    meas = { lufs: Number((e.match(/Integrated loudness:\s*\n\s*I:\s+(-?[\d.]+)/) ?? [])[1]), tp: Number((e.match(/True peak:\s*\n\s*Peak:\s+(-?[\d.]+)/) ?? [])[1]) };
    if (!(meas.tp > tpMax)) break;
    ceiling *= 10 ** ((tpMax - 0.3 - meas.tp) / 20);
  }
  return meas;
};

export const writeWav = (file, L, R, sr = SR) => {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(clamp(L[i], -1, 1) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(clamp(R[i], -1, 1) * 32767), 46 + i * 4); }
  fs.writeFileSync(file, buf);
};
