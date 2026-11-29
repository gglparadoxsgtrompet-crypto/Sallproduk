// PELITA sound (v2.1 plugin for scripts/style-sound.mjs) — oil-lamp shadow-theatre horror for Nusantara folklore.
// Original, procedural, offline. No gamelan grid (that is HIKAYAT): a kampung NIGHT instead —
//   bed   : a low breathing drone in D (dark pad + sub), the kampung at night (cricket chirps in groups, a far frog,
//           wind in the palms), a breathy suling-like reed far away in calm sections, a hollow bamboo knock (kentongan)
//           in the distance now and then; tense = a slow double heartbeat pulse + a creeping semitone cluster;
//           dramatic = a deep swell with a bowed-metal scrape; silence = the crickets STOP (use it for "the wind stopped").
//   moods : suspense/tense/dramatic (dark), reflective/warm/neutral (calm night), silence. Bright moods fall back to calm.
//   hits  : styleHits {type:'hit'} = low boom + metal scrape; {type:'riser'} = dark riser (style-sound.mjs).
// SFX (npm run style-sfx -- pelita): stinger, whoosh, boom, heartbeat, creak, footsteps, step, flutter (candle),
//   salt (scatter), stair (wood stair creak), hiss (cat), fire (fire whoosh), match (strike + flare), knock (door),
//   padam (power dies), blow (flame out), cricket, end (Bersambung low tone).
export default (lib) => {
  const {SR, GROUP, put, pad, bass, sub, kick, reverb, lowpass, metal, droplet, one4, air, nburst, glide, fadeOut, soft, wood, tick, suling, darkRiser, dcBlock, glue, crackle, tone, mtof} = lib;
  const rnd = () => lib.rnd();
  const noise = () => lib.noise();

  // ---------- night textures ----------
  /** one cricket chirp group: 3–4 pulses of a ~4.4 kHz tone, amplitude-modulated */
  const cricket = (b, t0, g, pan = 0, f = 4400) => {
    const pulses = 3 + Math.floor(rnd() * 2);
    for (let p = 0; p < pulses; p++) {
      const s0 = Math.round((t0 + p * 0.072) * SR); const n = Math.round(0.05 * SR);
      for (let i = 0; i < n; i++) { const tt = i / SR; const env = Math.sin(Math.PI * i / n) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 180 * tt)); put(b, s0 + i, Math.sin(2 * Math.PI * f * tt) * env * g, pan); }
    }
  };
  /** far frog croak (low glide with buzz) */
  const frog = (b, t0, g, pan = 0) => {
    const s0 = Math.round(t0 * SR); const n = Math.round(0.16 * SR); let ph = 0;
    for (let i = 0; i < n; i++) { const k = i / n; ph += (260 - 90 * k) / SR; const v = Math.sin(2 * Math.PI * ph) + 0.45 * Math.sin(4 * Math.PI * ph) + 0.25 * Math.sin(6 * Math.PI * ph); put(b, s0 + i, v * Math.sin(Math.PI * k) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 38 * i / SR)) * g, pan); }
  };
  /** hollow bamboo knock (kentongan) far away */
  const kentong = (b, t0, g, pan = 0) => { wood(b, t0, 62, g, pan); wood(b, t0 + 0.004, 74, g * 0.35, pan); };
  /** heartbeat (lub-dub) */
  const heart = (b, t0, g) => { kick(b, t0, g); sub(b, t0, 26, 0.18, g * 0.6); kick(b, t0 + 0.23, g * 0.7); sub(b, t0 + 0.23, 26, 0.16, g * 0.45); };
  /** bowed-metal scrape (long inharmonic, slow attack) */
  const scrape = (b, t0, dur, g, f = 310, pan = 0) => {
    const s0 = Math.round(t0 * SR); const n = Math.round(dur * SR);
    const parts = [[1, 1], [2.32, 0.5], [3.71, 0.32], [5.13, 0.18]];
    for (let i = 0; i < n; i++) { const tt = i / SR; const k = i / n; const env = Math.min(1, k / 0.35) * Math.min(1, (1 - k) / 0.3); let v = 0; parts.forEach(([m, a], j) => { v += Math.sin(2 * Math.PI * f * m * (1 + 0.002 * Math.sin(tt * 5 + j)) * tt + j) * a; }); put(b, s0 + i, v * env * g * (0.8 + 0.2 * Math.sin(2 * Math.PI * 6.3 * tt)), pan); }
  };

  const score = (plan, b, wet, at) => {
    const dur = plan.durationSeconds;
    // drone: 4 s overlapping blocks, notes by group
    for (let t = 0; t < dur; t += 3.2) {
      const s = at(t + 0.01); const gr = GROUP[s.mood]; if (gr === 'silence') continue;
      const e = 0.35 + 0.65 * s.energy;
      const notes = gr === 'dark' ? (s.mood === 'dramatic' ? [26, 38, 39, 45] : s.mood === 'tense' ? [38, 45, 46] : [38, 45, 50]) : [38, 45, 50, 53];
      pad(b, t, 4.2, notes, (gr === 'dark' ? 0.2 : 0.14) * e, gr === 'dark' ? 520 : 680);
      pad(wet, t, 4.2, notes.map((m) => m + 12), 0.05 * e, 900);
      sub(b, t, 26, 3.6, (s.mood === 'dramatic' ? 0.22 : 0.11) * e);
    }
    // events on a 0.25 s grid
    let nextCricket = 0.3, nextFrog = 2, nextKnock = 5, nextBeat = 0, nextReed = 1.5, nextWind = 0.5;
    for (let t = 0; t < dur; t += 0.25) {
      const s = at(t); const gr = GROUP[s.mood]; const e = 0.35 + 0.65 * s.energy;
      if (gr === 'silence') { nextCricket = Math.max(nextCricket, s.end + 0.4); continue; }
      if (t >= nextCricket) {
        const dense = gr === 'dark' ? (s.mood === 'dramatic' ? 0.25 : 0.55) : 1;
        cricket(b, t + rnd() * 0.2, 0.05 * dense, rnd() * 1.4 - 0.7, 4100 + rnd() * 700);
        if (rnd() < 0.5) cricket(wet, t + 0.3 + rnd() * 0.3, 0.035 * dense, rnd() * 1.4 - 0.7, 3800 + rnd() * 900);
        nextCricket = t + (gr === 'dark' ? 0.9 + rnd() * 1.6 : 0.45 + rnd() * 0.8);
      }
      if (t >= nextFrog && gr !== 'dark') { frog(wet, t, 0.05, rnd() - 0.5); if (rnd() < 0.6) frog(wet, t + 0.35, 0.04, rnd() - 0.5); nextFrog = t + 3 + rnd() * 5; }
      if (t >= nextKnock && gr === 'calm') { kentong(wet, t, 0.1, -0.3); kentong(wet, t + 0.42, 0.08, -0.3); nextKnock = t + 9 + rnd() * 6; }
      if (t >= nextReed && gr === 'calm' && s.mood !== 'neutral') {
        const pent = [62, 63, 67, 69, 70, 74];
        const m = pent[Math.floor(rnd() * pent.length)];
        suling(wet, t, mtof(m), 1.6 + rnd() * 1.4, 0.05 * e); nextReed = t + 4 + rnd() * 4;
      }
      if (t >= nextWind) { air(b, t, 2.6 + rnd() * 2, (gr === 'dark' ? 0.06 : 0.04) * e, 0.05, rnd() - 0.5, rnd() - 0.5); nextWind = t + 2.5 + rnd() * 3; }
      if (gr === 'dark' && s.mood !== 'suspense' && t >= nextBeat) { heart(b, t, (s.mood === 'dramatic' ? 0.32 : 0.24) * e); nextBeat = t + (s.mood === 'dramatic' ? 1.05 : 1.35); }
      if (gr === 'dark' && s.mood === 'dramatic' && Math.abs(t - s.start) < 0.13) scrape(wet, t, Math.min(4, s.end - s.start), 0.05, 290 + rnd() * 60, rnd() - 0.5);
      if (gr === 'dark' && s.mood === 'tense' && Math.abs(t - s.start) < 0.13) darkRiser(wet, t, Math.min(3.5, s.end - s.start), 0.06);
    }
    for (const h of plan.styleHits ?? []) if (h.type === 'hit') scrape(wet, h.time, 2.4, 0.07, 270);
  };

  const sfx = {
    stinger: ['horror stinger: dissonant low cluster + metal scrape (~1.8 s)', () => one4(1.9, (b) => { kick(b, 0, 0.9); sub(b, 0, 26, 0.9, 0.7); pad(b, 0, 0.9, [38, 39, 45, 50, 51], 0.5, 1400); scrape(b, 0.02, 1.6, 0.25, 330); nburst(b, 0, 0.08, 0.4, 0.4); reverb(b, 0.35, 1.1); fadeOut(b, 0.6); })],
    whoosh: ['dark air whoosh (~0.9 s)', () => one4(0.95, (b) => { air(b, 0, 0.8, 1, 0.1, -0.5, 0.5); reverb(b, 0.2, 0.7); soft(b, 5000); })],
    boom: ['low boom (tail ≤ 1.4 s)', () => one4(1.5, (b) => { kick(b, 0, 1); sub(b, 0, 24, 0.9, 0.9); pad(b, 0, 0.4, [26, 33, 38], 0.35, 420); nburst(b, 0, 0.3, 0.3, 0.025, false); reverb(b, 0.3, 1.1); soft(b, 1500); fadeOut(b, 0.5); })],
    heartbeat: ['heartbeat lub-dub ×2 (~1.6 s)', () => one4(1.7, (b) => { heart(b, 0, 0.9); heart(b, 0.85, 0.8); soft(b, 900); })],
    creak: ['slow wooden creak (~1.1 s)', () => one4(1.15, (b) => { let ph = 0; for (let i = 0; i < 1.05 * SR; i++) { const tt = i / SR; const k = tt / 1.05; const before = ph; ph += (22 + 30 * Math.sin(Math.PI * k) + 6 * Math.sin(tt * 17)) / SR; if (Math.floor(ph) !== Math.floor(before)) { const g = (0.35 + 0.65 * Math.sin(Math.PI * k)) * (0.7 + rnd() * 0.3); for (let j = 0; j < 0.014 * SR; j++) { const tj = j / SR; put(b, i + j, (Math.sin(2 * Math.PI * 360 * tj) + 0.6 * Math.sin(2 * Math.PI * 780 * tj) + 0.35 * Math.sin(2 * Math.PI * 170 * tj)) * Math.exp(-tj / 0.005) * g * 0.45, 0.2 - 0.4 * k); } } } wood(b, 0, 40, 0.15); soft(b, 2600); dcBlock(b); reverb(b, 0.25, 0.9); })],
    footsteps: ['three slow bare footsteps on wooden planks (~2 s)', () => one4(2.1, (b) => { [0, 0.62, 1.24].forEach((t0, i) => { kick(b, t0, 0.35); wood(b, t0, 44 + i, 0.28, i % 2 ? 0.2 : -0.2); nburst(b, t0 + 0.01, 0.05, 0.18, 0.08, false); tick(b, t0 + 0.06, 0.06, 900); }); soft(b, 2400); reverb(b, 0.2, 0.8); })],
    step: ['one soft footstep on wood', () => one4(0.6, (b) => { kick(b, 0, 0.4); wood(b, 0, 45, 0.3); nburst(b, 0.01, 0.05, 0.2, 0.08, false); soft(b, 2400); reverb(b, 0.15, 0.7); })],
    flutter: ['candle flame flutter (~0.7 s)', () => one4(0.75, (b) => { let a = 0, c = 0; for (let i = 0; i < 0.7 * SR; i++) { const tt = i / SR; const k = tt / 0.7; a += 0.02 * (noise() - a); c += 0.02 * (a - c); put(b, i, c * 14 * Math.sin(Math.PI * k) * (0.5 + 0.5 * Math.sin(2 * Math.PI * (9 + 6 * k) * tt))); } soft(b, 1200); })],
    salt: ['salt scatter on wood (~1.2 s)', () => one4(1.25, (b) => { for (let t = 0.02; t < 1.1; t += 0.006 + rnd() * 0.02) { nburst(b, t, 0.004 + rnd() * 0.006, (0.1 + rnd() * 0.25) * (1 - t * 0.5), 0.75); if (rnd() < 0.15) tick(b, t, 0.05, 5000 + rnd() * 2000, rnd() - 0.5); } air(b, 0, 1.1, 0.12, 0.2); soft(b, 9000); })],
    stair: ['wooden stair step + creak (~0.9 s)', () => one4(0.95, (b) => { kick(b, 0, 0.45); wood(b, 0, 43, 0.4); let ph = 0; for (let i = 0; i < 0.6 * SR; i++) { const tt = i / SR; const before = ph; ph += (40 + 50 * Math.sin(Math.PI * tt / 0.6)) / SR; if (Math.floor(ph) !== Math.floor(before)) for (let j = 0; j < 0.01 * SR; j++) { const tj = j / SR; put(b, Math.round(0.08 * SR) + i + j, Math.sin(2 * Math.PI * 520 * tj) * Math.exp(-tj / 0.004) * 0.3 * Math.sin(Math.PI * tt / 0.6)); } } soft(b, 3000); dcBlock(b); reverb(b, 0.2, 0.8); })],
    hiss: ['cat hiss (~1 s)', () => one4(1.05, (b) => { let a = 0, prev = 0; for (let i = 0; i < 0.95 * SR; i++) { const tt = i / SR; const env = Math.min(1, tt / 0.03) * Math.exp(-Math.max(0, tt - 0.25) / 0.35); a += 0.6 * (noise() - a); const x = a - prev * 0.92; prev = a; put(b, i, x * env * (0.85 + 0.15 * Math.sin(2 * Math.PI * 31 * tt)) * 0.8); } soft(b, 7000); glide(b, 0.02, 520, 420, 0.25, 0.05); })],
    fire: ['fire whoosh + crackle (~1.5 s)', () => one4(1.55, (b) => { let a = 0, c = 0; for (let i = 0; i < 1.4 * SR; i++) { const tt = i / SR; const k = tt / 1.4; const co = 0.01 + 0.08 * Math.sin(Math.PI * Math.min(1, k * 1.6)); a += co * (noise() - a); c += co * (a - c); put(b, i, c * 4 * Math.sin(Math.PI * k) ** 0.7, Math.sin(tt * 3) * 0.3); } crackle(b, 0.1, 1.3, 0.25); kick(b, 0.05, 0.25); reverb(b, 0.25, 0.9); soft(b, 4500); })],
    match: ['match strike + flare (~0.9 s)', () => one4(0.95, (b) => { let a = 0, prev = 0; for (let i = 0; i < 0.16 * SR; i++) { const tt = i / SR; a += 0.7 * (noise() - a); put(b, i, (a - prev) * Math.sin(Math.PI * tt / 0.16) * 0.9, 0.1); prev = a; } nburst(b, 0.14, 0.04, 0.6, 0.5); let c1 = 0, c2 = 0; for (let i = Math.round(0.15 * SR); i < 0.85 * SR; i++) { const tt = i / SR - 0.15; c1 += 0.05 * (noise() - c1); c2 += 0.05 * (c1 - c2); put(b, i, c2 * 6 * Math.exp(-tt / 0.25) * Math.min(1, tt / 0.03)); } crackle(b, 0.16, 0.6, 0.12); soft(b, 6000); })],
    knock: ['two knocks on a wooden door (~0.8 s)', () => one4(0.85, (b) => { [0, 0.26].forEach((t0, i) => { kick(b, t0, 0.55 - i * 0.05); wood(b, t0, 47, 0.5); nburst(b, t0, 0.03, 0.35, 0.25); tick(b, t0 + 0.002, 0.15, 1300); }); soft(b, 3200); reverb(b, 0.22, 0.8); })],
    padam: ['power dies: relay clunk + hum falling away (~1.4 s)', () => one4(1.45, (b) => { kick(b, 0, 0.5); tick(b, 0, 0.4, 1800); nburst(b, 0, 0.03, 0.5, 0.5); tone(b, 1.3, (tt) => [100 - 30 * tt, 0.3 * Math.exp(-tt / 0.35)], 1); tone(b, 1.3, (tt) => [200 - 60 * tt, 0.12 * Math.exp(-tt / 0.3)], 1); reverb(b, 0.2, 0.8); soft(b, 3500); })],
    blow: ['flame going out: soft puff + tiny hiss (~0.8 s)', () => one4(0.85, (b) => { air(b, 0, 0.35, 0.8, 0.12, 0, 0); let a = 0, prev = 0; for (let i = Math.round(0.2 * SR); i < 0.75 * SR; i++) { const tt = i / SR - 0.2; a += 0.5 * (noise() - a); put(b, i, (a - prev) * 0.12 * Math.exp(-tt / 0.18)); prev = a; } soft(b, 5000); })],
    cricket: ['cricket chirps (~1 s)', () => one4(1.05, (b) => { cricket(b, 0.02, 0.6, -0.2); cricket(b, 0.45, 0.5, 0.25, 4600); reverb(b, 0.3, 0.8); })],
    end: ['Bersambung: low tone with a far metal ring (~3 s)', () => one4(3.2, (b) => { sub(b, 0, 26, 2.4, 0.5); pad(b, 0, 2.2, [38, 45, 50], 0.35, 520); metal(b, 0.05, 233, 0.18, 1.6, 0, [[1, 1], [2.32, 0.45], [3.71, 0.2]]); reverb(b, 0.45, 1.3); fadeOut(b, 1.0); })],
  };

  return {
    id: 'pelita',
    score,
    sfx,
    // [echoBpm, echoFeedback, wetReverb, wetMix]: no tempo echo — a big dark room for the wet layer
    mix: [0, 0, 0.9, 0.8],
    post: (b) => { lowpass(b.L, 6500); lowpass(b.R, 6500); dcBlock(b); glue(b, 2.5); },
  };
};
