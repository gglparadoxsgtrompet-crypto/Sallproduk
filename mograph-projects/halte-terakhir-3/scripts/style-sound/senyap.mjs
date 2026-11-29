// SENYAP (v2.1) — cold moonlit silhouette horror. Original, procedural, offline (no samples).
//   npm run style-sfx -- senyap        → public/audio/sfx/senyap/*.wav
//   npm run style-score -- senyap src/audio-plan.json public/audio/music/<name>.wav
// Bed: a slow D drone (D1 sub + D2 + A2, breathing on long LFOs), night air, a lonely felt piano in neutral/reflective,
// a far glass shimmer in suspense, a soft heartbeat pulse in tense/dramatic (dramatic adds an Eb rub, a D–Eb–Ab cluster
// and a dark riser into the next section). Silence sections are real silence. Plan "accents":
//   {"time": s, "type": "sting" | "boom" | "swell" | "hush", "gain"?: 1}
//   sting = dissonant stab (a reveal), boom = deep low hit (a light dies / a door), swell = 2 s rising cluster that lands
//   on `time`, hush = the bed ducks to near-silence for 1.6 s from `time` (the held breath before a reveal).
export default (lib) => {
  const {SR, GROUP, put, reverb, lowpass, pad, felt, sub, kick, air, glide, darkRiser, metal, nburst, one4, soft, fadeOut, dcBlock, glue, mtof, wood, tick, droplet, sinePluck} = lib;
  const rnd = lib.rnd, noise = lib.noise;

  // ---------------------------------------------------------------- instruments
  /** Long sine drone with a slow swell (clickless block envelope; overlap blocks for a continuous bed). */
  const drone = (b, t0, dur, m, g, pan = 0, lfo = 0.07, ph0 = 0) => {
    const f = mtof(m); const s0 = Math.round(t0 * SR); const n = Math.round(dur * SR); let ph = rnd();
    for (let i = 0; i < n; i++) {
      const tt = i / SR; const env = Math.min(1, tt / 1.4, (dur - tt) / 1.4);
      const sw = 0.62 + 0.38 * Math.sin(2 * Math.PI * lfo * (t0 + tt) + ph0);
      ph += (f * (1 + 0.0016 * Math.sin(2 * Math.PI * 0.13 * (t0 + tt)))) / SR;
      put(b, s0 + i, (Math.sin(2 * Math.PI * ph) + 0.2 * Math.sin(4 * Math.PI * ph) + 0.07 * Math.sin(6 * Math.PI * ph)) * env * sw * g, pan);
    }
  };
  /** Glass shimmer: two high sines a few cents apart (slow beating), fading in and out. */
  const shimmer = (b, t0, dur, m, g, pan = 0) => {
    const f = mtof(m); const s0 = Math.round(t0 * SR); const n = Math.round(dur * SR);
    for (let i = 0; i < n; i++) { const tt = i / SR; const env = Math.sin(Math.PI * tt / dur) ** 2; put(b, s0 + i, (Math.sin(2 * Math.PI * f * tt) + Math.sin(2 * Math.PI * f * 1.0035 * tt) + 0.3 * Math.sin(2 * Math.PI * f * 2.01 * tt)) * env * g, pan); }
  };
  /** A bowed, slightly detuned saw cluster with a fast attack (the stinger body). */
  const bow = (b, t0, dur, notes, g, cut = 1800, att = 0.02) => {
    const n = Math.round(dur * SR), s0 = Math.round(t0 * SR);
    for (const m of notes) {
      const tmp = new Float32Array(n); const f = mtof(m);
      for (const det of [-0.007, 0, 0.006]) { let ph = rnd(); for (let i = 0; i < n; i++) { ph += (f * (1 + det) * (1 + 0.004 * Math.sin(2 * Math.PI * 5.2 * i / SR))) / SR; tmp[i] += (2 * (ph % 1) - 1) / 3; } }
      lowpass(tmp, cut); lowpass(tmp, cut * 1.3);
      for (let i = 0; i < n; i++) { const tt = i / SR; put(b, s0 + i, tmp[i] * Math.min(1, tt / att) * Math.exp(-tt / (dur * 0.45)) * g / notes.length, m % 2 ? 0.25 : -0.25); }
    }
  };
  const heart = (b, t0, g) => { kick(b, t0, 0.5 * g); sub(b, t0, 26, 0.16, 0.32 * g); kick(b, t0 + 0.24, 0.34 * g); sub(b, t0 + 0.24, 26, 0.13, 0.22 * g); };
  /** Short filtered-noise burst with a resonant ring (creak grain). */
  const creakGrain = (b, i0, f, g, pan) => { for (let j = 0; j < 0.014 * SR; j++) { const tj = j / SR; put(b, i0 + j, (Math.sin(2 * Math.PI * f * tj) + 0.55 * Math.sin(2 * Math.PI * f * 2.3 * tj) + 0.3 * Math.sin(2 * Math.PI * f * 0.5 * tj)) * Math.exp(-tj / 0.005) * g, pan); } };
  const step = (b, t0, g, pan = 0) => { kick(b, t0, 0.25 * g); nburst(b, t0, 0.07, 0.55 * g, 0.18, false); nburst(b, t0 + 0.012, 0.05, 0.3 * g, 0.5); wood(b, t0, 40, 0.12 * g, pan); };

  // ---------------------------------------------------------------- the bed
  const score = (plan, b, wet, at) => {
    const D = plan.durationSeconds;
    for (let t = -2; t < D; t += 4) {
      const s = at(Math.max(0, t + 2)); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
      const e = 0.4 + 0.6 * s.energy; const dark = gr === 'dark'; const t0 = Math.max(0, t);
      drone(b, t0, 6.2, 38, (dark ? 0.085 : 0.06) * e, -0.12, 0.06, t);
      drone(b, t0, 6.2, 45, (dark ? 0.05 : 0.04) * e, 0.18, 0.09, t * 1.3);
      drone(b, t0, 6.2, 26, (dark ? 0.06 : 0.035) * e, 0, 0.05, t * 0.7);
      if (s.mood === 'dramatic' || (dark && s.energy > 0.6)) drone(b, t0, 6.2, 39, 0.04 * e, 0.25, 0.11, t);
      // a dark mid pad (D3 A3 D4, minor third in the dark moods) so the bed still reads on a phone speaker
      pad(b, t0, 4.4, dark ? [50, 57, 62, 65] : [50, 57, 62], (dark ? 0.06 : 0.05) * e, dark ? 800 : 950);
      pad(wet, t0, 4.4, [62, 69], 0.03 * e, 1300);
      air(wet, t0 + rnd() * 1.5, 3.6, 0.12 * e, 0.035, -0.6, 0.6);
    }
    const bt = 60 / 52;
    for (let t = 0, k = 0; t < D; t += bt, k++) {
      const s = at(t + 0.01); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
      const e = 0.4 + 0.6 * s.energy;
      if (gr === 'calm' || gr === 'bright' || gr === 'major') {
        if (k % 4 === 0) felt(wet, t, [74, 77, 76, 69][Math.floor(k / 4) % 4], 0.1 * e, 3.4, 0.2);
        if (k % 4 === 0) felt(b, t, [74, 77, 76, 69][Math.floor(k / 4) % 4], 0.035 * e, 3.4, 0.2);
        if (k % 8 === 2) felt(wet, t, 62, 0.06 * e, 3.2, -0.2);
      }
      if (s.mood === 'suspense') {
        if (k % 6 === 0) shimmer(wet, t, 5, k % 12 === 0 ? 86 : 89, 0.022 * e, k % 12 ? -0.4 : 0.4);
        if (k % 4 === 1) felt(wet, t, 81, 0.04 * e, 2.6, 0.3);
      }
      if (s.mood === 'tense' || s.mood === 'dramatic') {
        heart(b, t, (s.mood === 'dramatic' ? 0.55 : 0.36) * e);
        if (k % 6 === 3) shimmer(wet, t, 4, 88, 0.018 * e, 0.3);
      }
      if (s.mood === 'dramatic' && k % 4 === 0) pad(b, t, bt * 4.2, [50, 51, 56], 0.05 * e, 700);
    }
    for (const s of plan.sections) if (s.mood === 'dramatic' && s.end - s.start > 2.5) darkRiser(b, Math.max(0, s.end - 2.2), 2.2, 0.12);
    for (const a of plan.accents ?? []) {
      const t = a.time, g = a.gain ?? 1;
      if (a.type === 'sting') { bow(b, t, 2.4, [62, 63, 68, 74], 0.2 * g, 2200); kick(b, t, 0.3 * g); sub(b, t, 26, 0.6, 0.25 * g); bow(wet, t, 2.4, [74, 75], 0.08 * g, 3000); }
      else if (a.type === 'boom') { kick(b, t, 0.6 * g); sub(b, t, 24, 1.4, 0.45 * g); nburst(b, t, 0.3, 0.25 * g, 0.03, false); pad(wet, t, 1.2, [26, 33, 38], 0.12 * g, 400); }
      else if (a.type === 'swell') { const t0 = Math.max(0, t - 2); darkRiser(b, t0, 2, 0.16 * g); bow(b, t0, 2.2, [50, 51, 57], 0.06 * g, 900, 1.6); }
    }
    // hush: carve the bed down for 1.6 s (post-mix, before the head/tail fades)
    for (const a of plan.accents ?? []) {
      if (a.type !== 'hush') continue;
      const i0 = Math.round(a.time * SR), n = Math.round(1.9 * SR);
      for (const x of [b, wet]) for (let i = 0; i < n; i++) { const tt = i / SR; const g = tt < 0.15 ? 1 - 0.85 * tt / 0.15 : tt < 1.6 ? 0.15 : 0.15 + 0.85 * (tt - 1.6) / 0.3; if (i0 + i < x.L.length) { x.L[i0 + i] *= g; x.R[i0 + i] *= g; } }
    }
  };

  // ---------------------------------------------------------------- one-shots
  const sfx = {
    stinger: ['dissonant reveal stab + low hit (~2.6 s)', () => one4(2.8, (b) => { bow(b, 0, 2.6, [62, 63, 68, 74, 75], 0.9, 2400); kick(b, 0, 0.6); sub(b, 0, 26, 0.8, 0.5); nburst(b, 0, 0.12, 0.3, 0.2); reverb(b, 0.45, 1.3); fadeOut(b, 0.6); })],
    whoosh: ['dark air pass (~1 s)', () => one4(1.1, (b) => { air(b, 0, 0.95, 1, 0.06, -0.5, 0.5); glide(b, 0.05, 90, 55, 0.8, 0.12); soft(b, 2600); reverb(b, 0.25, 0.9); })],
    boom: ['deep low boom, long tail (~2.2 s)', () => one4(2.4, (b) => { kick(b, 0, 1); sub(b, 0, 22, 1.6, 0.9); nburst(b, 0, 0.35, 0.35, 0.025, false); pad(b, 0, 0.5, [26, 33, 38], 0.3, 380); reverb(b, 0.35, 1.4); soft(b, 1600); fadeOut(b, 0.7); })],
    heartbeat: ['two slow heartbeats (~1.9 s)', () => one4(2.0, (b) => { heart(b, 0, 1); heart(b, 0.95, 0.85); soft(b, 900); })],
    creak: ['door / floorboard creak (~1 s)', () => one4(1.1, (b) => { let ph = 0; for (let i = 0; i < 0.95 * SR; i++) { const tt = i / SR; const k = tt / 0.95; const before = ph; ph += (22 + 34 * Math.sin(Math.PI * k) + 6 * Math.sin(tt * 29)) / SR; if (Math.floor(ph) !== Math.floor(before)) creakGrain(b, i, 520 + 180 * Math.sin(Math.PI * k), (0.35 + 0.65 * Math.sin(Math.PI * k)) * (0.6 + rnd() * 0.4) * 0.5, 0.2 - 0.4 * k); } wood(b, 0, 45, 0.12); soft(b, 3200); dcBlock(b); reverb(b, 0.3, 0.9); })],
    footstep: ['one soft step on concrete', () => one4(0.4, (b) => { step(b, 0, 1); soft(b, 3000); reverb(b, 0.2, 0.7); })],
    steps: ['four slow footsteps (~2.4 s)', () => one4(2.6, (b) => { [0, 0.62, 1.22, 1.86].forEach((t0, i) => step(b, t0, 0.8 + 0.2 * (i % 2), i % 2 ? 0.15 : -0.15)); soft(b, 3000); reverb(b, 0.25, 0.8); })],
    engine: ['bus engine hum passing (~4 s)', () => one4(4.2, (b) => { let p1 = 0, p2 = 0, a = 0, c = 0; for (let i = 0; i < 4 * SR; i++) { const tt = i / SR; const env = Math.sin(Math.PI * tt / 4) ** 1.2; const f = 41 + 3 * Math.sin(tt * 0.8); p1 += f / SR; p2 += f * 2.02 / SR; a += 0.02 * (noise() - a); c += 0.02 * (a - c); const firing = 0.75 + 0.25 * Math.sin(2 * Math.PI * f * 0.5 * tt); put(b, i, ((Math.sin(2 * Math.PI * p1) * 0.7 + Math.sin(2 * Math.PI * p2) * 0.35) * firing + c * 4) * env * 0.6, -0.5 + 0.9 * tt / 4); } soft(b, 900); dcBlock(b); })],
    glass: ['two taps on a window pane (~0.9 s)', () => one4(1.0, (b) => { for (const [t0, g] of [[0, 0.7], [0.34, 0.5]]) { metal(b, t0, 1850, g * 0.35, 0.18, 0.1, [[1, 1], [2.6, 0.45], [4.3, 0.2], [6.1, 0.08]]); nburst(b, t0, 0.02, g * 0.5, 0.6); wood(b, t0, 70, g * 0.15); } reverb(b, 0.3, 0.8); soft(b, 7000); })],
    buzz: ['fluorescent tube buzz + flicker (~1.6 s)', () => one4(1.7, (b) => { for (let i = 0; i < 1.6 * SR; i++) { const tt = i / SR; const slot = Math.floor(tt / 0.075); const on = [1, 1, 0, 1, 0.3, 1, 0, 0, 1, 1, 0.4, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1][slot] ?? 1; const v = Math.sin(2 * Math.PI * 100 * tt) * 0.5 + Math.sin(2 * Math.PI * 200 * tt) * 0.25 + Math.sign(Math.sin(2 * Math.PI * 100 * tt)) * 0.08 + noise() * 0.05; put(b, i, v * on * Math.min(1, tt / 0.02, (1.6 - tt) / 0.1) * 0.5); } for (const t0 of [0.15, 0.3, 0.6, 0.98]) tick(b, t0, 0.25, 3200); soft(b, 5200); })],
    off: ['lights die: relay clunk + tube tink, hum cut (~0.9 s)', () => one4(1.0, (b) => { for (let i = 0; i < 0.12 * SR; i++) { const tt = i / SR; put(b, i, Math.sin(2 * Math.PI * 100 * tt) * 0.3 * (1 - tt / 0.12)); } kick(b, 0.1, 0.45); wood(b, 0.1, 50, 0.35); tick(b, 0.1, 0.5, 2600); metal(b, 0.12, 3100, 0.07, 0.25, 0.2, [[1, 1], [2.7, 0.3]]); reverb(b, 0.3, 1); soft(b, 6000); })],
    wind: ['night wind swell (~4 s)', () => one4(4.2, (b) => { air(b, 0, 4, 1, 0.05, -0.7, 0.7); air(b, 0.6, 3, 0.5, 0.11, 0.6, -0.4); glide(b, 0.4, 310, 420, 3, 0.012, 0.3); soft(b, 2800); reverb(b, 0.3, 1.1); })],
    ring: ['eerie high ring for eyes switching on (~3 s)', () => one4(3.2, (b) => { shimmer(b, 0, 3.1, 96, 0.22, 0.2); shimmer(b, 0.1, 2.8, 91, 0.12, -0.3); glide(b, 0, 2600, 2380, 3, 0.04, 0); reverb(b, 0.4, 1.2); fadeOut(b, 0.8); })],
    tick: ['wall clock tick', () => one4(0.2, (b) => { wood(b, 0, 91, 0.4); tick(b, 0, 0.3, 2100); soft(b, 6000); })],
    curtain: ['curtain fabric slide (~0.8 s)', () => one4(0.9, (b) => { air(b, 0, 0.75, 0.9, 0.16, -0.3, 0.3); for (let t = 0.03; t < 0.7; t += 0.05 + rnd() * 0.05) nburst(b, t, 0.03, 0.12 + rnd() * 0.1, 0.4); for (const t0 of [0.08, 0.31, 0.55]) metal(b, t0, 2900 + rnd() * 400, 0.03, 0.06, 0.2, [[1, 1], [2.1, 0.4]]); soft(b, 5200); })],
    gate: ['iron gate latch + short squeal (~1.2 s)', () => one4(1.3, (b) => { metal(b, 0, 640, 0.35, 0.3, -0.2, [[1, 1], [2.3, 0.6], [3.9, 0.3], [5.7, 0.15]]); tick(b, 0, 0.4, 1500); glide(b, 0.25, 900, 1250, 0.7, 0.05, 0.2); soft(b, 5000); reverb(b, 0.3, 1); })],
    drip: ['a single drip in a quiet room', () => one4(0.8, (b) => { droplet(b, 0, 820, 0.7, 0.1, 1.8, 0.05); reverb(b, 0.5, 1.2); })],
    dong: ['low far bell for the end card (~4.2 s)', () => one4(4.4, (b) => { metal(b, 0, 146.8, 0.6, 2.4); metal(b, 0.01, 293.7, 0.18, 1.4, 0.2); sinePluck(b, 0, 38, 0.3, 1.6); pad(b, 0, 1.8, [26, 38, 45], 0.2, 500); reverb(b, 0.5, 1.4); fadeOut(b, 1.2); })],
  };

  return {
    id: 'senyap',
    score,
    sfx,
    mix: [0, 0, 0.95, 0.9],
    post: (b) => { lowpass(b.L, 3600); lowpass(b.R, 3600); dcBlock(b); glue(b, 2.5, 2.2, 3.4); },
  };
};
