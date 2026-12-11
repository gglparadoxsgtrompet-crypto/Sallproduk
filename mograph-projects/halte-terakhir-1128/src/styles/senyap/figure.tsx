import React from 'react';
import {lerp, wiggle} from '../motion';
import {cl, closedPath, Eyes, Pt, SEN} from './kit';

// SENYAP silhouette rig — pure black, faceless people whose POSTURE tells the story.
// Local units: an adult is ≈ 520 tall at s = 1; origin = the ground point between the feet (stand/walk) or the seat
// point under the hip (sit). Facing +x in profile; `flip` mirrors. Body `view` 'side' (profile) or 'front' (facing the
// camera — also the back view, since a silhouette has no face); the head turns on its own (`turn` 1 profile → 0 front
// → −1 other profile), so a body seen from behind can turn its head over the shoulder. Eyes are two white dots
// (`eyes` = eyesLevel()), `ghost` makes a translucent pale figure that fades toward the feet, `rim` adds a warm edge from
// a practical light, `cast` throws a long ground shadow. Everything is one colour, so overlaps never show.

export type Hair = 'short' | 'long' | 'bun' | 'pony' | 'bob' | 'bald';
export type Headwear = 'none' | 'hijab' | 'peci' | 'cap' | 'hood';
export type Garment = 'shirt' | 'jacket' | 'dress' | 'sarung' | 'skirt' | 'coat';
export type Bag = 'none' | 'backpack' | 'sling';
export type SiluetLook = {
  name: string; female?: boolean; height?: number; build?: number; hair?: Hair; hairLen?: number; headwear?: Headwear;
  garment?: Garment; bag?: Bag; old?: boolean;
};
export type CastKey = 'sekar' | 'darsa' | 'sosok' | 'ibu' | 'raka' | 'perawat' | 'bapak' | 'anak' | 'kenek' | 'nenek';
/** Swappable cast: an episode declares `const CAST = {hero: SENYAP_CAST.sekar, …}` once and reads CAST.x everywhere. */
export const SENYAP_CAST: Record<CastKey, SiluetLook> = {
  sekar: {name: 'Sekar', female: true, height: 0.95, build: 0.9, hair: 'long', hairLen: 0.85, garment: 'jacket', bag: 'sling'},
  darsa: {name: 'Pak Darsa', height: 0.96, build: 1.06, hair: 'short', headwear: 'peci', garment: 'sarung', old: true},
  sosok: {name: 'Sosok', female: true, height: 1.07, build: 0.86, hair: 'long', hairLen: 1.7, garment: 'dress'},
  ibu: {name: 'Ibu', female: true, height: 0.93, build: 1.06, headwear: 'hijab', garment: 'dress'},
  raka: {name: 'Raka', height: 1.02, hair: 'short', headwear: 'cap', garment: 'jacket', bag: 'backpack'},
  perawat: {name: 'Perawat', female: true, height: 0.96, hair: 'bun', garment: 'skirt'},
  bapak: {name: 'Bapak', height: 1, build: 1.18, hair: 'short', garment: 'shirt'},
  anak: {name: 'Anak', female: true, height: 0.62, build: 0.92, hair: 'bob', garment: 'dress'},
  kenek: {name: 'Kenek', height: 0.98, build: 0.95, hair: 'short', headwear: 'cap', garment: 'shirt'},
  nenek: {name: 'Nenek', female: true, height: 0.88, build: 1, hair: 'bun', garment: 'sarung', old: true},
};

export type SiluetPose = {
  base?: 'stand' | 'walk' | 'sit';
  view?: 'side' | 'front';
  /** walk cycle 0..1 — advance it with distance (≈ 1 cycle per 230 units at s = 1) */
  phase?: number;
  /** torso lean in degrees (+ forward); sitting asleep ≈ 10–18 */
  lean?: number;
  /** head tilt in degrees (+ chin down) */
  tilt?: number;
  /** head: 1 profile facing +x, 0 facing the camera, −1 profile facing −x */
  turn?: number;
  /** hand targets relative to each shoulder, in local units (not rotated by lean). Default: hanging. */
  hands?: {L?: Pt; R?: Pt};
  /** sit: seat height above the floor (default 146 × height) */
  seat?: number;
  /** 0..1 jaw drop */
  mouth?: number;
  /** 0..1 shoulders up (fear) */
  shrug?: number;
};

// ---------------------------------------------------------------- geometry
const rotP = (p: Pt, deg: number): Pt => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
};
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const len = (a: Pt) => Math.hypot(a[0], a[1]) || 1e-6;
const mixPts = (A: Pt[], B: Pt[], k: number): Pt[] => A.map((p, i) => [lerp(p[0], B[i][0], k), lerp(p[1], B[i][1], k)]);
/** 2-bone IK: elbow/knee for root → target; bend +1 / −1 picks the side (in SVG y-down space). */
export const ik2 = (root: Pt, target: Pt, a: number, b: number, bend: number): Pt => {
  const v = sub(target, root);
  const d = Math.max(Math.abs(a - b) + 0.5, Math.min(a + b - 0.5, len(v)));
  const dir = mul(v, 1 / len(v));
  const ca = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
  return add(root, mul(rotP(dir, (bend * Math.acos(ca) * 180) / Math.PI), a));
};

// head outline in units of r (centre 0,0, y down); 16 points each so they morph
const HEAD_FRONT: Pt[] = [[-0.94, 0.1], [-0.62, -0.84], [0, -1.02], [0.62, -0.84], [0.94, -0.4], [0.96, -0.1], [0.92, 0.12], [0.88, 0.28], [0.8, 0.44], [0.7, 0.58], [0.58, 0.7], [0.4, 0.84], [0.16, 0.95], [-0.16, 0.95], [-0.48, 0.82], [-0.8, 0.52]];
const HEAD_SIDE: Pt[] = [[-0.96, 0.1], [-0.66, -0.82], [0.02, -1.02], [0.64, -0.84], [0.92, -0.42], [0.99, -0.14], [1.0, 0.06], [1.24, 0.25], [1.0, 0.35], [1.05, 0.47], [0.97, 0.56], [1.02, 0.65], [0.96, 0.85], [0.6, 0.98], [0.08, 0.86], [-0.52, 0.66]];
// hair / headwear drapes (r units, hung from the head centre in a gravity frame)
const stretch = (P: Pt[], L: number, from = 1.4): Pt[] => P.map(([x, y]) => [x, y > from ? from + (y - from) * L : y]);
const LONG_SIDE: Pt[] = [[0.1, -1.13], [0.76, -0.93], [0.99, -0.5], [0.42, -0.3], [-0.08, 0.5], [-0.3, 1.4], [-0.36, 2.6], [-0.6, 3.9], [-1.12, 3.6], [-1.34, 2.0], [-1.17, 0.5], [-0.96, -0.62]];
const LONG_FRONT: Pt[] = [[0, -1.13], [0.8, -0.9], [1.1, -0.3], [1.16, 0.8], [1.22, 1.8], [1.16, 2.7], [0.86, 3.3], [-0.86, 3.3], [-1.16, 2.7], [-1.22, 1.8], [-1.16, 0.8], [-1.1, -0.3]];
const BOB_SIDE: Pt[] = [[0.1, -1.12], [0.78, -0.9], [0.99, -0.45], [0.5, -0.36], [0.0, 0.2], [-0.2, 0.95], [-0.75, 1.05], [-1.16, 0.6], [-1.13, -0.3], [-0.7, -0.95]];
const BOB_FRONT: Pt[] = [[0, -1.12], [0.82, -0.86], [1.1, -0.3], [1.13, 0.4], [1.0, 0.98], [0.7, 0.95], [-0.7, 0.95], [-1.0, 0.98], [-1.13, 0.4], [-1.1, -0.3]];
const HIJAB_SIDE: Pt[] = [[0.14, -1.2], [0.84, -0.96], [1.08, -0.4], [1.04, 0.16], [0.92, 0.76], [0.74, 1.16], [1.0, 1.95], [0.6, 2.95], [-0.6, 2.75], [-1.28, 1.6], [-1.24, 0.2], [-0.96, -0.78]];
const HIJAB_FRONT: Pt[] = [[0, -1.2], [0.86, -0.96], [1.14, -0.35], [1.14, 0.4], [1.18, 1.1], [1.6, 2.0], [1.7, 2.65], [0.6, 3.05], [-0.6, 3.05], [-1.7, 2.65], [-1.6, 2.0], [-1.18, 1.1]];

type Stroke = {a: Pt; b: Pt; w: number};
type Geo = {fills: string[]; strokes: Stroke[]; head: Pt; headAng: number; r: number; su: number; au: number; top: number};

const build = (L: SiluetLook, P: SiluetPose, t: number, seed: number, breath: number): Geo => {
  const hf = L.height ?? 1, bw = L.build ?? 1, fem = !!L.female;
  const view = P.view ?? 'side';
  const base = P.base ?? 'stand';
  const r = 31 * (0.62 + 0.38 * hf);
  const shin = 120 * hf, thigh = 122 * hf, upper = 116 * hf, fore = 108 * hf;
  const br = breath * Math.sin(t * Math.PI * 2 * 0.23 + seed * 1.7);
  const shrug = cl(P.shrug ?? 0);
  const fills: string[] = [];
  const strokes: Stroke[] = [];
  const S = (a: Pt, b: Pt, w: number) => strokes.push({a, b, w});

  // ---- hips + legs
  let hip: Pt;
  let lean = (P.lean ?? 0) + (L.old ? 9 : 0);
  const ph = P.phase ?? 0;
  const knees: Pt[] = [], ankles: Pt[] = [], hips: Pt[] = [];
  if (base === 'sit') {
    const seat = P.seat ?? 146 * hf;
    hip = [0, -16 * hf];
    if (view === 'side') {
      for (const k of [0, 1]) {
        const h = add(hip, [k ? 4 : -4, 0]);
        const an: Pt = [thigh * 0.92 + 14 + k * 8, seat - 14];
        hips.push(h); ankles.push(an); knees.push(ik2(h, an, thigh, shin, -1));
      }
    } else {
      for (const sd of [-1, 1]) {
        const h: Pt = [sd * 15 * bw, hip[1]];
        hips.push(h); knees.push([sd * 21 * bw, -2]); ankles.push([sd * 23 * bw, seat - 14]);
      }
    }
  } else {
    const walk = base === 'walk';
    const bob = walk ? 5 * hf * Math.cos(ph * Math.PI * 4) : 0;
    hip = [0, -(14 + shin + thigh) + 4 * hf - bob];
    if (walk) lean += 3;
    if (view === 'side') {
      for (const k of [0, 1]) {
        const pp = ph + k * 0.5;
        const sx = walk ? 58 * hf * Math.sin(pp * Math.PI * 2) : k ? 12 : -9;
        const lift = walk ? 24 * hf * Math.max(0, Math.cos(pp * Math.PI * 2)) : 0;
        const h = add(hip, [k ? 4 : -4, 0]);
        const an: Pt = [sx, -14 - lift];
        hips.push(h); ankles.push(an); knees.push(ik2(h, an, thigh, shin, -1));
      }
    } else {
      for (const sd of [-1, 1]) {
        const h: Pt = [sd * 15 * bw, hip[1]];
        const sway = walk ? 10 * Math.sin((ph + (sd > 0 ? 0.5 : 0)) * Math.PI * 2) : 0;
        const an: Pt = [sd * 20 * bw + sway * 0.3, -14 - (walk ? 10 * Math.max(0, Math.cos((ph + (sd > 0 ? 0.5 : 0)) * Math.PI * 2)) : 0)];
        hips.push(h); ankles.push(an); knees.push(ik2(h, an, thigh, shin, sd));
      }
    }
  }
  const legW = (fem ? 30 : 33) * bw, shinW = (fem ? 22 : 25) * bw;
  for (let i = 0; i < hips.length; i++) {
    S(hips[i], knees[i], legW);
    S(knees[i], ankles[i], shinW);
    const a = ankles[i];
    if (view === 'side') fills.push(closedPath([[a[0] - 11, a[1] - 6], [a[0] + 14, a[1] - 3], [a[0] + 36, a[1] + 5], [a[0] + 38, a[1] + 13], [a[0] - 8, a[1] + 14]]));
    else fills.push(closedPath([[a[0] - 13, a[1] - 2], [a[0] + 13, a[1] - 2], [a[0] + 14, a[1] + 13], [a[0] - 14, a[1] + 13]]));
  }

  // ---- torso (local: origin hip, up = −y), rotated by lean around the hip
  const T = (p: Pt): Pt => add(hip, rotP([p[0] * bw, p[1] * hf], lean));
  const jacket = L.garment === 'jacket' || L.garment === 'coat';
  const jk = jacket ? 1.07 : 1;
  const torsoSide: Pt[] = fem
    ? [[-25, 6], [-21, -44], [-27, -104], [-25, -140], [-13, -160], [9, -160], [22, -140], [31, -108], [25, -80], [19, -56], [26, -22], [28, 4], [4, 14]]
    : [[-26, 6], [-23, -46], [-30, -110], [-27, -145], [-13, -160], [10, -160], [26, -138], [30, -110], [27, -72], [24, -40], [27, -10], [26, 6], [2, 14]];
  const torsoFront: Pt[] = fem
    ? [[-34, 8], [-26, -60], [-32, -110], [-44, -144], [-34, -159], [-12, -163], [12, -163], [34, -159], [44, -144], [32, -110], [26, -60], [34, 8], [0, 16]]
    : [[-33, 8], [-31, -60], [-37, -112], [-48, -144], [-38, -160], [-12, -164], [12, -164], [38, -160], [48, -144], [37, -112], [31, -60], [33, 8], [0, 16]];
  const breathe = (p: Pt): Pt => [p[0] * jk * (p[1] < -80 ? 1 + 0.012 * br : 1), p[1] - (p[1] < -120 ? (1.4 * br + shrug * 10) : 0)];
  const tor = (view === 'side' ? torsoSide : torsoFront).map(breathe);
  if (jacket) {
    // hem flare + collar
    if (view === 'side') tor.splice(0, 1, [-31, 16]), tor.splice(tor.length - 2, 2, [33, 14], [4, 20]);
    else tor.splice(0, 1, [-38, 18]), tor.splice(tor.length - 2, 2, [38, 18], [0, 22]);
  }
  fills.push(closedPath(tor.map(T)));

  // ---- garments below the waist
  const g = L.garment ?? 'shirt';
  if (g === 'dress' || g === 'sarung' || g === 'skirt' || g === 'coat') {
    const waistY = g === 'coat' ? -150 : -38;
    const hemDrop = g === 'dress' ? 0.96 : g === 'sarung' ? 0.8 : 0.48;
    if (base === 'sit') {
      if (view === 'side') {
        const k = knees[1], a = ankles[1];
        const hem = lerp(k[1], a[1], hemDrop > 0.9 ? 0.82 : hemDrop > 0.7 ? 0.6 : 0.05);
        fills.push(closedPath([T([-28, waistY]), T([-30, 0]), [-22, 2], [k[0] - 26, k[1] + 16], [k[0] - 22, hem], [k[0] + 24, hem + 2], [k[0] + 22, k[1] - 4], [k[0] + 4, k[1] - 22], T([30, waistY])]));
      } else {
        const hem = lerp(-2, ankles[0][1], hemDrop > 0.9 ? 0.85 : hemDrop > 0.7 ? 0.62 : 0.1);
        fills.push(closedPath([T([-30, waistY]), [-44 * bw, -6], [-50 * bw, hem], [50 * bw, hem], [44 * bw, -6], T([30, waistY])]));
      }
    } else {
      const groundHem = -14 - (shin + thigh) * (1 - hemDrop) + (g === 'dress' ? 8 : 0);
      if (view === 'side') {
        const fx = Math.max(ankles[0][0], ankles[1][0]), bx = Math.min(ankles[0][0], ankles[1][0]);
        const sw = wiggle(t, 0.35, 4, seed + 2);
        fills.push(closedPath([T([-27, waistY]), T([-33, 30]), [Math.min(bx - 24, -40 * bw) + sw, groundHem], [Math.max(fx + 26, 44 * bw) + sw, groundHem + 2], T([33, 30]), T([28, waistY])]));
      } else {
        fills.push(closedPath([T([-30, waistY]), T([-40, 30]), [-52 * bw, groundHem], [52 * bw, groundHem], T([40, 30]), T([30, waistY])]));
      }
    }
  }

  // ---- bag
  if (L.bag === 'backpack') fills.push(closedPath([[-24, -150], [-52, -140], [-60, -90], [-52, -52], [-24, -58]].map((p) => T(view === 'side' ? (p as Pt) : [p[0] * 0.2, p[1]]))));
  if (L.bag === 'sling' && view === 'side') {
    S(T([18, -150]), T([-18, -24]), 5);
    fills.push(closedPath([T([-38, -40]), T([-14, -44]), T([-12, -6]), T([-40, -4])]));
  }

  // ---- neck + head
  const nb = T([-1, -154]);
  const tilt = (P.tilt ?? 0) + (L.old ? 8 : 0);
  const headAng = lean + tilt;
  const nt = add(nb, rotP([2 * bw, -16 * hf], lean + tilt * 0.4));
  S(nb, nt, (view === 'side' ? 24 : 26) * bw);
  const head = add(nt, rotP([r * 0.1, -r * 0.92], headAng));
  const u = Math.max(-1, Math.min(1, P.turn ?? (view === 'side' ? 1 : 0)));
  const su = u < 0 ? -1 : 1, au = Math.abs(u);
  const H = (p: number[]): Pt => add(head, rotP([p[0] * r * su, p[1] * r], headAng));
  const Hg = (p: number[]): Pt => add(head, rotP([p[0] * r * su, p[1] * r], lean * 0.35 + tilt * 0.25));
  let face = mixPts(HEAD_FRONT, HEAD_SIDE, au);
  const m = cl(P.mouth ?? 0);
  if (m > 0) face = face.map((p, i): Pt => (i >= 10 && i <= 13 ? [p[0] - (i === 10 ? 0.12 * m * au : 0), p[1] + 0.2 * m] : p));
  fills.push(closedPath(face.map(H)));

  const hair = L.headwear === 'hijab' ? 'none' : L.hair ?? 'short';
  const hl = L.hairLen ?? 1;
  if (hair === 'long') fills.push(closedPath(mixPts(stretch(LONG_FRONT, hl), stretch(LONG_SIDE, hl), au).map(Hg)));
  if (hair === 'bob') fills.push(closedPath(mixPts(BOB_FRONT, BOB_SIDE, au).map(Hg)));
  if (hair === 'short') fills.push(closedPath([[-0.98, 0.0], [-0.72, -0.86], [0.04, -1.1], [0.7, -0.9], [0.9, -0.55], [0.3, -0.62], [-0.4, -0.4], [-0.96, 0.42]].map(H)));
  if (hair === 'bun') {
    fills.push(closedPath([[-0.98, 0.0], [-0.72, -0.88], [0.04, -1.08], [0.7, -0.88], [0.9, -0.5], [0.0, -0.6], [-0.96, 0.3]].map(H)));
    const c = H([lerp(0, -0.8, au), lerp(-1.2, -0.66, au)]);
    fills.push(closedPath(Array.from({length: 10}, (_, i) => add(c, [Math.cos((i / 10) * Math.PI * 2) * r * 0.46, Math.sin((i / 10) * Math.PI * 2) * r * 0.42]))));
  }
  if (hair === 'pony') fills.push(closedPath([[-0.8, -0.6], [-1.15, -0.4], [-1.5, 0.6], [-1.42, 1.7], [-1.2, 1.0], [-0.9, 0.0]].map(Hg)));
  if (L.headwear === 'hijab') fills.push(closedPath(mixPts(HIJAB_FRONT, HIJAB_SIDE, au).map(Hg)));
  if (L.headwear === 'peci') fills.push(closedPath([[-0.9, -0.62], [-0.86, -1.36], [0.86, -1.36], [0.9, -0.62], [0, -0.7]].map(H)));
  if (L.headwear === 'cap') {
    fills.push(closedPath([[-0.98, -0.2], [-0.8, -0.9], [0, -1.16], [0.8, -0.9], [0.98, -0.3], [0, -0.45]].map(H)));
    fills.push(closedPath([[lerp(-0.9, 0.6, au), -0.42], [lerp(-1.1, 1.78, au), lerp(-0.3, -0.26, au)], [lerp(1.1, 1.74, au), lerp(-0.3, -0.12, au)], [lerp(0.9, 0.6, au), -0.2]].map(H)));
  }
  if (L.headwear === 'hood') fills.push(closedPath([[0.3, -1.25], [0.9, -0.9], [1.08, -0.2], [0.8, 0.8], [0.2, 1.6], [-1.0, 1.7], [-1.35, 0.4], [-1.05, -0.9]].map(Hg)));

  // ---- arms (after the body, so they read on top; the far arm still merges into the black)
  const shoulderL: Pt = view === 'side' ? T([0, -146]) : T([-40, -146]);
  const shoulderR: Pt = view === 'side' ? T([6, -146]) : T([40, -146]);
  const walk = base === 'walk';
  const swing = (k: number) => (walk ? 40 * hf * Math.sin((ph + k * 0.5) * Math.PI * 2) : 0);
  const defHand = (side: 'L' | 'R'): Pt => {
    if (base === 'sit') return view === 'side' ? [70 * hf, 128 * hf] : [side === 'L' ? 14 : -14, 150 * hf];
    return view === 'side' ? [6 + swing(side === 'L' ? 0 : 1), 222 * hf] : [side === 'L' ? -10 : 10, 222 * hf];
  };
  const armW = (fem ? 19 : 22) * bw, foreW = (fem ? 15 : 18) * bw;
  for (const side of ['L', 'R'] as const) {
    const sh = side === 'L' ? shoulderL : shoulderR;
    const tgt = add(sh, P.hands?.[side] ?? defHand(side));
    const bend = view === 'side' ? 1 : side === 'L' ? 1 : -1;
    const el = ik2(sh, tgt, upper, fore, bend);
    const v = sub(tgt, el);
    const hand = add(el, mul(v, Math.min(1, fore / len(v))));
    S(sh, el, armW);
    S(el, hand, foreW);
    const dir = mul(v, 1 / len(v));
    const nrm: Pt = [-dir[1], dir[0]];
    const hp = (a: number, b: number): Pt => add(hand, add(mul(dir, a), mul(nrm, b)));
    fills.push(closedPath([hp(-4, -9), hp(14, -10), hp(28, -6), hp(32, 2), hp(22, 9), hp(4, 10)]));
  }
  return {fills, strokes, head, headAng, r, su, au, top: head[1] - r * 1.2};
};

const BodyShapes: React.FC<{G: Geo; fill: string}> = ({G, fill}) => (
  <g fill={fill}>
    {G.strokes.map((s, i) => <line key={`s${i}`} x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} stroke={fill} strokeWidth={s.w} strokeLinecap="round" />)}
    {G.fills.map((d, i) => <path key={`f${i}`} d={d} />)}
  </g>
);

/**
 * One silhouette. Draw inside an <svg> (a set's `children` slot or your own). `x, y` = ground point (stand/walk) or the
 * seat point under the hip (sit). `eyes` 0..1 (eyesLevel), `ghost` 0..1 (pale + translucent, fading to the feet),
 * `rim` = warm edge from a light (offset copy behind the body), `cast` = long ground shadow {kx sideways, ky length, a},
 * `solid` 0..1 = a ghost materialising into a solid black figure (keep `ghost` > 0 while it happens). `eyesOnly` draws
 * just the eyes (same placement) — put that copy above a darkening layer so the eyes survive when the light dies.
 */
export const Siluet: React.FC<{
  look: SiluetLook; pose?: SiluetPose; t: number; x: number; y: number; s?: number; flip?: boolean; uid: string;
  color?: string; opacity?: number; ghost?: number; rim?: {color?: string; dx: number; dy: number; a?: number}; eyes?: number;
  cast?: {kx: number; ky: number; a?: number}; seed?: number; breath?: number; eyeColor?: string; solid?: number; eyesOnly?: boolean;
}> = ({look, pose = {}, t, x, y, s = 1, flip = false, uid, color = SEN.ink, opacity = 1, ghost = 0, rim, eyes = 0, cast, seed = 1, breath = 1, eyeColor, solid = 0, eyesOnly = false}) => {
  const G = build(look, pose, t, seed, breath);
  const gh = cl(ghost);
  // eye positions (r units, head frame): near eye toward the face side, far eye fades as the head turns to profile
  const ex = (front: number, side: number) => G.su * lerp(front, side, G.au) * G.r;
  const eyeAt = (dx: number): Pt => {
    const a = (G.headAng * Math.PI) / 180;
    const p: Pt = [dx, -0.06 * G.r];
    return [G.head[0] + p[0] * Math.cos(a) - p[1] * Math.sin(a), G.head[1] + p[0] * Math.sin(a) + p[1] * Math.cos(a)];
  };
  const e1 = eyeAt(ex(0.36, 0.64)), e2 = eyeAt(ex(-0.36, 0.86));
  const farA = (1 - G.au) ** 1.6;
  const eyeEl = eyes > 0.01 && (
    <g>
      <Eyes x={e1[0]} y={e1[1]} gap={0} r={G.r * 0.12} level={eyes} uid={`${uid}e1`} color={eyeColor} />
      {farA > 0.02 && <Eyes x={e2[0]} y={e2[1]} gap={0} r={G.r * 0.12} level={eyes * farA} uid={`${uid}e2`} color={eyeColor} />}
    </g>
  );
  if (eyesOnly) return <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${(flip ? -s : s).toFixed(4)} ${s.toFixed(4)})`}>{eyeEl}</g>;
  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${(flip ? -s : s).toFixed(4)} ${s.toFixed(4)})`} opacity={opacity}>
      {gh > 0 && (
        <defs>
          <linearGradient id={`${uid}gg`} gradientUnits="userSpaceOnUse" x1={0} y1={G.top} x2={0} y2={0}>
            <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.9} />
            <stop offset="0.55" stopColor="#FFFFFF" stopOpacity={0.55} />
            <stop offset="1" stopColor="#FFFFFF" stopOpacity={0.05} />
          </linearGradient>
          <mask id={`${uid}gm`} maskUnits="userSpaceOnUse" x={-400} y={G.top - 200} width={800} height={-G.top + 400}>
            <rect x={-400} y={G.top - 200} width={800} height={-G.top + 400} fill={`url(#${uid}gg)`} />
          </mask>
        </defs>
      )}
      {cast && (
        <g transform={`matrix(1 0 ${(-cast.kx).toFixed(3)} ${(-cast.ky).toFixed(3)} 0 0)`} opacity={cast.a ?? 0.55}>
          <BodyShapes G={G} fill={SEN.ink} />
        </g>
      )}
      {rim && (
        <g transform={`translate(${rim.dx} ${rim.dy})`} opacity={rim.a ?? 0.85}>
          <BodyShapes G={G} fill={rim.color ?? SEN.warm} />
        </g>
      )}
      {gh > 0
        ? <g mask={`url(#${uid}gm)`}><g opacity={gh}><BodyShapes G={G} fill={SEN.ghost} /></g></g>
        : <BodyShapes G={G} fill={color} />}
      {gh > 0 && solid > 0.005 && <g opacity={cl(solid)}><BodyShapes G={G} fill={color} /></g>}
      {eyeEl}
    </g>
  );
};

/** Top of the head in local units (place labels/bubbles over a figure). */
export const siluetTop = (look: SiluetLook) => -(520 * (look.height ?? 1));

/**
 * The climax close-up: a hand (sleeve + forearm + palm + four fingers + thumb) reaching in from `from` toward
 * (x, y) in warm light. `reach` 0..1 moves it, `grip` 0..1 curls the fingers, `tremble` shakes it (≈ 7 Hz, small).
 * Warm rim on the lit edge (`light` angle in degrees, where the lamp is). Draw inside an <svg>.
 */
export const HandCloseUp: React.FC<{t: number; x: number; y: number; from: Pt; reach: number; grip?: number; tremble?: number; s?: number; light?: number; rimA?: number; sleeve?: string}> = ({
  t, x, y, from, reach, grip = 0, tremble = 0, s = 1, light = -60, rimA = 0.9, sleeve = SEN.ink,
}) => {
  const q = cl(reach);
  const tr: Pt = [tremble * (1.6 * Math.sin(t * 2 * Math.PI * 6.8) + 0.8 * Math.sin(t * 2 * Math.PI * 9.1 + 1)), tremble * 1.2 * Math.sin(t * 2 * Math.PI * 7.7 + 2)];
  const wrist: Pt = [lerp(from[0], x, q) + tr[0] * s, lerp(from[1], y, q) + tr[1] * s];
  const dir = sub(wrist, from);
  const ang = (Math.atan2(dir[1], dir[0]) * 180) / Math.PI;
  const lr = (light * Math.PI) / 180;
  const off: Pt = [Math.cos(lr) * 5 * s, Math.sin(lr) * 5 * s];
  const g = cl(grip);
  const shape = (fill: string) => (
    <g fill={fill} stroke={fill} strokeLinecap="round" strokeLinejoin="round">
      <line x1={from[0]} y1={from[1]} x2={lerp(from[0], wrist[0], 0.5)} y2={lerp(from[1], wrist[1], 0.5)} strokeWidth={92 * s} />
      <line x1={lerp(from[0], wrist[0], 0.45)} y1={lerp(from[1], wrist[1], 0.45)} x2={wrist[0]} y2={wrist[1]} strokeWidth={58 * s} />
      <g transform={`translate(${wrist[0]} ${wrist[1]}) rotate(${ang}) scale(${s})`}>
        <path d="M -10 -30 C 20 -34, 58 -30, 70 -18 L 74 18 C 52 30, 18 32, -10 28 Z" stroke="none" />
        {[-20, -7, 6, 18].map((yy, i) => {
          const L1 = [34, 40, 38, 30][i], L2 = [24, 28, 26, 20][i];
          const a1 = g * 70 + i * 2, a2 = g * 80;
          const p1: Pt = [70 + Math.cos((a1 * Math.PI) / 180) * L1, yy + Math.sin((a1 * Math.PI) / 180) * L1];
          const p2: Pt = add(p1, [Math.cos(((a1 + a2) * Math.PI) / 180) * L2, Math.sin(((a1 + a2) * Math.PI) / 180) * L2]);
          return <path key={i} d={`M 66 ${yy} L ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} L ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`} fill="none" strokeWidth={13 - i * 0.6} />;
        })}
        <path d={`M 20 -26 L ${(44 + g * 10).toFixed(1)} ${(-50 + g * 18).toFixed(1)} L ${(66 + g * 4).toFixed(1)} ${(-50 + g * 26).toFixed(1)}`} fill="none" strokeWidth={14} />
      </g>
    </g>
  );
  return (
    <g>
      <g transform={`translate(${off[0].toFixed(2)} ${off[1].toFixed(2)})`} opacity={rimA}>{shape(SEN.warm)}</g>
      {shape(sleeve)}
      {/* a thin warm sheen along the lit knuckles */}
      <g transform={`translate(${wrist[0]} ${wrist[1]}) rotate(${ang}) scale(${s})`} opacity={rimA * 0.35}>
        <path d="M 4 -29 C 24 -32, 52 -29, 66 -19" fill="none" stroke={SEN.warmCore} strokeWidth={2.4} strokeLinecap="round" />
      </g>
    </g>
  );
};


/** Height (local units, positive) of the head centre above a figure's origin — place close-ups by the head:
 *  `y = headY + headLift(look, 'stand') * s`. */
export const headLift = (look: SiluetLook, base: 'stand' | 'sit' = 'stand') => {
  const hf = look.height ?? 1;
  const r = 31 * (0.62 + 0.38 * hf);
  return base === 'sit' ? 190 * hf + 0.92 * r : 14 + 412 * hf + 0.92 * r;
};
