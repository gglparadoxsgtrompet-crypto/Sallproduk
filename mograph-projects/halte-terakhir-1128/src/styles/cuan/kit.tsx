import React from 'react';
import {AbsoluteFill} from 'remotion';
import {CaptionPage} from '../../components/WordCaptions';
import {display, pageAt, rnd, spline, StyleFonts, useFrame, useTime} from '../shared';
import {ae, squash, wiggle} from '../motion';

// CUAN kit — deadpan finance cartoon (stickman-finance genre): pure white, fat black marker outlines around flat fills,
// a deadpan mascot with dot eyes + flat mouth, dumb literal props (coin stacks, rupiah bills, celengan), hand-lettered
// marker caps. Everything is drawn by code; every wobbly outline is seeded once (never re-randomised per frame).
//   geometry: wob / wEll / wLine / wRect (seeded, cached), drawOn / drawSeg, blinkAt
//   cast:     CuanLook + CUAN_CAST presets + kaya() swap, CuanPose, <Critter> (the one rig), <CuanCastSheet> (lineup)
//   money:    Coin, Bill, CoinStack, CoinPile, Column, ThiefArm
//   type:     Letters (hand-lettered, written on), Slam, Arrow, QMark, Sparkle, MarkerLine, Caption
// Scene pieces (cameras, cart, island, press, comedy, data) live in ./sets. Landscape: Caption and CuanCastSheet read
// useFrame(); everything else is placed by the caller in world coordinates (see sets.tsx › framed).

export type Pt = [number, number];
export const CU = {
  bg: '#FFFFFF', ink: '#161616', gold: '#F6C431', goldDark: '#D99D17', goldLight: '#FFDD63', green: '#27AE4A', greenDark: '#1C8236',
  red: '#E0392D', grey: '#EEEEEE', greyLine: '#CFCFCF', shadow: '#EBEBEB', cream: '#F6F1E5', creamDark: '#E2D7BF', wood: '#C9945A',
  sil: '#2C2C2C',
};
export const HAND = "'Cuan Hand', cursive";
export const TEXT = "'Cuan Text', sans-serif";
export const LW = 7; // marker outline width at scale 1
const PLACARD_INK = '#161616';
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// ---------- seeded wobbly geometry (cached: same input → same path, never boils) ----------
const PATHS = new Map<string, string>();
const memo = (key: string, make: () => string) => {
  let d = PATHS.get(key);
  if (d === undefined) { d = make(); PATHS.set(key, d); }
  return d;
};
/** Closed (or open) marker path through points, jittered once by seed. */
export const wob = (key: string, pts: Pt[], seed = 1, amt = 2.5, closed = true) =>
  memo(`w|${key}|${seed}|${amt}|${closed}`, () => {
    const j: Pt[] = pts.map(([x, y], i) => [x + (rnd(seed + i * 3.7) - 0.5) * amt * 2, y + (rnd(seed + i * 9.1) - 0.5) * amt * 2]);
    return spline(j, closed) + (closed ? ' Z' : '');
  });
/** Wobbly ellipse. */
export const wEll = (cx: number, cy: number, rx: number, ry: number, seed = 1, amt = 0.035, n = 14) =>
  memo(`e|${cx}|${cy}|${rx}|${ry}|${seed}|${amt}`, () => {
    const pts: Pt[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const k = 1 + (rnd(seed + i * 1.9) - 0.5) * amt * 2;
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    return spline(pts, true) + ' Z';
  });
/** Wobbly line a→b (open). */
export const wLine = (a: Pt, b: Pt, seed = 1, amt = 3, n = 4) =>
  memo(`l|${a}|${b}|${seed}|${amt}|${n}`, () => {
    const pts: Pt[] = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, j = i === 0 || i === n ? 0.3 : 1;
      pts.push([a[0] + (b[0] - a[0]) * k + (rnd(seed + i * 3.1) - 0.5) * amt * 2 * j, a[1] + (b[1] - a[1]) * k + (rnd(seed + i * 7.7) - 0.5) * amt * 2 * j]);
    }
    return spline(pts);
  });
/** Rounded-ish wobbly rectangle. */
export const wRect = (x: number, y: number, w: number, h: number, seed = 1, amt = 2.2) =>
  wob(`r${x},${y},${w},${h}`, [[x, y + 6], [x + 6, y], [x + w / 2, y - 1], [x + w - 6, y], [x + w, y + 6], [x + w + 1, y + h / 2], [x + w, y + h - 6],
    [x + w - 6, y + h], [x + w / 2, y + h + 1], [x + 6, y + h], [x, y + h - 6], [x - 1, y + h / 2]], seed, amt);

/** Props that draw an SVG stroke on from 0 to 1 (pathLength-normalised). */
export const drawOn = (q: number) => ({pathLength: 1, strokeDasharray: '1 2', strokeDashoffset: 1 - q, opacity: q <= 0.002 ? 0 : 1});
/** Show only the [a, b] part of a stroke (for speed lines that draw on and then off). */
export const drawSeg = (a: number, b: number) => ({pathLength: 1, strokeDasharray: `${Math.max(0.0001, b - a)} 2`, strokeDashoffset: -a, opacity: b - a <= 0.002 ? 0 : 1});

/** Irregular deadpan blink: 0 (open) … 1 (shut), ≤ 0.11 s, every 2–4 s. */
export const blinkAt = (t: number, seed: number) => {
  let x = 0.5 + rnd(seed) * 1.8;
  for (let i = 0; i < 24 && x < t + 0.2; i++) {
    const d = t - x;
    if (d >= 0 && d < 0.11) return d < 0.04 ? d / 0.04 : d < 0.06 ? 1 : 1 - (d - 0.06) / 0.05;
    x += 2 + rnd(seed + i * 5.3) * 2;
  }
  return 0;
};

// ---------- the character look (everything visual) ----------
export type Species = 'kapibara' | 'kucing' | 'beruang' | 'ayam' | 'manusia';
export type Outfit = 'none' | 'kaos' | 'kemeja' | 'jas' | 'batik' | 'toga';
export type Headwear = 'none' | 'laurel' | 'caping' | 'peci' | 'topiTinggi' | 'helm' | 'kerudung' | 'daun' | 'pesta';
export type HandProp = 'none' | 'koper' | 'uang' | 'koin' | 'tongkat' | 'celengan';
export type CuanLook = {
  species: Species;
  fur: string; furDark: string; // fur / skin + one flat darker patch (snout, feet)
  belly?: string; muzzle?: string; // chest crescent (beruang), light muzzle (kucing/beruang)
  eyes: 'titik' | 'ngantuk' | 'bulat';
  hair?: 'none' | 'pendek' | 'panjang' | 'keriting'; hairColor?: string; // manusia
  build?: number; // torso width factor (0.85 kurus … 1.15 gemuk)
  outfit: Outfit; outfitColor: string; outfitDark?: string; pants?: string;
  headwear: Headwear; hatColor?: string;
  glasses?: boolean; tie?: string; goldChain?: boolean; cloak?: string;
  shades?: boolean; // black "rich" sunglasses (over the eyes)
  apron?: string; // celemek colour (tukang gorengan, warung)
  prop: HandProp;
};
/** Casting swap helper: the same character, "suddenly rich" (shades + gold chain). */
export const kaya = (L: CuanLook): CuanLook => ({...L, shades: true, goldChain: true});

export const CUAN_CAST: Record<string, CuanLook> = {
  /** default mascot: Kapi the deadpan capybara */
  kapi: {species: 'kapibara', fur: '#A9714A', furDark: '#7C4E2F', eyes: 'titik', outfit: 'kaos', outfitColor: '#E5483A', headwear: 'none', prop: 'none'},
  juragan: {species: 'kapibara', fur: '#9C6A44', furDark: '#6F4729', eyes: 'titik', outfit: 'jas', outfitColor: '#2A4796', outfitDark: '#1A2E68',
    pants: '#2B2F3A', tie: '#D93A30', goldChain: true, headwear: 'topiTinggi', hatColor: '#1E1E22', prop: 'uang', build: 1.08},
  petani: {species: 'kapibara', fur: '#B07A50', furDark: '#80532F', eyes: 'ngantuk', outfit: 'kaos', outfitColor: '#3E9B4F', headwear: 'caping',
    hatColor: '#E2B65A', prop: 'none'},
  buSiti: {species: 'manusia', fur: '#C98A5E', furDark: '#9E6440', eyes: 'titik', outfit: 'batik', outfitColor: '#B5542D', outfitDark: '#6E2E14',
    pants: '#3A3A48', headwear: 'kerudung', hatColor: '#2E8C7E', prop: 'celengan', build: 0.92},
  mangOjol: {species: 'kucing', fur: '#E89A3C', furDark: '#B86A1F', muzzle: '#FFF3DE', eyes: 'bulat', outfit: 'kemeja', outfitColor: '#D9A227',
    outfitDark: '#A87B14', pants: '#2F3340', headwear: 'helm', hatColor: '#26366E', prop: 'koin'},
  ayamJago: {species: 'ayam', fur: '#FFFFFF', furDark: '#E9E2D6', eyes: 'titik', outfit: 'batik', outfitColor: '#2F5DA8', outfitDark: '#1B3466',
    headwear: 'peci', hatColor: '#1D1D22', glasses: true, prop: 'koin'},
  akuntan: {species: 'beruang', fur: '#3B2F2A', furDark: '#241B18', belly: '#EDB44F', muzzle: '#D9A86A', eyes: 'titik', outfit: 'kemeja',
    outfitColor: '#F4F4F4', outfitDark: '#D6D6D6', pants: '#3A3F55', tie: '#2A4796', glasses: true, headwear: 'none', prop: 'koper', build: 1.12},
  romulus: {species: 'kapibara', fur: '#9A6340', furDark: '#6E4428', eyes: 'ngantuk', outfit: 'toga', outfitColor: '#F6F1E5', outfitDark: '#E2D7BF',
    cloak: '#C4362C', headwear: 'laurel', hatColor: '#3FA34D', prop: 'tongkat'},
  /** tukang gorengan: kaos + celemek + peci */
  tukangGorengan: {species: 'kapibara', fur: '#B27B52', furDark: '#835532', eyes: 'titik', outfit: 'kaos', outfitColor: '#3E8ED0', apron: '#FFFFFF',
    headwear: 'peci', hatColor: '#1D1D22', prop: 'none', build: 1.06},
  /** kepala pulau: batik + leaf crown */
  kepalaPulau: {species: 'kapibara', fur: '#8E5B3A', furDark: '#643E24', eyes: 'ngantuk', outfit: 'batik', outfitColor: '#C4362C', outfitDark: '#7A1E17',
    headwear: 'daun', hatColor: '#3FA34D', prop: 'none', build: 1.12},
  /** bankir bank sentral: jas + kacamata, calm */
  bankir: {species: 'kapibara', fur: '#A06C46', furDark: '#734A2C', eyes: 'ngantuk', outfit: 'jas', outfitColor: '#34405E', outfitDark: '#222B42',
    pants: '#2B2F3A', tie: '#2E8C5A', glasses: true, headwear: 'none', prop: 'none'},
  /** warga pulau (crowd base) */
  warga: {species: 'kapibara', fur: '#A9714A', furDark: '#7C4E2F', eyes: 'titik', outfit: 'kaos', outfitColor: '#F0A93B', headwear: 'none', prop: 'none'},
  /** ibu warung (manusia) */
  ibuWarung: {species: 'manusia', fur: '#D7A07A', furDark: '#B07850', eyes: 'titik', hair: 'panjang', hairColor: '#2A1E1A', outfit: 'kaos', outfitColor: '#E07AA0',
    apron: '#F6F1E5', headwear: 'none', prop: 'none'},
};

export type CuanPose = {
  handL?: Pt; handR?: Pt; bendL?: number; bendR?: number; // hand targets in character space (feet = 0,0; up = −y)
  head?: number; lean?: number; sit?: boolean;
  eyes?: 'open' | 'half' | 'closed'; gaze?: Pt; mouth?: 'datar' | 'cemberut' | 'senyum' | 'o';
  squash?: Pt; silhouette?: boolean; placard?: string; tag?: string; prop?: boolean; blink?: number; breathe?: number; sweat?: number; // 0..1 sweat drop slides down the brow
  /** anything held in a hand, drawn in character space at the hand (under the fingers, so the hand really holds it) */
  holdL?: React.ReactNode; holdR?: React.ReactNode;
  /** walk cycle phase (in cycles; legs swing, feet lift) — the caller moves x and adds the bob */
  walk?: number;
};

// ---------- rig constants ----------
const SH_Y = -282, HIP_Y = -95, NECK_Y = -312, UA = 84, FA = 80, TW = 40;
const TORSO: Pt[] = [[-112, -105], [-122, -170], [-112, -240], [-88, -296], [-40, -322], [0, -326], [40, -322], [88, -296], [112, -240], [122, -170], [112, -105], [70, -82], [0, -76], [-70, -82]];
const torsoD = (bw: number) => wob(`torso${bw}`, TORSO.map(([x, y]) => [x * bw, y] as Pt), 11, 2.2);

const ik = (s: Pt, h: Pt, bend: number): [Pt, Pt] => {
  const dx = h[0] - s[0], dy = h[1] - s[1];
  let d = Math.hypot(dx, dy);
  const maxd = UA + FA - 2;
  let hx = h[0], hy = h[1];
  if (d > maxd) { hx = s[0] + (dx / d) * maxd; hy = s[1] + (dy / d) * maxd; d = maxd; }
  d = Math.max(d, 24);
  const a = Math.acos(Math.max(-1, Math.min(1, (UA * UA + d * d - FA * FA) / (2 * UA * d))));
  const ea = Math.atan2(hy - s[1], hx - s[0]) + bend * a;
  return [[s[0] + Math.cos(ea) * UA, s[1] + Math.sin(ea) * UA], [hx, hy]];
};
const pl = (pts: Pt[]) => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
/** Limb: an outlined tube (ink under, colour over). */
const Tube: React.FC<{pts: Pt[]; w: number; fill: string; lw?: number; ink?: string}> = ({pts, w, fill, lw = LW, ink = CU.ink}) => (
  <>
    <polyline points={pl(pts)} fill="none" stroke={ink} strokeWidth={w + lw * 2} strokeLinecap="round" strokeLinejoin="round" />
    <polyline points={pl(pts)} fill="none" stroke={fill} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
  </>
);
const along = (a: Pt, b: Pt, k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

type Pal = ReturnType<typeof palette>;
const palette = (L: CuanLook, sil?: boolean) => {
  const f = (c: string) => (sil ? CU.sil : c);
  return {
    fur: f(L.fur), furDark: f(L.furDark), belly: f(L.belly ?? L.furDark), muzzle: f(L.muzzle ?? L.furDark), outfit: f(L.outfitColor),
    outfitDark: f(L.outfitDark ?? L.furDark), pants: L.pants ? f(L.pants) : undefined, hat: f(L.hatColor ?? '#222222'), hair: f(L.hairColor ?? '#222222'),
    tie: f(L.tie ?? CU.red), cloak: L.cloak ? f(L.cloak) : undefined, gold: f(CU.gold), goldDark: f(CU.goldDark), white: f('#FFFFFF'),
    green: f(CU.green), greenDark: f(CU.greenDark), red: f(CU.red), feat: sil ? CU.sil : CU.ink, ink: sil ? CU.sil : CU.ink, band: sil ? CU.sil : '#3D3D46', pink: f('#F2A7A0'), orange: f('#F2A13A'), shoe: f('#2A2A2A'),
    wood: f('#7A4A2A'), terra: f('#C8643C'), apron: L.apron ? f(L.apron) : undefined,
  };
};

// ---------- heads (local: neck = 0,0, facing right) ----------
type HeadSpec = {shape: Pt[]; eyes: [Pt, Pt]; mouth: [Pt, Pt]; top: Pt; topW: number};
const HEADS: Record<Species, HeadSpec> = {
  kapibara: {
    shape: [[-78, -14], [-98, -70], [-98, -128], [-80, -174], [-42, -198], [20, -204], [82, -198], [132, -180], [166, -150], [182, -110], [180, -66], [160, -30], [112, -8], [30, 2], [-30, 2]],
    eyes: [[18, -158], [66, -162]], mouth: [[124, -36], [158, -34]], top: [30, -202], topW: 220,
  },
  kucing: {
    shape: [[-96, -60], [-98, -120], [-78, -175], [-30, -208], [30, -212], [84, -190], [118, -145], [126, -95], [112, -45], [70, -12], [10, 2], [-55, -10]],
    eyes: [[24, -128], [86, -130]], mouth: [[92, -58], [116, -56]], top: [16, -206], topW: 205,
  },
  beruang: {
    shape: [[-98, -55], [-102, -118], [-80, -172], [-30, -206], [32, -210], [86, -186], [118, -140], [126, -92], [112, -42], [70, -8], [10, 4], [-58, -10]],
    eyes: [[12, -130], [70, -134]], mouth: [[94, -50], [120, -48]], top: [12, -204], topW: 205,
  },
  ayam: {
    shape: [[-70, -40], [-78, -100], [-60, -152], [-18, -182], [30, -184], [70, -160], [90, -115], [86, -68], [60, -30], [10, -8], [-40, -14]],
    eyes: [[26, -122], [64, -126]], mouth: [[0, 0], [0, 0]], top: [6, -178], topW: 160,
  },
  manusia: {
    shape: [[-72, -14], [-90, -70], [-88, -140], [-62, -196], [0, -222], [60, -204], [90, -152], [96, -96], [86, -46], [56, -10], [0, 6]],
    eyes: [[20, -122], [66, -124]], mouth: [[48, -52], [76, -52]], top: [4, -212], topW: 186,
  },
};

const Head: React.FC<{L: CuanLook; c: Pal; pose: CuanPose; blink: number; sil?: boolean}> = ({L, c, pose, blink, sil}) => {
  const H = HEADS[L.species];
  const sp = L.species;
  const headD = wob(`head-${sp}`, H.shape, 21, 2.2);
  const gz = pose.gaze ?? [0, 0];
  const lids = pose.eyes === 'half' || (L.eyes === 'ngantuk' && pose.eyes !== 'open');
  const shut = pose.eyes === 'closed' ? 1 : blink;
  const kerudung = L.headwear === 'kerudung' && sp === 'manusia';
  const clipId = `cu-head-${sp}`;
  return (
    <g>
      <defs><clipPath id={clipId}><path d={headD} /></clipPath></defs>
      {/* behind the head: far ears, long hair, hood */}
      {sp === 'kapibara' && <path d={wEll(-14, -202, 15, 13, 3)} fill={c.fur} stroke={c.ink} strokeWidth={LW} />}
      {sp === 'kucing' && <path d={wob('cat-ear-far', [[38, -196], [96, -246], [104, -168]], 4, 2)} fill={c.fur} stroke={c.ink} strokeWidth={LW} strokeLinejoin="round" />}
      {sp === 'beruang' && <path d={wEll(58, -200, 26, 24, 5)} fill={c.fur} stroke={c.ink} strokeWidth={LW} />}
      {sp === 'ayam' && <path d={wob('comb', [[-34, -170], [-30, -204], [-8, -196], [2, -222], [24, -200], [42, -214], [50, -182], [30, -172]], 6, 2)} fill={c.red} stroke={c.ink} strokeWidth={LW} strokeLinejoin="round" />}
      {sp === 'manusia' && !kerudung && L.hair === 'panjang' && <path d={wob('hair-long', [[-92, -160], [-112, -60], [-104, 30], [-40, 40], [-58, -40], [-40, -150]], 7, 2.5)} fill={c.hair} stroke={c.ink} strokeWidth={LW} />}
      {kerudung && <path d={wEll(0, -112, 124, 130, 8)} fill={c.hat} stroke={c.ink} strokeWidth={LW} />}
      {/* head */}
      <path d={headD} fill={c.fur} />
      <g clipPath={`url(#${clipId})`}>
        {sp === 'kapibara' && <path d={wob('capy-snout2', [[98, -186], [138, -186], [172, -154], [192, -110], [190, -60], [166, -20], [118, 2], [92, -36], [86, -110], [90, -160]], 12, 2)} fill={c.furDark} />}
        {sp === 'kucing' && (
          <>
            <path d={wEll(84, -76, 52, 36, 13)} fill={c.muzzle} />
            {[[-20, -200, -10, -168], [10, -206, 14, -172], [40, -204, 38, -172]].map(([x1, y1, x2, y2], i) => (
              <path key={i} d={wLine([x1, y1], [x2, y2], 30 + i, 1.5)} stroke={c.furDark} strokeWidth={12} strokeLinecap="round" fill="none" />
            ))}
          </>
        )}
        {sp === 'beruang' && <path d={wEll(80, -78, 60, 44, 14)} fill={c.muzzle} />}
      </g>
      <path d={headD} fill="none" stroke={c.ink} strokeWidth={LW} strokeLinejoin="round" />
      {/* near ears / hair on top */}
      {sp === 'kapibara' && (
        <>
          <path d={wEll(-52, -186, 19, 16, 15)} fill={c.fur} stroke={c.ink} strokeWidth={LW} />
          <path d={wEll(-50, -185, 8, 7, 16)} fill={c.furDark} />
        </>
      )}
      {sp === 'kucing' && (
        <>
          <path d={wob('cat-ear', [[-74, -150], [-66, -240], [-14, -196]], 17, 2)} fill={c.fur} stroke={c.ink} strokeWidth={LW} strokeLinejoin="round" />
          <path d={wob('cat-ear-in', [[-62, -168], [-58, -218], [-30, -192]], 18, 1.5)} fill={c.pink} />
        </>
      )}
      {sp === 'beruang' && (
        <>
          <path d={wEll(-58, -186, 30, 28, 19)} fill={c.fur} stroke={c.ink} strokeWidth={LW} />
          <path d={wEll(-56, -184, 14, 13, 20)} fill={c.muzzle} />
        </>
      )}
      {sp === 'manusia' && !kerudung && (
        <>
          <path d={wEll(-74, -108, 16, 24, 22)} fill={c.fur} stroke={c.ink} strokeWidth={LW - 1} />
          {L.hair !== 'none' && L.hair !== undefined && (
            <path d={wob(`hair-${L.hair}`, L.hair === 'keriting'
              ? [[-96, -112], [-104, -160], [-84, -206], [-40, -236], [10, -242], [60, -226], [96, -188], [100, -150], [70, -168], [20, -176], [-30, -160], [-62, -132]]
              : [[-92, -108], [-92, -168], [-62, -212], [0, -230], [62, -214], [94, -164], [92, -132], [62, -160], [14, -170], [-38, -152], [-62, -122]], 23, L.hair === 'keriting' ? 5 : 2.5)}
              fill={c.hair} stroke={c.ink} strokeWidth={LW} strokeLinejoin="round" />
          )}
        </>
      )}
      {kerudung && <path d={wob('hijab-top', [[-96, -100], [-96, -170], [-62, -214], [0, -232], [62, -216], [96, -170], [98, -120], [70, -170], [10, -186], [-46, -168], [-74, -128]], 24, 2)} fill={c.hat} stroke={c.ink} strokeWidth={LW} strokeLinejoin="round" />}
      {/* face */}
      {!sil && (
        <g>
          {sp === 'kapibara' && (
            <>
              <ellipse cx={150} cy={-150} rx={7} ry={4.5} transform="rotate(-25 150 -150)" fill={c.ink} />
              <ellipse cx={170} cy={-140} rx={6} ry={4} transform="rotate(-25 170 -140)" fill={c.ink} />
            </>
          )}
          {sp === 'kucing' && (
            <>
              <path d="M 108 -100 L 124 -102 L 116 -90 Z" fill={c.pink} stroke={c.ink} strokeWidth={4} strokeLinejoin="round" />
              {[[118, -80, 176, -92], [118, -70, 174, -64], [52, -80, 4, -90]].map(([x1, y1, x2, y2], i) => (
                <path key={i} d={wLine([x1, y1], [x2, y2], 40 + i, 1.5, 2)} stroke={c.ink} strokeWidth={4} fill="none" strokeLinecap="round" />
              ))}
            </>
          )}
          {sp === 'beruang' && <path d={wEll(116, -96, 17, 12, 25)} fill={c.ink} />}
          {sp === 'ayam' && (
            <>
              <path d={wob('beak', [[72, -114], [128, -100], [74, -84]], 26, 1.5)} fill={c.orange} stroke={c.ink} strokeWidth={LW - 1} strokeLinejoin="round" />
              <path d={wob('wattle', [[78, -84], [92, -84], [96, -58], [84, -48], [74, -60]], 27, 1.5)} fill={c.red} stroke={c.ink} strokeWidth={LW - 2} strokeLinejoin="round" />
            </>
          )}
          {sp === 'manusia' && <path d={wLine([90, -112], [106, -86], 28, 1, 2) + ' L 90 -80'} fill="none" stroke={c.ink} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />}
          {H.eyes.map(([ex, ey], i) => {
            if (L.eyes === 'bulat') {
              return (
                <g key={i}>
                  <ellipse cx={ex} cy={ey} rx={15} ry={15 * (1 - shut * 0.9)} fill="#FFFFFF" stroke={c.ink} strokeWidth={4} />
                  {shut < 0.5 && <circle cx={ex + gz[0] * 5} cy={ey + gz[1] * 5} r={6} fill={c.ink} />}
                  {lids && <path d={`M ${ex - 16} ${ey - 3} L ${ex + 16} ${ey - 3}`} stroke={c.ink} strokeWidth={5} strokeLinecap="round" />}
                </g>
              );
            }
            const dx = gz[0] * 5, dy = gz[1] * 4;
            return (
              <g key={i}>
                <ellipse cx={ex + dx} cy={ey + dy} rx={7.5} ry={Math.max(1.6, 7.5 * (1 - shut))} fill={c.ink} />
                {lids && shut < 0.6 && <path d={`M ${ex + dx - 13} ${ey + dy - 5} L ${ex + dx + 12} ${ey + dy - 6}`} stroke={c.ink} strokeWidth={5} strokeLinecap="round" />}
              </g>
            );
          })}
          {sp !== 'ayam' && (() => {
            const [[x1, y1], [x2, y2]] = H.mouth;
            const m = pose.mouth ?? 'datar';
            if (m === 'o') return <ellipse cx={(x1 + x2) / 2} cy={y1 + 2} rx={8} ry={10} fill={c.ink} />;
            const bend = m === 'senyum' ? 7 : m === 'cemberut' ? -7 : 0;
            return <path d={`M ${x1} ${y1} Q ${(x1 + x2) / 2} ${y1 + bend} ${x2} ${y2}`} fill="none" stroke={c.ink} strokeWidth={5.5} strokeLinecap="round" />;
          })()}
          {L.glasses && (
            <g fill="none" stroke={c.ink} strokeWidth={6} strokeLinejoin="round">
              {H.eyes.map(([ex, ey], i) => <path key={i} d={wRect(ex - 22, ey - 18, 44, 34, 50 + i, 1.2)} />)}
              <path d={`M ${H.eyes[0][0] + 22} ${H.eyes[0][1] - 4} Q ${(H.eyes[0][0] + H.eyes[1][0]) / 2} ${H.eyes[0][1] - 12} ${H.eyes[1][0] - 22} ${H.eyes[1][1] - 4}`} />
              <path d={`M ${H.eyes[0][0] - 22} ${H.eyes[0][1] - 4} L ${H.eyes[0][0] - 70} ${H.eyes[0][1] - 10}`} />
            </g>
          )}
          {L.shades && (
            <g strokeLinejoin="round">
              <path d={`M ${H.eyes[0][0] - 20} ${H.eyes[0][1] - 3} L ${H.eyes[0][0] - 76} ${H.eyes[0][1] - 14}`} stroke={c.ink} strokeWidth={7} strokeLinecap="round" />
              <path d={`M ${H.eyes[0][0] + 18} ${H.eyes[0][1] - 8} Q ${(H.eyes[0][0] + H.eyes[1][0]) / 2} ${H.eyes[0][1] - 18} ${H.eyes[1][0] - 18} ${H.eyes[1][1] - 8}`} fill="none" stroke={c.ink} strokeWidth={8} />
              {H.eyes.map(([ex, ey], i) => (
                <g key={`sh${i}`}>
                  <path d={wob(`shade-${sp}-${i}`, [[ex - 27, ey - 14], [ex + 25, ey - 16], [ex + 22, ey + 6], [ex + 4, ey + 18], [ex - 18, ey + 14], [ex - 28, ey]], 52 + i, 1)} fill={c.ink} stroke={c.ink} strokeWidth={4} />
                  <path d={`M ${ex - 14} ${ey - 6} L ${ex - 2} ${ey - 9}`} stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round" />
                </g>
              ))}
            </g>
          )}
        </g>
      )}
      {!sil && (pose.sweat ?? 0) > 0.001 && (() => {
        const q = pose.sweat ?? 0;
        const sc = ae.back(q, 0, 0.25) * (1 - ae.in(q, 0.85, 1));
        return <path d="M 0 -24 Q 15 2 0 13 Q -15 2 0 -24 Z" transform={`translate(${-44 - q * 6} ${-176 + q * 46}) scale(${1.25 * sc})`} fill="#8FD3F5" stroke={c.ink} strokeWidth={4.5} strokeLinejoin="round" />;
      })()}
      {/* headwear */}
      <g transform={`translate(${H.top[0]} ${H.top[1]}) rotate(-5)`}>
        <Headgear kind={L.headwear} w={H.topW} c={c} species={sp} />
      </g>
    </g>
  );
};

const LAUREL = (() => {
  const out: Array<{x: number; y: number; r: number}> = [];
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < 8; i++) {
      const k = i / 7;
      const a = side === 0 ? Math.PI * (1.02 + k * 0.42) : Math.PI * (1.98 - k * 0.42);
      out.push({x: Math.cos(a), y: Math.sin(a), r: (a * 180) / Math.PI + (side === 0 ? 60 : -60)});
    }
  }
  return out;
})();

const Headgear: React.FC<{kind: Headwear; w: number; c: Pal; species: Species}> = ({kind, w, c}) => {
  const s = LW;
  if (kind === 'none' || kind === 'kerudung') return null;
  if (kind === 'laurel') {
    const rx = w * 0.52, ry = 50;
    return (
      <g transform="translate(0 52)">
        <path d={`M ${-rx} 0 A ${rx} ${ry} 0 0 1 ${rx} 0`} fill="none" stroke={c.ink} strokeWidth={13} strokeLinecap="round" />
        <path d={`M ${-rx} 0 A ${rx} ${ry} 0 0 1 ${rx} 0`} fill="none" stroke={c.greenDark} strokeWidth={5} strokeLinecap="round" />
        {LAUREL.map((l, i) => (
          <ellipse key={i} cx={l.x * rx} cy={l.y * ry} rx={20} ry={9} transform={`rotate(${l.r} ${l.x * rx} ${l.y * ry})`} fill={c.hat} stroke={c.ink} strokeWidth={4.5} />
        ))}
      </g>
    );
  }
  if (kind === 'daun') {
    // island chief: a woven band with five big upright leaves
    return (
      <g transform="translate(0 46)">
        {[-58, -30, 0, 30, 58].map((r, i) => (
          <g key={i} transform={`translate(${r * 1.5} 0) rotate(${r * 0.7})`}>
            <path d={wob(`leaf${i}`, [[0, 0], [-24, -46], [-16, -104], [0, -132], [16, -104], [24, -46]], 140 + i, 1.5)} fill={i % 2 ? c.greenDark : c.hat} stroke={c.ink} strokeWidth={LW - 1} strokeLinejoin="round" />
            <path d={wLine([0, -8], [0, -118], 150 + i, 1.5, 3)} stroke={c.ink} strokeWidth={4} fill="none" strokeLinecap="round" />
          </g>
        ))}
        <path d={wob('leafband', [[-w * 0.5, 2], [-w * 0.48, -20], [0, -30], [w * 0.48, -20], [w * 0.5, 2], [0, -4]], 155, 1.5)} fill="#C9945A" stroke={c.ink} strokeWidth={LW - 1} strokeLinejoin="round" />
        {[-0.3, 0, 0.3].map((k, i) => <path key={i} d={wLine([k * w - 10, -20], [k * w + 10, -6], 156 + i, 1, 2)} stroke={c.ink} strokeWidth={3.5} fill="none" />)}
      </g>
    );
  }
  if (kind === 'pesta') {
    // party cone hat, striped, pom-pom on top
    return (
      <g transform="translate(-6 28) rotate(-10)">
        <defs><clipPath id="cu-pesta"><path d="M -62 6 L 4 -170 L 64 6 Z" /></clipPath></defs>
        <path d="M -62 6 L 4 -170 L 64 6 Z" fill={c.hat} />
        <g clipPath="url(#cu-pesta)">
          {[-130, -84, -38].map((y, i) => <path key={i} d={`M -80 ${y + 60} L 80 ${y}`} stroke="#FFFFFF" strokeWidth={22} />)}
        </g>
        <path d="M -62 6 L 4 -170 L 64 6 Z" fill="none" stroke={c.ink} strokeWidth={LW} strokeLinejoin="round" />
        <path d={wEll(0, 6, 64, 12, 161)} fill={c.hat} stroke={c.ink} strokeWidth={LW - 1} />
        <path d={wEll(4, -178, 22, 22, 162)} fill={c.gold} stroke={c.ink} strokeWidth={LW - 1} />
      </g>
    );
  }
  if (kind === 'caping') {
    return (
      <g transform="translate(0 30)">
        <path d={wob('caping', [[-170, 8], [-60, -50], [0, -92], [60, -50], [170, 8], [90, 26], [0, 32], [-90, 26]], 31, 2.5)} fill={c.hat} stroke={c.ink} strokeWidth={s} strokeLinejoin="round" />
        {[-110, -50, 50, 110].map((x, i) => <path key={i} d={wLine([0, -86], [x, 22], 33 + i, 2, 2)} stroke={c.ink} strokeWidth={3.5} fill="none" opacity={0.55} />)}
      </g>
    );
  }
  if (kind === 'peci') {
    return (
      <g transform="translate(0 26)">
        <path d={wob('peci', [[-72, 10], [-66, -40], [-58, -64], [0, -70], [58, -64], [66, -40], [72, 10], [0, 16]], 34, 1.8)} fill={c.hat} stroke={c.ink} strokeWidth={s} strokeLinejoin="round" />
        <path d={wLine([-66, -6], [68, -6], 35, 1.5)} stroke={c.band} strokeWidth={6} fill="none" />
      </g>
    );
  }
  if (kind === 'topiTinggi') {
    return (
      <g transform="translate(0 20)">
        <path d={wob('tophat', [[-66, 4], [-62, -90], [-60, -178], [0, -184], [60, -178], [62, -90], [66, 4]], 36, 1.8)} fill={c.hat} stroke={c.ink} strokeWidth={s} strokeLinejoin="round" />
        <path d={wob('tophat-band', [[-64, -16], [-63, -50], [63, -50], [64, -16]], 37, 1.2)} fill={c.red} stroke={c.ink} strokeWidth={5} />
        <path d={wEll(0, 6, 112, 18, 38, 0.03)} fill={c.hat} stroke={c.ink} strokeWidth={s} />
      </g>
    );
  }
  // helm
  return (
    <g transform="translate(0 40)">
      <path d={wob('helm', [[-118, 10], [-112, -60], [-70, -112], [0, -130], [70, -112], [112, -60], [124, 10]], 39, 2)} fill={c.hat} stroke={c.ink} strokeWidth={s} strokeLinejoin="round" />
      <path d={wob('helm-visor', [[60, -8], [150, -2], [158, 14], [62, 18]], 40, 1.5)} fill={c.shoe} stroke={c.ink} strokeWidth={5} strokeLinejoin="round" />
      <path d={wLine([-10, -124], [-10, 4], 41, 1.5)} stroke={c.white} strokeWidth={10} fill="none" />
    </g>
  );
};

// ---------- outfits (drawn inside the torso clip, torso coords) ----------
const BATIK = (() => {
  const out: string[] = [];
  for (let i = -6; i < 8; i++) {
    const x0 = i * 52;
    out.push(wLine([x0 - 150, -60], [x0 + 150, -340], 60 + i, 6, 5));
  }
  return out;
})();
const Outfit: React.FC<{L: CuanLook; c: Pal; bw: number}> = ({L, c, bw}) => {
  const o = L.outfit;
  if (o === 'none') return null;
  if (o === 'toga') {
    return (
      <>
        <path d={wob('toga', [[-140, -240], [30, -340], [150, -340], [150, -40], [-150, -40]], 61, 2)} fill={c.outfit} stroke={c.ink} strokeWidth={LW} strokeLinejoin="round" />
        <path d={wob('toga-sash', [[-140, -150], [60, -340], [130, -330], [-60, -100]], 62, 2)} fill={c.outfitDark} stroke={c.ink} strokeWidth={5} strokeLinejoin="round" />
        {[[-40, -150, 40, -280], [10, -110, 110, -230], [-90, -200, -20, -270]].map(([x1, y1, x2, y2], i) => (
          <path key={i} d={wLine([x1, y1], [x2, y2], 63 + i, 4, 3)} stroke={c.ink} strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.7} />
        ))}
      </>
    );
  }
  const hem = o === 'jas' ? -60 : -108;
  return (
    <>
      <path d={wob(`shirt${hem}`, [[-150, -340], [150, -340], [150, hem], [60, hem + 4], [-60, hem - 3], [-150, hem]], 64, 2)} fill={c.outfit} stroke={c.ink} strokeWidth={LW} strokeLinejoin="round" />
      {o === 'batik' && BATIK.map((d, i) => <path key={i} d={d} stroke={c.outfitDark} strokeWidth={13} fill="none" strokeLinecap="round" />)}
      {o === 'batik' && BATIK.map((d, i) => <path key={`b${i}`} d={d} stroke={c.gold} strokeWidth={3.5} fill="none" strokeDasharray="4 18" strokeLinecap="round" />)}
      {o === 'kaos' && <path d={wEll(0, -324, 46, 22, 65)} fill={c.fur} stroke={c.ink} strokeWidth={LW - 1} />}
      {(o === 'kemeja' || o === 'batik') && (
        <>
          <path d={wLine([0, -300], [0, hem], 66, 1.5)} stroke={c.ink} strokeWidth={4} fill="none" />
          {[-262, -210, -158].map((y, i) => <circle key={i} cx={6} cy={y} r={5} fill={c.ink} />)}
          {o === 'kemeja' && <path d={wRect(-80 * bw, -262, 42, 40, 67, 1.5)} fill="none" stroke={c.ink} strokeWidth={4} />}
          <path d={wob('collar-l', [[-46, -330], [-2, -304], [-54, -284]], 68, 1.5)} fill={c.outfit} stroke={c.ink} strokeWidth={5} strokeLinejoin="round" />
          <path d={wob('collar-r', [[46, -330], [2, -304], [54, -284]], 69, 1.5)} fill={c.outfit} stroke={c.ink} strokeWidth={5} strokeLinejoin="round" />
        </>
      )}
      {o === 'jas' && (
        <>
          <path d={wob('jas-v', [[-40, -334], [40, -334], [0, -196]], 70, 1.5)} fill={c.white} stroke={c.ink} strokeWidth={5} strokeLinejoin="round" />
          <path d={wob('lapel-l', [[-42, -334], [-2, -198], [-62, -262]], 71, 1.5)} fill={c.outfitDark} stroke={c.ink} strokeWidth={5} strokeLinejoin="round" />
          <path d={wob('lapel-r', [[42, -334], [2, -198], [62, -262]], 72, 1.5)} fill={c.outfitDark} stroke={c.ink} strokeWidth={5} strokeLinejoin="round" />
          <path d={wLine([0, -196], [0, -60], 73, 1.5)} stroke={c.ink} strokeWidth={4} fill="none" />
          {[-168, -128].map((y, i) => <circle key={i} cx={-12} cy={y} r={6} fill={c.ink} />)}
          <path d={wob('pocket-sq', [[-92 * bw, -236], [-70 * bw, -252], [-56 * bw, -236]], 74, 1)} fill={c.white} stroke={c.ink} strokeWidth={4} />
        </>
      )}
    </>
  );
};

const PropInHand: React.FC<{kind: HandProp; c: Pal}> = ({kind, c}) => {
  if (kind === 'koper') {
    return (
      <g>
        <path d="M -26 8 Q -26 -16 0 -16 Q 26 -16 26 8" fill="none" stroke={c.ink} strokeWidth={9} />
        <path d={wRect(-72, 8, 144, 96, 80, 1.8)} fill={c.wood} stroke={c.ink} strokeWidth={LW} />
        <path d={wLine([-72, 40], [72, 40], 81, 1)} stroke={c.ink} strokeWidth={4} fill="none" />
        <path d={wRect(-12, 32, 24, 18, 82, 1)} fill={c.gold} stroke={c.ink} strokeWidth={4} />
      </g>
    );
  }
  if (kind === 'uang') {
    return (
      <g transform="translate(10 -40)">
        {[-24, -4, 16].map((r, i) => (
          <g key={i} transform={`rotate(${r})`}>
            <Bill x={-20} y={-70} w={150} h={70} seed={83 + i} c={c} />
          </g>
        ))}
      </g>
    );
  }
  if (kind === 'koin') return <g transform="translate(0 -34)"><Coin r={36} seed={84} c={c} /></g>;
  if (kind === 'tongkat') {
    return (
      <g>
        <Tube ink={c.ink} pts={[[0, -170], [0, 130]]} w={13} fill={c.gold} lw={5} />
        <path d={wEll(0, -186, 26, 26, 85)} fill={c.gold} stroke={c.ink} strokeWidth={LW - 1} />
        <path d={wEll(-7, -192, 7, 7, 86)} fill={CU.goldLight} />
      </g>
    );
  }
  if (kind === 'celengan') {
    return (
      <g transform="translate(0 70)">
        <path d={wob('celeng', [[-70, -10], [-60, -50], [-20, -66], [20, -66], [56, -86], [80, -70], [78, -40], [66, -10], [40, 30], [-30, 34], [-64, 20]], 87, 2)} fill={c.terra} stroke={c.ink} strokeWidth={LW} strokeLinejoin="round" />
        <path d={wob('celeng-comb', [[48, -84], [52, -108], [64, -96], [72, -112], [80, -90], [78, -74]], 88, 1.2)} fill={c.red} stroke={c.ink} strokeWidth={5} strokeLinejoin="round" />
        <path d="M 78 -66 L 98 -60 L 78 -54 Z" fill={c.orange} stroke={c.ink} strokeWidth={4} strokeLinejoin="round" />
        <circle cx={64} cy={-70} r={4.5} fill={c.ink} />
        <path d="M -20 -52 L 16 -54" stroke={c.ink} strokeWidth={7} strokeLinecap="round" />
        <path d={wob('celeng-tail', [[-62, -30], [-96, -58], [-92, -20]], 89, 1.5)} fill={c.terra} stroke={c.ink} strokeWidth={5} strokeLinejoin="round" />
      </g>
    );
  }
  return null;
};

/** The CUAN character rig. One look object → any species/outfit; pose is separate. */
export const Critter: React.FC<{look: CuanLook; pose?: CuanPose; t: number; x: number; y: number; s?: number; dir?: 1 | -1; seed?: number; shadow?: boolean}> = ({
  look: L, pose = {}, t, x, y, s = 1, dir = 1, seed = 1, shadow = true,
}) => {
  const sil = pose.silhouette;
  const c = palette(L, sil);
  const bw = L.build ?? 1;
  const br = Math.sin(t * 2 * Math.PI * 0.27 + seed * 2.1) * 0.012 * (pose.breathe ?? 1);
  const sway = wiggle(t, 0.16, 0.9, seed);
  const blink = Math.max(blinkAt(t, seed), pose.blink ?? 0);
  const shL: Pt = [-96 * bw, SH_Y], shR: Pt = [96 * bw, SH_Y];
  const idleA = Math.sin(t * 2 * Math.PI * 0.27 + seed * 2.1) * 3;
  const hL = pose.handL ?? [-106 * bw, -124 + idleA];
  const hR = pose.handR ?? [106 * bw, -124 + idleA];
  const [eL, pL] = ik(shL, hL, pose.bendL ?? 1);
  const [eR, pR] = ik(shR, hR, pose.bendR ?? -1);
  const [sqx, sqy] = pose.squash ?? [1, 1];
  const lean = (pose.lean ?? 0) + sway * 0.6;
  const headRot = (pose.head ?? 0) + wiggle(t, 0.21, 1.1, seed + 3);
  const bird = L.species === 'ayam';
  const legC = c.pants ?? (bird ? c.orange : c.fur);
  const footC = c.pants ? c.shoe : bird ? c.orange : c.furDark;
  const handC = c.fur;
  const o = L.outfit;
  const sleeve = (side: 'L' | 'R') => {
    if (o === 'none') return 0;
    if (o === 'kaos') return 0.42;
    if (o === 'toga') return side === 'R' ? 0.45 : 0;
    return 2; // long sleeve
  };
  const arm = (side: 'L' | 'R') => {
    const sh = side === 'L' ? shL : shR, el = side === 'L' ? eL : eR, hd = side === 'L' ? pL : pR;
    const sv = sleeve(side);
    return (
      <g key={side}>
        <Tube ink={c.ink} pts={[sh, el, hd]} w={bird ? 34 : TW} fill={bird ? c.fur : c.fur} />
        {sv > 0 && sv < 2 && <Tube ink={c.ink} pts={[along(sh, el, 0.08), along(sh, el, sv)]} w={TW + 6} fill={c.outfit} />}
        {sv === 2 && (
          <>
            <polyline points={pl([sh, el, along(el, hd, 0.78)])} fill="none" stroke={c.outfit} strokeWidth={TW + 4} strokeLinecap="round" strokeLinejoin="round" />
            <path d={`M ${along(el, hd, 0.76).join(' ')} L ${along(el, hd, 0.8).join(' ')}`} stroke={c.ink} strokeWidth={TW + 4} strokeLinecap="butt" />
            {o === 'jas' && <path d={`M ${along(el, hd, 0.8).join(' ')} L ${along(el, hd, 0.88).join(' ')}`} stroke={c.white} strokeWidth={TW} strokeLinecap="butt" />}
          </>
        )}
      </g>
    );
  };
  const hand = (p: Pt, k: number) => <path key={k} d={wEll(0, 0, bird ? 24 : 26, bird ? 20 : 24, 90 + k)} transform={`translate(${p[0]} ${p[1]})`} fill={handC} stroke={c.ink} strokeWidth={LW} />;
  const legs = pose.sit ? (
    <>
      {[-1, 1].map((k) => (
        <g key={k}>
          <Tube ink={c.ink} pts={[[k * 48 * bw, HIP_Y + 4], [k * 62 * bw, -40]]} w={bird ? 10 : 50} fill={legC} />
          <path d={wEll(k * 64 * bw, -24, 38, 24, 92 + k)} fill={footC} stroke={c.ink} strokeWidth={LW} />
        </g>
      ))}
    </>
  ) : (
    <>
      {[-1, 1].map((k) => {
        // walk: feet swing on an ellipse, opposite phase per leg
        const ph = pose.walk !== undefined ? 2 * Math.PI * pose.walk + (k > 0 ? Math.PI : 0) : 0;
        const fx = pose.walk !== undefined ? Math.sin(ph) * 30 : 0;
        const fy = pose.walk !== undefined ? -Math.max(0, Math.cos(ph)) * 22 : 0;
        return (
          <g key={k}>
            <Tube ink={c.ink} pts={[[k * 50 * bw, HIP_Y], [k * 56 * bw + fx, -24 + fy]]} w={bird ? 10 : 52} fill={legC} />
            {bird ? (
              <path d={`M ${k * 56 * bw - 26 + fx} ${-4 + fy} L ${k * 56 * bw + fx} ${-18 + fy} L ${k * 56 * bw + 34 + fx} ${-4 + fy} M ${k * 56 * bw + fx} ${-18 + fy} L ${k * 56 * bw + 8 + fx} ${-2 + fy}`} stroke={c.ink} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <path d={wEll(k * 56 * bw + 16, -16, 42, 21, 94 + k)} transform={`translate(${fx} ${fy})`} fill={footC} stroke={c.ink} strokeWidth={LW} />
            )}
          </g>
        );
      })}
    </>
  );
  const tilt = `translate(0 ${HIP_Y}) rotate(${lean}) scale(${1 + br * 0.4} ${1 + br}) translate(0 ${-HIP_Y})`;
  const tagFlip = dir === -1 ? 'scale(-1 1)' : '';
  return (
    <g transform={`translate(${x} ${y}) scale(${s * dir * sqx} ${s * sqy})`}>
      {shadow && !pose.sit && <path d={wEll(10, -6, 150 * bw, 17, 95, 0.02)} fill={CU.shadow} />}
      {c.cloak && <path d={wob('cloak', [[-104, -300], [-150, -160], [-170, -20], [-60, -30], [60, -30], [170, -20], [150, -160], [104, -300]], 96, 2.5)} fill={c.cloak} stroke={c.ink} strokeWidth={LW} strokeLinejoin="round" transform={tilt} />}
      {legs}
      <g transform={tilt}>
        {L.species === 'kucing' && <Tube ink={c.ink} pts={[[-90, -120], [-160, -150 + wiggle(t, 0.3, 6, seed)], [-178 + wiggle(t, 0.25, 8, seed + 1), -250]]} w={30} fill={c.fur} />}
        {bird && [[-120, -250, -40], [-130, -210, -20], [-124, -172, 0]].map(([fx, fy, r], i) => (
          <ellipse key={i} cx={fx} cy={fy} rx={44} ry={16} transform={`rotate(${r} ${fx} ${fy})`} fill={i === 1 ? c.furDark : c.fur} stroke={c.ink} strokeWidth={LW - 1} />
        ))}
        <defs><clipPath id={`cu-torso-${bw}`}><path d={torsoD(bw)} /></clipPath></defs>
        <path d={torsoD(bw)} fill={c.fur} />
        <g clipPath={`url(#cu-torso-${bw})`}>
          {L.belly && L.species === 'beruang' && <path d={wob('crescent', [[-80, -300], [-40, -262], [0, -252], [40, -262], [80, -300], [40, -238], [0, -226], [-40, -238]], 97, 1.5)} fill={c.belly} />}
          <Outfit L={L} c={c} bw={bw} />
          {c.apron && (
            <>
              <path d={wLine([-52, -250], [-34, -340], 171, 1.5)} stroke={c.ink} strokeWidth={14} fill="none" strokeLinecap="round" />
              <path d={wLine([-52, -250], [-34, -340], 171, 1.5)} stroke={c.apron} strokeWidth={6} fill="none" strokeLinecap="round" />
              <path d={wLine([52, -250], [34, -340], 172, 1.5)} stroke={c.ink} strokeWidth={14} fill="none" strokeLinecap="round" />
              <path d={wLine([52, -250], [34, -340], 172, 1.5)} stroke={c.apron} strokeWidth={6} fill="none" strokeLinecap="round" />
              <path d={wob(`apron${bw}`, [[-66, -254], [0, -258], [66, -254], [84 * bw, -170], [96 * bw, -70], [0, -66], [-96 * bw, -70], [-84 * bw, -170]], 173, 1.8)} fill={c.apron} stroke={c.ink} strokeWidth={LW - 1} strokeLinejoin="round" />
              <path d={wRect(-42, -176, 84, 46, 174, 1.2)} fill="none" stroke={c.ink} strokeWidth={4.5} />
              <path d={wLine([-104 * bw, -196], [104 * bw, -196], 175, 1.5)} stroke={c.ink} strokeWidth={4} fill="none" />
            </>
          )}
        </g>
        <path d={torsoD(bw)} fill="none" stroke={c.ink} strokeWidth={LW} strokeLinejoin="round" />
        {L.tie && (o === 'jas' || o === 'kemeja') && (
          <path d={wob('tie', [[-12, -318], [12, -318], [8, -300], [20, -232], [0, -206], [-20, -232], [-8, -300]], 98, 1)} fill={c.tie} stroke={c.ink} strokeWidth={4.5} strokeLinejoin="round" />
        )}
        {L.goldChain && (
          <>
            <path d="M -62 -318 Q -40 -262 0 -254 Q 40 -262 62 -318" fill="none" stroke={c.ink} strokeWidth={15} strokeLinecap="round" />
            <path d="M -62 -318 Q -40 -262 0 -254 Q 40 -262 62 -318" fill="none" stroke={c.gold} strokeWidth={7} strokeLinecap="round" strokeDasharray="9 5" />
            <circle cx={0} cy={-238} r={20} fill={c.gold} stroke={c.ink} strokeWidth={5} />
            {!sil && <text x={0} y={-231} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: 19}} fill={c.ink}>Rp</text>}
          </>
        )}
        {c.cloak && <circle cx={-82 * bw} cy={-296} r={15} fill={c.gold} stroke={c.ink} strokeWidth={5} />}
        {pose.tag && !sil && (
          <g transform={`translate(${-4 * dir} -206) ${tagFlip} rotate(-5)`}>
            <path d={wRect(-60, -28, 120, 56, 99, 1.5)} fill="#FFFFFF" stroke={c.ink} strokeWidth={5} />
            <text x={0} y={15} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: 42, letterSpacing: 1}} fill={c.ink}>{pose.tag}</text>
          </g>
        )}
        <g transform={`translate(0 ${NECK_Y}) rotate(${headRot})`}>
          <Head L={L} c={c} pose={pose} blink={blink} sil={sil} />
        </g>
        {arm('L')}
        {arm('R')}
        {pose.prop !== false && !pose.placard && L.prop !== 'none' && <g transform={`translate(${pR[0]} ${pR[1]})`}><PropInHand kind={L.prop} c={c} /></g>}
        {pose.placard !== undefined && (
          <g transform={`translate(${(pL[0] + pR[0]) / 2} ${(pL[1] + pR[1]) / 2 + 16})`}>
            <path d={wRect(-112, -74, 224, 140, 100, 2)} fill="#FFFFFF" stroke={PLACARD_INK} strokeWidth={LW} />
            <g transform={tagFlip}>
              <text x={0} y={40} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: 112}} fill={PLACARD_INK}>{pose.placard}</text>
            </g>
          </g>
        )}
        {pose.holdL && <g transform={`translate(${pL[0]} ${pL[1]})`}>{pose.holdL}</g>}
        {pose.holdR && <g transform={`translate(${pR[0]} ${pR[1]})`}>{pose.holdR}</g>}
        {hand(pL, 0)}
        {hand(pR, 1)}
      </g>
    </g>
  );
};

// ---------- money props ----------
export const Coin: React.FC<{r: number; seed?: number; c?: {gold: string; goldDark: string}}> = ({r, seed = 1, c = CU}) => (
  <g>
    <path d={wEll(0, 0, r, r, seed, 0.03)} fill={c.gold} stroke={CU.ink} strokeWidth={LW - 1} />
    <path d={wEll(0, 0, r * 0.7, r * 0.7, seed + 1, 0.04)} fill="none" stroke={c.goldDark} strokeWidth={5} />
    <text x={0} y={r * 0.26} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: r * 0.7}} fill={c.goldDark}>Rp</text>
  </g>
);

/** Simple rupiah bill (no real banknote art): green note with "Rp" corner marks. */
export const Bill: React.FC<{x: number; y: number; w: number; h: number; seed?: number; c?: {green: string}; color?: string}> = ({x, y, w, h, seed = 1, c, color}) => {
  const g = color ?? c?.green ?? CU.green;
  return (
    <g>
      <path d={wRect(x, y, w, h, seed, 1.5)} fill={g} stroke={CU.ink} strokeWidth={LW - 1} />
      <path d={wRect(x + 10, y + 9, w - 20, h - 18, seed + 1, 1)} fill="none" stroke={CU.greenDark} strokeWidth={4} />
      <path d={wEll(x + w / 2, y + h / 2, h * 0.24, h * 0.24, seed + 2)} fill="none" stroke={CU.greenDark} strokeWidth={4} />
      <text x={x + 18} y={y + h * 0.62} style={{fontFamily: HAND, fontWeight: 700, fontSize: h * 0.36}} fill={CU.ink}>Rp</text>
    </g>
  );
};

/** A stack of day-coins seen from the side. Base at (x, y). rise 0..1 lifts it out of the ground (clipped at y). */
export const CoinStack: React.FC<{x: number; y: number; n: number; w?: number; h?: number; seed?: number; rise?: number; topDrop?: number; topSquash?: number}> = ({
  x, y, n, w = 170, h = 18, seed = 1, rise = 1, topDrop = 0, topSquash = 0,
}) => {
  if (rise <= 0.001 || n <= 0) return null;
  const off = (1 - rise) * (n * h + 40);
  const coins = [];
  for (let k = 0; k < n; k++) {
    const isTop = k === n - 1;
    const cx = (rnd(seed + k * 1.7) - 0.5) * 9;
    const cy = -(k + 1) * h - (isTop ? topDrop : 0);
    const sqy = isTop ? 1 - topSquash : 1, sqx = isTop ? 1 + topSquash * 0.6 : 1;
    coins.push(
      <g key={k} transform={`translate(${cx} ${cy}) scale(${sqx} ${sqy})`}>
        <rect x={-w / 2} y={0} width={w} height={h} rx={7} fill={CU.gold} />
        <rect x={w / 2 - w * 0.2} y={2} width={w * 0.2 - 3} height={h - 4} rx={4} fill={CU.goldDark} />
        <rect x={-w / 2} y={0} width={w} height={h} rx={7} fill="none" stroke={CU.ink} strokeWidth={4.5} />
        {isTop && (
          <>
            <ellipse cx={0} cy={0} rx={w / 2} ry={h * 0.62} fill={CU.goldLight} stroke={CU.ink} strokeWidth={4.5} />
            <ellipse cx={0} cy={0} rx={w * 0.32} ry={h * 0.36} fill="none" stroke={CU.goldDark} strokeWidth={3.5} />
          </>
        )}
      </g>,
    );
  }
  return (
    <g transform={`translate(${x} ${y})`}>
      <defs><clipPath id={`cu-stk-${w}`}><rect x={-w * 2} y={-4000} width={w * 4} height={4000} /></clipPath></defs>
      <g clipPath={`url(#cu-stk-${w})`}><g transform={`translate(0 ${off})`}>{coins}</g></g>
      <path d={wLine([-w * 0.7, 1], [w * 0.7, 1], seed + 40, 2)} stroke={CU.ink} strokeWidth={6} fill="none" strokeLinecap="round" />
    </g>
  );
};

/** Throne mound of coins + bills (static geometry, precomputed). Base centre at (0,0), top plateau at y ≈ −h. */
const PILE = (() => {
  const coins: Array<{x: number; y: number; rx: number}> = [];
  const W0 = 250, H = 360;
  for (let row = 0; row < 11; row++) {
    const yy = -18 - row * 32;
    const half = W0 * (1 - (row / 11) * 0.42) - 20;
    const n = Math.round(half / 34);
    for (let i = 0; i < n; i++) {
      const xx = -half + (i + 0.5 + (row % 2) * 0.5) * ((2 * half) / (n + 0.5)) + (rnd(row * 13 + i) - 0.5) * 10;
      coins.push({x: xx, y: yy + (rnd(row * 7 + i * 3) - 0.5) * 8, rx: 30 + rnd(row + i * 5) * 6});
    }
  }
  const outline: Pt[] = [[-262, 0], [-250, -90], [-225, -200], [-190, -300], [-150, -352], [-60, -366], [60, -368], [150, -352], [190, -300], [228, -200], [252, -90], [264, 0]];
  return {coins, outline, H};
})();
export const CoinPile: React.FC<{x: number; y: number}> = ({x, y}) => (
  <g transform={`translate(${x} ${y})`}>
    {[[-205, -150, -38], [210, -120, 30], [-120, -330, -18], [140, -300, 22]].map(([bx, by, r], i) => (
      <g key={i} transform={`translate(${bx} ${by}) rotate(${r})`}><Bill x={-80} y={-36} w={160} h={72} seed={300 + i} /></g>
    ))}
    <path d={wob('pile', PILE.outline, 301, 3)} fill={CU.gold} stroke={CU.ink} strokeWidth={LW} strokeLinejoin="round" />
    {PILE.coins.map((cn, i) => (
      <g key={i}>
        <ellipse cx={cn.x} cy={cn.y} rx={cn.rx} ry={11} fill={i % 3 === 0 ? CU.goldDark : CU.goldLight} stroke={CU.ink} strokeWidth={3.5} />
      </g>
    ))}
  </g>
);

/** Roman column (hand-drawn), base at (x, y), height h. */
export const Column: React.FC<{x: number; y: number; h: number; w?: number; seed?: number}> = ({x, y, h, w = 120, seed = 1}) => (
  <g transform={`translate(${x} ${y})`}>
    <path d={wRect(-w / 2, -h + 50, w, h - 80, seed, 2)} fill={CU.cream} stroke={CU.ink} strokeWidth={LW} />
    {[-0.25, 0, 0.25].map((k, i) => <path key={i} d={wLine([k * w, -h + 66], [k * w, -40], seed + 5 + i, 2)} stroke={CU.ink} strokeWidth={4} fill="none" opacity={0.6} />)}
    <path d={wRect(-w / 2 - 22, -h + 14, w + 44, 40, seed + 9, 1.5)} fill={CU.cream} stroke={CU.ink} strokeWidth={LW} />
    <path d={`M ${-w / 2 - 16} ${-h + 34} q -22 6 -8 24 q 12 8 18 -6`} fill="none" stroke={CU.ink} strokeWidth={5} strokeLinecap="round" />
    <path d={`M ${w / 2 + 16} ${-h + 34} q 22 6 8 24 q -12 8 -18 -6`} fill="none" stroke={CU.ink} strokeWidth={5} strokeLinecap="round" />
    <path d={wRect(-w / 2 - 14, -h - 6, w + 28, 22, seed + 11, 1.2)} fill={CU.cream} stroke={CU.ink} strokeWidth={LW - 1} />
    <path d={wRect(-w / 2 - 18, -32, w + 36, 32, seed + 12, 1.5)} fill={CU.cream} stroke={CU.ink} strokeWidth={LW} />
  </g>
);

/** Black-gloved thief hand on a striped sleeve, reaching from `from` to `at`. closed = fist holding coins. */
export const ThiefArm: React.FC<{from: Pt; at: Pt; closed: number; coins?: number}> = ({from, at, closed, coins = 0}) => {
  const ang = (Math.atan2(at[1] - from[1], at[0] - from[0]) * 180) / Math.PI;
  const wrist: Pt = [at[0] - Math.cos((ang * Math.PI) / 180) * 40, at[1] - Math.sin((ang * Math.PI) / 180) * 40];
  const fl = 50 - closed * 30;
  return (
    <g>
      <Tube pts={[from, wrist]} w={62} fill="#FFFFFF" />
      <polyline points={pl([from, wrist])} fill="none" stroke={CU.ink} strokeWidth={62} strokeDasharray="30 30" strokeDashoffset={10} />
      <g transform={`translate(${at[0]} ${at[1]}) rotate(${ang})`}>
        {coins > 0 && Array.from({length: coins}, (_, i) => (
          <g key={i} transform={`translate(${44 + i * 6} ${-20 + i * 14}) rotate(90)`}>
            <rect x={-62} y={-8} width={124} height={17} rx={7} fill={CU.gold} stroke={CU.ink} strokeWidth={4.5} />
          </g>
        ))}
        {[-30, -10, 10, 30].map((k, i) => {
          const a = ((k * (1 - closed * 0.7)) * Math.PI) / 180;
          const base: Pt = [26, k * 0.8];
          const tip: Pt = [26 + Math.cos(a) * fl, k * 0.8 + Math.sin(a) * fl + closed * (i - 1.5) * 4];
          return <Tube key={i} pts={[base, tip]} w={22} fill="#262626" lw={5} />;
        })}
        <path d={wEll(0, 0, 46, 40, 120)} fill="#262626" stroke={CU.ink} strokeWidth={LW} />
        <Tube pts={[[-14, 30], [18 + closed * 10, 46 - closed * 14]]} w={22} fill="#262626" lw={5} />
        <path d={wob('cuff', [[-44, -30], [-30, -44], [-30, 44], [-44, 30]], 121, 1.5)} fill="#FFFFFF" stroke={CU.ink} strokeWidth={5} />
      </g>
    </g>
  );
};

// ---------- hand lettering ----------
/** Hand-lettered marker caps, written on glyph by glyph (Kalam, per-glyph seeded tilt + baseline). */
export const Letters: React.FC<{
  text: string; x: number; y: number; size: number; t: number; at: number; color?: string; anchor?: 'start' | 'middle' | 'end';
  rot?: number; seed?: number; rate?: number; out?: number; halo?: number; first?: number;
}> = ({text, x, y, size, t, at, color = CU.ink, anchor = 'middle', rot = 0, seed = 1, rate = 0.035, out, halo = 0, first}) => {
  if (t < at) return null;
  const oq = out !== undefined ? ae.in(t, out, out + 0.2) : 0;
  if (oq >= 1) return null;
  const pop = ae.back(t, at, at + 0.3);
  const chars = [...text];
  let prev = 0;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${(0.88 + 0.12 * pop) * (1 - oq * 0.35)})`} opacity={1 - oq}>
      <text textAnchor={anchor} style={{fontFamily: HAND, fontWeight: 700, fontSize: size}} fill={color} stroke={halo ? '#FFFFFF' : 'none'} strokeWidth={halo}
        strokeLinejoin="round" paintOrder="stroke">
        {chars.map((ch, i) => {
          const o = (rnd(seed + i * 2.3) - 0.5) * size * 0.07;
          const dy = o - prev;
          prev = o;
          const q = clamp01((t - at - i * rate) / 0.07);
          return (
            <tspan key={i} dy={dy} rotate={(rnd(seed + i * 5.1) - 0.5) * 8} fillOpacity={q} strokeOpacity={q} fontSize={i === 0 && first ? size * first : undefined}>
              {ch}
            </tspan>
          );
        })}
      </text>
    </g>
  );
};

/** Slam-in: big → 1 with a squash on landing + four comic impact ticks. */
export const Slam: React.FC<{t: number; at: number; x: number; y: number; out?: number; children: React.ReactNode; ticks?: number; seed?: number}> = ({
  t, at, x, y, out, children, ticks = 120, seed = 1,
}) => {
  if (t < at) return null;
  const oq = out !== undefined ? ae.in(t, out, out + 0.18) : 0;
  if (oq >= 1) return null;
  const k = ae.out(t, at, at + 0.14);
  const v = clamp01(ae.spring(t, at + 0.12, 1.3));
  const {sx, sy} = t > at + 0.12 ? squash(v, 0.16) : {sx: 1, sy: 1};
  const sc = (1.75 - 0.75 * k) * (1 - oq * 0.4);
  const tq = t - at - 0.13;
  const seg = tq < 0 ? [0, 0] : [clamp01((tq - 0.1) / 0.2), clamp01(tq / 0.12)];
  return (
    <g transform={`translate(${x} ${y})`} opacity={clamp01((t - at) / 0.05) * (1 - oq)}>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dy], i) => (
        <path key={i} d={wLine([dx * ticks * 0.8, dy * ticks * 0.45], [dx * ticks * 1.15, dy * ticks * 0.7], seed + i, 1)} stroke={CU.ink} strokeWidth={7}
          strokeLinecap="round" fill="none" {...drawSeg(seg[0], seg[1])} />
      ))}
      <g transform={`scale(${sc * sx} ${sc * sy})`}>{children}</g>
    </g>
  );
};

/** Hand-drawn arrow from a to b, drawn on over [at, at+dur]. */
export const Arrow: React.FC<{a: Pt; b: Pt; bend?: number; t: number; at: number; dur?: number; color?: string; w?: number; seed?: number; out?: number}> = ({
  a, b, bend = 60, t, at, dur = 0.3, color = CU.ink, w = 8, seed = 1, out,
}) => {
  if (t < at) return null;
  const oq = out !== undefined ? ae.in(t, out, out + 0.18) : 0;
  if (oq >= 1) return null;
  const q = ae.out(t, at, at + dur);
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
  const cx = mx + nx * bend, cy = my + ny * bend;
  const ta = Math.atan2(b[1] - cy, b[0] - cx);
  const hq = ae.out(t, at + dur * 0.8, at + dur + 0.12);
  const head = (sgn: number) => {
    const aa = ta + Math.PI + sgn * 0.5;
    return `M ${b[0]} ${b[1]} L ${b[0] + Math.cos(aa) * 40 * hq} ${b[1] + Math.sin(aa) * 40 * hq}`;
  };
  return (
    <g opacity={1 - oq} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round">
      <path d={`M ${a[0]} ${a[1]} Q ${cx + (rnd(seed) - 0.5) * 10} ${cy} ${b[0]} ${b[1]}`} {...drawOn(q)} />
      {hq > 0.01 && <path d={head(1)} />}
      {hq > 0.01 && <path d={head(-1)} />}
    </g>
  );
};

/** Hand-drawn question mark that springs in. */
export const QMark: React.FC<{t: number; at: number; x: number; y: number; size?: number; rot?: number; out?: number; color?: string}> = ({t, at, x, y, size = 130, rot = 0, out, color = CU.ink}) => {
  if (t < at) return null;
  const oq = out !== undefined ? ae.in(t, out, out + 0.18) : 0;
  if (oq >= 1) return null;
  const v = ae.spring(t, at, 1.2);
  const bob = Math.sin((t - at) * 2.2) * 5;
  return (
    <g transform={`translate(${x} ${y + bob}) rotate(${rot + (1 - clamp01(v)) * -20}) scale(${Math.max(0, v) * (1 - oq)})`}>
      <text x={0} y={size * 0.35} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: size}} fill={color} stroke="#FFFFFF" strokeWidth={12} paintOrder="stroke" strokeLinejoin="round">?</text>
    </g>
  );
};

/** Four-point title sparkle (the genre's ✦ marks), slow breathing scale — never blinking. */
export const Sparkle: React.FC<{x: number; y: number; r: number; t: number; at: number; seed?: number}> = ({x, y, r, t, at, seed = 1}) => {
  if (t < at) return null;
  const v = clamp01(ae.spring(t, at, 1.1));
  const br = 1 + Math.sin(t * 2.6 + seed) * 0.08;
  return (
    <path d={`M 0 ${-r} Q 0 0 ${r} 0 Q 0 0 0 ${r} Q 0 0 ${-r} 0 Q 0 0 0 ${-r} Z`} transform={`translate(${x} ${y}) rotate(${(1 - v) * 90}) scale(${v * br})`}
      fill={CU.ink} stroke={CU.ink} strokeWidth={3} strokeLinejoin="round" />
  );
};

/** Thick marker chart line (green up / red down): ink under, colour over, drawn on. */
export const MarkerLine: React.FC<{d: string; q: number; color: string; w?: number}> = ({d, q, color, w = 18}) =>
  q <= 0.001 ? null : (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={CU.ink} strokeWidth={w + 12} {...drawOn(q)} />
      <path d={d} stroke={color} strokeWidth={w} {...drawOn(q)} />
    </g>
  );

// ---------- captions ----------
/** Hand-lettered caption: black Kalam with a white halo (readable over fur), active word green + marker underline.
 *  Lower area: portrait top 1585 (x 64–1016); landscape top 880, one line across x 240–1680 (useFrame()). */
export const Caption: React.FC<{t: number; pages: CaptionPage[]; y?: number}> = ({t, pages, y}) => {
  const fr = useFrame();
  const pg = pageAt(t, pages);
  if (!pg) return null;
  const side = fr.pick(64, 240);
  return (
    <div style={{position: 'absolute', left: side, right: side, top: y ?? fr.pick(1585, 880), display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'baseline'}}>
      {pg.words.map((w, i) => {
        const nx = pg.words[i + 1];
        const on = t >= w.start - 0.03 && (nx ? t < nx.start - 0.03 : t < Math.max(pg.end, w.end + 0.08));
        const inq = ae.out(t, pg.start - 0.08 + i * 0.04, pg.start + 0.08 + i * 0.04);
        const uq = on ? ae.out(t, w.start - 0.03, w.start + 0.1) : 0;
        return (
          <span key={i} style={{position: 'relative', display: 'inline-block', margin: '0 13px', fontFamily: HAND, fontWeight: 700, fontSize: 70, lineHeight: 1.18,
            color: on ? CU.greenDark : CU.ink, WebkitTextStroke: '14px #FFFFFF', paintOrder: 'stroke fill', opacity: inq, transform: `translateY(${(1 - inq) * 14}px) rotate(${(rnd(i + pg.start) - 0.5) * 3}deg)`}}>
            {on && (
              <div style={{position: 'absolute', left: -6, right: -6, bottom: 2, height: 20, clipPath: `inset(0 ${(1 - uq) * 100}% 0 0)`}}>
                <svg width="100%" height={20} viewBox="0 0 600 20" preserveAspectRatio="none" style={{position: 'absolute', left: 0, top: 0}}>
                  <path d="M 6 13 Q 150 6 300 11 T 594 9" stroke={CU.green} strokeWidth={10} fill="none" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </svg>
              </div>
            )}
            <span style={{position: 'relative'}}>{display(w.word)}</span>
          </span>
        );
      })}
    </div>
  );
};

// ---------- cast sheet ("karakter bisa diganti") ----------
export type CastSheetEntry = {look: CuanLook; name: string; sub?: string; pose?: CuanPose; dir?: 1 | -1};
/** The default lineup: one rig, six castings (different species, outfits, headwear, props). */
export const CUAN_SHEET: CastSheetEntry[] = [
  {look: CUAN_CAST.kapi, name: 'KAPI', sub: 'kapibara · kaos'},
  {look: CUAN_CAST.romulus, name: 'ROMULUS', sub: 'kapibara · toga · laurel', pose: {handR: [150, -210]}},
  {look: CUAN_CAST.buSiti, name: 'BU SITI', sub: 'manusia · kerudung · batik', pose: {handR: [100, -200]}},
  {look: CUAN_CAST.mangOjol, name: 'MANG OJOL', sub: 'kucing · helm · kemeja', pose: {handR: [150, -230], mouth: 'senyum'}},
  {look: CUAN_CAST.ayamJago, name: 'JURAGAN AYAM', sub: 'ayam · peci · batik', pose: {handR: [150, -230]}},
  {look: CUAN_CAST.akuntan, name: 'PAK AKUNTAN', sub: 'beruang madu · kemeja', pose: {}},
];
/** Cast lineup on the white page with hand-lettered name labels — portrait 3×2, landscape one row of six (useFrame()).
 *  Pass `cast` to show a buyer's own castings (≤ 6). Render as a still: `<Composition component={CuanCastSheet} …/>`. */
export const CuanCastSheet: React.FC<{cast?: CastSheetEntry[]; title?: [string, string]}> = ({cast = CUAN_SHEET, title = ['SATU RIG,', 'BANYAK KARAKTER']}) => {
  const {t} = useTime();
  const fr = useFrame();
  const list = cast.slice(0, 6);
  const n = list.length;
  return (
    <AbsoluteFill style={{background: CU.bg}}>
      <StyleFonts />
      <svg width={fr.W} height={fr.H} style={{position: 'absolute'}}>
        {fr.wide ? (
          <>
            <Letters text={`${title[0]} ${title[1]}`} x={960} y={170} size={104} t={9} at={0} seed={71} first={1.12} />
            <path d={wLine([560, 200], [1360, 194], 73, 3, 4)} stroke={CU.green} strokeWidth={10} strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            <Letters text={title[0]} x={540} y={190} size={110} t={9} at={0} seed={71} first={1.12} />
            <Letters text={title[1]} x={540} y={310} size={110} t={9} at={0} seed={72} first={1.12} color={CU.greenDark} />
            <path d={wLine([250, 340], [830, 334], 73, 3, 4)} stroke={CU.green} strokeWidth={10} strokeLinecap="round" fill="none" />
          </>
        )}
        {list.map((it, i) => {
          const cx = fr.wide ? 960 + (i - (n - 1) / 2) * 296 : 180 + (i % 3) * 360;
          const gy = fr.wide ? 830 : 990 + Math.floor(i / 3) * 580;
          const s = fr.wide ? 0.7 : 0.74;
          return (
            <g key={i}>
              <Critter look={it.look} t={t + 0.7 + i * 1.3} x={cx - 14} y={gy} s={s} seed={i + 1} pose={it.pose} dir={it.dir ?? 1} />
              <text x={cx} y={gy + fr.pick(66, 62)} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: fr.pick(44, 38)}} fill={CU.ink}>{it.name}</text>
              {it.sub && <text x={cx} y={gy + fr.pick(104, 96)} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 800, fontSize: fr.pick(25, 21)}} fill="#7A7A7A">{it.sub}</text>}
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};
