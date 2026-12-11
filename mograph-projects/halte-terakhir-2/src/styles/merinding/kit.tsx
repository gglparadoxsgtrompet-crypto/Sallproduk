import React, {useEffect, useState} from 'react';
import {continueRender, delayRender, Easing, staticFile} from 'remotion';
import {CaptionPage} from '../../components/WordCaptions';
import {display, Frame, lerp, noise, pageAt, Pose, renderQuality, useFrame} from '../shared';

// MERINDING kit (v2.1) — flat cartoon horror with a phone as the second stage, for teen / kos / school horror stories.
// A night-blue world (rain, lit windows, a kos room, a corridor), a round-headed teen in a hoodie who REACTS (blinks, eye
// darts, sweat, trembling, gulps), an original dark group-chat app "Sapa" (slate + amber, never WhatsApp green), and the
// scare grammar: a red flash + vignette pulse on the scary word, RGB-slice glitches on messages and cuts, a peephole
// fisheye and a door handle that moves by itself. Ends on a red BERSAMBUNG... card.
//
//   kit.tsx    palette MR, fonts (<MerindingFonts/> + useMerindingFonts), motion + colour helpers, the camera (mrdCam,
//              <Stage>), FX (RainLines, RainSheet, Lightning, RedPulse, Vignette, Grain, Glitch, GlitchCut, DipBlack),
//              captions (Caption with yellow/red keywords + speaker label), SeriesHeader, FictionChip, Stinger,
//              Bersambung end card
//   cast.tsx   the teen rig `Remaja` (front + back view, fear moods, IK-free poses) + MRD_CAST presets + cast sheet
//   sets.tsx   KosFacade, KosRoom (+ ROOM_SEAT), Corridor (night / dusk), DoorClose, Peephole (fisheye), Notice, WorldTag,
//              WallClock
//   phone.tsx  phone shell (+ holding hand, thumb) and the Sapa app: LockScreen, Notif, GroupHeader, PinnedBar, Feed engine,
//              bubbles (unknown / deleted / glitch), typing, InputBar, Keyboard, ProfileSheet
//
// Environments are outline-less flat shapes with one hard shade band; only the cast has an ink outline, so people pop.
// Light = flat translucent wedges (lamp cone, phone glow, moonlight on the floor). FULL adds film grain, soft glows and
// denser rain; LITE (renderQuality) keeps the same frames with flat glows and lighter rain. Everything is a pure function
// of t (seconds) — seeded randomness only.

export const MR = {
  // night blues (dark → light)
  n0: '#070A18', n1: '#0C1230', n2: '#131B40', n3: '#1B2552', n4: '#243063', n5: '#2F3C76', fog: '#46548F',
  // building / room
  wall: '#26305F', wallDk: '#1D2550', wallLt: '#303B70', trim: '#161C3F', floor: '#1A2045', floorLt: '#222A55',
  wood: '#4A3A5E', woodDk: '#372B4A', woodLt: '#5B4872', concrete: '#353F6E', concreteDk: '#2A3360',
  glass: '#0E1532', glassLt: '#17214A',
  // warm light
  amber: '#FFC25A', amberDk: '#E89A2C', amberLt: '#FFE0A0', lamp: '#FFB347', moon: '#E9E6FF',
  // scare
  red: '#FF3B4E', redDk: '#B8162C', redDeep: '#4A0612', dread: '#7552E0', sickly: '#9BE3C9',
  // cast
  ink: '#0B0E1F', skin: '#F4BE94', skinDk: '#DDA078', skinPale: '#C9CDE6', blush: '#F08C7C', hair: '#1A1430',
  teal: '#3FB6A8', tealDk: '#2A8C82', denim: '#2C3560', denimDk: '#20284A', white: '#F5F2FB', sweat: '#A9E2FF',
  // phone UI (Sapa)
  ui: {
    bg: '#0E121A', bar: '#161B26', card: '#1C2230', inB: '#222A39', outB: '#F5B83D', outInk: '#1D1606', text: '#E9EDF5',
    sub: '#8A93A6', faint: '#5D6679', line: '#2A3242', accent: '#F5B83D', red: '#FF5466', green: '#46C98B', glow: '#BFE3FF',
  },
  rain: '#A9B8EE',
};

export const HEAD = "'Mrd Head', 'Baloo 2', sans-serif";
export const UI = "'Mrd UI', Inter, sans-serif";
export const TITLE = "'Mrd Title', 'Bebas Neue', sans-serif";

// ---------- fonts (all SIL OFL, already in public/fonts) ----------
export const MerindingFonts: React.FC = () => (
  <style>{`
    @font-face {font-family:'Mrd Head';src:url('${staticFile('fonts/Baloo2-Var.ttf')}') format('truetype');font-weight:400 800;}
    @font-face {font-family:'Mrd UI';src:url('${staticFile('fonts/Inter-Var.ttf')}') format('truetype');font-weight:100 900;}
    @font-face {font-family:'Mrd Title';src:url('${staticFile('fonts/BebasNeue-Regular.ttf')}') format('truetype');font-weight:400 900;}
  `}</style>
);
const FONT_PROBES = ["800 60px 'Mrd Head'", "600 40px 'Mrd Head'", "500 34px 'Mrd UI'", "800 34px 'Mrd UI'", "300 120px 'Mrd UI'", "400 120px 'Mrd Title'"];
/** Holds the frame until the three MERINDING families are loaded. Render <MerindingFonts/> in the same tree. */
export const useMerindingFonts = () => {
  const [handle] = useState(() => delayRender('merinding fonts'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all(FONT_PROBES.map((f) => document.fonts.load(f))).then(() => setReady(true)).catch(() => setReady(true));
  }, []);
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);
  return ready;
};

// ---------- motion ----------
const OUTC = Easing.out(Easing.cubic);
const INOUT = Easing.inOut(Easing.cubic);
const INC = Easing.in(Easing.cubic);
export const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lin = (t: number, a: number, b: number) => (b <= a ? (t >= b ? 1 : 0) : cl((t - a) / (b - a)));
export const eio = (t: number, a: number, b: number) => INOUT(lin(t, a, b));
export const eout = (t: number, a: number, b: number) => OUTC(lin(t, a, b));
export const ein = (t: number, a: number, b: number) => INC(lin(t, a, b));
/** 0 → 1 → 0 bump between a and b (sine). */
export const bump = (t: number, a: number, b: number) => Math.sin(Math.PI * lin(t, a, b));
/** In over [a, a+fi], hold, out over [b-fo, b]. */
export const window01 = (t: number, a: number, b: number, fi = 0.25, fo = 0.25) => eout(t, a, a + fi) * (1 - ein(t, b - fo, b));
/** Pop 0 → 1.12 → 1 from `at`. */
export const pop = (t: number, at: number, d = 0.34) => {
  if (t <= at) return 0;
  const k = (t - at) / d;
  if (k >= 1) return 1;
  if (k < 0.6) return 1.12 * OUTC(k / 0.6);
  return lerp(1.12, 1, INOUT((k - 0.6) / 0.4));
};
/** Damped swing 0 → +1 → −0.35 → 0 (≈1.5 Hz) for punches, kicks and tilts. */
export const kick = (t: number, at: number, dur = 0.7) => {
  const k = (t - at) / dur;
  if (k <= 0 || k >= 1) return 0;
  return Math.sin(k * Math.PI * 2) * (1 - k) * (1 - k) * 1.6;
};
export const srnd = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Smooth low-frequency drift (sum of two sines, never jitter). */
export const drift = (t: number, freq = 0.3, amp = 6, seed = 1) =>
  amp * (0.6 * Math.sin(2 * Math.PI * freq * t + seed * 1.7) + 0.4 * Math.sin(2 * Math.PI * freq * 1.618 * t + seed * 4.1));
/** Trembling (fear): small, smooth 6–8 Hz shiver — reads as shaking hands, never as a frame flicker. */
export const tremble = (t: number, amt: number, seed = 1) => ({
  x: amt * (1.6 * Math.sin(2 * Math.PI * 7.1 * t + seed) + 0.9 * Math.sin(2 * Math.PI * 5.3 * t + seed * 2.3)),
  y: amt * (1.1 * Math.sin(2 * Math.PI * 6.4 * t + seed * 1.4) + 0.6 * Math.sin(2 * Math.PI * 8.2 * t + seed * 3.1)),
});
/** Local camera punch after scare hits: a damped ≈5 Hz swing (no 14 Hz shake → no flicker). */
export const punch = (t: number, hits: number[], amp = 16, dur = 0.55) => {
  let x = 0, y = 0, s = 0;
  hits.forEach((h, i) => {
    const k = (t - h) / dur;
    if (k <= 0 || k >= 1) return;
    const f = (1 - k) * (1 - k);
    x += Math.sin(k * Math.PI * 5.2 + i) * amp * f;
    y += Math.cos(k * Math.PI * 4.4 + i * 2) * amp * 0.6 * f;
    s += 0.05 * f;
  });
  return {x, y, s};
};
/** Irregular seeded blinks (0.13 s) every 2.4–4.6 s plus extra blink times → eyelid 0..1. */
export const blinkAt = (t: number, seed = 1, extra: number[] = []) => {
  const lid = (b: number) => {
    const k = (t - b) / 0.13;
    return k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0;
  };
  let v = 0;
  for (const b of extra) v = Math.max(v, lid(b));
  let b = 0.6 + srnd(seed) * 1.6;
  for (let i = 0; b < t + 0.2 && i < 400; i++) {
    v = Math.max(v, lid(b));
    b += 2.4 + srnd(seed * 13 + i * 7.3) * 2.2;
  }
  return v;
};
/** Eye darts: from each time in `at`, the gaze snaps (0.07 s) to a seeded direction and holds; `home` before the first. */
export const darts = (t: number, at: number[], seed = 1, home: [number, number] = [0, 0], amp = 1): [number, number] => {
  let g: [number, number] = home;
  at.forEach((a, i) => {
    const q = eout(t, a, a + 0.07);
    if (q <= 0) return;
    const ang = srnd(seed * 3.1 + i * 5.7) * Math.PI * 2;
    const tgt: [number, number] = [Math.cos(ang) * amp, Math.sin(ang) * amp * 0.6];
    g = [lerp(g[0], tgt[0], q), lerp(g[1], tgt[1], q)];
  });
  return g;
};

// ---------- colour ----------
const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(cl(v, 0, 255)).toString(16).padStart(2, '0')).join('');
/** Mix two #rrggbb colours (k 0 → a, 1 → b). */
export const mixHex = (a: string, b: string, k: number) => {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const A = hex(a), B = hex(b);
  return toHex(A.map((v, i) => v + (B[i] - v) * k));
};
/** Night tone: dark 0 = colour as designed (lamp on), 1 = the colour in a dark room (sinks toward deep navy). */
export const nightTone = (c: string, dark: number) => mixHex(c, '#0A0E26', cl(dark) * 0.62);

// ---------- camera ----------
/** World camera for a scene: shared camera() pose + a slow push-in drift (the picture never freezes) + optional punch.
 *  Returns an SVG transform string for a world <g>. (x, y) world → screen centre. */
export const camXf = (fr: Frame, pose: Pose, t: number, opt: {from?: number; to?: number; push?: number; float?: number; seed?: number; punchHits?: number[]} = {}) => {
  const {from = 0, to = from + 8, push = 0.035, float = 5, seed = 1, punchHits = []} = opt;
  const k = eio(t, from, to);
  const pu = punch(t, punchHits);
  const s = pose.s * (1 + push * k) * (1 + pu.s);
  const fx = drift(t, 0.11, float, seed) + pu.x;
  const fy = drift(t, 0.09, float * 0.7, seed + 3) + pu.y;
  return `translate(${(fr.W / 2 + fx).toFixed(2)} ${(fr.H / 2 + fy).toFixed(2)}) rotate(${pose.r.toFixed(3)}) scale(${s.toFixed(5)}) translate(${(-pose.x).toFixed(2)} ${(-pose.y).toFixed(2)})`;
};
/** Full-frame SVG stage (composition-sized) whose world group follows `xf` (from camXf). */
export const Stage: React.FC<{xf: string; bg?: string; children: React.ReactNode; over?: React.ReactNode}> = ({xf, bg = MR.n1, children, over}) => {
  const fr = useFrame();
  return (
    <svg width={fr.W} height={fr.H} style={{position: 'absolute', left: 0, top: 0, background: bg}}>
      <g transform={xf}>{children}</g>
      {over}
    </svg>
  );
};

// ---------- FX ----------
const lite = () => renderQuality() === 'lite';

/** Rain as SVG lines inside a box (world or screen coords). Deterministic; `count` streaks falling at `speed` px/s,
 *  slanted by `slant` (px of x per px of y). Use two calls (far thin / near thick) for depth. */
export const RainLines: React.FC<{t: number; x: number; y: number; w: number; h: number; count?: number; speed?: number; len?: number; slant?: number;
  color?: string; opacity?: number; width?: number; seed?: number}> = ({t, x, y, w, h, count = 60, speed = 1500, len = 60, slant = 0.18, color = MR.rain, opacity = 0.35, width = 2.2, seed = 1}) => {
  const n = lite() ? Math.ceil(count * 0.7) : count;
  const lines: React.ReactNode[] = [];
  const span = h + len;
  for (let i = 0; i < n; i++) {
    const r1 = srnd(seed * 7.13 + i * 1.37), r2 = srnd(seed * 3.71 + i * 2.91), r3 = srnd(seed + i * 0.77);
    const sp = speed * (0.8 + r3 * 0.45);
    const yy = ((r2 * span + t * sp) % span) - len;
    const xx = r1 * (w + slant * h) - slant * h + slant * (yy + len);
    const l = len * (0.7 + r3 * 0.6);
    lines.push(<line key={i} x1={x + xx} y1={y + yy} x2={x + xx - slant * l} y2={y + yy - l} />);
  }
  return <g stroke={color} strokeWidth={width} strokeLinecap="round" opacity={opacity}>{lines}</g>;
};

/** Small splash arcs along a ground line (world coords). */
export const Splashes: React.FC<{t: number; x: number; y: number; w: number; count?: number; color?: string; seed?: number}> = ({t, x, y, w, count = 14, color = MR.rain, seed = 2}) => (
  <g stroke={color} strokeWidth={2.5} fill="none" strokeLinecap="round">
    {Array.from({length: count}, (_, i) => {
      const per = 0.5 + srnd(seed + i) * 0.5;
      const k = ((t + srnd(seed * 2 + i) * per) % per) / per;
      if (k > 0.55) return null;
      const q = k / 0.55;
      const xx = x + srnd(seed * 5 + i * 3.3) * w;
      const r = 6 + q * 16;
      return <path key={i} d={`M ${xx - r} ${y} Q ${xx} ${y - r * 0.9} ${xx + r} ${y}`} opacity={0.55 * (1 - q)} />;
    })}
  </g>
);

/** Water drops on window glass (static beads + a few running down). Box in world coords. */
export const GlassDrops: React.FC<{t: number; x: number; y: number; w: number; h: number; seed?: number; color?: string}> = ({t, x, y, w, h, seed = 4, color = MR.rain}) => (
  <g fill={color}>
    {Array.from({length: 26}, (_, i) => {
      const xx = x + srnd(seed + i * 1.9) * w, yy = y + srnd(seed * 2 + i * 2.7) * h, r = 2 + srnd(seed * 3 + i) * 4;
      return <ellipse key={i} cx={xx} cy={yy} rx={r * 0.8} ry={r} opacity={0.35} />;
    })}
    {Array.from({length: 5}, (_, i) => {
      const per = 2.2 + srnd(seed + i * 9) * 2;
      const k = ((t + srnd(seed * 7 + i) * per) % per) / per;
      const xx = x + (0.1 + srnd(seed * 11 + i * 4.1) * 0.8) * w;
      const yy = y + k * k * h;
      return (
        <g key={`r${i}`} opacity={0.55 * (1 - k * 0.6)}>
          <line x1={xx} y1={Math.max(y, yy - 40 * k - 8)} x2={xx} y2={yy} stroke={color} strokeWidth={2} />
          <ellipse cx={xx} cy={yy} rx={4} ry={5.5} />
        </g>
      );
    })}
  </g>
);

/** Lightning: 0..1 flash amount at time t for the given strike times (bright 0.06 s, a second flicker, decay 0.5 s). */
export const lightning = (t: number, strikes: number[]) => {
  let v = 0;
  for (const s of strikes) {
    const k = t - s;
    if (k < 0 || k > 0.75) continue;
    const a = k < 0.07 ? 1 : k < 0.14 ? 0.35 : k < 0.2 ? 0.8 : Math.exp(-(k - 0.2) / 0.16) * 0.8;
    v = Math.max(v, a);
  }
  return v;
};

/** Red scare beat: a full-frame red flash on each hit (0.5 s decay) + a lingering red vignette (`hold` s), plus an
 *  optional constant vignette level. Screen-space, cheap (CSS gradients). */
export const RedPulse: React.FC<{t: number; hits: number[]; hold?: number; level?: number}> = ({t, hits, hold = 1.4, level = 0}) => {
  let flash = 0, vig = level;
  for (const h of hits) {
    const k = t - h;
    if (k < 0) continue;
    if (k < 0.5) flash = Math.max(flash, k < 0.05 ? 0.62 : 0.62 * Math.exp(-(k - 0.05) / 0.14));
    if (k < hold + 0.6) vig = Math.max(vig, k < hold ? 1 - 0.35 * (k / hold) : 0.65 * (1 - (k - hold) / 0.6));
  }
  if (flash < 0.003 && vig < 0.003) return null;
  return (
    <>
      {vig > 0.003 && <div style={{position: 'absolute', inset: 0, opacity: vig, pointerEvents: 'none',
        background: `radial-gradient(ellipse 70% 62% at 50% 46%, rgba(184,22,44,0) 52%, rgba(160,10,30,0.55) 82%, rgba(70,0,12,0.92) 100%)`}} />}
      {flash > 0.003 && <div style={{position: 'absolute', inset: 0, opacity: flash, background: MR.red, mixBlendMode: 'multiply', pointerEvents: 'none'}} />}
      {flash > 0.003 && <div style={{position: 'absolute', inset: 0, opacity: flash * 0.35, background: MR.red, pointerEvents: 'none'}} />}
    </>
  );
};

/** Night vignette (screen space). */
export const Vignette: React.FC<{amount?: number; color?: string}> = ({amount = 0.75, color = '4,6,18'}) => (
  <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', opacity: amount,
    background: `radial-gradient(ellipse 78% 70% at 50% 45%, rgba(${color},0) 55%, rgba(${color},0.55) 85%, rgba(${color},0.9) 100%)`}} />
);

/** Film grain (FULL only): static noise tile shifted every 3 frames (12 fps), very low opacity. */
const GRAIN = noise(0.9, 2, 7, 256);
export const Grain: React.FC<{t: number; amount?: number}> = ({t, amount = 0.07}) => {
  if (lite()) return null;
  const step = Math.floor(t * 20);
  return <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', opacity: amount, backgroundImage: GRAIN, backgroundSize: '256px 256px',
    backgroundPosition: `${(srnd(step) * 256).toFixed(0)}px ${(srnd(step + 9) * 256).toFixed(0)}px`, mixBlendMode: 'overlay'}} />;
};

/** Is a glitch active at t? windows = [start, end] pairs. Returns 0..1 intensity (frames stepped at 20 fps). */
export const glitchAt = (t: number, windows: Array<[number, number]>) => {
  for (const [a, b] of windows) if (t >= a && t < b) return 0.5 + 0.5 * srnd(Math.floor(t * 20) * 3.7 + a);
  return 0;
};
/** RGB-slice glitch on any block (DOM, sizes itself to its child): when `amount` > 0 it draws `slices` horizontal strips
 *  of the child shifted sideways (seeded, re-rolled at 20 fps) plus a red and a cyan ghost. Costs only while active. */
export const Glitch: React.FC<{t: number; amount: number; slices?: number; children: React.ReactNode; seed?: number}> = ({t, amount, slices = 5, children, seed = 1}) => {
  if (amount <= 0.001) return <>{children}</>;
  const step = Math.floor(t * 20);
  const cuts = Array.from({length: slices + 1}, (_, i) => (i === 0 ? 0 : i === slices ? 1 : (i + (srnd(step * 1.3 + i + seed) - 0.5) * 0.7) / slices));
  const abs: React.CSSProperties = {position: 'absolute', left: 0, top: 0, right: 0, bottom: 0};
  return (
    <div style={{position: 'relative', display: 'inline-block'}}>
      <div style={{visibility: 'hidden'}}>{children}</div>
      <div style={{...abs, opacity: 0.7 * amount, transform: `translateX(${(-9 * amount).toFixed(1)}px)`, filter: 'sepia(1) saturate(9) hue-rotate(-50deg)'}}>{children}</div>
      <div style={{...abs, opacity: 0.55 * amount, transform: `translateX(${(9 * amount).toFixed(1)}px)`, filter: 'sepia(1) saturate(6) hue-rotate(140deg)'}}>{children}</div>
      {cuts.slice(0, -1).map((c, i) => {
        const dx = (srnd(step * 2.1 + i * 7 + seed) - 0.5) * 46 * amount * (srnd(step + i) > 0.45 ? 1 : 0.15);
        return (
          <div key={i} style={{...abs, clipPath: `inset(${(c * 100).toFixed(2)}% 0 ${((1 - cuts[i + 1]) * 100).toFixed(2)}% 0)`, transform: `translateX(${dx.toFixed(1)}px)`}}>
            {children}
          </div>
        );
      })}
    </div>
  );
};
/** Full-frame glitch cut overlay around a cut at `at` (±0.12 s): colour bars + scan bands. Put it above the scenes. */
export const GlitchCut: React.FC<{t: number; at: number; dur?: number}> = ({t, at, dur = 0.24}) => {
  const fr = useFrame();
  const k = (t - (at - dur / 2)) / dur;
  if (k < 0 || k > 1) return null;
  const step = Math.floor(t * 30);
  const amt = Math.sin(Math.PI * k);
  return (
    <div style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
      {Array.from({length: 7}, (_, i) => {
        const y = srnd(step * 1.7 + i * 3.1) * fr.H, h = 8 + srnd(step + i * 5) * 70;
        const c = i % 3 === 0 ? 'rgba(255,59,78,0.55)' : i % 3 === 1 ? 'rgba(80,230,255,0.4)' : 'rgba(240,240,255,0.25)';
        return <div key={i} style={{position: 'absolute', left: 0, top: y, width: fr.W, height: h, background: c, opacity: amt,
          transform: `translateX(${((srnd(step * 3 + i) - 0.5) * 120).toFixed(0)}px)`}} />;
      })}
      <div style={{position: 'absolute', inset: 0, background: '#000', opacity: 0.25 * amt}} />
    </div>
  );
};
/** Dip through black around `at` (time passing). */
export const DipBlack: React.FC<{t: number; at: number; dur?: number; color?: string}> = ({t, at, dur = 0.6, color = MR.n0}) => {
  const v = bump(t, at - dur / 2, at + dur / 2);
  if (v <= 0.002) return null;
  return <div style={{position: 'absolute', inset: 0, background: color, opacity: Math.min(1, v * 1.25), pointerEvents: 'none'}} />;
};

// ---------- captions ----------
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9-]+/g, '');
export type Speaker = {from: number; to: number; label: string};
/** Where captions sit: portrait = low band (top 1478, x 70–1010); landscape = bottom band (bottom edge ≈ 120 px up). */
export const captionBox = (fr: Frame) => (fr.wide ? {left: 200, width: fr.W - 400, top: fr.H - 232} : {left: 60, width: fr.W - 120, top: 1478});
/** MERINDING caption: Baloo 2 800, white with a thick ink stroke + drop shadow (no box), words fade up as spoken; words
 *  in `hot` turn yellow, words in `scary` turn red (whole-word match, punctuation ignored). During a `speakers` window
 *  a small amber name tab sits above the line and the line is set in quotes. */
export const Caption: React.FC<{t: number; pages: CaptionPage[]; hot?: string[]; scary?: string[]; speakers?: Speaker[]; size?: number;
  box?: {left: number; width: number; top: number}; hidden?: Array<[number, number]>}> = ({t, pages, hot = [], scary = [], speakers = [], size, box, hidden = []}) => {
  const fr = useFrame();
  if (hidden.some(([a, b]) => t >= a && t < b)) return null;
  const pg = pageAt(t, pages);
  if (!pg) return null;
  const b = box ?? captionBox(fr);
  const fs = size ?? fr.pick(64, 58);
  const q = pg.start < 0.1 ? 1 : eout(t, pg.start - 0.08, pg.start + 0.12);
  const H = new Set(hot.map(norm)), S = new Set(scary.map(norm));
  const sp = speakers.find((s) => pg.start >= s.from - 0.05 && pg.start < s.to);
  return (
    <div style={{position: 'absolute', left: b.left, width: b.width, top: b.top, display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: 60, pointerEvents: 'none'}}>
      {sp && (
        <div style={{fontFamily: HEAD, fontWeight: 800, fontSize: fr.pick(30, 28), letterSpacing: 4, color: MR.ink, background: MR.amber, borderRadius: 12,
          padding: '2px 16px 0', marginBottom: 10, boxShadow: `0 4px 0 ${MR.amberDk}`}}>{sp.label}</div>
      )}
      <div style={{fontFamily: HEAD, fontWeight: 800, fontSize: fs, lineHeight: 1.12, textAlign: 'center', color: '#FFFFFF', maxWidth: b.width,
        transform: `translateY(${((1 - q) * 16).toFixed(2)}px)`, opacity: 0.25 + 0.75 * q, letterSpacing: 0.2,
        WebkitTextStroke: `${Math.round(fs * 0.17)}px ${MR.ink}`, paintOrder: 'stroke fill', textShadow: `0 ${Math.round(fs * 0.1)}px 0 rgba(4,6,18,0.7)`}}>
        {sp && <span>“</span>}
        {pg.words.map((w, i) => {
          const k = norm(display(w.word));
          const said = t >= w.start - 0.02;
          const col = S.has(k) ? MR.red : H.has(k) ? MR.amber : sp ? '#FFF1D6' : '#FFFFFF';
          const lift = said ? eout(t, w.start - 0.02, w.start + 0.1) : 0;
          return (
            <React.Fragment key={w.i}>
              <span style={{color: col, opacity: said ? 1 : 0.42, display: 'inline-block', transform: `translateY(${(-4 * lift * (1 - eout(t, w.start + 0.1, w.start + 0.3))).toFixed(2)}px)`}}>
                {display(w.word)}
              </span>
              {i < pg.words.length - 1 ? ' ' : ''}
            </React.Fragment>
          );
        })}
        {sp && <span>”</span>}
      </div>
    </div>
  );
};

// ---------- series chrome ----------
/** Ghost glyph (series icon). */
export const GhostGlyph: React.FC<{size: number; color?: string; eye?: string}> = ({size, color = MR.white, eye = MR.ink}) => (
  <svg width={size} height={size} viewBox="0 0 100 100" style={{display: 'inline-block', verticalAlign: 'middle'}}>
    <path d="M 18 92 L 18 46 Q 18 10 50 10 Q 82 10 82 46 L 82 92 L 71 82 L 61 92 L 50 82 L 39 92 L 29 82 Z" fill={color} />
    <ellipse cx={38} cy={46} rx={7} ry={10} fill={eye} />
    <ellipse cx={62} cy={46} rx={7} ry={10} fill={eye} />
  </svg>
);
/** Series header: title + "BAGIAN n DARI m" (big for the first seconds, then it shrinks to a corner chip at `shrinkAt`). */
export const SeriesHeader: React.FC<{t: number; title: string; part: number; of: number; inAt?: number; shrinkAt?: number; fiction?: boolean}> = ({
  t, title, part, of, inAt = 0.2, shrinkAt = 6, fiction = true,
}) => {
  const fr = useFrame();
  const q = eout(t, inAt, inAt + 0.5);
  if (q <= 0.001) return null;
  const sh = eio(t, shrinkAt, shrinkAt + 0.6);
  const left = fr.pick(64, 110), top = fr.pick(128, 60);
  const s = lerp(1, 0.62, sh);
  return (
    <div style={{position: 'absolute', left, top, transformOrigin: '0 0', transform: `scale(${s.toFixed(4)}) translateY(${((1 - q) * -20).toFixed(1)}px)`, opacity: q * lerp(1, 0.8, sh), zIndex: 55}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
        <div style={{width: 58, height: 58, borderRadius: 18, background: MR.red, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 5px 0 ${MR.redDk}`}}>
          <GhostGlyph size={42} color={MR.white} eye={MR.redDk} />
        </div>
        <div>
          <div style={{fontFamily: HEAD, fontWeight: 800, fontSize: 40, lineHeight: 1, color: '#FFFFFF', letterSpacing: 1, WebkitTextStroke: `7px ${MR.ink}`, paintOrder: 'stroke fill'}}>{title}</div>
          <div style={{fontFamily: HEAD, fontWeight: 700, fontSize: 24, color: MR.amber, letterSpacing: 5, marginTop: 4, WebkitTextStroke: `5px ${MR.ink}`, paintOrder: 'stroke fill'}}>
            BAGIAN {part} DARI {of}
          </div>
        </div>
      </div>
      {fiction && <div style={{marginTop: 10, marginLeft: 72, opacity: 1 - sh}}><FictionChip /></div>}
    </div>
  );
};
export const FictionChip: React.FC<{text?: string}> = ({text = 'CERITA FIKSI'}) => (
  <span style={{display: 'inline-block', fontFamily: UI, fontWeight: 700, fontSize: 20, letterSpacing: 3, color: '#C9CFE6', background: 'rgba(10,14,32,0.72)',
    border: '2px solid rgba(201,207,230,0.35)', borderRadius: 10, padding: '4px 12px'}}>{text}</span>
);

/** Big scare word (Baloo 800) that pops with a red RGB ghost; e.g. "TOK." or "?!". Screen coords (centre x, y). */
export const Stinger: React.FC<{t: number; at: number; out: number; text: string; x: number; y: number; size?: number; rot?: number; color?: string}> = ({
  t, at, out, text, x, y, size = 140, rot = -4, color = MR.red,
}) => {
  const q = pop(t, at, 0.3) * (1 - ein(t, out, out + 0.2));
  if (q <= 0.001) return null;
  const g = glitchAt(t, [[at, at + 0.22], [out - 0.15, out]]);
  const st = {fontFamily: HEAD, fontWeight: 800, fontSize: size, lineHeight: 1, letterSpacing: 1, whiteSpace: 'nowrap' as const};
  return (
    <div style={{position: 'absolute', left: x - 700, top: y - size * 0.55, width: 1400, textAlign: 'center', transform: `rotate(${rot}deg) scale(${q.toFixed(4)})`, zIndex: 50}}>
      {g > 0 && <div style={{...st, position: 'absolute', inset: 0, color: '#33E6FF', opacity: 0.6, transform: `translateX(${(10 * g).toFixed(1)}px)`}}>{text}</div>}
      <div style={{...st, position: 'relative', color, WebkitTextStroke: `${Math.round(size * 0.12)}px ${MR.ink}`, paintOrder: 'stroke fill',
        textShadow: `0 ${Math.round(size * 0.08)}px 0 ${MR.ink}`, transform: g > 0 ? `translateX(${(-6 * g).toFixed(1)}px)` : undefined}}>{text}</div>
    </div>
  );
};

/** Red "BERSAMBUNG..." end card (Bebas Neue), next part line under it, rain + slow push; `inAt` fades it in. */
export const Bersambung: React.FC<{t: number; inAt: number; series: string; next: string; partLabel?: string}> = ({t, inAt, series, next, partLabel = 'BAGIAN 2'}) => {
  const fr = useFrame();
  const q = eout(t, inAt, inAt + 0.5);
  if (q <= 0.001) return null;
  const k = t - inAt;
  const dots = Math.min(3, Math.floor(Math.max(0, k - 0.25) / 0.2));
  const g = glitchAt(t, [[inAt + 0.05, inAt + 0.3], [inAt + 1.9, inAt + 2.05], [inAt + 3.6, inAt + 3.72]]);
  const s = 1 + 0.03 * eio(t, inAt, inAt + 6);
  const big = fr.pick(150, 170);
  const word = 'BERSAMBUNG' + '.'.repeat(dots);
  const title = {fontFamily: TITLE, fontSize: big, letterSpacing: fr.pick(10, 16), lineHeight: 1, whiteSpace: 'nowrap' as const};
  return (
    <div style={{position: 'absolute', inset: 0, background: MR.n0, opacity: q, overflow: 'hidden'}}>
      <svg width={fr.W} height={fr.H} style={{position: 'absolute', inset: 0}}>
        <RainLines t={t} x={0} y={0} w={fr.W} h={fr.H} count={50} speed={1300} len={70} opacity={0.12} seed={31} />
      </svg>
      <div style={{position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 60% 40% at 50% 48%, rgba(120,10,26,0.35), rgba(0,0,0,0) 70%)'}} />
      <div style={{position: 'absolute', left: 0, width: fr.W, top: fr.H * 0.5 - big * 0.95, display: 'flex', flexDirection: 'column', alignItems: 'center', transform: `scale(${s.toFixed(4)})`}}>
        <div style={{fontFamily: HEAD, fontWeight: 700, fontSize: 30, letterSpacing: 6, color: '#8E97B8', marginBottom: 18}}>{series.toUpperCase()}</div>
        <div style={{position: 'relative'}}>
          {g > 0 && <div style={{...title, position: 'absolute', left: 0, top: 0, color: '#2FE0FF', opacity: 0.55, transform: `translateX(${(12 * g).toFixed(1)}px)`}}>{word}</div>}
          <div style={{...title, position: 'relative', color: MR.red, transform: g > 0 ? `translateX(${(-8 * g).toFixed(1)}px)` : undefined, textShadow: `0 0 0 ${MR.red}`}}>{word}</div>
        </div>
        <div style={{width: fr.pick(620, 760) * eout(t, inAt + 0.2, inAt + 0.7), height: 6, borderRadius: 3, background: MR.red, marginTop: 14, opacity: 0.85}} />
        <div style={{opacity: eout(t, inAt + 0.35, inAt + 0.75), transform: `translateY(${((1 - eout(t, inAt + 0.35, inAt + 0.75)) * 20).toFixed(1)}px)`, marginTop: 34, textAlign: 'center'}}>
          <div style={{fontFamily: HEAD, fontWeight: 800, fontSize: 32, letterSpacing: 6, color: MR.amber}}>{partLabel}</div>
          <div style={{fontFamily: HEAD, fontWeight: 800, fontSize: fr.pick(66, 62), color: '#FFFFFF', lineHeight: 1.1, marginTop: 6}}>{next}</div>
        </div>
      </div>
    </div>
  );
};

/** Big digital clock (Inter light) for the "23:59 → 00:00" beat, with a digit roll at `rollAt`. */
export const BigClock: React.FC<{t: number; from: string; to: string; rollAt: number; size?: number; color?: string; red?: number}> = ({t, from, to, rollAt, size = 220, color = '#FFFFFF', red = 0}) => {
  const q = eio(t, rollAt, rollAt + 0.35);
  const col = mixHex(color, MR.red, red);
  return (
    <div style={{display: 'flex', fontFamily: UI, fontWeight: 300, fontSize: size, lineHeight: 1, color: col, letterSpacing: -4}}>
      {from.split('').map((ch, i) => {
        const nx = to[i] ?? ch;
        if (nx === ch) return <span key={i}>{ch}</span>;
        return (
          <span key={i} style={{position: 'relative', display: 'inline-block', overflow: 'hidden', height: size * 1.02}}>
            <span style={{display: 'block', transform: `translateY(${(-q * size * 1.02).toFixed(1)}px)`}}>{ch}</span>
            <span style={{display: 'block', transform: `translateY(${(-q * size * 1.02).toFixed(1)}px)`}}>{nx}</span>
          </span>
        );
      })}
    </div>
  );
};
