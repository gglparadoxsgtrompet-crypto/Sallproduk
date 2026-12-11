import React, {useEffect, useState} from 'react';
import {continueRender, delayRender} from 'remotion';
import {CaptionPage} from '../../components/WordCaptions';
import {display, pageAt, rnd, spline, useFrame} from '../shared';
import {ae, lerp, wiggle} from '../motion';

// BATIN kit — the psychology-drawing explainer genre (confident ink on cream paper + flat colour fills).
// Everything here is a pure function of time. Lines DRAW ON (dash reveal) front-to-back, then a hard-edged
// diagonal WIPE lays the flat colour (with a hard shade band) under the ink. Characters are one rig (`Person`)
// driven by a `BatinLook` (what they look like) and a `BatinPose` (what they do) — any casting animates the same.

export type Pt = [number, number];

export const BNK = {
  paper: '#F2EADB', paperLite: '#FBF6EC', stain: '#ECE2D0', shadow: '#E0D2BA', wall: '#EDE3D2',
  ink: '#1F1A17', accent: '#CF4A2F',
  teal: '#4F9A92', mustard: '#E1A43B', terra: '#C95B3E', plum: '#7D5C8F', navy: '#3E5779', olive: '#8C9B4C',
  sky: '#8DB9D5', rose: '#DB8E8A', white: '#F8F4EA', leaf: '#6F9142', sand: '#E3C58C', brown: '#8A5A3B', grey: '#A39D94',
  stone: '#D8CDB8', hill: '#A9B866', red: '#B8432F',
};
export const SKIN = {light: '#F2CDAA', medium: '#DDA67E', tan: '#BF845B', deep: '#8E5C3D'};
export const HAIR = {black: '#2A2421', brown: '#5B3B28', auburn: '#8E4A2C', grey: '#B5AFA6', white: '#E3DED5'};
export const HEAD = "'Btn Head', sans-serif";
export const HAND = "'Btn Hand', cursive";
export const TEXT = "'Btn Text', sans-serif";

const FONTS = ["400 80px 'Btn Head'", "700 60px 'Btn Hand'", "800 60px 'Btn Text'"];
export const useBatinFonts = () => {
  const [handle] = useState(() => delayRender('batin fonts'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all(FONTS.map((f) => document.fonts.load(f))).then(() => setReady(true)).catch(() => setReady(true));
  }, []);
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);
  return ready;
};

// ---------- small math ----------
export const cl = (x: number) => Math.max(0, Math.min(1, x));
export const seg = (q: number, a: number, b: number) => cl((q - a) / (b - a));
export const shade = (hex: string, k = 0.8) => {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (v: number, kk: number) => Math.round(Math.max(0, Math.min(255, v * kk))).toString(16).padStart(2, '0');
  return `#${f(r, k)}${f(g, k * 0.98)}${f(b, k * 0.96)}`;
};
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const len = (a: Pt) => Math.hypot(a[0], a[1]) || 1;
const nrm = (a: Pt): Pt => mul(a, 1 / len(a));
const perp = (a: Pt): Pt => [-a[1], a[0]];
export const closed = (pts: Pt[]) => spline(pts, true) + ' Z';
export const open = (pts: Pt[]) => spline(pts, false);
export const ellPts = (cx: number, cy: number, rx: number, ry: number, n = 20, a0 = 0, a1 = Math.PI * 2): Pt[] =>
  Array.from({length: n}, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / (a1 - a0 >= Math.PI * 2 - 1e-6 ? n : n - 1);
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as Pt;
  });
export const ellD = (cx: number, cy: number, rx: number, ry: number) =>
  `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;

// ---------- ink ----------
/** One ink stroke that draws on from 0 → 1 (dash reveal with round caps = a pen tip). */
export const Ink: React.FC<{d: string; q: number; w?: number; c?: string}> = ({d, q, w = 4.5, c = BNK.ink}) => {
  if (q <= 0.002) return null;
  const full = q >= 0.999;
  return (
    <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"
      pathLength={1} strokeDasharray={full ? undefined : '1 2'} strokeDashoffset={full ? undefined : 1 - q} />
  );
};

/** Hard-edged diagonal wipe as a clipPath (fill appears behind the moving edge; no blur, no fade). */
export const WipeClip: React.FC<{id: string; q: number; x0: number; x1: number; y0: number; y1: number; slope?: number}> = ({id, q, x0, x1, y0, y1, slope = 0.32}) => {
  const span = (x1 - x0) * slope;
  const y = lerp(y0 - span, y1 + span, q);
  return (
    <clipPath id={id}>
      <polygon points={`${x0 - 50},${y0 - 2000} ${x1 + 50},${y0 - 2000} ${x1 + 50},${y - span} ${x0 - 50},${y + span}`} />
    </clipPath>
  );
};

/** A drawable shape part: paper occluder → flat colour (+ hard shade band) inside the wipe → ink outline → detail lines. */
export type Part = {
  k: string; d: string; fill?: string; shade?: boolean; lw?: number; ord: number; lines?: string[]; lineW?: number;
  extra?: React.ReactNode; tf?: string; noOutline?: boolean; dots?: Pt[]; dotR?: number; inkFill?: boolean;
};

export const renderParts = (parts: Part[], o: {uid: string; draw: number; fill: number; paper: string; maxOrd: number; sd?: Pt; wipeId?: string}) => {
  const {uid, draw, fill, paper, maxOrd} = o;
  const sd = o.sd ?? [9, 6];
  const span = 0.7 / (maxOrd + 1);
  const defs: React.ReactNode[] = [];
  const body = parts.map((p) => {
    const a = p.ord * span;
    const q = seg(draw, a, a + 0.3);
    const ql = seg(draw, a + 0.12, a + 0.4);
    if (q <= 0 && fill <= 0) return null;
    const cid = `${uid}-${p.k}`;
    if (p.fill && p.shade && fill > 0) defs.push(<clipPath key={cid} id={cid}><path d={p.d} /></clipPath>);
    const colour = p.fill && fill > 0 ? (
      p.shade ? (
        <g clipPath={`url(#${cid})`}>
          <path d={p.d} fill={shade(p.fill, 0.8)} />
          <path d={p.d} fill={p.fill} transform={`translate(${-sd[0]} ${-sd[1]})`} />
          {p.extra}
        </g>
      ) : <path d={p.d} fill={p.fill} />
    ) : null;
    return (
      <g key={p.k} transform={p.tf}>
        {p.fill && !p.inkFill && <path d={p.d} fill={paper} opacity={cl(q * 4)} />}
        {colour && (fill >= 1 ? colour : <g clipPath={`url(#${o.wipeId ?? uid + '-wipe'})`}>{colour}</g>)}
        {p.inkFill && q > 0 && <path d={p.d} fill={p.fill ?? BNK.ink} opacity={cl(q * 3)} />}
        {!p.noOutline && <Ink d={p.d} q={q} w={p.lw ?? 4.5} />}
        {p.lines?.map((d, i) => <Ink key={i} d={d} q={ql} w={p.lineW ?? (p.lw ?? 4.5) * 0.7} />)}
        {p.dots?.map(([x, y], i) => ql > 0.3 && <circle key={`d${i}`} cx={x} cy={y} r={p.dotR ?? 4} fill={BNK.ink} />)}
      </g>
    );
  });
  return {defs, body};
};

// =====================================================================================================
// CHARACTER RIG
// =====================================================================================================
export type BatinMood = 'neutral' | 'smile' | 'grin' | 'worried' | 'shock' | 'think' | 'smug' | 'proud' | 'hmm' | 'sleep' | 'calm';
export type HairStyle = 'short' | 'side' | 'curly' | 'long' | 'bun' | 'bald';
export type Outfit = 'kaos' | 'kemeja' | 'batik' | 'jaket' | 'toga' | 'gamis' | 'blus';
export type Bottom = 'celana' | 'pendek' | 'rok' | 'none';
export type Headwear = 'none' | 'hijab' | 'peci' | 'topi' | 'laurel' | 'cloche' | 'bowler';
export type PropKind = 'none' | 'phone' | 'book' | 'mug' | 'staff' | 'scroll' | 'tray' | 'notebook' | 'pen';
export type HandShape = 'open' | 'fist' | 'point' | 'hold' | 'palm';

/** Everything visual about a character. Change a casting = change this object only. */
export type BatinLook = {
  name: string;
  body: 'm' | 'f';
  build: 'slim' | 'avg' | 'broad' | 'round';
  height?: number;
  age?: 'young' | 'adult' | 'old';
  skin: string;
  hair: {style: HairStyle; color: string};
  face?: {glasses?: boolean; beard?: 'none' | 'full' | 'mustache'; lines?: boolean; jaw?: 'oval' | 'square'; lashes?: boolean; brows?: number};
  outfit: {top: Outfit; color: string; accent?: string; sleeves?: 'short' | 'long'; apron?: string; bow?: string};
  bottom: {type: Bottom; color: string};
  shoes: {color: string; sandal?: boolean};
  headwear?: {type: Headwear; color?: string};
  prop?: {kind: PropKind; color?: string; hand?: 'L' | 'R'};
};

/** What the character does (local coords: feet centre = 0,0, up = −y). L = the arm on screen-left. */
export type BatinPose = {
  hands?: {L?: Pt; R?: Pt};
  shapes?: {L?: HandShape; R?: HandShape};
  bend?: {L?: 1 | -1 | 'down'; R?: 1 | -1 | 'down'};
  lean?: number;
  tilt?: number;
  turn?: number;
  look?: Pt;
  mood?: BatinMood;
};

export const BATIN_CAST: Record<string, BatinLook> = {
  raka: {
    name: 'Raka', body: 'm', build: 'avg', skin: SKIN.medium, hair: {style: 'side', color: HAIR.black},
    face: {jaw: 'square'}, outfit: {top: 'kemeja', color: BNK.teal, sleeves: 'short'}, bottom: {type: 'celana', color: BNK.navy},
    shoes: {color: '#F1ECE2'},
  },
  sari: {
    name: 'Sari', body: 'f', build: 'slim', height: 0.96, skin: SKIN.light, hair: {style: 'short', color: HAIR.black},
    face: {lashes: true, glasses: true}, outfit: {top: 'gamis', color: BNK.olive, sleeves: 'long'}, bottom: {type: 'none', color: BNK.olive},
    shoes: {color: BNK.brown}, headwear: {type: 'hijab', color: BNK.terra}, prop: {kind: 'book', color: BNK.mustard, hand: 'R'},
  },
  pakHarjo: {
    name: 'Pak Harjo', body: 'm', build: 'round', height: 0.95, age: 'old', skin: SKIN.tan, hair: {style: 'short', color: HAIR.grey},
    face: {beard: 'mustache', lines: true, glasses: false}, outfit: {top: 'batik', color: BNK.brown, accent: BNK.sand, sleeves: 'long'},
    bottom: {type: 'celana', color: '#4A443F'}, shoes: {color: BNK.ink, sandal: false}, headwear: {type: 'peci', color: '#2A2421'},
    prop: {kind: 'mug', color: BNK.white, hand: 'R'},
  },
  dimas: {
    name: 'Dimas', body: 'm', build: 'slim', height: 0.92, age: 'young', skin: SKIN.deep, hair: {style: 'curly', color: HAIR.black},
    outfit: {top: 'kaos', color: BNK.mustard, sleeves: 'short'}, bottom: {type: 'pendek', color: BNK.navy},
    shoes: {color: BNK.accent}, headwear: {type: 'topi', color: BNK.red}, prop: {kind: 'phone', hand: 'R'},
  },
  wulan: {
    name: 'Bu Wulan', body: 'f', build: 'avg', skin: SKIN.medium, hair: {style: 'bun', color: HAIR.brown},
    face: {lashes: true, glasses: true}, outfit: {top: 'jaket', color: BNK.plum, accent: BNK.white, sleeves: 'long'},
    bottom: {type: 'rok', color: BNK.navy}, shoes: {color: BNK.ink},
  },
  nadia: {
    name: 'Nadia', body: 'f', build: 'slim', skin: SKIN.light, hair: {style: 'long', color: HAIR.auburn},
    face: {lashes: true}, outfit: {top: 'blus', color: BNK.sky, sleeves: 'short'}, bottom: {type: 'celana', color: '#5B6B86'},
    shoes: {color: BNK.white},
  },
  romulus: {
    name: 'Romulus', body: 'm', build: 'broad', height: 1.04, skin: SKIN.tan, hair: {style: 'curly', color: HAIR.brown},
    face: {beard: 'full', jaw: 'square', brows: 1}, outfit: {top: 'toga', color: BNK.white, accent: BNK.red, sleeves: 'short'},
    bottom: {type: 'rok', color: BNK.white}, shoes: {color: BNK.brown, sandal: true}, headwear: {type: 'laurel', color: BNK.leaf},
    prop: {kind: 'staff', color: BNK.brown, hand: 'R'},
  },
  // --- BATIN episode cast (Zeigarnik): a sleepless student + a 1920s Berlin café ---
  bima: {
    name: 'Bima', body: 'm', build: 'slim', age: 'young', skin: SKIN.medium, hair: {style: 'side', color: HAIR.black},
    outfit: {top: 'kaos', color: BNK.sky, sleeves: 'short'}, bottom: {type: 'celana', color: BNK.navy}, shoes: {color: BNK.white, sandal: true},
  },
  bluma: {
    name: 'Bluma', body: 'f', build: 'slim', height: 0.95, age: 'young', skin: SKIN.light, hair: {style: 'short', color: HAIR.brown},
    face: {lashes: true}, outfit: {top: 'jaket', color: BNK.navy, accent: BNK.white, sleeves: 'long'}, bottom: {type: 'rok', color: '#4A443F'},
    shoes: {color: BNK.ink}, headwear: {type: 'cloche', color: BNK.plum}, prop: {kind: 'notebook', color: BNK.white, hand: 'R'},
  },
  pelayan: {
    name: 'Pelayan', body: 'm', build: 'avg', height: 1.02, skin: SKIN.light, hair: {style: 'side', color: HAIR.brown},
    face: {beard: 'mustache', jaw: 'square'}, outfit: {top: 'kemeja', color: BNK.white, sleeves: 'long', apron: '#3A3D46', bow: BNK.ink},
    bottom: {type: 'celana', color: '#2E2A27'}, shoes: {color: BNK.ink}, prop: {kind: 'tray', hand: 'R'},
  },
  herr: {
    name: 'Herr Otto', body: 'm', build: 'round', age: 'old', skin: SKIN.light, hair: {style: 'short', color: HAIR.grey},
    face: {beard: 'mustache', lines: true}, outfit: {top: 'jaket', color: BNK.brown, accent: BNK.white, sleeves: 'long'},
    bottom: {type: 'celana', color: '#4A443F'}, shoes: {color: BNK.ink}, headwear: {type: 'bowler', color: '#2E2A27'},
  },
  frau: {
    name: 'Frau Lene', body: 'f', build: 'avg', skin: SKIN.light, hair: {style: 'short', color: HAIR.black},
    face: {lashes: true}, outfit: {top: 'blus', color: BNK.rose, sleeves: 'long'}, bottom: {type: 'rok', color: BNK.teal},
    shoes: {color: BNK.brown}, headwear: {type: 'cloche', color: BNK.teal},
  },
  kurt: {
    name: 'Kurt', body: 'm', build: 'avg', age: 'young', skin: SKIN.light, hair: {style: 'short', color: HAIR.auburn},
    face: {glasses: true}, outfit: {top: 'kemeja', color: BNK.sand, sleeves: 'long'}, bottom: {type: 'celana', color: '#5B6B86'},
    shoes: {color: BNK.brown},
  },
};

const dims = (L: BatinLook) => {
  const h = L.height ?? 1;
  const f = L.body === 'f';
  const b = {slim: -6, avg: 0, broad: 10, round: 6}[L.build];
  const belly = L.build === 'round' ? 20 : 0;
  const old = L.age === 'old';
  const hx = old ? 6 : 0;
  return {
    h, f, old,
    rx: f ? 47 : 50, ry: 60,
    hcy: -650 * h + (old ? 10 : 0), hx,
    nw: f ? 13 : 15,
    shY: -566 * h, shX: (f ? 60 : 70) + b,
    waistY: -430 * h, waistX: (f ? 44 : 52) + b * 0.4 + belly,
    hipY: -350 * h, hipX: (f ? 60 : 56) + b * 0.3 + belly * 0.6,
    crotchY: -312 * h, kneeY: -172 * h, ankleY: -26,
    legX: f ? 27 : 29, footX: f ? 30 : 34,
    armU: 126 * h, armF: 116 * h,
    wU: (f ? 16.5 : 19) + b * 0.35 + belly * 0.15, wE: (f ? 12.5 : 14) + b * 0.25, wW: f ? 9.5 : 10.5,
  };
};
type Dims = ReturnType<typeof dims>;

/** Default hanging hand positions (so a pose may leave hands out). */
export const restHand = (L: BatinLook, side: 'L' | 'R'): Pt => {
  const D = dims(L);
  const s = side === 'L' ? -1 : 1;
  // a relaxed hanging arm: (beyond reach → IK straightens it) just outside the hip, no elbow kink
  return [s * (D.shX - 2), D.shY + D.armU + D.armF + 12];
};
/** Shoulder joint (for scenes that aim hands). */
export const shoulderOf = (L: BatinLook, side: 'L' | 'R'): Pt => {
  const D = dims(L);
  return [(side === 'L' ? -1 : 1) * (D.shX - 12), D.shY + 16];
};
/** Head centre (local, before tilt) — for bubbles and labels. */
export const headOf = (L: BatinLook): Pt => {
  const D = dims(L);
  return [D.hx, D.hcy];
};

const ik = (J: Pt, T: Pt, a: number, b: number, side: -1 | 1, bend?: 1 | -1 | 'down') => {
  const v = sub(T, J);
  const d = Math.max(Math.abs(a - b) + 2, Math.min(a + b - 0.4, len(v)));
  const base = Math.atan2(v[1], v[0]);
  const A = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))));
  const e1: Pt = add(J, [Math.cos(base + A) * a, Math.sin(base + A) * a]);
  const e2: Pt = add(J, [Math.cos(base - A) * a, Math.sin(base - A) * a]);
  let E = bend === 'down' ? (e1[1] > e2[1] ? e1 : e2) : bend === 1 ? e1 : bend === -1 ? e2 : side * e1[0] > side * e2[0] ? e1 : e2;
  if (!bend && Math.abs(e1[0] - e2[0]) < 4) E = e1[1] > e2[1] ? e1 : e2;
  const W: Pt = add(J, mul(nrm(v), d));
  return {E, W};
};

const limbPts = (J: Pt, E: Pt, W: Pt, w1: number, w2: number, w3: number, capEnd = true): Pt[] => {
  const d1 = nrm(sub(E, J)), d2 = nrm(sub(W, E));
  const n1 = perp(d1), n2 = perp(d2), nE = nrm(add(n1, n2));
  const pts: Pt[] = [add(J, mul(n1, w1)), add(E, mul(nE, w2)), add(W, mul(n2, w3))];
  if (capEnd) pts.push(add(W, mul(d2, w3 * 0.8)));
  pts.push(sub(W, mul(n2, w3)), sub(E, mul(nE, w2)), sub(J, mul(n1, w1)), sub(J, mul(d1, w1 * 0.7)));
  return pts;
};
const along = (J: Pt, E: Pt, W: Pt, f: number): {P: Pt; seg: 0 | 1; u: number} => {
  const l1 = len(sub(E, J)), l2 = len(sub(W, E));
  const s = f * (l1 + l2);
  if (s <= l1) return {P: add(J, mul(sub(E, J), s / l1)), seg: 0, u: s / l1};
  return {P: add(E, mul(sub(W, E), (s - l1) / l2)), seg: 1, u: (s - l1) / l2};
};

/** Hand outline in hand space: wrist at 0,0, fingers toward +y, thumb toward +x·th. */
const handPaths = (shape: HandShape, th: number) => {
  const T = (x: number) => x * th;
  if (shape === 'point')
    return {
      d: `M ${T(-11)} 0 C ${T(-15)} 10 ${T(-15)} 24 ${T(-10)} 32 C ${T(-6)} 36 ${T(4)} 36 ${T(9)} 31 C ${T(14)} 24 ${T(14)} 8 ${T(10)} 0 Z`,
      extra: `M ${T(-6)} 30 C ${T(-7)} 42 ${T(-6)} 54 ${T(-2)} 60 C ${T(1)} 62 ${T(4)} 58 ${T(3)} 52 L ${T(2)} 31`,
      lines: [`M ${T(10)} 12 C ${T(17)} 14 ${T(18)} 22 ${T(12)} 25`],
    };
  if (shape === 'fist' || shape === 'hold')
    return {
      d: `M ${T(-11)} 0 C ${T(-16)} 10 ${T(-16)} 26 ${T(-9)} 33 C ${T(-3)} 37 ${T(7)} 37 ${T(11)} 31 C ${T(15)} 24 ${T(14)} 8 ${T(10)} 0 Z`,
      extra: '',
      lines: [`M ${T(-9)} 22 C ${T(-3)} 26 ${T(4)} 26 ${T(9)} 21`, `M ${T(10)} 9 C ${T(16)} 13 ${T(15)} 21 ${T(8)} 22`],
    };
  if (shape === 'palm')
    return {
      d: `M ${T(-12)} 0 C ${T(-18)} 14 ${T(-17)} 34 ${T(-12)} 46 C ${T(-8)} 54 ${T(6)} 54 ${T(10)} 45 C ${T(14)} 34 ${T(14)} 16 ${T(11)} 0 Z`,
      extra: `M ${T(11)} 8 C ${T(22)} 10 ${T(28)} 18 ${T(24)} 24 C ${T(20)} 26 ${T(14)} 22 ${T(12)} 20`,
      lines: [`M ${T(-6)} 34 L ${T(-6)} 47`, `M ${T(1)} 35 L ${T(1)} 49`, `M ${T(7)} 34 L ${T(7)} 45`],
    };
  return {
    d: `M ${T(-11)} 0 C ${T(-15)} 12 ${T(-15)} 28 ${T(-11)} 40 C ${T(-8)} 47 ${T(5)} 47 ${T(9)} 40 C ${T(13)} 28 ${T(13)} 12 ${T(10)} 0 Z`,
    extra: `M ${T(10)} 9 C ${T(19)} 13 ${T(21)} 22 ${T(16)} 27 C ${T(13)} 29 ${T(10)} 26 ${T(10)} 24`,
    lines: [`M ${T(-4)} 32 L ${T(-4)} 42`, `M ${T(3)} 32 L ${T(3)} 42`],
  };
};

const blinkAt = (t: number, seed: number) => {
  let c = 0;
  for (let k = 0; k < 12; k++) {
    const bt = 0.7 + k * 2.6 + (rnd(seed * 13.1 + k) - 0.5) * 1.5;
    const d = t - bt;
    if (d >= 0 && d < 0.13) c = Math.max(c, Math.sin((d / 0.13) * Math.PI));
  }
  return c;
};

const HAIR_FRONT: Record<HairStyle, Pt[] | null> = {
  short: [[-1.04, 0.02], [-1.1, -0.45], [-0.86, -0.93], [-0.35, -1.16], [0.25, -1.17], [0.78, -0.98], [1.08, -0.55], [1.04, 0.02], [0.95, -0.3], [0.68, -0.55], [0.3, -0.6], [-0.08, -0.52], [-0.48, -0.63], [-0.85, -0.42], [-0.97, -0.14]],
  side: [[-1.05, 0.05], [-1.12, -0.5], [-0.9, -0.98], [-0.3, -1.2], [0.4, -1.18], [0.9, -0.92], [1.1, -0.45], [1.04, 0.05], [0.95, -0.32], [0.62, -0.56], [0.12, -0.62], [-0.42, -0.72], [-0.8, -0.58], [-0.98, -0.22]],
  curly: null,
  long: [[-1.06, 0.3], [-1.12, -0.42], [-0.86, -0.96], [-0.3, -1.18], [0.3, -1.18], [0.86, -0.96], [1.12, -0.42], [1.06, 0.3], [0.9, 0.05], [0.78, -0.48], [0.42, -0.8], [0.06, -0.92], [-0.42, -0.8], [-0.78, -0.48], [-0.9, 0.05]],
  bun: [[-1.03, -0.05], [-1.06, -0.52], [-0.8, -0.96], [-0.3, -1.14], [0.3, -1.14], [0.8, -0.96], [1.06, -0.52], [1.03, -0.05], [0.92, -0.42], [0.55, -0.7], [0.08, -0.78], [-0.48, -0.7], [-0.9, -0.42]],
  bald: null,
};
const curlyPts = (): Pt[] => {
  const pts: Pt[] = [];
  for (let i = 0; i <= 18; i++) {
    const a = Math.PI * (0.95 + (1.1 * i) / 18);
    const r = i % 2 ? 1.08 : 1.2;
    pts.push([Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.0 - 0.06]);
  }
  for (let i = 0; i <= 8; i++) {
    const x = 0.95 - (1.9 * i) / 8;
    pts.push([x, -0.5 + (i % 2 ? 0.1 : -0.04) + Math.abs(x) * 0.25]);
  }
  return pts;
};
const CURLY = curlyPts();

/** Idle body motion (breathing + sway) — shared by the rig and by scene helpers that attach props to hands. */
export const idleOf = (t: number, seed: number, lean = 0, idle = 1) => ({
  breathe: 1 + 0.011 * idle * Math.sin((2 * Math.PI * t) / 3.3 + seed),
  sway: lean + idle * wiggle(t, 0.22, 0.7, seed),
});

export type PersonProps = {
  look: BatinLook; pose?: BatinPose; t: number; x: number; y: number; s?: number; flip?: boolean;
  draw?: number; fill?: number; uid: string; seed?: number; paper?: string; shadow?: boolean; idle?: number;
};

export const Person: React.FC<PersonProps> = ({look: L, pose = {}, t, x, y, s = 1, flip = false, draw = 1, fill = 1, uid, seed = 1, paper = BNK.paper, shadow = true, idle = 1}) => {
  const D = dims(L);
  const {rx, ry, hcy, nw, shY, shX, waistY, waistX, hipY, hipX, crotchY, kneeY, ankleY} = D;
  const hx = D.hx;
  const mood = pose.mood ?? 'neutral';
  const turn = pose.turn ?? 0;
  const look = pose.look ?? [0, 0];
  const {breathe, sway} = idleOf(t, seed, pose.lean ?? 0, idle);
  const tilt = (pose.tilt ?? 0) + idle * wiggle(t - 0.12, 0.22, 1.3, seed + 2);
  const blink = blinkAt(t, seed);
  const skin = L.skin, hairC = L.hair.color;
  const out = L.outfit, bot = L.bottom;
  const hw = L.headwear?.type ?? 'none';
  const face = L.face ?? {};
  const parts: Part[] = [];
  const P = (p: Part) => parts.push(p);
  const U = (pts: Pt[], sx = 1, sy = 1, ox = 0, oy = 0): Pt[] => pts.map(([a, b]) => [hx + ox + a * rx * sx, hcy + oy + b * ry * sy]);
  const headTf = `rotate(${tilt} ${hx * 0.5} ${hcy + ry * 0.95})`;

  // ---- back layers ----
  if (out.top === 'toga' && out.accent)
    P({k: 'cloakB', ord: 12, fill: out.accent, shade: true, d: closed([[-shX - 4, shY + 26], [-shX + 20, shY + 14], [shX - 20, shY + 14], [shX + 4, shY + 26], [shX + 40, kneeY + 10], [shX + 18, kneeY + 54], [-shX - 18, kneeY + 54], [-shX - 40, kneeY + 10]]),
      lines: [open([[shX + 12, shY + 80], [shX + 26, kneeY + 30]]), open([[-shX - 12, shY + 80], [-shX - 26, kneeY + 30]])]});
  if (hw !== 'hijab' && L.hair.style === 'long')
    P({k: 'hairB', ord: 12, tf: headTf, fill: hairC, shade: true, d: closed(U([[-1.14, -0.55], [-1.28, 0.4], [-1.32, 1.3], [-1.18, 1.95], [-0.5, 2.0], [0.5, 2.0], [1.18, 1.95], [1.32, 1.3], [1.28, 0.4], [1.14, -0.55], [0.7, -1.06], [0, -1.2], [-0.7, -1.06]])),
      lines: [open(U([[-1.0, 0.6], [-1.1, 1.5]])), open(U([[1.0, 0.6], [1.1, 1.5]]))]});
  if (hw !== 'hijab' && L.hair.style === 'bun')
    P({k: 'bun', ord: 12, tf: headTf, fill: hairC, shade: true, d: closed(ellPts(hx + rx * 0.05, hcy - ry * 1.18, rx * 0.46, ry * 0.36, 16)), lines: [open(U([[-0.2, -1.3], [0.05, -1.05], [0.3, -1.3]]))]});

  // ---- legs / bottoms ----
  const kx = D.legX + 2, ax = D.footX;
  const skirtHem = bot.type === 'rok' ? (out.top === 'toga' ? kneeY - 18 : kneeY + 60) : 0;
  const showSkinLegs = bot.type === 'pendek' || bot.type === 'rok';
  if (showSkinLegs && out.top !== 'gamis') {
    const top = bot.type === 'pendek' ? kneeY - 50 : skirtHem - 30;
    [-1, 1].forEach((sd) => P({k: `legS${sd}`, ord: 10, fill: skin, shade: true,
      d: closed(limbPts([sd * (kx - 2), top], [sd * kx, kneeY + 20], [sd * ax, ankleY - 8], 20, 15, 11.5, false))}));
  }
  if (bot.type === 'celana' || bot.type === 'pendek') {
    const short = bot.type === 'pendek';
    const hemY = short ? kneeY - 34 : ankleY - 6;
    const kL = short ? [-kx - 21, hemY] : [-kx - 19, kneeY];
    const pts: Pt[] = [[-hipX + 2, hipY - 6], [-hipX - 2, hipY + 40], kL as Pt];
    if (!short) pts.push([-ax - 15, hemY], [-ax + 14, hemY], [-kx + 16, kneeY]); else pts.push([-kx + 17, hemY]);
    pts.push([-7, crotchY + 8], [0, crotchY], [7, crotchY + 8]);
    if (!short) pts.push([kx - 16, kneeY], [ax - 14, hemY], [ax + 15, hemY]); else pts.push([kx - 17, hemY]);
    pts.push(short ? [kx + 21, hemY] : [kx + 19, kneeY], [hipX + 2, hipY + 40], [hipX - 2, hipY - 6]);
    P({k: 'pants', ord: 9, fill: bot.color, shade: true, d: closed(pts),
      lines: [open([[-kx + 4, kneeY - 6], [-kx - 8, kneeY + 6]]), open([[kx + 2, kneeY - 10], [kx - 10, kneeY + 2]]), open([[0, hipY - 2], [0, crotchY - 4]])]});
  }
  // shoes
  [-1, 1].forEach((sd) => {
    const fx = sd * (ax + 3);
    if (L.shoes.sandal) {
      P({k: `foot${sd}`, ord: 11, fill: skin, shade: false, d: closed([[fx - 13, ankleY - 10], [fx + 13, ankleY - 10], [fx + sd * 10 + 12, -8], [fx + sd * 8 + 10, 2], [fx - 14 + sd * 4, 2], [fx - 17, -10]]),
        lines: [open([[fx - 14, -12], [fx + 16 + sd * 6, -12]]), open([[fx - 12, ankleY - 4], [fx + 12, ankleY - 4]])], lineW: 4.5});
      P({k: `sole${sd}`, ord: 11, fill: L.shoes.color, d: closed([[fx - 18, -2], [fx + 20 + sd * 6, -2], [fx + 20 + sd * 6, 4], [fx - 18, 4]]), lw: 3.5});
    } else {
      P({k: `shoe${sd}`, ord: 11, fill: L.shoes.color, shade: true, d: closed([[fx - 15, ankleY - 4], [fx + 15, ankleY - 4], [fx + 20 + sd * 8, -10], [fx + 16 + sd * 8, 2], [fx - 16 + sd * 2, 2], [fx - 21, -10]]),
        lines: [open([[fx - 18, -6], [fx + 20 + sd * 8, -6]])]});
    }
  });
  // skirts / dress
  if (bot.type === 'rok' && out.top !== 'gamis') {
    const ext = out.top === 'toga' ? 18 : 30;
    P({k: 'skirt', ord: 9, fill: bot.color, shade: true, d: closed([[-waistX - 2, waistY], [-hipX - 6, hipY + 26], [-hipX - ext, skirtHem], [0, skirtHem + 8], [hipX + ext, skirtHem], [hipX + 6, hipY + 26], [waistX + 2, waistY]]),
      lines: [open([[-20, hipY + 30], [-30, skirtHem - 6]]), open([[22, hipY + 40], [28, skirtHem - 4]])]});
  }
  if (out.top === 'gamis')
    P({k: 'dress', ord: 9, fill: out.color, shade: true, d: closed([[-waistX - 2, waistY - 10], [-hipX - 8, hipY + 30], [-hipX - 34, ankleY - 24], [0, ankleY - 14], [hipX + 34, ankleY - 24], [hipX + 8, hipY + 30], [waistX + 2, waistY - 10]]),
      lines: [open([[-24, hipY + 30], [-40, ankleY - 40]]), open([[20, hipY + 60], [30, ankleY - 36]]), open([[-4, hipY + 90], [-6, ankleY - 30]])]});

  // ---- neck + torso ----
  if (hw !== 'hijab')
    P({k: 'neck', ord: 7, fill: skin, shade: true, d: `M ${-nw + hx * 0.5} ${hcy + ry * 0.55} L ${nw + hx * 0.5} ${hcy + ry * 0.55} L ${nw + 3} ${shY + 4} L ${-nw - 3} ${shY + 4} Z`});
  const hemY = out.top === 'gamis' ? waistY - 4 : out.top === 'jaket' ? hipY + 30 : out.top === 'toga' ? hipY + 18 : hipY + 20;
  const hemX = out.top === 'blus' ? hipX + 6 : hipX + (out.top === 'jaket' ? 6 : 2);
  const torsoPts: Pt[] = [
    [-nw - 4, shY - 7], [-shX + 18, shY - 1], [-shX, shY + 20], [-shX + 2, shY + 72],
    ...(D.f && out.top !== 'gamis' ? [[-shX + 6, shY + 100] as Pt] : []),
    [-waistX, waistY], [-hemX, hemY - 8], [-hemX + 4, hemY], [0, hemY + 4], [hemX - 4, hemY], [hemX, hemY - 8], [waistX, waistY],
    ...(D.f && out.top !== 'gamis' ? [[shX - 6, shY + 100] as Pt] : []),
    [shX - 2, shY + 72], [shX, shY + 20], [shX - 18, shY - 1], [nw + 4, shY - 7],
  ];
  const torsoD = closed(torsoPts);
  const batik = out.top === 'batik' && out.accent ? (
    <g>
      {Array.from({length: 7}).map((_, r) => Array.from({length: 6}).map((__, c) => {
        const px = -shX + 6 + c * 28 + (r % 2) * 14, py = shY + 16 + r * 32;
        return <path key={`${r}-${c}`} d={`M ${px} ${py - 8} L ${px + 7} ${py} L ${px} ${py + 8} L ${px - 7} ${py} Z`} fill={out.accent} />;
      }))}
    </g>
  ) : null;
  const torsoLines: string[] = [];
  if (out.top === 'kaos' || out.top === 'blus') torsoLines.push(open([[-nw - 6, shY - 6], [0, shY + (out.top === 'blus' ? 22 : 14)], [nw + 6, shY - 6]]));
  if (out.top === 'kemeja' || out.top === 'batik') torsoLines.push(open([[0, shY + 26], [0, hemY]]));
  torsoLines.push(open([[-waistX + 10, waistY - 10], [-waistX + 26, waistY + 6]]), open([[waistX - 8, waistY + 8], [waistX - 26, waistY + 20]]));
  if (out.top === 'kaos') torsoLines.push(open([[-hemX + 8, hemY - 12], [hemX - 8, hemY - 12]]));
  P({k: 'torso', ord: 7, fill: out.color, shade: true, d: torsoD, extra: batik, lines: torsoLines,
    dots: out.top === 'kemeja' || out.top === 'batik' ? [0, 1, 2, 3].map((i) => [5, shY + 50 + i * ((hemY - shY - 70) / 3)] as Pt) : undefined, dotR: 3.6});
  if (out.top === 'kemeja' || out.top === 'batik') {
    const cc = out.top === 'batik' ? shade(out.color, 0.82) : out.color;
    [-1, 1].forEach((sd) => P({k: `collar${sd}`, ord: 8, fill: cc, d: closed([[sd * (nw + 7), shY - 12], [sd * 3, shY + 28], [sd * (nw + 20), shY + 14]]), lw: 3.8}));
  }
  if (out.top === 'jaket') {
    P({k: 'inner', ord: 8, fill: out.accent ?? BNK.white, d: closed([[-nw - 2, shY - 6], [nw + 2, shY - 6], [14, hemY - 6], [-14, hemY - 6]]), lw: 3.5,
      lines: [open([[-nw - 4, shY - 6], [-6, shY + 70], [-14, hemY - 4]]), open([[nw + 4, shY - 6], [6, shY + 70], [14, hemY - 4]])]});
  }
  if (out.top === 'toga' && out.accent) {
    P({k: 'belt', ord: 8, fill: BNK.brown, d: closed([[-waistX - 3, waistY - 10], [waistX + 3, waistY - 10], [waistX + 3, waistY + 8], [-waistX - 3, waistY + 8]]), lw: 3.5});
    P({k: 'cloakF', ord: 8, fill: out.accent, shade: true,
      d: closed([[shX - 30, shY - 8], [shX + 4, shY + 14], [shX - 10, shY + 80], [14, waistY + 20], [-hipX + 10, hipY + 30], [-hipX - 6, hipY + 6], [-24, waistY - 14], [shX - 50, shY + 40]]),
      lines: [open([[shX - 22, shY + 30], [-10, waistY + 6]]), open([[shX - 14, shY + 70], [-30, hipY + 10]])]});
    P({k: 'brooch', ord: 8, fill: BNK.mustard, d: ellD(shX - 22, shY + 8, 9, 9), lw: 3.2});
  }
  if (out.apron) {
    // waiter's long apron: from the waist to below the knee, with a tie line and a pocket
    P({k: 'apron', ord: 8, fill: out.apron, shade: true, d: closed([[-waistX - 4, waistY + 2], [waistX + 4, waistY + 2], [hipX + 10, hipY + 40], [hipX + 16, kneeY + 40], [0, kneeY + 46], [-hipX - 16, kneeY + 40], [-hipX - 10, hipY + 40]]),
      lines: [open([[-waistX - 6, waistY + 2], [waistX + 6, waistY + 2]]), open([[-26, hipY + 30], [26, hipY + 30], [26, hipY + 66], [-26, hipY + 66]]), open([[-18, hipY + 90], [-22, kneeY + 30]])]});
  }
  if (out.bow) {
    P({k: 'bow', ord: 8, fill: out.bow, d: `M 0 ${shY + 4} L -22 ${shY - 8} L -22 ${shY + 16} Z M 0 ${shY + 4} L 22 ${shY - 8} L 22 ${shY + 16} Z`, lw: 3.4});
  }
  if (hw === 'hijab') {
    const hc = L.headwear?.color ?? BNK.terra;
    P({k: 'hijabB', ord: 4, tf: headTf, fill: hc, shade: true,
      d: closed([...U([[-1.0, -0.95], [-1.25, -0.4], [-1.32, 0.4], [-1.28, 0.95]]), [-shX + 8, shY + 30], [-shX + 18, shY + 92], [0, shY + 118], [shX - 18, shY + 92], [shX - 8, shY + 30], ...U([[1.28, 0.95], [1.32, 0.4], [1.25, -0.4], [1.0, -0.95], [0.4, -1.24], [-0.4, -1.24]])]),
      lines: [open([[-shX + 30, shY + 40], [-10, shY + 104]]), open(U([[0.9, 1.0], [0.5, 1.5]]))]});
  }

  // ---- head ----
  const jawSq = face.jaw === 'square';
  const headPts: Pt[] = [[0, -1], [0.62, -0.9], [0.95, -0.5], [1.0, -0.05], [0.94, 0.36], jawSq ? [0.82, 0.74] : [0.72, 0.74], jawSq ? [0.46, 0.98] : [0.36, 0.98], [0, 1.04],
    jawSq ? [-0.46, 0.98] : [-0.36, 0.98], jawSq ? [-0.82, 0.74] : [-0.72, 0.74], [-0.94, 0.36], [-1.0, -0.05], [-0.95, -0.5], [-0.62, -0.9]];
  if (hw !== 'hijab')
    [-1, 1].forEach((sd) => P({k: `ear${sd}`, ord: 3, tf: headTf, fill: skin, d: closed(U([[sd * 0.9, -0.12], [sd * 1.16, -0.2], [sd * 1.2, 0.12], [sd * 1.08, 0.36], [sd * 0.9, 0.34]])),
      lines: [open(U([[sd * 1.06, -0.06], [sd * 1.0, 0.12], [sd * 1.06, 0.24]]))], lineW: 2.6}));
  const tx = hx + turn * rx * 0.22;
  const headLines: string[] = [open([[tx - 6, hcy + ry * 0.86], [tx, hcy + ry * 0.9], [tx + 6, hcy + ry * 0.86]])];
  if (face.lines) headLines.push(
    open([[tx - 18, hcy - ry * 0.46], [tx, hcy - ry * 0.5], [tx + 18, hcy - ry * 0.46]]), open([[tx - 12, hcy - ry * 0.34], [tx + 12, hcy - ry * 0.36]]),
    open([[tx - 15, hcy + ry * 0.38], [tx - 21, hcy + ry * 0.58], [tx - 17, hcy + ry * 0.72]]), open([[tx + 15, hcy + ry * 0.38], [tx + 21, hcy + ry * 0.58], [tx + 17, hcy + ry * 0.72]]));
  P({k: 'head', ord: 1, tf: headTf, fill: skin, shade: true, d: closed(U(headPts)), lines: headLines, lineW: 2.6});
  if (face.beard === 'full')
    P({k: 'beard', ord: 2, tf: headTf, fill: hairC, shade: true, d: closed(U([[-1.0, -0.05], [-0.98, 0.5], [-0.66, 0.98], [-0.22, 1.24], [0.22, 1.24], [0.66, 0.98], [0.98, 0.5], [1.0, -0.05], [0.84, 0.2], [0.58, 0.46], [0.3, 0.4], [0, 0.38], [-0.3, 0.4], [-0.58, 0.46], [-0.84, 0.2]], 1, 1, turn * rx * 0.1)),
      lines: [open(U([[-0.5, 0.75], [-0.38, 0.95]])), open(U([[0.45, 0.72], [0.35, 0.95]]))], lineW: 2.6});
  if (face.beard === 'mustache')
    P({k: 'must', ord: 2, tf: headTf, fill: hairC, d: closed(U([[-0.42, 0.52], [-0.12, 0.38], [0, 0.42], [0.12, 0.38], [0.42, 0.52], [0.22, 0.58], [0, 0.53], [-0.22, 0.58]], 1, 1, turn * rx * 0.22)), lw: 3.2});

  // ---- face features (lines; drawn first) ----
  const eyeSp = rx * 0.37 * (1 - Math.abs(turn) * 0.12);
  const ey = hcy + ry * 0.04;
  const brow = face.brows ?? 0;
  const browSet: Record<BatinMood, [number, number, number]> = {
    neutral: [0, 0, 0], hmm: [2, 2, -9], smile: [-2, 0, 0], grin: [-3, 0, 0], worried: [-6, 4, 0], shock: [-10, -2, 0], think: [0, 0, -7], smug: [3, -3, 0], proud: [-2, -4, 0],
    sleep: [2, 0, 0], calm: [-1, 0, 0],
  };
  const [bh, binner, bone] = browSet[mood];
  const faceLines: React.ReactNode[] = [];
  const featQ = seg(draw, 0, 0.12);
  const featureNodes: React.ReactNode[] = [];
  [-1, 1].forEach((sd) => {
    const ex = tx + sd * eyeSp;
    const by = ey - 17 + bh + (sd === 1 ? bone : 0);
    featureNodes.push(<Ink key={`b${sd}`} d={`M ${ex - sd * 11} ${by - 1 - brow} Q ${ex} ${by - 5 - brow} ${ex + sd * 10} ${by + binner * (sd === 1 ? 1 : 1) + 1}`.replace(/NaN/g, '0')} q={featQ} w={4.6 + brow} />);
    const open01 = mood === 'sleep' ? 0 : (1 - blink) * (mood === 'hmm' ? 0.62 : mood === 'calm' ? 0.72 : 1);
    if (mood === 'sleep') {
      featureNodes.push(<Ink key={`z${sd}`} d={`M ${ex - 10} ${ey - 1} Q ${ex} ${ey + 7} ${ex + 10} ${ey - 1}`} q={featQ} w={3.6} />);
      if (face.lashes) featureNodes.push(<Ink key={`zl${sd}`} d={`M ${ex + sd * 9} ${ey} l ${sd * 5} 3`} q={featQ} w={3} />);
      return;
    }
    const px = ex + look[0] * 3.5, py = ey + look[1] * 2.5 + (1 - open01) * 2;
    if (featQ > 0.3 && open01 > 0.15) featureNodes.push(<ellipse key={`p${sd}`} cx={px} cy={py} rx={4.6} ry={5.2 * open01} fill={BNK.ink} />);
    const lidY = ey - 5 + (1 - open01) * 6;
    featureNodes.push(<Ink key={`l${sd}`} d={`M ${ex - 9} ${lidY + 2} Q ${ex} ${lidY - 5 * open01} ${ex + 9} ${lidY + 2}`} q={featQ} w={3.4} />);
    if (face.lashes) featureNodes.push(<Ink key={`la${sd}`} d={`M ${ex + sd * 8} ${lidY + 1} l ${sd * 5} ${-4}`} q={featQ} w={3} />);
  });
  const nx = tx + 2 + turn * 3, ny0 = hcy + ry * 0.02, ny1 = hcy + ry * 0.42;
  featureNodes.push(<Ink key="nose" d={`M ${nx} ${ny0} C ${nx - 5} ${ny1 - 8} ${nx - 9} ${ny1} ${nx - 3} ${ny1 + 2} Q ${nx + 2} ${ny1 + 3} ${nx + 6} ${ny1}`} q={featQ} w={3.2} />);
  const mx = tx + turn * 2, my = hcy + ry * 0.66;
  const mouths: Record<BatinMood, React.ReactNode> = {
    neutral: <Ink d={`M ${mx - 10} ${my} Q ${mx} ${my + 2} ${mx + 10} ${my}`} q={featQ} w={3.6} />,
    smile: <Ink d={`M ${mx - 14} ${my - 4} Q ${mx} ${my + 9} ${mx + 14} ${my - 4}`} q={featQ} w={3.8} />,
    proud: <Ink d={`M ${mx - 13} ${my - 2} Q ${mx + 2} ${my + 7} ${mx + 15} ${my - 6}`} q={featQ} w={3.8} />,
    grin: featQ > 0 ? (
      <g opacity={cl(featQ * 3)}>
        <path d={`M ${mx - 16} ${my - 5} Q ${mx} ${my - 1} ${mx + 16} ${my - 5} Q ${mx + 9} ${my + 15} ${mx} ${my + 15} Q ${mx - 9} ${my + 15} ${mx - 16} ${my - 5} Z`} fill="#FFFDF7" stroke={BNK.ink} strokeWidth={3.6} strokeLinejoin="round" />
        <path d={`M ${mx - 13} ${my + 2} Q ${mx} ${my + 5} ${mx + 13} ${my + 2}`} fill="none" stroke={BNK.ink} strokeWidth={2.4} />
      </g>
    ) : null,
    worried: <Ink d={`M ${mx - 12} ${my + 3} Q ${mx - 6} ${my - 3} ${mx} ${my + 1} Q ${mx + 6} ${my + 4} ${mx + 12} ${my - 1}`} q={featQ} w={3.6} />,
    shock: featQ > 0 ? <ellipse cx={mx} cy={my + 3} rx={8} ry={11} fill="#4A2A22" stroke={BNK.ink} strokeWidth={3.6} opacity={cl(featQ * 3)} /> : null,
    think: <Ink d={`M ${mx - 6} ${my + 1} Q ${mx + 3} ${my - 1} ${mx + 12} ${my - 5}`} q={featQ} w={3.6} />,
    smug: <Ink d={`M ${mx - 12} ${my} Q ${mx + 2} ${my + 6} ${mx + 15} ${my - 7}`} q={featQ} w={3.6} />,
    hmm: <Ink d={`M ${mx - 3} ${my + 3} Q ${mx + 5} ${my - 1} ${mx + 13} ${my + 2}`} q={featQ} w={3.8} />,
    sleep: <Ink d={`M ${mx - 8} ${my} Q ${mx} ${my + 5} ${mx + 8} ${my}`} q={featQ} w={3.6} />,
    calm: <Ink d={`M ${mx - 12} ${my - 2} Q ${mx} ${my + 6} ${mx + 12} ${my - 2}`} q={featQ} w={3.6} />,
  };
  featureNodes.push(<g key="m">{mouths[mood]}</g>);
  if (face.glasses)
    [-1, 1].forEach((sd) => featureNodes.push(<Ink key={`g${sd}`} d={ellD(tx + sd * eyeSp, ey + 1, 14, 12)} q={seg(draw, 0.18, 0.32)} w={3.4} />));
  if (face.glasses) featureNodes.push(<Ink key="gb" d={`M ${tx - eyeSp + 14} ${ey - 1} Q ${tx} ${ey - 6} ${tx + eyeSp - 14} ${ey - 1}`} q={seg(draw, 0.2, 0.32)} w={3.2} />);
  faceLines.push(<g key="face" transform={headTf}>{featureNodes}</g>);

  // ---- hair front / headwear ----
  if (hw === 'hijab') {
    const hc = L.headwear?.color ?? BNK.terra;
    const outer = ellPts(hx, hcy - ry * 0.02, rx * 1.16, ry * 1.18, 14, Math.PI * 0.78, Math.PI * 2.22);
    const inner = ellPts(hx, hcy + ry * 0.12, rx * 0.86, ry * 0.92, 12, Math.PI * 2.16, Math.PI * 0.84);
    P({k: 'hijabF', ord: 2, tf: headTf, fill: hc, shade: true, d: closed([...outer, ...inner]), lines: [open(U([[-0.6, -0.95], [0.1, -0.86], [0.7, -0.98]]))]});
  } else if (L.hair.style !== 'bald') {
    const pts = L.hair.style === 'curly' ? CURLY : HAIR_FRONT[L.hair.style]!;
    const strands = L.hair.style === 'side' ? [open(U([[0.42, -1.1], [0.1, -0.85], [-0.35, -0.75]])), open(U([[0.7, -0.95], [0.45, -0.7]]))]
      : L.hair.style === 'curly' ? [open(U([[-0.5, -0.9], [-0.35, -0.75]])), open(U([[0.25, -1.0], [0.4, -0.8]]))]
      : [open(U([[-0.2, -1.05], [-0.1, -0.7]])), open(U([[0.4, -1.0], [0.42, -0.72]]))];
    P({k: 'hairF', ord: 2, tf: headTf, fill: hairC, shade: true, d: closed(U(pts)), lines: strands});
  } else {
    [-1, 1].forEach((sd) => P({k: `tuft${sd}`, ord: 2, tf: headTf, fill: hairC, d: closed(U([[sd * 0.96, -0.5], [sd * 1.08, -0.2], [sd * 1.0, 0.1], [sd * 0.9, -0.15]]))}));
  }
  if (hw === 'peci') {
    const pc = L.headwear?.color ?? '#2A2421';
    P({k: 'peci', ord: 2, tf: headTf, fill: pc, d: closed(U([[-0.92, -0.5], [-0.9, -0.82], [-0.86, -1.22], [0, -1.26], [0.86, -1.22], [0.9, -0.82], [0.92, -0.5], [0, -0.58]])),
      extra: undefined, lines: [], lw: 4.5});
    P({k: 'peciBand', ord: 2, tf: headTf, fill: shade(pc, 1.6), d: closed(U([[-0.9, -0.6], [0, -0.68], [0.9, -0.6], [0.9, -0.7], [0, -0.78], [-0.9, -0.7]])), noOutline: true});
  }
  if (hw === 'topi') {
    const tc = L.headwear?.color ?? BNK.red;
    P({k: 'cap', ord: 2, tf: headTf, fill: tc, shade: true, d: closed(U([[-1.06, -0.4], [-1.0, -0.85], [-0.55, -1.2], [0, -1.27], [0.55, -1.2], [1.0, -0.85], [1.06, -0.4], [0, -0.5]])),
      lines: [open(U([[0, -1.26], [0.05, -0.55]])), open(U([[-0.55, -1.15], [-0.4, -0.55]]))]});
    P({k: 'brim', ord: 2, tf: headTf, fill: shade(tc, 0.85), d: closed(U([[-1.0, -0.46], [0, -0.58], [1.08, -0.5], [1.3, -0.36], [1.0, -0.26], [0, -0.32], [-0.95, -0.3]], 1, 1, turn * 10)), lw: 4});
  }
  if (hw === 'laurel') {
    const lc = L.headwear?.color ?? BNK.leaf;
    const leaves: string[] = [];
    [-1, 1].forEach((sd) => {
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * 1.5 + sd * (0.18 + i * 0.27);
        const cx = hx + Math.cos(a) * rx * 1.1, cy = hcy - ry * 0.1 + Math.sin(a) * ry * 0.82;
        const ang = (a + sd * Math.PI / 2) * 180 / Math.PI + (i % 2 ? 40 : -40);
        const r = (ang * Math.PI) / 180;
        const lx = Math.cos(r) * 13, ly = Math.sin(r) * 13;
        const px2 = -Math.sin(r) * 6, py2 = Math.cos(r) * 6;
        leaves.push(`M ${cx - lx} ${cy - ly} Q ${cx + px2} ${cy + py2} ${cx + lx} ${cy + ly} Q ${cx - px2} ${cy - py2} ${cx - lx} ${cy - ly} Z`);
      }
    });
    P({k: 'laurel', ord: 2, tf: headTf, fill: lc, d: leaves.join(' '), lw: 3});
  }
  if (hw === 'cloche') {
    // 1920s bell hat pulled low over a bob, with a ribbon band
    const cc = L.headwear?.color ?? BNK.plum;
    P({k: 'cloche', ord: 2, tf: headTf, fill: cc, shade: true, d: closed(U([[-1.2, -0.12], [-1.12, -0.62], [-0.78, -1.08], [0, -1.26], [0.78, -1.08], [1.12, -0.62], [1.2, -0.12], [1.02, -0.2], [0, -0.32], [-1.02, -0.2]])),
      lines: [open(U([[-1.08, -0.42], [0, -0.52], [1.08, -0.42]]))]});
    P({k: 'clocheBand', ord: 2, tf: headTf, fill: shade(cc, 0.7), d: closed(U([[-1.1, -0.44], [0, -0.54], [1.1, -0.44], [1.1, -0.6], [0, -0.7], [-1.1, -0.6]])), lw: 3});
  }
  if (hw === 'bowler') {
    const bc = L.headwear?.color ?? '#2E2A27';
    P({k: 'bowlerBrim', ord: 2, tf: headTf, fill: bc, d: closed(U([[-1.34, -0.6], [0, -0.7], [1.34, -0.6], [1.2, -0.48], [0, -0.56], [-1.2, -0.48]])), lw: 4});
    P({k: 'bowler', ord: 2, tf: headTf, fill: bc, d: closed(U([[-0.9, -0.62], [-0.92, -1.05], [-0.58, -1.42], [0, -1.52], [0.58, -1.42], [0.92, -1.05], [0.9, -0.62], [0, -0.68]])),
      lines: [open(U([[-0.9, -0.8], [0, -0.86], [0.9, -0.8]]))]});
  }

  // ---- arms + hands + props ----
  const armNodes: React.ReactNode[] = [];
  const propSide = L.prop?.hand ?? 'R';
  (['L', 'R'] as const).forEach((side, si) => {
    const sd = side === 'L' ? -1 : 1;
    const J = shoulderOf(L, side);
    const T = pose.hands?.[side] ?? restHand(L, side);
    const {E, W} = ik(J, T, D.armU, D.armF, sd as -1 | 1, pose.bend?.[side]);
    const shapeH = pose.shapes?.[side] ?? (L.prop && L.prop.kind !== 'none' && propSide === side ? 'hold' : 'open');
    const ord = 5 + si * 0.6;
    const longS = out.sleeves === 'long' || out.top === 'jaket' || out.top === 'gamis';
    const sleeveC = out.top === 'toga' ? out.color : out.color;
    P({k: `arm${side}`, ord, fill: skin, shade: true, d: closed(limbPts(J, E, W, D.wU, D.wE, D.wW))});
    const sf = longS ? 0.94 : 0.32;
    const M = along(J, E, W, sf);
    const dirM = nrm(M.seg === 0 ? sub(E, J) : sub(W, E));
    const nM = perp(dirM);
    const d1 = nrm(sub(E, J)), n1 = perp(d1);
    const wm = longS ? D.wW + 4 : D.wU + 1.5;
    const sPts: Pt[] = [add(J, mul(n1, D.wU + 2))];
    if (longS) sPts.push(add(E, mul(nrm(add(n1, perp(nrm(sub(W, E))))), D.wE + 4)));
    sPts.push(add(M.P, mul(nM, wm)), sub(M.P, mul(nM, wm)));
    if (longS) sPts.push(sub(E, mul(nrm(add(n1, perp(nrm(sub(W, E))))), D.wE + 4)));
    sPts.push(sub(J, mul(n1, D.wU + 2)), sub(J, mul(d1, D.wU * 0.6)));
    const sleeveLines = longS ? [open([add(E, mul(n1, -6)), add(E, mul(d1, 10))])] : [];
    P({k: `slv${side}`, ord: ord + 0.1, fill: sleeveC, shade: true, d: closed(sPts), extra: out.top === 'batik' && out.accent ? <path d={`M ${M.P[0] - 6} ${M.P[1] - 30} l 8 8 l -8 8 l -8 -8 Z`} fill={out.accent} /> : undefined, lines: sleeveLines});
    const fd = nrm(sub(W, E));
    const rot = (Math.atan2(fd[1], fd[0]) * 180) / Math.PI - 90;
    const th = side === 'L' ? 1 : -1;
    // prop
    if (L.prop && L.prop.kind !== 'none' && propSide === side) {
      const k = L.prop.kind;
      const pc = L.prop.color ?? BNK.ink;
      const hc: Pt = add(W, mul(fd, 18));
      if (k === 'staff') {
        const top: Pt = [hc[0] + 4, hc[1] - 300], bottom: Pt = [hc[0] - 2, 0];
        P({k: `staff`, ord: ord + 0.2, fill: pc, d: `M ${top[0] - 5} ${top[1]} L ${top[0] + 5} ${top[1]} L ${bottom[0] + 5} ${bottom[1]} L ${bottom[0] - 5} ${bottom[1]} Z`, lw: 3.6,
          lines: [`M ${top[0]} ${top[1] + 2} C ${top[0] - 2} ${top[1] - 40} ${top[0] + 40} ${top[1] - 52} ${top[0] + 44} ${top[1] - 22} C ${top[0] + 46} ${top[1] - 6} ${top[0] + 26} ${top[1] - 4} ${top[0] + 24} ${top[1] - 18}`], lineW: 9});
      } else if (k === 'phone') {
        P({k: `phone`, ord: ord + 0.2, fill: '#2E3440', tf: `rotate(${rot + 10} ${hc[0]} ${hc[1]})`, d: `M ${hc[0] - 13} ${hc[1] - 26} h 26 v 50 h -26 Z`, lw: 3.4,
          lines: [`M ${hc[0] - 8} ${hc[1] - 20} h 16`]});
      } else if (k === 'book') {
        P({k: `book`, ord: ord + 0.2, fill: pc, shade: true, tf: `rotate(${rot - 8} ${hc[0]} ${hc[1]})`, d: `M ${hc[0] - 26} ${hc[1] - 36} h 50 v 68 h -50 Z`, lw: 4,
          lines: [`M ${hc[0] - 18} ${hc[1] - 36} v 68`, `M ${hc[0] - 10} ${hc[1] - 18} h 26`]});
      } else if (k === 'mug') {
        P({k: `mug`, ord: ord + 0.2, fill: pc, shade: true, d: `M ${hc[0] - 18} ${hc[1] - 30} h 36 v 36 q 0 8 -8 8 h -20 q -8 0 -8 -8 Z`, lw: 4,
          lines: [`M ${hc[0] + 18} ${hc[1] - 22} q 14 0 14 12 q 0 12 -14 12`, `M ${hc[0] - 6} ${hc[1] - 44} q -6 -8 0 -14`, `M ${hc[0] + 6} ${hc[1] - 46} q -6 -8 0 -14`], lineW: 3.4});
      } else if (k === 'tray') {
        // round tray balanced flat on the palm, with two cups and a cake slice
        const tx2 = hc[0] - 4, ty = hc[1] - 22;
        P({k: 'tray', ord: ord + 0.4, fill: '#C9CED1', shade: false, d: `M ${tx2 - 86} ${ty} Q ${tx2} ${ty + 16} ${tx2 + 86} ${ty} Q ${tx2} ${ty - 14} ${tx2 - 86} ${ty} Z`, lw: 4});
        P({k: 'cupA', ord: ord + 0.45, fill: BNK.white, shade: true, d: `M ${tx2 - 60} ${ty - 34} h 34 v 22 q 0 10 -10 10 h -14 q -10 0 -10 -10 Z`, lw: 3.4,
          lines: [`M ${tx2 - 26} ${ty - 28} q 12 0 12 9 q 0 9 -12 9`, `M ${tx2 - 50} ${ty - 44} q -5 -8 0 -14`], lineW: 3});
        P({k: 'cupB', ord: ord + 0.45, fill: BNK.white, shade: true, d: `M ${tx2 - 6} ${ty - 38} h 30 v 26 q 0 10 -10 10 h -10 q -10 0 -10 -10 Z`, lw: 3.4,
          lines: [`M ${tx2 + 24} ${ty - 32} q 11 0 11 9 q 0 9 -11 9`], lineW: 3});
        P({k: 'cake', ord: ord + 0.45, fill: BNK.sand, shade: true, d: `M ${tx2 + 38} ${ty - 6} L ${tx2 + 80} ${ty - 6} L ${tx2 + 80} ${ty - 30} L ${tx2 + 38} ${ty - 14} Z`, lw: 3.4,
          lines: [`M ${tx2 + 40} ${ty - 12} L ${tx2 + 80} ${ty - 20}`], lineW: 2.6});
      } else if (k === 'notebook') {
        P({k: `nb`, ord: ord + 0.2, fill: pc === BNK.ink ? BNK.white : pc, shade: true, tf: `rotate(${rot - 14} ${hc[0]} ${hc[1]})`, d: `M ${hc[0] - 30} ${hc[1] - 40} h 58 v 72 h -58 Z`, lw: 4,
          lines: [`M ${hc[0] - 20} ${hc[1] - 22} h 38`, `M ${hc[0] - 20} ${hc[1] - 8} h 38`, `M ${hc[0] - 20} ${hc[1] + 6} h 26`, `M ${hc[0] - 30} ${hc[1] - 40} v 72`], lineW: 2.6});
      } else if (k === 'pen') {
        P({k: `pen`, ord: ord + 0.2, fill: pc === BNK.ink ? BNK.navy : pc, tf: `rotate(${rot + 30} ${hc[0]} ${hc[1]})`, d: `M ${hc[0] - 5} ${hc[1] - 40} h 10 v 52 l -5 12 l -5 -12 Z`, lw: 3});
      } else if (k === 'scroll') {
        P({k: `scroll`, ord: ord + 0.2, fill: BNK.white, shade: true, d: `M ${hc[0] - 40} ${hc[1] - 12} h 80 v 26 h -80 Z`, lw: 4,
          lines: [ellD(hc[0] - 40, hc[1] + 1, 6, 13), ellD(hc[0] + 40, hc[1] + 1, 6, 13)]});
      }
    }
    const hp = handPaths(shapeH, th);
    const htf = `translate(${W[0]} ${W[1]}) rotate(${rot})`;
    P({k: `hand${side}`, ord: ord + 0.3, tf: htf, fill: skin, d: hp.d + (hp.extra ? ' ' + hp.extra : ''), lw: 3.8, lines: hp.lines, lineW: 2.6});
  });
  void armNodes;

  const maxOrd = 12;
  const {defs, body} = renderParts(parts, {uid, draw, fill, paper, maxOrd});
  const shadowQ = cl(draw * 3);
  return (
    <g transform={`translate(${x} ${y}) scale(${s * (flip ? -1 : 1)} ${s})`}>
      <defs>
        <WipeClip id={`${uid}-wipe`} q={fill} x0={-260} x1={260} y0={-760 * D.h} y1={30} />
        {defs}
      </defs>
      {shadow && <ellipse cx={0} cy={2} rx={(hipX + 46) * shadowQ} ry={13} fill={BNK.shadow} />}
      <g transform={`rotate(${sway} 0 0) scale(1 ${breathe})`}>
        {body}
        {faceLines}
      </g>
    </g>
  );
};

/** Hand world position helper for scenes: same IK result as the rig (local → world). */
export const handWorld = (L: BatinLook, pose: BatinPose, side: 'L' | 'R', x: number, y: number, s: number, t = 0, seed = 1, idle = 1, flip = false): {p: Pt; rot: number} => {
  const D = dims(L);
  const sd = side === 'L' ? -1 : 1;
  const {W, E} = ik(shoulderOf(L, side), pose.hands?.[side] ?? restHand(L, side), D.armU, D.armF, sd as -1 | 1, pose.bend?.[side]);
  const fd = nrm(sub(W, E));
  const c = add(W, mul(fd, 16));
  const {breathe, sway} = idleOf(t, seed, pose.lean ?? 0, idle);
  const r = (sway * Math.PI) / 180;
  const lx = c[0], ly = c[1] * breathe;
  const wx = lx * Math.cos(r) - ly * Math.sin(r), wy = lx * Math.sin(r) + ly * Math.cos(r);
  return {p: [x + wx * s * (flip ? -1 : 1), y + wy * s], rot: (Math.atan2(fd[1], fd[0]) * 180) / Math.PI + sway};
};
/** World position of a local body point (same idle transform as the rig). */
export const bodyWorld = (pt: Pt, x: number, y: number, s: number, t: number, seed: number, lean = 0, idle = 1): Pt => {
  const {breathe, sway} = idleOf(t, seed, lean, idle);
  const r = (sway * Math.PI) / 180;
  const lx = pt[0], ly = pt[1] * breathe;
  return [x + (lx * Math.cos(r) - ly * Math.sin(r)) * s, y + (lx * Math.sin(r) + ly * Math.cos(r)) * s];
};
export const dimsOf = (L: BatinLook): Dims => dims(L);

// =====================================================================================================
// PROPS & SET PIECES
// =====================================================================================================
export const MONTHS = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
export const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MONTH_COL = [BNK.sky, BNK.terra, BNK.olive, BNK.mustard, BNK.rose, BNK.teal, BNK.plum, BNK.sand, BNK.navy, BNK.terra, BNK.olive, BNK.mustard];

export const PAGE_W = 236, PAGE_H = 236;
const HDR = 58, GX = 12, GY0 = HDR + 12;
const CW = (PAGE_W - GX * 2) / 7, CH = (PAGE_H - GY0 - 14) / 5;
export const cellCenter = (i: number): Pt => [-PAGE_W / 2 + GX + (i % 7) * CW + CW / 2, -PAGE_H / 2 + GY0 + Math.floor(i / 7) * CH + CH / 2];
const TEAR_Y = -PAGE_H / 2 + GY0 + 4 * CH + 3;
const tearPts = (): Pt[] => {
  const pts: Pt[] = [];
  for (let i = 0; i <= 16; i++) pts.push([-PAGE_W / 2 + (PAGE_W * i) / 16, TEAR_Y + (i % 2 ? 6 : -5) + (rnd(i * 3.3) - 0.5) * 4]);
  return pts;
};
export const TEAR = tearPts();
const TEAR_D = 'M ' + TEAR.map((p) => p.join(' ')).join(' L ');

/** A hand-drawn month page. `cells` = number of day boxes drawn; `torn` = the bottom strip is gone (>0 shows the ragged edge drawing on). */
export const MonthPage: React.FC<{
  uid: string; name: string; cells: number; color: string; draw: number; fill: number; x: number; y: number; s?: number; rot?: number;
  torn?: number; split?: boolean; strip?: {dx: number; dy: number; rot: number} | 'gone' | null; numbers?: number; numFont?: number; big?: {text: string; q: number; color?: string};
  lift?: number; paper?: string; pin?: number; ring?: number;
}> = ({uid, name, cells, color, draw, fill, x, y, s = 1, rot = 0, torn = 0, split = false, strip = null, numbers = 0, big, lift = 0, pin = 1, ring = 0}) => {
  const hw = PAGE_W / 2, hh = PAGE_H / 2;
  const qFrame = seg(draw, 0, 0.45), qHdr = seg(draw, 0.2, 0.55), qGrid = seg(draw, 0.35, 1);
  const outline = `M ${-hw + 2} ${-hh} L ${hw - 1} ${-hh + 2} L ${hw} ${hh - 1} L ${-hw + 1} ${hh} Z`;
  const mainD = split ? `M ${-hw + 2} ${-hh} L ${hw - 1} ${-hh + 2} L ${TEAR[16][0]} ${TEAR[16][1]} ${TEAR.slice().reverse().map((p) => `L ${p[0]} ${p[1]}`).join(' ')} Z` : outline;
  const stripD = `M ${TEAR[0][0]} ${TEAR[0][1]} ${TEAR.map((p) => `L ${p[0]} ${p[1]}`).join(' ')} L ${hw} ${hh - 1} L ${-hw + 1} ${hh} Z`;
  const cellD = (i: number) => {
    const [cx, cy] = cellCenter(i);
    return `M ${cx - CW / 2 + 2} ${cy - CH / 2 + 2} h ${CW - 4} v ${CH - 4} h ${-(CW - 4)} Z`;
  };
  const inMain = (i: number) => !split || Math.floor(i / 7) < 4;
  const grid = (filter: (i: number) => boolean) => Array.from({length: cells}).map((_, i) =>
    filter(i) ? <Ink key={i} d={cellD(i)} q={seg(qGrid, (i / cells) * 0.7, (i / cells) * 0.7 + 0.3)} w={2.6} /> : null);
  const sh = lift * 22;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <defs>
        <WipeClip id={`${uid}-w`} q={fill} x0={-hw} x1={hw} y0={-hh} y1={hh} slope={0.4} />
      </defs>
      {lift > 0 && <path d={mainD} fill={BNK.shadow} transform={`translate(${sh * 0.6} ${sh})`} />}
      {/* strip (bottom row) — moves with the thief's hand once ripped */}
      {split && strip !== 'gone' && (
        <g transform={strip ? `translate(${strip.dx} ${strip.dy}) rotate(${strip.rot} ${hw} ${TEAR_Y})` : undefined}>
          <path d={stripD} fill={BNK.paperLite} opacity={cl(qFrame * 4)} />
          <Ink d={`M ${TEAR[16][0]} ${TEAR[16][1]} L ${hw} ${hh - 1} L ${-hw + 1} ${hh} L ${TEAR[0][0]} ${TEAR[0][1]}`} q={1} w={4} />
          {torn > 0 && <Ink d={TEAR_D} q={torn} w={3.4} />}
          {grid((i) => !inMain(i))}
        </g>
      )}
      <path d={mainD} fill={BNK.paperLite} opacity={cl(qFrame * 4)} />
      {fill > 0 && (
        <g clipPath={`url(#${uid}-w)`}>
          <path d={`M ${-hw + 2} ${-hh} L ${hw - 1} ${-hh + 2} L ${hw - 1} ${-hh + HDR} L ${-hw + 1} ${-hh + HDR} Z`} fill={color} />
          <path d={`M ${-hw + 2} ${-hh + HDR - 9} L ${hw - 1} ${-hh + HDR - 9} L ${hw - 1} ${-hh + HDR} L ${-hw + 1} ${-hh + HDR} Z`} fill={shade(color, 0.82)} />
        </g>
      )}
      <Ink d={split ? `M ${TEAR[0][0]} ${TEAR[0][1]} L ${-hw + 2} ${-hh} L ${hw - 1} ${-hh + 2} L ${TEAR[16][0]} ${TEAR[16][1]}` : outline} q={split ? 1 : qFrame} w={4} />
      <Ink d={`M ${-hw + 1} ${-hh + HDR} L ${hw - 1} ${-hh + HDR + 1}`} q={qHdr} w={3.4} />
      {qHdr > 0 && (
        <g clipPath={undefined}>
          <text x={-hw + 14} y={-hh + 40} fontFamily={HAND} fontWeight={700} fontSize={name.length > 7 ? 27 : 31} fill={BNK.ink}
            opacity={cl(qHdr * 2.5)} letterSpacing={0.5}>{name}</text>
        </g>
      )}
      {grid((i) => inMain(i))}
      {numbers > 0 && Array.from({length: 28}).map((_, i) => {
        const row = Math.floor(i / 7);
        const q = seg(numbers, row / 4, (row + 1) / 4);
        const col = i % 7;
        const qc = seg(q, col / 7 - 0.05, col / 7 + 0.2);
        if (qc <= 0) return null;
        const [cx, cy] = cellCenter(i);
        return <text key={i} x={cx} y={cy + 6} textAnchor="middle" fontFamily={HAND} fontWeight={700} fontSize={16} fill={BNK.ink}
          opacity={qc} transform={`translate(0 ${(1 - qc) * 4})`}>{i + 1}</text>;
      })}
      {big && big.q > 0 && (
        <g transform={`translate(${hw - 44} ${-hh + 32}) rotate(${-6 * (1 - big.q) + 4}) scale(${0.4 + 0.6 * big.q})`} opacity={cl(big.q * 4)}>
          <text x={0} y={18} textAnchor="middle" fontFamily={HEAD} fontSize={54} fill={big.color ?? BNK.ink}>{big.text}</text>
        </g>
      )}
      {torn > 0 && <Ink d={TEAR_D} q={torn} w={3.4} />}
      {ring > 0 && <Ink d={(() => { const [cx, cy] = cellCenter(27); return `M ${cx + 12} ${cy - 14} C ${cx - 10} ${cy - 22} ${cx - 22} ${cy - 2} ${cx - 14} ${cy + 12} C ${cx - 4} ${cy + 22} ${cx + 18} ${cy + 16} ${cx + 18} ${cy} C ${cx + 18} ${cy - 10} ${cx + 10} ${cy - 18} ${cx} ${cy - 18}`; })()} q={ring} w={3.6} c={BNK.accent} />}
      {pin > 0 && (
        <g transform={`translate(0 ${-hh + 4}) scale(${pin})`}>
          <path d="M -22 -10 L 22 -12 L 24 10 L -20 12 Z" fill={BNK.sand} opacity={0.92} />
          <path d="M -22 -10 L 22 -12 L 24 10 L -20 12 Z" fill="none" stroke={shade(BNK.sand, 0.75)} strokeWidth={2.4} strokeLinejoin="round" />
        </g>
      )}
    </g>
  );
};

/** Round thought bubble with a trail of dots; contents are clipped inside. Pops on a spring. */
export const ThoughtBubble: React.FC<{uid: string; t: number; at: number; x: number; y: number; r: number; from: Pt; children?: React.ReactNode}> = ({uid, t, at, x, y, r, from, children}) => {
  const dots = [0, 1, 2].map((i) => {
    const k = (i + 1) / 4;
    const p: Pt = [lerp(from[0], x, k) + Math.sin(k * Math.PI) * -30, lerp(from[1], y, k) + Math.sin(k * Math.PI) * 10];
    const q = ae.spring(t, at - 0.3 + i * 0.08, 1.4);
    return {p, q, rr: 9 + i * 7};
  });
  const q = ae.spring(t, at, 1.15);
  const qd = ae.out(t, at - 0.02, at + 0.35);
  const bob = wiggle(t, 0.3, 4, 7);
  const bubbleD = (() => {
    const pts: Pt[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rr = r * (1 + (rnd(i * 2.1 + 3) - 0.5) * 0.025);
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.92]);
    }
    return closed(pts);
  })();
  return (
    <g>
      {dots.map(({p, q: dq, rr}, i) => dq > 0.01 && (
        <g key={i} transform={`translate(${p[0]} ${p[1] + bob * 0.5}) scale(${dq})`}>
          <ellipse cx={0} cy={0} rx={rr} ry={rr * 0.9} fill={BNK.paperLite} stroke={BNK.ink} strokeWidth={4} />
        </g>
      ))}
      {q > 0.01 && (
        <g transform={`translate(${x} ${y + bob}) scale(${q})`}>
          <defs><clipPath id={`${uid}-bc`}><path d={bubbleD} /></clipPath></defs>
          <path d={bubbleD} fill={BNK.paperLite} />
          <g clipPath={`url(#${uid}-bc)`}>{children}</g>
          <Ink d={bubbleD} q={qd} w={5} />
        </g>
      )}
    </g>
  );
};

/** Curved ink arrow that draws on; the head strokes appear as the tip arrives. */
export const Arrow: React.FC<{d: string; q: number; end: Pt; dir: number; w?: number; c?: string}> = ({d, q, end, dir, w = 6, c = BNK.ink}) => {
  const qh = seg(q, 0.9, 1);
  const a1 = dir + Math.PI * 0.82, a2 = dir - Math.PI * 0.82;
  const L = 34;
  return (
    <g>
      <Ink d={d} q={q} w={w} c={c} />
      <Ink d={`M ${end[0] + Math.cos(a1) * L} ${end[1] + Math.sin(a1) * L} L ${end[0]} ${end[1]}`} q={qh} w={w} c={c} />
      <Ink d={`M ${end[0] + Math.cos(a2) * L} ${end[1] + Math.sin(a2) * L} L ${end[0]} ${end[1]}`} q={qh} w={w} c={c} />
    </g>
  );
};
/** Point + tangent angle on a cubic bezier (for arrows the camera follows). */
export const bez = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, u: number): {p: Pt; a: number} => {
  const m = 1 - u;
  const p: Pt = [m * m * m * p0[0] + 3 * m * m * u * p1[0] + 3 * m * u * u * p2[0] + u * u * u * p3[0], m * m * m * p0[1] + 3 * m * m * u * p1[1] + 3 * m * u * u * p2[1] + u * u * u * p3[1]];
  const d: Pt = [3 * m * m * (p1[0] - p0[0]) + 6 * m * u * (p2[0] - p1[0]) + 3 * u * u * (p3[0] - p2[0]), 3 * m * m * (p1[1] - p0[1]) + 6 * m * u * (p2[1] - p1[1]) + 3 * u * u * (p3[1] - p2[1])];
  return {p, a: Math.atan2(d[1], d[0])};
};
export const bezD = (p0: Pt, p1: Pt, p2: Pt, p3: Pt) => `M ${p0[0]} ${p0[1]} C ${p1[0]} ${p1[1]}, ${p2[0]} ${p2[1]}, ${p3[0]} ${p3[1]}`;

/** Hand-lettered label (Kalam) revealed left→right like it is being written (hard-edged wipe). */
export const HandLabel: React.FC<{uid: string; x: number; y: number; text: string; q: number; size?: number; color?: string; anchor?: 'start' | 'middle' | 'end'; rot?: number; under?: number; bg?: boolean}> = ({uid, x, y, text, q, size = 52, color = BNK.ink, anchor = 'start', rot = 0, under = 0, bg = false}) => {
  if (q <= 0) return null;
  const w = text.length * size * 0.5 + 20;
  const x0 = anchor === 'start' ? -10 : anchor === 'middle' ? -w / 2 : -w;
  const bq = Math.min(1, q * 3.5);
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      {bg && (
        <g transform={`translate(${x0 + w / 2} ${-size * 0.3}) rotate(-2) scale(${0.6 + 0.4 * bq})`} opacity={cl(bq * 3)}>
          <rect x={-w / 2 - size * 0.4} y={-size * 0.62} width={w + size * 0.8} height={size * 1.28} rx={size * 0.18} fill={BNK.paperLite} stroke={BNK.ink} strokeWidth={size * 0.07} />
        </g>
      )}
      <defs><clipPath id={`${uid}-hl`}><rect x={x0 - 10} y={-size * 1.3} width={(w + 20) * q} height={size * 2} /></clipPath></defs>
      <text x={0} y={0} textAnchor={anchor} fontFamily={HAND} fontWeight={700} fontSize={size} fill={color} clipPath={`url(#${uid}-hl)`}>{text}</text>
      {under > 0 && <Ink d={`M ${x0 + 6} ${size * 0.28} Q ${x0 + w / 2} ${size * 0.4} ${x0 + w - 14} ${size * 0.22}`} q={under} w={4.5} c={color} />}
    </g>
  );
};

/** Heavy rounded caps word (Lilita) that pops with overshoot and a slight rotation settle. */
export const BigWord: React.FC<{x: number; y: number; text: string; q: number; size?: number; color?: string; rot?: number; anchor?: 'start' | 'middle' | 'end'; stroke?: string}> = ({x, y, text, q, size = 96, color = BNK.ink, rot = 0, anchor = 'middle', stroke}) => {
  if (q <= 0.001) return null;
  const s = 0.55 + 0.45 * q;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot + (1 - q) * -8}) scale(${s})`} opacity={cl(q * 5)}>
      {stroke && <text x={0} y={0} textAnchor={anchor} fontFamily={HEAD} fontSize={size} fill={stroke} stroke={stroke} strokeWidth={14} strokeLinejoin="round">{text}</text>}
      <text x={0} y={0} textAnchor={anchor} fontFamily={HEAD} fontSize={size} fill={color} letterSpacing={1}>{text}</text>
    </g>
  );
};

/** Question mark drawn in ink, with a dot — pops on a spring and bobs. */
export const QMark: React.FC<{x: number; y: number; t: number; at: number; s?: number; seed?: number; color?: string}> = ({x, y, t, at, s = 1, seed = 1, color = BNK.ink}) => {
  const q = ae.spring(t, at, 1.3);
  if (q <= 0.01) return null;
  const qd = ae.out(t, at, at + 0.3);
  const bob = wiggle(t, 0.45, 5, seed);
  return (
    <g transform={`translate(${x} ${y + bob}) rotate(${wiggle(t, 0.3, 6, seed + 3)}) scale(${s * q})`}>
      <Ink d="M -16 -22 C -16 -44 18 -46 18 -24 C 18 -10 2 -6 2 8" q={qd} w={9} c={color} />
      {qd > 0.8 && <circle cx={2} cy={26} r={6} fill={color} />}
    </g>
  );
};

/** Small action strokes (surprise lines) radiating from a point. */
export const Burst: React.FC<{x: number; y: number; q: number; r?: number; n?: number; a0?: number; spread?: number; w?: number; c?: string}> = ({x, y, q, r = 60, n = 4, a0 = -Math.PI / 2, spread = 1.6, w = 5, c = BNK.ink}) => (
  <g>
    {Array.from({length: n}).map((_, i) => {
      const a = a0 - spread / 2 + (spread * i) / Math.max(1, n - 1);
      const q1 = seg(q, i * 0.08, 0.6 + i * 0.08);
      const q2 = seg(q, 0.55 + i * 0.06, 1);
      const r0 = r + q2 * 24, r1 = r + 30 + q1 * 6;
      if (q1 <= 0 || q2 >= 1) return null;
      return <line key={i} x1={x + Math.cos(a) * r0} y1={y + Math.sin(a) * r0} x2={x + Math.cos(a) * r1} y2={y + Math.sin(a) * r1} stroke={c} strokeWidth={w} strokeLinecap="round" />;
    })}
  </g>
);

/** Big rounded hill with grass ticks (ink line draws, flat fill wipes with a hard shade band). */
export const Hill: React.FC<{uid: string; pts: Pt[]; draw: number; fill: number; color?: string; tufts?: number; seed?: number}> = ({uid, pts, draw, fill, color = BNK.hill, tufts = 8, seed = 1}) => {
  const top = open(pts);
  const d = top + ` L ${pts[pts.length - 1][0]} ${pts[pts.length - 1][1] + 1600} L ${pts[0][0]} ${pts[0][1] + 1600} Z`;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys);
  const tuftsD = Array.from({length: tufts}).map((_, i) => {
    const k = (i + 0.5) / tufts;
    const ix = Math.min(pts.length - 2, Math.floor(k * (pts.length - 1)));
    const u = k * (pts.length - 1) - ix;
    const px = lerp(pts[ix][0], pts[ix + 1][0], u), py = lerp(pts[ix][1], pts[ix + 1][1], u) + 40 + rnd(seed + i) * 120;
    return `M ${px - 10} ${py} l 6 -14 M ${px} ${py} l 2 -18 M ${px + 10} ${py} l -4 -13`;
  });
  return (
    <g>
      <defs>
        <WipeClip id={`${uid}-w`} q={fill} x0={minX} x1={maxX} y0={minY - 20} y1={minY + 900} slope={0.25} />
        <clipPath id={`${uid}-c`}><path d={d} /></clipPath>
      </defs>
      <path d={d} fill={BNK.paper} opacity={cl(draw * 4)} />
      {fill > 0 && (
        <g clipPath={`url(#${uid}-w)`}>
          <g clipPath={`url(#${uid}-c)`}>
            <path d={d} fill={shade(color, 0.86)} />
            <path d={d} fill={color} transform="translate(-26 26)" />
          </g>
        </g>
      )}
      <Ink d={top} q={draw} w={5} />
      {tuftsD.map((td, i) => <Ink key={i} d={td} q={seg(draw, 0.4 + i * 0.05, 0.7 + i * 0.05)} w={3.4} />)}
    </g>
  );
};

/** Little Roman temple (pediment + columns), drawn in ink with flat stone fill. */
export const Temple: React.FC<{uid: string; x: number; y: number; s?: number; draw: number; fill: number; cols?: number}> = ({uid, x, y, s = 1, draw, fill, cols = 5}) => {
  const W = 260, H = 170;
  const parts: Part[] = [
    {k: 'ped', ord: 0, fill: BNK.stone, shade: true, d: `M ${-W / 2 - 16} -${H} L 0 -${H + 70} L ${W / 2 + 16} -${H} Z`, lines: [`M ${-W / 2 + 30} -${H + 10} L 0 -${H + 52} L ${W / 2 - 30} -${H + 10}`]},
    {k: 'ent', ord: 1, fill: BNK.stone, d: `M ${-W / 2 - 16} -${H} h ${W + 32} v -0 v 22 h ${-(W + 32)} Z`},
    ...Array.from({length: cols}).map((_, i): Part => {
      const cx = -W / 2 + 18 + (i * (W - 36)) / (cols - 1);
      return {k: `c${i}`, ord: 2 + i * 0.3, fill: BNK.white, shade: true, d: `M ${cx - 12} -${H - 22} h 24 v ${H - 34} h -24 Z`, lines: [`M ${cx - 3} -${H - 30} v ${H - 50}`], lineW: 2.4};
    }),
    {k: 'base', ord: 4, fill: BNK.stone, d: `M ${-W / 2 - 22} -12 h ${W + 44} v 12 h ${-(W + 44)} Z`},
  ];
  const {defs, body} = renderParts(parts, {uid, draw, fill, paper: BNK.paper, maxOrd: 5, sd: [6, 4]});
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs><WipeClip id={`${uid}-wipe`} q={fill} x0={-W / 2 - 30} x1={W / 2 + 30} y0={-H - 80} y1={10} />{defs}</defs>
      {body}
    </g>
  );
};

/** Simple flat-roof houses + a wall with arches (the city of Rome, legend-time). */
export const Houses: React.FC<{uid: string; x: number; y: number; s?: number; draw: number; fill: number; n?: number; seed?: number}> = ({uid, x, y, s = 1, draw, fill, n = 4, seed = 3}) => {
  const parts: Part[] = [];
  let cx = 0;
  for (let i = 0; i < n; i++) {
    const w = 90 + rnd(seed + i) * 50, h = 70 + rnd(seed + i * 2.3) * 60;
    const col = [BNK.sand, '#E9B98E', BNK.stone, '#D9A07A'][i % 4];
    parts.push({k: `h${i}`, ord: i * 0.6, fill: col, shade: true, d: `M ${cx} 0 v ${-h} l ${w / 2} -26 l ${w / 2} 26 v ${h} Z`,
      lines: [`M ${cx + w * 0.3} -14 v -28 h 18 v 28`, `M ${cx + w * 0.62} ${-h + 22} h 16 v 16 h -16 Z`], lineW: 3});
    cx += w - 6;
  }
  const {defs, body} = renderParts(parts, {uid, draw, fill, paper: BNK.paper, maxOrd: n, sd: [7, 5]});
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs><WipeClip id={`${uid}-wipe`} q={fill} x0={-20} x1={cx + 20} y0={-200} y1={10} />{defs}</defs>
      {body}
    </g>
  );
};

/** Large flat paper stains (hard-edged, barely darker) — the warm parchment without gradients. */
export const Stains: React.FC<{seed?: number; items: Array<[number, number, number]>}> = ({seed = 1, items}) => (
  <g>
    {items.map(([x, y, r], i) => {
      const pts: Pt[] = Array.from({length: 9}).map((_, k) => {
        const a = (k / 9) * Math.PI * 2;
        const rr = r * (0.75 + rnd(seed + i * 7 + k) * 0.45);
        return [x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8];
      });
      return <path key={i} d={closed(pts)} fill={BNK.stain} />;
    })}
  </g>
);

// ---------- captions ----------
/** Nunito 800 ink text on a flat cream pill (with an ink rim), active word in the accent colour.
 *  Portrait: top 1650, max 952 px. Landscape (useFrame().wide): top 848 (bottom edge ≈ 952, inside the safe area), max 1300 px.
 *  `y` (top), `width` and `size` override. */
export const Caption: React.FC<{t: number; pages: CaptionPage[]; y?: number; width?: number; size?: number}> = ({t, pages, y, width, size = 58}) => {
  const fr = useFrame();
  const pg = pageAt(t, pages);
  if (!pg) return null;
  const top = y ?? fr.pick(1650, 848);
  const q = ae.out(t, pg.start - 0.08, pg.start + 0.18);
  return (
    <div style={{position: 'absolute', left: 64, right: 64, top, display: 'flex', justifyContent: 'center', opacity: cl(q * 3),
      transform: `translateY(${(1 - q) * 16}px) scale(${0.96 + 0.04 * q})`}}>
      <div style={{fontFamily: TEXT, fontWeight: 800, fontSize: size, lineHeight: 1.18, textAlign: 'center', color: BNK.ink, background: BNK.paperLite,
        border: `4px solid ${BNK.ink}`, borderRadius: 999, padding: '12px 38px 16px', maxWidth: width ?? fr.pick(952, 1300)}}>
        {pg.words.map((w, i) => {
          const nx = pg.words[i + 1];
          const on = t >= w.start - 0.03 && (nx ? t < nx.start - 0.03 : t < Math.max(pg.end, w.end + 0.08));
          return (
            <React.Fragment key={i}>
              <span style={{color: on ? BNK.accent : BNK.ink}}>{display(w.word)}</span>
              {i < pg.words.length - 1 ? ' ' : ''}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

/** The heavy title band (Lilita caps, top of frame), letters drop in staggered and leave upward staggered.
 *  Defaults: portrait top 150 / size 104, full width; landscape top 80 / size 96. In 16:9 pass `left` + `width` to set it in a
 *  text column beside the drawing (e.g. left 110, width 700) and `align` 'left' | 'center' | 'right'. */
export const TitleBand: React.FC<{t: number; lines: string[]; inAt: number; outAt: number; top?: number; size?: number; hl?: string; left?: number; width?: number; align?: 'left' | 'center' | 'right'}> = ({
  t, lines, inAt, outAt, top, size, hl, left = 40, width, align = 'center',
}) => {
  const fr = useFrame();
  const sz = size ?? fr.pick(104, 96);
  let n = 0;
  return (
    <div style={{position: 'absolute', left, width: width ?? fr.W - left * 2, top: top ?? fr.pick(150, 80), textAlign: align}}>
      {lines.map((ln, li) => (
        <div key={li} style={{fontFamily: HEAD, fontSize: sz, lineHeight: 1.02, color: BNK.ink, whiteSpace: 'nowrap'}}>
          {ln.split('').map((ch, ci) => {
            const k = n++;
            const qi = ae.back(t, inAt + k * 0.028, inAt + k * 0.028 + 0.42);
            const qo = ae.in(t, outAt + k * 0.008, outAt + k * 0.008 + 0.3);
            const word = ln.split(' ');
            void word;
            const isHl = hl && ln.includes(hl) && ci >= ln.indexOf(hl) && ci < ln.indexOf(hl) + hl.length;
            return (
              <span key={ci} style={{display: 'inline-block', whiteSpace: 'pre', color: isHl ? BNK.accent : BNK.ink, opacity: cl(qi * 3) * (1 - cl(qo * 1.4)),
                transform: `translateY(${(1 - qi) * -50 - qo * 140}px) rotate(${(1 - qi) * (k % 2 ? 9 : -9)}deg)`}}>{ch}</span>
            );
          })}
        </div>
      ))}
    </div>
  );
};

/** An arm reaching into frame (sleeve + forearm + gripping hand) — e.g. the thief's hand. W = wrist, J = shoulder (world). */
export const ReachArm: React.FC<{uid: string; J: Pt; W: Pt; skin?: string; sleeve?: string; stripe?: string; shape?: HandShape; scale?: number}> = ({uid, J, W, skin = SKIN.medium, sleeve = '#2E3340', stripe = BNK.paper, shape = 'hold', scale = 2.1}) => {
  const a = 330, b = 300;
  const {E} = ik(J, W, a, b, 1, 1);
  const fd = nrm(sub(W, E));
  const rot = (Math.atan2(fd[1], fd[0]) * 180) / Math.PI - 90;
  const sl = along(J, E, W, 0.86).P;
  const stripes = (
    <g>
      {Array.from({length: 14}).map((_, i) => {
        const P = along(J, E, W, 0.06 * i + 0.02).P;
        const n = perp(nrm(sub(E, J)));
        return <line key={i} x1={P[0] - n[0] * 60} y1={P[1] - n[1] * 60} x2={P[0] + n[0] * 60} y2={P[1] + n[1] * 60} stroke={stripe} strokeWidth={13} />;
      })}
    </g>
  );
  const parts: Part[] = [
    {k: 'fore', ord: 0, fill: skin, shade: true, d: closed(limbPts(J, E, W, 30, 22, 16))},
    {k: 'slv', ord: 0, fill: sleeve, shade: true, extra: stripes, d: closed([...limbPts(J, E, sl, 36, 30, 27, false)])},
  ];
  const hp = handPaths(shape, -1);
  parts.push({k: 'hand', ord: 0, tf: `translate(${W[0]} ${W[1]}) rotate(${rot}) scale(${scale})`, fill: skin, d: hp.d + (hp.extra ? ' ' + hp.extra : ''), lw: 3, lines: hp.lines, lineW: 2.2});
  const {defs, body} = renderParts(parts, {uid, draw: 1, fill: 1, paper: BNK.paper, maxOrd: 1, sd: [10, 8]});
  return <g><defs>{defs}</defs>{body}</g>;
};

/** Potted plant (set dressing): leaves sway gently on their own phase. */
export const Plant: React.FC<{uid: string; x: number; y: number; s?: number; t: number; draw: number; fill: number; pot?: string; leaf?: string}> = ({uid, x, y, s = 1, t, draw, fill, pot = BNK.terra, leaf = BNK.leaf}) => {
  const leaves: Array<[number, number]> = [[-60, -250], [40, -300], [70, -220], [-20, -330], [-80, -180], [90, -160]];
  const parts: Part[] = [
    {k: 'pot', ord: 0, fill: pot, shade: true, d: 'M -62 -110 L 62 -110 L 48 0 L -48 0 Z', lines: ['M -66 -92 L 66 -92']},
    ...leaves.map(([lx, ly], i): Part => {
      const sw = wiggle(t, 0.35, 3, i + 2);
      const d = `M 0 -104 Q ${lx * 0.4} ${(ly - 104) * 0.5} ${lx} ${ly}`;
      return {k: `l${i}`, ord: 1 + i * 0.25, tf: `rotate(${sw} 0 -104)`, fill: leaf, shade: true,
        d: `M 0 -104 C ${lx * 0.2 - 26} ${ly * 0.5} ${lx - 30 * Math.sign(lx || 1)} ${ly + 40} ${lx} ${ly} C ${lx + 30 * Math.sign(lx || 1)} ${ly + 70} ${lx * 0.3 + 26} ${ly * 0.4} 0 -104 Z`,
        lines: [d], lineW: 2.6};
    }),
  ];
  const {defs, body} = renderParts(parts, {uid, draw, fill, paper: BNK.paper, maxOrd: 3, sd: [7, 5]});
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs><WipeClip id={`${uid}-wipe`} q={fill} x0={-150} x1={150} y0={-360} y1={10} />{defs}</defs>
      <ellipse cx={0} cy={2} rx={70 * cl(draw * 3)} ry={10} fill={BNK.shadow} />
      {body}
    </g>
  );
};

// =====================================================================================================
// SETS — every set piece is a list of Parts (local coords, origin = bottom centre) drawn by <Sketch>,
// so it inherits the same pen draw-on + hard colour wipe as the characters.
// =====================================================================================================
const rectD = (x: number, y: number, w: number, h: number) => `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;

export const Sketch: React.FC<{uid: string; parts: Part[]; x: number; y: number; s?: number; rot?: number; draw: number; fill: number; box: [number, number, number, number]; paper?: string; sd?: Pt; children?: React.ReactNode}> = ({uid, parts, x, y, s = 1, rot = 0, draw, fill, box, paper = BNK.paper, sd = [7, 5], children}) => {
  if (draw <= 0) return null;
  const maxOrd = Math.max(1, ...parts.map((p) => p.ord));
  const {defs, body} = renderParts(parts, {uid, draw, fill, paper, maxOrd, sd});
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <defs><WipeClip id={`${uid}-wipe`} q={fill} x0={box[0]} x1={box[1]} y0={box[2]} y1={box[3]} />{defs}</defs>
      {body}
      {children}
    </g>
  );
};

/** Window with wooden frame, four panes, curtains and a sill; a far hill line seen through the glass. */
export const windowParts = (w = 300, h = 380, curtain: string = BNK.teal): Part[] => [
  {k: 'frame', ord: 0, fill: '#C99A6B', shade: true, d: rectD(-w / 2, -h, w, h)},
  {k: 'glass', ord: 0.5, fill: '#D3E3E6', d: rectD(-w / 2 + 18, -h + 18, w - 36, h - 36), lw: 3.4,
    lines: [`M 0 ${-h + 18} L 0 -18`, `M ${-w / 2 + 18} ${-h / 2} L ${w / 2 - 18} ${-h / 2}`, `M ${-w / 2 + 30} ${-h * 0.3} Q ${-w * 0.15} ${-h * 0.42} 0 ${-h * 0.34} Q ${w * 0.2} ${-h * 0.26} ${w / 2 - 30} ${-h * 0.36}`,
      `M ${-w * 0.3} ${-h * 0.8} l 26 -8 M ${-w * 0.2} ${-h * 0.75} l 18 -6`], lineW: 3},
  {k: 'sill', ord: 1, fill: '#B5865A', d: rectD(-w / 2 - 22, -6, w + 44, 22)},
  {k: 'curL', ord: 1.5, fill: curtain, shade: true, d: `M ${-w / 2 - 34} ${-h - 24} L ${-w / 2 + 40} ${-h - 24} Q ${-w / 2 + 10} ${-h * 0.5} ${-w / 2 + 34} ${-10} L ${-w / 2 - 40} ${-10} Z`,
    lines: [`M ${-w / 2 - 8} ${-h - 20} Q ${-w / 2 - 14} ${-h * 0.5} ${-w / 2 - 18} ${-14}`, `M ${-w / 2 + 16} ${-h - 20} Q ${-w / 2 - 2} ${-h * 0.55} ${-w / 2 + 8} ${-14}`]},
  {k: 'curR', ord: 1.5, fill: curtain, shade: true, d: `M ${w / 2 + 34} ${-h - 24} L ${w / 2 - 40} ${-h - 24} Q ${w / 2 - 10} ${-h * 0.5} ${w / 2 - 34} ${-10} L ${w / 2 + 40} ${-10} Z`,
    lines: [`M ${w / 2 + 8} ${-h - 20} Q ${w / 2 + 14} ${-h * 0.5} ${w / 2 + 18} ${-14}`]},
  {k: 'rod', ord: 2, fill: BNK.brown, d: rectD(-w / 2 - 56, -h - 34, w + 112, 12), lw: 3.4},
];

/** Wall shelf with standing books, one leaning, and a little pot. */
export const shelfParts = (w = 300, cols: string[] = [BNK.terra, BNK.navy, BNK.mustard, BNK.olive, BNK.plum]): Part[] => {
  const parts: Part[] = [{k: 'board', ord: 0, fill: '#B5865A', shade: true, d: rectD(-w / 2, 0, w, 16), lines: [`M ${-w / 2 + 30} 16 l 0 26 l 26 -26`, `M ${w / 2 - 30} 16 l 0 26 l -26 -26`]}];
  let x = -w / 2 + 12;
  cols.forEach((c, i) => {
    const bw = 22 + (i % 3) * 6, bh = 70 + ((i * 37) % 26);
    parts.push({k: `bk${i}`, ord: 1 + i * 0.3, fill: c, shade: true, d: rectD(x, -bh, bw, bh), lines: [`M ${x + 5} ${-bh + 14} l ${bw - 10} 0`], lineW: 2.6, lw: 3.4});
    x += bw + 2;
  });
  parts.push({k: 'lean', ord: 2.6, fill: BNK.teal, shade: true, d: `M ${x + 4} 0 L ${x + 28} 0 L ${x + 52} -64 L ${x + 30} -70 Z`, lw: 3.4});
  parts.push({k: 'pot', ord: 3, fill: BNK.terra, d: `M ${w / 2 - 62} -40 L ${w / 2 - 18} -40 L ${w / 2 - 24} 0 L ${w / 2 - 56} 0 Z`, lw: 3.4});
  parts.push({k: 'potleaf', ord: 3.2, fill: BNK.leaf, d: `M ${w / 2 - 40} -40 C ${w / 2 - 70} -70 ${w / 2 - 60} -96 ${w / 2 - 42} -98 C ${w / 2 - 30} -80 ${w / 2 - 26} -60 ${w / 2 - 40} -40 Z M ${w / 2 - 40} -40 C ${w / 2 - 20} -60 ${w / 2 - 4} -66 ${w / 2 + 2} -58 C ${w / 2 - 6} -46 ${w / 2 - 22} -40 ${w / 2 - 40} -40 Z`, lw: 3});
  return parts;
};

/** Desk with a drawer, a lamp, a stack of books and a mug. */
export const deskParts = (w = 360, h = 300): Part[] => [
  {k: 'legL', ord: 3, fill: '#A87B52', d: rectD(-w / 2 + 14, -h + 20, 22, h - 20)},
  {k: 'legR', ord: 3, fill: '#A87B52', d: rectD(w / 2 - 36, -h + 20, 22, h - 20)},
  {k: 'drawer', ord: 2.5, fill: '#BE9064', shade: true, d: rectD(w / 2 - 150, -h + 20, 128, 90), dots: [[w / 2 - 86, -h + 66]], dotR: 6},
  {k: 'top', ord: 2, fill: '#C99A6B', shade: true, d: rectD(-w / 2, -h, w, 24)},
  {k: 'books', ord: 1, fill: BNK.navy, d: rectD(-w / 2 + 30, -h - 26, 96, 26), lw: 3.4, lines: [`M ${-w / 2 + 36} ${-h - 13} l 84 0`], lineW: 2.4},
  {k: 'book2', ord: 1.2, fill: BNK.mustard, d: rectD(-w / 2 + 40, -h - 48, 80, 22), lw: 3.4},
  {k: 'mug', ord: 1.4, fill: BNK.white, shade: true, d: `M ${-w / 2 + 150} ${-h - 46} h 34 v 46 h -34 Z`, lw: 3.4, lines: [`M ${-w / 2 + 184} ${-h - 38} q 16 0 16 14 q 0 14 -16 14`], lineW: 3.2},
  {k: 'lampBase', ord: 0.6, fill: BNK.ink, inkFill: true, d: `M ${w / 2 - 110} ${-h} q 34 -18 68 0 Z`},
  {k: 'lampArm', ord: 0.4, d: `M ${w / 2 - 76} ${-h - 8} L ${w / 2 - 110} ${-h - 110} L ${w / 2 - 50} ${-h - 170}`, lw: 6, noOutline: false},
  {k: 'shade', ord: 0, fill: BNK.mustard, shade: true, d: `M ${w / 2 - 84} ${-h - 196} L ${w / 2 - 30} ${-h - 210} L ${w / 2 + 8} ${-h - 140} L ${w / 2 - 64} ${-h - 120} Z`},
];

/** Oval rug with a border stripe. */
export const rugParts = (w = 520, c: string = BNK.terra, c2: string = BNK.mustard): Part[] => [
  {k: 'rug', ord: 0, fill: c, d: ellD(0, 0, w / 2, 34), lw: 4},
  {k: 'rug2', ord: 0.5, fill: c2, d: ellD(0, 0, w / 2 - 34, 20), lw: 3},
];

/** Evidence board: cork with wooden frame, the torn strip, a "?" card and a silhouette photo joined by red string. */
export const boardParts = (w = 560, h = 340): Part[] => [
  {k: 'frame', ord: 0, fill: '#A87B52', shade: true, d: rectD(-w / 2, -h, w, h)},
  {k: 'cork', ord: 0.4, fill: '#D9B98A', d: rectD(-w / 2 + 16, -h + 16, w - 32, h - 32), lw: 3.2,
    dots: [[-w * 0.3, -h * 0.25], [-w * 0.1, -h * 0.8], [w * 0.15, -h * 0.2], [w * 0.38, -h * 0.75], [w * 0.05, -h * 0.55]], dotR: 3},
  {k: 'strip', ord: 1, fill: BNK.paperLite, d: `M ${-w * 0.42} ${-h * 0.62} L ${-w * 0.36} ${-h * 0.66} L ${-w * 0.3} ${-h * 0.61} L ${-w * 0.24} ${-h * 0.66} L ${-w * 0.18} ${-h * 0.61} L ${-w * 0.12} ${-h * 0.66} L ${-w * 0.1} ${-h * 0.42} L ${-w * 0.42} ${-h * 0.38} Z`, lw: 3.4,
    lines: [rectD(-w * 0.39, -h * 0.57, w * 0.1, h * 0.13), rectD(-w * 0.27, -h * 0.58, w * 0.1, h * 0.13)], lineW: 2.6},
  {k: 'photo', ord: 1.5, fill: BNK.white, d: rectD(w * 0.14, -h * 0.86, w * 0.26, h * 0.56), lw: 3.4},
  {k: 'sil', ord: 1.7, fill: '#3A332D', inkFill: true, d: `M ${w * 0.27} ${-h * 0.76} a ${w * 0.045} ${w * 0.05} 0 1 1 0.1 0 Z M ${w * 0.18} ${-h * 0.4} q ${w * 0.09} ${-h * 0.26} ${w * 0.18} 0 Z`},
  {k: 'card', ord: 2, fill: BNK.white, d: rectD(-w * 0.06, -h * 0.4, w * 0.18, h * 0.3), lw: 3.4},
  {k: 'string', ord: 2.5, d: `M ${-w * 0.26} ${-h * 0.64} Q ${-w * 0.05} ${-h * 0.5} ${w * 0.03} ${-h * 0.38} M ${w * 0.03} ${-h * 0.38} Q ${w * 0.12} ${-h * 0.62} ${w * 0.27} ${-h * 0.84}`, lw: 4},
];

/** Cypress (tall flame) or umbrella pine. */
export const treeParts = (kind: 'cypress' | 'pine', hgt = 220): Part[] => kind === 'cypress'
  ? [
    {k: 'trunk', ord: 1, fill: BNK.brown, d: rectD(-7, -26, 14, 26), lw: 3.4},
    {k: 'crown', ord: 0, fill: '#557A3E', shade: true, d: `M 0 ${-hgt} C 26 ${-hgt * 0.7} 34 ${-hgt * 0.3} 22 -22 L -22 -22 C -34 ${-hgt * 0.3} -26 ${-hgt * 0.7} 0 ${-hgt} Z`,
      lines: [`M -6 ${-hgt * 0.7} q 6 10 4 24`, `M 8 ${-hgt * 0.45} q -4 12 0 24`], lineW: 2.6},
  ]
  : [
    {k: 'trunk', ord: 1, fill: BNK.brown, d: `M -8 0 C -6 ${-hgt * 0.4} 4 ${-hgt * 0.62} 18 ${-hgt * 0.76} L 26 ${-hgt * 0.72} C 14 ${-hgt * 0.6} 8 ${-hgt * 0.4} 10 0 Z`, lw: 3.4},
    {k: 'crown', ord: 0, fill: BNK.leaf, shade: true, d: closed([[-hgt * 0.4, -hgt * 0.7], [-hgt * 0.42, -hgt * 0.86], [-hgt * 0.22, -hgt * 1.02], [hgt * 0.06, -hgt * 1.08], [hgt * 0.34, -hgt * 1.04], [hgt * 0.54, -hgt * 0.9], [hgt * 0.56, -hgt * 0.72], [hgt * 0.2, -hgt * 0.64], [-hgt * 0.1, -hgt * 0.66]]),
      lines: [open([[-hgt * 0.2, -hgt * 0.8], [0, -hgt * 0.86], [hgt * 0.2, -hgt * 0.8]]), open([[hgt * 0.1, -hgt * 0.94], [hgt * 0.32, -hgt * 0.9]])], lineW: 2.6},
  ];

/** A sheep (Romulus the shepherd): woolly blob, dark face and legs. */
export const sheepParts = (): Part[] => {
  const wool: Pt[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 ? 1 : 1.14;
    wool.push([Math.cos(a) * 46 * r, -40 + Math.sin(a) * 28 * r]);
  }
  return [
    {k: 'legs', ord: 2, d: 'M -26 -20 L -28 0 M -8 -18 L -8 0 M 14 -18 L 15 0 M 30 -20 L 32 0', lw: 6},
    {k: 'wool', ord: 0, fill: BNK.white, shade: true, d: closed(wool)},
    {k: 'face', ord: 0.5, fill: '#3A332D', inkFill: true, d: `M -44 -60 C -66 -60 -72 -40 -62 -30 C -54 -24 -42 -32 -40 -44 Z`},
    {k: 'ear', ord: 0.7, fill: '#3A332D', inkFill: true, d: 'M -46 -58 L -30 -64 L -36 -54 Z'},
  ];
};

/** City wall: stone face with brick lines, crenellations on top and an arched gate (origin = top-left of the wall). */
export const wallParts = (w = 700, h = 110, gateX = 0.4): Part[] => {
  const teeth: string[] = [];
  for (let x = 0; x < w - 20; x += 44) teeth.push(rectD(x, -26, 26, 26));
  const bricks: string[] = [];
  for (let r = 0; r < 3; r++) for (let x = (r % 2) * 30; x < w - 40; x += 70) bricks.push(`M ${x + 8} ${20 + r * 30} l 40 0`);
  const gx = w * gateX;
  return [
    {k: 'teeth', ord: 1, fill: BNK.stone, d: teeth.join(' '), lw: 3.4},
    {k: 'face', ord: 0, fill: BNK.stone, shade: true, d: rectD(0, 0, w, h), lines: bricks, lineW: 2.6},
    {k: 'gate', ord: 0.5, fill: '#3A332D', inkFill: true, d: `M ${gx - 34} ${h} L ${gx - 34} ${h - 52} A 34 34 0 0 1 ${gx + 34} ${h - 52} L ${gx + 34} ${h} Z`},
  ];
};

/** Small drawn birds flapping slowly (≤ 1.1 Hz) along a drift path. */
export const Birds: React.FC<{t: number; x: number; y: number; n?: number; q?: number; seed?: number; vx?: number}> = ({t, x, y, n = 4, q = 1, seed = 1, vx = 22}) => (
  <g opacity={cl(q * 2)}>
    {Array.from({length: n}).map((_, i) => {
      const bx = x + i * 70 + rnd(seed + i) * 40 + t * vx, by = y + (rnd(seed * 3 + i) - 0.5) * 60 + wiggle(t, 0.25, 8, seed + i);
      const f = Math.sin(2 * Math.PI * (0.9 + 0.2 * rnd(seed + i * 7)) * t + i * 1.7);
      const s = 0.8 + rnd(seed + i * 2.2) * 0.5;
      return <Ink key={i} d={`M ${bx - 22 * s} ${by - 8 * s * f} Q ${bx - 10 * s} ${by - 12 * s * f - 4} ${bx} ${by} Q ${bx + 10 * s} ${by - 12 * s * f - 4} ${bx + 22 * s} ${by - 8 * s * f}`} q={q} w={3.6} />;
    })}
  </g>
);

/** Flat cloud with ink outline, drifting slowly. */
export const Cloud: React.FC<{x: number; y: number; s?: number; draw: number; t: number}> = ({x, y, s = 1, draw, t}) => {
  if (draw <= 0) return null;
  const d = 'M -120 0 C -150 0 -150 -44 -112 -46 C -110 -84 -50 -96 -30 -64 C -10 -104 70 -100 74 -52 C 120 -60 136 -6 104 0 Z';
  return (
    <g transform={`translate(${x + t * 6} ${y}) scale(${s})`}>
      <path d={d} fill={BNK.paperLite} opacity={cl(draw * 4)} />
      <Ink d={d} q={draw} w={4} />
    </g>
  );
};

/** Chimney smoke: puffs rise, grow and fade in a smooth loop (no popping). */
export const Smoke: React.FC<{t: number; x: number; y: number; q: number; seed?: number}> = ({t, x, y, q, seed = 1}) => (
  <g opacity={cl(q * 2)}>
    {[0, 1, 2].map((i) => {
      const ph = ((t * 0.42 + i / 3 + rnd(seed) * 0.3) % 1 + 1) % 1;
      const r = 7 + ph * 16;
      const op = Math.sin(ph * Math.PI);
      return <circle key={i} cx={x + Math.sin(ph * 3 + seed) * 12 + ph * 18} cy={y - ph * 120} r={r} fill={BNK.paperLite} stroke={BNK.ink} strokeWidth={3} opacity={op} />;
    })}
  </g>
);

/** River band with ink banks and ripples. */
export const River: React.FC<{uid: string; top: Pt[]; bottom: Pt[]; draw: number; fill: number; t: number}> = ({uid, top, bottom, draw, fill, t}) => {
  const d = open(top) + ' L ' + bottom.slice().reverse().map((p) => p.join(' ')).join(' L ') + ' Z';
  const xs = top.map((p) => p[0]);
  return (
    <g>
      <defs><WipeClip id={`${uid}-w`} q={fill} x0={Math.min(...xs)} x1={Math.max(...xs)} y0={Math.min(...top.map((p) => p[1])) - 50} y1={Math.max(...bottom.map((p) => p[1])) + 50} /></defs>
      <path d={d} fill={BNK.paper} opacity={cl(draw * 4)} />
      {fill > 0 && <g clipPath={`url(#${uid}-w)`}><path d={d} fill={BNK.sky} /></g>}
      <Ink d={open(top)} q={draw} w={4.5} />
      <Ink d={open(bottom)} q={draw} w={4.5} />
      {[0, 1, 2, 3].map((i) => {
        const k = (i + 0.5) / 4;
        const ix = Math.min(top.length - 2, Math.floor(k * (top.length - 1)));
        const px = lerp(top[ix][0], top[ix + 1][0], 0.5) + wiggle(t, 0.2, 10, i), py = (lerp(top[ix][1], top[ix + 1][1], 0.5) + lerp(bottom[ix][1], bottom[ix + 1][1], 0.5)) / 2;
        return <Ink key={i} d={`M ${px - 30} ${py} q 15 -8 30 0 q 15 8 30 0`} q={seg(draw, 0.5, 1)} w={3} c="#3E5779" />;
      })}
    </g>
  );
};

// =====================================================================================================
// ONE CANVAS + GLIDING CAMERA (v1.19) — the genre never cuts: every scene is drawn somewhere on one big paper and the
// camera travels to it (earlier drawings stay). Frame-aware: the canvas is the composition size (portrait or landscape).
// =====================================================================================================
export type InkCam = {x: number; y: number; s: number};
/** A camera key: [time s, world x, world y, scale]. (x, y) lands at the frame centre. */
export type CamKey = [number, number, number, number];

const pchip = (xs: number[], ys: number[]) => {
  const n = xs.length;
  const h = xs.slice(1).map((x, i) => x - xs[i]);
  const dl = ys.slice(1).map((y, i) => (y - ys[i]) / h[i]);
  const m = new Array(n).fill(0);
  m[0] = dl[0]; m[n - 1] = dl[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (dl[i - 1] * dl[i] <= 0) m[i] = 0;
    else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / dl[i - 1] + w2 / dl[i]); }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const u = (x - xs[i]) / h[i], u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h[i] * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h[i] * m[i + 1];
  };
};

/**
 * The BATIN camera: key poses interpolated per axis with a monotone cubic (PCHIP — continuous position and speed, no
 * overshoot), then Gaussian-smoothed in time (continuous acceleration: no departure snap), plus a slow circular float so
 * the picture never parks. Build it once at module level: `const cam = glideCam(KEYS)`; then `cam(t)` per frame.
 * Keys sorted by time; at least two. `float` = drift amplitude in world px (0 = none), `zoom` = breathing scale amount.
 */
export const glideCam = (keys: CamKey[], o: {float?: number; zoom?: number; smooth?: number} = {}) => {
  const KT = keys.map((k) => k[0]);
  const CX = pchip(KT, keys.map((k) => k[1])), CY = pchip(KT, keys.map((k) => k[2])), CS = pchip(KT, keys.map((k) => Math.log(k[3])));
  const sig = o.smooth ?? 0.2;
  const SM = Array.from({length: 17}, (_, k) => {
    const off = ((k - 8) * sig * 2.2) / 8;
    return {off, w: Math.exp(-(off * off) / (2 * sig * sig))};
  });
  const SMW = SM.reduce((a, k) => a + k.w, 0);
  const fl = o.float ?? 52, zm = o.zoom ?? 0.028;
  return (t: number): InkCam => {
    let x = 0, y = 0, ls = 0;
    for (const {off, w} of SM) { x += CX(t + off) * w; y += CY(t + off) * w; ls += CS(t + off) * w; }
    x /= SMW; y /= SMW; ls /= SMW;
    return {
      x: x + fl * Math.cos((2 * Math.PI * t) / 10.5),
      y: y + fl * 0.77 * Math.sin((2 * Math.PI * t) / 10.5),
      s: Math.exp(ls) * (1 + zm * Math.sin((2 * Math.PI * t) / 10 + 2) + zm * 0.29 * Math.sin((2 * Math.PI * t) / 4.3 + 1)),
    };
  };
};

/** World box [x0, y0, x1, y1] on screen (+ margin)? Use it to skip drawing regions the camera cannot see. */
export const inView = (cam: InkCam, b: [number, number, number, number], W: number, H: number, m = 160) => {
  const hw = W / 2 / cam.s + m, hh = H / 2 / cam.s + m;
  return b[2] > cam.x - hw && b[0] < cam.x + hw && b[3] > cam.y - hh && b[1] < cam.y + hh;
};

/** The paper canvas: an SVG the size of the composition with the camera applied; children are drawn in world coords. */
export const InkCanvas: React.FC<{cam: InkCam; children?: React.ReactNode; paper?: string; stains?: Array<[number, number, number]>}> = ({cam, children, paper = BNK.paper, stains}) => {
  const fr = useFrame();
  const vw = fr.W / cam.s, vh = fr.H / cam.s;
  return (
    <svg width={fr.W} height={fr.H} style={{position: 'absolute', left: 0, top: 0}}>
      <g transform={`translate(${fr.W / 2} ${fr.H / 2}) scale(${cam.s}) translate(${-cam.x} ${-cam.y})`}>
        <rect x={cam.x - vw} y={cam.y - vh} width={vw * 2} height={vh * 2} fill={paper} />
        {stains && <Stains items={stains} seed={4} />}
        {children}
      </g>
    </svg>
  );
};

// =====================================================================================================
// CAST SHEET (v1.19) — "karakter bisa diganti": the same rig in six castings with name labels, on the look's paper.
// Portrait 3 × 2, landscape one row of six. Pass `cast` (≤ 6 BatinLook objects) to show a buyer's own lineup.
// =====================================================================================================
export const BatinCastSheet: React.FC<{cast?: BatinLook[]; t?: number; title?: string}> = ({cast, t = 0, title = 'KARAKTER BISA DIGANTI'}) => {
  useBatinFonts();
  const fr = useFrame();
  const list = (cast ?? [BATIN_CAST.raka, BATIN_CAST.sari, BATIN_CAST.pakHarjo, BATIN_CAST.dimas, BATIN_CAST.wulan, BATIN_CAST.bluma]).slice(0, 6);
  const moods: BatinMood[] = ['smile', 'smile', 'proud', 'grin', 'think', 'proud'];
  const slot = (i: number) => {
    if (fr.wide) {
      const cw = (fr.W - 220) / list.length;
      return {x: 110 + cw * (i + 0.5), y: 905, s: 0.86};
    }
    const col = i % 3, row = Math.floor(i / 3);
    return {x: 190 + col * 350, y: 940 + row * 820, s: 0.98};
  };
  return (
    <div style={{position: 'absolute', inset: 0, background: BNK.paper}}>
      <svg width={fr.W} height={fr.H} style={{position: 'absolute', left: 0, top: 0}}>
        <Stains items={fr.wide ? [[260, 360, 260], [1500, 700, 320], [900, 240, 200]] : [[180, 400, 260], [900, 1300, 320], [300, 1700, 220]]} />
        <BigWord x={fr.cx} y={fr.pick(190, 130)} text={title} q={1} size={fr.pick(80, 84)} />
        {list.map((L, i) => {
          const p = slot(i);
          return (
            <g key={`${L.name}${i}`}>
              <Person look={L} t={t + i * 0.7} x={p.x} y={p.y} s={p.s} uid={`cast${i}`} seed={i + 1} pose={{mood: moods[i], turn: i % 2 ? -0.3 : 0.3}} />
              <text x={p.x} y={p.y + 64} textAnchor="middle" fontFamily={HAND} fontWeight={700} fontSize={44} fill={BNK.ink}>{L.name}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
