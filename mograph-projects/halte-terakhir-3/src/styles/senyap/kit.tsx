import React, {createContext, useContext, useEffect, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, staticFile} from 'remotion';
import {CaptionPage} from '../../components/WordCaptions';
import {display, noise, pageAt, renderQuality, spline, useFrame} from '../shared';
import {ae, lerp, wiggle} from '../motion';

// SENYAP kit (v2.1) — cold moonlit silhouette horror.
// A flat vector night: blue-grey moonlit world (sky gradient, soft moon, layered hills/city, rolling mist bands) against
// WARM practical light (street lamp, bus cabin, desk lamp, door seam) that makes pure-black, faceless silhouettes pop.
// Minimal and slow: long holds, slow push-ins/pans with depth parallax, few cuts, dissolves to black.
// Signature moves: eyes that switch on (two white dots), a reflection in glass that disagrees with the room, a light that
// dies (flicker → off), mist rolling across, a warm close-up of a hand at the climax.
// Everything is a pure function of time t (seconds); randomness is seeded (`hash`).
//
// Build a film from `Shot`s (one camera each: `keys` [t, x, y, s], absolute seconds) holding `Layer z={depth}` children:
// z 0 = sky (never moves), 0.2 = far hills/skyline, 0.6 = mid, 1 = the subject plane, 1.3+ = foreground. The sets in
// `./sets` already return their layers; put characters (`Siluet` from `./figure`) into the set's `children` slot.
// Screen layer (outside the shots): `SeriesHeader`, `SenyapCaption`, `TimeMark`, `Bersambung`, `Grain`, `Vignette`.

export type Pt = [number, number];

// ---------------------------------------------------------------- palette + type
export const SEN = {
  ink: '#05070A', // silhouette black
  inkSoft: '#0B0E13', // bus body, furniture in the dark
  night0: '#0B0F16', night1: '#151C27', night2: '#243041', night3: '#3B495B', horizon: '#6E7D8F', haze: '#A3AEBB',
  moon: '#EEF1EC', moonGlow: '#C8D3DE',
  mist: '#AEB9C5',
  hill1: '#56657A', hill2: '#3A4759', hill3: '#252F3D', hill4: '#151B24',
  warm: '#F2B35E', warmCore: '#FFE7B6', warmDeep: '#B8692D', amber: '#7A5433', amberDark: '#3B2817',
  cold: '#8EA2B8', coldWall: '#2A3443', coldDeep: '#1A222D',
  red: '#D2432F',
  eye: '#F6F8FA',
  ghost: '#CFDAE5',
  text: '#ECE6D8', textDim: '#A39C8D', label: '#CDB98F', hair: '#C8BEA9',
};
export const TITLE = "'Sny Title', 'Sny Text', serif"; // IM Fell English — titles, header, Bersambung
export const TEXT = "'Sny Text', serif"; // Cormorant Garamond — captions, labels

/** @font-face for the look's two families (render once, next to <StyleFonts />). */
export const SenyapFonts: React.FC = () => (
  <style>{`
    @font-face {font-family:'Sny Title';src:url('${staticFile('fonts/IMFellEnglish-Regular.ttf')}') format('truetype');font-weight:400;}
    @font-face {font-family:'Sny Text';src:url('${staticFile('fonts/CormorantGaramond-Var.ttf')}') format('truetype');font-weight:300 700;}
  `}</style>
);
const FONTS = ["400 60px 'Sny Title'", "500 60px 'Sny Text'", "600 60px 'Sny Text'", "italic 500 60px 'Sny Text'"];
/** Holds the frame until both families are loaded (render <SenyapFonts /> in the same tree). */
export const useSenyapFonts = () => {
  const [handle] = useState(() => delayRender('senyap fonts'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const go = () => Promise.all(FONTS.map((f) => document.fonts.load(f))).then(() => setReady(true)).catch(() => setReady(true));
    const id = setTimeout(go, 0);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);
  return ready;
};

// ---------------------------------------------------------------- small maths
export const cl = (x: number) => Math.max(0, Math.min(1, x));
export const seg = (t: number, a: number, b: number) => cl((t - a) / (b - a));
export const smooth = (x: number) => { const k = cl(x); return k * k * (3 - 2 * k); };
export const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const hx = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** '#rrggbb' + alpha → rgba() */
export const rgba = (h: string, a: number) => { const [r, g, b] = hx(h); return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`; };
/** mix two hex colours (k 0 → a, 1 → b) */
export const mixHex = (a: string, b: string, k: number) => {
  const A = hx(a), B = hx(b), q = cl(k);
  return '#' + A.map((v, i) => Math.round(lerp(v, B[i], q)).toString(16).padStart(2, '0')).join('');
};
export const closedPath = (pts: Pt[]) => spline(pts, true) + ' Z';
export const openPath = (pts: Pt[]) => spline(pts, false);
export const polyD = (pts: Pt[]) => 'M ' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L ') + ' Z';
export const lite = () => renderQuality() === 'lite';

// ---------------------------------------------------------------- lights: levels, flicker, death
/**
 * A practical light's level at time t (≈ 0..1.1). `flicker` windows make it stutter (deterministic; every state lasts
 * ≥ 0.075 s = 4.5 frames, so no single-frame blinks), `off` kills it (a short last flare, then a 0.25 s fade, like a
 * tube giving up), `on` brings it back with two stutters. `hum` = slow breathing amount.
 */
export type LampEv = {flicker?: Array<[number, number]>; off?: number; on?: number; base?: number; hum?: number; seed?: number};
export const lampLevel = (t: number, ev: LampEv = {}) => {
  const seed = ev.seed ?? 1;
  let v = (ev.base ?? 1) * (1 + (ev.hum ?? 0.025) * Math.sin(t * Math.PI * 2 * 0.37 + seed));
  for (const [a, b] of ev.flicker ?? []) {
    if (t < a || t >= b) continue;
    const slot = Math.floor((t - a) / 0.075);
    const r = hash(seed * 31.7 + slot * 1.37);
    v *= r < 0.34 ? 0.06 + 0.08 * hash(slot + seed) : r < 0.5 ? 0.45 : r < 0.6 ? 1.12 : 1;
  }
  const off = ev.off, on = ev.on;
  if (off !== undefined && t >= off && !(on !== undefined && on > off && t >= on)) {
    const k = t - off;
    v *= k < 0.07 ? 1.18 : k < 0.15 ? 0.1 : k < 0.24 ? 0.55 : Math.max(0, 1 - (k - 0.24) / 0.22) ** 2 * 0.5;
  }
  if (on !== undefined && off !== undefined && on > off && t >= on) {
    const k = t - on;
    v *= k < 0.08 ? 0.5 : k < 0.18 ? 0.05 : k < 0.3 ? 0.9 : k < 0.38 ? 0.2 : Math.min(1, 0.6 + (k - 0.38) * 2);
  }
  return Math.max(0, v);
};

/** Eyes switching on at `at`: three quick stutters (≥ 0.07 s each) then a steady glow with a slow pulse. 0 before `at`. */
export const eyesLevel = (t: number, at: number, seed = 3) => {
  if (t < at) return 0;
  const k = t - at;
  if (k < 0.42) {
    const slot = Math.floor(k / 0.07);
    return [0.9, 0, 0, 0.7, 0.15, 1][slot] ?? 1;
  }
  return 0.92 + 0.08 * Math.sin((k - 0.42) * 1.7 + seed);
};

// ---------------------------------------------------------------- camera + depth layers
export type SCam = {x: number; y: number; s: number};
/** A camera key: [time s (absolute), x, y, scale]. (x, y) = the point (relative to the frame centre) that lands on the
 *  frame centre; s = zoom. Keys ease in-out (sine) between each other; hold before the first and after the last. */
export type CamKey = [number, number, number, number];
const sine = (q: number) => 0.5 - 0.5 * Math.cos(Math.PI * cl(q));
export const camAt = (t: number, keys: CamKey[]): SCam => {
  if (!keys.length) return {x: 0, y: 0, s: 1};
  const k0 = keys[0];
  if (t <= k0[0]) return {x: k0[1], y: k0[2], s: k0[3]};
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t < b[0]) {
      const q = sine((t - a[0]) / Math.max(1e-6, b[0] - a[0]));
      return {x: lerp(a[1], b[1], q), y: lerp(a[2], b[2], q), s: Math.exp(lerp(Math.log(a[3]), Math.log(b[3]), q))};
    }
  }
  const kl = keys[keys.length - 1];
  return {x: kl[1], y: kl[2], s: kl[3]};
};

type ShotState = {cam: SCam; t: number; from: number; to: number};
const ShotCtx = createContext<ShotState>({cam: {x: 0, y: 0, s: 1}, t: 0, from: 0, to: 1});
/** Inside a Shot: its camera, time and span. */
export const useShot = () => useContext(ShotCtx);

/**
 * One camera set-up. Renders only while from ≤ t ≤ to; fades in from black over `fadeIn` and out over `fadeOut`
 * (dissolve to black). For a cross-dissolve start the next Shot (later in JSX = on top) before this one ends and give
 * it the fadeIn. `float` = slow handheld drift in px (never a dead frame), `keys` = the camera move.
 */
export const Shot: React.FC<{
  t: number; from: number; to: number; fadeIn?: number; fadeOut?: number; keys?: CamKey[]; float?: number; seed?: number;
  bg?: string; children?: React.ReactNode;
}> = ({t, from, to, fadeIn = 0.6, fadeOut = 0.6, keys, float = 5, seed = 1, bg = SEN.ink, children}) => {
  if (t < from - 1e-6 || t > to + 1e-6) return null;
  const o = (fadeIn > 0 ? ae.ease(t, from, from + fadeIn) : 1) * (fadeOut > 0 ? 1 - ae.ease(t, to - fadeOut, to) : 1);
  const c = camAt(t, keys ?? [[from, 0, 0, 1]]);
  const cam = {x: c.x + wiggle(t, 0.07, float, seed), y: c.y + wiggle(t, 0.05, float * 0.6, seed + 4), s: c.s * (1 + 0.004 * Math.sin(t * 0.6 + seed))};
  return (
    <AbsoluteFill style={{opacity: o, background: bg, overflow: 'hidden'}}>
      <ShotCtx.Provider value={{cam, t, from, to}}>{children}</ShotCtx.Provider>
    </AbsoluteFill>
  );
};

/** A depth plane of the current Shot: z 0 = infinitely far (static), 1 = subject plane, > 1 = foreground (moves more). */
export const Layer: React.FC<{z?: number; children?: React.ReactNode; style?: React.CSSProperties; opacity?: number}> = ({z = 1, children, style, opacity}) => {
  const {cam} = useShot();
  const fr = useFrame();
  const k = 1 + (cam.s - 1) * z;
  return (
    <div style={{position: 'absolute', left: 0, top: 0, width: fr.W, height: fr.H, transformOrigin: `${fr.cx}px ${fr.cy}px`,
      transform: z === 0 ? undefined : `scale(${k.toFixed(5)}) translate(${(-cam.x * z).toFixed(2)}px, ${(-cam.y * z).toFixed(2)}px)`, opacity, ...style}}>
      {children}
    </div>
  );
};

/** Composition-sized SVG (overflow visible, so pans reveal the bleed you drew outside 0..W). */
export const Svg: React.FC<{children?: React.ReactNode; style?: React.CSSProperties}> = ({children, style}) => {
  const fr = useFrame();
  return <svg width={fr.W} height={fr.H} viewBox={`0 0 ${fr.W} ${fr.H}`} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible', ...style}}>{children}</svg>;
};

// ---------------------------------------------------------------- sky, moon, hills, mist
/** Moonlit sky gradient (CSS, static). `warm` > 0 tints the horizon toward city sodium glow. */
export const Sky: React.FC<{top?: string; mid?: string; low?: string; horizon?: number; warm?: number; dim?: number}> = ({
  top = SEN.night1, mid = SEN.night3, low = SEN.horizon, horizon = 0.62, warm = 0, dim = 0,
}) => {
  const lo = warm > 0 ? mixHex(low, '#8C7A66', warm) : low;
  return (
    <div style={{position: 'absolute', inset: '-20% -20% -20% -20%', background: `linear-gradient(180deg, ${top} 0%, ${top} 12%, ${mid} ${(horizon * 72).toFixed(1)}%, ${lo} ${(horizon * 100 + 6).toFixed(1)}%, ${lo} 100%)`}}>
      {dim > 0 && <div style={{position: 'absolute', inset: 0, background: '#000', opacity: dim}} />}
    </div>
  );
};

/** A sparse star field in the upper sky (seeded, slow twinkle). */
export const Stars: React.FC<{t: number; n?: number; seed?: number; top?: number; bottom?: number; a?: number}> = ({t, n = 34, seed = 5, top = 0, bottom, a = 0.7}) => {
  const fr = useFrame();
  const yb = bottom ?? fr.H * 0.45;
  return (
    <Svg>
      {Array.from({length: n}, (_, i) => {
        const x = hash(seed + i * 3.1) * fr.W * 1.3 - fr.W * 0.15;
        const y = top + hash(seed + i * 7.3) ** 1.4 * (yb - top);
        const r = 0.9 + hash(seed + i * 1.9) * 1.6;
        const tw = 0.55 + 0.45 * Math.sin(t * (0.6 + hash(i) * 0.9) + i);
        return <circle key={i} cx={x} cy={y} r={r} fill="#DDE5EE" opacity={a * tw * (0.4 + 0.6 * hash(i * 5.5))} />;
      })}
    </Svg>
  );
};

/** Soft full moon with a two-step halo (radial gradients only — no blur filter). */
export const Moon: React.FC<{x: number; y: number; r?: number; glow?: number; uid: string; veil?: number}> = ({x, y, r = 62, glow = 1, uid, veil = 0}) => (
  <Svg>
    <defs>
      <radialGradient id={`${uid}h`}>
        <stop offset="0" stopColor={SEN.moonGlow} stopOpacity={0.38 * glow} />
        <stop offset="0.18" stopColor={SEN.moonGlow} stopOpacity={0.2 * glow} />
        <stop offset="0.5" stopColor={SEN.moonGlow} stopOpacity={0.06 * glow} />
        <stop offset="1" stopColor={SEN.moonGlow} stopOpacity={0} />
      </radialGradient>
      <radialGradient id={`${uid}d`} cx="0.42" cy="0.4">
        <stop offset="0" stopColor="#FAFBF7" />
        <stop offset="0.8" stopColor={SEN.moon} />
        <stop offset="1" stopColor="#D7DCD6" />
      </radialGradient>
    </defs>
    <circle cx={x} cy={y} r={r * 7} fill={`url(#${uid}h)`} />
    <circle cx={x} cy={y} r={r} fill={`url(#${uid}d)`} />
    <g fill="#C9CFCA" opacity={0.45}>
      <circle cx={x - r * 0.28} cy={y - r * 0.18} r={r * 0.2} />
      <circle cx={x + r * 0.22} cy={y + r * 0.2} r={r * 0.26} />
      <circle cx={x + r * 0.32} cy={y - r * 0.34} r={r * 0.1} />
      <circle cx={x - r * 0.12} cy={y + r * 0.42} r={r * 0.12} />
    </g>
    {veil > 0 && <circle cx={x} cy={y} r={r * 1.02} fill={SEN.night2} opacity={veil} />}
  </Svg>
);

/** A smooth ridge across the frame (with bleed): `y` base line, `amp` height variation, optional tree clumps on top. */
export const ridgePts = (W: number, y: number, amp: number, seed: number, n = 9, bleed = 0.35): Pt[] => {
  const x0 = -W * bleed, x1 = W * (1 + bleed);
  return Array.from({length: n + 1}, (_, i) => {
    const x = lerp(x0, x1, i / n);
    return [x, y - amp * (0.35 + 0.65 * hash(seed + i * 2.3)) + amp * 0.25 * Math.sin(i * 1.3 + seed)] as Pt;
  });
};
export const Hills: React.FC<{y: number; amp?: number; color: string; seed?: number; trees?: number; treeSize?: number; poles?: number[]; to?: number}> = ({
  y, amp = 90, color, seed = 1, trees = 0, treeSize = 1, poles = [], to,
}) => {
  const fr = useFrame();
  const pts = ridgePts(fr.W, y, amp, seed);
  const bottom = to ?? fr.H * 1.4;
  const d = spline(pts) + ` L ${fr.W * 1.35} ${bottom} L ${-fr.W * 0.35} ${bottom} Z`;
  const yAt = (x: number) => {
    for (let i = 0; i < pts.length - 1; i++) if (x >= pts[i][0] && x <= pts[i + 1][0]) {
      const q = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
      return lerp(pts[i][1], pts[i + 1][1], smooth(q));
    }
    return y;
  };
  return (
    <Svg>
      <path d={d} fill={color} />
      {Array.from({length: trees}, (_, i) => {
        const x = -fr.W * 0.3 + hash(seed * 9 + i * 4.7) * fr.W * 1.6;
        const r = (16 + hash(seed + i * 3.3) * 30) * treeSize;
        const yy = yAt(x) + r * 0.5;
        return (
          <g key={i} fill={color}>
            <circle cx={x} cy={yy - r * 0.8} r={r} />
            <circle cx={x - r * 0.8} cy={yy - r * 0.35} r={r * 0.75} />
            <circle cx={x + r * 0.85} cy={yy - r * 0.4} r={r * 0.7} />
          </g>
        );
      })}
      {poles.map((x, i) => <UtilityPole key={i} x={x} y={yAt(x) + 6} h={150 * treeSize} color={color} />)}
    </Svg>
  );
};

/** Roadside electricity pole with a cross-arm (draw inside an <svg>). */
export const UtilityPole: React.FC<{x: number; y: number; h?: number; color?: string; w?: number}> = ({x, y, h = 260, color = SEN.ink, w = 1}) => (
  <g fill={color} stroke={color}>
    <rect x={x - 3.5 * w} y={y - h} width={7 * w} height={h} stroke="none" />
    <rect x={x - 26 * w} y={y - h + 14 * w} width={52 * w} height={5 * w} stroke="none" />
    <rect x={x - 18 * w} y={y - h + 32 * w} width={36 * w} height={4 * w} stroke="none" />
    {[-22, -8, 8, 22].map((dx, i) => <rect key={i} x={x + dx * w - 2} y={y - h + 6 * w} width={4} height={9 * w} stroke="none" />)}
  </g>
);

/**
 * A band of drifting mist: soft puffs painted as CSS radial gradients in a repeating tile, slid sideways with a
 * transform (rasterised once). `y` = centre line, `h` = thickness, `speed` px/s (negative = drift left).
 */
export const MistBand: React.FC<{t: number; y: number; h?: number; color?: string; opacity?: number; speed?: number; seed?: number; tile?: number; breathe?: number}> = ({
  t, y, h = 260, color = SEN.mist, opacity = 0.35, speed = 14, seed = 1, tile, breathe = 0.25,
}) => {
  const fr = useFrame();
  const TW = Math.round(tile ?? fr.W * 1.15);
  const n = 6;
  const imgs: string[] = [];
  for (let i = 0; i < n; i++) {
    const cx = hash(seed * 13 + i * 3.7) * TW;
    const cy = h * (0.35 + 0.3 * hash(seed + i * 5.1));
    const rx = TW * (0.16 + 0.14 * hash(seed * 3 + i));
    const ry = h * (0.28 + 0.2 * hash(seed * 7 + i * 1.3));
    const a = 0.55 + 0.45 * hash(seed + i * 9.1);
    for (const dx of [-TW, 0, TW]) imgs.push(`radial-gradient(${rx.toFixed(0)}px ${ry.toFixed(0)}px at ${(cx + dx).toFixed(0)}px ${cy.toFixed(0)}px, ${rgba(color, a)} 0%, ${rgba(color, a * 0.45)} 45%, ${rgba(color, 0)} 100%)`);
  }
  imgs.push(`linear-gradient(180deg, ${rgba(color, 0)} 0%, ${rgba(color, 0.35)} 50%, ${rgba(color, 0)} 100%)`);
  const off = ((t * speed + hash(seed) * TW) % TW + TW) % TW;
  const o = opacity * (1 - breathe * 0.5 + breathe * 0.5 * Math.sin(t * 0.33 + seed * 2));
  return (
    <div style={{position: 'absolute', left: -TW * 1.2, top: y - h / 2, width: TW * 3.6, height: h, opacity: o, overflow: 'hidden', pointerEvents: 'none'}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: TW * 3.6 + TW, height: h, transform: `translateX(${(off - TW).toFixed(1)}px)`,
        backgroundImage: imgs.join(','), backgroundSize: `${TW}px ${h}px`, backgroundRepeat: 'repeat-x'}} />
    </div>
  );
};

/** Ground haze: a full-width gradient rising from `y` (low fog that sits on the ground). */
export const GroundFog: React.FC<{y: number; h?: number; color?: string; opacity?: number}> = ({y, h = 420, color = SEN.mist, opacity = 0.3}) => (
  <div style={{position: 'absolute', left: '-40%', right: '-40%', top: y - h, height: h * 1.6, opacity,
    background: `linear-gradient(180deg, ${rgba(color, 0)} 0%, ${rgba(color, 0.55)} 55%, ${rgba(color, 0.2)} 80%, ${rgba(color, 0)} 100%)`}} />
);

// ---------------------------------------------------------------- practical light
/** A soft radial glow (bloom) — draw inside an <svg>. */
export const Glow: React.FC<{x: number; y: number; r: number; color?: string; a?: number; uid: string; core?: number}> = ({x, y, r, color = SEN.warm, a = 0.6, uid, core = 0.12}) => (
  <g>
    <defs>
      <radialGradient id={uid}>
        <stop offset="0" stopColor={color} stopOpacity={a} />
        <stop offset={core} stopColor={color} stopOpacity={a * 0.55} />
        <stop offset="0.45" stopColor={color} stopOpacity={a * 0.16} />
        <stop offset="1" stopColor={color} stopOpacity={0} />
      </radialGradient>
    </defs>
    {a > 0.002 && <circle cx={x} cy={y} r={r} fill={`url(#${uid})`} />}
  </g>
);

/**
 * A cone of light from (x, y) pointing at `angle` degrees (90 = straight down), half-angle `spread`, `length` px, with
 * a soft outer cone (falloff) and an optional floor pool at `floorY`. `level` 0..1 (use lampLevel). Draw inside an <svg>.
 */
export const LightCone: React.FC<{x: number; y: number; angle?: number; spread?: number; length: number; color?: string; level?: number; floorY?: number; poolW?: number; uid: string; a?: number}> = ({
  x, y, angle = 90, spread = 22, length, color = SEN.warm, level = 1, floorY, poolW, uid, a = 0.42,
}) => {
  const L = Math.max(0, level);
  if (L < 0.003) return null;
  const rad = (d: number) => (d * Math.PI) / 180;
  const tip = (sp: number, len: number): Pt[] => [[x, y], [x + Math.cos(rad(angle - sp)) * len, y + Math.sin(rad(angle - sp)) * len], [x + Math.cos(rad(angle + sp)) * len, y + Math.sin(rad(angle + sp)) * len]];
  const ex = x + Math.cos(rad(angle)) * length, ey = y + Math.sin(rad(angle)) * length;
  const inner = tip(spread, length), outer = tip(spread * 1.55, length * 1.05);
  const pw = poolW ?? Math.tan(rad(spread)) * length * 2.1;
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}c`} gradientUnits="userSpaceOnUse" x1={x} y1={y} x2={ex} y2={ey}>
          <stop offset="0" stopColor={color} stopOpacity={a * L} />
          <stop offset="0.55" stopColor={color} stopOpacity={a * 0.42 * L} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
        <linearGradient id={`${uid}o`} gradientUnits="userSpaceOnUse" x1={x} y1={y} x2={ex} y2={ey}>
          <stop offset="0" stopColor={color} stopOpacity={a * 0.35 * L} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
        {floorY !== undefined && (
          <radialGradient id={`${uid}p`}>
            <stop offset="0" stopColor={color} stopOpacity={0.5 * L} />
            <stop offset="0.5" stopColor={color} stopOpacity={0.2 * L} />
            <stop offset="1" stopColor={color} stopOpacity={0} />
          </radialGradient>
        )}
      </defs>
      <path d={polyD(outer)} fill={`url(#${uid}o)`} />
      <path d={polyD(inner)} fill={`url(#${uid}c)`} />
      {floorY !== undefined && <ellipse cx={x + Math.cos(rad(angle)) * (floorY - y)} cy={floorY} rx={pw * 0.62} ry={pw * 0.13} fill={`url(#${uid}p)`} />}
    </g>
  );
};

// ---------------------------------------------------------------- eyes
/** Two small white dots with a cold halo (the reveal). `level` from eyesLevel(); `gap` 0 → a single eye (profile). */
export const Eyes: React.FC<{x: number; y: number; gap?: number; r?: number; level: number; uid: string; color?: string; halo?: number; far?: number}> = ({
  x, y, gap = 26, r = 5, level, uid, color = SEN.eye, halo = 1, far = 1,
}) => {
  if (level < 0.01) return null;
  const pts: Array<[number, number]> = gap > 0 ? [[x - gap / 2, 1], [x + gap / 2, far]] : [[x, 1]];
  return (
    <g>
      <defs>
        <radialGradient id={uid}>
          <stop offset="0" stopColor={color} stopOpacity={0.55 * level * halo} />
          <stop offset="0.35" stopColor="#BFD3E6" stopOpacity={0.16 * level * halo} />
          <stop offset="1" stopColor="#BFD3E6" stopOpacity={0} />
        </radialGradient>
      </defs>
      {pts.map(([px, a], i) => (
        <g key={i} opacity={a}>
          <circle cx={px} cy={y} r={r * 7} fill={`url(#${uid})`} />
          <ellipse cx={px} cy={y} rx={r} ry={r * 0.82} fill={color} opacity={level} />
        </g>
      ))}
    </g>
  );
};

// ---------------------------------------------------------------- glass reflection
/**
 * A window pane that reflects. Children are drawn in pane-local coordinates (0..w × 0..h) and shown at `opacity`
 * with a cold tint and two faint sheen streaks — feed it a version of the room that DISAGREES with the room
 * (an empty chair, a figure that is not there, a reflection that stays seated). `mirror` flips it left↔right.
 */
export const Reflection: React.FC<{x: number; y: number; w: number; h: number; opacity?: number; mirror?: boolean; tint?: string; sheen?: number; children?: React.ReactNode; radius?: number}> = ({
  x, y, w, h, opacity = 0.4, mirror = false, tint = '#9FB2C6', sheen = 1, children, radius = 0,
}) => (
  <div style={{position: 'absolute', left: x, top: y, width: w, height: h, overflow: 'hidden', borderRadius: radius}}>
    <div style={{position: 'absolute', inset: 0, opacity, transform: mirror ? 'scaleX(-1)' : undefined}}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{position: 'absolute', inset: 0, overflow: 'hidden'}}>{children}</svg>
    </div>
    <div style={{position: 'absolute', inset: 0, background: rgba(tint, 0.06 * sheen)}} />
    <div style={{position: 'absolute', inset: 0, opacity: sheen,
      background: `linear-gradient(118deg, ${rgba('#FFFFFF', 0)} 22%, ${rgba('#E6EEF6', 0.07)} 27%, ${rgba('#FFFFFF', 0)} 33%, ${rgba('#FFFFFF', 0)} 58%, ${rgba('#E6EEF6', 0.045)} 61%, ${rgba('#FFFFFF', 0)} 66%)`}} />
  </div>
);

// ---------------------------------------------------------------- screen overlays
/** Film grain. FULL: re-seeded every 2 frames; LITE: a still grain (no per-frame repaint). */
export const Grain: React.FC<{t: number; a?: number}> = ({t, a = 0.075}) => {
  const k = lite() ? 0 : Math.floor(t * 30);
  return (
    <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', opacity: a, mixBlendMode: lite() ? undefined : 'screen',
      backgroundImage: noise(0.9, 2, 7, 256), backgroundSize: '256px 256px', backgroundPosition: `${Math.round(hash(k) * 256)}px ${Math.round(hash(k + 0.5) * 256)}px`}} />
  );
};

/** Vignette + a darker floor band and top band so header and captions always read. */
export const Vignette: React.FC<{a?: number; low?: number; top?: number}> = ({a = 0.62, low = 0.55, top = 0.45}) => (
  <>
    <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', background: `radial-gradient(120% 85% at 50% 46%, rgba(0,0,0,0) 48%, rgba(0,0,0,${a * 0.6}) 78%, rgba(0,0,0,${a}) 100%)`}} />
    <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', background: `linear-gradient(180deg, rgba(0,0,0,${top}) 0%, rgba(0,0,0,0) 13%, rgba(0,0,0,0) 64%, rgba(0,0,0,${low}) 100%)`}} />
  </>
);

/** Full-frame black at opacity q (dips, the last light dying, end). */
export const Black: React.FC<{q: number}> = ({q}) => (q > 0.001 ? <AbsoluteFill style={{background: '#000', opacity: cl(q)}} /> : null);

// ---------------------------------------------------------------- typography
const CrescentMark: React.FC<{size?: number; color?: string}> = ({size = 26, color = SEN.label}) => (
  <svg width={size} height={size} viewBox="0 0 26 26" style={{display: 'block'}}>
    <path d="M 16.5 3.2 A 10 10 0 1 0 22.8 18.6 A 8.2 8.2 0 1 1 16.5 3.2 Z" fill={color} />
    <circle cx="20.6" cy="6.4" r="1.2" fill={color} />
  </svg>
);

/** Series header, top-left: a small crescent mark + "JUDUL · BAGIAN n DARI m" in tiny letterspaced caps. */
export const SeriesHeader: React.FC<{t: number; title: string; part: number; of: number; inAt?: number; outAt?: number; fiksi?: boolean}> = ({
  t, title, part, of, inAt = 0, outAt = 1e9, fiksi = false,
}) => {
  const fr = useFrame();
  const q = ae.ease(t, inAt, inAt + 0.9) * (1 - ae.ease(t, outAt, outAt + 0.6));
  if (q < 0.003) return null;
  const size = fr.pick(25, 22);
  return (
    <div style={{position: 'absolute', left: fr.pick(70, 110), top: fr.pick(126, 62), display: 'flex', alignItems: 'center', gap: 16, opacity: q}}>
      <CrescentMark size={fr.pick(30, 26)} />
      <div>
        <div style={{fontFamily: TITLE, fontSize: size, letterSpacing: '0.3em', color: '#DCD4C3', whiteSpace: 'nowrap', textShadow: '0 1px 8px rgba(0,0,0,0.8)'}}>
          {title.toUpperCase()}
          <span style={{fontFamily: TEXT, fontWeight: 600, fontSize: size * 0.82, letterSpacing: '0.36em', color: SEN.textDim}}>{`  ·  BAGIAN ${part} DARI ${of}`}</span>
        </div>
        {fiksi && <div style={{fontFamily: TEXT, fontStyle: 'italic', fontWeight: 500, fontSize: size * 0.82, letterSpacing: '0.08em', color: SEN.textDim, marginTop: 4}}>cerita fiksi</div>}
      </div>
    </div>
  );
};

/** A dialogue span: caption pages that start inside [from, to) are italic with a tiny speaker label above. */
export type DialogSpan = {from: number; to: number; who: string};

/**
 * Captions: a short line at a time in thin Cormorant, centred low; words brighten as they are spoken. Dialogue
 * (`dialog` spans) is italic, warmer, with a letterspaced speaker label + hairline above. Pages: pagesFor(words, 5, 30).
 * Portrait top 1440 (inside the safe area, under the subject), landscape H − 196. `hidden` hides it over title cards.
 */
export const SenyapCaption: React.FC<{t: number; pages: CaptionPage[]; dialog?: DialogSpan[]; y?: number; size?: number; width?: number; hidden?: Array<[number, number]>}> = ({
  t, pages, dialog = [], y, size, width, hidden = [],
}) => {
  const fr = useFrame();
  if (hidden.some(([a, b]) => t >= a && t < b)) return null;
  const pg = pageAt(t, pages);
  if (!pg) return null;
  const d = dialog.find((s) => pg.start >= s.from - 0.06 && pg.start < s.to);
  const qi = ae.out(t, pg.start - 0.12, pg.start + 0.28);
  const qo = 1 - ae.ease(t, pg.end - 0.18, pg.end);
  const sz = size ?? fr.pick(58, 50);
  const top = y ?? fr.pick(1440, fr.H - 196);
  return (
    <div style={{position: 'absolute', left: 0, right: 0, top, display: 'flex', justifyContent: 'center', opacity: cl(qi) * qo,
      transform: `translateY(${((1 - qi) * 10).toFixed(2)}px)`}}>
      <div style={{position: 'relative', maxWidth: width ?? fr.pick(900, 1300), textAlign: 'center'}}>
        {d && (
          <div style={{position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14}}>
            <div style={{width: 34, height: 1, background: rgba(SEN.label, 0.7)}} />
            <div style={{fontFamily: TEXT, fontWeight: 600, fontSize: sz * 0.42, letterSpacing: '0.4em', color: SEN.label, whiteSpace: 'nowrap', textShadow: '0 1px 8px rgba(0,0,0,0.9)'}}>{d.who.toUpperCase()}</div>
            <div style={{width: 34, height: 1, background: rgba(SEN.label, 0.7)}} />
          </div>
        )}
        <div style={{fontFamily: TEXT, fontWeight: 500, fontStyle: d ? 'italic' : 'normal', fontSize: sz, lineHeight: 1.22, letterSpacing: '0.01em',
          color: d ? '#F1E6CF' : SEN.text, textShadow: '0 2px 16px rgba(0,0,0,0.95), 0 0 3px rgba(0,0,0,0.9)'}}>
          {pg.words.map((w, i) => {
            const k = ae.ease(t, w.start - 0.06, w.start + 0.16);
            return (
              <React.Fragment key={i}>
                <span style={{opacity: 0.4 + 0.6 * k}}>{display(w.word)}</span>
                {i < pg.words.length - 1 ? ' ' : ''}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/** A quiet line of letterspaced caps in the upper third (a time, a place): "00.05", "LANTAI DUA". */
export const TimeMark: React.FC<{t: number; text: string; inAt: number; outAt: number; y?: number; size?: number}> = ({t, text, inAt, outAt, y, size}) => {
  const fr = useFrame();
  const q = ae.ease(t, inAt, inAt + 0.7) * (1 - ae.ease(t, outAt, outAt + 0.6));
  if (q < 0.003) return null;
  return (
    <div style={{position: 'absolute', left: 0, right: 0, top: y ?? fr.pick(300, 170), textAlign: 'center', opacity: q,
      fontFamily: TITLE, fontSize: size ?? fr.pick(40, 36), letterSpacing: '0.42em', color: '#E3DCCB', textShadow: '0 2px 14px rgba(0,0,0,0.95)'}}>
      {text}
    </div>
  );
};

/**
 * End card: fades up from black at `at` — "Bersambung" in IM Fell, a hairline, the next part's title in letterspaced
 * caps ("BAGIAN 2 · PENGHUNI LAMA"), slow mist along the bottom, optional "cerita fiksi" line.
 */
export const Bersambung: React.FC<{t: number; at: number; next?: string; fiksi?: boolean; word?: string}> = ({t, at, next, fiksi = true, word = 'Bersambung'}) => {
  const fr = useFrame();
  if (t < at) return null;
  const q = ae.ease(t, at, at + 0.9);
  const sz = fr.pick(104, 96);
  const letters = word.split('');
  return (
    <AbsoluteFill style={{background: '#040507', opacity: q}}>
      <MistBand t={t} y={fr.H * 0.78} h={fr.pick(520, 360)} opacity={0.12} speed={-10} seed={21} />
      <MistBand t={t} y={fr.H * 0.9} h={fr.pick(420, 300)} opacity={0.1} speed={16} seed={8} />
      <div style={{position: 'absolute', left: 0, right: 0, top: fr.H * 0.42 - sz * 0.7, textAlign: 'center', fontFamily: TITLE, fontSize: sz, color: SEN.text, letterSpacing: '0.04em'}}>
        {letters.map((ch, i) => {
          const k = ae.out(t, at + 0.15 + i * 0.04, at + 0.8 + i * 0.04);
          return <span key={i} style={{display: 'inline-block', opacity: k, transform: `translateY(${((1 - k) * 14).toFixed(1)}px)`}}>{ch}</span>;
        })}
      </div>
      <div style={{position: 'absolute', left: fr.cx - 70, width: 140, top: fr.H * 0.42 + sz * 0.62, height: 1, background: rgba(SEN.label, 0.8),
        transform: `scaleX(${ae.out(t, at + 0.45, at + 1.1).toFixed(3)})`}} />
      {next && (
        <div style={{position: 'absolute', left: 0, right: 0, top: fr.H * 0.42 + sz * 0.62 + 34, textAlign: 'center', fontFamily: TEXT, fontWeight: 600,
          fontSize: fr.pick(30, 28), letterSpacing: '0.42em', color: SEN.label, opacity: ae.ease(t, at + 0.35, at + 0.85)}}>
          {next.toUpperCase()}
        </div>
      )}
      {fiksi && (
        <div style={{position: 'absolute', left: 0, right: 0, top: fr.pick(1620, fr.H - 150), textAlign: 'center', fontFamily: TEXT, fontStyle: 'italic', fontWeight: 500,
          fontSize: fr.pick(28, 26), letterSpacing: '0.06em', color: SEN.textDim, opacity: ae.ease(t, at + 0.9, at + 1.5) * 0.85}}>
          cerita fiksi · nama, tempat, dan kejadian hanya rekaan
        </div>
      )}
    </AbsoluteFill>
  );
};
