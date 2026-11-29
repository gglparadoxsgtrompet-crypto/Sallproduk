// MERINDING sound (v2.1 plugin for scripts/style-sound.mjs) — teen / kos / phone horror. Original and procedural,
// nothing sampled or downloaded.
//   npm run style-sfx -- merinding      → public/audio/sfx/merinding/*.wav (24 one-shots)
//   npm run style-score -- merinding src/audio-plan.json public/audio/music/<name>.wav
// Bed (no fixed groove, ≈64 BPM pulse when it pulses), driven by the plan's moods:
//   calm (neutral / reflective / warm)  a slightly detuned music-box lullaby in D minor over a soft pad — "normal life,
//                                        but something is off"
//   bright (playful / curious / energetic) the same music box, a little busier, with a soft pizz bass
//   suspense  a low drone (D + A + a creeping E♭), slow heartbeat sub, sparse music-box notes far away in the reverb
//   tense     the heartbeat doubles, a clock-like tick, tremolo pad, a dark riser into the section end
//   dramatic  low cluster stabs, a pulsing 8th synth, metallic scrapes
//   silence   nothing (deliberate dead air before a scare)
// Optional plan fields this plugin reads:
//   "rain": [{"from": 0, "to": 30, "level": 0.6}]   continuous, lowpassed rain bed (under the VO, no hiss)
//   "accents": [{"time": 40.8, "type": "sting"|"boom"|"riser"|"hit"|"drop", "gain"?: 1}]
//     sting = dissonant swell hit, boom = low boom, riser = 1.5 s dark rise ending at `time`, hit = short low hit,
//     drop = the bed ducks to nothing for 1.2 s from `time` (a held breath)
export default (lib) => {
  const {SR, GROUP, put, noise, rnd, mtof, pad, sub, kick, darkRiser, metal, gong, glide, air, nburst, sinePluck, bells, synth, wood, tick, one4, soft,
    reverb, fadeOut, lowpass, dcBlock, glue, prog01, buf} = lib;

  // ---------- instruments ----------
  /** Music-box note: bright sine + inharmonic partial, short decay, tiny detune wobble (the "off" toy). */
  const box = (b, t0, m, g, pan = 0, wob = 0.004) => {
    const f = mtof(m); const s0 = Math.round(t0 * SR); const n = Math.round(1.6 * SR);
    for (let i = 0; i < n; i++) {
      const tt = i / SR; const fw = f * (1 + wob * Math.sin(2 * Math.PI * 4.2 * tt));
      const v = Math.sin(2 * Math.PI * fw * tt) * Math.exp(-tt / 0.55) + 0.35 * Math.sin(2 * Math.PI * fw * 3.01 * tt) * Math.exp(-tt / 0.12) + 0.12 * Math.sin(2 * Math.PI * fw * 5.4 * tt) * Math.exp(-tt / 0.05);
      put(b, s0 + i, v * g * Math.min(1, tt / 0.002), pan);
    }
  };
  /** Heartbeat: lub-dub (two soft sub thumps). */
  const heart = (b, t0, g) => { sub(b, t0, 31, 0.14, g); kick(b, t0, g * 0.5); sub(b, t0 + 0.24, 29, 0.12, g * 0.7); kick(b, t0 + 0.24, g * 0.32); };
  /** Rain bed between from..to (seconds) at level: two-pole filtered noise + sparse droplets, gentle swells. */
  const rainBed = (b, from, to, lvl) => {
    const s0 = Math.round(from * SR), s1 = Math.round(to * SR);
    let a = 0, c = 0, a2 = 0, c2 = 0;
    for (let i = s0; i < s1; i++) {
      const tt = i / SR; const k = Math.min(1, (tt - from) / 1.2, (to - tt) / 1.2);
      a += 0.09 * (noise() - a); c += 0.09 * (a - c);
      a2 += 0.02 * (noise() - a2); c2 += 0.02 * (a2 - c2);
      const sw = 0.8 + 0.2 * Math.sin(2 * Math.PI * 0.07 * tt) + 0.08 * Math.sin(2 * Math.PI * 0.31 * tt);
      const v = (c * 0.55 + c2 * 1.4) * sw * lvl * k;
      put(b, i, v * 0.5, 0.2 * Math.sin(tt * 0.5));
    }
    for (let t = from; t < to; t += 0.03 + rnd() * 0.09) {
      const s = Math.round(t * SR); const f = 900 + rnd() * 1800; const g = 0.02 * lvl * (0.4 + rnd());
      for (let i = 0; i < 0.03 * SR; i++) { const tt = i / SR; put(b, s + i, Math.sin(2 * Math.PI * f * (1 + 2 * tt) * tt) * Math.exp(-tt / 0.008) * g, rnd() * 1.4 - 0.7); }
    }
  };

  // ---------- score ----------
  const score = (plan, b, wet, at) => {
    const beat = 60 / 64;
    const LULL = [62, 65, 69, 67, 65, 64, 62, 61, 62, 69, 70, 69, 65, 64, 62, 57]; // D minor lullaby with a raised-7 sting
    const CH = [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]];
    let n16 = 0;
    for (let t = 0; t < plan.durationSeconds; t += beat / 2, n16++) {
      const s = at(t + 0.001); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
      const e = 0.45 + 0.55 * s.energy; const p = prog01(s, t); const bar = Math.floor(n16 / 8); const n = n16 % 8;
      if (gr === 'calm' || gr === 'bright' || gr === 'major') {
        const ch = CH[bar % 4];
        if (n === 0) { pad(b, t, beat * 4.2, ch.map((m) => m - 12), 0.1 * e, 700); pad(wet, t, beat * 4.2, [ch[0], ch[2]], 0.04 * e, 900); air(wet, t, beat * 4, 0.03 * e, 0.03, -0.5, 0.5); }
        const note = LULL[(bar * 4 + Math.floor(n / 2)) % LULL.length];
        if (n % 2 === 0 && (gr === 'bright' || n % 4 === 0)) { box(b, t, note + 12, 0.055 * e, (n % 4 ? 0.3 : -0.3)); box(wet, t, note + 12, 0.04 * e, 0); }
        if (gr === 'bright' && (n === 0 || n === 5)) sinePluck(b, t, ch[0] - 12, 0.12 * e, 0.4);
        if (n === 6 && bar % 2 === 1) box(wet, t, note + 24, 0.02 * e, 0.5, 0.012);
      } else {
        const lvl = s.mood === 'suspense' ? 0 : s.mood === 'tense' ? 1 : 2;
        const fresh = t - s.start < beat / 2; // a section that starts mid-phrase gets its drone at once (no hole)
        if ((n === 0 && bar % 2 === 0) || fresh) {
          pad(b, t, beat * (fresh ? 8.3 - (n16 % 16) / 2 : 8.3), [38, 45], 0.11 * e, 420);
          pad(wet, t, beat * 8.3, [50, 51 + (bar % 4 === 2 ? 1 : 0)], 0.035 * e, 700);
          air(wet, t, beat * 8, 0.05 * e, 0.03, -0.6, 0.6);
        }
        // heartbeat: every 2 beats (suspense), every beat (tense), 8ths pressure (dramatic)
        if ((lvl === 0 && n === 0 && bar % 1 === 0) || (lvl === 1 && n % 2 === 0) || (lvl === 2 && n % 2 === 0)) heart(b, t, (0.16 + 0.08 * lvl + 0.05 * p) * e);
        if (lvl === 0 && n === 4 && bar % 2 === 1) box(wet, t, 74 + (bar % 3), 0.03 * e, rnd() - 0.5, 0.015);
        if (lvl >= 1 && n % 2 === 1) tick(b, t, 0.025 * e, 1500, 0.3);
        if (lvl >= 1 && n === 0) { const ss = Math.round(t * SR); for (let i = 0; i < beat * 4 * SR; i++) { const tt = i / SR; put(b, ss + i, Math.sin(2 * Math.PI * mtof(62) * tt) * 0.012 * e * (0.5 + 0.5 * Math.sin(2 * Math.PI * 6 * tt)) * Math.min(1, tt / 0.4) * Math.exp(-tt / 3), 0.3); } }
        if (lvl === 2) { synth(b, t, 38, beat * 0.4, 0.09 * e, 300); if (n === 0) { pad(b, t, beat * 1.2, [37, 38, 44], 0.12 * e, 500); kick(b, t, 0.2 * e); } if (n === 4 && bar % 2) metal(wet, t, 180 + rnd() * 60, 0.03 * e, 0.6, rnd() - 0.5, [[1, 1], [2.31, 0.6], [3.97, 0.3]]); }
      }
    }
    for (const r of plan.rain ?? []) rainBed(b, r.from, r.to, r.level ?? 0.5);
    for (const a of plan.accents ?? []) {
      const g = a.gain ?? 1; const t = a.time;
      if (a.type === 'sting') { pad(b, t, 1.4, [49, 50, 56, 61], 0.16 * g, 1400); metal(wet, t, 311, 0.06 * g, 1.2, 0.3, [[1, 1], [1.41, 0.7], [2.83, 0.4]]); kick(b, t, 0.25 * g); }
      else if (a.type === 'boom') { kick(b, t, 0.45 * g); sub(b, t, 26, 0.9, 0.5 * g); gong(wet, t, 49, 0.08 * g, 2.5); }
      else if (a.type === 'riser') darkRiser(b, Math.max(0, t - 1.5), 1.5, 0.22 * g);
      else if (a.type === 'hit') { kick(b, t, 0.35 * g); pad(b, t, 0.6, [38, 39, 45], 0.12 * g, 600); }
    }
    // "drop" accents: hold the breath — the bed (not the VO) goes to nothing for 1.2 s
    for (const a of (plan.accents ?? []).filter((x) => x.type === 'drop')) {
      const s0 = Math.round(a.time * SR), n = Math.round(1.2 * SR);
      for (let i = 0; i < n; i++) { const g = i < 0.08 * SR ? 1 - i / (0.08 * SR) : i > n - 0.3 * SR ? (i - (n - 0.3 * SR)) / (0.3 * SR) : 0; for (const x of [b, wet]) { if (s0 + i < x.L.length) { x.L[s0 + i] *= g; x.R[s0 + i] *= g; } } }
    }
  };

  // ---------- one-shots ----------
  const sfx = {
    buzz: ['phone vibration on a table (~0.9 s, two pulses)', () => one4(0.95, (bb) => {
      for (const t0 of [0, 0.48]) { const s0 = Math.round(t0 * SR); for (let i = 0; i < 0.34 * SR; i++) { const tt = i / SR; const env = Math.min(1, tt / 0.02, (0.34 - tt) / 0.04); const v = Math.sign(Math.sin(2 * Math.PI * 152 * tt)) * 0.3 + Math.sin(2 * Math.PI * 152 * tt) * 0.5 + noise() * 0.12 * (0.5 + 0.5 * Math.sign(Math.sin(2 * Math.PI * 38 * tt))); put(bb, s0 + i, v * env * 0.6); } }
      soft(bb, 2200);
    })],
    ping: ['message ping (two soft notes, slightly off)', () => one4(0.9, (bb) => { bells(bb, 0, [1318, 1975], 0.55, 0.22); bells(bb, 0.1, [1245], 0.35, 0.3); soft(bb, 6000); reverb(bb, 0.2, 0.5); })],
    notif: ['heads-up notification (low soft ding)', () => one4(1.0, (bb) => { bells(bb, 0, [880, 1320], 0.5, 0.35); sinePluck(bb, 0, 69, 0.2, 0.3); soft(bb, 5000); reverb(bb, 0.2, 0.6); })],
    typing: ['soft screen key taps (~1 s)', () => one4(1.05, (bb) => { for (let k = 0; k < 7; k++) { const t0 = k * 0.14 + rnd() * 0.03; nburst(bb, t0, 0.012, 0.35, 0.7); wood(bb, t0, 88 + Math.floor(rnd() * 5), 0.06); } soft(bb, 6000); })],
    tap: ['single screen tap', () => one4(0.15, (bb) => { nburst(bb, 0, 0.012, 0.5, 0.7); wood(bb, 0, 90, 0.1); soft(bb, 6000); })],
    send: ['message sent (whoosh-pop)', () => one4(0.45, (bb) => { air(bb, 0, 0.2, 0.6, 0.2, -0.3, 0.3); glide(bb, 0.14, 500, 1200, 0.07, 0.4); soft(bb, 5000); })],
    glitch: ['digital glitch burst (~0.45 s)', () => one4(0.5, (bb) => {
      let hold = 0, v = 0;
      for (let i = 0; i < 0.42 * SR; i++) { if (hold-- <= 0) { hold = Math.round((0.002 + rnd() * 0.02) * SR); v = (rnd() * 2 - 1) * (rnd() < 0.3 ? 0 : 1); } const tt = i / SR; const g = (0.5 + 0.5 * Math.sign(Math.sin(2 * Math.PI * 23 * tt))) * Math.min(1, (0.42 - tt) / 0.05); put(bb, i, v * 0.35 * g, rnd() - 0.5); }
      for (let k = 0; k < 5; k++) { const t0 = rnd() * 0.35; glide(bb, t0, 300 + rnd() * 2000, 200 + rnd() * 3000, 0.03, 0.25, rnd() - 0.5); }
      soft(bb, 5500);
    })],
    deleted: ['message deleted (reverse suck + low blip)', () => one4(0.7, (bb) => { const s = buf(0.5); air(s, 0, 0.45, 1, 0.12); for (let i = 0; i < s.L.length; i++) { const j = s.L.length - 1 - i; put(bb, i, s.L[j] * Math.min(1, i / (0.4 * SR)), -0.2); } glide(bb, 0.44, 420, 180, 0.16, 0.35); soft(bb, 4000); })],
    knock: ['one heavy knock on a wooden door', () => one4(0.55, (bb) => { kick(bb, 0, 0.6); wood(bb, 0, 40, 0.8); nburst(bb, 0, 0.04, 0.5, 0.25, false); wood(bb, 0.004, 47, 0.3); soft(bb, 3000); reverb(bb, 0.25, 0.9); })],
    knock2: ['two knocks (~0.7 s)', () => one4(0.9, (bb) => { for (const t0 of [0, 0.34]) { kick(bb, t0, 0.55); wood(bb, t0, 40, 0.75); nburst(bb, t0, 0.04, 0.45, 0.25, false); } soft(bb, 3000); reverb(bb, 0.25, 0.9); })],
    handle: ['door handle pressed slowly + latch rattle (~1.1 s)', () => one4(1.15, (bb) => {
      let ph = 0; for (let i = 0; i < 0.7 * SR; i++) { const tt = i / SR; ph += (1300 + 500 * Math.sin(tt * 4.5) + 120 * Math.sin(tt * 31)) / SR; put(bb, i, Math.sin(2 * Math.PI * ph) * 0.06 * Math.sin(Math.PI * tt / 0.7) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 17 * tt)), 0.2); }
      metal(bb, 0.7, 1800, 0.25, 0.08, 0, [[1, 1], [2.3, 0.5]]); nburst(bb, 0.7, 0.02, 0.5, 0.6); for (let k = 0; k < 4; k++) { metal(bb, 0.8 + k * 0.06, 1500 + rnd() * 600, 0.12, 0.05, 0.1); nburst(bb, 0.8 + k * 0.06, 0.012, 0.3, 0.6); }
      soft(bb, 5000); reverb(bb, 0.15, 0.6);
    })],
    creak: ['wooden creak (~0.9 s)', () => one4(0.95, (bb) => { let ph = 0; for (let i = 0; i < 0.85 * SR; i++) { const tt = i / SR; const k = tt / 0.85; const before = ph; ph += (34 + 30 * Math.sin(Math.PI * k) + 6 * Math.sin(tt * 19)) / SR; if (Math.floor(ph) !== Math.floor(before)) { const g = (0.4 + 0.6 * Math.sin(Math.PI * k)) * (0.7 + rnd() * 0.3); for (let j = 0; j < 0.012 * SR; j++) { const tj = j / SR; put(bb, i + j, (Math.sin(2 * Math.PI * 380 * tj) + 0.5 * Math.sin(2 * Math.PI * 820 * tj)) * Math.exp(-tj / 0.004) * g * 0.4, 0.2 - 0.4 * k); } } } soft(bb, 3000); dcBlock(bb); reverb(bb, 0.2, 0.8); })],
    footsteps: ['three slow footsteps on tiles (~1.5 s)', () => one4(1.6, (bb) => { for (let k = 0; k < 3; k++) { const t0 = k * 0.48; kick(bb, t0, 0.35); nburst(bb, t0 + 0.01, 0.05, 0.3, 0.2, false); nburst(bb, t0 + 0.06, 0.03, 0.15, 0.5); } soft(bb, 2800); reverb(bb, 0.3, 1.0); })],
    heartbeat: ['heartbeat lub-dub ×2 (~1.6 s)', () => one4(1.7, (bb) => { heart(bb, 0, 0.9); heart(bb, 0.8, 0.8); soft(bb, 1500); })],
    stinger: ['horror stinger: dissonant swell + metal scrape (~1.8 s)', () => one4(1.9, (bb) => {
      pad(bb, 0, 1.5, [49, 50, 55, 61, 62], 0.5, 2200); kick(bb, 0, 0.5); sub(bb, 0, 26, 0.8, 0.5);
      let ph = 0; for (let i = 0; i < 1.3 * SR; i++) { const tt = i / SR; ph += (900 + 400 * tt + 60 * Math.sin(tt * 41)) / SR; put(bb, i, (2 * (ph % 1) - 1) * 0.07 * Math.exp(-tt / 0.6) * (0.6 + 0.4 * Math.sin(tt * 73)), 0.3); }
      soft(bb, 4200); reverb(bb, 0.35, 1.1); fadeOut(bb, 0.5);
    })],
    redstab: ['red-flash stab: hit + short screech (~1 s)', () => one4(1.05, (bb) => {
      kick(bb, 0, 0.8); sub(bb, 0, 28, 0.4, 0.6); pad(bb, 0, 0.5, [50, 51, 57], 0.45, 1800); nburst(bb, 0, 0.08, 0.5, 0.15, false);
      let ph = 0; for (let i = 0; i < 0.45 * SR; i++) { const tt = i / SR; ph += (1700 - 600 * tt) / SR; put(bb, i, Math.sin(2 * Math.PI * ph + Math.sin(2 * Math.PI * 61 * tt) * 3) * 0.1 * Math.exp(-tt / 0.2), -0.2); }
      soft(bb, 4500); reverb(bb, 0.3, 0.9); fadeOut(bb, 0.35);
    })],
    boom: ['low boom (tail ≤ 1.2 s)', () => one4(1.2, (bb) => { kick(bb, 0, 0.9); sub(bb, 0, 26, 0.8, 0.8); nburst(bb, 0, 0.2, 0.25, 0.03, false); soft(bb, 1600); reverb(bb, 0.25, 1.0); fadeOut(bb, 0.45); })],
    whoosh: ['dark whoosh', () => one4(0.9, (bb) => { air(bb, 0, 0.75, 1, 0.1); soft(bb, 3500); reverb(bb, 0.15, 0.6); })],
    riser: ['dark tension riser (1.5 s)', () => one4(1.6, (bb) => { darkRiser(bb, 0, 1.5, 1); pad(bb, 0, 1.5, [38, 44, 50, 51], 0.22, 700); fadeOut(bb, 0.06); })],
    switch: ['light switch click', () => one4(0.25, (bb) => { nburst(bb, 0, 0.01, 0.7, 0.8); wood(bb, 0, 84, 0.25); nburst(bb, 0.045, 0.008, 0.4, 0.8); soft(bb, 6000); })],
    thunder: ['distant thunder roll (~2.4 s)', () => one4(2.5, (bb) => { let a = 0, c = 0; for (let i = 0; i < 2.4 * SR; i++) { const tt = i / SR; a += 0.004 * (noise() - a); c += 0.004 * (a - c); const env = Math.min(1, tt / 0.08) * Math.exp(-tt / 0.9) * (0.7 + 0.3 * Math.sin(tt * 9) * Math.sin(tt * 3.1)); put(bb, i, c * 26 * env, Math.sin(tt * 1.5) * 0.4); } kick(bb, 0.02, 0.3); soft(bb, 900); reverb(bb, 0.35, 1.3); })],
    shutter: ['phone camera shutter click', () => one4(0.35, (bb) => { nburst(bb, 0, 0.015, 0.8, 0.7); metal(bb, 0, 2600, 0.12, 0.03, 0, [[1, 1], [1.7, 0.5]]); nburst(bb, 0.07, 0.02, 0.6, 0.6); metal(bb, 0.07, 2100, 0.1, 0.03); soft(bb, 6500); })],
    clock: ['clock tick', () => one4(0.15, (bb) => { wood(bb, 0, 93, 0.35); tick(bb, 0, 0.3, 1900); })],
    rain: ['rain burst (~3.9 s, fades in and out)', () => one4(3.9, (bb) => { rainBed(bb, 0, 3.9, 0.9); soft(bb, 4500); })],
    lamp: ['old tube light buzz + flicker ticks (~1.5 s)', () => one4(1.55, (bb) => { for (let i = 0; i < 1.5 * SR; i++) { const tt = i / SR; const on = Math.sin(tt * 23) > -0.4 ? 1 : 0.2; put(bb, i, (Math.sin(2 * Math.PI * 100 * tt) * 0.06 + Math.sin(2 * Math.PI * 200 * tt) * 0.03) * on * Math.min(1, tt / 0.05, (1.5 - tt) / 0.1)); } for (let k = 0; k < 4; k++) nburst(bb, 0.2 + k * 0.31, 0.01, 0.25, 0.7); soft(bb, 3500); })],
  };
  return {
    id: 'merinding',
    score,
    sfx,
    mix: [64, 0.18, 0.6, 0.85],
    post: (bb) => { lowpass(bb.L, 3400); lowpass(bb.R, 3400); lowpass(bb.L, 4800); lowpass(bb.R, 4800); dcBlock(bb); glue(bb); },
  };
};
