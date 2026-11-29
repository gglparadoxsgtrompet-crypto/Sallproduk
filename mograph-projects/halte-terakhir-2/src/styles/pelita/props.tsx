import React from 'react';
import {rnd, spline} from '../shared';
import {lerp, wiggle} from '../motion';
import {cl, Flame, flick, PLT, Pt, seg, smooth} from './kit';

// PELITA silhouettes. Every piece fills with `c` (default `currentColor`, i.e. the ink of the layer it sits in), so the
// same element can be drawn again as a wall shadow (WallShadow) or a long ground shadow (LongShadow).
// Coordinates: (x, y) is the ground/base point, y grows downward, s = scale. Figures face RIGHT; `flip` mirrors them.

const R2D = Math.PI / 180;
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const down = (deg: number): Pt => [Math.sin(deg * R2D), Math.cos(deg * R2D)];
const n1 = (v: number) => (Math.abs(v) < 1e-4 ? '0' : v.toFixed(1));
const P2 = (p: Pt) => `${n1(p[0])} ${n1(p[1])}`;

/** Tapered capsule from a (width wa) to b (width wb) as a closed path. */
export const capsule = (a: Pt, b: Pt, wa: number, wb: number) => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L = Math.hypot(dx, dy) || 0.001;
  const nx = -dy / L, ny = dx / L, ra = wa / 2, rb = wb / 2;
  const p1: Pt = [a[0] + nx * ra, a[1] + ny * ra], p2: Pt = [b[0] + nx * rb, b[1] + ny * rb];
  const p3: Pt = [b[0] - nx * rb, b[1] - ny * rb], p4: Pt = [a[0] - nx * ra, a[1] - ny * ra];
  return `M ${P2(p1)} L ${P2(p2)} A ${n1(rb)} ${n1(rb)} 0 0 0 ${P2(p3)} L ${P2(p4)} A ${n1(ra)} ${n1(ra)} 0 0 0 ${P2(p1)} Z `;
};
/** Polyline of capsules through points with per-point widths (a tapered limb/stroke). */
export const limb = (pts: Pt[], ws: number[]) => pts.slice(1).map((p, i) => capsule(pts[i], p, ws[i], ws[i + 1])).join('');
const circ = (c: Pt, r: number) => `M ${n1(c[0] - r)} ${n1(c[1])} a ${n1(r)} ${n1(r)} 0 1 0 ${n1(2 * r)} 0 a ${n1(r)} ${n1(r)} 0 1 0 ${n1(-2 * r)} 0 Z `;
const ell = (c: Pt, rx: number, ry: number) => `M ${n1(c[0] - rx)} ${n1(c[1])} a ${n1(rx)} ${n1(ry)} 0 1 0 ${n1(2 * rx)} 0 a ${n1(rx)} ${n1(ry)} 0 1 0 ${n1(-2 * rx)} 0 Z `;
/** All sub-shapes are wound the same way (negative shoelace area, like capsule/circ), so a path that unions many
 *  overlapping parts never punches holes with the nonzero fill rule. */
const area = (pts: Pt[]) => pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
const orient = (pts: Pt[]) => (area(pts) > 0 ? [...pts].reverse() : pts);
const poly = (pts: Pt[]) => `M ${orient(pts).map(P2).join(' L ')} Z `;
/** Closed smooth blob through points (orientation-normalised). */
const blob = (pts: Pt[]) => spline(orient(pts), true) + ' Z ';
const tf = (pts: Pt[], o: Pt, ang: number, k: number, fx = 1): Pt[] => {
  const c = Math.cos(ang * R2D), s = Math.sin(ang * R2D);
  return pts.map(([x, y]) => [o[0] + (x * fx * c - y * s) * k, o[1] + (x * fx * s + y * c) * k]);
};

// =====================================================================================================================
// PEOPLE — one rig, any casting
// =====================================================================================================================
export type Kind = 'man' | 'woman' | 'elder' | 'elderM' | 'child' | 'teen';
/** Proportions as fractions of the height H (side view). */
const PROP: Record<Kind, {h: number; head: number; neck: number; torso: number; thigh: number; shin: number; ua: number; fa: number; chest: number; waist: number; hipw: number; limb: number; bust: number; nose: number}> = {
  man: {h: 430, head: 0.128, neck: 0.04, torso: 0.3, thigh: 0.245, shin: 0.235, ua: 0.18, fa: 0.155, chest: 0.132, waist: 0.1, hipw: 0.11, limb: 1, bust: 0, nose: 1},
  woman: {h: 400, head: 0.13, neck: 0.042, torso: 0.29, thigh: 0.245, shin: 0.235, ua: 0.175, fa: 0.15, chest: 0.116, waist: 0.086, hipw: 0.122, limb: 0.88, bust: 1, nose: 0.85},
  elder: {h: 372, head: 0.135, neck: 0.04, torso: 0.285, thigh: 0.24, shin: 0.23, ua: 0.178, fa: 0.152, chest: 0.124, waist: 0.106, hipw: 0.122, limb: 0.86, bust: 0.5, nose: 0.95},
  elderM: {h: 400, head: 0.13, neck: 0.04, torso: 0.29, thigh: 0.245, shin: 0.235, ua: 0.18, fa: 0.155, chest: 0.124, waist: 0.104, hipw: 0.11, limb: 0.92, bust: 0, nose: 1},
  child: {h: 270, head: 0.172, neck: 0.036, torso: 0.27, thigh: 0.232, shin: 0.215, ua: 0.17, fa: 0.145, chest: 0.132, waist: 0.116, hipw: 0.12, limb: 0.95, bust: 0, nose: 0.55},
  teen: {h: 370, head: 0.138, neck: 0.042, torso: 0.285, thigh: 0.245, shin: 0.235, ua: 0.172, fa: 0.148, chest: 0.112, waist: 0.084, hipw: 0.114, limb: 0.85, bust: 0.6, nose: 0.75},
};
export type Look = {
  kind: Kind;
  h?: number;
  hair?: 'short' | 'bun' | 'long' | 'tied' | 'bald' | 'hang';
  hat?: 'peci' | 'caping' | 'none';
  /** kerudung over head and shoulders; colour 'ink' (silhouette) or 'white' (the scene's one colour element) */
  veil?: false | 'ink' | 'white';
  wear?: 'pants' | 'sarung' | 'kain' | 'dress' | 'shorts';
  bag?: boolean;
  hunch?: number;
  build?: number;
  /** longer arms (Sosok) */
  reach?: number;
};
export type HandShape = 'open' | 'fist' | 'point';
export type Pose = {
  /** torso angle from vertical (deg): + leans forward, − leans back (−90 = lying on the back, head to the left) */
  lean: number;
  /** head tilt relative to the torso (deg): + chin down/forward */
  head: number;
  /** shoulder angles [far, near], measured from straight down in WORLD space, + = forward */
  sh: [number, number];
  /** elbow flex [far, near] (deg ≥ 0, forearm folds forward/up) */
  el: [number, number];
  /** thigh angles [far, near] from straight down in world space, + = forward */
  hip: [number, number];
  /** knee flex [far, near] (deg ≥ 0, shin folds back) */
  kn: [number, number];
  /** pelvis height above the ground in units of H (sitting/lying); omit = auto-ground (lowest foot on y = 0) */
  seat?: number;
  /** pelvis x offset (units of H) */
  px?: number;
  /** extra foot angle [far, near] (deg; e.g. −95 lays the foot back along a folded shin) */
  ft?: [number, number];
  hands?: [HandShape, HandShape];
};
export const mixPose = (a: Pose, b: Pose, q: number): Pose => {
  const m = (x: number, y: number) => lerp(x, y, q);
  const m2 = (x: [number, number], y: [number, number]): [number, number] => [m(x[0], y[0]), m(x[1], y[1])];
  const sa = a.seat, sb = b.seat;
  return {
    lean: m(a.lean, b.lean), head: m(a.head, b.head), sh: m2(a.sh, b.sh), el: m2(a.el, b.el), hip: m2(a.hip, b.hip), kn: m2(a.kn, b.kn),
    seat: sa === undefined && sb === undefined ? undefined : m(sa ?? 0.5, sb ?? 0.5), px: m(a.px ?? 0, b.px ?? 0), hands: q < 0.5 ? a.hands : b.hands, ft: m2(a.ft ?? [0, 0], b.ft ?? [0, 0]),
  };
};
/** Pose library (side view, facing right). */
export const POSE: Record<string, Pose> = {
  stand: {lean: 2, head: 3, sh: [8, -6], el: [10, 14], hip: [4, -3], kn: [3, 2]},
  standStill: {lean: 0, head: 6, sh: [2, -2], el: [4, 6], hip: [2, -1], kn: [1, 1]},
  standLookUp: {lean: -2, head: -16, sh: [4, -4], el: [8, 10], hip: [3, -2], kn: [2, 2]},
  stoop: {lean: 24, head: 12, sh: [30, 40], el: [30, 40], hip: [10, -2], kn: [14, 6]},
  reach: {lean: 8, head: 2, sh: [10, 78], el: [12, 8], hip: [6, -6], kn: [4, 3], hands: ['open', 'open']},
  /** sitting back on the heels (bersimpuh), hands on the lap */
  simpuh: {lean: 3, head: 7, sh: [22, 14], el: [46, 54], hip: [84, 86], kn: [170, 168], seat: 0.095, hands: ['open', 'open'], ft: [-96, -96]},
  /** cross-legged on the floor (bersila) */
  sila: {lean: 2, head: 6, sh: [20, 12], el: [44, 52], hip: [78, 92], kn: [162, 178], seat: 0.085, ft: [-90, -96]},
  /** sitting on the floor, legs stretched forward */
  sitLegs: {lean: -2, head: 4, sh: [12, 26], el: [8, 22], hip: [88, 90], kn: [4, 10], seat: 0.07},
  /** sitting up hugging the knees */
  hug: {lean: 18, head: 18, sh: [44, 50], el: [70, 76], hip: [118, 122], kn: [138, 142], seat: 0.07},
  kneel: {lean: 6, head: 4, sh: [14, 24], el: [20, 30], hip: [4, 2], kn: [92, 90], seat: 0.27},
  crouch: {lean: 28, head: -6, sh: [40, 56], el: [20, 30], hip: [100, 96], kn: [150, 146], seat: 0.17},
  /** lying on the back (head to the LEFT), arms along the body */
  lie: {lean: -88, head: -6, sh: [95, 93], el: [4, 6], hip: [90, 89], kn: [2, 6], seat: 0.05},
  /** lying on the back, hands folded on the chest */
  lieChest: {lean: -88, head: -6, sh: [100, 104], el: [166, 170], hip: [90, 89], kn: [2, 8], seat: 0.05, hands: ['fist', 'fist']},
  /** propped up on one elbow, half sitting */
  propped: {lean: -48, head: 14, sh: [150, 46], el: [96, 40], hip: [92, 90], kn: [4, 12], seat: 0.06},
};
/** Walk cycle. hz = steps cycle per second (≈0.9 calm, 1.3 hurry); stride 0..1.4; sneak bends forward. */
export const walk = (t: number, {hz = 0.95, stride = 1, sneak = 0, lean = 3}: {hz?: number; stride?: number; sneak?: number; lean?: number} = {}): Pose => {
  const ph = t * 2 * Math.PI * hz;
  const A = 21 * stride;
  const leg = (o: number) => {
    const p = ph + o;
    return {hip: A * Math.sin(p), kn: 5 + 46 * stride * Math.max(0, Math.cos(p)) ** 1.5};
  };
  const a = leg(Math.PI), b = leg(0);
  return {
    lean: lean + sneak * 14, head: 4 + sneak * 6, hip: [a.hip, b.hip], kn: [a.kn, b.kn],
    sh: [17 * stride * Math.sin(ph) + sneak * 10, -17 * stride * Math.sin(ph) + sneak * 10],
    el: [16 + 12 * Math.max(0, Math.sin(ph)) + sneak * 25, 16 + 12 * Math.max(0, -Math.sin(ph)) + sneak * 25],
  };
};

// head profile, facing +x, centre (0,0), unit ≈ head half-height (crown −1.05 … chin +0.98)
const headPts = (nose: number): Pt[] => [
  [-0.15, 0.8], [-0.72, 0.68], [-1.0, 0.25], [-0.98, -0.2], [-0.92, -0.66], [-0.52, -1.02], [0.04, -1.06], [0.52, -1.0], [0.86, -0.72], [0.96, -0.3],
  [0.99, -0.12], [0.96, 0.0], [0.98 + 0.22 * nose, 0.31], [0.98 + 0.06 * nose, 0.41], [1.04, 0.5], [0.99, 0.56], [1.03, 0.62], [0.95, 0.72], [0.98, 0.86],
  [0.9, 0.96], [0.62, 1.0], [0.28, 0.94],
];
const HAIR_PTS: Record<string, Pt[]> = {
  short: [[-0.98, 0.12], [-1.06, -0.32], [-0.94, -0.8], [-0.5, -1.14], [0.1, -1.16], [0.62, -1.02], [0.9, -0.66], [0.6, -0.78], [0.0, -0.82], [-0.6, -0.5], [-0.8, 0.1]],
  long: [[-0.1, -1.16], [-0.72, -0.96], [-1.12, -0.36], [-1.18, 0.5], [-1.12, 1.5], [-1.0, 2.5], [-0.7, 2.75], [-0.45, 2.2], [-0.35, 1.4], [-0.3, 0.75], [0.2, -0.6], [0.7, -0.9]],
  hang: [[0.2, -1.18], [-0.6, -1.04], [-1.1, -0.4], [-1.16, 0.6], [-1.08, 2.0], [-0.9, 3.0], [0.1, 3.3], [0.95, 3.0], [1.3, 1.8], [1.32, 0.4], [1.1, -0.6], [0.7, -1.0]],
  tied: [[-0.98, 0.0], [-1.04, -0.42], [-0.9, -0.84], [-0.4, -1.14], [0.2, -1.14], [0.7, -0.96], [0.9, -0.66], [0.3, -0.84], [-0.6, -0.56]],
};
const PECI: Pt[] = [[-0.96, -0.46], [0.86, -0.72], [0.8, -1.2], [-0.92, -1.08]];
const CAPING: Pt[] = [[-2.0, -0.45], [2.05, -0.62], [0.05, -1.6]];
const VEIL: Pt[] = [[0.82, -0.62], [0.5, -1.12], [-0.3, -1.2], [-1.0, -0.84], [-1.18, 0.02], [-1.14, 1.0], [-0.86, 1.9], [-0.2, 2.25], [0.7, 2.05], [0.96, 1.45], [0.78, 1.04], [0.6, 0.94], [0.58, 0.4], [0.66, -0.12]];

export type Rig = {d: string; head: {c: Pt; ang: number; R: number}; wrist: [Pt, Pt]; hand: [Pt, Pt]; ankle: [Pt, Pt]; pelvis: Pt; neck: Pt; H: number; veil: string};

/** Forward kinematics + the silhouette path of a Look in a Pose (local coords: ground at y = 0, facing +x). */
export const rig = (look: Look, pose: Pose): Rig => {
  const P = PROP[look.kind];
  const H = look.h ?? P.h;
  const u = (k: number) => k * H;
  const bw = look.build ?? 1, lw = P.limb * bw;
  const reach = look.reach ?? 1;
  const hunch = look.hunch ?? (look.kind === 'elder' || look.kind === 'elderM' ? 0.45 : 0);
  const legLen = P.thigh + P.shin + 0.025;
  let pel: Pt = [u(pose.px ?? 0), pose.seat !== undefined ? -u(pose.seat) : -u(legLen)];
  const lean = pose.lean + hunch * 6;
  const up: Pt = [Math.sin(lean * R2D), -Math.cos(lean * R2D)];
  const fw: Pt = [Math.cos(lean * R2D), Math.sin(lean * R2D)];
  // legs first (to auto-ground)
  const legs = [0, 1].map((i) => {
    const hp = add(pel, mul(fw, u(i ? 0.008 : -0.008)));
    const ftA = pose.ft?.[i] ?? 0;
    const knee = add(hp, mul(down(pose.hip[i]), u(P.thigh)));
    const ankle = add(knee, mul(down(pose.hip[i] - pose.kn[i]), u(P.shin)));
    return {hp, knee, ankle, shinAng: pose.hip[i] - pose.kn[i], ftA};
  });
  if (pose.seat === undefined) {
    const low = Math.max(legs[0].ankle[1], legs[1].ankle[1]) + u(0.026);
    const dy = -low;
    pel = add(pel, [0, dy]);
    legs.forEach((l) => { l.hp = add(l.hp, [0, dy]); l.knee = add(l.knee, [0, dy]); l.ankle = add(l.ankle, [0, dy]); });
  }
  const T = (a: number, f: number): Pt => add(pel, add(mul(up, a), mul(fw, f)));
  const L = u(P.torso), ch = u(P.chest) * bw, wa = u(P.waist) * bw, hp = u(P.hipw) * bw;
  const bust = P.bust, hk = hunch;
  const top = T(L, 0);
  const torso: Pt[] = [
    T(-u(0.012), -hp * 0.5), T(L * 0.3, -wa * 0.52), T(L * 0.62, -ch * 0.5 - hk * u(0.016)), T(L * 0.88, -ch * 0.46 - hk * u(0.034)), T(L + u(0.016), -ch * 0.2 - hk * u(0.03)),
    T(L + u(0.01), ch * 0.18), T(L * 0.86, ch * 0.5 + bust * u(0.012)), T(L * 0.7, ch * 0.47 + bust * u(0.024)), T(L * 0.55, wa * 0.5), T(L * 0.3, wa * 0.52),
    T(L * 0.08, hp * 0.5 + (look.kind === 'elderM' ? u(0.008) : 0)), T(-u(0.045), hp * 0.28), T(-u(0.04), -hp * 0.3),
  ];
  let d = blob(torso);
  // head
  const hd = lean + pose.head + hk * 22;
  const hup: Pt = [Math.sin(hd * R2D), -Math.cos(hd * R2D)];
  const hfw: Pt = [Math.cos(hd * R2D), Math.sin(hd * R2D)];
  const neckBase = add(top, mul(fw, hk * u(0.02)));
  const neckTop = add(neckBase, mul(hup, u(P.neck)));
  const R = u(P.head) / 2.05;
  const hc = add(neckTop, add(mul(hup, R * 0.62), mul(hfw, R * 0.12)));
  d += capsule(neckBase, add(neckTop, mul(hup, R * 0.3)), u(0.044) * bw, u(0.038) * bw);
  d += blob(tf(headPts(P.nose), hc, hd, R));
  const hair = look.hair ?? (look.kind === 'woman' || look.kind === 'teen' ? 'long' : look.kind === 'elder' ? 'bun' : 'short');
  if (!look.veil && hair !== 'bald') {
    if (hair === 'bun') d += circ(tf([[-1.0, -0.42]], hc, hd, R)[0], R * 0.42) + circ(tf([[-0.66, -0.8]], hc, hd, R)[0], R * 0.3);
    else if (HAIR_PTS[hair]) d += blob(tf(HAIR_PTS[hair], hc, hd, R));
    if (hair === 'tied') d += capsule(tf([[-0.9, -0.5]], hc, hd, R)[0], tf([[-1.7, 0.4]], hc, hd, R)[0], R * 0.42, R * 0.18);
  }
  if (look.hat === 'peci') d += poly(tf(PECI, hc, hd, R));
  if (look.hat === 'caping') d += poly(tf(CAPING, hc, hd, R));
  const veil = look.veil ? blob(tf(VEIL, hc, hd, R)) : '';
  if (look.veil === 'ink') d += veil + ' ';
  // arms
  const sj = T(L - u(0.022), -u(0.006));
  const arms = [0, 1].map((i) => {
    const elbow = add(sj, mul(down(pose.sh[i]), u(P.ua) * reach));
    const fd = down(pose.sh[i] + pose.el[i]);
    const wrist = add(elbow, mul(fd, u(P.fa) * reach));
    return {elbow, wrist, fd};
  });
  const hands = pose.hands ?? ['open', 'open'];
  const handTip: Pt[] = [];
  arms.forEach((a, i) => {
    d += capsule(sj, a.elbow, u(0.056) * lw, u(0.04) * lw) + capsule(a.elbow, a.wrist, u(0.04) * lw, u(0.029) * lw);
    if (hands[i] === 'fist') { d += circ(add(a.wrist, mul(a.fd, u(0.018))), u(0.022)); handTip.push(add(a.wrist, mul(a.fd, u(0.03)))); }
    else {
      const tip = add(a.wrist, mul(a.fd, u(hands[i] === 'point' ? 0.075 : 0.062)));
      d += capsule(a.wrist, tip, u(0.03), u(0.016));
      d += capsule(add(a.wrist, mul(a.fd, u(0.01))), add(add(a.wrist, mul(a.fd, u(0.03))), mul([a.fd[1], -a.fd[0]], u(0.016))), u(0.014), u(0.01));
      handTip.push(tip);
    }
  });
  // legs (+ pants thicken)
  const pk = look.wear === 'pants' ? 1.08 : 1;
  legs.forEach((l) => {
    d += capsule(l.hp, l.knee, u(0.08) * lw * pk, u(0.056) * lw * pk) + capsule(l.knee, l.ankle, u(0.054) * lw * pk, u(0.032) * lw * (look.wear === 'pants' ? 1.2 : 1));
    const fa = l.shinAng + 90 + l.ftA;
    const fd = down(fa);
    const heel = add(l.ankle, add(mul(fd, -u(0.018)), mul(down(l.shinAng), u(0.016))));
    const toe = add(l.ankle, add(mul(fd, u(0.07)), mul(down(l.shinAng), u(0.02))));
    d += capsule(heel, toe, u(0.03), u(0.02));
  });
  // clothing silhouettes
  const projF = (p: Pt) => (p[0] - pel[0]) * fw[0] + (p[1] - pel[1]) * fw[1];
  if (look.wear === 'sarung' || look.wear === 'kain' || look.wear === 'dress') {
    const frac = look.wear === 'kain' ? 0.88 : look.wear === 'sarung' ? 0.72 : 0.45;
    const hem = legs.map((l) => (frac <= 0.5 ? [lerp(l.hp[0], l.knee[0], frac * 2), lerp(l.hp[1], l.knee[1], frac * 2)] : [lerp(l.knee[0], l.ankle[0], (frac - 0.5) * 2), lerp(l.knee[1], l.ankle[1], (frac - 0.5) * 2)]) as Pt);
    const knees = legs.map((l) => l.knee);
    const sortF = (a: Pt, b: Pt) => projF(a) - projF(b);
    const hs = [...hem].sort(sortF), ks = [...knees].sort(sortF);
    const flare = look.wear === 'kain' ? u(0.012) : u(0.03);
    const wTop = look.wear === 'dress' ? L * 0.62 : u(0.03);
    const wW = look.wear === 'dress' ? wa * 0.56 : hp * 0.56;
    const pts: Pt[] = [T(wTop, -wW), T(wTop, wW)];
    if (frac > 0.5) pts.push(add(ks[1], mul(fw, u(0.04))));
    pts.push(add(hs[1], mul(fw, flare)), add(hs[0], mul(fw, -flare)));
    if (frac > 0.5) pts.push(add(ks[0], mul(fw, -u(0.035))));
    d += blob(pts);
  }
  if (look.bag) d += blob([T(L * 0.92, -ch * 0.42), T(L * 0.9, -ch * 0.5 - u(0.07)), T(L * 0.42, -ch * 0.52 - u(0.075)), T(L * 0.38, -wa * 0.5)]);
  return {
    d, head: {c: hc, ang: hd, R}, wrist: [arms[0].wrist, arms[1].wrist], hand: [handTip[0], handTip[1]], ankle: [legs[0].ankle, legs[1].ankle], pelvis: pel, neck: neckTop, H, veil,
  };
};

/**
 * A person silhouette. (x, y) = ground point under the pelvis, s = scale, flip = face left. `eye` 0..1 = a tiny warm
 * glint in the eye (a wide-open-eyes beat in close-ups). `breathe` = idle chest/shoulder rise. `children` are drawn in
 * the figure's local space (attach props at `rig().hand`).
 */
export const Person: React.FC<{look: Look; pose: Pose; x: number; y: number; s?: number; flip?: boolean; c?: string; t?: number; breathe?: number; eye?: number; rot?: number; children?: React.ReactNode}> = ({
  look, pose, x, y, s = 1, flip, c = 'currentColor', t = 0, breathe = 1, eye = 0, rot = 0, children,
}) => {
  const b = breathe ? Math.sin(t * 2 * Math.PI * 0.23) * breathe : 0;
  const pz: Pose = {...pose, lean: pose.lean + b * 0.8, head: pose.head - b * 0.5};
  const r = rig(look, pz);
  const ec = add(r.head.c, tf([[0.55, -0.12]], [0, 0], r.head.ang, r.head.R)[0]);
  return (
    <g transform={`translate(${n1(x)} ${n1(y)}) rotate(${rot}) scale(${flip ? -s : s} ${s})`}>
      <path d={r.d} fill={c} />
      {look.veil === 'white' && <path d={r.veil} fill={PLT.veil} />}
      {eye > 0.01 && <ellipse cx={ec[0]} cy={ec[1]} rx={r.head.R * 0.16} ry={r.head.R * 0.1 * eye} fill="#FFE2A4" opacity={cl(eye)} />}
      {children}
    </g>
  );
};

/** Shared casting presets (swap in an episode's CAST object). */
export const CAST_PELITA: Record<string, Look> = {
  nenek: {kind: 'elder', hair: 'bun', wear: 'kain'},
  nenekVeil: {kind: 'elder', veil: 'ink', wear: 'kain'},
  kakek: {kind: 'elderM', hat: 'peci', wear: 'sarung'},
  om: {kind: 'man', hat: 'peci', wear: 'sarung'},
  pemuda: {kind: 'man', hair: 'short', wear: 'pants'},
  gadis: {kind: 'teen', hair: 'long', wear: 'pants'},
  gadisTas: {kind: 'teen', hair: 'tied', wear: 'pants', bag: true},
  ibu: {kind: 'woman', veil: 'ink', wear: 'kain'},
  anak: {kind: 'child', hair: 'short', wear: 'shorts'},
  anakPr: {kind: 'child', hair: 'tied', wear: 'dress'},
  petani: {kind: 'man', hat: 'caping', wear: 'pants'},
};

/** Sosok: a too-tall thin figure, hair hanging over the face, long arms (no gore, never a face). */
export const Sosok: React.FC<{x: number; y: number; s?: number; t: number; flip?: boolean; c?: string; q?: number; lean?: number}> = ({x, y, s = 1, t, flip, c = 'currentColor', q = 1, lean = 6}) => {
  const look: Look = {kind: 'woman', h: 540, hair: 'hang', wear: 'dress', build: 0.82, reach: 1.28, hunch: 0.25};
  const sway = wiggle(t, 0.15, 3, 2);
  const pose: Pose = {lean: lean + sway, head: 18, sh: [4 + sway, -2], el: [4, 6], hip: [1, -1], kn: [1, 1]};
  const r = rig(look, pose);
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`} opacity={cl(q)}>
      <path d={r.d} fill={c} />
    </g>
  );
};

// =====================================================================================================================
// LYING FIGURES — the sleeper on a mattress (with pillow + blanket), breathing
// =====================================================================================================================
/**
 * Someone lying on their back on a thin mattress/tikar, head on a pillow (head to the LEFT unless flip). The blanket
 * hides the stiffness of the rig. `breath` 0..1 = chest rise amount (0 for the uncanny still beat); `eye` glint.
 */
export const Sleeper: React.FC<{look: Look; x: number; y: number; s?: number; t: number; flip?: boolean; c?: string; breath?: number; blanket?: boolean; mattress?: boolean; pose?: Pose; eye?: number; headTurn?: number}> = ({
  look, x, y, s = 1, t, flip, c = 'currentColor', breath = 1, blanket = true, mattress = true, pose, eye = 0, headTurn = 0,
}) => {
  const H = look.h ?? PROP[look.kind].h;
  const b = Math.sin(t * 2 * Math.PI * 0.21) * breath;
  const pz: Pose = {...(pose ?? POSE.lieChest), head: (pose ?? POSE.lieChest).head + headTurn};
  const r = rig(look, pz);
  const mT = -H * 0.03; // mattress top relative to ground line
  // blanket: from the chest to the feet, over the body with soft folds
  const L = H;
  const bl: Pt[] = [
    [-L * 0.42, mT + 2], [-L * 0.44, -H * 0.075 - b * 3], [-L * 0.3, -H * 0.098 - b * 4], [-L * 0.12, -H * 0.088 - b * 2], [L * 0.06, -H * 0.082], [L * 0.2, -H * 0.098],
    [L * 0.34, -H * 0.086], [L * 0.44, -H * 0.11], [L * 0.5, -H * 0.1], [L * 0.53, mT + 2],
  ];
  const ec = add(r.head.c, tf([[0.55, -0.12]], [0, 0], r.head.ang, r.head.R)[0]);
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      {mattress && <path fill={c} d={`M ${-L * 0.6} 0 L ${L * 0.62} 0 L ${L * 0.61} ${mT} Q ${L * 0.6} ${mT - 6} ${L * 0.55} ${mT - 6} L ${-L * 0.55} ${mT - 6} Q ${-L * 0.6} ${mT - 6} ${-L * 0.6} ${mT} Z`} />}
      {mattress && <path fill={c} d={blob([[-L * 0.58, mT - 4], [-L * 0.57, mT - H * 0.07], [-L * 0.44, mT - H * 0.085], [-L * 0.32, mT - H * 0.07], [-L * 0.31, mT - 4]])} />}
      <g transform={`translate(0 ${mT})`}>
        <path d={r.d} fill={c} />
        {blanket && <path d={blob(bl)} fill={c} />}
        {eye > 0.01 && <ellipse cx={ec[0]} cy={ec[1]} rx={r.head.R * 0.16} ry={r.head.R * 0.1 * eye} fill="#FFE2A4" opacity={cl(eye)} />}
      </g>
    </g>
  );
};

// =====================================================================================================================
// CAT
// =====================================================================================================================
/**
 * A cat in profile facing right. pose: 'sit' | 'walk' | 'arch' (hackles up, tail puffed). `tail` 0..1 length (0 =
 * none), `eyes` 0..1 glint, `look` head lift (deg). (x, y) = ground under the body, size ≈ 120 px long at s = 1.
 */
export const Cat: React.FC<{x: number; y: number; s?: number; t: number; pose?: 'sit' | 'walk' | 'arch'; tail?: number; eyes?: number; flip?: boolean; c?: string; look?: number; hz?: number; bristle?: number}> = ({
  x, y, s = 1, t, pose = 'sit', tail = 1, eyes = 0, flip, c = 'currentColor', look = 0, hz = 1.1, bristle = 0,
}) => {
  let d = '';
  let eye: Pt = [0, 0];
  const tw = wiggle(t, 0.35, 1, 5);
  if (pose === 'sit') {
    const br = Math.sin(t * 2 * Math.PI * 0.4) * 0.6;
    d += blob([[-30, 0], [-40, -16], [-38, -38], [-26, -60], [-10, -76 - br], [6, -82 - br], [16, -70], [17, -50], [14, -26], [16, -4], [6, 0]]);
    d += ell([-20, -16], 24, 17);
    d += capsule([8, -44], [12, -2], 11, 8) + capsule([2, -40], [4, -2], 10, 8) + ell([13, -3], 9, 4) + ell([5, -3], 8, 4);
    const hc: Pt = [10, -92 - br];
    const ha = -look;
    d += blob(tf([[-14, 4], [-15, -6], [-9, -14], [2, -16], [12, -12], [17, -4], [20, 2], [14, 8], [2, 10], [-8, 9]], hc, ha, 1));
    d += poly(tf([[-12, -8], [-12, -26], [-2, -14]], hc, ha, 1)) + poly(tf([[0, -14], [8, -28], [12, -10]], hc, ha, 1));
    eye = tf([[9, -4]], hc, ha, 1)[0];
    if (tail > 0.02) {
      const pts: Pt[] = [[-34, -4], [-50, -2], [-56, 4], [-44, 7], [-20, 6], [4, 4], [22, 2 + tw]];
      const n = Math.max(2, Math.round(pts.length * tail));
      d += limb(pts.slice(0, n), pts.slice(0, n).map((_, i) => 10 - i * 0.8));
    }
  } else if (pose === 'walk') {
    const ph = t * 2 * Math.PI * hz;
    const bob = Math.sin(ph * 2) * 1.2;
    d += blob([[-52, -40 + bob], [-44, -54 + bob], [-18, -58 + bob], [16, -58 + bob], [34, -54 + bob], [44, -44 + bob], [36, -32 + bob], [10, -30 + bob], [-24, -30 + bob], [-46, -30 + bob]]);
    const legs: Array<[Pt, number, boolean]> = [[[26, -40], 0, false], [[22, -40], Math.PI, false], [[-38, -40], Math.PI * 0.5, true], [[-34, -40], Math.PI * 1.5, true]];
    legs.forEach(([hp, o, hind]) => {
      const p = ph + o;
      const sw = Math.sin(p) * 10, lift = Math.max(0, Math.cos(p)) * 7;
      const h0: Pt = [hp[0], hp[1] + bob];
      if (hind) {
        const kn: Pt = [hp[0] + 8 + sw * 0.4, -24 + bob * 0.5];
        const hock: Pt = [hp[0] - 6 + sw * 0.8, -10 - lift * 0.6];
        const paw: Pt = [hp[0] + sw, -lift];
        d += limb([h0, kn, hock, paw], [16, 10, 7, 7]);
      } else {
        const paw: Pt = [hp[0] + sw, -lift];
        d += limb([h0, [hp[0] + sw * 0.5, -16], paw], [12, 8, 7]);
      }
    });
    const hc: Pt = [54, -62 + bob + Math.sin(ph) * 1.5];
    d += blob(tf([[-14, 6], [-15, -5], [-8, -13], [3, -15], [13, -10], [19, -2], [21, 4], [12, 9], [0, 10], [-9, 10]], hc, -look, 1));
    d += poly(tf([[-11, -8], [-10, -26], [-1, -13]], hc, -look, 1)) + poly(tf([[1, -13], [9, -27], [12, -9]], hc, -look, 1));
    d += capsule([40, -46 + bob], hc, 16, 14);
    eye = tf([[10, -3]], hc, -look, 1)[0];
    if (tail > 0.02) {
      const pts: Pt[] = [[-48, -48 + bob], [-62, -58], [-72, -76 + tw * 3], [-74, -96 + tw * 4], [-66, -108 + tw * 5]];
      const n = Math.max(2, Math.round(pts.length * tail));
      d += limb(pts.slice(0, n), [9, 8, 7, 6, 5].slice(0, n));
    }
  } else {
    // arch: back high, stiff legs, head low, tail up and puffed, hackles
    const sh = Math.sin(t * 2 * Math.PI * 7) * 0.6; // fine tremble
    d += blob([[-50, -42], [-46, -64], [-24, -84], [4, -86], [26, -70], [38, -50], [30, -38], [6, -50], [-22, -50], [-44, -36]]);
    d += limb([[-40, -46], [-44, -20], [-42, 0]], [14, 9, 8]) + limb([[-30, -46], [-30, -20], [-28, 0]], [12, 8, 8]);
    d += limb([[26, -50], [28, -24], [30, 0]], [12, 8, 8]) + limb([[18, -50], [20, -24], [21, 0]], [11, 8, 8]);
    const hc: Pt = [46, -46 + sh];
    d += blob(tf([[-14, 6], [-15, -5], [-8, -12], [3, -14], [13, -9], [19, -1], [21, 5], [12, 10], [0, 11], [-9, 10]], hc, 12, 1));
    d += poly(tf([[-12, -6], [-20, -16], [-2, -12]], hc, 12, 1)) + poly(tf([[2, -12], [-4, -22], [12, -8]], hc, 12, 1));
    d += capsule([32, -56], hc, 18, 15);
    eye = tf([[10, -2]], hc, 12, 1)[0];
    const hk = 0.4 + 0.6 * cl(bristle || 1);
    for (let i = 0; i < 14; i++) {
      const k = i / 13; const bx = lerp(-44, 26, k);
      const by = -64 - 22 * Math.sin(Math.PI * (k * 0.85 + 0.08)) - 4;
      const a = (k - 0.5) * 70;
      d += poly(tf([[-3.5, 4], [0, -9 * hk - rnd(i) * 5], [3.5, 4]], [bx, by], a, 1));
    }
    if (tail > 0.02) {
      const pts: Pt[] = [[-48, -52], [-58, -78], [-60, -106 + tw], [-56, -134 + tw * 2], [-50, -150 + tw * 3]];
      const n = Math.max(2, Math.round(pts.length * tail));
      d += limb(pts.slice(0, n), [16, 17, 16, 13, 9].slice(0, n));
      for (let i = 1; i < n; i++) d += poly(tf([[-4, 0], [-11, -5], [-3, -8]], pts[i], 0, 1)) + poly(tf([[4, 0], [11, -5], [3, -8]], pts[i], 0, 1));
    }
  }
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <path d={d} fill={c} />
      {eyes > 0.01 && (
        <g opacity={cl(eyes)}>
          <ellipse cx={eye[0]} cy={eye[1]} rx={9} ry={7} fill="url(#plt-glint)" opacity={0.7} />
          <ellipse cx={eye[0]} cy={eye[1]} rx={3.4} ry={2.6 * cl(eyes)} fill="#FFE08A" />
        </g>
      )}
    </g>
  );
};

// =====================================================================================================================
// HANDS AND FEET (close-ups)
// =====================================================================================================================
/**
 * A fist gripping a stick (side view, knuckles up). (x, y) = centre of the grip; the forearm comes in from `from`
 * (relative px, default upper-left). `stick` = the lidi/broom stick length each side (0 = none), drawn in a pale straw
 * colour (the scene's colour element). `squeeze` 0..1 tightens. s ≈ 1 → fist ≈ 110 px wide.
 */
export const HandGrip: React.FC<{x: number; y: number; s?: number; t?: number; from?: Pt; stick?: [number, number]; stickColor?: string; rot?: number; c?: string; sleeve?: boolean; flip?: boolean}> = ({
  x, y, s = 1, t = 0, from = [-330, -260], stick = [380, 380], stickColor = '#E9D7AE', rot = 0, c = 'currentColor', sleeve = true, flip,
}) => {
  const tr = Math.sin(t * 2 * Math.PI * 5.5) * 0.5;
  let d = '';
  const K = 1.32;
  d += blob(([[-52, -18], [-46, -44], [-26, -52], [-2, -54], [22, -52], [44, -46], [56, -30], [58, -6], [52, 22], [34, 34], [8, 36], [-18, 34], [-42, 24], [-54, 4]] as Pt[]).map(([px, py]) => [px * K, py * K] as Pt));
  [-34, -12, 10, 32].forEach((kx, i) => { d += ell([kx * K, (-50 + (i === 0 ? 5 : 0)) * K], 13, 10); });
  [-30, -8, 14, 34].forEach((kx) => { d += ell([(kx + 4) * K, 33 * K], 11, 8); });
  d += capsule([-34 * K, -6 * K], [48 * K, 16 * K], 36, 28) + circ([56 * K, 14 * K], 15);
  const wr: Pt = [-58, -26];
  const fl: Pt = add(wr, from);
  d += capsule(wr, add(wr, mul(from, 0.2)), 70, 74) + capsule(add(wr, mul(from, 0.2)), fl, 74, 96);
  if (sleeve) d += capsule(add(wr, mul(from, 0.66)), add(wr, mul(from, 1.25)), 112, 124);
  return (
    <g transform={`translate(${x} ${y + tr}) rotate(${rot}) scale(${flip ? -s : s} ${s})`}>
      {(stick[0] > 0 || stick[1] > 0) && (
        <path d={`M ${-stick[0]} ${3 + stick[0] * 0.01} Q 0 0 ${stick[1]} ${-2 - stick[1] * 0.015}`} stroke={stickColor} strokeWidth={6.5} strokeLinecap="round" fill="none" />
      )}
      <path d={d} fill={c} />
    </g>
  );
};

/**
 * A hand pinching (salt, a match). (x, y) = the pinch point (finger tips). `grains` 0..1 = salt falling from the
 * pinch (t-driven), `match` = a lit matchstick held in the pinch (flame at its tip), `from` = forearm direction.
 */
export const HandPinch: React.FC<{x: number; y: number; s?: number; t: number; from?: Pt; grains?: number; match?: number; c?: string; rot?: number; fall?: number; seed?: number}> = ({
  x, y, s = 1, t, from = [-300, -300], grains = 0, match = 0, c = 'currentColor', rot = 0, fall = 420, seed = 3,
}) => {
  let d = '';
  // back of the hand, index arching over the top, thumb along the bottom: they meet at the tips (0,0) and leave a lit gap
  d += blob([[-176, -112], [-120, -122], [-70, -112], [-46, -92], [-52, -64], [-84, -50], [-130, -46], [-170, -64]]);
  d += limb([[-62, -100], [-28, -92], [-6, -62], [0, -24], [1, -4]], [34, 28, 23, 18, 14]);
  d += limb([[-138, -56], [-92, -40], [-50, -22], [-20, -8], [-1, 0]], [36, 30, 24, 19, 15]);
  d += limb([[-74, -76], [-54, -64], [-52, -50]], [24, 20, 17]) + limb([[-92, -66], [-74, -54], [-74, -42]], [22, 19, 16]);
  const wr: Pt = [-166, -88];
  d += capsule(wr, add(wr, mul(from, 0.25)), 76, 80) + capsule(add(wr, mul(from, 0.25)), add(wr, from), 80, 96);
  const falling: React.ReactNode[] = [];
  if (grains > 0.01) {
    const N = 26;
    for (let i = 0; i < N; i++) {
      const per = 0.7 + rnd(i * 3 + seed) * 0.5;
      const ph = ((t + rnd(i * 7 + seed) * per) % per) / per;
      const gx = 2 + (rnd(i * 11 + seed) - 0.5) * 10 + ph * (rnd(i + seed) - 0.5) * 30;
      const gy = 6 + ph * ph * fall;
      falling.push(<circle key={i} cx={gx} cy={gy} r={2 + rnd(i * 5) * 1.6} fill={PLT.salt} opacity={cl(grains) * (1 - ph * 0.4)} />);
    }
  }
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      {falling}
      {match > 0.01 && (
        <g>
          <path d="M -6 2 L 62 46" stroke="#D9C49A" strokeWidth={6} strokeLinecap="round" />
          <circle cx={64} cy={47} r={6} fill="#3A1A0E" />
          <g transform="translate(66 46) rotate(-30)"><Flame x={0} y={0} s={0.55 * cl(match * 1.4)} t={t} seed={9} halo={0.7} /></g>
        </g>
      )}
      <path d={d} fill={c} />
    </g>
  );
};

/** An open hand reaching (palm down, fingers slightly spread), e.g. toward a door bolt. (x, y) = finger tips. */
export const HandReach: React.FC<{x: number; y: number; s?: number; t?: number; from?: Pt; c?: string; rot?: number; curl?: number}> = ({x, y, s = 1, t = 0, from = [-420, 120], c = 'currentColor', rot = 0, curl = 0}) => {
  const tr = Math.sin(t * 2 * Math.PI * 6) * 0.8;
  let d = '';
  d += blob([[-190, -30], [-150, -44], [-96, -40], [-70, -30], [-70, 6], [-110, 20], [-160, 16], [-196, 8]]);
  const fingers: Array<[number, number, number]> = [[-74, -30, -6], [-72, -16, 0], [-74, -2, 5], [-82, 10, 10]];
  fingers.forEach(([fx, fy, a], i) => {
    const L = [66, 74, 70, 54][i];
    const k = curl * 40;
    const p1: Pt = [fx + L * 0.5 * Math.cos((a + k * 0.5) * R2D), fy + L * 0.5 * Math.sin((a + k * 0.5) * R2D)];
    const p2: Pt = [p1[0] + L * 0.5 * Math.cos((a + k) * R2D), p1[1] + L * 0.5 * Math.sin((a + k) * R2D)];
    d += limb([[fx, fy], p1, p2], [19, 16, 13]);
  });
  d += limb([[-150, 10], [-110, 34], [-80, 40]], [30, 22, 16]);
  d += capsule([-190, -10], add([-190, -10], from), 74, 92);
  return <g transform={`translate(${x - 0} ${y + tr}) rotate(${rot}) scale(${s})`}><path d={d} fill={c} transform="translate(0 0)" /></g>;
};

/** A bare foot in profile (heel left, toes right). (x, y) = under the ball of the foot; `lift` 0..1 rolls onto the toes. */
export const Foot: React.FC<{x: number; y: number; s?: number; lift?: number; c?: string; flip?: boolean}> = ({x, y, s = 1, lift = 0, c = 'currentColor', flip}) => {
  const d = blob([[-150, -18], [-140, 0], [-60, 2], [10, 0], [56, -2], [74, -12], [66, -26], [30, -34], [-30, -50], [-80, -86], [-92, -150], [-96, -330], [-176, -330], [-170, -120], [-168, -50]]);
  return <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s}) rotate(${-lift * 28} 50 0)`}><path d={d} fill={c} /></g>;
};

// =====================================================================================================================
// ARCHITECTURE — rumah panggung, doors, windows, stairs, floors
// =====================================================================================================================
/**
 * Rumah panggung (stilt house). (x, y) = ground centre. w = body width; stilt = post height; lit 0..1 lights the windows
 * (warm, flickering); doorLit = the doorway; stairs on the right. Gable "horns" (crossed boards) at the roof peak.
 */
export const StiltHouse: React.FC<{x: number; y: number; w?: number; stilt?: number; wall?: number; roof?: number; t: number; lit?: number; doorLit?: number; c?: string; stairs?: boolean; flip?: boolean; windows?: number; s?: number}> = ({
  x, y, w = 520, stilt = 150, wall = 190, roof = 230, t, lit = 1, doorLit = 0, c = 'currentColor', stairs = true, flip, windows = 2, s = 1,
}) => {
  const hw = w / 2;
  const fy = -stilt; // floor
  const wy = fy - wall; // wall top
  let d = '';
  const posts = 6;
  for (let i = 0; i < posts; i++) { const px = -hw + 16 + (i * (w - 32)) / (posts - 1); d += poly([[px - 8, 0], [px + 8, 0], [px + 7, fy], [px - 7, fy]]); }
  // braces in the kolong
  d += poly([[-hw + 16, -10], [-hw + 26, -10], [-hw * 0.4 + 6, fy + 18], [-hw * 0.4 - 4, fy + 18]]);
  d += poly([[hw - 16, -10], [hw - 26, -10], [hw * 0.4 - 6, fy + 18], [hw * 0.4 + 4, fy + 18]]);
  d += poly([[-hw - 24, fy + 14], [hw + 64, fy + 14], [hw + 64, fy - 6], [-hw - 24, fy - 6]]);
  // walls
  d += poly([[-hw, fy], [hw, fy], [hw, wy], [-hw, wy]]);
  // veranda + railing on the right
  d += poly([[hw, fy - 4], [hw + 64, fy - 4], [hw + 64, fy - 52], [hw + 60, fy - 52], [hw + 60, fy - 10], [hw, fy - 10]]);
  for (let i = 0; i < 4; i++) d += poly([[hw + 8 + i * 15, fy - 6], [hw + 12 + i * 15, fy - 6], [hw + 12 + i * 15, fy - 50], [hw + 8 + i * 15, fy - 50]]);
  d += poly([[hw, fy - 52], [hw + 64, fy - 52], [hw + 64, fy - 58], [hw, fy - 58]]);
  // roof: steep gable with overhang + crossed horns + a lean-to over the veranda
  const ov = 46;
  d += poly([[-hw - ov, wy + 14], [hw + ov, wy + 14], [hw + ov - 10, wy], [0, wy - roof], [-hw - ov + 10, wy]]);
  d += poly([[-10, wy - roof + 18], [6, wy - roof + 24], [64, wy - roof - 52], [56, wy - roof - 58]]);
  d += poly([[10, wy - roof + 18], [-6, wy - roof + 24], [-64, wy - roof - 52], [-56, wy - roof - 58]]);
  d += poly([[hw - 10, wy + 40], [hw + 96, fy - 62], [hw + 92, fy - 50], [hw - 10, wy + 56]]);
  if (stairs) {
    const sx = hw + 64, ex = sx + 120;
    d += poly([[sx - 4, fy - 4], [sx + 6, fy - 4], [ex + 8, 0], [ex - 4, 0]]);
    d += poly([[sx + 22, fy - 4], [sx + 32, fy - 4], [ex + 34, 0], [ex + 22, 0]]);
    for (let i = 1; i < 6; i++) { const k = i / 6; const yy = lerp(fy, 0, k); const xx = lerp(sx, ex, k); d += poly([[xx - 6, yy - 3], [xx + 32, yy - 3], [xx + 32, yy + 3], [xx - 6, yy + 3]]); }
  }
  const f = flick(t, 11, 1);
  const L = cl(lit) * (0.86 + 0.14 * (0.5 + 0.5 * f));
  const winW = 70, winH = 92;
  const wins: number[] = windows === 1 ? [-hw * 0.35] : windows === 3 ? [-hw * 0.6, -hw * 0.1, hw * 0.4] : [-hw * 0.55, hw * 0.05];
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <path d={d} fill={c} />
      {wins.map((wx, i) => (
        <g key={i}>
          {L > 0.01 && <rect x={wx - winW / 2} y={wy + 44} width={winW} height={winH} fill={i % 2 ? '#F2A949' : '#F6B858'} opacity={L} />}
          {L > 0.01 && <rect x={wx - winW / 2 - 70} y={wy + 4} width={winW + 140} height={winH + 80} fill="url(#plt-halo)" opacity={L * 0.55} />}
          <path fill={c} d={`M ${wx - 3} ${wy + 44} L ${wx + 3} ${wy + 44} L ${wx + 3} ${wy + 44 + winH} L ${wx - 3} ${wy + 44 + winH} Z M ${wx - winW / 2} ${wy + 44 + winH / 2 - 3} L ${wx + winW / 2} ${wy + 44 + winH / 2 - 3} L ${wx + winW / 2} ${wy + 44 + winH / 2 + 3} L ${wx - winW / 2} ${wy + 44 + winH / 2 + 3} Z`} />
        </g>
      ))}
      {doorLit > 0.01 && <rect x={hw - 70} y={fy - 150} width={52} height={150} fill="#F0A445" opacity={cl(doorLit) * (0.86 + 0.14 * f)} />}
    </g>
  );
};

/**
 * Interior door (papan kayu) with a light seam: `seam` 0..1 lights the gap at the latch side and under the door (warm
 * light outside), `feet` = shadows of feet breaking the bottom seam (0..1 presence, x offset), `ajar` 0..1 opens a
 * wedge of light. `knock` = a time the panel jolts. (x, y) = bottom-left of the door; w × h.
 */
export const Door: React.FC<{x: number; y: number; w?: number; h?: number; t: number; seam?: number; feet?: number; feetX?: number; ajar?: number; knocks?: number[]; c?: string; cool?: boolean; seed?: number}> = ({
  x, y, w = 230, h = 520, t, seam = 0, feet = 0, feetX = 0, ajar = 0, knocks = [], c = 'currentColor', cool, seed = 5,
}) => {
  const f = flick(t, seed, 1);
  const jolt = knocks.reduce((m, k) => m + (t >= k && t < k + 0.18 ? Math.sin((t - k) * 90) * 3 * (1 - (t - k) / 0.18) : 0), 0);
  const S = cl(seam) * (0.8 + 0.2 * (0.5 + 0.5 * f));
  const col = cool ? '#CFD8E2' : '#FFD991';
  const gap = 5 + ajar * 70;
  return (
    <g transform={`translate(${x} ${y})`}>
      {/* light outside the door */}
      {S > 0.01 && (
        <g opacity={S}>
          <rect x={w - 2} y={-h - 4} width={gap + 4} height={h + 4} fill={col} />
          <rect x={-4} y={-6} width={w + gap + 8} height={7} fill={col} />
          <rect x={w - 40} y={-h} width={gap + 80} height={h} fill="url(#plt-seam-v)" opacity={0.55} />
          <rect x={-30} y={-22} width={w + 60} height={40} fill="url(#plt-seam-h)" opacity={0.6} />
          <path d={`M ${-10} 0 L ${w + gap + 10} 0 L ${w + gap + 140} 150 L ${-120} 150 Z`} fill="url(#plt-spill)" opacity={0.6} />
        </g>
      )}
      {feet > 0.01 && (
        <g fill={c} opacity={cl(feet)}>
          <rect x={w * 0.28 + feetX} y={-7} width={36} height={9} />
          <rect x={w * 0.56 + feetX} y={-7} width={36} height={9} />
          <path d={`M ${w * 0.28 + feetX - 40} 150 L ${w * 0.28 + feetX + 2} 2 L ${w * 0.28 + feetX + 34} 2 L ${w * 0.28 + feetX + 60} 150 Z M ${w * 0.56 + feetX + 10} 150 L ${w * 0.56 + feetX + 2} 2 L ${w * 0.56 + feetX + 34} 2 L ${w * 0.56 + feetX + 110} 150 Z`} opacity={0.65} />
        </g>
      )}
      {/* frame + panel */}
      <g fill={c}>
        <path d={`M -34 8 L -14 8 L -14 ${-h - 4} L ${w + gap + 14} ${-h - 4} L ${w + gap + 14} 8 L ${w + gap + 34} 8 L ${w + gap + 34} ${-h - 34} L -34 ${-h - 34} Z`} />
        <g transform={`translate(${jolt} 0)`}>
          <path d={`M 0 -6 L ${w} -6 L ${w} ${-h} L 0 ${-h} Z`} />
          <path d={`M ${w - 34} ${-h * 0.52} L ${w + 6 + gap * 0.2} ${-h * 0.52} L ${w + 6 + gap * 0.2} ${-h * 0.52 + 12} L ${w - 34} ${-h * 0.52 + 12} Z`} />
        </g>
      </g>
    </g>
  );
};

/**
 * Wooden window with vertical bars (jeruji) and two open shutters. Outside is night: `outside` colour shows through
 * (moonlit cool, or a faint warm haze); `q` 0..1 its brightness. (x, y) = top-left, w × h.
 */
export const Window: React.FC<{x: number; y: number; w?: number; h?: number; q?: number; outside?: 'moon' | 'warm' | 'dark'; bars?: number; c?: string; t?: number; shutters?: boolean}> = ({
  x, y, w = 220, h = 260, q = 1, outside = 'dark', bars = 4, c = 'currentColor', t = 0, shutters = false,
}) => {
  const fillO = outside === 'moon' ? '#5D6B7C' : outside === 'warm' ? '#8D4A1C' : '#140804';
  let d = `M -18 -18 L ${w + 18} -18 L ${w + 18} ${h + 18} L -18 ${h + 18} Z M 0 0 L 0 ${h} L ${w} ${h} L ${w} 0 Z `;
  for (let i = 1; i <= bars; i++) { const bx = (i * w) / (bars + 1); d += `M ${bx - 5} 0 L ${bx + 5} 0 L ${bx + 5} ${h} L ${bx - 5} ${h} Z `; }
  d += `M -18 ${h * 0.5 - 6} L ${w + 18} ${h * 0.5 - 6} L ${w + 18} ${h * 0.5 + 4} L -18 ${h * 0.5 + 4} Z `;
  if (shutters) d += `M -18 -18 L -78 -2 L -78 ${h + 2} L -18 ${h + 18} Z M ${w + 18} -18 L ${w + 78} -2 L ${w + 78} ${h + 2} L ${w + 18} ${h + 18} Z`;
  d += `M -30 ${h + 18} L ${w + 30} ${h + 18} L ${w + 30} ${h + 30} L -30 ${h + 30} Z`;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={0} y={0} width={w} height={h} fill={fillO} opacity={q} />
      {outside === 'moon' && <rect x={0} y={0} width={w} height={h} fill="url(#plt-halo)" opacity={0.15 * q + 0.03 * Math.sin(t)} />}
      <path d={d} fill={c} fillRule="evenodd" />
    </g>
  );
};

/** Wooden stairs (tangga kayu) in profile: n treads from (x, y) bottom going up-right by (run, rise) each. */
export const Stairs: React.FC<{x: number; y: number; n?: number; run?: number; rise?: number; c?: string; tread?: number}> = ({x, y, n = 6, run = 46, rise = 40, c = 'currentColor', tread = 12}) => {
  let d = '';
  const ex = n * run, ey = -n * rise;
  d += poly([[-6, 6], [10, 6], [ex + 10, ey], [ex - 6, ey]]);
  d += poly([[-6 + 18, 6], [10 + 18, 6], [ex + 28, ey], [ex + 12, ey]]);
  for (let i = 1; i <= n; i++) d += poly([[i * run - 18, -i * rise], [i * run + 40, -i * rise], [i * run + 40, -i * rise + tread], [i * run - 18, -i * rise + tread]]);
  return <path d={d} fill={c} transform={`translate(${x} ${y})`} />;
};

/** Stairs seen from the bottom looking up (front view): treads as horizontal bars with gaps of light between them. */
export const StairsFront: React.FC<{x: number; y: number; w?: number; n?: number; h?: number; c?: string; persp?: number}> = ({x, y, w = 520, n = 7, h = 700, c = 'currentColor', persp = 0.22}) => {
  let d = '';
  for (let i = 0; i < n; i++) {
    const k0 = i / n, k1 = (i + 0.4) / n;
    const yy0 = -h * (1 - (1 - k0) ** 1.35), yy1 = -h * (1 - (1 - k1) ** 1.35);
    const ww0 = w * (1 - persp * k0), ww1 = w * (1 - persp * k1);
    d += poly([[-ww0 / 2, yy0], [ww0 / 2, yy0], [ww1 / 2, yy1], [-ww1 / 2, yy1]]);
  }
  d += poly([[-w / 2 - 30, 0], [-w / 2, 0], [-w * (1 - persp) / 2, -h], [-w * (1 - persp) / 2 - 24, -h]]);
  d += poly([[w / 2 + 30, 0], [w / 2, 0], [w * (1 - persp) / 2, -h], [w * (1 - persp) / 2 + 24, -h]]);
  return <path d={d} fill={c} transform={`translate(${x} ${y})`} />;
};

/** Floor of planks seen from above-ish (close-up): planks with gaps; light from below glows in the gaps (`glow`), and a
 *  dark shape passing below darkens them (`passX` world x of the passer, `passW` width). */
export const FloorSlats: React.FC<{x: number; y: number; w: number; h: number; n?: number; glow?: number; passX?: number; passW?: number; t?: number; c?: string; cool?: boolean}> = ({
  x, y, w, h, n = 8, glow = 1, passX = -1e9, passW = 260, t = 0, c = 'currentColor', cool = true,
}) => {
  const gaps: React.ReactNode[] = [];
  const pw = h / n;
  for (let i = 1; i < n; i++) {
    const gy = i * pw;
    const segs = 24;
    for (let k = 0; k < segs; k++) {
      const gx = (k / segs) * w;
      const dx = Math.abs(x + gx + w / segs / 2 - passX);
      const block = cl(1 - (dx - passW * 0.35) / (passW * 0.4));
      const a = glow * (1 - 0.92 * block) * (0.75 + 0.25 * Math.sin(k * 1.7 + i * 2.3 + t * 0.6));
      gaps.push(<rect key={`${i}-${k}`} x={gx} y={gy - 2.5} width={w / segs + 0.6} height={5} fill={cool ? '#BFCBD8' : '#FFC876'} opacity={cl(a)} />);
    }
  }
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={0} y={0} width={w} height={h} fill={c} />
      {gaps}
    </g>
  );
};

/** Kelambu (mosquito net) hanging over a sleeping place: a translucent tent with vertical folds. (x, y) = floor centre. */
export const Kelambu: React.FC<{x: number; y: number; w?: number; h?: number; t: number; q?: number; sway?: number; color?: string}> = ({x, y, w = 760, h = 640, t, q = 1, sway = 1, color = '#F0C989'}) => {
  const sw = wiggle(t, 0.13, 6 * sway, 3);
  const top = -h, tw = w * 0.62;
  const outline = `M ${-tw / 2} ${top} L ${tw / 2} ${top} L ${w / 2 + sw} 0 L ${-w / 2 + sw * 0.6} 0 Z`;
  const folds = Array.from({length: 9}, (_, i) => {
    const k = (i + 1) / 10;
    const x0 = lerp(-tw / 2, tw / 2, k), x1 = lerp(-w / 2 + sw * 0.6, w / 2 + sw, k) + Math.sin(i * 2.1 + t * 0.4) * 6 * sway;
    return `M ${x0.toFixed(1)} ${top} Q ${((x0 + x1) / 2 + Math.sin(i) * 10).toFixed(1)} ${(top / 2).toFixed(1)} ${x1.toFixed(1)} 0`;
  }).join(' ');
  return (
    <g transform={`translate(${x} ${y})`} opacity={q}>
      <path d={outline} fill={color} opacity={0.1} />
      <path d={folds} fill="none" stroke={color} strokeWidth={2.2} opacity={0.22} />
      <path d={outline} fill="none" stroke={color} strokeWidth={2.5} opacity={0.28} />
      <path d={`M ${-tw / 2 - 10} ${top} L ${tw / 2 + 10} ${top}`} stroke={PLT.ink} strokeWidth={8} />
    </g>
  );
};

// =====================================================================================================================
// NATURE — palms, randu, banana, bamboo, grass, horizon, river, far kampung
// =====================================================================================================================
/** Coconut palm. (x, y) = base; h = height; bend = top offset px; fronds arch out and droop, leaflets hang. */
export const Palm: React.FC<{x: number; y: number; h?: number; bend?: number; t: number; seed?: number; c?: string; s?: number; wind?: number}> = ({
  x, y, h = 620, bend = 60, t, seed = 1, c = 'currentColor', s = 1, wind = 1,
}) => {
  const top: Pt = [bend, -h];
  const tr: Pt[] = [[0, 0], [bend * 0.12, -h * 0.35], [bend * 0.48, -h * 0.72], top];
  let d = limb(tr, [30, 23, 18, 15]);
  for (let i = 1; i < 14; i++) { const q = i / 14; const p = [lerp(0, bend, q * q), -h * q] as Pt; d += ell([p[0], p[1]], 12 - q * 3, 2.2); }
  const A = [-172, -154, -136, -120, -104, -76, -60, -44, -26, -8, 8];
  A.forEach((a0r, i) => {
    const a0 = a0r + (rnd(i + seed) - 0.5) * 10;
    const a = a0 + wiggle(t * wind, 0.22, 3.5 * wind, i + seed);
    const side = a0 < -90 ? -1 : 1;
    const flat = 1 - Math.abs(Math.sin(a0 * R2D));
    const L = 230 + rnd(i * 3 + seed) * 60 + flat * 40;
    const droop = 60 + 50 * flat;
    const sp: Pt[] = [top];
    for (let k = 1; k <= 12; k++) {
      const q = k / 12;
      const dir = a + side * q ** 1.5 * droop;
      const prev = sp[k - 1];
      sp.push([prev[0] + Math.cos(dir * R2D) * L / 12, prev[1] + Math.sin(dir * R2D) * L / 12]);
    }
    d += limb(sp, sp.map((_, k) => 8 - k * 0.55));
    for (let k = 2; k < 12; k++) {
      const p = sp[k], q2 = sp[k + 1];
      const dx = q2[0] - p[0], dy = q2[1] - p[1];
      const nl = Math.hypot(dx, dy) || 1;
      const qq = k / 12;
      const len = (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, qq * 1.15))) * 92;
      [-1, 1].forEach((sd) => {
        const ga = 90 + sd * (22 + 10 * rnd(i * 7 + k * 3 + sd + seed)) - side * 18;
        const tip: Pt = [p[0] + Math.cos(ga * R2D) * len + (dx / nl) * len * 0.35, p[1] + Math.sin(ga * R2D) * len + (dy / nl) * len * 0.2];
        d += poly([[p[0] - dx * 0.25, p[1] - dy * 0.25], [p[0] + dx * 0.55, p[1] + dy * 0.55], tip]);
      });
    }
  });
  d += circ(top, 24) + ell([top[0] - 6, top[1] + 26], 18, 22);
  return <path d={d} fill={c} transform={`translate(${x} ${y}) scale(${s})`} />;
};

/** Randu (kapok) tree: tall straight trunk with buttress roots, uneven tiers of near-horizontal branches carrying
 *  clumped leaves and hanging pods. */
export const Randu: React.FC<{x: number; y: number; h?: number; t: number; seed?: number; c?: string; s?: number; tiers?: number}> = ({x, y, h = 900, t, seed = 2, c = 'currentColor', s = 1, tiers = 5}) => {
  let d = limb([[0, 0], [2, -h * 0.5], [6, -h * 1.02]], [70, 44, 16]);
  d += poly([[-86, 0], [-26, -120], [-18, 0]]) + poly([[78, 0], [24, -100], [16, 0]]) + poly([[-30, 0], [-6, -60], [10, 0]]);
  for (let i = 0; i < tiers; i++) {
    const k = i / (tiers - 1);
    const by = -h * (0.4 + 0.58 * k) + (rnd(i * 3 + seed) - 0.5) * 30;
    [-1, 1].forEach((side, si) => {
      if (rnd(i * 5 + si + seed) < 0.12 && i < tiers - 1) return;
      const len = (1 - k * 0.5) * (200 + rnd(i * 7 + si + seed) * 120);
      const sway = wiggle(t, 0.18, 2.5, i * 2 + si + seed);
      const up = (rnd(i * 11 + si + seed) - 0.3) * 34;
      const pts: Pt[] = [[0, by], [side * len * 0.35, by - up * 0.3 - 2], [side * len * 0.7, by - up * 0.7 + sway * 0.5], [side * len, by - up + sway]];
      d += limb(pts, [18 - k * 7, 11 - k * 4, 7, 3]);
      const nc = 3 + Math.floor(rnd(i * 13 + si + seed) * 3);
      for (let j = 0; j < nc; j++) {
        const q = 0.32 + (j / nc) * 0.7 + rnd(j + i + seed) * 0.08;
        const px = side * len * q, py = by - up * q + sway * q;
        const cw = 18 + rnd(i * 9 + j + seed) * 20;
        for (let m = 0; m < 4; m++) {
          const ox = (rnd(i * 31 + j * 7 + m + seed) - 0.5) * cw * 1.6, oy = -8 - rnd(i * 23 + j * 5 + m + seed) * 18;
          d += ell([px + ox, py + oy], cw * (0.35 + 0.3 * rnd(m + j + i)), 6 + rnd(i + j * 3 + m) * 7);
        }
        const np = rnd(i * 17 + j * 3 + seed) > 0.4 ? 1 + Math.floor(rnd(j * 3 + i) * 3) : 0;
        for (let m = 0; m < np; m++) {
          const ox = px + (m - (np - 1) / 2) * 12 + side * 4;
          const pl = 10 + rnd(j + i + m * 7) * 22;
          const pyy = py + pl;
          d += capsule([ox, py - 2], [ox + sway * 0.3, pyy], 2.2, 1.8) + ell([ox + sway * 0.3, pyy + 10], 5, 12);
        }
      }
    });
  }
  return <path d={d} fill={c} transform={`translate(${x} ${y}) scale(${s})`} />;
};

/** Banana plant: pseudostem + long arching leaf blades with torn edges, one broken leaf hanging. */
export const Banana: React.FC<{x: number; y: number; h?: number; t: number; seed?: number; c?: string; s?: number}> = ({x, y, h = 360, t, seed = 3, c = 'currentColor', s = 1}) => {
  let d = limb([[0, 0], [3, -h * 0.6], [6, -h]], [48, 38, 28]);
  const leaves: Array<[number, number, number]> = [[-150, 1, 50], [-122, 0.95, 40], [-96, 0.8, 20], [-62, 1.05, -30], [-30, 1, -55], [4, 0.85, -60], [-176, 0.7, 150]];
  leaves.forEach(([a0, lk, bendA], i) => {
    const a = a0 + wiggle(t, 0.2, 3, i + seed);
    const L = 270 * lk;
    const base: Pt = [6, -h + 14];
    const sp: Pt[] = [base];
    for (let k = 1; k <= 10; k++) {
      const q = k / 10;
      const dir = a + bendA * q * q;
      sp.push([sp[k - 1][0] + Math.cos(dir * R2D) * L / 10, sp[k - 1][1] + Math.sin(dir * R2D) * L / 10]);
    }
    const left: Pt[] = [], right: Pt[] = [];
    for (let k = 1; k <= 10; k++) {
      const p = sp[k], pr = sp[k - 1];
      const dx = p[0] - pr[0], dy = p[1] - pr[1];
      const nl = Math.hypot(dx, dy) || 1;
      const nx = -dy / nl, ny = dx / nl;
      const q = k / 10;
      const w = (q < 0.15 ? q / 0.15 * 0.3 : Math.sin(Math.PI * Math.min(1, q * 0.95 + 0.05)) ** 0.6) * 50 * (k === 10 ? 0.05 : 1);
      const tornL = rnd(k * 3 + i * 7 + seed) > 0.62 ? 0.25 : 1;
      const tornR = rnd(k * 5 + i * 11 + seed) > 0.66 ? 0.3 : 1;
      left.push([p[0] + nx * w * tornL, p[1] + ny * w * tornL]);
      if (tornL < 1) left.push([p[0] + nx * w, p[1] + ny * w + 3]);
      right.push([p[0] - nx * w * 0.75 * tornR, p[1] - ny * w * 0.75 * tornR]);
    }
    d += poly([base, ...left, ...right.reverse()]);
    d += limb(sp.slice(0, 6), [6, 5, 4.5, 4, 3.5, 3]);
  });
  return <path d={d} fill={c} transform={`translate(${x} ${y}) scale(${s})`} />;
};

/** A clump of bamboo: curving culms with node marks and leaf tufts. */
export const Bamboo: React.FC<{x: number; y: number; h?: number; t: number; n?: number; seed?: number; c?: string; s?: number}> = ({x, y, h = 760, t, n = 6, seed = 4, c = 'currentColor', s = 1}) => {
  let d = '';
  for (let i = 0; i < n; i++) {
    const ox = (i - (n - 1) / 2) * 18 + (rnd(i + seed) - 0.5) * 10;
    const hh = h * (0.75 + rnd(i * 3 + seed) * 0.35);
    const bend = (ox * 1.6 + (rnd(i * 5 + seed) - 0.5) * 140) + wiggle(t, 0.18, 10, i + seed);
    const pts: Pt[] = Array.from({length: 7}, (_, k) => { const q = k / 6; return [ox + bend * q * q, -hh * q] as Pt; });
    d += limb(pts, [14, 13, 12, 10, 8, 6, 4]);
    for (let k = 3; k < 7; k++) {
      const p = pts[k];
      for (let j = 0; j < 4; j++) {
        const side = j % 2 ? 1 : -1;
        const a = 90 - side * (35 + rnd(i * 17 + k * 3 + j + seed) * 45);
        const L = 46 + rnd(j + k + i) * 34;
        const tip: Pt = [p[0] + Math.cos(a * R2D) * L, p[1] + Math.sin(a * R2D) * L];
        const mid: Pt = [p[0] + Math.cos(a * R2D) * L * 0.45, p[1] + Math.sin(a * R2D) * L * 0.45];
        const nx = -Math.sin(a * R2D) * 6, ny = Math.cos(a * R2D) * 6;
        d += poly([p, [mid[0] + nx, mid[1] + ny], tip, [mid[0] - nx, mid[1] - ny]]);
      }
    }
  }
  return <path d={d} fill={c} transform={`translate(${x} ${y}) scale(${s})`} />;
};

/** Ground band with a grassy top edge from x0 to x1 at y (fills down by `depth`). */
export const Grass: React.FC<{x0: number; x1: number; y: number; depth?: number; seed?: number; c?: string; t?: number; tall?: number}> = ({x0, x1, y, depth = 900, seed = 5, c = 'currentColor', t = 0, tall = 1}) => {
  let d = `M ${x0} ${y + depth} L ${x0} ${y} `;
  const n = Math.max(8, Math.round((x1 - x0) / 9));
  for (let i = 0; i <= n; i++) {
    const gx = x0 + (i / n) * (x1 - x0);
    const hh = (6 + rnd(i * 1.7 + seed) * 26 * tall) * (rnd(i * 3.1 + seed) > 0.85 ? 2 : 1);
    const sw = Math.sin(t * 1.3 + i * 0.7) * 2;
    d += `L ${n1(gx - 3)} ${y} L ${n1(gx + sw)} ${n1(y - hh)} L ${n1(gx + 3)} ${y} `;
  }
  d += `L ${x1} ${y + depth} Z`;
  return <path d={d} fill={c} />;
};

/** A soft far horizon (hills / tree line) from x0 to x1 around y with bumps; deterministic. */
export const Horizon: React.FC<{x0: number; x1: number; y: number; amp?: number; seed?: number; c?: string; trees?: boolean; depth?: number}> = ({x0, x1, y, amp = 60, seed = 6, c = 'currentColor', trees = true, depth = 900}) => {
  const pts: Pt[] = [];
  const n = Math.max(6, Math.round((x1 - x0) / 60));
  for (let i = 0; i <= n; i++) {
    const gx = x0 + (i / n) * (x1 - x0);
    const base = Math.sin(i * 0.35 + seed) * amp * 0.6 + Math.sin(i * 0.11 + seed * 2) * amp;
    const bump = trees ? (rnd(i * 2.3 + seed) ** 2) * amp * 0.9 : 0;
    pts.push([gx, y - base - bump]);
  }
  const d = `M ${x0} ${y + depth} L ${pts.map(P2).join(' L ')} L ${x1} ${y + depth} Z`;
  return <path d={d} fill={c} />;
};

/** River band: dark water with flickering light reflections (horizontal strokes) under a light at `lx`. */
export const River: React.FC<{x0: number; x1: number; y: number; h?: number; t: number; lx?: number; q?: number; seed?: number}> = ({x0, x1, y, h = 160, t, lx = 0, q = 1, seed = 8}) => {
  const strokes: React.ReactNode[] = [];
  for (let i = 0; i < 46; i++) {
    const ry = y + 10 + (i / 46) * (h - 20);
    const spread = 80 + (ry - y) * 1.6;
    const rx = lx + (rnd(i * 3 + seed) - 0.5) * spread * 2 + Math.sin(t * 0.8 + i) * 12;
    const w = 20 + rnd(i * 7 + seed) * 70;
    const a = (0.25 + 0.6 * rnd(i * 11 + seed)) * (0.6 + 0.4 * Math.sin(t * 3 + i * 1.3)) * cl(1 - Math.abs(rx - lx) / (spread * 1.3));
    if (a < 0.03) continue;
    strokes.push(<rect key={i} x={rx - w / 2} y={ry} width={w} height={2.5 + (ry - y) / 70} rx={1.5} fill="#FFC56E" opacity={a * q} />);
  }
  return (
    <g>
      <rect x={x0} y={y} width={x1 - x0} height={h} fill="#0A0402" opacity={0.85} />
      {strokes}
    </g>
  );
};

/** A row of far kampung houses (small gabled roofs) with window lights that go out one by one (`out` 0..1). */
export const KampungRow: React.FC<{x0: number; x1: number; y: number; n?: number; t: number; out?: number; seed?: number; c?: string; scale?: number}> = ({x0, x1, y, n = 9, t, out = 0, seed = 9, c = 'currentColor', scale = 1}) => {
  let d = '';
  const lights: React.ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const cx = lerp(x0, x1, (i + 0.5) / n) + (rnd(i + seed) - 0.5) * 40;
    const w = (70 + rnd(i * 3 + seed) * 50) * scale, hh = (40 + rnd(i * 5 + seed) * 26) * scale, rf = (34 + rnd(i * 7) * 20) * scale;
    const stilt = rnd(i * 9 + seed) > 0.5 ? 18 * scale : 0;
    d += poly([[cx - w / 2, y - stilt], [cx + w / 2, y - stilt], [cx + w / 2, y - stilt - hh], [cx - w / 2, y - stilt - hh]]);
    d += poly([[cx - w / 2 - 10 * scale, y - stilt - hh + 4], [cx + w / 2 + 10 * scale, y - stilt - hh + 4], [cx, y - stilt - hh - rf]]);
    if (stilt) for (let k = 0; k < 3; k++) d += poly([[cx - w / 2 + 4 + k * (w - 8) / 2, y], [cx - w / 2 + 8 + k * (w - 8) / 2, y], [cx - w / 2 + 8 + k * (w - 8) / 2, y - stilt], [cx - w / 2 + 4 + k * (w - 8) / 2, y - stilt]]);
    const offAt = rnd(i * 13 + seed);
    const on = out < offAt ? 1 : 0;
    const fl = 0.85 + 0.15 * Math.sin(t * 7 + i * 3);
    if (rnd(i * 17 + seed) > 0.25) lights.push(<rect key={i} x={cx - 7 * scale} y={y - stilt - hh * 0.62} width={14 * scale} height={14 * scale} fill="#FFC064" opacity={on * fl} />);
  }
  return (
    <g>
      <path d={d} fill={c} />
      {lights}
    </g>
  );
};

// =====================================================================================================================
// SMALL PROPS
// =====================================================================================================================
/** Sapu lidi (stick broom): a bundle of thin sticks tied near the top. (x, y) = bundle tip on the floor. */
export const Broom: React.FC<{x: number; y: number; s?: number; rot?: number; c?: string; missing?: number}> = ({x, y, s = 1, rot = 0, c = 'currentColor', missing = -1}) => {
  let d = '';
  for (let i = 0; i < 22; i++) {
    if (i === missing) continue;
    const a = (i - 11) * 1.6;
    const L = 300 + rnd(i) * 30;
    d += capsule([0, -330], [Math.sin(a * R2D) * L * 0.6 + (i - 11) * 2, -330 + Math.cos(a * R2D) * L], 3.2, 2);
  }
  d += poly([[-16, -350], [16, -350], [14, -318], [-14, -318]]);
  d += capsule([0, -330], [0, -430], 18, 10);
  return <path d={d} fill={c} transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} />;
};

/** Kendi (clay water jug). */
export const Kendi: React.FC<{x: number; y: number; s?: number; c?: string}> = ({x, y, s = 1, c = 'currentColor'}) => (
  <path fill={c} transform={`translate(${x} ${y}) scale(${s})`} d={blob([[-22, 0], [-44, -24], [-46, -56], [-30, -82], [-14, -92], [-12, -124], [12, -124], [14, -92], [30, -82], [46, -56], [44, -24], [22, 0]]) + capsule([30, -64], [74, -84], 14, 9)} />
);

/** A low wooden shelf with jars/bottles (interior depth prop). */
export const Shelf: React.FC<{x: number; y: number; w?: number; c?: string; seed?: number}> = ({x, y, w = 300, c = 'currentColor', seed = 2}) => {
  let d = poly([[0, 0], [w, 0], [w, -10], [0, -10]]) + poly([[8, 0], [20, 0], [20, 60], [8, 60]]) + poly([[w - 20, 0], [w - 8, 0], [w - 8, 60], [w - 20, 60]]);
  for (let i = 0; i < 5; i++) {
    const jx = 30 + i * (w - 60) / 4, jh = 30 + rnd(i + seed) * 40, jw = 16 + rnd(i * 3 + seed) * 14;
    d += blob([[jx - jw, -10], [jx - jw - 2, -10 - jh * 0.7], [jx - jw * 0.4, -10 - jh], [jx + jw * 0.4, -10 - jh], [jx + jw + 2, -10 - jh * 0.7], [jx + jw, -10]]);
  }
  return <path d={d} fill={c} transform={`translate(${x} ${y})`} />;
};

/** Tampah (round woven tray) hung on the wall — an instantly-kampung wall silhouette. */
export const Tampah: React.FC<{x: number; y: number; r?: number; c?: string}> = ({x, y, r = 90, c = 'currentColor'}) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={r} fill={c} />
    <path d={`M 0 ${-r - 26} L 0 ${-r}`} stroke={c} strokeWidth={3} />
  </g>
);

/** A caping (conical farmer's hat) hung on a nail — an instantly-kampung wall silhouette. (x, y) = the nail. */
export const CapingWall: React.FC<{x: number; y: number; r?: number; c?: string; tilt?: number}> = ({x, y, r = 95, c = 'currentColor', tilt = -6}) => (
  <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
    <path d={`M 0 0 L 0 ${r * 0.28}`} stroke={c} strokeWidth={3} />
    <path d={`M ${-r} ${r * 0.95} Q 0 ${r * 1.08} ${r} ${r * 0.95} L ${r * 0.06} ${r * 0.24} Q 0 ${r * 0.2} ${-r * 0.06} ${r * 0.24} Z`} fill={c} />
    <path d={`M ${-r * 0.5} ${r * 0.96} Q ${-r * 0.1} ${r * 1.5} ${r * 0.1} ${r * 1.02}`} fill="none" stroke={c} strokeWidth={3} />
  </g>
);

/** A sarung/kain hanging from a nail on the wall (draped folds, slight sway). (x, y) = the nail. */
export const Cloth: React.FC<{x: number; y: number; w?: number; h?: number; t?: number; c?: string}> = ({x, y, w = 150, h = 260, t = 0, c = 'currentColor'}) => {
  const sw = wiggle(t, 0.12, 3, 4);
  const d = blob([[-6, 0], [6, 0], [w * 0.5, h * 0.12], [w * 0.56 + sw, h * 0.7], [w * 0.42 + sw, h], [w * 0.1 + sw, h * 0.92], [-w * 0.15 + sw, h * 1.02], [-w * 0.46 + sw, h * 0.9], [-w * 0.52 + sw * 0.6, h * 0.5], [-w * 0.44, h * 0.12]]);
  return <path d={d} fill={c} transform={`translate(${x} ${y})`} />;
};

/** Floor line + skirting for an interior: a solid floor from y down, with plank seams catching a little light. */
export const Floor: React.FC<{x0: number; x1: number; y: number; depth?: number; c?: string; seams?: number}> = ({x0, x1, y, depth = 1400, c = 'currentColor', seams = 0.12}) => (
  <g>
    <rect x={x0} y={y} width={x1 - x0} height={depth} fill={c} />
    {seams > 0 && [0, 1, 2].map((i) => <rect key={i} x={x0} y={y + 6 + i * 26 + i * i * 10} width={x1 - x0} height={1.6} fill="#E08A35" opacity={seams * (1 - i * 0.3)} />)}
  </g>
);

/** Hanging oil lantern (lampu teplok on a wall hook) — a second light source prop. */
export const Teplok: React.FC<{x: number; y: number; s?: number; t: number; seed?: number; still?: number; out?: number; c?: string}> = ({x, y, s = 1, t, seed = 6, still, out, c = 'currentColor'}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path fill={c} d="M -6 -150 L 6 -150 L 6 -96 L 26 -96 L 26 -90 L 6 -90 L 6 -70 L -6 -70 Z M -26 -12 L 26 -12 L 30 0 L -30 0 Z M -16 -12 Q -24 -40 -12 -56 L 12 -56 Q 24 -40 16 -12 Z M -10 -56 L 10 -56 L 6 -70 L -6 -70 Z" />
    <path d="M -15 -56 Q -30 -80 -14 -110 L 14 -110 Q 30 -80 15 -56 Z" fill="#FFE0A0" opacity={0.18} />
    <Flame x={0} y={-62} s={0.6} t={t} seed={seed} still={still} out={out} halo={0.9} />
  </g>
);

/** Fence of split bamboo (pagar) from x0 to x1 standing on y. */
export const Fence: React.FC<{x0: number; x1: number; y: number; h?: number; c?: string; seed?: number}> = ({x0, x1, y, h = 110, c = 'currentColor', seed = 4}) => {
  let d = poly([[x0, y - h * 0.62], [x1, y - h * 0.6], [x1, y - h * 0.55], [x0, y - h * 0.57]]) + poly([[x0, y - h * 0.3], [x1, y - h * 0.28], [x1, y - h * 0.23], [x0, y - h * 0.25]]);
  for (let gx = x0; gx < x1; gx += 22) {
    const hh = h * (0.9 + rnd(gx * 0.1 + seed) * 0.2);
    d += poly([[gx, y], [gx + 9, y], [gx + 9, y - hh], [gx + 4.5, y - hh - 8], [gx, y - hh]]);
  }
  return <path d={d} fill={c} />;
};

export {smooth, seg};
