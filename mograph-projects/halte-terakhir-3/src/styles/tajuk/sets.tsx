import React, {useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import {spline, rnd, useFrame} from '../shared';
import type {Frame} from '../shared';
import {ae, lerp, wiggle} from '../motion';
import {clamp01, engraveMetrics, HEAD, hatchLines, Highlight, Marker, OLD, Part, S, TajukLook, Stroke, TEXT, tornRect, TypeOn, capsule} from './kit';
import {Lift} from './props';

// TAJUK (code key `tajuk`) sets & props for full episodes — reusable kit pieces:
//   Svg/cam/camOn/toScreen one frame-sized SVG (useFrame: 1080×1920 portrait or 1920×1080 landscape) + camera transform
//                         (cx, cy, s, r) that lands world (cx, cy) at the screen centre; camGlide = gliding camera
//   GlyphRow / glyphLayout big serif numbers laid out glyph by glyph (per-digit weight / colour / scale / marker loops)
//   PriceTag / HangTag / Burst / Stamp   shelf label, swinging hang tag, promo starburst, rubber stamp slam
//   ShelfSet              a minimarket shelf wall of engraved products with rail labels (hero label + neighbour)
//   TajukProfile          the engraving rig in PROFILE (same TajukLook: skin, hair/kerudung, garment) with a brain window
//   Dress / Catalog       an engraved dress on a hanger, a catalog cover
//   Register / OldShopSet an engraved old cash register (drawer opens toward camera) in an old shop with a counter
//   Banknote / Coin / ReachHand / RedX / Heart / Hook / Tape / Chip / Bar / ChartHead
//   SlabWipe / SheetUp / PushIn / WhipPan   the look's transition grammar (render-node based)
// Flat colours only, hard-edged lifts, no filters.

type Pt = [number, number];
const f1 = (v: number) => v.toFixed(1);

// ---------- canvas + camera ----------
/** One SVG the size of the composition (useFrame): 1080×1920 portrait, 1920×1080 landscape. */
export const Svg: React.FC<{children: React.ReactNode; style?: React.CSSProperties}> = ({children, style}) => {
  const {W, H} = useFrame();
  return <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible', ...style}}>{children}</svg>;
};
export type Cam = {cx: number; cy: number; s: number; r?: number};
/** Camera transform: world (c.cx, c.cy) lands on screen (sx, sy). Defaults = portrait centre; landscape: camOn(c, fr). */
export const cam = (c: Cam, sx = 540, sy = 960) => `translate(${sx} ${sy}) rotate(${c.r ?? 0}) scale(${c.s}) translate(${-c.cx} ${-c.cy})`;
/** cam() for the current frame (portrait or landscape): `camOn(c, useFrame())`. */
export const camOn = (c: Cam, fr: Frame) => cam(c, fr.cx, fr.cy);
/** World point → screen point for a camera (rotation ignored, it is tiny). Pass (fr.cx, fr.cy) in landscape. */
export const toScreen = (c: Cam, p: Pt, sx = 540, sy = 960): Pt => [sx + (p[0] - c.cx) * c.s, sy + (p[1] - c.cy) * c.s];
/** Keyframed camera: eased between keys [time, cam]. */
export const camTrack = (t: number, keys: Array<[number, Cam]>, ease: (t: number, a: number, b: number) => number = ae.ease): Cam => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, a] = keys[i], [t1, b] = keys[i + 1];
    if (t < t1) {
      const q = ease(t, t0, t1);
      return {cx: lerp(a.cx, b.cx, q), cy: lerp(a.cy, b.cy, q), s: lerp(a.s, b.s, q), r: lerp(a.r ?? 0, b.r ?? 0, q)};
    }
  }
  return keys[keys.length - 1][1];
};
/** Monotone cubic (Fritsch–Carlson / PCHIP) through (xs, ys); linear extrapolation outside so it never parks. */
const pchip = (xs: number[], ys: number[], x: number) => {
  const n = xs.length;
  if (n === 1) return ys[0];
  const h = xs.slice(1).map((v, i) => v - xs[i]);
  const d = h.map((hh, i) => (ys[i + 1] - ys[i]) / hh);
  const m = xs.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    if (d[i - 1] * d[i] <= 0) return 0;
    const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
    return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  });
  if (x <= xs[0]) return ys[0] + m[0] * (x - xs[0]);
  if (x >= xs[n - 1]) return ys[n - 1] + m[n - 1] * (x - xs[n - 1]);
  let i = 0;
  while (x > xs[i + 1]) i++;
  const u = (x - xs[i]) / h[i];
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h[i] * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h[i] * m[i + 1];
};
/**
 * Gliding camera through key poses: monotone cubic per channel (zoom in log space), so velocity is continuous through
 * every key — the camera flies through poses instead of stopping at them, and keeps moving past the last key.
 */
export const camGlide = (t: number, keys: Array<[number, Cam]>): Cam => {
  const ts = keys.map((k) => k[0]);
  return {
    cx: pchip(ts, keys.map((k) => k[1].cx), t),
    cy: pchip(ts, keys.map((k) => k[1].cy), t),
    s: Math.exp(pchip(ts, keys.map((k) => Math.log(k[1].s)), t)),
    r: pchip(ts, keys.map((k) => k[1].r ?? 0), t),
  };
};
/** Constant gentle drift added to any camera (the picture never freezes). */
export const drift = (c: Cam, t: number, amt = 1, seed = 1): Cam => ({
  cx: c.cx + wiggle(t, 0.13, 5 * amt, seed), cy: c.cy + wiggle(t, 0.11, 4 * amt, seed + 3), s: c.s * (1 + 0.004 * amt * Math.sin(t * 0.7 + seed)), r: (c.r ?? 0) + wiggle(t, 0.09, 0.22 * amt, seed + 6),
});

// ---------- glyph rows (big serif numbers, one glyph at a time) ----------
const ADV: Record<string, number> = {'0': 0.66, '1': 0.66, '2': 0.66, '3': 0.66, '4': 0.66, '5': 0.66, '6': 0.66, '7': 0.66, '8': 0.66, '9': 0.66, '.': 0.29, ',': 0.29, ' ': 0.3, R: 0.74, p: 0.6, $: 0.6, '?': 0.5, '-': 0.4, '+': 0.62, '%': 0.8};
export type GlyphFx = {dx?: number; dy?: number; s?: number; op?: number; color?: string; weight?: number};
export const glyphLayout = (text: string, size: number) => {
  let x = 0;
  const items = text.split('').map((ch) => {
    const w = (ADV[ch] ?? 0.62) * size;
    const it = {ch, cx: x + w / 2, w};
    x += w;
    return it;
  });
  return {items, width: x};
};
/** A row of glyphs (each its own <text>, tabular lining figures) with per-glyph effects. */
export const GlyphRow: React.FC<{text: string; x: number; y: number; size: number; anchor?: 'start' | 'middle' | 'end'; font?: string; weight?: number; color?: string;
  fx?: (i: number, ch: string) => GlyphFx}> = ({text, x, y, size, anchor = 'middle', font = HEAD, weight = 900, color = S.ink, fx}) => {
  const L = glyphLayout(text, size);
  const x0 = anchor === 'start' ? x : anchor === 'middle' ? x - L.width / 2 : x - L.width;
  return (
    <g>
      {L.items.map((it, i) => {
        const e = fx ? fx(i, it.ch) : {};
        const op = e.op ?? 1;
        if (op <= 0.003) return null;
        const gx = x0 + it.cx + (e.dx ?? 0), gy = y + (e.dy ?? 0);
        const sc = e.s ?? 1;
        return (
          <text key={i} x={gx} y={gy} textAnchor="middle" opacity={op} transform={sc !== 1 ? `translate(${f1(gx)} ${f1(gy - size * 0.36)}) scale(${sc.toFixed(4)}) translate(${f1(-gx)} ${f1(-(gy - size * 0.36))})` : undefined}
            style={{fontFamily: font, fontWeight: e.weight ?? weight, fontSize: size, fontVariantNumeric: 'lining-nums tabular-nums'}} fill={e.color ?? color}>{it.ch}</text>
        );
      })}
    </g>
  );
};
/** Screen-space centre of glyph i in a GlyphRow (for markers, tapes, flights). */
export const glyphCenter = (text: string, i: number, x: number, y: number, size: number, anchor: 'start' | 'middle' | 'end' = 'middle'): Pt => {
  const L = glyphLayout(text, size);
  const x0 = anchor === 'start' ? x : anchor === 'middle' ? x - L.width / 2 : x - L.width;
  return [x0 + L.items[i].cx, y - size * 0.36];
};

// ---------- shelf label price tag ----------
export const TAG = {w: 200, h: 116};
/**
 * Minimarket shelf label (centre x,y; width w). `fold` 0…1 flips it down from its top edge (hinged on the rail),
 * `marks` draws red marker loops around glyphs of the price (index into `price`), `nine` tints 9s red.
 */
export const PriceTag: React.FC<{x: number; y: number; w?: number; price: string; cur?: string; name?: string; band?: string; rot?: number; fold?: number;
  marks?: Array<{i: number; q: number}>; uid?: string; nine?: number; pop?: number; lift?: boolean}> = ({
  x, y, w = TAG.w, price, cur = 'Rp', name = 'HARGA', band = S.yellow, rot = 0, fold = 1, marks = [], uid = 'tg', nine = 0, pop = 0, lift = true,
}) => {
  if (fold <= 0.004) return null;
  const k = (w / TAG.w) * (1 + 0.12 * pop);
  const H2 = TAG.h / 2;
  const pw = glyphLayout(price, 1).width;
  const size = Math.min(56, (cur ? 150 : 176) / pw);
  const px = cur ? -62 + (pw * size) / 2 : 0, py = 30;
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)}) scale(${k.toFixed(4)}) translate(0 ${-H2}) scale(1 ${fold.toFixed(4)}) translate(0 ${H2})`}>
      {lift ? <rect x={-100 + 6} y={-H2 + 8} width={200} height={TAG.h} fill="#3A3128" opacity={0.14} /> : null}
      <rect x={-100} y={-H2} width={200} height={TAG.h} fill={S.white} />
      <rect x={-100} y={-H2} width={200} height={28} fill={band} />
      <text x={-88} y={-H2 + 20} style={{fontFamily: TEXT, fontWeight: 700, fontSize: 16, letterSpacing: 1.4}} fill={S.ink}>{name}</text>
      {cur ? <text x={-88} y={-6} style={{fontFamily: TEXT, fontWeight: 700, fontSize: 20}} fill={S.ink}>{cur}</text> : null}
      <GlyphRow text={price} x={px} y={py} size={size} fx={(i, ch) => (ch === '9' && nine > 0 ? {color: mixC(S.ink, S.red, nine)} : {})} />
      {Array.from({length: 14}, (_, i) => <rect key={i} x={-88 + i * 4.2 + (i % 3) * 0.8} y={H2 - 18} width={i % 4 === 0 ? 3 : 2} height={11} fill={S.ink} />)}
      <text x={88} y={H2 - 8} textAnchor="end" style={{fontFamily: TEXT, fontWeight: 600, fontSize: 13}} fill={S.grey}>/ pcs</text>
      <rect x={-100} y={-H2} width={200} height={TAG.h} fill="none" stroke={S.ink} strokeWidth={2.6} />
      {marks.map(({i, q}) => {
        const [mx, my] = glyphCenter(price, i, px, py, size);
        return <Marker key={i} cx={mx} cy={my} rx={size * 0.34} ry={size * 0.48} q={q} seed={i * 3 + 2} w={4.4} />;
      })}
      <g id={uid} />
    </g>
  );
};
const hx2 = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mixC = (a: string, b: string, q: number) => {
  const A = hx2(a), B = hx2(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * clamp01(q)).toString(16).padStart(2, '0')).join('');
};

/** Damped swing angle (deg) for something that started hanging at time a. */
export const swing = (t: number, a: number, amp = 16, seed = 1) => {
  if (t < a) return 0;
  const u = t - a;
  return amp * Math.exp(-2.6 * u) * Math.sin(u * 8.5) + wiggle(t, 0.35, 1.6, seed);
};
/** Hang tag on a string from anchor (ax, ay). q 0…1 = drop-in progress (string unrolls, tag swings in). */
export const HangTag: React.FC<{ax: number; ay: number; len?: number; text: string; t: number; at: number; w?: number; color?: string; ink?: string; sub?: string; seed?: number}> = ({
  ax, ay, len = 110, text, t, at, w = 190, color = S.white, ink = S.ink, sub, seed = 1,
}) => {
  if (t < at - 0.02) return null;
  const q = ae.back(t, at, at + 0.45);
  const ang = swing(t, at, 20, seed) - 10 * (1 - q);
  const h = w * 0.62;
  const L = len * q;
  return (
    <g transform={`translate(${f1(ax)} ${f1(ay)}) rotate(${f1(ang)})`}>
      <path d={`M 0 0 L 0 ${f1(L + 14)}`} stroke={S.ink} strokeWidth={3} />
      <g transform={`translate(0 ${f1(L)}) scale(${(0.6 + 0.4 * q).toFixed(3)})`}>
        <path d={`M ${-w / 2 + 26} 0 L ${w / 2 - 26} 0 L ${w / 2} 26 L ${w / 2} ${h} L ${-w / 2} ${h} L ${-w / 2} 26 Z`} fill="#3A3128" opacity={0.14} transform="translate(6 8)" />
        <path d={`M ${-w / 2 + 26} 0 L ${w / 2 - 26} 0 L ${w / 2} 26 L ${w / 2} ${h} L ${-w / 2} ${h} L ${-w / 2} 26 Z`} fill={color} stroke={S.ink} strokeWidth={3} strokeLinejoin="round" />
        <circle cx={0} cy={16} r={7} fill={S.paperDeep} stroke={S.ink} strokeWidth={2.5} />
        <text x={0} y={h * 0.74} textAnchor="middle" style={{fontFamily: HEAD, fontWeight: 900, fontSize: w * 0.36, fontVariantNumeric: 'lining-nums'}} fill={ink}>{text}</text>
        {sub ? <text x={0} y={h - 10} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 600, fontSize: w * 0.075, letterSpacing: 1.5}} fill={S.grey}>{sub}</text> : null}
      </g>
    </g>
  );
};

/** Promo starburst badge (stamped). k = slam scale (use stampK). */
export const Burst: React.FC<{x: number; y: number; r: number; k: number; text: string; rot?: number; fill?: string; ink?: string}> = ({x, y, r, k, text, rot = -12, fill = S.yellow, ink = S.red}) => {
  const pts = useMemo(() => {
    const out: Pt[] = [];
    for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; const rr = i % 2 ? 0.8 : 1; out.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    return out;
  }, []);
  if (k <= 0.004) return null;
  // fit the word inside the dashed ring (Playfair 900 ≈ 0.6 em per glyph): "9" stays big, "GRATIS" shrinks
  const fs = Math.min(r * 1.05, (r * 1.5) / (Math.max(1, text.length) * 0.6));
  const d = 'M ' + pts.map(([px, py]) => `${f1(px * r)} ${f1(py * r)}`).join(' L ') + ' Z';
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)}) scale(${k.toFixed(4)})`}>
      <path d={d} fill="#3A3128" opacity={0.14} transform="translate(5 7)" />
      <path d={d} fill={fill} stroke={S.ink} strokeWidth={3} strokeLinejoin="round" />
      <circle r={r * 0.62} fill="none" stroke={ink} strokeWidth={3} strokeDasharray="5 5" />
      <text y={fs * 0.34} textAnchor="middle" style={{fontFamily: HEAD, fontWeight: 900, fontSize: fs, fontVariantNumeric: 'lining-nums'}} fill={ink}>{text}</text>
    </g>
  );
};
/** Stamp slam scale: 0 before `at`, falls from 1.7 to ~0.95 in 0.11 s, then settles to 1 (no fade). */
export const stampK = (t: number, at: number) => {
  if (t < at) return 0;
  const u = t - at;
  if (u < 0.11) return lerp(1.7, 0.95, ae.in(u, 0, 0.11));
  return 1 - 0.05 * Math.exp(-(u - 0.11) * 9) * Math.cos((u - 0.11) * 30);
};
/** Rubber stamp: ink border + text, slammed in with stampK; small deterministic ink gaps (static). */
export const Stamp: React.FC<{x: number; y: number; text: string; k: number; rot?: number; color?: string; size?: number; w?: number; h?: number; sub?: string}> = ({
  x, y, text, k, rot = -8, color = S.red, size = 70, w, h, sub,
}) => {
  if (k <= 0.004) return null;
  const W = w ?? text.length * size * 0.62 + 70, Hh = h ?? size * (sub ? 1.75 : 1.4);
  const gaps = useMemo(() => Array.from({length: 18}, (_, i) => ({x: (rnd(i * 2.3 + text.length) - 0.5) * W, y: (rnd(i * 4.1 + 7) - 0.5) * Hh, w: 6 + rnd(i * 1.7) * 18, h: 3 + rnd(i * 3.7) * 4})), [W, Hh, text]);
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)}) scale(${k.toFixed(4)})`}>
      <rect x={-W / 2} y={-Hh / 2} width={W} height={Hh} fill="none" stroke={color} strokeWidth={size * 0.1} />
      <rect x={-W / 2 + size * 0.16} y={-Hh / 2 + size * 0.16} width={W - size * 0.32} height={Hh - size * 0.32} fill="none" stroke={color} strokeWidth={size * 0.035} />
      <text y={sub ? -size * 0.02 : size * 0.36} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 700, fontSize: size, letterSpacing: size * 0.06}} fill={color}>{text}</text>
      {sub ? <text y={size * 0.62} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 600, fontSize: size * 0.34, letterSpacing: size * 0.04}} fill={color}>{sub}</text> : null}
      {gaps.map((g, i) => <rect key={i} x={g.x} y={g.y} width={g.w} height={g.h} fill={S.paper} opacity={0.75} transform={`rotate(${f1(rot * -0.5)} ${f1(g.x)} ${f1(g.y)})`} />)}
    </g>
  );
};

/** Flat label chip (ink / red / yellow block with Instrument Sans caps). q slides it in from the left. */
export const Chip: React.FC<{x: number; y: number; text: string; q: number; bg?: string; fg?: string; size?: number; anchor?: 'start' | 'middle'}> = ({x, y, text, q, bg = S.ink, fg = S.white, size = 36, anchor = 'start'}) => {
  if (q <= 0.002) return null;
  const w = text.length * size * 0.66 + size * 0.9;
  const h = size * 1.6;
  const x0 = anchor === 'middle' ? x - w / 2 : x;
  return (
    <g opacity={clamp01(q * 3)} transform={`translate(${f1((1 - q) * -40)} 0)`}>
      <rect x={x0} y={y - h * 0.68} width={w * clamp01(q * 1.4)} height={h} fill={bg} />
      <g clipPath={undefined} opacity={clamp01((q - 0.3) * 2)}>
        <text x={x0 + size * 0.45} y={y + size * 0.12} style={{fontFamily: TEXT, fontWeight: 700, fontSize: size, letterSpacing: size * 0.05}} fill={fg}>{text}</text>
      </g>
    </g>
  );
};

/** Torn strip of yellowish tape (slapped on). k = stampK-like scale. */
export const Tape: React.FC<{x: number; y: number; w: number; h?: number; rot?: number; k: number; seed?: number}> = ({x, y, w, h = 56, rot = -20, k, seed = 1}) => {
  const d = useMemo(() => tornRect(-w / 2, -h / 2, w, h, seed, 7), [w, h, seed]);
  if (k <= 0.004) return null;
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)}) scale(${k.toFixed(4)})`}>
      <path d={d} fill="#3A3128" opacity={0.1} transform="translate(4 6)" />
      <path d={d} fill="#EFE3B8" opacity={0.93} />
      <path d={hatchLines([-w / 2, -h / 2, w / 2, h / 2], 90, 9)} stroke="#D8C995" strokeWidth={2} opacity={0.7} clipPath={undefined} />
    </g>
  );
};

/** Two red marker strokes that draw on into an ✕. */
export const RedX: React.FC<{x: number; y: number; r: number; q: number; w?: number}> = ({x, y, r, q, w = 16}) => (
  <g>
    <Stroke d={`M ${x - r} ${y - r * 0.9} Q ${x - r * 0.1} ${y - r * 0.05} ${x + r} ${y + r * 0.95}`} q={clamp01(q * 2)} w={w} />
    <Stroke d={`M ${x + r * 0.95} ${y - r} Q ${x + r * 0.05} ${y - r * 0.1} ${x - r * 0.9} ${y + r}`} q={clamp01(q * 2 - 1)} w={w} />
  </g>
);

export const Heart: React.FC<{x: number; y: number; r: number; k: number; color?: string}> = ({x, y, r, k, color = S.red}) => {
  if (k <= 0.004) return null;
  const d = `M 0 ${r * 0.9} C ${-r * 1.4} ${-r * 0.1} ${-r * 0.8} ${-r * 1.2} 0 ${-r * 0.45} C ${r * 0.8} ${-r * 1.2} ${r * 1.4} ${-r * 0.1} 0 ${r * 0.9} Z`;
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) scale(${k.toFixed(4)})`}>
      <path d={d} fill={color} stroke={S.ink} strokeWidth={r * 0.09} strokeLinejoin="round" />
      <path d={`M ${-r * 0.62} ${-r * 0.36} Q ${-r * 0.5} ${-r * 0.7} ${-r * 0.2} ${-r * 0.62}`} fill="none" stroke={S.white} strokeWidth={r * 0.12} strokeLinecap="round" />
    </g>
  );
};

/** Fishing line from the top of frame to (x, y) with a J hook and a little "9" tag as bait. */
export const Hook: React.FC<{x: number; y: number; top?: number; topX?: number; t: number; bait?: string}> = ({x, y, top = -40, topX, t, bait = '9'}) => {
  const sw = wiggle(t, 0.4, 3, 2);
  const bx = x + sw;
  const tx = topX ?? x;
  return (
    <g>
      <path d={`M ${tx} ${top} Q ${(tx + x) / 2 + sw * 0.4} ${(top + y) / 2} ${bx} ${y}`} fill="none" stroke={S.ink} strokeWidth={3} />
      <path d={`M ${bx} ${y} L ${bx} ${y + 46} Q ${bx} ${y + 78} ${bx - 26} ${y + 74} Q ${bx - 44} ${y + 68} ${bx - 40} ${y + 50}`} fill="none" stroke={S.ink} strokeWidth={8} strokeLinecap="round" />
      <path d={`M ${bx - 40} ${y + 50} L ${bx - 30} ${y + 58}`} stroke={S.ink} strokeWidth={6} strokeLinecap="round" />
      <g transform={`translate(${bx - 22} ${y + 62}) rotate(${f1(wiggle(t, 0.5, 6, 4))}) scale(1.7)`}>
        <path d="M -40 8 L 30 8 L 44 30 L 30 52 L -40 52 Z" fill={S.yellow} stroke={S.ink} strokeWidth={3} strokeLinejoin="round" transform="translate(-6 24)" />
        <circle cx={28} cy={54} r={5} fill={S.ink} transform="translate(-6 0)" />
        <text x={-12} y={70} textAnchor="middle" style={{fontFamily: HEAD, fontWeight: 900, fontSize: 44}} fill={S.red}>{bait}</text>
      </g>
    </g>
  );
};

// ---------- money ----------
export const Banknote: React.FC<{x: number; y: number; w?: number; rot?: number; text?: string; color?: string}> = ({x, y, w = 230, rot = 0, text = '10.000', color = '#C7B9D3'}) => {
  const h = w * 0.48;
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)})`}>
      <rect x={-w / 2 + 5} y={-h / 2 + 7} width={w} height={h} fill="#3A3128" opacity={0.14} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={color} stroke={S.ink} strokeWidth={3} />
      <rect x={-w / 2 + 10} y={-h / 2 + 10} width={w - 20} height={h - 20} fill="none" stroke={S.ink} strokeWidth={1.8} opacity={0.6} />
      <circle cx={-w * 0.26} cy={0} r={h * 0.3} fill="none" stroke={S.ink} strokeWidth={2.2} opacity={0.7} />
      <path d={hatchLines([-w * 0.26 - h * 0.3, -h * 0.3, -w * 0.26 + h * 0.3, h * 0.3], 45, 6)} stroke={S.ink} strokeWidth={1.6} opacity={0.35} clipPath={undefined} />
      <text x={w * 0.42} y={h * 0.18} textAnchor="end" style={{fontFamily: HEAD, fontWeight: 900, fontSize: h * 0.42, fontVariantNumeric: 'lining-nums'}} fill={S.ink}>{text}</text>
    </g>
  );
};
export const Coin: React.FC<{x: number; y: number; r?: number; text?: string; flip?: number}> = ({x, y, r = 26, text = '1', flip = 1}) => (
  <g transform={`translate(${f1(x)} ${f1(y)}) scale(${Math.max(0.12, Math.abs(flip)).toFixed(3)} 1)`}>
    <circle r={r} fill="#C9A43E" stroke={S.ink} strokeWidth={r * 0.12} />
    <circle r={r * 0.72} fill="none" stroke="#8C6E2A" strokeWidth={r * 0.08} />
    <path d={`M ${-r * 0.55} ${-r * 0.35} A ${r * 0.65} ${r * 0.65} 0 0 1 ${r * 0.1} ${-r * 0.62}`} fill="none" stroke="#F2DE8E" strokeWidth={r * 0.13} strokeLinecap="round" />
    <text y={r * 0.34} textAnchor="middle" style={{fontFamily: HEAD, fontWeight: 900, fontSize: r * 0.95}} fill={S.ink}>{text}</text>
  </g>
);

// ---------- engraved products (flat tint + hatch shade + contour) ----------
export type ProductKind = 'box' | 'bottle' | 'can' | 'pouch' | 'jar';
const PCOL = ['#C8463F', '#2E8A73', '#E2B33C', '#3F6690', '#EFE6CF', '#D9773A', '#6C9A4E', '#D98A8A', '#7A4A6E'];
const PWORD = ['KOPI', 'TEH', 'SUSU', 'MI', 'GULA', 'SABUN', 'KECAP', 'SAOS', 'MINYAK', 'BISKUIT', 'SIRUP', 'BERAS'];
export const Product: React.FC<{kind: ProductKind; x: number; y: number; w: number; h: number; c: string; c2: string; word: string; uid: string; m: ReturnType<typeof engraveMetrics>}> = ({
  kind, x, y, w, h, c, c2, word, uid, m,
}) => {
  const x0 = x - w / 2, x1 = x + w / 2, y0 = y - h;
  let d = '';
  let band: [number, number] = [y0 + h * 0.35, y0 + h * 0.65];
  let cap: React.ReactNode = null;
  if (kind === 'box') d = `M ${x0} ${y0} H ${x1} V ${y} H ${x0} Z`;
  else if (kind === 'can') { d = `M ${x0} ${y0 + 8} Q ${x} ${y0 - 4} ${x1} ${y0 + 8} V ${y - 6} Q ${x} ${y + 4} ${x0} ${y - 6} Z`; band = [y0 + h * 0.28, y0 + h * 0.72]; }
  else if (kind === 'jar') { d = `M ${x0 + 8} ${y0 + 18} H ${x1 - 8} Q ${x1} ${y0 + 26} ${x1} ${y0 + 44} V ${y - 8} Q ${x1} ${y} ${x1 - 10} ${y} H ${x0 + 10} Q ${x0} ${y} ${x0} ${y - 8} V ${y0 + 44} Q ${x0} ${y0 + 26} ${x0 + 8} ${y0 + 18} Z`;
    cap = <rect x={x0 + 6} y={y0} width={w - 12} height={20} fill={c2} stroke={S.ink} strokeWidth={m.contour} />; band = [y0 + h * 0.42, y0 + h * 0.76]; }
  else if (kind === 'pouch') { d = `M ${x0 + 6} ${y0 + 10} L ${x1 - 6} ${y0 + 10} L ${x1} ${y - 30} Q ${x1} ${y} ${x1 - 16} ${y} H ${x0 + 16} Q ${x0} ${y} ${x0} ${y - 30} Z`;
    cap = <path d={`M ${x0 + 6} ${y0 + 12} ${Array.from({length: 8}, (_, i) => `L ${f1(x0 + 6 + ((i + 0.5) / 8) * (w - 12))} ${i % 2 ? y0 + 12 : y0 + 2}`).join(' ')} L ${x1 - 6} ${y0 + 12} Z`} fill={c} stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />; }
  else { // bottle
    const nw = w * 0.22, sh = y0 + h * 0.3;
    d = `M ${x - nw} ${y0 + 22} L ${x - nw} ${y0 + h * 0.16} Q ${x0} ${sh - 10} ${x0} ${sh + 20} V ${y - 8} Q ${x0} ${y} ${x0 + 10} ${y} H ${x1 - 10} Q ${x1} ${y} ${x1} ${y - 8} V ${sh + 20} Q ${x1} ${sh - 10} ${x + nw} ${y0 + h * 0.16} L ${x + nw} ${y0 + 22} Z`;
    cap = <rect x={x - nw - 3} y={y0} width={nw * 2 + 6} height={24} fill={c2} stroke={S.ink} strokeWidth={m.contour} />;
    band = [y0 + h * 0.46, y0 + h * 0.78];
  }
  const bb: [number, number, number, number] = [x0 - 2, y0 - 2, x1 + 2, y + 2];
  const fs = Math.min(w * 0.2, (band[1] - band[0]) * 0.42);
  return (
    <g>
      {cap}
      <Part uid={uid} d={d} bb={bb} fill={c} m={m} l1={0.3} l2={0.1} ang={64} o={[x0, y0]}
        over={
          <g>
            <rect x={x0 - 2} y={band[0]} width={w + 4} height={band[1] - band[0]} fill={c2} />
            <rect x={x0 - 2} y={band[0]} width={w + 4} height={3} fill={S.ink} opacity={0.55} />
            <rect x={x0 - 2} y={band[1] - 3} width={w + 4} height={3} fill={S.ink} opacity={0.55} />
            <text x={x - w * 0.06} y={(band[0] + band[1]) / 2 + fs * 0.36} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 700, fontSize: fs, letterSpacing: 0.5}} fill={S.ink}>{word}</text>
            {kind === 'box' ? <rect x={x0} y={y0 + 10} width={w} height={8} fill={S.white} opacity={0.5} /> : null}
          </g>
        } />
    </g>
  );
};

// ---------- the minimarket shelf wall ----------
export const SHELF = {boards: [640, 1030, 1420], rail: 96, x0: -620, x1: 1700, floor: 1660};
type Prod = {kind: ProductKind; x: number; w: number; h: number; c: string; c2: string; word: string};
type Lbl = {x: number; y: number; price: string; name: string; board: number; idx: number};
const KINDS: ProductKind[] = ['box', 'bottle', 'can', 'pouch', 'jar'];
const DIM: Record<ProductKind, [number, number, number, number]> = {box: [120, 160, 230, 300], bottle: [74, 92, 240, 300], can: [84, 100, 150, 180], pouch: [110, 130, 190, 230], jar: [96, 112, 160, 190]};
const PRICES = ['4.999', '12.900', '7.500', '9.999', '15.999', '3.999', '19.900', '6.999', '24.900', '8.999', '2.999', '11.999'];
/** Deterministic shelf layout: groups of 2–3 identical facings, one label per group. Middle board has the hero at x=540. */
export const shelfLayout = (() => {
  const prods: Prod[][] = [[], [], []];
  const labels: Lbl[] = [];
  let li = 0;
  type Spec = {kind: ProductKind; n: number; w: number; h: number; c: string; c2: string; word: string; price?: string};
  // middle board: the hero group is centred at x = 540, its right neighbour carries the 10.000 label
  const fixed: Array<Spec & {x: number}> = [
    {x: 404, kind: 'box', n: 2, w: 128, h: 270, c: '#C8463F', c2: '#EFE6CF', word: 'BISKUIT', price: '9.999'},
    {x: 702, kind: 'bottle', n: 3, w: 84, h: 280, c: '#2E8A73', c2: '#EFE6CF', word: 'SIRUP', price: '10.000'},
  ];
  for (let b = 0; b < 3; b++) {
    let x = SHELF.x0;
    let g = 0, fi = 0;
    while (x < SHELF.x1) {
      const sd = b * 100 + g * 7.3;
      const kind = KINDS[Math.floor(rnd(sd + 1) * KINDS.length)];
      const [w0, w1, h0, h1] = DIM[kind];
      const c = PCOL[Math.floor(rnd(sd + 5) * PCOL.length)];
      let c2 = PCOL[Math.floor(rnd(sd + 6) * PCOL.length)];
      if (c2 === c) c2 = S.white;
      let spec: Spec = {kind, n: 2 + Math.floor(rnd(sd + 2) * 2), w: Math.round(w0 + rnd(sd + 3) * (w1 - w0)), h: Math.round(h0 + rnd(sd + 4) * (h1 - h0)), c, c2, word: PWORD[Math.floor(rnd(sd + 7) * PWORD.length)]};
      const gap = 16;
      const fx = b === 1 && fi < fixed.length ? fixed[fi].x : Infinity;
      if (x + spec.n * (spec.w + gap) - gap + 26 > fx) { x = Math.max(x, fx); spec = fixed[fi++]; }
      const gx0 = x;
      for (let i = 0; i < spec.n; i++) { prods[b].push({kind: spec.kind, x: x + spec.w / 2, w: spec.w, h: spec.h, c: spec.c, c2: spec.c2, word: spec.word}); x += spec.w + gap; }
      const cx = (gx0 + x - gap) / 2;
      labels.push({x: cx, y: SHELF.boards[b] + 50, price: spec.price ?? PRICES[(li * 5 + b) % PRICES.length], name: spec.word, board: b, idx: li++});
      x += 26;
      g++;
    }
  }
  const hero = labels.find((l) => l.board === 1 && l.price === '9.999' && Math.abs(l.x - 540) < 4) ?? labels[0];
  const next = labels.find((l) => l.board === 1 && l.price === '10.000') ?? labels[1];
  return {prods, labels, hero, next};
})();
export const SHELF_M = engraveMetrics(1.4);
/** Minimarket shelf wall (world coords; frame it with a camera). labelFx tweaks any label (fold, marks, pop, nine). */
export const ShelfSet: React.FC<{t: number; labelFx?: (l: Lbl) => {fold?: number; marks?: Array<{i: number; q: number}>; pop?: number; nine?: number} | null}> = ({t, labelFx}) => {
  const {prods, labels} = shelfLayout;
  return (
    <g>
      <rect x={SHELF.x0 - 400} y={-600} width={SHELF.x1 - SHELF.x0 + 800} height={3200} fill="#E4E0D2" />
      {Array.from({length: 12}, (_, i) => <rect key={i} x={SHELF.x0 - 300 + i * 240} y={-600} width={3} height={2400} fill="#D3CEBE" />)}
      {/* header sign strip */}
      <rect x={SHELF.x0 - 400} y={170} width={SHELF.x1 - SHELF.x0 + 800} height={120} fill={S.red} />
      <rect x={SHELF.x0 - 400} y={290} width={SHELF.x1 - SHELF.x0 + 800} height={10} fill={S.redDeep} />
      {Array.from({length: 7}, (_, i) => (
        <text key={i} x={SHELF.x0 + 60 + i * 380} y={252} style={{fontFamily: TEXT, fontWeight: 700, fontSize: 56, letterSpacing: 6}} fill={S.white}>{['HEMAT', 'PROMO', 'HARGA', 'HEMAT', 'PROMO', 'HARGA', 'HEMAT'][i]}</text>
      ))}
      {SHELF.boards.map((by, b) => (
        <g key={b}>
          {/* back shadow band of the shelf above */}
          <rect x={SHELF.x0 - 400} y={by - 330} width={SHELF.x1 - SHELF.x0 + 800} height={18} fill="#CFC9B8" />
          {prods[b].map((p, i) => <Product key={i} kind={p.kind} x={p.x} y={by} w={p.w} h={p.h} c={p.c} c2={p.c2} word={p.word} uid={`pr${b}_${i}`} m={SHELF_M} />)}
          {/* board + rail */}
          <rect x={SHELF.x0 - 400} y={by} width={SHELF.x1 - SHELF.x0 + 800} height={SHELF.rail} fill="#F4F1EA" />
          <rect x={SHELF.x0 - 400} y={by} width={SHELF.x1 - SHELF.x0 + 800} height={6} fill={S.ink} />
          <rect x={SHELF.x0 - 400} y={by + SHELF.rail - 4} width={SHELF.x1 - SHELF.x0 + 800} height={8} fill={S.ink} />
          <rect x={SHELF.x0 - 400} y={by + SHELF.rail + 4} width={SHELF.x1 - SHELF.x0 + 800} height={14} fill="#CFC9B8" />
        </g>
      ))}
      {/* kick plate + floor */}
      <rect x={SHELF.x0 - 400} y={SHELF.floor - 120} width={SHELF.x1 - SHELF.x0 + 800} height={120} fill="#3A3833" />
      <rect x={SHELF.x0 - 400} y={SHELF.floor} width={SHELF.x1 - SHELF.x0 + 800} height={900} fill="#D6CFBF" />
      {Array.from({length: 14}, (_, i) => <rect key={i} x={SHELF.x0 - 400 + i * 220} y={SHELF.floor} width={3} height={900} fill="#C4BCA9" transform={`skewX(${-30 + i * 4})`} />)}
      {labels.map((l) => {
        const e = labelFx ? labelFx(l) : {};
        if (e === null) return null;
        return <PriceTag key={l.idx} x={l.x} y={l.y} w={150} price={l.price} name={l.name} fold={e.fold ?? 1} marks={e.marks} pop={e.pop} nine={e.nine} lift={false} />;
      })}
    </g>
  );
};

// ---------- the engraving rig in profile (same TajukLook) ----------
export const PROFILE = {eye: [222, 6] as Pt, brain: [-28, -118] as Pt, brainR: [196, 142] as Pt, nose: [342, 128] as Pt, mouth: [300, 214] as Pt};
const SKULL: Pt[] = [[-40, -300], [90, -288], [190, -232], [252, -140], [272, -40], [283, 2], [280, 30], [318, 92], [343, 128], [327, 146], [300, 151], [296, 172], [312, 192], [301, 207],
  [306, 226], [290, 246], [281, 264], [292, 300], [272, 334], [210, 356], [150, 366], [138, 420], [134, 520], [126, 600], [-136, 600], [-130, 440], [-150, 330], [-232, 220], [-284, 90], [-292, -60], [-242, -200], [-150, -278]];
const HAIR_SHORT: Pt[] = [[-160, -294], [-40, -318], [100, -306], [210, -246], [262, -150], [244, -120], [160, -168], [70, -150], [20, -104], [2, -24], [-60, -4], [-118, 120], [-170, 230], [-246, 190], [-300, 50], [-306, -80], [-262, -210]];
const HIJAB: Pt[] = [[270, -96], [264, -176], [204, -266], [92, -324], [-40, -338], [-172, -308], [-272, -218], [-320, -60], [-314, 110], [-276, 270], [-236, 440], [-230, 640], [240, 640], [236, 520], [220, 420], [250, 356],
  [262, 330], [190, 322], [128, 270], [96, 170], [92, 60], [112, -40], [160, -104], [222, -122]];
const SHOULDER: Pt[] = [[-150, 520], [-260, 560], [-360, 640], [-400, 760], [-400, 900], [420, 900], [420, 760], [390, 640], [300, 560], [160, 520]];
/**
 * Engraved head-and-shoulders in profile, facing +x. Local units: head centre at 0,0 (~600 tall to the collar).
 * brain 0…1 opens a round "window" in the skull showing an engraved brain; `inBrain` renders inside it (local coords).
 */
export const TajukProfile: React.FC<{id: string; look: TajukLook; t: number; x: number; y: number; s: number; screen?: number; brain?: number; inBrain?: React.ReactNode;
  mouth?: number; blinkSeed?: number; idle?: number}> = ({id, look: L, t, x, y, s, screen, brain = 0, inBrain, mouth = 0, blinkSeed = 3, idle = 1}) => {
  const m = useMemo(() => engraveMetrics(screen ?? s), [screen, s]);
  const geo = useMemo(() => ({skull: spline(SKULL, true) + ' Z', hair: spline(HAIR_SHORT, true) + ' Z', hijab: spline(HIJAB, true) + ' Z', sh: spline(SHOULDER, true) + ' Z',
    gyri: Array.from({length: 9}, (_, i) => {
      const pts: Pt[] = [];
      const yy = -0.75 + i * 0.19;
      for (let k = 0; k <= 7; k++) pts.push([(-0.9 + k * 0.26) * 168, (yy + Math.sin(k * 1.7 + i * 2.1) * 0.07) * 118]);
      return spline(pts);
    })}), []);
  const br = Math.sin(2 * Math.PI * 0.25 * t + blinkSeed) * idle;
  const nod = wiggle(t, 0.2, 1.1, blinkSeed) * idle;
  // irregular blink (0.1 s every 2–4 s)
  let at = 0.6 + rnd(blinkSeed) * 1.5, n = 0;
  while (at < t - 0.1 && n < 200) at += 2 + rnd(blinkSeed + ++n * 3.1) * 2;
  const blink = idle > 0 && t >= at && t < at + 0.1;
  const hij = L.hat === 'kerudung';
  const ink = S.ink;
  const [ex, ey] = PROFILE.eye;
  const bq = clamp01(brain);
  const [bx, by] = PROFILE.brain, [brx, bry] = PROFILE.brainR;
  const wr = ae.back(bq, 0, 1);
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) scale(${s})`}>
      {/* shoulders breathe */}
      <g transform={`translate(0 ${f1(br * 3)})`}>
        <Part uid={`${id}sh`} d={geo.sh} bb={[-400, 516, 420, 900]} fill={L.garmentColor} m={m} l1={0.3} l2={0.1} ang={60} tone
          over={<path d={`M -150 520 Q 0 600 160 520`} fill="none" stroke={ink} strokeWidth={m.contour} />} />
        {hij ? null : <path d={`M -150 522 Q -10 610 166 522 L 150 560 Q 0 640 -140 566 Z`} fill={L.accent} stroke={ink} strokeWidth={m.contour} strokeLinejoin="round" />}
      </g>
      <g transform={`rotate(${f1(nod)} 0 420)`}>
        <Part uid={`${id}sk`} d={geo.skull} bb={[-292, -300, 343, 600]} fill={L.skin} m={m} l1={0.22} l2={0.06} ang={66} spMul={1.15} hwMul={0.85}
          over={<path d={hatchLines([150, 240, 330, 360], 80, m.sp * 1.1)} stroke={ink} strokeWidth={m.hw} opacity={0.55} />} />
        {hij ? <Part uid={`${id}hjb`} d={geo.hijab} bb={[-320, -334, 276, 640]} fill={L.hatColor} m={m} l1={0.36} l2={0.12} ang={70}
          over={<path d="M -200 300 Q -120 420 -60 640 M -100 200 Q 0 380 60 640" fill="none" stroke={ink} strokeWidth={m.hw * 1.6} />} /> : null}
        {/* ear */}
        {hij ? null : (
          <g>
            <path d="M -18 -18 C 18 -40 40 10 22 54 C 10 84 -24 82 -30 60" fill={L.skin} stroke={ink} strokeWidth={m.contour} strokeLinejoin="round" />
            <path d="M -6 -2 C 14 -12 24 20 10 44" fill="none" stroke={ink} strokeWidth={m.hw * 1.6} strokeLinecap="round" />
          </g>
        )}
        {/* hair */}
        {!hij && L.hair !== 'none' ? (
          <g>
            {L.hair === 'bun' || L.hair === 'long' ? <circle cx={-250} cy={-180} r={72} fill={L.hairColor} stroke={ink} strokeWidth={m.contour} /> : null}
            <Part uid={`${id}hr`} d={geo.hair} bb={[-306, -318, 262, 230]} fill={L.hairColor} m={m} l1={0.5} l2={0.2} ang={-30}
              over={<path d={hatchLines([-306, -318, 262, 230], 112, m.sp * 1.4)} stroke={ink} strokeWidth={m.hw * 0.8} opacity={0.5} />} />
          </g>
        ) : null}
        {hij ? <path d={`M 238 -116 Q 150 -96 112 -30 Q 86 70 100 170 Q 124 268 190 314`} fill="none" stroke={ink} strokeWidth={m.contour * 1.6} strokeLinecap="round" /> : null}
        {/* face */}
        <path d={`M ${ex - 30} ${ey - 30} Q ${ex} ${ey - 44} ${ex + 34} ${ey - 30}`} fill="none" stroke={ink} strokeWidth={m.contour * 1.6} strokeLinecap="round" />
        {blink ? (
          <path d={`M ${ex - 16} ${ey} Q ${ex + 2} ${ey + 6} ${ex + 18} ${ey + 2}`} fill="none" stroke={ink} strokeWidth={m.contour * 1.2} strokeLinecap="round" />
        ) : (
          <g>
            <path d={`M ${ex - 16} ${ey} Q ${ex + 4} ${ey - 14} ${ex + 20} ${ey + 2} Q ${ex + 4} ${ey + 10} ${ex - 16} ${ey} Z`} fill="#F6F1E6" />
            <circle cx={ex + 10} cy={ey + 0.5} r={5.6} fill={ink} />
            <path d={`M ${ex - 18} ${ey + 1} Q ${ex + 4} ${ey - 16} ${ex + 22} ${ey + 2}`} fill="none" stroke={ink} strokeWidth={m.contour * 1.25} strokeLinecap="round" />
            <path d={`M ${ex - 8} ${ey + 8} Q ${ex + 6} ${ey + 11} ${ex + 16} ${ey + 5}`} fill="none" stroke={ink} strokeWidth={m.hw} />
          </g>
        )}
        <path d="M 316 142 Q 306 136 300 144" fill="none" stroke={ink} strokeWidth={m.contour} strokeLinecap="round" />
        <path d={`M 303 ${214 + mouth * 4} Q 290 ${218 + mouth * 10} 276 ${212}`} fill="none" stroke={ink} strokeWidth={m.contour} strokeLinecap="round" />
        <path d="M 270 232 Q 278 240 290 238" fill="none" stroke={ink} strokeWidth={m.hw} />
        {L.glasses ? (
          <g fill="none" stroke={ink} strokeWidth={m.contour}>
            <path d={`M ${ex - 22} ${ey - 16} L ${ex + 30} ${ey - 16} L ${ex + 28} ${ey + 16} L ${ex - 18} ${ey + 16} Z`} />
            <path d={`M ${ex - 22} ${ey - 10} L ${hij ? 230 : 10} ${ey - 16}`} />
          </g>
        ) : null}
        {/* brain window */}
        {bq > 0.003 ? (
          <g>
            <defs><clipPath id={`${id}bw`}><ellipse cx={bx} cy={by} rx={brx * wr} ry={bry * wr} /></clipPath></defs>
            <ellipse cx={bx + 6} cy={by + 9} rx={brx * wr} ry={bry * wr} fill="#3A3128" opacity={0.16} />
            <ellipse cx={bx} cy={by} rx={brx * wr} ry={bry * wr} fill="#F3EEE2" />
            <g clipPath={`url(#${id}bw)`}>
              <g transform={`translate(${bx} ${by})`}>
                <path d={spline([[-170, 10], [-150, -70], [-80, -112], [20, -118], [110, -96], [168, -40], [176, 30], [140, 92], [40, 116], [-70, 108], [-150, 70]], true) + ' Z'} fill="#E8B4A6" stroke={ink} strokeWidth={m.contour} />
                {geo.gyri.map((g, i) => <path key={i} d={g} fill="none" stroke="#9E5A50" strokeWidth={m.hw * 2.2} strokeLinecap="round" />)}
                <path d={hatchLines([-176, 20, 180, 120], 60, m.sp * 1.4)} stroke={ink} strokeWidth={m.hw} opacity={0.4} />
                <g>{inBrain}</g>
              </g>
            </g>
            <ellipse cx={bx} cy={by} rx={brx * wr} ry={bry * wr} fill="none" stroke={ink} strokeWidth={m.contour * 2} />
            <ellipse cx={bx} cy={by} rx={brx * wr + m.contour * 3} ry={bry * wr + m.contour * 3} fill="none" stroke={ink} strokeWidth={m.contour * 0.8} strokeDasharray="10 8" />
          </g>
        ) : null}
      </g>
    </g>
  );
};
/** World position of a profile-local point (incl. the idle nod). */
export const profileAt = (x: number, y: number, s: number, p: Pt): Pt => [x + p[0] * s, y + p[1] * s];

// ---------- the catalog dress ----------
const DRESS_R: Pt[] = [[0, 44], [40, 40], [84, 62], [96, 120], [80, 200], [70, 250], [92, 330], [150, 480], [190, 600], [96, 618], [0, 622]];
/** Engraved dress on a wooden hanger. (x, y) = hanger hook top. */
export const Dress: React.FC<{x: number; y: number; s?: number; color?: string; uid: string; t: number; seed?: number; screen?: number}> = ({x, y, s = 1, color = '#2F8C74', uid, t, seed = 1, screen}) => {
  const m = useMemo(() => engraveMetrics(screen ?? s), [screen, s]);
  const d = useMemo(() => {
    const pts: Pt[] = [...DRESS_R, ...DRESS_R.slice().reverse().map(([a, b]) => [-a, b] as Pt)];
    return spline(pts, true) + ' Z';
  }, []);
  const sleeve = (sd: number) => spline([[sd * 76, 58], [sd * 120, 70], [sd * 136, 116], [sd * 114, 150], [sd * 88, 126]], true) + ' Z';
  const sw = wiggle(t, 0.3, 1.3, seed);
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) scale(${s}) rotate(${f1(sw)})`}>
      <path d="M 0 0 Q 0 -30 20 -30 Q 36 -30 34 -14" fill="none" stroke={S.ink} strokeWidth={6} strokeLinecap="round" transform="translate(-17 30)" />
      <path d="M -140 76 Q -70 30 0 28 Q 70 30 140 76 L 136 86 Q 70 46 0 44 Q -70 46 -136 86 Z" fill="#B08A5A" stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />
      {[-1, 1].map((sd) => <Part key={sd} uid={`${uid}sl${sd}`} d={sleeve(sd)} bb={[-140, 54, 140, 154]} fill={color} m={m} l1={0.4} l2={0.14} ang={60} />)}
      <Part uid={`${uid}d`} d={d} bb={[-192, 38, 192, 624]} fill={color} m={m} l1={0.34} l2={0.12} ang={64} tone
        over={
          <g>
            <rect x={-100} y={232} width={200} height={30} fill={S.ink} opacity={0.85} />
            {[-0.62, -0.25, 0.12, 0.5].map((k, i) => <path key={i} d={`M ${f1(k * 60)} 270 Q ${f1(k * 120 + 10)} 440 ${f1(k * 170)} 612`} fill="none" stroke={S.ink} strokeWidth={m.hw * 1.5} />)}
            {[0, 1, 2].map((k) => <circle key={k} cx={0} cy={96 + k * 44} r={5.5} fill={S.white} stroke={S.ink} strokeWidth={m.hw} />)}
          </g>
        } />
      {[-1, 1].map((sd) => <path key={sd} d={`M 0 46 Q ${sd * 30} 40 ${sd * 46} 46 Q ${sd * 44} 78 ${sd * 10} 80 Q 0 64 0 46 Z`} fill={S.white} stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />)}
    </g>
  );
};
/** Catalog booklet cover (centre x,y; width w). */
export const Catalog: React.FC<{x: number; y: number; w?: number; rot?: number; t: number}> = ({x, y, w = 330, rot = 0, t}) => {
  const h = w * 1.36;
  const k = w / 330;
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)}) scale(${k.toFixed(4)})`}>
      <rect x={-165 + 8} y={-h / k / 2 + 12} width={330} height={h / k} fill="#3A3128" opacity={0.15} />
      <rect x={-165} y={-224} width={330} height={448} fill="#F6EFDF" stroke={S.ink} strokeWidth={3} />
      <rect x={-165} y={-224} width={330} height={92} fill={S.red} />
      <text x={0} y={-160} textAnchor="middle" style={{fontFamily: OLD, fontSize: 52, letterSpacing: 6}} fill={S.white}>KATALOG</text>
      <text x={0} y={-104} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 600, fontSize: 18, letterSpacing: 4}} fill={S.ink}>BUSANA PEREMPUAN</text>
      <Dress x={0} y={-82} s={0.44} uid="catd" t={t} seed={7} screen={0.5} />
      <rect x={-140} y={196} width={280} height={3} fill={S.ink} />
      <text x={0} y={186} textAnchor="middle" style={{fontFamily: OLD, fontSize: 22}} fill={S.ink}>Pesan lewat pos</text>
      <rect x={-165} y={-224} width={14} height={448} fill={S.ink} opacity={0.25} />
    </g>
  );
};

// ---------- old cash register ----------
export const REG = {key: [64, -214] as Pt, tray: [0, -66] as Pt, w: 340};
/** Engraved cash register (base centre on the counter at x,y). open 0…1 slides the drawer toward the camera; press 0…1 sinks the key. */
export const Register: React.FC<{x: number; y: number; s?: number; open?: number; press?: number; uid?: string; flag?: string; screen?: number; coinsLeft?: number}> = ({
  x, y, s = 1, open = 0, press = 0, uid = 'reg', flag = '9.999', screen, coinsLeft = 1,
}) => {
  const m = useMemo(() => engraveMetrics(screen ?? s), [screen, s]);
  const brass = '#C9A43E', dark = '#4A3F33';
  const o = clamp01(open);
  const dy = 44 * o, ds = 1 + 0.07 * o;
  const keys: Array<{x: number; y: number; n: string}> = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) keys.push({x: -96 + c * 40 + r * 6, y: -250 + r * 34, n: String((r * 5 + c + 1) % 10)});
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) scale(${s})`}>
      {/* crank */}
      <circle cx={186} cy={-170} r={20} fill={dark} stroke={S.ink} strokeWidth={m.contour} />
      <path d="M 186 -170 L 226 -120" stroke={S.ink} strokeWidth={10} strokeLinecap="round" />
      <circle cx={226} cy={-120} r={11} fill={brass} stroke={S.ink} strokeWidth={m.contour} />
      {/* display tower */}
      <Part uid={`${uid}tw`} d="M -96 -296 L -96 -384 Q 0 -440 96 -384 L 96 -296 Z" bb={[-98, -442, 98, -294]} fill={brass} m={m} l1={0.36} l2={0.12} />
      <rect x={-70} y={-372} width={140} height={58} fill="#F4F1E9" stroke={S.ink} strokeWidth={m.contour} />
      <text x={0} y={-330} textAnchor="middle" style={{fontFamily: HEAD, fontWeight: 900, fontSize: 40, fontVariantNumeric: 'lining-nums'}} fill={S.ink}>{flag}</text>
      <path d="M -40 -420 Q 0 -446 40 -420" fill="none" stroke={S.ink} strokeWidth={m.contour} />
      {/* keyboard body (slanted) */}
      <Part uid={`${uid}bd`} d="M -150 -296 L 150 -296 L 172 -126 L -172 -126 Z" bb={[-174, -298, 174, -124]} fill={dark} m={m} l1={0.3} l2={0.1} ang={50} />
      {keys.map((k, i) => {
        const pr = i === 3 ? press : 0;
        return (
          <g key={i}>
            <ellipse cx={k.x} cy={k.y + 6} rx={15} ry={12} fill={S.ink} />
            <ellipse cx={k.x} cy={k.y + pr * 5} rx={15} ry={12} fill={i === 3 ? S.white : '#EDE6D4'} stroke={S.ink} strokeWidth={m.contour * 0.8} />
            <text x={k.x} y={k.y + 5 + pr * 5} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 700, fontSize: 13}} fill={S.ink}>{k.n}</text>
          </g>
        );
      })}
      {/* cabinet */}
      <Part uid={`${uid}cb`} d="M -186 -126 L 186 -126 L 186 0 L -186 0 Z" bb={[-188, -128, 188, 2]} fill={brass} m={m} l1={0.36} l2={0.12} ang={60}
        over={<g>{[-150, 150].map((xx) => <circle key={xx} cx={xx} cy={-108} r={6} fill={S.ink} />)}</g>} />
      {/* drawer opening: tray interior revealed above the sliding face */}
      {o > 0.004 ? (
        <g>
          <rect x={-156 * ds} y={-96} width={312 * ds} height={dy + 6} fill="#2E2822" />
          <g clipPath={`url(#${uid}tr)`}>
            <defs><clipPath id={`${uid}tr`}><rect x={-156 * ds} y={-96} width={312 * ds} height={dy + 6} /></clipPath></defs>
            {[-1, 0, 1, 2].map((c) => <rect key={c} x={-150 + c * 78 + 40} y={-96} width={5} height={60} fill="#6B5A44" />)}
            {Array.from({length: 7}, (_, i) => (i < 7 * coinsLeft ? <ellipse key={i} cx={-130 + i * 20 + (i % 2) * 6} cy={-96 + dy * 0.6 + (i % 3) * 2} rx={14} ry={6} fill={brass} stroke={S.ink} strokeWidth={2} /> : null))}
            <rect x={40} y={-96 + dy * 0.3} width={90} height={14} fill="#C7B9D3" stroke={S.ink} strokeWidth={2} />
          </g>
        </g>
      ) : null}
      <g transform={`translate(0 ${f1(dy)}) scale(${ds.toFixed(4)} ${ds.toFixed(4)})`}>
        <rect x={-160} y={-96} width={320} height={86} fill="#B48E3A" stroke={S.ink} strokeWidth={m.contour} />
        <rect x={-140} y={-82} width={280} height={58} fill="none" stroke={S.ink} strokeWidth={m.contour * 0.7} />
        <path d={hatchLines([-160, -96, 160, -10], 70, m.sp * 1.4)} stroke={S.ink} strokeWidth={m.hw} opacity={0.35} />
        <rect x={-34} y={-62} width={68} height={16} rx={8} fill={dark} stroke={S.ink} strokeWidth={m.contour * 0.8} />
      </g>
    </g>
  );
};

/** Engraved hand reaching in from the right edge toward (x, y) (fingertips). q 0…1 reach, recoil handled by the caller. */
export const ReachHand: React.FC<{x: number; y: number; from?: Pt; skin?: string; sleeve?: string; uid?: string; s?: number; open?: number; screen?: number}> = ({
  x, y, from = [1300, 1200], skin = '#D4A57A', sleeve = '#3E4A5E', uid = 'rh', s = 1, open = 1, screen,
}) => {
  const m = engraveMetrics(screen ?? s);
  const ang = Math.atan2(y - from[1], x - from[0]);
  const wr: Pt = [x - Math.cos(ang) * 120 * s, y - Math.sin(ang) * 120 * s];
  const sl = capsule([from, wr], [58 * s, 50 * s]);
  const sd = 'M ' + sl.map(([a, b]) => `${f1(a)} ${f1(b)}`).join(' L ') + ' Z';
  const deg = (ang * 180) / Math.PI;
  return (
    <g>
      <Part uid={`${uid}sl`} d={sd} bb={[Math.min(from[0], wr[0]) - 60, Math.min(from[1], wr[1]) - 60, Math.max(from[0], wr[0]) + 60, Math.max(from[1], wr[1]) + 60]} fill={sleeve} m={m} l1={0.4} l2={0.14} ang={70} tone />
      <g transform={`translate(${f1(wr[0])} ${f1(wr[1])}) rotate(${f1(deg)}) scale(${s})`}>
        {[-1, 0, 1, 2].map((i) => {
          const a = (i - 0.5) * 16 * open;
          const len = [70, 82, 78, 64][i];
          return <path key={i} d={`M 60 ${-24 + i * 16} L ${f1(60 + Math.cos((a * Math.PI) / 180) * len)} ${f1(-24 + i * 16 + Math.sin((a * Math.PI) / 180) * len)}`} stroke={S.ink} strokeWidth={22} strokeLinecap="round" />;
        })}
        {[-1, 0, 1, 2].map((i) => {
          const a = (i - 0.5) * 16 * open;
          const len = [70, 82, 78, 64][i];
          return <path key={`f${i}`} d={`M 60 ${-24 + i * 16} L ${f1(60 + Math.cos((a * Math.PI) / 180) * len)} ${f1(-24 + i * 16 + Math.sin((a * Math.PI) / 180) * len)}`} stroke={skin} strokeWidth={16} strokeLinecap="round" />;
        })}
        <path d="M 0 -40 C 40 -50 76 -40 80 -10 C 84 30 60 54 20 50 C -10 46 -14 -30 0 -40 Z" fill={skin} stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />
        <path d="M 30 -38 C 50 -70 76 -70 84 -56" fill="none" stroke={S.ink} strokeWidth={22} strokeLinecap="round" />
        <path d="M 30 -38 C 50 -70 76 -70 84 -56" fill="none" stroke={skin} strokeWidth={16} strokeLinecap="round" />
        <path d={hatchLines([0, 10, 80, 50], 30, m.sp / s)} stroke={S.ink} strokeWidth={m.hw / s} opacity={0.5} />
      </g>
    </g>
  );
};

// ---------- the old shop ----------
export const SHOP = {counter: 1150, floor: 1500};
const JARS = Array.from({length: 22}, (_, i) => ({sh: i < 11 ? 0 : 1, x: -140 + (i % 11) * 128 + (i >= 11 ? 40 : 0), kind: (['jar', 'can', 'bottle', 'jar', 'box'] as ProductKind[])[(i * 7) % 5], c: PCOL[(i * 5) % PCOL.length], c2: PCOL[(i * 3 + 2) % PCOL.length]}));
/** Old general store: shelves of engraved jars, a hanging sign, a wooden counter (front face hides what's behind it). */
export const OldShopBack: React.FC<{t: number}> = ({t}) => (
  <g>
    <rect x={-800} y={-600} width={2700} height={3200} fill="#E8DFCB" />
    <path d={hatchLines([-800, -600, 1900, SHOP.counter], 90, 40)} stroke="#DCD1B8" strokeWidth={8} />
    {[430, 760].map((sy, k) => (
      <g key={k}>
        {JARS.filter((j) => j.sh === k).map((j, i) => {
          const [w0, w1, h0] = DIM[j.kind];
          return <Product key={i} kind={j.kind} x={j.x} y={sy} w={(w0 + w1) / 2} h={h0 * 0.72} c={j.c} c2={j.c2} word={['GULA', 'TEH', 'KOPI', 'BERAS', 'GARAM'][(i + k) % 5]} uid={`os${k}_${i}`} m={SHELF_M} />;
        })}
        <rect x={-800} y={sy} width={2700} height={30} fill="#8A6A44" />
        <rect x={-800} y={sy} width={2700} height={5} fill={S.ink} />
        <rect x={-800} y={sy + 28} width={2700} height={5} fill={S.ink} />
      </g>
    ))}
    {/* hanging sign */}
    <g transform={`translate(840 140) rotate(${f1(wiggle(t, 0.25, 1.4, 5))})`}>
      <path d="M -70 -150 L -60 0 M 70 -150 L 60 0" stroke={S.ink} strokeWidth={4} />
      <rect x={-130} y={0} width={260} height={100} fill="#F2E9D3" stroke={S.ink} strokeWidth={4} />
      <rect x={-118} y={12} width={236} height={76} fill="none" stroke={S.ink} strokeWidth={2} />
      <text x={0} y={70} textAnchor="middle" style={{fontFamily: OLD, fontSize: 56, letterSpacing: 8}} fill={S.ink}>TOKO</text>
    </g>
  </g>
);
export const ShopCounter: React.FC = () => (
  <g>
    <rect x={-800} y={SHOP.counter - 20} width={2700} height={26} fill="#9A7448" stroke={S.ink} strokeWidth={4} />
    <rect x={-800} y={SHOP.counter + 6} width={2700} height={SHOP.floor - SHOP.counter - 6} fill="#7E5B38" />
    <path d={hatchLines([-800, SHOP.counter + 6, 1900, SHOP.floor], 80, 9)} stroke={S.ink} strokeWidth={2.2} opacity={0.4} />
    {Array.from({length: 8}, (_, i) => <rect key={i} x={-760 + i * 340} y={SHOP.counter + 46} width={280} height={SHOP.floor - SHOP.counter - 90} fill="none" stroke={S.ink} strokeWidth={4} />)}
    <rect x={-800} y={SHOP.floor} width={2700} height={900} fill="#CDBF9F" />
    <rect x={-800} y={SHOP.floor} width={2700} height={6} fill={S.ink} />
    {Array.from({length: 10}, (_, i) => <rect key={i} x={-800} y={SHOP.floor + 40 + i * 44} width={2700} height={3} fill="#B5A684" />)}
  </g>
);

// ---------- charts ----------
export const ChartHead: React.FC<{t: number; at: number; title: string; sub?: string; x?: number; y?: number; size?: number; hl?: [number, number, number]; hlq?: number}> = ({t, at, title, sub, x = 540, y = 250, size = 72, hl, hlq = 0}) => {
  const q = ae.out(t, at - 0.2, at + 0.4);
  return (
    <g opacity={q} transform={`translate(0 ${f1((1 - q) * 24)})`}>
      {hl ? <Highlight x={hl[0]} y={y - 62} w={hl[1]} h={hl[2]} q={hlq} /> : null}
      <text x={x} y={y} textAnchor="middle" style={{fontFamily: HEAD, fontWeight: 900, fontSize: size}} fill={S.ink}>{title}</text>
      {sub ? <text x={x} y={y + size * 0.78} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 600, fontSize: 26, letterSpacing: 3}} fill={S.teal}>{sub}</text> : null}
    </g>
  );
};
/** Clean vertical bar (grows from base). */
export const Bar: React.FC<{x: number; base: number; w: number; h: number; color: string; label?: string; labelColor?: string; labelSize?: number; box?: number}> = ({x, base, w, h, color, label, labelColor = S.ink, labelSize = 40, box = 0}) => (
  <g>
    {box > 0.003 ? <rect x={x - w / 2 - 18} y={base + 14} width={(w + 36) * box} height={labelSize * 1.5} fill={S.yellow} /> : null}
    <rect x={x - w / 2} y={base - Math.max(0, h)} width={w} height={Math.max(0, h)} fill={color} />
    {label ? <text x={x} y={base + labelSize * 1.15} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 700, fontSize: labelSize}} fill={labelColor}>{label}</text> : null}
  </g>
);

// ---------- transitions (the look's grammar; sized to the frame via useFrame) ----------
const lid = (side: 'left' | 'top') => <div style={{position: 'absolute', background: '#3A3128', opacity: 0.14, ...(side === 'left' ? {left: -18, top: 0, bottom: 0, width: 18} : {left: 0, right: 0, top: -18, height: 18})}} />;
/** A solid colour slab sweeps right → left; A stays left of it, B appears right of it. */
export const SlabWipe: React.FC<{q: number; a: React.ReactNode; b: React.ReactNode; color?: string; width?: number}> = ({q, a, b, color = S.red, width: w0}) => {
  const {W} = useFrame();
  const width = w0 ?? W * 0.48;
  const L = lerp(W, -width, q);
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', inset: 0, clipPath: `inset(0 ${Math.max(0, W - L)}px 0 0)`}}>{a}</div>
      <div style={{position: 'absolute', inset: 0, clipPath: `inset(0 0 0 ${Math.max(0, L + width)}px)`, transform: `translateX(${(1 - q) * 160}px)`}}>{b}</div>
      <div style={{position: 'absolute', top: 0, bottom: 0, left: L, width, background: color}} />
    </AbsoluteFill>
  );
};
/** B slides up over A as a new paper sheet (flat lift edge); A eases up a little. */
export const SheetUp: React.FC<{q: number; a: React.ReactNode; b: React.ReactNode}> = ({q, a, b}) => {
  const {H} = useFrame();
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', inset: 0, transform: `translateY(${-q * H * 0.22}px)`}}>{a}</div>
      <div style={{position: 'absolute', inset: 0, transform: `translateY(${(1 - q) * (H + 40)}px)`}}>
        {lid('top')}
        <div style={{position: 'absolute', inset: 0, overflow: 'hidden'}}>{b}</div>
      </div>
    </AbsoluteFill>
  );
};
/** B pushes in from the right as a layer over A (A drifts left). */
export const PushIn: React.FC<{q: number; a: React.ReactNode; b: React.ReactNode}> = ({q, a, b}) => {
  const {W} = useFrame();
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', inset: 0, transform: `translateX(${-q * W / 3}px)`}}>{a}</div>
      <div style={{position: 'absolute', inset: 0, transform: `translateX(${(1 - q) * (W + 20)}px)`}}>
        {lid('left')}
        <div style={{position: 'absolute', inset: 0, overflow: 'hidden'}}>{b}</div>
      </div>
    </AbsoluteFill>
  );
};
/** Whip pan: both frames travel left on one continuous strip (pair it with MotionBlur). */
export const WhipPan: React.FC<{q: number; a: React.ReactNode; b: React.ReactNode; dir?: 1 | -1}> = ({q, a, b, dir = 1}) => {
  const {W} = useFrame();
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', inset: 0, overflow: 'hidden', transform: `translateX(${-q * W * dir}px)`}}>{a}</div>
      <div style={{position: 'absolute', inset: 0, overflow: 'hidden', transform: `translateX(${(1 - q) * W * dir}px)`}}>{b}</div>
    </AbsoluteFill>
  );
};

/** Headline in quotes, typed on, with a highlighter band behind part of it. */
export const QuoteLine: React.FC<{t: number; at: number; text: string; x?: number; y: number; size?: number; anchor?: 'start' | 'middle'; hl?: [number, number]; hlAt?: number; color?: string; dur?: number}> = ({
  t, at, text, x = 540, y, size = 96, anchor = 'middle', hl, hlAt, color = S.ink, dur = 0.45,
}) => {
  const op = ae.out(t, at - 0.04, at + 0.2);
  if (op <= 0.002) return null;
  return (
    <g opacity={op}>
      {hl ? <Highlight x={hl[0]} y={y - size * 0.62} w={hl[1]} h={size * 0.5} q={ae.out(t, hlAt ?? at + 0.3, (hlAt ?? at + 0.3) + 0.38)} /> : null}
      <TypeOn text={text} q={(t - at + 0.02) / dur} x={x} y={y} size={size} anchor={anchor} color={color} />
    </g>
  );
};
