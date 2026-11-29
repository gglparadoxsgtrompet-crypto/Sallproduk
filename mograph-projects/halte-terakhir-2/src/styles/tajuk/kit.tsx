import React, {useEffect, useMemo, useState} from 'react';
import {continueRender, delayRender} from 'remotion';
import {spline, rnd, roughEllipse, noise, useFrame, useTime} from '../shared';
import {ae, wiggle} from '../motion';

// TAJUK kit — the editorial video-essay genre: light paper, solid colour blocks, 19th-century ENGRAVING cut-out
// figures, highlighter sweeps, red marker circles, serif headlines, clean charts.
// The engraving rig: a figure = silhouette parts (head, hair, hat, garment, sleeves, cloak…) each filled with a flat tint,
// parallel HATCH lines clipped to the part's shade side (shifted-copy terminator, clipPaths only, no filters) + contours.
// Everything visual about a person lives in TajukLook; pose/animation lives in TajukPose — any casting animates the same.
// Frame-aware (v1.19): TajukCaption sits by useFrame() (portrait lower third / landscape bottom band); TajukCastSheet lays
// out for either format. Placement of figures, scraps and labels is yours (pass x/y); see sets.tsx for Svg/camOn.

// ---------- palette & fonts ----------
export const S = {
  paper: '#F0ECE3',
  paperDeep: '#E4DED1',
  news: '#F4F1E9',
  newsInk: '#2A2723',
  faint: '#D6D0C3',
  sage: '#DCE2D4',
  sageLine: '#C2CBBC',
  ink: '#1D1B18',
  grey: '#6F6B63',
  red: '#D23B3D',
  redDeep: '#A92E31',
  yellow: '#F7DB3F',
  teal: '#1B8C6E',
  white: '#FFFDF7',
};
export const HEAD = "'Tjk Head', Georgia, serif";
export const TEXT = "'Tjk Text', Helvetica, sans-serif";
export const OLD = "'Tjk Old', Georgia, serif";

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

const TJK_FONTS = ["900 40px 'Tjk Head'", "800 40px 'Tjk Head'", "700 40px 'Tjk Text'", "600 40px 'Tjk Text'", "500 40px 'Tjk Text'", "400 40px 'Tjk Old'"];
/** Hold the render until the three TAJUK families are loaded (render <StyleFonts /> once); returns true when ready. */
export const useTajukFonts = () => {
  const [handle] = useState(() => delayRender('tajuk fonts'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all(TJK_FONTS.map((f) => document.fonts.load(f))).then(() => setReady(true)).catch(() => setReady(true));
  }, []);
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);
  return ready;
};
type Pt = [number, number];
type BB = [number, number, number, number];

// ---------- the casting type ----------
export type TajukLook = {
  name: string;
  /** overall size (1 = adult), children/short ≈ 0.8 */
  height: number;
  build: 'slim' | 'average' | 'stout';
  skin: string;
  head: 'oval' | 'round' | 'long';
  hair: 'none' | 'short' | 'parted' | 'curly' | 'bun' | 'balding' | 'long';
  hairColor: string;
  beard: 'none' | 'full' | 'short' | 'mustache' | 'goatee';
  beardColor?: string;
  brow: 'flat' | 'arched' | 'stern';
  hat: 'none' | 'laurel' | 'peci' | 'tophat' | 'helmet' | 'caping' | 'kerudung' | 'veil';
  hatColor: string;
  /** upper garment */
  garment: 'toga' | 'coat' | 'kebaya' | 'shirt' | 'tunic' | 'armor';
  garmentColor: string;
  /** trim / vest / stripe / batik motif colour */
  accent: string;
  /** motif drawn on the garment */
  motif?: 'none' | 'batik' | 'plaid' | 'stripe';
  lower: 'robe' | 'trousers' | 'sarong' | 'kain' | 'skirt';
  lowerColor: string;
  cloak?: string;
  /** optional open waistcoat over the garment (shopkeepers, clerks) */
  vest?: string;
  sleeves: 'long' | 'short';
  glasses?: boolean;
  shoes: 'shoes' | 'sandals';
  prop: 'none' | 'scepter' | 'scroll' | 'cane' | 'basket' | 'book' | 'spear' | 'fan';
  /** hatch density multiplier (1 = normal engraving, 1.3 = darker plate) */
  hatch: number;
};

const SKIN = {light: '#EDCFAE', tan: '#D4A57A', brown: '#B07D56', deep: '#8C5E3E'};

export const TAJUK_CAST: Record<string, TajukLook> = {
  romulus: {
    name: 'Raja Romawi', height: 1, build: 'average', skin: SKIN.tan, head: 'oval', hair: 'curly', hairColor: '#4A3424', beard: 'full',
    beardColor: '#4A3424', brow: 'stern', hat: 'laurel', hatColor: '#C9A43E', garment: 'toga', garmentColor: '#EFE4CB', accent: '#6E3A63',
    lower: 'robe', lowerColor: '#EFE4CB', cloak: '#B8423B', sleeves: 'short', shoes: 'sandals', prop: 'scepter', hatch: 1,
  },
  senator: {
    name: 'Senator', height: 0.98, build: 'stout', skin: SKIN.light, head: 'round', hair: 'balding', hairColor: '#8D8880', beard: 'none',
    brow: 'arched', hat: 'none', hatColor: '#000', garment: 'toga', garmentColor: '#F1ECDD', accent: '#A63A3A', lower: 'robe',
    lowerColor: '#F1ECDD', sleeves: 'short', shoes: 'sandals', prop: 'scroll', hatch: 1,
  },
  legiun: {
    name: 'Prajurit', height: 1.02, build: 'average', skin: SKIN.brown, head: 'long', hair: 'short', hairColor: '#2A2018', beard: 'short',
    beardColor: '#2A2018', brow: 'stern', hat: 'helmet', hatColor: '#B48A45', garment: 'armor', garmentColor: '#A8A39A', accent: '#B23F38',
    lower: 'robe', lowerColor: '#B23F38', cloak: '#8E3532', sleeves: 'short', shoes: 'sandals', prop: 'spear', hatch: 1.1,
  },
  imam: {
    name: 'Pendeta', height: 0.96, build: 'slim', skin: SKIN.light, head: 'long', hair: 'short', hairColor: '#CFCBC2', beard: 'full',
    beardColor: '#D9D5CC', brow: 'flat', hat: 'veil', hatColor: '#E8E0CC', garment: 'toga', garmentColor: '#E8E0CC', accent: '#3E5A7A',
    lower: 'robe', lowerColor: '#E8E0CC', sleeves: 'long', shoes: 'sandals', prop: 'scroll', hatch: 1,
  },
  kakek: {
    name: 'Kakek berpeci', height: 0.95, build: 'slim', skin: SKIN.brown, head: 'long', hair: 'short', hairColor: '#E2DED6', beard: 'mustache',
    beardColor: '#EDEAE3', brow: 'arched', hat: 'peci', hatColor: '#24221F', garment: 'tunic', garmentColor: '#F2EEE4', accent: '#7C6A4C',
    lower: 'sarong', lowerColor: '#4F6E86', motif: 'plaid', sleeves: 'long', glasses: true, shoes: 'sandals', prop: 'cane', hatch: 1,
  },
  ibu: {
    name: 'Ibu berkebaya', height: 0.92, build: 'average', skin: SKIN.tan, head: 'oval', hair: 'bun', hairColor: '#1F1914', beard: 'none',
    brow: 'arched', hat: 'none', hatColor: '#000', garment: 'kebaya', garmentColor: '#E9D9B5', accent: '#9B4A3E', lower: 'kain',
    lowerColor: '#7A4A2E', motif: 'batik', sleeves: 'long', shoes: 'sandals', prop: 'fan', hatch: 1,
  },
  pedagang: {
    name: 'Pedagang pasar', height: 0.97, build: 'stout', skin: SKIN.deep, head: 'round', hair: 'short', hairColor: '#1C1612', beard: 'none',
    brow: 'flat', hat: 'caping', hatColor: '#D8B978', garment: 'tunic', garmentColor: '#5F7E58', accent: '#E8D9A8', motif: 'batik',
    lower: 'trousers', lowerColor: '#3E3A36', sleeves: 'short', shoes: 'sandals', prop: 'basket', hatch: 1,
  },
  pelajar: {
    name: 'Pelajar', height: 0.8, build: 'slim', skin: SKIN.tan, head: 'round', hair: 'parted', hairColor: '#1E1812', beard: 'none',
    brow: 'arched', hat: 'none', hatColor: '#000', garment: 'shirt', garmentColor: '#F7F4EC', accent: '#B33A3A', lower: 'trousers',
    lowerColor: '#9E3B36', sleeves: 'short', shoes: 'shoes', prop: 'book', hatch: 1,
  },
  ibuKerudung: {
    name: 'Ibu guru', height: 0.92, build: 'average', skin: SKIN.light, head: 'oval', hair: 'none', hairColor: '#000', beard: 'none',
    brow: 'arched', hat: 'kerudung', hatColor: '#3F6B5A', garment: 'tunic', garmentColor: '#E6D3A6', accent: '#3F6B5A', lower: 'kain',
    lowerColor: '#3E4A63', motif: 'stripe', sleeves: 'long', glasses: true, shoes: 'shoes', prop: 'book', hatch: 1,
  },
  // TAJUK full-demo castings (researchers, shopkeeper, shopper)
  peneliti: {
    name: 'Peneliti', height: 1, build: 'average', skin: SKIN.light, head: 'long', hair: 'parted', hairColor: '#5A4632', beard: 'mustache',
    beardColor: '#5A4632', brow: 'flat', hat: 'none', hatColor: '#000', garment: 'coat', garmentColor: '#3E4A5E', accent: '#B33A3A', lower: 'trousers',
    lowerColor: '#34343A', sleeves: 'long', glasses: true, shoes: 'shoes', prop: 'book', hatch: 1,
  },
  penelitiB: {
    name: 'Peneliti', height: 0.94, build: 'slim', skin: SKIN.light, head: 'oval', hair: 'bun', hairColor: '#8A5A36', beard: 'none',
    brow: 'arched', hat: 'none', hatColor: '#000', garment: 'coat', garmentColor: '#2F7D68', accent: '#E9D9B5', lower: 'skirt',
    lowerColor: '#34343A', sleeves: 'long', glasses: true, shoes: 'shoes', prop: 'scroll', hatch: 1,
  },
  kasir: {
    name: 'Kasir', height: 1, build: 'stout', skin: SKIN.tan, head: 'round', hair: 'balding', hairColor: '#2A2018', beard: 'mustache',
    beardColor: '#2A2018', brow: 'arched', hat: 'none', hatColor: '#000', garment: 'shirt', garmentColor: '#F2EEE4', accent: '#B33A3A', vest: '#7A3E30',
    lower: 'trousers', lowerColor: '#3E3A36', sleeves: 'long', shoes: 'shoes', prop: 'none', hatch: 1,
  },
  pembeli: {
    name: 'Pembeli', height: 0.92, build: 'average', skin: SKIN.tan, head: 'oval', hair: 'none', hairColor: '#000', beard: 'none',
    brow: 'arched', hat: 'kerudung', hatColor: '#2F7D68', garment: 'tunic', garmentColor: '#EFDDB0', accent: '#2F7D68', lower: 'skirt',
    lowerColor: '#3E4A63', sleeves: 'long', shoes: 'shoes', prop: 'basket', hatch: 1,
  },
};

// ---------- pose ----------
export type TajukPose = {
  /** [shoulder, elbow] degrees; 0 = hanging straight down, + = outward from the body */
  armL?: Pt;
  armR?: Pt;
  /** head tilt (deg), head turn (−1 … 1), body lean (deg) */
  tilt?: number;
  look?: number;
  lean?: number;
  /** 0 closed … 1 open mouth */
  mouth?: number;
  /** extra brow raise (−1 frown … 1 surprised) */
  browUp?: number;
};
export const REST: Required<TajukPose> = {armL: [8, -6], armR: [8, -6], tilt: 0, look: 0, lean: 0, mouth: 0, browUp: 0};
export const mixPose = (a: TajukPose, b: TajukPose, q: number): Required<TajukPose> => {
  const A = {...REST, ...a}, B = {...REST, ...b};
  const l = (x: number, y: number) => x + (y - x) * q;
  return {
    armL: [l(A.armL[0], B.armL[0]), l(A.armL[1], B.armL[1])], armR: [l(A.armR[0], B.armR[0]), l(A.armR[1], B.armR[1])],
    tilt: l(A.tilt, B.tilt), look: l(A.look, B.look), lean: l(A.lean, B.lean), mouth: l(A.mouth, B.mouth), browUp: l(A.browUp, B.browUp),
  };
};

// ---------- geometry helpers ----------
const f1 = (v: number) => v.toFixed(1);
const bbOf = (pts: Pt[], pad = 0): BB => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
};
/** Right-half outline (top-centre → bottom-centre) mirrored into a closed symmetric polygon. */
const mirror = (right: Pt[]): Pt[] => [...right, ...right.slice().reverse().map(([x, y]) => [-x, y] as Pt)];
const closed = (pts: Pt[]) => spline(pts, true) + ' Z';
const poly = (pts: Pt[]) => 'M ' + pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join(' L ') + ' Z';
const ellipsePts = (cx: number, cy: number, rx: number, ry: number, n = 28, squeeze = 0): Pt[] =>
  Array.from({length: n}, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const s = Math.sin(a);
    return [cx + Math.cos(a) * rx * (1 - squeeze * Math.max(0, s)), cy + s * ry] as Pt;
  });
/** Outline around a polyline with per-point half widths (limbs, sleeves, poles). */
export const capsule = (pts: Pt[], half: number[]): Pt[] => {
  const n = pts.length;
  const L: Pt[] = [], R: Pt[] = [];
  const dirAt = (i: number): Pt => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  };
  for (let i = 0; i < n; i++) {
    const [dx, dy] = dirAt(i);
    L.push([pts[i][0] - dy * half[i], pts[i][1] + dx * half[i]]);
    R.push([pts[i][0] + dy * half[i], pts[i][1] - dx * half[i]]);
  }
  const [ex, ey] = dirAt(n - 1), [sx, sy] = dirAt(0);
  const end: Pt = [pts[n - 1][0] + ex * half[n - 1] * 0.85, pts[n - 1][1] + ey * half[n - 1] * 0.85];
  const start: Pt = [pts[0][0] - sx * half[0] * 0.35, pts[0][1] - sy * half[0] * 0.35];
  return [...L, end, ...R.reverse(), start];
};

const hatchCache = new Map<string, string>();
/** Parallel hatch lines covering bbox, anchored to origin o so lines never slide relative to their part. */
export const hatchLines = (bb: BB, ang: number, sp: number, o: Pt = [0, 0]) => {
  const key = `${bb.map((v) => Math.round(v)).join(',')}|${ang.toFixed(1)}|${sp}|${Math.round(o[0])},${Math.round(o[1])}`;
  const hit = hatchCache.get(key);
  if (hit) return hit;
  const a = (ang * Math.PI) / 180;
  const d: Pt = [Math.cos(a), Math.sin(a)], nrm: Pt = [-Math.sin(a), Math.cos(a)];
  const cs: Pt[] = [[bb[0], bb[1]], [bb[2], bb[1]], [bb[2], bb[3]], [bb[0], bb[3]]];
  const kn = cs.map(([x, y]) => (x - o[0]) * nrm[0] + (y - o[1]) * nrm[1]);
  const td = cs.map(([x, y]) => (x - o[0]) * d[0] + (y - o[1]) * d[1]);
  const t0 = Math.min(...td) - 2, t1 = Math.max(...td) + 2;
  let out = '';
  for (let k = Math.ceil(Math.min(...kn) / sp) * sp; k <= Math.max(...kn); k += sp) {
    const cx = o[0] + nrm[0] * k, cy = o[1] + nrm[1] * k;
    out += `M${f1(cx + d[0] * t0)} ${f1(cy + d[1] * t0)}L${f1(cx + d[0] * t1)} ${f1(cy + d[1] * t1)}`;
  }
  if (hatchCache.size > 4000) hatchCache.clear();
  hatchCache.set(key, out);
  return out;
};

/** Engraving line metrics for a figure drawn at `screen` px per local unit. */
export const engraveMetrics = (screen: number, density = 1) => {
  const tiers = [2.6, 3.4, 4.4, 5.8, 7.6, 10, 13, 17];
  const want = 6.6 / Math.max(0.05, screen) / density;
  const sp = tiers.reduce((b, v) => (Math.abs(Math.log(v / want)) < Math.abs(Math.log(b / want)) ? v : b), tiers[0]);
  const hw = Math.max(sp * 0.3, 2.05 / screen);
  const contour = (2.2 + 0.9 * Math.min(screen, 2.4)) / screen;
  return {sp, hw, contour};
};

type M = ReturnType<typeof engraveMetrics>;
const LIGHT: Pt = [-0.93, -0.37];

/** One engraved part: flat tint + single hatch on the shade side + cross hatch in the deep shade + contour. */
export const Part: React.FC<{
  uid: string; d: string; bb: BB; fill: string; m: M; ink?: string; ang?: number; o?: Pt;
  l1?: number; l2?: number; full?: boolean; contour?: boolean; children?: React.ReactNode; over?: React.ReactNode; sw?: number;
  wRef?: number; spMul?: number; hwMul?: number; tone?: boolean;
}> = ({uid, d, bb, fill, m, ink = S.ink, ang = 58, o = [0, 0], l1 = 0.42, l2 = 0.15, full = false, contour = true, children, over, sw = 1, wRef, spMul = 1, hwMul = 1, tone = false}) => {
  const w = wRef ?? bb[2] - bb[0];
  const sp = m.sp * spMul, hw = m.hw * hwMul;
  const sh1: Pt = [LIGHT[0] * w * l1, LIGHT[1] * w * l1];
  const sh2: Pt = [LIGHT[0] * w * l2, LIGHT[1] * w * l2];
  const pad: BB = [bb[0] - 4, bb[1] - 4, bb[2] + 4, bb[3] + 4];
  const big = 'M-9000 -9000H9000V9000H-9000Z ';
  return (
    <g>
      <defs>
        <clipPath id={`${uid}p`}><path d={d} /></clipPath>
        <clipPath id={`${uid}a`}><path d={big + d} transform={`translate(${f1(sh1[0])} ${f1(sh1[1])})`} clipRule="evenodd" /></clipPath>
        <clipPath id={`${uid}b`}><path d={big + d} transform={`translate(${f1(sh2[0])} ${f1(sh2[1])})`} clipRule="evenodd" /></clipPath>
      </defs>
      <path d={d} fill={fill} />
      <g clipPath={`url(#${uid}p)`}>
        {children}
        {full ? <path d={hatchLines(pad, ang + 14, sp * 1.5, o)} stroke={ink} strokeWidth={hw * 0.8} opacity={0.55} /> : null}
        {tone ? <path d={hatchLines(pad, ang - 8, sp * 2.6, o)} stroke={ink} strokeWidth={hw * 0.85} opacity={0.32} /> : null}
        {l1 > 0 ? <g clipPath={`url(#${uid}a)`}><path d={hatchLines(pad, ang, sp, o)} stroke={ink} strokeWidth={hw} /></g> : null}
        {l2 > 0 ? <g clipPath={`url(#${uid}b)`}><path d={hatchLines(pad, ang + 72, sp, o)} stroke={ink} strokeWidth={hw} /></g> : null}
        {over}
      </g>
      {contour ? <path d={d} fill="none" stroke={ink} strokeWidth={m.contour * sw} strokeLinejoin="round" /> : null}
    </g>
  );
};

/** Plain ink detail stroke (folds, seams, features). */
const Ln: React.FC<{d: string; w: number; c?: string; op?: number}> = ({d, w, c = S.ink, op = 1}) => (
  <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" opacity={op} />
);

// ---------- body proportions ----------
const BUILD = {
  slim: {sw: 108, ww: 80, hw: 90, neck: 20},
  average: {sw: 120, ww: 92, hw: 100, neck: 23},
  stout: {sw: 134, ww: 124, hw: 122, neck: 27},
};
const HEADS = {oval: [55, 71], round: [60, 66], long: [51, 76]} as const;
const HY = -872; // head centre
const SY = -742; // shoulder line
const UA = 214, FA = 198;

type Geo = ReturnType<typeof buildGeo>;
const buildGeo = (L: TajukLook) => {
  const b = BUILD[L.build];
  const [rx, ry] = HEADS[L.head];
  const {sw, ww, hw} = b;
  // upper garment outline (right half, top-centre → bottom-centre)
  let garR: Pt[];
  let hem = -300;
  if (L.garment === 'toga') { hem = -46; garR = [[0, SY - 42], [b.neck + 6, SY - 40], [sw - 30, SY - 22], [sw + 2, SY + 4], [sw + 4, SY + 110], [ww + 22, -510], [hw + 30, -330], [hw + 52, -150], [hw + 62, hem], [0, hem + 6]]; }
  else if (L.garment === 'coat') { hem = -282; garR = [[0, SY - 42], [b.neck + 6, SY - 40], [sw - 28, SY - 22], [sw + 2, SY + 4], [sw - 2, SY + 110], [ww + 6, -520], [hw + 16, -430], [hw + 30, hem], [0, hem]]; }
  else if (L.garment === 'kebaya') { hem = -392; garR = [[0, SY - 40], [b.neck + 5, SY - 38], [sw - 30, SY - 20], [sw - 4, SY + 6], [sw - 8, SY + 110], [ww - 2, -520], [hw + 8, -440], [hw + 14, hem], [0, hem + 22]]; }
  else if (L.garment === 'armor') { hem = -420; garR = [[0, SY - 40], [b.neck + 6, SY - 38], [sw - 22, SY - 22], [sw + 8, SY + 2], [sw - 2, SY + 110], [ww + 4, -530], [hw + 2, -470], [hw + 4, hem], [0, hem]]; }
  else if (L.garment === 'tunic') { hem = -410; garR = [[0, SY - 40], [b.neck + 5, SY - 38], [sw - 28, SY - 22], [sw + 2, SY + 4], [sw - 2, SY + 110], [ww + 10, -520], [hw + 16, -450], [hw + 20, hem], [0, hem]]; }
  else { hem = -478; garR = [[0, SY - 40], [b.neck + 5, SY - 38], [sw - 28, SY - 22], [sw + 2, SY + 4], [sw - 4, SY + 110], [ww + 2, -530], [ww + 4, hem], [0, hem]]; }
  const gar = mirror(garR);
  // lower garment
  let lower: Pt[] | null = null;
  let legs: Pt[][] = [];
  let shins: Pt[][] = [];
  if (L.lower === 'trousers') {
    const top = -500;
    legs = [1, -1].map((s) => [[s * 6, top], [s * (hw + 2), top], [s * (hw - 4), -260], [s * (hw - 20), -36], [s * 18, -36], [s * 12, -270], [s * 4, -440]] as Pt[]);
  } else if (L.lower === 'sarong' || L.lower === 'kain') {
    const top = L.garment === 'kebaya' ? -470 : -500;
    lower = mirror([[0, top], [hw + 4, top], [hw + 12, -260], [hw + (L.lower === 'kain' ? -6 : 8), -40], [0, -38]]);
    shins = [];
  } else if (L.lower === 'skirt') {
    lower = mirror([[0, -500], [hw + 4, -500], [hw + 26, -280], [0, -276]]);
    shins = [1, -1].map((s) => capsule([[s * 40, -290], [s * 44, -40]], [24, 19]));
  } else if (L.lower === 'robe' && L.garment === 'armor') {
    // tunic skirt under the armour + bare shins
    lower = mirror([[0, -440], [hw + 10, -440], [hw + 24, -300], [0, -296]]);
    shins = [1, -1].map((s) => capsule([[s * 42, -310], [s * 46, -40]], [25, 20]));
  }
  const fullGarment = L.garment === 'toga';
  return {b, rx, ry, sw, ww, hw, hem, gar, garBB: bbOf(gar, 2), garD: closed(gar), lower, lowerD: lower ? closed(lower) : '', lowerBB: lower ? bbOf(lower, 2) : ([0, 0, 0, 0] as BB),
    legs: legs.map((p) => ({d: closed(p), bb: bbOf(p, 2)})), shins: shins.map((p) => ({d: closed(p), bb: bbOf(p, 2)})), fullGarment};
};

// ---------- motif patterns (drawn inside a garment clip) ----------
const Motif: React.FC<{kind: TajukLook['motif']; bb: BB; c: string; m: M}> = ({kind, bb, c, m}) => {
  if (!kind || kind === 'none') return null;
  const [x0, y0, x1, y1] = bb;
  const els: React.ReactNode[] = [];
  if (kind === 'plaid') {
    for (let x = x0 + 10; x < x1; x += 46) els.push(<rect key={`v${x}`} x={x} y={y0} width={14} height={y1 - y0} fill={c} opacity={0.55} />);
    for (let y = y0 + 10; y < y1; y += 46) els.push(<rect key={`h${y}`} x={x0} y={y} width={x1 - x0} height={10} fill={c} opacity={0.4} />);
  } else if (kind === 'stripe') {
    for (let x = x0 + 8; x < x1; x += 30) els.push(<rect key={x} x={x} y={y0} width={9} height={y1 - y0} fill={c} opacity={0.6} />);
  } else {
    // batik parang: diagonal rows of S-curves + dots
    let i = 0;
    for (let k = x0 - (y1 - y0); k < x1; k += 54, i++) {
      let d = `M ${f1(k)} ${f1(y1)}`;
      for (let y = y1; y > y0 - 60; y -= 60) d += ` q ${-4} ${-18} ${16} ${-30} t ${16} ${-30}`;
      els.push(<path key={`p${i}`} d={d} fill="none" stroke={c} strokeWidth={m.hw * 3.2} strokeLinecap="round" />);
      for (let y = y1 - 30; y > y0; y -= 60) els.push(<circle key={`c${i}${y}`} cx={k + (y1 - y) * 0.53 + 24} cy={y - 8} r={m.hw * 2.4} fill={c} />);
    }
  }
  return <g>{els}</g>;
};

// ---------- head pieces ----------
const hairShape = (L: TajukLook, rx: number, ry: number): {back?: string; front?: string; curls?: Pt[]} => {
  switch (L.hair) {
    case 'short': return {front: closed([[-rx - 3, -2], [-rx - 2, -ry * 0.55], [-rx * 0.55, -ry - 8], [0, -ry - 12], [rx * 0.6, -ry - 7], [rx + 3, -ry * 0.5], [rx + 3, -4], [rx - 7, -ry * 0.3], [rx * 0.4, -ry * 0.62], [-rx * 0.3, -ry * 0.6], [-rx + 7, -ry * 0.3]])};
    case 'parted': return {front: closed([[-rx - 4, 0], [-rx - 4, -ry * 0.6], [-rx * 0.5, -ry - 12], [rx * 0.2, -ry - 14], [rx * 0.8, -ry - 4], [rx + 4, -ry * 0.45], [rx + 3, 2], [rx - 6, -ry * 0.35], [rx * 0.5, -ry * 0.56], [-rx * 0.25, -ry * 0.82], [-rx * 0.62, -ry * 0.5], [-rx + 6, -ry * 0.2]])};
    case 'balding': return {front: closed([[-rx - 4, 8], [-rx - 6, -ry * 0.35], [-rx + 4, -ry * 0.5], [-rx + 10, -ry * 0.2], [-rx + 6, 6]]) + ' ' + closed([[rx + 4, 8], [rx + 6, -ry * 0.35], [rx - 4, -ry * 0.5], [rx - 10, -ry * 0.2], [rx - 6, 6]])};
    case 'bun': return {back: closed(ellipsePts(rx * 0.15, -ry - 20, 34, 28, 18)), front: closed([[-rx - 3, 2], [-rx - 3, -ry * 0.58], [-rx * 0.5, -ry - 8], [0, -ry - 10], [rx * 0.5, -ry - 8], [rx + 3, -ry * 0.58], [rx + 3, 2], [rx - 6, -ry * 0.3], [rx * 0.35, -ry * 0.66], [0, -ry * 0.74], [-rx * 0.35, -ry * 0.66], [-rx + 6, -ry * 0.3]])};
    case 'long': return {back: closed([[-rx - 10, -ry * 0.5], [-rx * 0.6, -ry - 10], [rx * 0.6, -ry - 10], [rx + 10, -ry * 0.5], [rx + 22, ry * 0.9], [rx + 30, ry * 1.7], [-rx - 30, ry * 1.7], [-rx - 22, ry * 0.9]]),
      front: closed([[-rx - 4, ry * 0.4], [-rx - 4, -ry * 0.6], [-rx * 0.5, -ry - 10], [rx * 0.5, -ry - 10], [rx + 4, -ry * 0.6], [rx + 4, ry * 0.4], [rx - 8, -ry * 0.2], [0, -ry * 0.7], [-rx + 8, -ry * 0.2]])};
    case 'curly': {
      const curls: Pt[] = [];
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI * (1.02 + (i / 12) * 0.96);
        curls.push([Math.cos(a) * (rx + 2), -ry * 0.12 + Math.sin(a) * (ry * 0.92)]);
      }
      return {curls};
    }
    default: return {};
  }
};

const Laurel: React.FC<{rx: number; ry: number; c: string; m: M; t: number; uid: string}> = ({rx, ry, c, m, t, uid}) => {
  // a circlet across the forehead (front = lower arc), leaves on both branches pointing toward the front centre
  const band = (u: number): Pt => [u * (rx + 7), -ry * 0.5 + (1 - u * u) * 9 - 6];
  const leaves: React.ReactNode[] = [];
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 8; i++) {
      const u = side * (1 - i / 8.5);
      const [px, py] = band(u);
      for (const row of [-1, 1]) {
        if (row > 0 && i < 2) continue;
        const flutter = wiggle(t, 0.45, 1.4, i * 3 + side * 5 + row);
        const rot = (side > 0 ? 180 - row * 30 : row * 30) + flutter;
        const len = 28 - i * 0.6;
        leaves.push(
          <g key={`${side}${i}${row}`} transform={`translate(${f1(px)} ${f1(py + (row > 0 ? 3 : -2))}) rotate(${f1(rot)})`}>
            <path d={`M 0 0 C ${len * 0.25} ${-7} ${len * 0.75} ${-8} ${len} 0 C ${len * 0.75} 7 ${len * 0.25} 7 0 0 Z`} fill={c} stroke={S.ink} strokeWidth={m.contour * 0.65} strokeLinejoin="round" />
            <path d={`M 3 0 L ${len - 4} 0`} stroke={S.ink} strokeWidth={m.hw * 0.8} />
          </g>,
        );
      }
    }
  }
  const bd = `M ${f1(-rx - 7)} ${f1(band(-1)[1])} Q 0 ${f1(-ry * 0.5 + 12)} ${f1(rx + 7)} ${f1(band(1)[1])}`;
  return (
    <g key={uid}>
      <path d={bd} fill="none" stroke={S.ink} strokeWidth={m.contour * 2.4} strokeLinecap="round" />
      <path d={bd} fill="none" stroke="#8C6E2A" strokeWidth={m.contour * 1.1} strokeLinecap="round" />
      {leaves}
    </g>
  );
};

// ---------- props held in the +x hand ----------
const Prop: React.FC<{L: TajukLook; hand: Pt; ang: number; m: M; uid: string; ground: number}> = ({L, hand, ang, m, uid, ground}) => {
  const [hx, hy] = hand;
  const w = m.contour;
  switch (L.prop) {
    case 'scepter':
    case 'spear': {
      const top = hy - (L.prop === 'spear' ? 520 : 300);
      const bottom = L.prop === 'spear' ? ground - 6 : hy + 150;
      const d = poly([[hx - 8, top], [hx + 8, top], [hx + 8, bottom - 3], [hx + 4, bottom], [hx - 4, bottom], [hx - 8, bottom - 3]]);
      return (
        <g>
          <Part uid={`${uid}pole`} d={d} bb={[hx - 10, top, hx + 10, bottom]} fill={L.prop === 'spear' ? '#8A6A44' : '#C9A43E'} m={m} l1={0.5} l2={0} />
          {L.prop === 'spear' ? (
            <path d={`M ${hx} ${top - 92} L ${hx + 20} ${top - 10} L ${hx} ${top + 6} L ${hx - 20} ${top - 10} Z`} fill="#C9C4B8" stroke={S.ink} strokeWidth={w} strokeLinejoin="round" />
          ) : (
            <g>
              <rect x={hx - 16} y={top - 6} width={32} height={12} fill="#C9A43E" stroke={S.ink} strokeWidth={w} />
              <circle cx={hx} cy={top - 32} r={26} fill="#C9A43E" stroke={S.ink} strokeWidth={w} />
              <path d={`M ${hx - 8} ${top - 50} A 22 22 0 0 1 ${hx + 22} ${top - 30}`} fill="none" stroke={S.white} strokeWidth={m.hw * 2} strokeLinecap="round" />
              <path d={`M ${hx + 24} ${top - 32} A 24 24 0 0 1 ${hx - 10} ${top - 10}`} fill="none" stroke={S.ink} strokeWidth={m.hw * 1.4} />
              <path d={`M ${hx} ${top - 58} L ${hx + 7} ${top - 80} L ${hx} ${top - 98} L ${hx - 7} ${top - 80} Z`} fill="#C9A43E" stroke={S.ink} strokeWidth={w} strokeLinejoin="round" />
            </g>
          )}
        </g>
      );
    }
    case 'cane': {
      const d = poly([[hx - 7, hy - 34], [hx + 7, hy - 34], [hx + 11, ground - 4], [hx + 7, ground], [hx + 1, ground], [hx - 3, ground - 4]]);
      return (
        <g>
          <path d={`M ${hx - 34} ${hy - 26} Q ${hx - 30} ${hy - 62} ${hx} ${hy - 40}`} fill="none" stroke={S.ink} strokeWidth={18} strokeLinecap="round" />
          <path d={`M ${hx - 34} ${hy - 26} Q ${hx - 30} ${hy - 62} ${hx} ${hy - 40}`} fill="none" stroke="#7A5634" strokeWidth={10} strokeLinecap="round" />
          <Part uid={`${uid}cane`} d={d} bb={[hx - 10, hy - 40, hx + 14, ground]} fill="#7A5634" m={m} l1={0.5} l2={0} />
        </g>
      );
    }
    case 'scroll': {
      const g = `translate(${f1(hx)} ${f1(hy)}) rotate(${f1(-ang * 0.4 - 8)})`;
      return (
        <g transform={g}>
          <Part uid={`${uid}scr`} d={poly([[-22, -110], [22, -110], [22, 110], [-22, 110]])} bb={[-22, -110, 22, 110]} fill="#EADFC4" m={m} l1={0.4} l2={0.12} ang={0} />
          <ellipse cx={0} cy={-110} rx={22} ry={8} fill="#D9C9A4" stroke={S.ink} strokeWidth={w} />
          <ellipse cx={0} cy={110} rx={22} ry={8} fill="#D9C9A4" stroke={S.ink} strokeWidth={w} />
        </g>
      );
    }
    case 'book': {
      const g = `translate(${f1(hx)} ${f1(hy)}) rotate(${f1(-ang * 0.5 + 4)})`;
      return (
        <g transform={g}>
          <Part uid={`${uid}book`} d={poly([[-16, -78], [30, -84], [30, 74], [-16, 80]])} bb={[-16, -84, 30, 80]} fill="#3E5A7A" m={m} l1={0.45} l2={0.15} ang={30} />
          <path d="M -16 -78 L -26 -72 L -26 86 L -16 80" fill="#EDE6D4" stroke={S.ink} strokeWidth={w} strokeLinejoin="round" />
        </g>
      );
    }
    case 'basket': {
      const by = hy + 120;
      const body = closed([[hx - 86, by - 40], [hx + 86, by - 40], [hx + 70, by + 52], [hx - 70, by + 52]]);
      return (
        <g>
          <path d={`M ${hx - 70} ${by - 40} Q ${hx - 60} ${hy - 30} ${hx} ${hy - 20} Q ${hx + 60} ${hy - 30} ${hx + 70} ${by - 40}`} fill="none" stroke={S.ink} strokeWidth={14} strokeLinecap="round" />
          <path d={`M ${hx - 70} ${by - 40} Q ${hx - 60} ${hy - 30} ${hx} ${hy - 20} Q ${hx + 60} ${hy - 30} ${hx + 70} ${by - 40}`} fill="none" stroke="#B48A4E" strokeWidth={7} strokeLinecap="round" />
          <circle cx={hx - 36} cy={by - 46} r={24} fill="#C9553F" stroke={S.ink} strokeWidth={w} />
          <circle cx={hx + 10} cy={by - 54} r={26} fill="#E0A73A" stroke={S.ink} strokeWidth={w} />
          <path d={`M ${hx + 30} ${by - 40} Q ${hx + 50} ${by - 110} ${hx + 64} ${by - 96} Q ${hx + 58} ${by - 60} ${hx + 48} ${by - 40} Z`} fill="#6E8A4A" stroke={S.ink} strokeWidth={w} strokeLinejoin="round" />
          <Part uid={`${uid}bsk`} d={body} bb={[hx - 88, by - 42, hx + 88, by + 54]} fill="#C9A06A" m={m} l1={0.4} l2={0.14} ang={20}
            over={<g>{[-1, 0, 1].map((k) => <path key={k} d={`M ${hx - 90} ${by - 14 + k * 26} L ${hx + 90} ${by - 14 + k * 26}`} stroke={S.ink} strokeWidth={m.hw * 1.4} />)}</g>} />
        </g>
      );
    }
    case 'fan': {
      const g = `translate(${f1(hx)} ${f1(hy)}) rotate(${f1(-ang * 0.6 - 30)})`;
      const ribs = Array.from({length: 7}, (_, i) => -50 + i * (100 / 6));
      return (
        <g transform={g}>
          <path d="M 0 10 L -64 -96 A 122 122 0 0 1 64 -96 Z" fill="#B8423B" stroke={S.ink} strokeWidth={w} strokeLinejoin="round" />
          {ribs.map((a) => <path key={a} d={`M 0 10 L ${f1(Math.sin((a * Math.PI) / 180) * 120)} ${f1(10 - Math.cos((a * Math.PI) / 180) * 112)}`} stroke={S.ink} strokeWidth={m.hw * 1.2} />)}
        </g>
      );
    }
    default: return null;
  }
};

// ---------- the figure ----------
const blinkAt = (t: number, seed: number) => {
  // irregular blinks every 2–4 s, 0.1 s long
  let at = 0.8 + rnd(seed) * 1.6;
  let i = 0;
  while (at < t - 0.1 && i < 200) { at += 2 + rnd(seed + ++i * 7.31) * 2; }
  return t >= at && t < at + 0.1;
};

type EngravedProps = {
  id: string; look: TajukLook; t: number; x: number; y: number; s: number; pose?: TajukPose; flip?: boolean;
  /** screen scale for line metrics (defaults to s); pass the scene's camera scale if the figure gets zoomed */
  screen?: number; seed?: number; idle?: number;
  /** 0…1 fade toward a flat paper tint (a faded engraving) — opaque, never see-through */
  dim?: number; dimColor?: string;
};
export const Engraved: React.FC<EngravedProps> = ({dim = 0, dimColor = '#E6DFD0', ...p}) => {
  if (dim <= 0.002) return <EngravedFigure {...p} />;
  const mid = `${p.id}fade`;
  return (
    <g>
      <EngravedFigure {...p} />
      <defs>
        <mask id={mid} maskUnits="userSpaceOnUse" x={-6000} y={-6000} width={12000} height={12000} style={{maskType: 'alpha'}}>
          <EngravedFigure {...p} id={`${p.id}mk`} />
        </mask>
      </defs>
      <rect x={-6000} y={-6000} width={12000} height={12000} fill={dimColor} opacity={dim} mask={`url(#${mid})`} />
    </g>
  );
};

const EngravedFigure: React.FC<Omit<EngravedProps, 'dim' | 'dimColor'>> = ({id, look: L, t, x, y, s, pose = {}, flip = false, screen, seed = 1, idle = 1}) => {
  const P = {...REST, ...pose};
  const scl = s * L.height;
  const m = useMemo(() => engraveMetrics((screen ?? s) * L.height, L.hatch), [screen, s, L.height, L.hatch]);
  const G = useMemo(() => buildGeo(L), [L]);
  const {b, rx, ry, sw} = G;
  // idle: breathing (chest rises, head follows 0.08 s later), slow sway, irregular blinks
  const br = Math.sin(2 * Math.PI * 0.27 * t + seed) * idle;
  const brHead = Math.sin(2 * Math.PI * 0.27 * (t - 0.08) + seed) * idle;
  const chestS = 1 + 0.012 * br;
  const lift = -292 * 0.012 * brHead;
  const sway = wiggle(t, 0.22, 0.6, seed) * idle + P.lean;
  const tilt = P.tilt + wiggle(t, 0.3, 1.4, seed + 5) * idle;
  const look = P.look + wiggle(t, 0.17, 0.08, seed + 9) * idle;
  const blink = idle > 0 && blinkAt(t, seed * 13.7);
  const u = `${id}`;
  const ground = 0;

  // arms
  const arm = (side: 1 | -1, ang: Pt) => {
    const P0: Pt = [side * (sw - 20), SY + 10];
    const a1 = (ang[0] * Math.PI) / 180, a2 = ((ang[0] + ang[1]) * Math.PI) / 180;
    const d1: Pt = [side * Math.sin(a1), Math.cos(a1)], d2: Pt = [side * Math.sin(a2), Math.cos(a2)];
    const E: Pt = [P0[0] + d1[0] * UA, P0[1] + d1[1] * UA];
    const W: Pt = [E[0] + d2[0] * FA, E[1] + d2[1] * FA];
    const H: Pt = [W[0] + d2[0] * 22, W[1] + d2[1] * 22];
    return {P0, E, W, H, d1, d2, a2deg: ang[0] + ang[1]};
  };
  const aR = arm(1, P.armR), aL = arm(-1, P.armL);
  const sleeveCol = L.garment === 'armor' ? L.lowerColor : L.garmentColor;
  const drawArm = (A: ReturnType<typeof arm>, side: 1 | -1, key: string) => {
    const bare = L.sleeves === 'short';
    const skinD = closed(capsule([A.P0, A.E, A.W], [24, 20, 17]));
    const sleevePts = bare ? capsule([A.P0, [A.P0[0] + A.d1[0] * UA * 0.52, A.P0[1] + A.d1[1] * UA * 0.52]], [30, 27]) : capsule([A.P0, A.E, A.W], [29, 25, 21]);
    const sleeveD = closed(sleevePts);
    const sb = bbOf(sleevePts, 2);
    const angH = (Math.atan2(A.d1[1], A.d1[0]) * 180) / Math.PI + 62;
    const handRot = (Math.atan2(A.d2[1], A.d2[0]) * 180) / Math.PI - 90;
    const holding = side === 1 && L.prop !== 'none';
    return (
      <g key={key}>
        {bare ? <Part uid={`${u}${key}sk`} d={skinD} bb={bbOf([A.P0, A.E, A.W], 24)} fill={L.skin} m={m} o={A.P0} ang={angH} l1={0.42} l2={0} wRef={42} spMul={1.25} hwMul={0.85} /> : null}
        <Part uid={`${u}${key}sl`} d={sleeveD} bb={sb} fill={sleeveCol} m={m} o={A.P0} ang={angH} l1={0.48} l2={0.2} wRef={58} tone />
        {!bare ? <Ln d={`M ${f1(A.E[0] - A.d1[1] * 10)} ${f1(A.E[1] - 30)} Q ${f1(A.E[0] + side * 8)} ${f1(A.E[1])} ${f1(A.E[0] - A.d2[1] * 6)} ${f1(A.E[1] + 34)}`} w={m.hw * 1.3} /> : null}
        {!bare ? <Ln d={`M ${f1(A.W[0] - A.d2[1] * 21)} ${f1(A.W[1] + A.d2[0] * 21)} L ${f1(A.W[0] + A.d2[1] * 21)} ${f1(A.W[1] - A.d2[0] * 21)}`} w={m.contour} /> : null}
        {holding ? <Prop L={L} hand={A.H} ang={A.a2deg} m={m} uid={`${u}pr`} ground={ground} /> : null}
        <g transform={`translate(${f1(A.H[0])} ${f1(A.H[1])}) rotate(${f1(handRot)})`}>
          {holding ? (
            <g>
              <path d="M -17 -14 C -20 6 -12 20 2 20 C 16 20 20 6 17 -14 Z" fill={L.skin} stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />
              <Ln d="M -12 2 L 12 2 M -10 10 L 10 10" w={m.hw * 1.2} />
            </g>
          ) : (
            <g>
              <path d="M -15 -12 C -18 10 -12 28 0 30 C 12 28 18 10 15 -12 Z" fill={L.skin} stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />
              <path d={`M ${-side * 14} -6 C ${-side * 26} 2 ${-side * 24} 14 ${-side * 16} 18`} fill={L.skin} stroke={S.ink} strokeWidth={m.contour * 0.8} strokeLinecap="round" />
              <Ln d="M -6 20 L -6 28 M 3 21 L 3 29" w={m.hw} />
            </g>
          )}
        </g>
      </g>
    );
  };

  // head assembly (local to the head centre)
  const hair = hairShape(L, rx, ry);
  const headPts = ellipsePts(0, 0, rx, ry, 32, 0.16);
  const headD = closed(headPts);
  const fx = look * 10;
  const bw = m.contour * 1.05;
  const browY = -20 - P.browUp * 6;
  const brow = L.brow === 'stern' ? (s0: number) => `M ${f1(s0 * 12 + fx)} ${f1(browY + 4)} Q ${f1(s0 * 22 + fx)} ${f1(browY - 2)} ${f1(s0 * 34 + fx)} ${f1(browY - 4)}`
    : L.brow === 'arched' ? (s0: number) => `M ${f1(s0 * 12 + fx)} ${f1(browY)} Q ${f1(s0 * 23 + fx)} ${f1(browY - 9)} ${f1(s0 * 34 + fx)} ${f1(browY - 1)}`
    : (s0: number) => `M ${f1(s0 * 12 + fx)} ${f1(browY - 2)} L ${f1(s0 * 34 + fx)} ${f1(browY - 2)}`;
  const eye = (s0: number) => {
    const ex = s0 * 22 + fx * 1.05, ey = -4;
    if (blink) return <Ln key={s0} d={`M ${f1(ex - 10)} ${ey} Q ${f1(ex)} ${ey + 4} ${f1(ex + 10)} ${ey}`} w={bw} />;
    return (
      <g key={s0}>
        <path d={`M ${f1(ex - 11)} ${ey} Q ${f1(ex)} ${ey - 8} ${f1(ex + 11)} ${ey} Q ${f1(ex)} ${ey + 6} ${f1(ex - 11)} ${ey} Z`} fill="#F6F1E6" />
        <circle cx={ex + look * 3} cy={ey - 0.5} r={4.6} fill={S.ink} />
        <Ln d={`M ${f1(ex - 12)} ${ey + 1} Q ${f1(ex)} ${ey - 9} ${f1(ex + 12)} ${ey}`} w={bw * 1.15} />
        <Ln d={`M ${f1(ex - 8)} ${ey + 5} Q ${f1(ex)} ${ey + 7} ${f1(ex + 8)} ${ey + 4}`} w={m.hw} />
      </g>
    );
  };
  const mo = P.mouth;
  const beardCol = L.beardColor ?? L.hairColor;
  const beardD = L.beard === 'full' ? closed([[-rx - 1, -6], [-rx + 4, 30], [-rx * 0.6, ry * 0.86], [0, ry + 30], [rx * 0.6, ry * 0.86], [rx - 4, 30], [rx + 1, -6], [rx - 10, 22], [rx * 0.45, 30], [fx + 10, 28], [fx - 10, 28], [-rx * 0.45, 30], [-rx + 10, 22]])
    : L.beard === 'short' ? closed([[-rx + 1, 4], [-rx * 0.62, ry * 0.8], [0, ry + 10], [rx * 0.62, ry * 0.8], [rx - 1, 4], [rx - 12, 30], [fx + 12, 50], [fx - 12, 50], [-rx + 12, 30]])
    : L.beard === 'goatee' ? closed([[fx - 16, 50], [fx, ry + 18], [fx + 16, 50]]) : '';
  const stache = L.beard === 'mustache' || L.beard === 'full' || L.beard === 'short'
    ? `M ${f1(fx - 26)} ${f1(38)} Q ${f1(fx - 14)} ${f1(24)} ${f1(fx)} ${f1(31)} Q ${f1(fx + 14)} ${f1(24)} ${f1(fx + 26)} ${f1(38)} Q ${f1(fx + 12)} ${f1(36)} ${f1(fx)} ${f1(36)} Q ${f1(fx - 12)} ${f1(36)} ${f1(fx - 26)} ${f1(38)} Z` : '';

  const headGroup = (
    <g>
      {/* ears */}
      {[-1, 1].map((s0) => (
        <g key={s0}>
          <ellipse cx={s0 * (rx - 2) - fx * 0.3} cy={4} rx={10} ry={17} fill={L.skin} stroke={S.ink} strokeWidth={m.contour} />
          <Ln d={`M ${f1(s0 * (rx + 2) - fx * 0.3)} -6 Q ${f1(s0 * (rx + 6) - fx * 0.3)} 4 ${f1(s0 * (rx + 1) - fx * 0.3)} 14`} w={m.hw} />
        </g>
      ))}
      <Part uid={`${u}hd`} d={headD} bb={bbOf(headPts, 2)} fill={L.skin} m={m} l1={0.24} l2={0.07} ang={64} spMul={1.2} hwMul={0.8}
        over={L.beard === 'short' ? <path d={hatchLines([-rx, 0, rx, ry + 20], 90, m.sp * 0.9)} stroke={S.ink} strokeWidth={m.hw} opacity={0.5} /> : null} />
      {/* face */}
      <Ln d={brow(-1)} w={bw * 1.4} c={L.beard !== 'none' ? beardCol === '#EDEAE3' || beardCol === '#D9D5CC' ? S.grey : S.ink : S.ink} />
      <Ln d={brow(1)} w={bw * 1.4} c={L.beard !== 'none' ? beardCol === '#EDEAE3' || beardCol === '#D9D5CC' ? S.grey : S.ink : S.ink} />
      {eye(-1)}
      {eye(1)}
      <Ln d={`M ${f1(fx + 3)} ${-8} Q ${f1(fx + 9)} 10 ${f1(fx + 8)} 20 Q ${f1(fx + 2)} 26 ${f1(fx - 6)} 21`} w={bw} />
      <Ln d={`M ${f1(fx + 12)} 16 Q ${f1(fx + 15)} 22 ${f1(fx + 9)} 24`} w={m.hw} />
      {beardD ? <Part uid={`${u}bd`} d={beardD} bb={[-rx - 2, -8, rx + 2, ry + 32]} fill={beardCol} m={m} l1={0.32} l2={0} ang={96}
        over={<path d={hatchLines([-rx, 0, rx, ry + 32], 92, m.sp * 2)} stroke={S.ink} strokeWidth={m.hw * 0.8} opacity={0.45} />} /> : null}
      {stache ? <path d={stache} fill={beardCol} stroke={S.ink} strokeWidth={m.contour * 0.9} strokeLinejoin="round" /> : null}
      <path d={`M ${f1(fx - 13)} ${41} Q ${f1(fx)} ${44 + mo * 10} ${f1(fx + 13)} ${41} ${mo > 0.05 ? `Q ${f1(fx)} ${f1(42 + mo * 18)} ${f1(fx - 13)} 41 Z` : ''}`}
        fill={mo > 0.05 ? '#5A2E28' : 'none'} stroke={S.ink} strokeWidth={bw} strokeLinecap="round" />
      {L.beard === 'none' ? <Ln d={`M ${f1(fx - 7)} 54 Q ${f1(fx)} 57 ${f1(fx + 7)} 54`} w={m.hw} /> : null}
      {L.glasses ? (
        <g fill="none" stroke={S.ink} strokeWidth={m.contour * 0.9}>
          <circle cx={-22 + fx} cy={-3} r={15} /><circle cx={22 + fx} cy={-3} r={15} />
          <path d={`M ${f1(-7 + fx)} -5 Q ${f1(fx)} -9 ${f1(7 + fx)} -5 M ${f1(-37 + fx)} -6 L ${-rx} -10 M ${f1(37 + fx)} -6 L ${rx} -10`} />
        </g>
      ) : null}
      {/* hair */}
      {hair.front ? <Part uid={`${u}hr`} d={hair.front} bb={[-rx - 8, -ry - 16, rx + 8, ry * 0.5]} fill={L.hairColor} m={m} l1={0.5} l2={0.2} ang={-30}
        over={<path d={hatchLines([-rx - 8, -ry - 16, rx + 8, 10], 112, m.sp * 1.4)} stroke={S.ink} strokeWidth={m.hw * 0.8} opacity={0.5} />} /> : null}
      {hair.curls ? hair.curls.map(([cx, cy], i) => <circle key={`o${i}`} cx={cx} cy={cy} r={19 + (i % 3) * 2} fill={S.ink} />) : null}
      {hair.curls ? hair.curls.map(([cx, cy], i) => (
        <g key={`c${i}`}>
          <circle cx={cx} cy={cy} r={19 + (i % 3) * 2 - m.contour} fill={L.hairColor} />
          <path d={`M ${f1(cx - 9)} ${f1(cy + 4)} Q ${f1(cx)} ${f1(cy - 12)} ${f1(cx + 9)} ${f1(cy + 2)}`} fill="none" stroke={S.ink} strokeWidth={m.hw * 1.2} />
        </g>
      )) : null}
      {/* headwear */}
      {L.hat === 'laurel' ? <Laurel rx={rx} ry={ry} c={L.hatColor} m={m} t={t} uid={`${u}lau`} /> : null}
      {L.hat === 'peci' ? (
        <g>
          <path d={`M ${-rx - 4} ${-ry * 0.42} L ${-rx + 2} ${-ry - 30} Q 0 ${-ry - 40} ${rx - 2} ${-ry - 30} L ${rx + 4} ${-ry * 0.42} Q 0 ${-ry * 0.3} ${-rx - 4} ${-ry * 0.42} Z`} fill={L.hatColor} stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />
          <path d={`M ${-rx * 0.6} ${-ry - 26} L ${-rx * 0.55} ${-ry * 0.5}`} stroke="#5E5A52" strokeWidth={m.hw * 2.4} strokeLinecap="round" />
          <path d={`M ${-rx * 0.38} ${-ry - 30} L ${-rx * 0.34} ${-ry * 0.46}`} stroke="#5E5A52" strokeWidth={m.hw * 1.6} strokeLinecap="round" />
        </g>
      ) : null}
      {L.hat === 'tophat' ? (
        <g>
          <Part uid={`${u}th`} d={poly([[-rx + 4, -ry * 0.55], [-rx + 10, -ry - 150], [rx - 10, -ry - 150], [rx - 4, -ry * 0.55]])} bb={[-rx, -ry - 150, rx, -ry * 0.5]} fill={L.hatColor} m={m} full />
          <ellipse cx={0} cy={-ry * 0.55} rx={rx + 26} ry={12} fill={L.hatColor} stroke={S.ink} strokeWidth={m.contour} />
        </g>
      ) : null}
      {L.hat === 'helmet' ? (
        <g>
          <path d={`M ${-rx * 0.3} ${-ry - 6} Q 0 ${-ry - 120} ${rx * 1.3} ${-ry - 40} Q ${rx * 0.6} ${-ry - 50} ${rx * 0.3} ${-ry - 6} Z`} fill={L.accent} stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />
          {Array.from({length: 7}, (_, i) => <Ln key={i} d={`M ${f1(-rx * 0.2 + i * 9)} ${f1(-ry - 10)} Q ${f1(i * 10)} ${f1(-ry - 80 + i * 4)} ${f1(rx * 0.3 + i * 12)} ${f1(-ry - 50 + i * 2)}`} w={m.hw} />)}
          <Part uid={`${u}hm`} d={closed([[-rx - 8, -ry * 0.18], [-rx - 6, -ry * 0.7], [-rx * 0.5, -ry - 10], [rx * 0.5, -ry - 10], [rx + 6, -ry * 0.7], [rx + 8, -ry * 0.18], [0, -ry * 0.34]])}
            bb={[-rx - 8, -ry - 10, rx + 8, -ry * 0.1]} fill={L.hatColor} m={m} l1={0.4} l2={0.14} ang={20} />
          {[-1, 1].map((s0) => <path key={s0} d={`M ${s0 * (rx + 6)} ${-ry * 0.2} L ${s0 * (rx + 2)} ${ry * 0.55} L ${s0 * (rx - 16)} ${ry * 0.5} L ${s0 * (rx - 12)} ${-ry * 0.1} Z`} fill={L.hatColor} stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />)}
        </g>
      ) : null}
      {L.hat === 'caping' ? (
        <Part uid={`${u}cp`} d={`M ${-rx - 120} ${-ry * 0.38} L 0 ${-ry - 86} L ${rx + 120} ${-ry * 0.38} Q 0 ${-ry * 0.12} ${-rx - 120} ${-ry * 0.38} Z`}
          bb={[-rx - 120, -ry - 86, rx + 120, -ry * 0.1]} fill={L.hatColor} m={m} l1={0.38} l2={0.12} ang={10}
          over={<g>{Array.from({length: 9}, (_, i) => <Ln key={i} d={`M 0 ${-ry - 86} L ${f1(-rx - 120 + i * ((2 * rx + 240) / 8))} ${f1(-ry * 0.3)}`} w={m.hw * 1.1} />)}</g>} />
      ) : null}
      {L.hat === 'kerudung' ? (
        <path fillRule="evenodd" d={`${closed(ellipsePts(0, 6, rx + 22, ry + 30, 28, 0.1))} ${closed(ellipsePts(0, 10, rx - 6, ry - 6, 28, 0.2))}`} fill={L.hatColor} stroke={S.ink} strokeWidth={m.contour} />
      ) : null}
    </g>
  );

  // back layers of the head (behind the head)
  const headBack = (
    <g>
      {hair.back ? <Part uid={`${u}hb`} d={hair.back} bb={[-rx - 34, -ry - 50, rx + 34, ry * 1.8]} fill={L.hairColor} m={m} l1={0.5} l2={0.2} ang={-30} /> : null}
      {L.hat === 'kerudung' ? <Part uid={`${u}kb`} d={closed([[-rx - 24, -ry * 0.4], [-rx * 0.4, -ry - 28], [rx * 0.4, -ry - 28], [rx + 24, -ry * 0.4], [rx + 40, ry + 40], [rx + 90, ry + 150], [0, ry + 190], [-rx - 90, ry + 150], [-rx - 40, ry + 40]])}
        bb={[-rx - 90, -ry - 28, rx + 90, ry + 190]} fill={L.hatColor} m={m} l1={0.45} l2={0.16} /> : null}
      {L.hat === 'veil' ? <Part uid={`${u}vl`} d={closed([[-rx - 18, ry * 0.4], [-rx - 14, -ry * 0.6], [-rx * 0.5, -ry - 26], [rx * 0.5, -ry - 26], [rx + 14, -ry * 0.6], [rx + 18, ry * 0.4], [rx + 50, ry + 80], [-rx - 50, ry + 80]])}
        bb={[-rx - 50, -ry - 26, rx + 50, ry + 80]} fill={L.hatColor} m={m} l1={0.45} l2={0.16} ang={80} /> : null}
    </g>
  );

  // torso details per garment
  const gd = G.garBB;
  const garmentOver = (
    <g>
      <Motif kind={L.motif} bb={gd} c={L.accent} m={m} />
      {L.garment === 'toga' ? (
        <g>
          {/* the drape: over the left shoulder, across the chest to the right hip */}
          <path d={`M ${-sw + 6} ${SY - 4} Q ${-sw * 0.2} ${SY + 70} ${G.hw + 40} -420 L ${G.hw + 52} -330 Q ${-sw * 0.3} ${SY + 180} ${-sw - 6} ${SY + 120} Z`} fill={L.garmentColor} stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />
          <path d={`M ${-sw + 6} ${SY - 4} Q ${-sw * 0.2} ${SY + 70} ${G.hw + 40} -420`} fill="none" stroke={L.accent} strokeWidth={14} />
          {[0, 1, 2].map((k) => <Ln key={k} d={`M ${-sw * 0.6 + k * 30} ${SY + 70 + k * 30} Q ${k * 30} ${SY + 140 + k * 26} ${G.hw + 30 - k * 4} ${-390 + k * 22}`} w={m.hw * 1.3} />)}
          {[-0.55, -0.15, 0.25, 0.6].map((k, i) => <Ln key={`f${i}`} d={`M ${k * G.hw} -480 Q ${k * G.hw + 18} -300 ${k * (G.hw + 40)} ${G.hem + 10}`} w={m.hw * 1.4} />)}
        </g>
      ) : null}
      {L.garment === 'coat' ? (
        <g>
          <path d={`M -24 ${SY - 38} L 0 -560 L 24 ${SY - 38} Z`} fill={L.accent} stroke={S.ink} strokeWidth={m.contour} />
          <path d={`M -14 ${SY - 38} L 0 ${SY + 10} L 14 ${SY - 38} Z`} fill={S.white} stroke={S.ink} strokeWidth={m.contour * 0.8} />
          <Ln d={`M 0 -560 L 0 ${G.hem}`} w={m.contour} />
          {[0, 1, 2].map((k) => <circle key={k} cx={-10} cy={-600 + k * 50} r={5} fill={S.ink} />)}
        </g>
      ) : null}
      {L.garment === 'kebaya' ? (
        <g>
          <path d={`M -22 ${SY - 34} Q -8 -560 0 ${G.hem + 22} Q 8 -560 22 ${SY - 34} Z`} fill={L.accent} stroke={S.ink} strokeWidth={m.contour * 0.9} />
          {[0, 1, 2].map((k) => <circle key={k} cx={0} cy={-680 + k * 70} r={9} fill="#C9A43E" stroke={S.ink} strokeWidth={m.contour * 0.7} />)}
          <path d={`M ${-sw + 10} ${SY + 2} Q 0 ${SY + 40} ${sw - 6} ${SY + 2}`} fill="none" stroke={S.ink} strokeWidth={m.hw * 1.2} opacity={0.6} />
        </g>
      ) : null}
      {L.garment === 'shirt' ? (
        <g>
          <path d={`M -26 ${SY - 38} L -4 ${SY + 6} L -40 ${SY + 2} Z M 26 ${SY - 38} L 4 ${SY + 6} L 40 ${SY + 2} Z`} fill={S.white} stroke={S.ink} strokeWidth={m.contour * 0.9} strokeLinejoin="round" />
          <Ln d={`M 0 ${SY + 4} L 0 ${G.hem}`} w={m.hw * 1.5} />
          {[0, 1, 2, 3].map((k) => <circle key={k} cx={5} cy={SY + 40 + k * 58} r={4} fill={S.ink} />)}
          <path d={`M -82 -686 L -34 -686 L -36 -630 L -80 -630 Z`} fill="none" stroke={S.ink} strokeWidth={m.contour * 0.8} />
          <path d={`M -74 -682 L -42 -682 L -42 -664 Q -58 -656 -74 -664 Z`} fill={L.accent} stroke={S.ink} strokeWidth={m.contour * 0.6} />
          <rect x={-G.ww - 6} y={G.hem - 4} width={(G.ww + 6) * 2} height={20} fill="#2B2724" />
        </g>
      ) : null}
      {L.garment === 'tunic' ? (
        <g>
          <path d={`M -26 ${SY - 38} Q 0 ${SY - 20} 26 ${SY - 38}`} fill="none" stroke={S.ink} strokeWidth={m.contour} />
          <rect x={-18} y={SY - 34} width={36} height={170} fill="none" stroke={S.ink} strokeWidth={m.contour * 0.8} />
          {[0, 1, 2].map((k) => <circle key={k} cx={0} cy={SY - 6 + k * 50} r={4.5} fill={S.ink} />)}
        </g>
      ) : null}
      {L.vest ? (
        <g>
          {[-1, 1].map((s0) => (
            <path key={s0} d={`M ${s0 * 30} ${SY - 38} L ${s0 * (sw - 26)} ${SY - 30} Q ${s0 * (sw - 40)} ${SY + 60} ${s0 * (sw + 30)} ${SY + 150} L ${s0 * (G.hw + 40)} ${G.hem + 12} L ${s0 * 8} ${G.hem + 12} L ${s0 * 8} ${-560} Z`}
              fill={L.vest} stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />
          ))}
          <path d={hatchLines([-G.hw - 40, SY - 40, -8, G.hem + 12], 60, m.sp * 1.6)} stroke={S.ink} strokeWidth={m.hw} opacity={0.5} />
          {[0, 1, 2, 3].map((k) => <circle key={k} cx={-18} cy={-600 + k * 40} r={5.5} fill="#C9A43E" stroke={S.ink} strokeWidth={m.contour * 0.6} />)}
        </g>
      ) : null}
      {L.garment === 'armor' ? (
        <g>
          {[0, 1, 2, 3, 4, 5].map((k) => <Ln key={k} d={`M ${-G.ww - 6} ${-690 + k * 44} Q 0 ${-676 + k * 44} ${G.ww + 6} ${-690 + k * 44}`} w={m.contour} />)}
          <path d={`M ${-sw - 6} ${SY + 8} Q ${-sw + 20} ${SY - 34} ${-40} ${SY - 34} L ${-30} ${SY + 20} Q ${-sw + 20} ${SY + 10} ${-sw - 6} ${SY + 40} Z`} fill={L.garmentColor} stroke={S.ink} strokeWidth={m.contour} />
          <path d={`M ${sw + 6} ${SY + 8} Q ${sw - 20} ${SY - 34} 40 ${SY - 34} L 30 ${SY + 20} Q ${sw - 20} ${SY + 10} ${sw + 6} ${SY + 40} Z`} fill={L.garmentColor} stroke={S.ink} strokeWidth={m.contour} />
          {Array.from({length: 7}, (_, k) => <rect key={`p${k}`} x={-G.hw + k * ((2 * G.hw) / 7) + 3} y={G.hem} width={(2 * G.hw) / 7 - 6} height={70} fill="#8A6A44" stroke={S.ink} strokeWidth={m.contour * 0.8} />)}
        </g>
      ) : null}
    </g>
  );

  const lowerCol = L.lowerColor;
  const shoeCol = '#2B2724';
  const feet = [-1, 1].map((s0) => (
    L.shoes === 'shoes' ? (
      <path key={s0} d={`M ${s0 * 12} -36 L ${s0 * 58} -36 Q ${s0 * 82} -16 ${s0 * 76} 0 L ${s0 * 8} 0 Z`} fill={shoeCol} stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />
    ) : (
      <g key={s0}>
        <path d={`M ${s0 * 14} -40 L ${s0 * 52} -40 Q ${s0 * 78} -12 ${s0 * 72} 0 L ${s0 * 10} 0 Z`} fill={L.skin} stroke={S.ink} strokeWidth={m.contour} strokeLinejoin="round" />
        <Ln d={`M ${s0 * 12} -24 L ${s0 * 62} -18 M ${s0 * 16} -8 L ${s0 * 70} -6`} w={m.contour * 1.2} c="#6B4A2E" />
        <rect x={s0 > 0 ? 8 : -76} y={-4} width={68} height={6} fill="#6B4A2E" />
      </g>
    )
  ));

  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) scale(${flip ? -scl : scl} ${scl}) rotate(${f1(sway)})`}>
      {/* cloak behind */}
      {L.cloak ? (
        <Part uid={`${u}ck`} d={closed([[sw - 6, SY - 20], [sw + 46, SY + 120], [sw + 86, -260], [sw + 96, -70], [0, -60], [-sw - 96, -70], [-sw - 86, -260], [-sw - 46, SY + 120], [-sw + 6, SY - 20], [0, SY - 40]])}
          bb={[-sw - 96, SY - 40, sw + 96, -60]} fill={L.cloak} m={m} l1={0.3} l2={0.1} ang={80} />
      ) : null}
      <g transform={`translate(0 ${f1(lift)})`}>
        <g transform={`translate(0 ${HY}) rotate(${f1(tilt)} 0 ${ry + 60})`}>{headBack}</g>
      </g>
      {/* legs / lower garment */}
      {G.legs.map((lg, i) => <Part key={i} uid={`${u}lg${i}`} d={lg.d} bb={lg.bb} fill={lowerCol} m={m} l1={0.42} l2={0.15} ang={70} />)}
      {G.shins.map((lg, i) => <Part key={`s${i}`} uid={`${u}sh${i}`} d={lg.d} bb={lg.bb} fill={L.skin} m={m} l1={0.4} l2={0.12} ang={70} />)}
      {feet}
      {G.lower ? <Part uid={`${u}lw`} d={G.lowerD} bb={G.lowerBB} fill={lowerCol} m={m} l1={0.4} l2={0.14} ang={74}>
        <Motif kind={L.garment === 'kebaya' || L.lower === 'sarong' ? L.motif : 'none'} bb={G.lowerBB} c={L.lower === 'kain' ? '#E8D3A6' : '#2E4256'} m={m} />
      </Part> : null}
      {/* torso breathes around the waist */}
      <g transform={`translate(0 -470) scale(1 ${chestS.toFixed(4)}) translate(0 470)`}>
        <Part uid={`${u}gm`} d={G.garD} bb={G.garBB} fill={L.garmentColor} m={m} l1={0.34} l2={0.12} ang={62} tone
          over={L.garment === 'toga' ? <path d={`M ${-G.hw - 70} ${G.hem - 26} L ${G.hw + 70} ${G.hem - 26}`} stroke={L.accent} strokeWidth={16} /> : null}>
          {null}
        </Part>
        <g clipPath={`url(#${u}gmp)`}>{garmentOver}</g>
      </g>
      <g transform={`translate(0 ${f1(lift)})`}>
        {/* neck */}
        <path d={`M ${-b.neck} -820 L ${-b.neck - 2} ${SY - 30} Q 0 ${SY - 16} ${b.neck + 2} ${SY - 30} L ${b.neck} -820 Z`} fill={L.skin} stroke={S.ink} strokeWidth={m.contour} />
        <path d={hatchLines([b.neck * 0.2, -820, b.neck + 2, SY - 20], 70, m.sp)} stroke={S.ink} strokeWidth={m.hw} />
        {L.garment === 'toga' && L.cloak ? <circle cx={sw - 30} cy={SY - 6} r={16} fill="#C9A43E" stroke={S.ink} strokeWidth={m.contour} /> : null}
        <g transform={`translate(0 ${HY}) rotate(${f1(tilt)} 0 ${ry + 60})`}>{headGroup}</g>
        {drawArm(aL, -1, 'aL')}
        {drawArm(aR, 1, 'aR')}
      </g>
    </g>
  );
};

/**
 * World position of an Engraved figure's hand centre (same maths as the rig, incl. breathing lift + sway), so props,
 * banknotes, keys and coins can sit exactly in the hand. side 1 = the figure's +x hand (armR), -1 = armL.
 */
export const handAt = (L: TajukLook, x: number, y: number, s: number, pose: TajukPose, side: 1 | -1, t: number, seed = 1, idle = 1, flip = false): Pt => {
  const P = {...REST, ...pose};
  const scl = s * L.height;
  const sw = BUILD[L.build].sw;
  const brHead = Math.sin(2 * Math.PI * 0.27 * (t - 0.08) + seed) * idle;
  const lift = -292 * 0.012 * brHead;
  const sway = ((wiggle(t, 0.22, 0.6, seed) * idle + P.lean) * Math.PI) / 180;
  const ang = side === 1 ? P.armR : P.armL;
  const a1 = (ang[0] * Math.PI) / 180, a2 = ((ang[0] + ang[1]) * Math.PI) / 180;
  const p0: Pt = [side * (sw - 20), SY + 10];
  const hx = p0[0] + side * Math.sin(a1) * UA + side * Math.sin(a2) * (FA + 22);
  const hy = p0[1] + Math.cos(a1) * UA + Math.cos(a2) * (FA + 22) + lift;
  const rx = hx * Math.cos(sway) - hy * Math.sin(sway), ry = hx * Math.sin(sway) + hy * Math.cos(sway);
  return [x + rx * (flip ? -scl : scl), y + ry * scl];
};

// ---------- paper, highlighter, marker, labels ----------
const GRAIN = noise(0.9, 2, 7, 256);
/** Flat paper with a fine static grain (rasterised once). */
export const Paper: React.FC<{color?: string; grain?: number; style?: React.CSSProperties}> = ({color = S.paper, grain = 0.07, style}) => (
  <div style={{position: 'absolute', inset: -400, background: color, ...style}}>
    <div style={{position: 'absolute', inset: 0, backgroundImage: GRAIN, backgroundSize: '256px 256px', opacity: grain, mixBlendMode: 'multiply'}} />
  </div>
);

/** Highlighter band that sweeps left→right behind text (flat, hard-edged, slightly slanted ends). */
export const Highlight: React.FC<{x: number; y: number; w: number; h: number; q: number; color?: string; rot?: number}> = ({x, y, w, h, q, color = S.yellow, rot = -0.6}) => {
  if (q <= 0.001) return null;
  const ww = w * q;
  return <path d={`M ${x + 6} ${y} L ${x + ww} ${y + 2} L ${x + ww - 5} ${y + h} L ${x} ${y + h - 2} Z`} fill={color} transform={`rotate(${rot} ${x} ${y + h / 2})`} />;
};

/** Red felt-marker loop that draws on (stroke ≥ 6 px, round caps). */
export const Marker: React.FC<{cx: number; cy: number; rx: number; ry: number; q: number; seed?: number; w?: number; color?: string}> = ({cx, cy, rx, ry, q, seed = 3, w = 7, color = S.red}) => {
  const d = useMemo(() => roughEllipse(cx, cy, rx, ry, seed, 0.035, 1.1), [cx, cy, rx, ry, seed]);
  if (q <= 0.002) return null;
  return <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 2" strokeDashoffset={1 - q} />;
};

/** Red marker underline / arrow stroke (any path), draws on with q. */
export const Stroke: React.FC<{d: string; q: number; w?: number; color?: string}> = ({d, q, w = 7, color = S.red}) =>
  q <= 0.002 ? null : <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 2" strokeDashoffset={1 - q} />;

/** Typed-on serif label: letters reveal left→right (like an editor keying the title), optional highlighter behind. */
export const TypeOn: React.FC<{text: string; q: number; x: number; y: number; size: number; font?: string; weight?: number; color?: string; anchor?: 'start' | 'middle'; ls?: number;
  /** optional [x, y, w, h] clip (e.g. ink copy of a light title inside a highlighter band) */
  clip?: [number, number, number, number]}> = ({
  text, q, x, y, size, font = HEAD, weight = 900, color = S.ink, anchor = 'start', ls = 0, clip,
}) => {
  const n = text.length;
  const shown = Math.round(n * clamp01(q) * 1000) / 1000;
  if (clip) {
    const id = `tc${Math.round(x)}${Math.round(y)}${text.length}`;
    if (clip[2] <= 0.5) return null;
    return (
      <g clipPath={`url(#${id})`}>
        <defs><clipPath id={id}><rect x={clip[0]} y={clip[1]} width={clip[2]} height={clip[3]} /></clipPath></defs>
        <TypeOn text={text} q={q} x={x} y={y} size={size} font={font} weight={weight} color={color} anchor={anchor} ls={ls} />
      </g>
    );
  }
  return (
    <text x={x} y={y} textAnchor={anchor} style={{fontFamily: font, fontWeight: weight, fontSize: size, letterSpacing: ls}} fill={color}>
      {text.split('').map((ch, i) => {
        const k = clamp01(shown - i);
        return <tspan key={i} opacity={k}>{ch}</tspan>;
      })}
    </text>
  );
};

/** Ease-out-expo slide with a tiny settle: returns offset from `dist` → 0 and the velocity-based lean. */
export const slide = (t: number, a: number, dur: number, dist: number) => {
  const pos = (tt: number) => dist * (1 - ae.back(tt, a, a + dur));
  const v = (pos(t) - pos(t - 1 / 30)) * 30;
  const v2 = (pos(t - 0.07) - pos(t - 0.07 - 1 / 30)) * 30;
  return {off: pos(t), lean: Math.max(-8, Math.min(8, -v * 0.004)), lag: Math.max(-8, Math.min(8, -v2 * 0.006))};
};

// ---------- word-synced caption (black bar, active word on a highlighter chip) ----------
export type CapWord = {i: number; word: string; start: number; end: number};
export type CapPage = {start: number; end: number; words: CapWord[]};
const clean = (w: string) => w.replace(/[.,;:]+(["')\]]*)$/, '$1');
export const TajukCaption: React.FC<{t: number; pages: CapPage[]; y?: number}> = ({t, pages, y: y0}) => {
  const fr = useFrame();
  const y = y0 ?? fr.pick(1560, fr.H - 196); // portrait lower third; landscape bottom band
  // newest page that has started (a page's 0.35 s hold never hides the next page)
  const pg = [...pages].reverse().find((p) => t >= p.start - 0.08 && t < p.end + 0.35) ?? null;
  if (!pg) return null;
  const nextIdx = pages.indexOf(pg) + 1;
  const next = pages[nextIdx];
  const end = next ? Math.min(pg.end + 0.35, next.start - 0.08) : pg.end + 0.35;
  if (t >= end) return null;
  const qIn = ae.out(t, pg.start - 0.08, pg.start + 0.14);
  return (
    <div style={{position: 'absolute', left: fr.pick(64, 110), right: fr.pick(64, 110), top: y, display: 'flex', justifyContent: 'center'}}>
      <div style={{background: S.ink, padding: '14px 26px 16px', transform: `translateY(${(1 - qIn) * 18}px)`, opacity: qIn,
        clipPath: `inset(0 ${(1 - ae.out(t, pg.start - 0.08, pg.start + 0.2)) * 50}% 0 ${(1 - ae.out(t, pg.start - 0.08, pg.start + 0.2)) * 50}%)`}}>
        <div style={{fontFamily: TEXT, fontWeight: 600, fontSize: 58, lineHeight: 1.15, color: S.white, whiteSpace: 'nowrap', letterSpacing: 0.2}}>
          {pg.words.map((w, i) => {
            const nx = pg.words[i + 1];
            const on = t >= w.start - 0.03 && (nx ? t < nx.start - 0.03 : true);
            return (
              <React.Fragment key={i}>
                <span style={{display: 'inline-block', padding: '0 8px', margin: '0 -2px', background: on ? S.yellow : 'transparent', color: on ? S.ink : S.white}}>{clean(w.word)}</span>
                {i < pg.words.length - 1 ? ' ' : ''}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ---------- newsprint text (justified columns via textLength) ----------
const FILLER = ('Kabar ini sampai ke meja redaksi pada pagi hari. Seorang bulan datang mengadu bahwa hari-harinya diambil orang ketika ' +
  'kota masih tidur. Para tetua berkumpul di forum, membuka gulungan kalender, lalu menghitung ulang setiap hari yang tercatat sejak musim ' +
  'semi. Bulan-bulan lain pulang dengan hitungan utuh, tetapi satu bulan pulang dengan tangan hampa. Penyelidikan dimulai dari para raja ' +
  'pertama, dari bukit-bukit tempat kota ini didirikan, dan dari catatan para pendeta yang menjaga hitungan musim dan pesta. Saksi mata ' +
  'menyebut seorang lelaki bermahkota daun yang terlihat di dekat lumbung pada malam bulan mati. Redaksi akan terus mengikuti perkara ini.').split(' ');
/** Greedy word wrap that never exceeds `chars` (so justification only ever spreads, never squeezes). */
export const newsLines = (n: number, chars: number, seed = 0, shortAt: (i: number) => boolean = () => false, words: string[] = FILLER) => {
  const W = words;
  const out: Array<{text: string; justify: boolean}> = [];
  let k = Math.floor(rnd(seed) * W.length);
  for (let i = 0; i < n; i++) {
    const short = shortAt(i);
    const lim = short ? Math.round(chars * 0.55) : chars;
    let line = W[k % W.length];
    k++;
    while ((line + ' ' + W[k % W.length]).length <= lim) { line += ' ' + W[k % W.length]; k++; }
    out.push({text: line, justify: !short && line.length >= chars - 2});
  }
  return out;
};
export const NewsColumn: React.FC<{x: number; y: number; w: number; lines: number; size?: number; lh?: number; color?: string; seed?: number; font?: string; lastShort?: boolean;
  /** body text words (defaults to the Roman-calendar filler) */
  words?: string[]}> = ({
  x, y, w, lines, size = 26, lh = 1.32, color = S.newsInk, seed = 1, font = OLD, lastShort = true, words,
}) => {
  // IM Fell English averages ≈ 0.43 em per character incl. spaces (measured on rendered columns)
  const chars = Math.floor(w / (size * 0.43));
  const ls = useMemo(() => newsLines(lines, chars, seed, (i) => lastShort && (i % 9 === 8 || i === lines - 1), words), [lines, chars, seed, lastShort, words]);
  return (
    <g style={{fontFamily: font, fontSize: size}} fill={color}>
      {ls.map((l, i) => (
        l.justify
          ? <text key={i} x={x} y={y + i * size * lh} textLength={w} lengthAdjust="spacing">{l.text}</text>
          : <text key={i} x={x} y={y + i * size * lh}>{l.text}</text>
      ))}
    </g>
  );
};

/** Deterministic torn-edge polygon for paper scraps. */
export const tornRect = (x: number, y: number, w: number, h: number, seed: number, tooth = 9) => {
  const pts: Pt[] = [];
  const edge = (ax: number, ay: number, bx: number, by: number, s0: number) => {
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(2, Math.round(len / 22));
    const nx = -(by - ay) / len, ny = (bx - ax) / len;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      const j = (rnd(s0 + i * 1.37) - 0.5) * tooth;
      pts.push([ax + (bx - ax) * k + nx * j, ay + (by - ay) * k + ny * j]);
    }
  };
  edge(x, y, x + w, y, seed);
  edge(x + w, y, x + w, y + h, seed + 50);
  edge(x + w, y + h, x, y + h, seed + 100);
  edge(x, y + h, x, y, seed + 150);
  return poly(pts);
};

// ---------- cast sheet ("karakter bisa diganti") ----------
const CAST_SHEET = ['romulus', 'senator', 'kakek', 'ibu', 'pedagang', 'pelajar'] as const;
/**
 * The same engraving rig in six castings on the look's paper, each with a name chip — shows a buyer that every character
 * is a TajukLook (swap the object, the poses stay). Portrait: 3 × 2 grid under a red band; landscape: one row of six.
 * Pass `cast` (≤ 6 TajukLook) to show your own episode's castings. Render it as a still (frame 0 is idle-free).
 */
export const TajukCastSheet: React.FC<{cast?: TajukLook[]; title?: string; sub?: string}> = ({
  cast, title = 'Para pemeran', sub = 'Satu rig gravir · ganti TajukLook, pose tetap',
}) => {
  const {t} = useTime();
  const fr = useFrame();
  useTajukFonts();
  const items = useMemo(() => (cast ?? CAST_SHEET.map((k) => TAJUK_CAST[k])).slice(0, 6), [cast]);
  const band = fr.pick(300, 220);
  return (
    <div style={{position: 'absolute', inset: 0, overflow: 'hidden'}}>
      <Paper />
      <svg width={fr.W} height={fr.H} viewBox={`0 0 ${fr.W} ${fr.H}`} style={{position: 'absolute', left: 0, top: 0}}>
        <rect x={0} y={0} width={fr.W} height={band} fill={S.red} />
        <text x={fr.pick(64, 110)} y={fr.pick(150, 112)} style={{fontFamily: HEAD, fontWeight: 900, fontSize: fr.pick(92, 84)}} fill={S.white}>{title}</text>
        <text x={fr.pick(66, 112)} y={fr.pick(226, 172)} style={{fontFamily: TEXT, fontWeight: 600, fontSize: 36}} fill={S.white}>{sub}</text>
        {items.map((lk, i) => {
          const col = fr.wide ? i : i % 3, row = fr.wide ? 0 : Math.floor(i / 3);
          const cx = fr.wide ? 180 + col * 312 : 190 + col * 350;
          const gy = fr.wide ? 922 : 1060 + row * 760;
          const s = fr.pick(0.62, 0.56);
          return (
            <g key={`${lk.name}${i}`}>
              <rect x={cx - 150} y={gy - 6} width={300} height={8} fill={S.paperDeep} />
              <ellipse cx={cx} cy={gy} rx={96} ry={11} fill={S.ink} opacity={0.12} />
              <Engraved id={`cs${i}`} look={lk} t={t + i} x={cx} y={gy} s={s} seed={i + 1} idle={0} pose={{armL: [10, -6], armR: [14, -34]}} />
              <rect x={cx - 140} y={gy + 22} width={280} height={52} fill={S.ink} />
              <text x={cx} y={gy + 58} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 600, fontSize: 30}} fill={S.white}>{lk.name}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
