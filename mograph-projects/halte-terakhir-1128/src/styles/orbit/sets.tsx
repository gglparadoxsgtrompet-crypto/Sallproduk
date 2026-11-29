import React from 'react';
import {AbsoluteFill} from 'remotion';
import {rnd, useFrame} from '../shared';
import type {Frame} from '../shared';
import {ae, lerp, wiggle} from '../motion';
import {clamp01, crescent, HEAD, makeStars, popScale, RK, Stars, TEXT, tone} from './kit';
import {IconPin} from './props';

// ORBIT SETS — the reusable worlds of the full episodes, all flat (no gradients / glows / blur / filters):
//   camera: Cam (+ rotation, cx/cy), camT, toS, framed, zoomCam (zoom-about interpolation), camPath, glide (one continuous take),
//           drift, equivCam, lockCam (ride along a spinning planet), Svg, Iris, Slide
//   space:  SpaceBack (screen-space blobs + stars, can wheel round a point), Globe (real orthographic spin of lon/lat continents,
//           view elevation 0..90 = side view .. pole view, equator draw-on, axis, spin arrow, pins), globePt, Sun, OrbitPath
//   ground: RimGround (land/sea arcs on a little planet), onRim, rimPt, House, Palm, Tugu, Cloud, Boat, LimbTown
//   rooms:  RoomSet (living room: sofa, lamp, clock, window with sky; `ext` widens it for 16:9), Sofa, HouseShell (dollhouse
//           cutaway around a nested room, same `ext`)
//   flight: Airliner (side view, cutaway hook, morph-to-disc), CabinSet (seat row interior), SkyBack (day sky with cloud parallax)
//   data:   SpeedCard (eased counter ≤ 20 Hz), Arrow, Card, Check/Cross badges, DotGrid, BathScale, BrakePedal, Speedo
// Every component is a pure function of t; clip ids (when used) are derived from t so MotionBlur copies never collide.
// Landscape: a Cam's pose lands at (cx ?? 540, cy ?? 960); framed(cam, useFrame()) moves it to the centre of a 1920×1080
// frame, which then simply sees ≈ 1.8× more world width and 0.56× the height at the same s. Svg / SpaceBack / SkyBack /
// Slide size themselves to the frame.

const f = (n: number) => n.toFixed(2);
const D2R = Math.PI / 180;
export type P2 = [number, number];

// =============================================================== camera
/** World point (x, y) lands at the screen point (cx ?? 540, cy ?? 960), scaled by s and turned by r (deg). */
export type Cam = {x: number; y: number; s: number; r?: number; cx?: number; cy?: number};
export const camT = (c: Cam) =>
  `translate(${c.cx ?? 540} ${c.cy ?? 960}) rotate(${(-(c.r ?? 0)).toFixed(3)}) scale(${c.s.toFixed(5)}) translate(${(-c.x).toFixed(3)} ${(-c.y).toFixed(3)})`;
export const toS = (c: Cam, x: number, y: number): P2 => {
  const a = -(c.r ?? 0) * D2R, dx = (x - c.x) * c.s, dy = (y - c.y) * c.s;
  return [(c.cx ?? 540) + dx * Math.cos(a) - dy * Math.sin(a), (c.cy ?? 960) + dx * Math.sin(a) + dy * Math.cos(a)];
};
/** Put a camera's pose at the centre of the frame being rendered (portrait leaves it unchanged). Apply it LAST
 * (after glide / drift / lockCam — zoomCam and glide return plain poses). */
export const framed = (c: Cam, fr: Frame): Cam => ({...c, cx: fr.cx, cy: fr.cy});
/** Zoom from c0 to c1 with log scale; the centre moves so world points slide linearly on screen (no drifting "swim"). */
export const zoomCam = (t: number, a: number, b: number, c0: Cam, c1: Cam, e: (t: number, a: number, b: number) => number = ae.ease): Cam => {
  const q = e(t, a, b);
  const s = Math.exp(lerp(Math.log(c0.s), Math.log(c1.s), q));
  const w = Math.abs(c1.s - c0.s) < 1e-6 ? q : (1 / s - 1 / c0.s) / (1 / c1.s - 1 / c0.s);
  return {x: lerp(c0.x, c1.x, w), y: lerp(c0.y, c1.y, w), s, r: lerp(c0.r ?? 0, c1.r ?? 0, q)};
};
/** Chain of zoomCam segments: keys [{t, cam, e}] (the easing of key i is used on the way into it). */
export const camPath = (t: number, keys: Array<{t: number; c: Cam; e?: (t: number, a: number, b: number) => number}>): Cam => {
  if (t <= keys[0].t) return keys[0].c;
  for (let i = 1; i < keys.length; i++) if (t < keys[i].t) return zoomCam(t, keys[i - 1].t, keys[i].t, keys[i - 1].c, keys[i].c, keys[i].e);
  return keys[keys.length - 1].c;
};
/** Visual distance between two camera poses (log-zoom + screen-normalised pan + turn) — used to time a glide. */
export const camDist = (a: Cam, b: Cam) => {
  const sm = Math.sqrt(a.s * b.s);
  return Math.abs(Math.log(b.s / a.s)) + (Math.hypot(b.x - a.x, b.y - a.y) * sm) / 1080 + Math.abs((b.r ?? 0) - (a.r ?? 0)) / 60;
};
/** The same view expressed in another world: `from` (world A) and `to` (world B) render the identical screen. */
export const equivCam = (c: Cam, from: Cam, to: Cam): Cam => {
  const k = from.s / to.s;
  return {x: to.x + (c.x - from.x) * k, y: to.y + (c.y - from.y) * k, s: c.s / k, r: c.r};
};
export type GlideKey = {t: number; c: Cam};
const glideCache = new WeakMap<GlideKey[], {D: number[]; m: number[]}>();
/** ONE continuous camera take: key poses joined by zoom-about segments; time → travelled distance is a monotone PCHIP
 * curve, so the camera's speed is C1-continuous across keys and never drops to zero inside the path (never parked, never
 * snaps). Keys must all differ (no holds — make "holds" a slow push). */
export const glide = (t: number, keys: GlideKey[]): Cam => {
  let pre = glideCache.get(keys);
  if (!pre) {
    const D = [0];
    for (let i = 1; i < keys.length; i++) D.push(D[i - 1] + Math.max(1e-4, camDist(keys[i - 1].c, keys[i].c)));
    const n = keys.length, h = keys.slice(1).map((k, i) => k.t - keys[i].t), d = h.map((hh, i) => (D[i + 1] - D[i]) / hh);
    const m = new Array(n).fill(0);
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
    pre = {D, m};
    glideCache.set(keys, pre);
  }
  const {D, m} = pre;
  if (t <= keys[0].t) return keys[0].c;
  if (t >= keys[keys.length - 1].t) return keys[keys.length - 1].c;
  let i = 0;
  while (t > keys[i + 1].t) i++;
  const hh = keys[i + 1].t - keys[i].t, u = (t - keys[i].t) / hh;
  const dd = (2 * u ** 3 - 3 * u ** 2 + 1) * D[i] + (u ** 3 - 2 * u ** 2 + u) * hh * m[i] + (-2 * u ** 3 + 3 * u ** 2) * D[i + 1] + (u ** 3 - u ** 2) * hh * m[i + 1];
  const q = Math.max(0, Math.min(1, (dd - D[i]) / (D[i + 1] - D[i])));
  return zoomCam(q, 0, 1, keys[i].c, keys[i + 1].c, (x) => x);
};
/** Constant slow handheld-free drift, in SCREEN pixels whatever the zoom. */
export const drift = (c: Cam, t: number, amp = 5, seed = 1): Cam => ({...c, x: c.x + wiggle(t, 0.08, amp, seed) / c.s, y: c.y + wiggle(t, 0.065, amp * 0.8, seed + 3) / c.s});
/** Ride along a planet spinning by `deg` around (cx, cy): the camera turns with it by the fraction w. */
export const lockCam = (c: Cam, cx: number, cy: number, deg: number, w: number): Cam => {
  const a = deg * w * D2R;
  const dx = c.x - cx, dy = c.y - cy;
  return {...c, x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a), r: (c.r ?? 0) + deg * w};
};

/** Full-frame SVG layer (1080×1920 portrait, 1920×1080 landscape). */
export const Svg: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {W, H} = useFrame();
  return <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0, overflow: 'hidden'}}>{children}</svg>;
};
/** Circular reveal (CSS clip — no SVG ids). */
export const Iris: React.FC<{cx: number; cy: number; r: number; children: React.ReactNode}> = ({cx, cy, r, children}) =>
  r <= 0.5 ? null : (
    <AbsoluteFill style={{clipPath: r > 2400 ? undefined : `circle(${r.toFixed(2)}px at ${cx.toFixed(2)}px ${cy.toFixed(2)}px)`}}>{children}</AbsoluteFill>
  );
/** Camera-pan transition between two full frames laid side by side (dx, dy = direction the camera travels). */
export const Slide: React.FC<{q: number; dx?: number; dy?: number; a: React.ReactNode; b: React.ReactNode}> = ({q, dx = 1, dy = 0, a, b}) => {
  const {W, H} = useFrame();
  return (
    <>
      <AbsoluteFill style={{transform: `translate(${(-q * W * dx).toFixed(2)}px, ${(-q * H * dy).toFixed(2)}px)`}}>{a}</AbsoluteFill>
      <AbsoluteFill style={{transform: `translate(${((1 - q) * W * dx).toFixed(2)}px, ${((1 - q) * H * dy).toFixed(2)}px)`}}>{b}</AbsoluteFill>
    </>
  );
};

// =============================================================== space backdrop (screen space)
const BG_STARS = makeStars(170, -500, -500, 2080, 2920, 77);
const BLOBS = Array.from({length: 14}).map((_, i) => ({x: -300 + rnd(91 + i * 3.3) * 1680, y: -300 + rnd(57 + i * 7.1) * 2520, r: 110 + rnd(13 + i * 1.9) * 280}));
// landscape: the same field laid across 1920×1080 (+ margin so a wheeling field never shows an edge)
const BG_STARS_W = makeStars(190, -700, -700, 3320, 2480, 77);
const BLOBS_W = Array.from({length: 14}).map((_, i) => ({x: -300 + rnd(91 + i * 3.3) * 2520, y: -300 + rnd(57 + i * 7.1) * 1680, r: 110 + rnd(13 + i * 1.9) * 280}));
/** Deep space: flat blobs + stars, sized to the frame. `wheel` (deg) turns the star field around (wx, wy) — shows a
 * co-rotating camera (default pivot: bottom centre). */
export const SpaceBack: React.FC<{t: number; wheel?: number; wx?: number; wy?: number; base?: string; tint?: string[]}> = ({
  t, wheel = 0, wx, wy, base = RK.space, tint = [RK.space2, RK.space3],
}) => {
  const fr = useFrame();
  const px = wx ?? fr.cx, py = wy ?? fr.pick(1640, 980);
  return (
    <Svg>
      <rect x={0} y={0} width={fr.W} height={fr.H} fill={base} />
      <g transform={`rotate(${f(wheel * 0.6)} ${f(px)} ${f(py)}) translate(${f(wiggle(t, 0.03, 30, 2))} ${f(-t * 3)})`}>
        {(fr.wide ? BLOBS_W : BLOBS).map((b, i) => <circle key={i} cx={b.x} cy={b.y} r={b.r} fill={tint[i % tint.length]} />)}
      </g>
      <g transform={`rotate(${f(wheel)} ${f(px)} ${f(py)}) translate(${f(-t * 4)} ${f(-t * 2)})`}>
        <Stars stars={fr.wide ? BG_STARS_W : BG_STARS} />
      </g>
    </Svg>
  );
};

// =============================================================== GLOBE (orthographic, real spin)
type LL = [number, number];
const LAND: Array<{pts: LL[]; col: string}> = [
  {col: 'land', pts: [[-165, 65], [-140, 70], [-100, 72], [-80, 68], [-62, 56], [-66, 45], [-80, 31], [-97, 19], [-106, 22], [-118, 33], [-125, 48], [-140, 59], [-160, 58]]},
  {col: 'land', pts: [[-80, 10], [-60, 9], [-35, -6], [-40, -22], [-58, -38], [-70, -55], [-74, -40], [-72, -18], [-82, -4]]},
  {col: 'land', pts: [[-10, 36], [-6, 44], [-10, 52], [5, 60], [20, 70], [60, 73], [100, 77], [140, 72], [170, 66], [160, 58], [141, 51], [131, 41], [122, 31], [109, 20], [105, 9], [99, 14], [91, 22], [80, 9], [72, 20], [58, 24], [50, 29], [37, 34], [26, 40], [10, 38]]},
  {col: 'land', pts: [[-17, 20], [-6, 35], [10, 37], [32, 31], [44, 12], [51, 11], [40, -15], [32, -28], [20, -35], [12, -18], [9, 4], [-8, 5], [-16, 12]]},
  {col: 'sand', pts: [[-12, 19], [0, 29], [20, 30], [31, 27], [34, 18], [15, 14], [0, 15]]},
  {col: 'land', pts: [[114, -22], [130, -12], [142, -11], [146, -19], [153, -28], [147, -38], [138, -35], [116, -34]]},
  {col: 'sand', pts: [[121, -24], [132, -20], [140, -24], [138, -31], [125, -30]]},
  {col: 'land', pts: [[108.8, 1.8], [109.2, -1.5], [110.5, -3.2], [114, -4], [116.5, -2.5], [118.8, 1], [117.5, 5], [116, 7], [113, 4], [111, 2.2]]},
  {col: 'land', pts: [[95, 5.5], [98, 4], [104, -2], [106, -5.8], [104.5, -5.9], [101, -2.4], [97, 1.6], [95, 4]]},
  {col: 'land', pts: [[105.5, -6], [108, -6.4], [112, -6.8], [114.5, -7.8], [110, -8.4], [106, -7.2]]},
  {col: 'land', pts: [[119, -5.5], [120, 0], [122, 1.5], [125, 1.3], [121.5, 0], [123, -4], [121, -5.2]]},
  {col: 'land', pts: [[131, -1], [138, -1.5], [145, -4], [150, -10], [141, -9], [137, -5], [132, -3]]},
  {col: 'land', pts: [[-50, 60], [-44, 60], [-22, 70], [-20, 80], [-40, 83], [-60, 78], [-55, 68]]},
  {col: 'land', pts: [[130, 31], [136, 34], [141, 38], [142, 44], [140, 41], [136, 36], [130, 33]]},
  {col: 'ice', pts: Array.from({length: 24}).map((_, i) => [i * 15, 80 + 1.2 * Math.sin(i * 1.7)] as LL)},
];
const densify = (pts: LL[], step = 3): LL[] => {
  const out: LL[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    let dl = b[0] - a[0];
    if (dl > 180) dl -= 360;
    if (dl < -180) dl += 360;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dl), Math.abs(b[1] - a[1])) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + (dl * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
};
const LAND_D = LAND.map((l) => ({col: l.col, pts: densify(l.pts)}));
export type GlobeView = {x: number; y: number; r: number; lon0: number; el?: number; tilt?: number};
/** Project lon/lat to screen-local [x, y, z] (z > 0 = facing us) for a globe of radius 1. el = view elevation (deg). */
const proj = (lon: number, lat: number, lon0: number, el: number) => {
  const L = (lon - lon0) * D2R, la = lat * D2R, e = el * D2R;
  const X = Math.cos(la) * Math.sin(L), Y = Math.sin(la), Z = Math.cos(la) * Math.cos(L);
  const y2 = Y * Math.cos(e) - Z * Math.sin(e), z2 = Z * Math.cos(e) + Y * Math.sin(e);
  return [X, -y2, z2] as [number, number, number];
};
/** Where a lon/lat point sits on screen (world units), and whether it faces us (z). */
export const globePt = (v: GlobeView, lon: number, lat: number): [number, number, number] => {
  const [X, Y, Z] = proj(lon, lat, v.lon0, v.el ?? 15);
  const a = (v.tilt ?? 0) * D2R;
  return [v.x + v.r * (X * Math.cos(a) - Y * Math.sin(a)), v.y + v.r * (X * Math.sin(a) + Y * Math.cos(a)), Z];
};
const smooth = (p: P2[]) => {
  const n = p.length;
  const m = (i: number): P2 => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2];
  let d = `M ${f(m(n - 1)[0])} ${f(m(n - 1)[1])}`;
  for (let i = 0; i < n; i++) {
    const q = m(i);
    d += ` Q ${f(p[i][0])} ${f(p[i][1])} ${f(q[0])} ${f(q[1])}`;
  }
  return d + ' Z';
};
const CLOUDS = Array.from({length: 11}).map((_, i) => ({lon: -170 + i * 33 + rnd(i * 2.1) * 14, lat: -30 + rnd(i * 4.3 + 1) * 80, w: 0.16 + rnd(i * 7.7) * 0.1}));
export const GLOBE_COL = {sea: '#3B6CFF', seaS: '#2F57D6', land: '#7FD13B', sand: '#F0C75E', ice: '#F4F6FF', night: '#1F2E9E', hi: '#9FC0FF', halo1: RK.space3, halo2: RK.space4};

export const Globe: React.FC<GlobeView & {
  t: number; landQ?: number; equator?: number; axis?: number; spinArrow?: number; clouds?: boolean; halo?: number;
  pins?: Array<{lon: number; lat: number; q: number; color?: string; size?: number}>;
}> = ({x, y, r, lon0, el = 15, tilt = 0, t, landQ = 1, equator = 0, axis = 0, spinArrow = 0, clouds = true, halo = 1, pins = []}) => {
  const land = LAND_D.map((l, i) => {
    const P = l.pts.map(([lo, la]) => proj(lo, la, lon0, el));
    if (P.every((p) => p[2] < 0)) return null;
    const pts = P.map(([X, Y, Z]): P2 => {
      if (Z >= 0) return [X * r, Y * r];
      const k = Math.hypot(X, Y) || 1;
      return [(X / k) * r, (Y / k) * r];
    });
    return <path key={i} d={smooth(pts)} fill={GLOBE_COL[l.col as 'land']} />;
  });
  const eqPts: P2[] = [];
  if (equator > 0) for (let lo = -180; lo <= 180; lo += 4) {
    const [X, Y, Z] = proj(lo, 0, lon0, el);
    if (Z > 0.02) eqPts.push([X * r, Y * r]);
  }
  eqPts.sort((a, b) => a[0] - b[0]);
  const np = proj(0, 90, lon0, el);
  return (
    <g transform={`translate(${f(x)} ${f(y)})`}>
      {halo > 0.001 && <circle r={r * (1 + 0.18 * halo)} fill={GLOBE_COL.halo1} />}
      {halo > 0.001 && <circle r={r * (1 + 0.08 * halo)} fill={GLOBE_COL.halo2} />}
      <g transform={`rotate(${f(tilt)})`}>
        {axis > 0.001 && <path d={`M 0 ${f(r)} L 0 ${f(r + r * 0.34 * axis)}`} stroke={RK.white} strokeWidth={r * 0.022} strokeLinecap="round" opacity={0.85} />}
      </g>
      <circle r={r} fill={GLOBE_COL.sea} />
      <g transform={`rotate(${f(tilt)}) scale(${f(Math.max(0.001, landQ))})`}>
        {land}
        {clouds && CLOUDS.map((c, i) => {
          const [X, Y, Z] = proj(c.lon + t * 4, c.lat, lon0, el);
          if (Z < 0.12) return null;
          const k = 0.45 + 0.55 * Z, w = c.w * r;
          return (
            <g key={i} transform={`translate(${f(X * r)} ${f(Y * r)}) rotate(${f(-tilt)}) scale(${f(k)})`}>
              <rect x={-w / 2} y={-w * 0.1} width={w} height={w * 0.22} rx={w * 0.11} fill="#EAF2FF" />
              <circle cx={-w * 0.12} cy={-w * 0.06} r={w * 0.15} fill="#EAF2FF" />
              <circle cx={w * 0.14} cy={-w * 0.02} r={w * 0.11} fill="#EAF2FF" />
            </g>
          );
        })}
      </g>
      <path d={crescent(0, 0, r, 0, r * 0.34)} fill={GLOBE_COL.night} opacity={0.5} />
      <path d={crescent(0, 0, r, 200, r * 0.06)} fill={GLOBE_COL.hi} />
      <g transform={`rotate(${f(tilt)})`}>
        {equator > 0.001 && eqPts.length > 2 && (
          <path d={`M ${eqPts.map((p) => `${f(p[0])} ${f(p[1])}`).join(' L ')}`} stroke={RK.yellow} strokeWidth={r * 0.022} fill="none" strokeLinecap="round"
            pathLength={1} strokeDasharray={`${equator.toFixed(4)} 2`} />
        )}
        {axis > 0.001 && np[2] > 0 && (
          <>
            <path d={`M 0 ${f(np[1] * r)} L 0 ${f(np[1] * r - (r * 1.38 + np[1] * r) * axis)}`} stroke={RK.white} strokeWidth={r * 0.022} strokeLinecap="round" />
            <circle cx={0} cy={np[1] * r} r={r * 0.03 * axis} fill={RK.white} />
          </>
        )}
        {spinArrow > 0.001 && (() => {
          const cy = -r * 1.2, rx = r * 0.44, ry = Math.max(r * 0.07, r * 0.44 * Math.sin(el * D2R)), sw = r * 0.04;
          const a0 = 200, a1 = a0 + 300 * spinArrow;
          const pt = (a: number): P2 => [Math.cos(a * D2R) * rx, cy + Math.sin(a * D2R) * ry];
          const pts = Array.from({length: 40}).map((_, k) => pt(a0 + ((a1 - a0) * k) / 39));
          const e = pt(a1), e2 = pt(a1 - 4);
          const ang = Math.atan2(e[1] - e2[1], e[0] - e2[0]);
          return (
            <g>
              <path d={`M ${pts.map((p) => `${f(p[0])} ${f(p[1])}`).join(' L ')}`} stroke={RK.cyan} strokeWidth={sw} fill="none" strokeLinecap="round" />
              <path d={`M ${f(e[0] + Math.cos(ang) * sw * 1.6)} ${f(e[1] + Math.sin(ang) * sw * 1.6)} L ${f(e[0] + Math.cos(ang + 2.3) * sw * 1.9)} ${f(e[1] + Math.sin(ang + 2.3) * sw * 1.9)} L ${f(e[0] + Math.cos(ang - 2.3) * sw * 1.9)} ${f(e[1] + Math.sin(ang - 2.3) * sw * 1.9)} Z`} fill={RK.cyan} />
            </g>
          );
        })()}
        {pins.map((p, i) => {
          const [X, Y, Z] = proj(p.lon, p.lat, lon0, el);
          const q = p.q * clamp01(Z * 5);
          if (q <= 0.01) return null;
          const sz = (p.size ?? 0.16) * r;
          return (
            <g key={i} transform={`translate(${f(X * r)} ${f(Y * r)}) rotate(${f(-tilt)}) scale(${f((q * sz) / 100)}) translate(0 -52)`}>
              <IconPin color={p.color ?? RK.magenta} />
            </g>
          );
        })}
      </g>
    </g>
  );
};

/** Flat banded sun with slowly turning rays. */
export const Sun: React.FC<{x: number; y: number; r: number; t: number}> = ({x, y, r, t}) => (
  <g transform={`translate(${f(x)} ${f(y)})`}>
    <g transform={`rotate(${f(t * 4)})`}>
      {Array.from({length: 16}).map((_, i) => (
        <path key={i} d={`M ${f(-r * 0.12)} ${f(-r * 1.08)} L 0 ${f(-r * (i % 2 ? 1.32 : 1.42))} L ${f(r * 0.12)} ${f(-r * 1.08)} Z`} fill={i % 2 ? '#FF8A3D' : '#FFB347'} transform={`rotate(${i * 22.5})`} />
      ))}
    </g>
    <circle r={r * 1.1} fill="#E2563F" />
    <circle r={r} fill="#FF8A3D" />
    <circle r={r * 0.84} fill="#FFB347" />
    <circle r={r * 0.66} fill="#FFD27A" />
    <path d={crescent(0, 0, r * 0.66, 215, r * 0.1)} fill="#FFE9B0" />
    <path d={crescent(0, 0, r, 35, r * 0.14)} fill="#F2733A" />
  </g>
);

/** Dashed orbit ellipse (flows slowly). */
export const OrbitPath: React.FC<{cx: number; cy: number; a: number; b: number; t: number; w?: number; q?: number; color?: string}> = ({cx, cy, a, b, t, w = 12, q = 1, color = RK.ring}) => (
  <ellipse cx={cx} cy={cy} rx={a} ry={b} fill="none" stroke={color} strokeWidth={w} strokeDasharray={`${w * 2.4} ${w * 2.2}`} strokeDashoffset={-t * w * 3}
    opacity={q} strokeLinecap="round" />
);

// =============================================================== ground props (local: origin = ground point, up = −y)
export const House: React.FC<{x?: number; y?: number; w: number; h: number; wall?: string; roof?: string; side?: number; lit?: boolean; door?: boolean; lean?: number}> = ({
  x = 0, y = 0, w, h, wall = '#F2D29B', roof = '#E2563F', side = 0.36, lit = true, door = true, lean = 0,
}) => {
  const sw = w * side, sk = sw * 0.42, rh = h * 0.62;
  const wS = tone(wall, -0.22), rS = tone(roof, -0.25), rH = tone(roof, 0.22);
  const win = lit ? '#FFD23F' : '#5A6BD8';
  return (
    <g transform={`translate(${f(x)} ${f(y)}) skewX(${f(lean)})`}>
      {/* side face */}
      <path d={`M ${f(w / 2)} 0 L ${f(w / 2 + sw)} ${f(-sk)} L ${f(w / 2 + sw)} ${f(-h - sk)} L ${f(w / 2)} ${f(-h)} Z`} fill={wS} />
      {/* roof slope over the side */}
      <path d={`M 0 ${f(-h - rh)} L ${f(sw)} ${f(-h - rh - sk)} L ${f(w / 2 + sw + w * 0.06)} ${f(-h - sk + h * 0.04)} L ${f(w / 2 + w * 0.06)} ${f(-h + h * 0.04)} Z`} fill={roof} />
      <path d={`M 0 ${f(-h - rh)} L ${f(sw)} ${f(-h - rh - sk)} L ${f(sw + w * 0.05)} ${f(-h - rh - sk + h * 0.06)} L ${f(w * 0.05)} ${f(-h - rh + h * 0.06)} Z`} fill={rH} />
      {/* front wall + gable */}
      <rect x={-w / 2} y={-h} width={w} height={h} fill={wall} />
      <path d={`M ${f(-w / 2 - w * 0.06)} ${f(-h + h * 0.04)} L 0 ${f(-h - rh)} L ${f(w / 2 + w * 0.06)} ${f(-h + h * 0.04)} Z`} fill={rS} />
      <path d={`M ${f(-w / 2 + w * 0.04)} ${f(-h)} L 0 ${f(-h - rh + h * 0.1)} L ${f(w / 2 - w * 0.04)} ${f(-h)} Z`} fill={wall} />
      <circle cx={0} cy={-h - rh * 0.38} r={w * 0.06} fill={win} />
      {/* windows + door */}
      <rect x={-w * 0.38} y={-h * 0.72} width={w * 0.24} height={h * 0.3} rx={w * 0.02} fill={win} />
      <rect x={-w * 0.38} y={-h * 0.6} width={w * 0.24} height={h * 0.035} fill={tone(wall, -0.3)} />
      {door ? (
        <rect x={w * 0.08} y={-h * 0.62} width={w * 0.24} height={h * 0.62} rx={w * 0.03} fill={tone(roof, -0.4)} />
      ) : (
        <rect x={w * 0.14} y={-h * 0.72} width={w * 0.24} height={h * 0.3} rx={w * 0.02} fill={win} />
      )}
      <rect x={-w / 2} y={-h * 0.08} width={w} height={h * 0.08} fill={wS} />
    </g>
  );
};

export const Palm: React.FC<{x?: number; y?: number; h: number; t: number; seed?: number; bend?: number; color?: string}> = ({x = 0, y = 0, h, t, seed = 1, bend = 0, color = '#2FAE6A'}) => {
  const sw = wiggle(t, 0.3, 3, seed) + bend;
  const tx = Math.sin((sw + 8) * D2R) * h * 0.5, ty = -h;
  const dark = tone(color, -0.28);
  return (
    <g transform={`translate(${f(x)} ${f(y)})`}>
      <path d={`M ${f(-h * 0.04)} 0 Q ${f(tx * 0.2)} ${f(-h * 0.5)} ${f(tx - h * 0.025)} ${f(ty)} L ${f(tx + h * 0.025)} ${f(ty)} Q ${f(tx * 0.2 + h * 0.05)} ${f(-h * 0.5)} ${f(h * 0.04)} 0 Z`} fill="#B8743F" />
      {[0.3, 0.55, 0.8].map((k) => <rect key={k} x={tx * k * k - h * 0.035} y={-h * k} width={h * 0.07} height={h * 0.015} fill="#8E5530" />)}
      <g transform={`translate(${f(tx)} ${f(ty)}) rotate(${f(sw * 1.6)})`}>
        {[-150, -110, -70, -30, 10, 50].map((a, i) => {
          const L = h * (i % 2 ? 0.46 : 0.54), aa = a + wiggle(t - i * 0.05, 0.4, 5, seed + i);
          const ex = Math.cos(aa * D2R) * L, ey = Math.sin(aa * D2R) * L * 0.75 + L * 0.18;
          return (
            <path key={i} d={`M 0 0 Q ${f(ex * 0.5)} ${f(ey * 0.5 - L * 0.32)} ${f(ex)} ${f(ey)} Q ${f(ex * 0.45)} ${f(ey * 0.5 - L * 0.08)} 0 ${f(h * 0.02)} Z`} fill={i % 2 ? dark : color} />
          );
        })}
        <circle cx={-h * 0.03} cy={h * 0.05} r={h * 0.045} fill="#8E5530" />
        <circle cx={h * 0.04} cy={h * 0.06} r={h * 0.04} fill="#6E3F22" />
      </g>
    </g>
  );
};

/** Equator monument (generic obelisk + ringed sphere) — Pontianak marker. */
export const Tugu: React.FC<{x?: number; y?: number; h: number}> = ({x = 0, y = 0, h}) => (
  <g transform={`translate(${f(x)} ${f(y)})`}>
    <rect x={-h * 0.22} y={-h * 0.1} width={h * 0.44} height={h * 0.1} fill="#C9C3DE" />
    {[-0.12, 0.08].map((dx) => <path key={dx} d={`M ${f(h * dx)} ${f(-h * 0.1)} L ${f(h * (dx + 0.015))} ${f(-h * 0.72)} L ${f(h * (dx + 0.05))} ${f(-h * 0.72)} L ${f(h * (dx + 0.065))} ${f(-h * 0.1)} Z`} fill="#E9E5F5" />)}
    <circle cx={0} cy={-h * 0.84} r={h * 0.12} fill="#FFD23F" />
    <ellipse cx={0} cy={-h * 0.84} rx={h * 0.2} ry={h * 0.05} fill="none" stroke="#FF8A3D" strokeWidth={h * 0.03} />
    <path d={`M ${f(-h * 0.015)} ${f(-h * 0.96)} L 0 ${f(-h * 1.08)} L ${f(h * 0.015)} ${f(-h * 0.96)} Z`} fill="#E9E5F5" />
  </g>
);

export const Cloud: React.FC<{x: number; y: number; w: number; color?: string; shade?: string}> = ({x, y, w, color = '#F4F6FF', shade}) => (
  <g transform={`translate(${f(x)} ${f(y)})`}>
    <rect x={-w / 2} y={-w * 0.08} width={w} height={w * 0.24} rx={w * 0.12} fill={shade ?? tone(color, -0.12)} />
    <circle cx={-w * 0.18} cy={-w * 0.06} r={w * 0.17} fill={color} />
    <circle cx={w * 0.08} cy={-w * 0.12} r={w * 0.22} fill={color} />
    <circle cx={w * 0.3} cy={-w * 0.02} r={w * 0.13} fill={color} />
    <rect x={-w / 2} y={-w * 0.08} width={w} height={w * 0.16} rx={w * 0.08} fill={color} />
  </g>
);

export const Boat: React.FC<{x?: number; y?: number; w: number; t: number; color?: string}> = ({x = 0, y = 0, w, t, color = '#FF6B5E'}) => {
  const rk = wiggle(t, 0.5, 4, 3);
  return (
    <g transform={`translate(${f(x)} ${f(y + wiggle(t, 0.6, w * 0.03, 2))}) rotate(${f(rk)})`}>
      <rect x={-w * 0.04} y={-w * 0.62} width={w * 0.05} height={w * 0.56} fill="#6E3F22" />
      <path d={`M ${f(w * 0.03)} ${f(-w * 0.58)} L ${f(w * 0.36)} ${f(-w * 0.12)} L ${f(w * 0.03)} ${f(-w * 0.12)} Z`} fill={RK.white} />
      <path d={`M ${f(-w * 0.04)} ${f(-w * 0.5)} L ${f(-w * 0.3)} ${f(-w * 0.14)} L ${f(-w * 0.04)} ${f(-w * 0.14)} Z`} fill={RK.yellow} />
      <path d={`M ${f(-w / 2)} ${f(-w * 0.1)} L ${f(w / 2)} ${f(-w * 0.1)} L ${f(w * 0.36)} ${f(w * 0.08)} L ${f(-w * 0.36)} ${f(w * 0.08)} Z`} fill={color} />
      <path d={`M ${f(w * 0.1)} ${f(-w * 0.1)} L ${f(w / 2)} ${f(-w * 0.1)} L ${f(w * 0.36)} ${f(w * 0.08)} L ${f(w * 0.06)} ${f(w * 0.08)} Z`} fill={tone(color, -0.25)} />
    </g>
  );
};

// =============================================================== little-planet rim (pole view: equator = rim)
/** Transform that stands a local drawing on the rim of a planet centred (cx, cy) with radius R at angle a (deg, clockwise from top). */
export const onRim = (cx: number, cy: number, R: number, a: number, h = 0) => `translate(${f(cx)} ${f(cy)}) rotate(${f(a)}) translate(0 ${f(-(R + h))})`;
export const rimPt = (cx: number, cy: number, R: number, a: number, h = 0): P2 => [cx + Math.sin(a * D2R) * (R + h), cy - Math.cos(a * D2R) * (R + h)];
const arcPath = (cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) => {
  const p = (r: number, a: number) => rimPt(cx, cy, r, a);
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
  return `M ${f(x0)} ${f(y0)} A ${f(r1)} ${f(r1)} 0 ${large} 1 ${f(x1)} ${f(y1)} L ${f(x2)} ${f(y2)} A ${f(r0)} ${f(r0)} 0 ${large} 0 ${f(x3)} ${f(y3)} Z`;
};
/** Ground band of a little planet: a land arc (grass lip + soil) and a sea arc with rolling crests. rot = planet spin (deg). */
export const RimGround: React.FC<{cx: number; cy: number; R: number; rot: number; t: number; land: [number, number]; sea: [number, number]; slosh?: number}> = ({
  cx, cy, R, rot, t, land, sea, slosh = 0,
}) => {
  const L0 = land[0] + rot, L1 = land[1] + rot, S0 = sea[0] + rot, S1 = sea[1] + rot;
  const crests = 16;
  return (
    <g>
      <path d={arcPath(cx, cy, R - 70, R + 4, L0, L1)} fill="#C9784A" />
      <path d={arcPath(cx, cy, R - 70, R - 44, L0, L1)} fill="#A65E3A" />
      <path d={arcPath(cx, cy, R - 10, R + 16, L0 - 0.4, L1 + 0.4)} fill="#6FC13A" />
      <path d={arcPath(cx, cy, R + 8, R + 16, L0, L1)} fill="#8FDB4A" />
      <path d={arcPath(cx, cy, R - 60, R + 6, S0, S1)} fill="#2FA3E8" />
      <path d={arcPath(cx, cy, R - 60, R - 34, S0, S1)} fill="#2286CC" />
      {Array.from({length: crests}).map((_, i) => {
        const u = (i + ((t * 0.35) % 1)) / crests;
        const a = S0 + (S1 - S0) * u;
        const sl = slosh * Math.sin(u * Math.PI);
        const hh = 6 + 5 * Math.sin(t * 2.4 + i * 1.3) + sl * 60;
        const [px, py] = rimPt(cx, cy, R, a, hh);
        return <ellipse key={i} cx={px} cy={py} rx={13} ry={5 + sl * 8} transform={`rotate(${f(a)} ${f(px)} ${f(py)})`} fill="#9BE6FF" />;
      })}
    </g>
  );
};

/** Tiny town strip standing on a limb (side-view globe top) — used in the room → planet pull-out; q < 1 sinks it. */
export const LimbTown: React.FC<{cx: number; cy: number; R: number; t: number; q: number; skip?: number}> = ({cx, cy, R, t, q, skip = 0.9}) => {
  if (q <= 0.001) return null;
  const items: Array<{a: number; k: 'h' | 'p' | 't'; s: number; c?: string}> = [
    {a: -9.2, k: 'p', s: 1.1}, {a: -7.6, k: 'h', s: 0.9, c: '#FF8FB8'}, {a: -6.1, k: 'h', s: 1.05, c: '#9BE6FF'}, {a: -4.6, k: 'p', s: 0.9},
    {a: -3.4, k: 'h', s: 0.95, c: '#C79BFF'}, {a: -2.1, k: 'h', s: 0.85, c: '#FFD23F'}, {a: 2.1, k: 'h', s: 0.9, c: '#4EE3A8'}, {a: 3.2, k: 'p', s: 1},
    {a: 4.5, k: 't', s: 1}, {a: 6, k: 'h', s: 1.05, c: '#FFB13B'}, {a: 7.5, k: 'h', s: 0.85, c: '#FF8FB8'}, {a: 8.8, k: 'p', s: 1.2},
  ];
  return (
    <g>
      {items.filter((it) => Math.abs(it.a) > skip).map((it, i) => {
        const s = q * it.s;
        return (
          <g key={i} transform={`${onRim(cx, cy, R, it.a, -0.6)} scale(${f(s)})`}>
            {it.k === 'h' && <House w={12} h={9} wall={it.c} roof="#E2563F" />}
            {it.k === 'p' && <Palm h={20} t={t} seed={i} />}
            {it.k === 't' && <Tugu h={26} />}
          </g>
        );
      })}
    </g>
  );
};

// =============================================================== ROOM (local 1080 × 1920, floor line y = 1600)
export const ROOM_FLOOR = 1600;
const ROOM_STARS = makeStars(40, 150, 340, 360, 540, 5);
/** Night living room in Pontianak: window (night sky, optional speed streaks), curtains, clock, frame, lamp, sofa, rug, plant.
 * `ext` (landscape) widens the room by that many units on each side (x −40−ext … 1120+ext) and furnishes the new wall:
 * a bookshelf on the left, a door + small poster on the right. ext 0 = the portrait room, unchanged. */
export const RoomSet: React.FC<{t: number; streak?: number; children?: React.ReactNode; front?: React.ReactNode; moon?: React.ReactNode; ext?: number}> = ({t, streak = 0, children, front, moon, ext = 0}) => {
  const sec = Math.floor(t) + ae.back(t % 1, 0, 0.18);
  const wall = '#3E2A7A', wall2 = '#4A3390', floor = '#2A1D57';
  const X0 = -40 - ext, WW = 1160 + 2 * ext;
  return (
    <g>
      <rect x={X0} y={-40} width={WW} height={2000} fill={wall} />
      {/* lamp light pool on the wall (flat polygon) */}
      <path d={ext > 0 ? 'M 900 360 L 1100 360 L 1250 1260 L 760 1260 Z' : 'M 900 360 L 1120 360 L 1120 1260 L 760 1260 Z'} fill={wall2} />
      <rect x={X0} y={1240} width={WW} height={30} fill="#33236A" />
      {ext >= 220 && <RoomWideExtras t={t} ext={ext} />}
      {/* window */}
      <rect x={118} y={300} width={430} height={640} rx={14} fill="#F4E2C0" />
      <rect x={142} y={324} width={382} height={592} rx={6} fill={RK.space} />
      <g>
        <Stars stars={ROOM_STARS} />
        {moon}
        {streak > 0.001 && Array.from({length: 14}).map((_, i) => {
          const y = 350 + rnd(i * 3.7) * 540, len = 60 + rnd(i * 1.3) * 140;
          const x = 520 - (((t * (900 + rnd(i * 5.1) * 700) + rnd(i * 9.1) * 600) % 760) - 120);
          const x0 = Math.max(146, x), x1 = Math.min(520, x + len * streak);
          return x1 > x0 + 4 ? <rect key={i} x={x0} y={y} width={x1 - x0} height={6} rx={3} fill={i % 3 ? RK.starDim : RK.cyan} /> : null;
        })}
      </g>
      <rect x={326} y={324} width={14} height={592} fill="#F4E2C0" />
      <rect x={142} y={604} width={382} height={14} fill="#F4E2C0" />
      <rect x={100} y={930} width={466} height={26} rx={8} fill="#E5CFA6" />
      {/* curtains */}
      {[[60, 1], [606, -1]].map(([cx, s], i) => (
        <g key={i} transform={`translate(${cx} 0) scale(${s} 1)`}>
          <rect x={-10} y={262} width={540 * 0 + 20} height={20} fill="#FFB13B" />
          <path d={`M 0 280 L 110 280 C 96 520 ${118 + wiggle(t, 0.2, 6, i)} 760 78 1020 L 0 1020 Z`} fill="#FF6B5E" />
          <path d={`M 64 280 L 110 280 C 96 520 ${118 + wiggle(t, 0.2, 6, i)} 760 78 1020 L 46 1020 C 70 760 60 520 64 280 Z`} fill="#E0504A" />
          <rect x={4} y={720} width={100} height={18} rx={9} fill="#FFD23F" />
        </g>
      ))}
      <rect x={30} y={262} width={610} height={16} rx={8} fill="#FFB13B" />
      {/* clock */}
      <g transform="translate(800 420)">
        <circle r={86} fill="#F4E2C0" />
        <circle r={72} fill={RK.white} />
        {Array.from({length: 12}).map((_, i) => <rect key={i} x={-3} y={-66} width={6} height={i % 3 ? 10 : 18} rx={3} fill={RK.ink} transform={`rotate(${i * 30})`} />)}
        <rect x={-4} y={-40} width={8} height={44} rx={4} fill={RK.ink} transform={`rotate(${f(-50 + t * 0.6)})`} />
        <rect x={-3} y={-56} width={6} height={60} rx={3} fill={RK.ink} transform={`rotate(${f(70 + t * 6)})`} />
        <rect x={-1.5} y={-60} width={3} height={68} fill={RK.magenta} transform={`rotate(${f(sec * 6)})`} />
        <circle r={7} fill={RK.magenta} />
      </g>
      {/* framed planet poster */}
      <g transform="translate(800 640)">
        <rect x={-110} y={-76} width={220} height={152} rx={8} fill="#F4E2C0" />
        <rect x={-96} y={-62} width={192} height={124} fill={RK.space2} />
        <circle cx={-10} cy={0} r={38} fill={RK.orange} />
        <ellipse cx={-10} cy={0} rx={70} ry={14} fill="none" stroke={RK.yellow} strokeWidth={7} />
        <circle cx={58} cy={-34} r={9} fill={RK.cyan} />
      </g>
      {/* floor */}
      <rect x={X0} y={ROOM_FLOOR - 230} width={WW} height={800} fill={floor} />
      {Array.from({length: 6}).map((_, i) => <rect key={i} x={X0} y={ROOM_FLOOR - 170 + i * 92} width={WW} height={4} fill="#231850" />)}
      <rect x={X0} y={ROOM_FLOOR - 236} width={WW} height={14} fill="#523B9E" />
      <ellipse cx={560} cy={ROOM_FLOOR + 40} rx={500} ry={92} fill="#C2367A" />
      <ellipse cx={560} cy={ROOM_FLOOR + 40} rx={410} ry={66} fill="#E04A8E" />
      <ellipse cx={560} cy={ROOM_FLOOR + 40} rx={300} ry={44} fill="#C2367A" />
      {/* floor lamp */}
      <g transform={`translate(1000 ${ROOM_FLOOR - 40})`}>
        <ellipse cx={0} cy={0} rx={54} ry={12} fill="#1E1540" />
        <rect x={-6} y={-760} width={12} height={760} fill="#1E1540" />
        <path d="M -90 -760 L 90 -760 L 60 -900 L -60 -900 Z" fill="#FFD23F" />
        <path d="M 30 -760 L 90 -760 L 60 -900 L 22 -900 Z" fill="#F2B42C" />
      </g>
      {children}
      {/* plant */}
      <g transform={`translate(110 ${ROOM_FLOOR + 160})`}>
        {[-60, -25, 10, 40, -95].map((a, i) => {
          const sw = wiggle(t, 0.25, 3, i + 4);
          return (
            <g key={i} transform={`rotate(${f(a + sw)})`}>
              <rect x={-4} y={-300} width={8} height={240} fill="#1E8A55" />
              <ellipse cx={0} cy={-330} rx={70} ry={92} fill={i % 2 ? '#2FAE6A' : '#26965B'} />
              <path d="M 0 -420 L 0 -250" stroke="#1E8A55" strokeWidth={6} />
            </g>
          );
        })}
        <path d="M -90 -90 L 90 -90 L 70 60 L -70 60 Z" fill="#FF8A3D" />
        <path d="M 30 -90 L 90 -90 L 70 60 L 22 60 Z" fill="#E06F2A" />
        <rect x={-100} y={-104} width={200} height={26} rx={10} fill="#FFB13B" />
      </g>
      {front}
    </g>
  );
};

/** Wall furniture for a widened room (drawn on the wall, behind the floor band): bookshelf left, door + poster right. */
const RoomWideExtras: React.FC<{t: number; ext: number}> = ({t, ext}) => {
  const bx = -40 - ext + Math.max(40, ext * 0.18), bw = Math.min(300, ext - 90), top = 660, bot = ROOM_FLOOR - 180;
  const books = ['#FF6B5E', '#FFD23F', '#4EE3A8', '#2EE0F0', '#FF8A1F', '#C79BFF', '#FF3D8B', '#A6E22E'];
  const dx = 1120 + Math.max(50, ext * 0.25), dw = Math.min(240, ext - 110);
  return (
    <g>
      {/* bookshelf */}
      <rect x={bx} y={top} width={bw} height={bot - top} rx={10} fill="#6A3FA0" />
      <rect x={bx + bw - 22} y={top} width={22} height={bot - top} fill="#55308A" />
      {[0, 1, 2, 3].map((r) => {
        const sy = top + 40 + r * ((bot - top - 60) / 4), sh = (bot - top - 60) / 4 - 22;
        let x = bx + 22;
        const row: React.ReactNode[] = [];
        for (let k = 0; x < bx + bw - 56; k++) {
          const w = 18 + Math.round(rnd(r * 13 + k * 3.7) * 16), h = sh * (0.72 + rnd(r * 7 + k * 1.9) * 0.28), c = books[(r * 3 + k) % books.length];
          row.push(<rect key={k} x={x} y={sy + sh - h} width={w} height={h} rx={3} fill={c} />);
          row.push(<rect key={`s${k}`} x={x + w - 5} y={sy + sh - h} width={5} height={h} fill={tone(c, -0.25)} />);
          x += w + 4;
        }
        return (
          <g key={r}>
            <rect x={bx + 14} y={sy - 6} width={bw - 36} height={sh + 6} fill="#3A2266" />
            {row}
            <rect x={bx} y={sy + sh} width={bw} height={14} fill="#8A5BC4" />
          </g>
        );
      })}
      <circle cx={bx + bw * 0.5} cy={top - 50} r={34} fill={RK.yellow} />
      <path d={crescent(bx + bw * 0.5, top - 50, 34, 40, 10)} fill={tone(RK.yellow, -0.25)} />
      <rect x={bx + bw * 0.5 - 40} y={top - 22} width={80} height={22} rx={6} fill="#FF8A3D" />
      {/* door */}
      <rect x={dx - 18} y={560} width={dw + 36} height={bot - 560 + 20} rx={14} fill="#F4E2C0" />
      <rect x={dx} y={578} width={dw} height={bot - 578 + 20} rx={8} fill="#7A4AB8" />
      <rect x={dx + dw - 26} y={578} width={26} height={bot - 578 + 20} fill="#6A3FA0" />
      {[0, 1].map((i) => <rect key={i} x={dx + 28} y={620 + i * 300} width={dw - 82} height={240} rx={10} fill="#8A5BC4" />)}
      <circle cx={dx + 34} cy={1010} r={14} fill={RK.yellow} />
      {/* small poster above the door handle side */}
      <g transform={`translate(${f(dx + dw / 2)} 360) rotate(${f(wiggle(t, 0.1, 1.2, 9))})`}>
        <rect x={-90} y={-110} width={180} height={220} rx={8} fill="#F4E2C0" />
        <rect x={-76} y={-96} width={152} height={192} fill={RK.teal} />
        <circle cx={0} cy={-10} r={48} fill={RK.cyan} />
        <path d={crescent(0, -10, 48, 40, 14)} fill={tone(RK.cyan, -0.3)} />
        <rect x={-50} y={58} width={100} height={14} rx={7} fill={RK.yellow} />
      </g>
    </g>
  );
};

/** Sofa (local origin = floor point under the seat's centre). Seat top = y −154 for a person at scale 1.6. */
export const Sofa: React.FC<{x: number; y: number; w?: number; color?: string}> = ({x, y, w = 720, color = '#FF6B5E'}) => {
  const sh = tone(color, -0.22), hi = tone(color, 0.25);
  return (
    <g transform={`translate(${f(x)} ${f(y)})`}>
      <rect x={-w / 2 + 30} y={-430} width={w - 60} height={300} rx={46} fill={sh} />
      <rect x={-w / 2 + 48} y={-412} width={(w - 96) / 2 - 8} height={250} rx={36} fill={color} />
      <rect x={8} y={-412} width={(w - 96) / 2 - 8} height={250} rx={36} fill={color} />
      <rect x={-w / 2 + 64} y={-404} width={(w - 96) / 2 - 40} height={14} rx={7} fill={hi} />
      <rect x={24} y={-404} width={(w - 96) / 2 - 40} height={14} rx={7} fill={hi} />
      <rect x={-w / 2 + 40} y={-176} width={w - 80} height={70} rx={26} fill={color} />
      <rect x={-w / 2 + 40} y={-176} width={w - 80} height={14} rx={7} fill={hi} />
      <rect x={-w / 2 + 30} y={-116} width={w - 60} height={96} rx={16} fill={sh} />
      <rect x={-w / 2} y={-290} width={90} height={270} rx={36} fill={color} />
      <rect x={w / 2 - 90} y={-290} width={90} height={270} rx={36} fill={sh} />
      <rect x={-w / 2} y={-290} width={90} height={18} rx={9} fill={hi} />
      <rect x={-w / 2 + 40} y={-22} width={22} height={22} fill="#1E1540" />
      <rect x={w / 2 - 62} y={-22} width={22} height={22} fill="#1E1540" />
    </g>
  );
};

/** Outside of the hero's house around a nested room box (0..1080 × 0..1920 local). Cut edge reads as a dollhouse.
 * `ext` = the same widening as RoomSet's (landscape), so the cut edge still frames the room. */
export const HouseShell: React.FC<{t: number; children: React.ReactNode; ext?: number}> = ({t, children, ext = 0}) => {
  const L = -300 - ext, R = 1380 + ext, top = -720 - ext * 0.5;
  return (
    <g>
      <path d={`M ${L} 20 L 540 ${top} L ${R} 20 Z`} fill="#E2563F" />
      <path d={`M 540 ${top} L ${R} 20 L ${R - 80} 20 L 540 ${top + 70} Z`} fill="#B8432F" />
      <path d={`M ${L} 20 L 540 ${top} L 560 ${top + 20} L ${L + 50} 20 Z`} fill="#FF8A6B" />
      <rect x={480} y={-560 - ext * 0.25} width={120} height={170} rx={60} fill="#FFD23F" />
      <rect x={533} y={-560 - ext * 0.25} width={14} height={170} fill="#E5CFA6" />
      <rect x={-160 - ext} y={-20} width={1400 + 2 * ext} height={2060} fill="#F2D29B" />
      <rect x={1100 + ext} y={-20} width={140} height={2060} fill="#D9B57E" />
      <rect x={-60 - ext} y={-60} width={1200 + 2 * ext} height={2080} fill="#F4E8CF" />
      <rect x={-36 - ext} y={-36} width={1152 + 2 * ext} height={1992} fill="#D8C6A4" />
      {children}
      <rect x={L} y={2000} width={1680 + 2 * ext} height={90} fill="#C9784A" />
      <rect x={L} y={2000} width={1680 + 2 * ext} height={26} fill="#8FDB4A" />
      <Palm x={-230 - ext} y={2010} h={900} t={t} seed={7} />
      <Palm x={1330 + ext} y={2010} h={760} t={t} seed={9} />
    </g>
  );
};

// =============================================================== flight
/** Day sky with layered cloud parallax drifting left (= flying right). speed in px/s at layer 1. */
export const SkyBack: React.FC<{t: number; speed?: number; dark?: number}> = ({t, speed = 260}) => {
  const {W, H, wide} = useFrame();
  const ky = H / 1920; // landscape: the same bands squeezed into 1080 px; more clouds across the width
  const n = (k: number) => (wide ? Math.round(k * 1.7) : k);
  const layer = (n: number, y0: number, h: number, w: number, k: number, col: string, seed: number) =>
    Array.from({length: n}).map((_, i) => {
      const span = W + w * 2;
      const x = ((((rnd(seed + i * 3.1) * span - t * speed * k) % span) + span) % span) - w;
      return <Cloud key={i} x={x} y={(y0 + rnd(seed + i * 1.7) * h) * ky} w={w * (0.7 + rnd(seed + i * 5.3) * 0.6) * (wide ? 0.8 : 1)} color={col} shade={tone(col, -0.1)} />;
    });
  return (
    <Svg>
      <rect x={0} y={0} width={W} height={H} fill="#3B7BF0" />
      <rect x={0} y={1180 * ky} width={W} height={H - 1180 * ky} fill="#5592F5" />
      <rect x={0} y={1500 * ky} width={W} height={H - 1500 * ky} fill="#6FA6F7" />
      {layer(n(5), 140, 400, 220, 0.25, '#7FB2FA', 3)}
      {layer(n(5), 1100, 300, 260, 0.45, '#A9CCFF', 8)}
      {layer(n(6), 1460, 300, 320, 0.8, '#DCEBFF', 13)}
      {layer(n(4), 1700, 200, 420, 1.3, '#F4F8FF', 21)}
    </Svg>
  );
};

export const PLANE = {len: 880, h: 170, cut: {x: -10, y: -80, w: 90, h: 160}};
/** Side-view airliner (local: centre of fuselage at 0,0, nose to +x). `cut` = function drawing the cutaway content
 * (already clipped to PLANE.cut, receives the clip id). morph 0..1 turns the fuselage into a planet disc of radius `disc`. */
export const Airliner: React.FC<{t: number; idKey: string; cutOpen?: number; cutCx?: number; cutCy?: number; cut?: React.ReactNode; morph?: number; disc?: number; livery?: string}> = ({
  t, idKey, cutOpen = 0, cutCx = 35, cutCy = -18, cut, morph = 0, disc = 300, livery = RK.magenta,
}) => {
  const m = morph, mp = ae.in(m, 0, 0.6), keep = 1 - mp;
  const W = lerp(PLANE.len, disc * 2, ae.ease(m, 0.1, 1)), H = lerp(PLANE.h, disc * 2, ae.ease(m, 0.1, 1));
  const rx = lerp(PLANE.h / 2, disc, ae.ease(m, 0.1, 1));
  const body = m > 0 ? `rgb(${[255, 255, 255].map((v, i) => Math.round(v + ([59, 108, 255][i] - v) * ae.ease(m, 0.2, 1))).join(',')})` : '#FFFFFF';
  const c = PLANE.cut;
  const cid = `cut-${idKey}`, iid = `iris-${idKey}`;
  return (
    <g>
      {m > 0.001 && (
        <>
          <circle r={disc * 1.18 * ae.out(m, 0.5, 1)} fill={GLOBE_COL.halo1} />
          <circle r={disc * 1.08 * ae.out(m, 0.45, 1)} fill={GLOBE_COL.halo2} />
        </>
      )}
      {keep > 0.001 && (
        <g transform={`scale(${f(keep)})`}>
          {/* far wing + stabiliser */}
          <path d="M 40 -40 L -70 -150 L -120 -150 L -60 -40 Z" fill="#C9D3F0" />
          <path d="M -330 -40 L -400 -100 L -430 -100 L -390 -40 Z" fill="#C9D3F0" />
          {/* tail fin */}
          <path d="M -300 -70 L -400 -300 L -330 -300 L -210 -70 Z" fill={livery} />
          <path d="M -330 -300 L -400 -300 L -390 -276 L -320 -276 Z" fill={tone(livery, 0.3)} />
          <circle cx={-325} cy={-200} r={28} fill={RK.white} />
          <circle cx={-325} cy={-200} r={16} fill={RK.yellow} />
        </g>
      )}
      {/* fuselage */}
      {m <= 0.001 ? (
        <path d={`M -440 -50 Q -440 -85 -380 -85 L 330 -85 Q 450 -85 450 0 Q 450 85 330 85 L -300 85 Q -380 85 -440 20 Z`} fill={body} />
      ) : (
        <rect x={-W / 2} y={-H / 2} width={W} height={H} rx={rx} fill={body} />
      )}
      {keep > 0.001 && (
        <g transform={`scale(${f(keep)})`}>
          <path d="M -440 -10 Q -380 60 -300 85 L 330 85 Q 420 85 445 30 L -440 30 Z" fill="#DCE2F5" />
          <rect x={-420} y={20} width={860} height={14} fill={livery} />
          <rect x={-420} y={36} width={860} height={8} fill={RK.yellow} />
          {Array.from({length: 22}).map((_, i) => {
            const x = -330 + i * 32;
            if (x > c.x - 18 && x < c.x + c.w + 10 && cutOpen > 0.02) return null;
            return <rect key={i} x={x} y={-34} width={16} height={24} rx={8} fill="#5A6BD8" />;
          })}
          <path d="M 372 -52 Q 410 -52 428 -26 L 384 -22 Z" fill="#5A6BD8" />
          <rect x={250} y={-58} width={30} height={70} rx={8} fill="none" stroke="#C9D3F0" strokeWidth={4} />
          {/* near wing + engine */}
          <path d="M 70 30 L -110 190 L -60 190 L 170 30 Z" fill="#E9EDFA" />
          <path d="M 70 30 L -110 190 L -88 190 L 100 30 Z" fill="#C9D3F0" />
          <rect x={-30} y={96} width={150} height={56} rx={28} fill="#E9EDFA" />
          <rect x={-30} y={128} width={150} height={24} rx={12} fill="#C9D3F0" />
          <ellipse cx={120} cy={124} rx={14} ry={26} fill="#3A3A6A" />
          <path d="M -300 -40 L -380 30 L -350 30 L -250 -40 Z" fill="#E9EDFA" />
          {/* cutaway */}
          {cutOpen > 0.001 && (
            <>
              <defs>
                <clipPath id={cid}><rect x={c.x} y={c.y} width={c.w} height={c.h} rx={6} /></clipPath>
                <clipPath id={iid}><circle cx={cutCx} cy={cutCy} r={cutOpen * 140} /></clipPath>
              </defs>
              <g clipPath={`url(#${iid})`}>
                <rect x={c.x - 6} y={c.y - 6} width={c.w + 12} height={c.h + 12} rx={9} fill="#9AA6D6" />
                <g clipPath={`url(#${cid})`}>{cut}</g>
              </g>
            </>
          )}
        </g>
      )}
      {m > 0.001 && (
        <>
          <path d={crescent(0, 0, disc, 0, disc * 0.34)} fill={GLOBE_COL.night} opacity={0.5 * ae.ease(m, 0.6, 1)} />
          <path d={crescent(0, 0, disc, 200, disc * 0.06)} fill={GLOBE_COL.hi} opacity={ae.ease(m, 0.6, 1)} />
        </>
      )}
    </g>
  );
};

// cabin seat row interior (local 1080 × 1920): floor y = 1720
export const CABIN_FLOOR = 1720;
/** One seat row seen from the aisle: overhead bins, big window with sky flying past, seat back, tray table. */
export const CabinSet: React.FC<{t: number; children?: React.ReactNode; front?: React.ReactNode; tray?: number}> = ({t, children, front, tray = 1}) => {
  const winX = 250, winY = 560, winW = 250, winH = 360;
  return (
    <g>
      <rect x={-40} y={-40} width={1160} height={2000} fill="#D9D4F7" />
      {/* bins */}
      <rect x={-40} y={-40} width={1160} height={380} fill="#EEEAFF" />
      <rect x={-40} y={300} width={1160} height={44} fill="#BDB4EC" />
      {[0, 1].map((i) => <rect key={i} x={40 + i * 540} y={70} width={480} height={200} rx={22} fill="#F8F6FF" />)}
      {[0, 1].map((i) => <rect key={i} x={240 + i * 540} y={230} width={80} height={16} rx={8} fill="#BDB4EC" />)}
      <rect x={-40} y={344} width={1160} height={60} fill="#C9C1F0" />
      {[200, 520, 840].map((x) => <circle key={x} cx={x} cy={374} r={14} fill={RK.yellow} />)}
      {/* window */}
      <rect x={winX - 34} y={winY - 34} width={winW + 68} height={winH + 68} rx={120} fill="#B9B1EA" />
      <rect x={winX} y={winY} width={winW} height={winH} rx={100} fill="#4DA8FF" />
      <g>
        {Array.from({length: 4}).map((_, i) => {
          const span = 700, x = ((((rnd(i * 4.1) * span - t * 320) % span) + span) % span) + winX - 200;
          const y = winY + 90 + rnd(i * 2.9) * 220;
          const x0 = Math.max(winX + 18, x - 70), x1 = Math.min(winX + winW - 18, x + 70);
          return x1 > x0 + 6 ? <rect key={i} x={x0} y={y} width={x1 - x0} height={34} rx={17} fill="#EAF4FF" /> : null;
        })}
      </g>
      <path d={`M ${winX + 30} ${winY + 30} L ${winX + 70} ${winY + 30} L ${winX + 30} ${winY + 110} Z`} fill="#9FD0FF" />
      <rect x={winX - 34} y={winY - 34} width={winW + 68} height={40} rx={20} fill="#A79DE3" />
      {/* side panel + floor */}
      <rect x={-40} y={1250} width={1160} height={500} fill="#C6BEF0" />
      <rect x={-40} y={CABIN_FLOOR - 20} width={1160} height={300} fill="#4B3390" />
      {Array.from({length: 9}).map((_, i) => <rect key={i} x={-40 + i * 140} y={CABIN_FLOOR + 40} width={70} height={10} rx={5} fill="#5A41A6" />)}
      {/* own seat back (behind the passenger) */}
      <rect x={70} y={760} width={250} height={820} rx={60} fill="#2E2B80" />
      <rect x={90} y={780} width={210} height={150} rx={40} fill="#F4F6FF" />
      <rect x={60} y={1520} width={330} height={100} rx={30} fill="#24216B" />
      {children}
      {/* seat back of the row in front + tray table */}
      <rect x={780} y={740} width={260} height={860} rx={60} fill="#3D3A98" />
      <rect x={800} y={1500} width={220} height={110} rx={20} fill="#2E2B80" />
      <rect x={800} y={1600} width={30} height={120} fill="#1E1B4F" />
      <rect x={840} y={900} width={150} height={190} rx={14} fill="#2E2B80" />
      <rect x={858} y={920} width={114} height={60} rx={8} fill="#4B47B8" />
      {tray > 0.001 && (
        <g>
          <path d={`M 800 1440 L ${f(800 - 400 * tray)} 1440 L ${f(800 - 400 * tray)} 1472 L 800 1472 Z`} fill="#9AA6D6" />
          <path d={`M 800 1440 L ${f(800 - 400 * tray)} 1440 L ${f(800 - 390 * tray)} 1428 L 800 1428 Z`} fill="#C9D3F0" />
          <rect x={790} y={1424} width={20} height={56} rx={6} fill="#1E1B4F" />
        </g>
      )}
      {front}
    </g>
  );
};

/** Tall clear glass that fills (level 0..1). Local origin = bottom centre. */
export const Glass: React.FC<{x: number; y: number; level: number; w?: number; h?: number; slosh?: number}> = ({x, y, level, w = 90, h = 140, slosh = 0}) => {
  const top = -h, lv = -h * 0.92 * clamp01(level);
  const tw = w / 2, bw = w * 0.4;
  const lx = (yy: number) => bw + (tw - bw) * (-yy / h);
  return (
    <g transform={`translate(${f(x)} ${f(y)})`}>
      <path d={`M ${-tw} ${top} L ${tw} ${top} L ${bw} 0 L ${-bw} 0 Z`} fill="#E6F6FF" />
      {level > 0.01 && <path d={`M ${f(-lx(lv))} ${f(lv + slosh)} L ${f(lx(lv))} ${f(lv - slosh)} L ${bw - 4} -4 L ${-bw + 4} -4 Z`} fill="#4DB8FF" />}
      {level > 0.01 && <path d={`M ${f(-lx(lv))} ${f(lv + slosh)} L ${f(lx(lv))} ${f(lv - slosh)} L ${f(lx(lv))} ${f(lv - slosh + 8)} L ${f(-lx(lv))} ${f(lv + slosh + 8)} Z`} fill="#9BE6FF" />}
      <path d={`M ${tw - 14} ${top + 10} L ${tw - 6} ${top + 10} L ${bw - 4} -10 L ${bw - 12} -10 Z`} fill={RK.white} opacity={0.7} />
      <rect x={-tw - 4} y={top - 6} width={w + 8} height={8} rx={4} fill="#C9E9FF" />
    </g>
  );
};

// =============================================================== data / UI pieces (screen space unless noted)
export const fmtID = (n: number, dec = 0) => {
  const [i, d] = n.toFixed(dec).split('.');
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (d ? ',' + d : '');
};
/** Number that eases up from 0 to `to` between a and b, updating at most 20× per second, then rests exactly on `to`. */
export const countUp = (t: number, a: number, b: number, to: number) => {
  if (t >= b) return to;
  const tq = Math.floor(t * 20) / 20;
  return Math.round(to * ae.out(tq, a, b));
};
/** Speed readout card: icon slot + big number + unit; slides up and settles. */
export const SpeedCard: React.FC<{x: number; y: number; w: number; q: number; value: string; unit: string; label: string; accent: string; icon?: React.ReactNode; size?: number}> = ({
  x, y, w, q, value, unit, label, accent, icon, size = 112,
}) => {
  if (q <= 0.001) return null;
  const h = size * 1.6;
  return (
    <g transform={`translate(${f(x)} ${f(y + (1 - q) * 60)}) scale(${f(0.9 + 0.1 * q)})`} opacity={clamp01(q * 1.6)}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={RK.ink} />
      <rect x={-w / 2} y={-h / 2} width={h} height={h} rx={h / 2} fill={accent} />
      <g transform={`translate(${f(-w / 2 + h / 2)} 0) scale(${f(h / 230)})`}>{icon}</g>
      <text x={-w / 2 + h + 24} y={-h * 0.16} fill={RK.starDim} style={{fontFamily: TEXT, fontWeight: 600, fontSize: size * 0.3}}>{label}</text>
      <text x={-w / 2 + h + 22} y={h * 0.34} fill={RK.white} style={{fontFamily: HEAD, fontWeight: 800, fontSize: size}}>
        {value}
        <tspan fill={accent} style={{fontSize: size * 0.42}} dx={12}>{unit}</tspan>
      </text>
    </g>
  );
};

/** Chunky flat arrow from (x0,y0) to (x1,y1); q = grow 0..1 from the tail. */
export const Arrow: React.FC<{x0: number; y0: number; x1: number; y1: number; q?: number; w?: number; color?: string}> = ({x0, y0, x1, y1, q = 1, w = 18, color = RK.yellow}) => {
  if (q <= 0.001) return null;
  const ex = lerp(x0, x1, q), ey = lerp(y0, y1, q);
  const a = Math.atan2(ey - y0, ex - x0), L = Math.hypot(ex - x0, ey - y0);
  const hl = Math.min(L, w * 2.2);
  const bx = ex - Math.cos(a) * hl, by = ey - Math.sin(a) * hl;
  const nx = -Math.sin(a), ny = Math.cos(a);
  return (
    <g>
      {L > hl && <path d={`M ${f(x0)} ${f(y0)} L ${f(bx)} ${f(by)}`} stroke={color} strokeWidth={w} strokeLinecap="round" />}
      <path d={`M ${f(ex)} ${f(ey)} L ${f(bx + nx * w * 1.3)} ${f(by + ny * w * 1.3)} L ${f(bx - nx * w * 1.3)} ${f(by - ny * w * 1.3)} Z`} fill={color} strokeLinejoin="round" stroke={color} strokeWidth={w * 0.3} />
    </g>
  );
};

/** Rounded flat card with a header strip (for side-by-side comparisons). Local origin = top-left. */
export const Card: React.FC<{x: number; y: number; w: number; h: number; q: number; title: string; accent: string; bg?: string; children?: React.ReactNode}> = ({
  x, y, w, h, q, title, accent, bg = RK.teal2, children,
}) => {
  if (q <= 0.001) return null;
  return (
    <g transform={`translate(${f(x + w / 2)} ${f(y + h / 2)}) scale(${f(q)}) translate(${f(-w / 2)} ${f(-h / 2)})`}>
      <rect x={10} y={14} width={w} height={h} rx={36} fill="#08313A" />
      <rect x={0} y={0} width={w} height={h} rx={36} fill={bg} />
      <rect x={0} y={0} width={w} height={96} rx={36} fill={accent} />
      <rect x={0} y={60} width={w} height={36} fill={accent} />
      <text x={w / 2} y={64} textAnchor="middle" fill={RK.ink} style={{fontFamily: HEAD, fontWeight: 800, fontSize: 44}}>{title}</text>
      {children}
    </g>
  );
};

export const Badge: React.FC<{x: number; y: number; r: number; q: number; ok: boolean}> = ({x, y, r, q, ok}) => {
  if (q <= 0.001) return null;
  return (
    <g transform={`translate(${f(x)} ${f(y)}) scale(${f(q)})`}>
      <circle r={r} fill={ok ? RK.lime : RK.magenta} />
      <path d={crescent(0, 0, r, 45, r * 0.16)} fill={tone(ok ? RK.lime : RK.magenta, -0.25)} />
      {ok ? (
        <path d={`M ${f(-r * 0.42)} ${f(r * 0.02)} L ${f(-r * 0.1)} ${f(r * 0.34)} L ${f(r * 0.46)} ${f(-r * 0.3)}`} stroke={RK.ink} strokeWidth={r * 0.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <text x={0} y={r * 0.36} textAnchor="middle" fill={RK.white} style={{fontFamily: HEAD, fontWeight: 800, fontSize: r * 1.1}}>!</text>
      )}
    </g>
  );
};

/** 1.000 dots (cols × rows) with `hot` highlighted; cascades in by rows. */
export const DotGrid: React.FC<{x: number; y: number; cols: number; rows: number; step: number; t: number; at: number; hot: number[]; hotAt: number; dot?: string; hotCol?: string}> = ({
  x, y, cols, rows, step, t, at, hot, hotAt, dot = '#3E8F9C', hotCol = RK.magenta,
}) => (
  <g>
    {Array.from({length: rows}).map((_, r) => {
      const q = ae.out(t, at + r * 0.018, at + r * 0.018 + 0.3);
      if (q <= 0.01) return null;
      return (
        <g key={r} transform={`translate(0 ${f((1 - q) * 16)})`} opacity={q}>
          {Array.from({length: cols}).map((_, c) => {
            const k = r * cols + c;
            if (hot.includes(k)) return null;
            return <circle key={c} cx={x + c * step} cy={y + r * step} r={step * 0.3} fill={dot} />;
          })}
        </g>
      );
    })}
    {hot.map((k, i) => {
      const q = popScale(t, hotAt + i * 0.12, 1.2);
      const cx = x + (k % cols) * step, cy = y + Math.floor(k / cols) * step;
      return (
        <g key={k}>
          <circle cx={cx} cy={cy} r={step * 0.3 * ae.out(t, at, at + 0.3)} fill={dot} />
          {q > 0.01 && <circle cx={cx} cy={cy} r={step * 0.46 * q} fill={hotCol} />}
          {q > 0.01 && <circle cx={cx} cy={cy} r={step * 0.92 * q} fill="none" stroke={hotCol} strokeWidth={4} />}
        </g>
      );
    })}
  </g>
);

/** Bathroom scale (local origin = floor centre, ~ 220 wide). press = 0..1 squash; reading = display text. */
export const BathScale: React.FC<{press: number; reading: string; dial?: number; w?: number}> = ({press, reading, dial = 0, w = 230}) => {
  const h = w * 0.2 * (1 - press * 0.12);
  return (
    <g>
      <rect x={-w / 2} y={-h} width={w} height={h} rx={h * 0.45} fill="#F4F6FF" />
      <rect x={-w / 2} y={-h * 0.4} width={w} height={h * 0.4} rx={h * 0.2} fill="#C9C3DE" />
      <rect x={-w * 0.26} y={-h * 0.86} width={w * 0.52} height={h * 0.5} rx={6} fill={RK.ink} />
      <text x={0} y={-h * 0.48} textAnchor="middle" fill={RK.lime} style={{fontFamily: HEAD, fontWeight: 800, fontSize: h * 0.42}}>{reading}</text>
      <rect x={-w * 0.04 + dial} y={-h * 0.98} width={w * 0.08} height={6} rx={3} fill={RK.magenta} />
    </g>
  );
};

/** Brake pedal icon (200-unit box). */
export const BrakePedal: React.FC = () => (
  <g>
    <rect x={-10} y={-70} width={20} height={70} rx={8} fill="#C9C3DE" transform="rotate(-18)" />
    <rect x={-52} y={-10} width={104} height={58} rx={14} fill="#F4F6FF" transform="rotate(-18)" />
    {[-30, -10, 10, 30].map((x) => <rect key={x} x={x - 4} y={0} width={8} height={38} rx={4} fill="#9A93BE" transform="rotate(-18)" />)}
  </g>
);

/** Speedometer icon (200-unit box): needle angle from −120 (0) to +120 (max). */
export const Speedo: React.FC<{v: number}> = ({v}) => (
  <g>
    <path d="M -70 30 A 74 74 0 1 1 70 30" stroke="#3E3A98" strokeWidth={20} fill="none" strokeLinecap="round" />
    <path d="M 40 -58 A 74 74 0 0 1 70 30" stroke={RK.magenta} strokeWidth={20} fill="none" strokeLinecap="round" />
    {Array.from({length: 7}).map((_, i) => <rect key={i} x={-3} y={-60} width={6} height={14} rx={3} fill={RK.white} transform={`rotate(${-120 + i * 40})`} />)}
    <rect x={-6} y={-58} width={12} height={62} rx={6} fill={RK.yellow} transform={`rotate(${f(-120 + 240 * v)})`} />
    <circle r={14} fill={RK.yellow} />
    <circle r={6} fill={RK.ink} />
  </g>
);

/** Small flat jet icon (200-unit box), nose to +x. */
export const JetIcon: React.FC<{color?: string}> = ({color = '#F4F6FF'}) => (
  <g>
    <path d="M -70 -6 L 60 -10 Q 86 -8 86 0 Q 86 8 60 10 L -70 6 Z" fill={color} />
    <path d="M 10 0 L -30 -56 L -10 -56 L 40 0 Z" fill={tone(color, -0.15)} />
    <path d="M 10 0 L -30 56 L -10 56 L 40 0 Z" fill={tone(color, -0.08)} />
    <path d="M -60 0 L -82 -30 L -70 -30 L -48 0 Z" fill={RK.magenta} />
    <path d="M -60 0 L -82 30 L -70 30 L -48 0 Z" fill={RK.magenta} />
  </g>
);
