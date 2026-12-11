import React, {useEffect, useState} from 'react';
import {continueRender, delayRender, staticFile} from 'remotion';
import {buildPages, CaptionPage} from '../../components/WordCaptions';
import type {Word} from '../../lib/words';
import {display, noise, renderQuality, rnd, useFrame} from '../shared';
import {ae, lerp, wiggle} from '../motion';

// PELITA kit — oil-lamp shadow-theatre horror for Nusantara folklore (v2.1).
// A warm backlit screen (deep brown edges → amber → gold core) on which realistic black silhouettes play. LIGHT IS THE
// STORY: every scene has one light (a pelita flame, a candle, a lit window, a floating fire) that sets the glow centre,
// flickers, throws huge shadows on the wall and long shadows on the ground, and can die. Silhouettes are layered by
// depth (far = hazy brown, near = pure black) and the camera pushes slowly through parallax layers.
// NOT HIKAYAT: no carved/perforated puppets, no rods, no gunungan, no lontar. This is cinematic shadow storytelling.
//
//   kit.tsx    palette, fonts, flicker, Screen (lit backdrop), Vignette/Grain/Bloom, camera (Cam, camKeys, Layer,
//              proj), light (Flame, Pelita, Candle, FireOrb, Smoke, Embers, Motes, Mist, Beam, Glint), shadows
//              (WallShadow, LongShadow), scene sequencing (Scenes), text (SeriesHeader, Caption + pelitaPages,
//              TitleCard, EndCard, Disclaimer).
//   props.tsx  silhouettes: Person rig (POSE library, walk()), Sleeper, Cat, Hand, Foot, Sosok, house, trees, …
//   sets.tsx   reusable places: KampungNight, RoomWall, Kolong, DoorWay, FloorSlats, RanduPath.
//
// Everything is a pure function of time (seconds). Silhouette components fill with `currentColor` (default ink) so the
// same element can be re-drawn as a wall shadow.

export type Pt = [number, number];

// ---------- palette ----------
export const PLT = {
  void: '#050201', night: '#0C0503', edge: '#241009', rust: '#672A0F', ember: '#A94A15', amber: '#DB852D', gold: '#F4B857',
  core: '#FFE5AC', white: '#FFF6DE',
  ink: '#070302', inkMid: '#170905', inkFar: '#3E1D0C', haze: '#C26E2A',
  shadow: '#1E0B04',
  cream: '#F6EAD5', label: '#E9A44E', dialog: '#F3C47F', dim: '#A8927A',
  veil: '#ECE4D6', salt: '#FBF4E6', moon: '#A9B6C6', moonDeep: '#5B6878', ash: '#8F7E6C',
};
/** Light tones of the screen: amber (default lamp), dusk (low, browner), fire (hot orange-red), moon (cold night). */
export const TONES = {
  amber: {core: '#FFE5AC', gold: '#F4B857', amber: '#DB852D', ember: '#A94A15', rust: '#672A0F', edge: '#241009', void: '#050201'},
  dusk: {core: '#F7CF8E', gold: '#DE9A45', amber: '#B86626', ember: '#813611', rust: '#4C1F0B', edge: '#1D0C06', void: '#040101'},
  fire: {core: '#FFF1C9', gold: '#FFC15A', amber: '#F08A26', ember: '#C24D12', rust: '#74230A', edge: '#2A0C05', void: '#060101'},
  moon: {core: '#E4E7E6', gold: '#B9C2C8', amber: '#7C8894', ember: '#4A5562', rust: '#262D36', edge: '#0F1216', void: '#040506'},
} as const;
export type Tone = keyof typeof TONES;

/** Silhouette colour for a depth layer: 0 = nearest (pure ink) … 1 = far (hazy brown, low contrast). */
export const inkAt = (depth: number, tone: Tone = 'amber') => {
  const far = tone === 'moon' ? '#2A3038' : tone === 'fire' ? '#5A200C' : tone === 'dusk' ? '#331608' : '#4A220D';
  return mixHex(PLT.ink, far, Math.max(0, Math.min(1, depth)) ** 1.1);
};
export const mixHex = (a: string, b: string, q: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = [16, 8, 0].map((s) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, q)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};
export const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
};
export const cl = (x: number) => Math.max(0, Math.min(1, x));
export const seg = (t: number, a: number, b: number) => cl((t - a) / (b - a));
export const smooth = (x: number) => { const q = cl(x); return q * q * (3 - 2 * q); };

// ---------- fonts ----------
/** Series header, titles, end card: Cormorant Garamond (letterspaced caps). Captions: Manrope. */
export const PLT_HEAD = "'Plt Head', 'Cormorant Garamond', serif";
export const PLT_TEXT = "'Plt Text', 'Manrope', sans-serif";
export const PelitaFonts: React.FC = () => (
  <style>{`
    @font-face {font-family:'Plt Head';src:url('${staticFile('fonts/CormorantGaramond-Var.ttf')}') format('truetype');font-weight:300 700;}
    @font-face {font-family:'Plt Text';src:url('${staticFile('fonts/Manrope-Var.ttf')}') format('truetype');font-weight:200 800;}
  `}</style>
);
const FONTS = ["600 40px 'Plt Head'", "500 40px 'Plt Head'", "600 50px 'Plt Text'", "800 26px 'Plt Text'"];
/** Holds the frame until both PELITA families are loaded. Render <PelitaFonts /> in the same tree. */
export const usePelitaFonts = () => {
  const [handle] = useState(() => delayRender('pelita fonts'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all(FONTS.map((f) => document.fonts.load(f))).then(() => setReady(true)).catch(() => setReady(true));
  }, []);
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);
  return ready;
};

// ---------- flicker ----------
/** Smooth lamp flicker in about −1…1 (sines ≤ 9 Hz + seeded value noise at 6 Hz; never a one-frame blink). */
export const flick = (t: number, seed = 1, amt = 1) => {
  const s = 0.45 * Math.sin(2 * Math.PI * 2.1 * t + seed * 1.3) + 0.3 * Math.sin(2 * Math.PI * 5.3 * t + seed * 2.9) + 0.15 * Math.sin(2 * Math.PI * 8.7 * t + seed * 4.1);
  const k = t * 6 + seed * 3.7; const i = Math.floor(k); const f = k - i; const sm = f * f * (3 - 2 * f);
  const n = lerp(rnd(i * 13.7 + seed * 91.3), rnd((i + 1) * 13.7 + seed * 91.3), sm) * 2 - 1;
  return (s * 0.65 + n * 0.45) * amt;
};

// ---------- the screen (lit backdrop) ----------
/**
 * The warm backlit screen. `light` = glow centre in SCREEN px (use `proj()` to follow a light in the world);
 * `r` = glow radius px; `power` 0 (dark) … 1 (full) … 1.3 (flare); `flicker` amount; `tone` colour set;
 * `ambient` = faint fill so the edges never go pure black; `stretch` = horizontal/vertical ellipse ratio.
 */
export const Screen: React.FC<{
  t: number; light: Pt; r?: number; power?: number; flicker?: number; tone?: Tone; seed?: number; ambient?: number; stretch?: number;
  second?: {at: Pt; r: number; power: number; tone?: Tone};
}> = ({t, light, r, power = 1, flicker = 1, tone = 'amber', seed = 1, ambient = 0.35, stretch = 1.12, second}) => {
  const fr = useFrame();
  const T = TONES[tone];
  const f = flick(t, seed, flicker);
  const R = (r ?? fr.pick(1150, 1050)) * (1 + 0.025 * f);
  const P = Math.max(0, power * (1 + 0.045 * f));
  const grad = (T2: (typeof TONES)[Tone], x: number, y: number, rr: number, ratio: number) =>
    `radial-gradient(ellipse ${(rr * ratio).toFixed(1)}px ${rr.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, ${T2.core} 0%, ${T2.gold} 9%, ${T2.amber} 23%, ${T2.ember} 40%, ${T2.rust} 58%, ${T2.edge} 78%, ${rgba(T2.edge, 0)} 100%)`;
  return (
    <div style={{position: 'absolute', inset: 0, background: T.void, overflow: 'hidden'}}>
      <div style={{position: 'absolute', inset: 0, opacity: cl(ambient * Math.min(1, P + 0.15)),
        background: `radial-gradient(ellipse 85% 62% at 50% 44%, ${T.rust} 0%, ${T.edge} 55%, ${rgba(T.edge, 0)} 100%)`}} />
      <div style={{position: 'absolute', inset: 0, opacity: cl(P), background: grad(T, light[0], light[1], R, stretch)}} />
      {P > 1 && <div style={{position: 'absolute', inset: 0, opacity: cl(P - 1) * 1.5, background: `radial-gradient(circle ${R * 0.35}px at ${light[0]}px ${light[1]}px, ${T.core} 0%, ${rgba(T.gold, 0)} 100%)`}} />}
      {second && second.power > 0.002 && (
        <div style={{position: 'absolute', inset: 0, opacity: cl(second.power), mixBlendMode: 'screen', background: grad(TONES[second.tone ?? tone], second.at[0], second.at[1], second.r, 1.05)}} />
      )}
    </div>
  );
};

/** Edge vignette + the dark floor band the captions sit on (drawn ABOVE the silhouettes). `band` 0 hides the band. */
export const Vignette: React.FC<{strength?: number; band?: number}> = ({strength = 1, band = 1}) => {
  const fr = useFrame();
  const b0 = fr.pick(0.69, 0.72), b1 = fr.pick(0.86, 0.95);
  return (
    <>
      <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', opacity: strength,
        background: `radial-gradient(ellipse 78% 70% at 50% 46%, rgba(0,0,0,0) 55%, rgba(5,2,1,0.55) 82%, rgba(3,1,0,0.92) 100%)`}} />
      {band > 0 && <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', opacity: band,
        background: `linear-gradient(180deg, rgba(4,2,1,0) ${b0 * 100}%, rgba(4,2,1,0.82) ${((b0 + b1) / 2) * 100}%, rgba(3,1,0,0.97) ${b1 * 100}%)`}} />}
    </>
  );
};

const GRAIN = noise(0.85, 2, 7, 256);
/** Film grain (overlay). FULL: re-seeded every 2 frames; LITE: static. */
export const Grain: React.FC<{t: number; amount?: number}> = ({t, amount = 0.16}) => {
  const lite = renderQuality() === 'lite';
  const k = lite ? 0 : Math.floor(t * 30);
  return (
    <div style={{position: 'absolute', inset: -40, pointerEvents: 'none', opacity: amount, mixBlendMode: 'overlay', backgroundImage: GRAIN,
      backgroundSize: '256px 256px', backgroundPosition: `${Math.floor(rnd(k + 1) * 256)}px ${Math.floor(rnd(k + 7) * 256)}px`}} />
  );
};

/** Light wrap: a soft additive glow over everything near a light (screen px). */
export const Bloom: React.FC<{at: Pt; r: number; power?: number; color?: string}> = ({at, r, power = 0.5, color = PLT.gold}) =>
  power <= 0.002 ? null : (
    <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'screen', opacity: cl(power),
      background: `radial-gradient(circle ${r.toFixed(1)}px at ${at[0].toFixed(1)}px ${at[1].toFixed(1)}px, ${rgba(color, 0.9)} 0%, ${rgba(color, 0.35)} 28%, ${rgba(color, 0)} 100%)`}} />
  );

/** Full-frame darkness (dip / dim): 0 = none, 1 = black. */
export const Dark: React.FC<{q: number; color?: string}> = ({q, color = '#030100'}) =>
  q <= 0.002 ? null : <div style={{position: 'absolute', inset: 0, background: color, opacity: cl(q), pointerEvents: 'none'}} />;

// ---------- camera ----------
/** Camera: world point (x, y) lands at the frame centre, zoom s. World origin (0,0) = frame centre at s = 1. */
export type Cam = {x: number; y: number; s: number};
export type CamKey = [number, number, number, number]; // [t, x, y, s]
/** Eased camera through keys (ease-in-out per span) + a tiny handheld float (amp px, ≈0.12 Hz). */
export const camKeys = (keys: CamKey[], float = 3) => (t: number): Cam => {
  let c: Cam = {x: keys[0][1], y: keys[0][2], s: keys[0][3]};
  for (let i = 1; i < keys.length; i++) {
    const [t0] = keys[i - 1]; const [t1, x, y, s] = keys[i];
    const q = ae.ease(t, t0, t1);
    if (t <= t0) break;
    c = {x: lerp(c.x, x, q), y: lerp(c.y, y, q), s: lerp(c.s, s, q)};
  }
  return {x: c.x + wiggle(t, 0.11, float, 3), y: c.y + wiggle(t, 0.09, float * 0.8, 7), s: c.s};
};
/** SVG transform for a parallax layer: p = 1 moves with the camera (main plane), p < 1 = further away, p > 1 = nearer. */
export const layerT = (cam: Cam, p: number, W: number, H: number) =>
  `translate(${(W / 2).toFixed(1)} ${(H / 2).toFixed(1)}) scale(${(1 + (cam.s - 1) * p).toFixed(4)}) translate(${(-cam.x * p).toFixed(2)} ${(-cam.y * p).toFixed(2)})`;
/** Screen position of a world point seen through a layer with parallax p. */
export const proj = (cam: Cam, p: number, W: number, H: number, pt: Pt): Pt => {
  const k = 1 + (cam.s - 1) * p;
  return [W / 2 + (pt[0] - cam.x * p) * k, H / 2 + (pt[1] - cam.y * p) * k];
};
export const scaleAt = (cam: Cam, p: number) => 1 + (cam.s - 1) * p;
export const Layer: React.FC<{cam: Cam; p?: number; children: React.ReactNode; opacity?: number; color?: string}> = ({cam, p = 1, children, opacity, color}) => {
  const fr = useFrame();
  return <g transform={layerT(cam, p, fr.W, fr.H)} opacity={opacity} style={color ? {color} : undefined}>{children}</g>;
};
/** Full-frame SVG for a scene's silhouettes (put <Layer>s inside). */
export const Stage: React.FC<{children: React.ReactNode; color?: string}> = ({children, color = PLT.ink}) => {
  const fr = useFrame();
  return (
    <svg width={fr.W} height={fr.H} viewBox={`0 0 ${fr.W} ${fr.H}`} style={{position: 'absolute', left: 0, top: 0, color, overflow: 'hidden'}}>
      <PelitaDefs />
      {children}
    </svg>
  );
};

/** Gradients shared by flames / orbs / seams (identical in every svg, so duplicate ids are harmless). */
export const PelitaDefs: React.FC = () => (
  <defs>
    <radialGradient id="plt-flame" cx="50%" cy="78%" r="62%" fx="50%" fy="88%">
      <stop offset="0%" stopColor="#FFFDF2" />
      <stop offset="28%" stopColor="#FFE9A8" />
      <stop offset="58%" stopColor="#FFB547" />
      <stop offset="84%" stopColor="#EC7420" stopOpacity="0.92" />
      <stop offset="100%" stopColor="#C2410F" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="plt-core" cx="50%" cy="70%" r="60%">
      <stop offset="0%" stopColor="#FFFFFF" />
      <stop offset="60%" stopColor="#FFF4D2" />
      <stop offset="100%" stopColor="#FFE3A0" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="plt-halo">
      <stop offset="0%" stopColor="#FFE2A2" stopOpacity="0.85" />
      <stop offset="22%" stopColor="#F9B458" stopOpacity="0.42" />
      <stop offset="55%" stopColor="#D8762A" stopOpacity="0.13" />
      <stop offset="100%" stopColor="#B4561A" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="plt-orb">
      <stop offset="0%" stopColor="#FFFFFF" />
      <stop offset="25%" stopColor="#FFF0B8" />
      <stop offset="52%" stopColor="#FFB040" stopOpacity="0.95" />
      <stop offset="78%" stopColor="#F0661A" stopOpacity="0.55" />
      <stop offset="100%" stopColor="#C2410F" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="plt-glint">
      <stop offset="0%" stopColor="#FFF4CC" />
      <stop offset="45%" stopColor="#F3B74F" stopOpacity="0.9" />
      <stop offset="100%" stopColor="#D9822B" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="plt-seam-v" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0%" stopColor="#FFD58A" stopOpacity="0" />
      <stop offset="50%" stopColor="#FFF0C8" />
      <stop offset="100%" stopColor="#FFD58A" stopOpacity="0" />
    </linearGradient>
    <linearGradient id="plt-seam-h" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stopColor="#FFD58A" stopOpacity="0" />
      <stop offset="50%" stopColor="#FFF0C8" />
      <stop offset="100%" stopColor="#FFD58A" stopOpacity="0" />
    </linearGradient>
    <linearGradient id="plt-spill" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stopColor="#FFCF7A" stopOpacity="0.75" />
      <stop offset="100%" stopColor="#E08A2E" stopOpacity="0" />
    </linearGradient>
    <radialGradient id="plt-pool">
      <stop offset="0%" stopColor="#FFD283" stopOpacity="0.95" />
      <stop offset="30%" stopColor="#EE9A3F" stopOpacity="0.6" />
      <stop offset="65%" stopColor="#A9491A" stopOpacity="0.22" />
      <stop offset="100%" stopColor="#5A220C" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="plt-beam" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stopColor="#FFE4A8" stopOpacity="0.5" />
      <stop offset="100%" stopColor="#E3953E" stopOpacity="0" />
    </linearGradient>
    <linearGradient id="plt-moonbeam" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stopColor="#C9D3DE" stopOpacity="0.5" />
      <stop offset="100%" stopColor="#7F8FA6" stopOpacity="0" />
    </linearGradient>
    <filter id="plt-soft6" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6" /></filter>
    <filter id="plt-soft14" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14" /></filter>
  </defs>
);

// ---------- light sources ----------
const teardrop = (w: number, h: number, sway: number) => {
  // base at (0,0), tip at (sway, -h); w = half width
  return `M 0 0 C ${0.62 * w} 0 ${0.78 * w} ${-0.36 * h} ${0.3 * w + sway * 0.38} ${-0.68 * h} Q ${0.1 * w + sway * 0.8} ${-0.9 * h} ${sway} ${-h} ` +
    `Q ${-0.1 * w + sway * 0.78} ${-0.88 * h} ${-0.3 * w + sway * 0.38} ${-0.66 * h} C ${-0.78 * w} ${-0.34 * h} ${-0.62 * w} 0 0 0 Z`;
};

/**
 * A flame (pelita / candle). (x, y) = wick top. `still` 0..1 freezes the flicker (the eerie "api tegak" beat);
 * `out` 0..1 shrinks it to an ember and dies; `lean` = wind lean in px of tip; `halo` multiplies the halo.
 */
export const Flame: React.FC<{x: number; y: number; s?: number; t: number; seed?: number; still?: number; out?: number; lean?: number; halo?: number}> = ({
  x, y, s = 1, t, seed = 1, still = 0, out = 0, lean = 0, halo = 1,
}) => {
  const mv = 1 - cl(still);
  const f1 = flick(t, seed, 1) * mv, f2 = flick(t * 1.3 + 4, seed + 2, 1) * mv, f3 = Math.sin(t * 2 * Math.PI * 3.1 + seed) * mv;
  const life = 1 - smooth(out);
  if (life <= 0.002) return null;
  const h = 46 * (1 + 0.13 * f1) * (0.25 + 0.75 * life), w = 9.5 * (1 + 0.07 * f2) * (0.5 + 0.5 * life);
  const sway = (3.2 * f3 + 2 * f2) + lean;
  const H = 1 + 0.06 * f1;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle cx={sway * 0.3} cy={-h * 0.45} r={150 * H * halo * life} fill="url(#plt-halo)" opacity={0.85} />
      <path d={teardrop(w * 1.18, h * 1.08, sway * 1.1)} fill="#E8701E" opacity={0.35 * life} />
      <path d={teardrop(w, h, sway)} fill="url(#plt-flame)" />
      <path d={teardrop(w * 0.48, h * 0.5, sway * 0.4)} transform={`translate(0 ${-h * 0.04})`} fill="url(#plt-core)" />
      <ellipse cx={0} cy={-2.5} rx={w * 0.42} ry={3.2} fill="#6E8BD6" opacity={0.45 * life} />
      <rect x={-1.2} y={-5} width={2.4} height={7} fill="#160805" />
    </g>
  );
};

/** Rising smoke wisps (after a flame dies, from a wick, incense). q 0→1 = amount; drawn in a pale ash at low alpha. */
export const Smoke: React.FC<{x: number; y: number; t: number; q: number; s?: number; seed?: number; color?: string}> = ({x, y, t, q, s = 1, seed = 2, color = PLT.ash}) => {
  if (q <= 0.002) return null;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={cl(q)}>
      {[0, 1, 2].map((i) => {
        const ph = t * 0.6 + i * 0.37 + seed;
        const pts: Pt[] = [];
        for (let k = 0; k <= 10; k++) {
          const yy = -k * 22;
          pts.push([Math.sin(ph * 2.1 + k * 0.55 + i) * (4 + k * 2.4), yy]);
        }
        const d = pts.map((p, k) => `${k ? 'L' : 'M'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
        return <path key={i} d={d} fill="none" stroke={color} strokeWidth={3 + i * 2} strokeLinecap="round" opacity={0.22 - i * 0.05} />;
      })}
    </g>
  );
};

/** Pelita: a small tin oil lamp (bottle body, wick tube) with its flame. (x, y) = base on the floor/shelf.
 *  `out` 0..1 kills the flame (smoke rises after it); to LIGHT it, run `out` from 1 to 0 with `smoke={false}`. */
export const Pelita: React.FC<{x: number; y: number; s?: number; t: number; seed?: number; still?: number; out?: number; lean?: number; halo?: number; c?: string; smoke?: boolean}> = ({
  x, y, s = 1, t, seed = 1, still, out = 0, lean, halo, c = 'currentColor', smoke = true,
}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path fill={c} d="M -30 0 L 30 0 L 28 -6 Q 27 -30 20 -44 Q 14 -52 9 -54 L 9 -62 L -9 -62 L -9 -54 Q -14 -52 -20 -44 Q -27 -30 -28 -6 Z M -5 -62 L 5 -62 L 4 -78 L -4 -78 Z M 28 -30 Q 46 -30 46 -16 Q 46 -6 32 -8 L 32 -14 Q 40 -14 40 -18 Q 40 -24 28 -24 Z" />
    <Flame x={0} y={-78} t={t} seed={seed} still={still} out={out} lean={lean} halo={halo} />
    {smoke && <Smoke x={0} y={-82} t={t} q={seg(out, 0.6, 0.9)} />}
  </g>
);

/** Candle on a small saucer. (x, y) = saucer base. */
export const Candle: React.FC<{x: number; y: number; s?: number; t: number; seed?: number; still?: number; out?: number; lean?: number; h?: number; c?: string}> = ({
  x, y, s = 1, t, seed = 2, still, out = 0, lean, h = 70, c = 'currentColor',
}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path fill={c} d={`M -36 0 L 36 0 Q 34 -8 22 -10 L -22 -10 Q -34 -8 -36 0 Z M -13 -10 L -13 ${-h} Q -8 ${-h - 4} -2 ${-h - 2} L 2 ${-h - 2} Q 8 ${-h - 3} 13 ${-h} L 13 -10 Z M 13 ${-h + 6} Q 18 ${-h + 18} 15 ${-h + 30} L 13 ${-h + 30} Z`} />
    <Flame x={0} y={-h - 2} s={0.9} t={t} seed={seed} still={still} out={out} lean={lean} />
    <Smoke x={0} y={-h - 6} t={t} q={seg(out, 0.6, 0.9)} />
  </g>
);

/** Floating fire (banaspati-like): core + licking tongues + sparks + huge halo. r = core radius; heat 0..1.3. */
export const FireOrb: React.FC<{x: number; y: number; r: number; t: number; seed?: number; heat?: number}> = ({x, y, r, t, seed = 3, heat = 1}) => {
  const f = flick(t, seed, 1);
  const N = 9;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r * 7.5 * (1 + 0.05 * f)} fill="url(#plt-halo)" opacity={0.95 * cl(heat)} />
      <circle r={r * 3.2} fill="url(#plt-halo)" opacity={0.9 * cl(heat)} />
      {Array.from({length: N}, (_, i) => {
        const a = -90 + (i - (N - 1) / 2) * 17 + Math.sin(t * 2.3 + i * 1.7 + seed) * 7;
        const len = r * (1.3 + 0.9 * rnd(i + seed * 7) + 0.35 * flick(t * 1.2, seed + i, 1)) * (i % 2 ? 0.8 : 1);
        const w = r * (0.42 + 0.12 * rnd(i * 3 + seed));
        return <path key={i} d={teardrop(w, len + r * 0.6, Math.sin(t * 3.1 + i) * r * 0.25)} transform={`rotate(${a + 90}) translate(0 ${r * 0.35})`} fill="url(#plt-flame)" opacity={0.9} />;
      })}
      <circle r={r * 1.18 * (1 + 0.04 * f)} fill="url(#plt-orb)" />
      <circle r={r * 0.62} fill="url(#plt-core)" />
      <Embers x={0} y={-r * 0.4} t={t} n={14} spread={r * 1.2} rise={r * 7} seed={seed} size={Math.max(1.6, r * 0.09)} />
    </g>
  );
};

/** Rising sparks/embers from a point (loops every `period` s per particle, deterministic). */
export const Embers: React.FC<{x: number; y: number; t: number; n?: number; spread?: number; rise?: number; seed?: number; size?: number; period?: number; q?: number}> = ({
  x, y, t, n = 10, spread = 40, rise = 260, seed = 1, size = 2.4, period = 1.8, q = 1,
}) => (
  <g transform={`translate(${x} ${y})`} opacity={cl(q)}>
    {Array.from({length: n}, (_, i) => {
      const off = rnd(i * 5.3 + seed) * period;
      const k = ((t + off) % period) / period;
      const px = (rnd(i * 2.1 + seed) - 0.5) * spread + Math.sin((t + off) * 3 + i) * 10 * k;
      const py = -k * rise * (0.6 + 0.4 * rnd(i + seed * 3));
      const a = Math.sin(Math.PI * k) * (0.5 + 0.5 * rnd(i * 9 + seed));
      return <circle key={i} cx={px} cy={py} r={size * (1 - 0.5 * k)} fill={i % 3 ? '#FFC867' : '#FFF1C0'} opacity={a} />;
    })}
  </g>
);

/** Dust motes drifting in the light (box in local coords). Brightest near `light` (same coords). */
export const Motes: React.FC<{t: number; box: [number, number, number, number]; n?: number; light?: Pt; reach?: number; seed?: number; still?: number; color?: string}> = ({
  t, box, n = 26, light, reach = 600, seed = 4, still = 0, color = '#FFE7B4',
}) => {
  const [x0, y0, x1, y1] = box;
  const mv = 1 - cl(still);
  return (
    <g>
      {Array.from({length: n}, (_, i) => {
        const bx = x0 + rnd(i * 3.7 + seed) * (x1 - x0), by = y0 + rnd(i * 7.1 + seed) * (y1 - y0);
        const px = bx + wiggle(t * mv + i, 0.07, 26, i + seed), py = by + wiggle(t * mv + i * 2, 0.05, 30, i * 3 + seed) - ((t * mv * 6 + i * 13) % 40);
        const d = light ? Math.hypot(px - light[0], py - light[1]) : 0;
        const a = (light ? cl(1 - d / reach) : 0.6) * (0.35 + 0.5 * rnd(i * 11 + seed));
        if (a < 0.02) return null;
        return <circle key={i} cx={px} cy={py} r={1.2 + 1.8 * rnd(i * 13 + seed)} fill={color} opacity={a} />;
      })}
    </g>
  );
};

/** Horizontal haze bands drifting slowly (HTML, screen px). y values as fractions of H. */
export const Mist: React.FC<{t: number; bands?: Array<{y: number; h: number; a: number; speed?: number}>; color?: string; q?: number}> = ({
  t, bands = [{y: 0.52, h: 0.1, a: 0.35, speed: 9}, {y: 0.62, h: 0.08, a: 0.28, speed: -6}, {y: 0.44, h: 0.06, a: 0.18, speed: 4}], color = '#E8A35A', q = 1,
}) => {
  const fr = useFrame();
  return (
    <>
      {bands.map((b, i) => {
        const dx = ((t * (b.speed ?? 6)) % fr.W);
        return (
          <div key={i} style={{position: 'absolute', left: -fr.W * 0.5 + dx * 0.2, top: fr.H * b.y - (fr.H * b.h) / 2, width: fr.W * 2, height: fr.H * b.h, pointerEvents: 'none',
            opacity: b.a * q, background: `radial-gradient(ellipse 50% 50% at ${50 + Math.sin(t * 0.05 + i) * 8}% 50%, ${rgba(color, 0.9)} 0%, ${rgba(color, 0.35)} 45%, ${rgba(color, 0)} 100%)`}} />
        );
      })}
    </>
  );
};

/** A soft light wedge (door/window spill) from a top edge [x0..x1] at y0 spreading to [x2..x3] at y1. */
export const Beam: React.FC<{x0: number; x1: number; y0: number; x2: number; x3: number; y1: number; q?: number; cool?: boolean}> = ({x0, x1, y0, x2, x3, y1, q = 1, cool}) =>
  q <= 0.002 ? null : <path d={`M ${x0} ${y0} L ${x1} ${y0} L ${x3} ${y1} L ${x2} ${y1} Z`} fill={cool ? 'url(#plt-moonbeam)' : 'url(#plt-beam)'} opacity={cl(q)} />;

/** Eye glints in the dark (a pair or one in profile). q 0..1 opens them. */
export const Glint: React.FC<{x: number; y: number; q: number; gap?: number; r?: number; pair?: boolean; color?: string}> = ({x, y, q, gap = 26, r = 7, pair = true, color}) =>
  q <= 0.01 ? null : (
    <g transform={`translate(${x} ${y})`} opacity={cl(q)}>
      {(pair ? [-gap / 2, gap / 2] : [0]).map((dx, i) => (
        <g key={i} transform={`translate(${dx} 0)`}>
          <ellipse rx={r * 2.6} ry={r * 2.2 * q} fill="url(#plt-glint)" opacity={0.6} />
          <ellipse rx={r} ry={r * 0.72 * q} fill={color ?? '#FFE6A6'} />
        </g>
      ))}
    </g>
  );

/** A pool of light on the ground (soft radial falloff) — the lit road under a fire, the floor under a lamp. */
export const Pool: React.FC<{x: number; y: number; rx: number; ry: number; q?: number}> = ({x, y, rx, ry, q = 1}) =>
  q <= 0.002 ? null : <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="url(#plt-pool)" opacity={cl(q)} />;

// ---------- shadows ----------
/**
 * The signature: a silhouette projected huge on the wall behind it. Children are drawn again scaled by `k` about the
 * light point (world coords of the same layer), so the shadow breathes and swings with the flame. `clipY` cuts it at
 * the floor line. `kx` = horizontal scale (default k; smaller keeps a low lamp's shadows tall and near). FULL: soft edge
 * (blur); LITE: a crisp core + a 3.5 % larger penumbra copy (no filters).
 */
export const WallShadow: React.FC<{light: Pt; k?: number; kx?: number; dy?: number; opacity?: number; color?: string; clipY?: number; uid: string; soft?: boolean; children: React.ReactNode}> = ({
  light, k = 2.2, kx, dy = 0, opacity = 0.62, color = PLT.shadow, clipY, uid, soft = true, children,
}) => {
  const lite = renderQuality() === 'lite';
  const kh = (kx ?? k) / k;
  const tf = (kk: number) => `translate(${light[0].toFixed(1)} ${(light[1] + dy).toFixed(1)}) scale(${(kk * kh).toFixed(4)} ${kk.toFixed(4)}) translate(${(-light[0]).toFixed(1)} ${(-light[1]).toFixed(1)})`;
  return (
    <g style={{color}} clipPath={clipY !== undefined ? `url(#${uid}-clip)` : undefined}>
      {clipY !== undefined && <clipPath id={`${uid}-clip`}><rect x={-20000} y={-20000} width={40000} height={20000 + clipY} /></clipPath>}
      {lite || !soft ? (
        <>
          <g transform={tf(k * 1.035)} opacity={opacity * 0.45}>{children}</g>
          <g transform={tf(k)} opacity={opacity * 0.72}>{children}</g>
        </>
      ) : (
        <g transform={tf(k)} opacity={opacity} filter="url(#plt-soft6)">{children}</g>
      )}
    </g>
  );
};

/**
 * Long shadow on a lit ground, cast toward the viewer by a light BEHIND the figure: the figure flipped about its foot
 * line, stretched `len` times and skewed away from the light. `foot` = (x, groundY) world.
 */
export const LongShadow: React.FC<{foot: Pt; light: Pt; len?: number; opacity?: number; uid: string; children: React.ReactNode; color?: string}> = ({
  foot, light, len = 1.6, opacity = 0.8, uid, children, color = PLT.ink,
}) => {
  const ang = Math.max(-62, Math.min(62, Math.atan2(foot[0] - light[0], Math.max(60, Math.abs(light[1] - foot[1]) + 120)) * 57.3 * 1.4));
  return (
    <g style={{color}} opacity={opacity} clipPath={`url(#${uid}-ls)`}>
      <clipPath id={`${uid}-ls`}><rect x={-20000} y={foot[1]} width={40000} height={20000} /></clipPath>
      <g transform={`translate(${foot[0]} ${foot[1]}) skewX(${-ang}) scale(1 ${-len}) translate(${-foot[0]} ${-foot[1]})`}>{children}</g>
    </g>
  );
};

// ---------- sequencing ----------
export type Shot = {from: number; to: number; render: (t: number) => React.ReactNode; in?: 'cut' | 'dissolve' | 'black'; dur?: number};
/**
 * Plays shots on the global clock. `in` = how a shot arrives: 'cut' (hard), 'dissolve' (cross-fade over `dur`, the
 * previous shot keeps rendering underneath) or 'black' (dip through black: previous fades out, this fades in).
 * Shots render with the GLOBAL time so beats stay pinned to words.
 */
export const Scenes: React.FC<{t: number; shots: Shot[]}> = ({t, shots}) => {
  const out: React.ReactNode[] = [];
  shots.forEach((s, i) => {
    const d = s.dur ?? (s.in === 'black' ? 0.5 : 0.6);
    const next = shots[i + 1];
    const nd = next ? (next.dur ?? (next.in === 'black' ? 0.5 : 0.6)) : 0;
    const startVis = s.in === 'dissolve' ? s.from - 0.0001 : s.from;
    const endVis = next && next.in === 'dissolve' ? s.to + nd : s.to;
    if (t < startVis || t >= endVis) return;
    let op = 1;
    if (s.in === 'dissolve') op = Math.min(op, ae.ease(t, s.from, s.from + d));
    if (s.in === 'black') op = Math.min(op, ae.ease(t, s.from, s.from + d));
    if (next && next.in === 'black') op = Math.min(op, 1 - ae.ease(t, s.to - nd, s.to));
    out.push(<div key={i} style={{position: 'absolute', inset: 0, opacity: op}}>{s.render(t)}</div>);
  });
  return <div style={{position: 'absolute', inset: 0, background: '#030100'}}>{out}</div>;
};

// ---------- text ----------
/** Series header, centred top: letterspaced serif caps "JUDUL · BAGIAN 1 DARI 3" between two hairlines. */
export const SeriesHeader: React.FC<{title: string; part?: number; of?: number; t: number; inAt?: number; outAt?: number; opacity?: number; top?: number}> = ({
  title, part, of, t, inAt = 0, outAt = 1e9, opacity = 0.78, top,
}) => {
  const fr = useFrame();
  const q = ae.ease(t, inAt, inAt + 0.8) * (1 - ae.ease(t, outAt, outAt + 0.6));
  if (q <= 0.002) return null;
  const txt = `${title}${part ? ` · BAGIAN ${part}${of ? ` DARI ${of}` : ''}` : ''}`.toUpperCase();
  return (
    <div style={{position: 'absolute', left: 0, right: 0, top: top ?? fr.pick(118, 56), display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 22, opacity: q * opacity}}>
      <div style={{width: fr.pick(70, 120), height: 1.5, background: `linear-gradient(90deg, ${rgba(PLT.cream, 0)}, ${rgba(PLT.cream, 0.7)})`}} />
      <div style={{fontFamily: PLT_HEAD, fontWeight: 600, fontSize: fr.pick(29, 27), letterSpacing: '0.34em', color: PLT.cream, whiteSpace: 'nowrap', paddingLeft: '0.34em',
        textShadow: '0 2px 14px rgba(0,0,0,0.7)'}}>{txt}</div>
      <div style={{width: fr.pick(70, 120), height: 1.5, background: `linear-gradient(90deg, ${rgba(PLT.cream, 0.7)}, ${rgba(PLT.cream, 0)})`}} />
    </div>
  );
};

/** A dialogue span: words spoken between `from` and `to` (s) are a line of `who` (speaker label above, amber text). */
export type Dialog = {from: number; to: number; who: string};
/**
 * Caption pages for PELITA: never across a sentence end or a dialogue edge; up to `maxWords` / `maxChars` (two calm
 * lines). Narration pages and dialogue pages alternate cleanly.
 */
export const pelitaPages = (ws: Word[], dialogs: Dialog[] = [], maxWords = 7, maxChars = 40) => {
  const who = (w: Word) => dialogs.find((d) => w.start >= d.from - 0.06 && w.start < d.to)?.who ?? '';
  const runs: Word[][] = [];
  ws.forEach((w, i) => {
    if (i === 0 || who(w) !== who(ws[i - 1])) runs.push([]);
    runs[runs.length - 1].push(w);
  });
  const pages = runs.flatMap((r) => buildPages(r, maxWords, maxChars, 0.6));
  pages.sort((a, b) => a.start - b.start);
  pages.forEach((p, i) => {
    const next = pages[i + 1];
    p.end = Math.min(next ? next.start : Infinity, p.end + 0.7);
  });
  return pages.map((p) => ({...p, who: who(p.words[0])}));
};
export type PelitaPage = CaptionPage & {who: string};

/**
 * Caption: clean white sans centred low on the dark floor band; already-spoken words full white, the rest at 45 %.
 * A dialogue page gets its speaker label in small amber caps above and an amber line. Portrait top 1515 / 52 px /
 * max 900; landscape bottom band (top H − 214) / 46 px / max 1320.
 */
export const Caption: React.FC<{t: number; pages: PelitaPage[]; y?: number; size?: number; width?: number; hidden?: Array<[number, number]>}> = ({
  t, pages, y, size, width, hidden = [],
}) => {
  const fr = useFrame();
  if (hidden.some(([a, b]) => t >= a && t < b)) return null;
  const pg = pages.find((p) => t >= p.start - 0.1 && t < p.end);
  if (!pg) return null;
  const q = ae.out(t, pg.start - 0.1, pg.start + 0.25) * (1 - ae.ease(t, pg.end - 0.12, pg.end));
  const dlg = !!pg.who;
  const fs = size ?? fr.pick(52, 46);
  return (
    <div style={{position: 'absolute', left: fr.pick(70, 110), right: fr.pick(70, 110), top: y ?? fr.pick(1515, fr.H - 214), display: 'flex', flexDirection: 'column',
      alignItems: 'center', opacity: q, transform: `translateY(${(1 - q) * 10}px)`}}>
      {dlg && (
        <div style={{fontFamily: PLT_TEXT, fontWeight: 800, fontSize: fr.pick(24, 22), letterSpacing: '0.3em', paddingLeft: '0.3em', color: PLT.label, marginBottom: 12,
          textShadow: '0 2px 10px rgba(0,0,0,0.9)'}}>{pg.who.toUpperCase()}</div>
      )}
      <div style={{fontFamily: PLT_TEXT, fontWeight: 600, fontSize: fs, lineHeight: 1.28, textAlign: 'center', maxWidth: width ?? fr.pick(900, 1320),
        color: dlg ? PLT.dialog : PLT.cream, textShadow: '0 2px 3px rgba(0,0,0,0.85), 0 0 22px rgba(0,0,0,0.75)'}}>
        {pg.words.map((w, i) => {
          const on = t >= w.start - 0.05;
          return (
            <React.Fragment key={i}>
              <span style={{opacity: on ? 1 : 0.42}}>{display(w.word)}</span>
              {i < pg.words.length - 1 ? ' ' : ''}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

/** Opening title card (optional): big serif title + small "BAGIAN n" over black or over the screen. */
export const TitleCard: React.FC<{t: number; title: string; sub?: string; inAt: number; outAt: number}> = ({t, title, sub, inAt, outAt}) => {
  const fr = useFrame();
  const q = ae.ease(t, inAt, inAt + 0.9) * (1 - ae.ease(t, outAt, outAt + 0.7));
  if (q <= 0.002) return null;
  return (
    <div style={{position: 'absolute', left: 0, right: 0, top: fr.pick(760, 380), textAlign: 'center', opacity: q}}>
      <div style={{fontFamily: PLT_HEAD, fontWeight: 600, fontSize: fr.pick(104, 112), color: PLT.cream, letterSpacing: '0.04em', transform: `scale(${0.97 + 0.03 * q})`,
        textShadow: '0 4px 30px rgba(0,0,0,0.85)'}}>{title}</div>
      {sub && <div style={{fontFamily: PLT_HEAD, fontWeight: 600, fontSize: fr.pick(30, 30), letterSpacing: '0.34em', color: PLT.label, marginTop: 14}}>{sub.toUpperCase()}</div>}
    </div>
  );
};

/**
 * End card: "Bersambung" + the next part's title ("Bagian 2: …"), over black with a last ember. `inAt` = when it
 * starts (the scene before should go dark: a flame dying is the classic lead-in). Optional fiction disclaimer.
 */
export const EndCard: React.FC<{t: number; inAt: number; next?: string; series?: string; disclaimer?: string}> = ({t, inAt, next, series, disclaimer}) => {
  const fr = useFrame();
  const q = ae.ease(t, inAt, inAt + 0.3);
  if (q <= 0.002) return null;
  const q2 = ae.ease(t, inAt + 0.08, inAt + 0.45);
  const q3 = ae.ease(t, inAt + 0.3, inAt + 0.7);
  const ex = fr.W / 2, ey = fr.pick(1100, 690);
  return (
    <div style={{position: 'absolute', inset: 0, background: '#040100', opacity: q}}>
      <div style={{position: 'absolute', inset: 0, background: `radial-gradient(ellipse ${fr.pick(620, 900)}px ${fr.pick(520, 420)}px at 50% ${fr.pick(52, 52)}%, rgba(110,44,14,0.42) 0%, rgba(40,14,5,0.2) 50%, rgba(4,1,0,0) 100%)`}} />
      {series && <div style={{position: 'absolute', top: fr.pick(118, 56), left: 0, right: 0, textAlign: 'center', fontFamily: PLT_HEAD, fontWeight: 600, fontSize: fr.pick(29, 27),
        letterSpacing: '0.34em', paddingLeft: '0.34em', color: PLT.cream, opacity: 0.6}}>{series.toUpperCase()}</div>}
      <div style={{position: 'absolute', left: 0, right: 0, top: fr.pick(800, 380), textAlign: 'center', fontFamily: PLT_HEAD, fontWeight: 500, fontSize: fr.pick(118, 128),
        color: PLT.cream, letterSpacing: '0.02em', opacity: q2, transform: `translateY(${(1 - q2) * 12}px)`, textShadow: '0 0 40px rgba(233,164,78,0.25)'}}>Bersambung</div>
      {next && <div style={{position: 'absolute', left: 0, right: 0, top: fr.pick(960, 548), textAlign: 'center', fontFamily: PLT_HEAD, fontWeight: 600, fontSize: fr.pick(36, 36),
        letterSpacing: '0.18em', paddingLeft: '0.18em', color: PLT.label, opacity: q3}}>{next}</div>}
      <svg width={fr.W} height={fr.H} style={{position: 'absolute', inset: 0}}>
        <PelitaDefs />
        <Embers x={ex} y={ey + fr.pick(160, 110)} t={t} n={9} spread={120} rise={fr.pick(420, 300)} seed={5} size={2.2} period={2.6} q={q2 * 0.8} />
      </svg>
      {disclaimer && <div style={{position: 'absolute', left: 0, right: 0, top: fr.pick(1640, 960), textAlign: 'center', fontFamily: PLT_TEXT, fontWeight: 500, fontSize: fr.pick(24, 22),
        letterSpacing: '0.12em', color: PLT.dim, opacity: q3 * 0.8}}>{disclaimer}</div>}
    </div>
  );
};

/** Small fiction disclaimer line ("Cerita fiksi. Nama dan tempat hanya rekaan."), e.g. under the opening. */
export const Disclaimer: React.FC<{t: number; inAt: number; outAt: number; text?: string; top?: number}> = ({t, inAt, outAt, text = 'Cerita fiksi · nama dan tempat hanya rekaan', top}) => {
  const fr = useFrame();
  const q = ae.ease(t, inAt, inAt + 0.6) * (1 - ae.ease(t, outAt, outAt + 0.6));
  if (q <= 0.002) return null;
  return <div style={{position: 'absolute', left: 0, right: 0, top: top ?? fr.pick(176, 104), textAlign: 'center', fontFamily: PLT_TEXT, fontWeight: 500, fontSize: fr.pick(22, 20),
    letterSpacing: '0.14em', color: PLT.dim, opacity: q * 0.85}}>{text}</div>;
};
