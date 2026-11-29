import React, {useEffect, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender} from 'remotion';
import {CaptionPage} from '../../components/WordCaptions';
import {display, Frame, pageAt, rnd, spline, StyleFonts, useFrame, useTime} from '../shared';
import {ae, wiggle} from '../motion';

// KONGLO kit — the 2D business-documentary look ("how X built an empire"): ink-outlined cel-shaded illustration,
// golden-hour palette in flat bands, realistic-proportion period people, parchment maps, condensed-caps titles with a
// serif accent. Everything is flat colour: depth comes from hard shade bands (teal-navy tinted), outlines and parallax.
//
//   J / shade / lite / mixc         palette + flat shade helpers (shade tint = teal-navy, never a gradient)
//   KongloLook / KONGLO_CAST      everything visual about a character; presets
//   Person                          the rig: 3/4 view, ~7.3 heads, FK + 2-bone IK arms (hands really hold), walk,
//                                   idle (breath, sway, irregular blink), follow-through (cloak, fez tassel)
//   Caption                         Barlow 800 caps, white, hard ink edge band, active word amber
//   Kicker / SlamTitle / SerifLine  documentary title pieces (frame-aware: full width, or a column via x + w)
//   layer(cam, depth)               parallax Ken-Burns transform for one depth layer
//   framed(cam, useFrame(), px, py) landscape: world point (px, py) lands mid-frame (portrait: unchanged)
//   KongloCastSheet                 the cast lineup: one rig, six castings (portrait 2×3, landscape 1×6)
//   useKglFonts()                   hold the frame until the three KONGLO fonts have loaded

// ---------- palette ----------
export const J = {
  ink: '#2a1c15', inkSoft: '#4b3527',
  sky: ['#e3955f', '#eca86d', '#f3bd82', '#f8d29b', '#fbe3b5'],
  sun: '#fff1cf', moon: '#fbeed2',
  cloud: '#f8d7a3', cloudShade: '#e6ad7b',
  hillFar: '#c88f78', hillFar2: '#b47d6c', hillMid: '#a07a5c',
  stone: '#efd6a7', stoneShade: '#c99f78', stoneDeep: '#9f7959',
  terracotta: '#b9593a', terracottaShade: '#8c412f',
  ochre: '#cf9b5f', ochreShade: '#a97647', ochreDeep: '#7d5537',
  plaster: '#e2b47d', plasterShade: '#bf8d5f',
  sea: '#5f8f8b', seaDeep: '#47727a', seaLite: '#82aba1', glint: '#f6d79e',
  teal: '#2f4b57', tealSoft: '#3f6068',
  pine: '#5f6d3c', pineShade: '#45522e', grass: '#a59a55', grassShade: '#7f7a43',
  wood: '#8c5b35', woodShade: '#663f25', woodLite: '#a97646',
  parchment: '#ecd4a1', parchShade: '#d6b47b', parchDeep: '#b88f58', parchInk: '#5b3e26',
  red: '#b3352b', redShade: '#86261f', amber: '#f2a83a', cream: '#fff6e5', gold: '#d9a53e', goldShade: '#a87a28',
  purple: '#6b3a6e',
};
export const HEADF = "'Kgl Head', 'Bebas Neue', sans-serif";
export const SERIF = "'Kgl Serif', 'DM Serif Display', serif";
export const TEXTF = "'Kgl Text', 'Barlow Condensed', sans-serif";

const hx = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const toHex = (v: number[]) => '#' + v.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
/** Flat colour mix (a → b by q). */
export const mixc = (a: string, b: string, q: number) => {
  const A = hx(a), B = hx(b);
  return toHex(A.map((v, i) => v + (B[i] - v) * q));
};
/** Cel shade: tint toward the teal-navy shadow colour (hard band colour, not a gradient). */
export const shade = (c: string, q = 0.32) => mixc(c, '#2b4152', q);
/** Cel highlight: tint toward warm sunlight. */
export const lite = (c: string, q = 0.22) => mixc(c, '#fff2d2', q);
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export type V2 = [number, number];

// ---------- camera / parallax ----------
/**
 * Ken-Burns camera: x/y = screen offset (scaled by each layer's depth), s = zoom. Worlds are authored on the portrait
 * sheet with the pivot at world (540, 960). Optional (v1.19, landscape): px/py = world pivot, cx/cy = the screen point
 * the pivot lands on — set both with framed(cam, fr, px, py); omitted = portrait (pivot 540/960 on screen 540/960).
 */
export type Cam = {x: number; y: number; s: number; cx?: number; cy?: number; px?: number; py?: number};
/** Transform for one parallax layer. depth 0 = sky (barely moves), 1 = the subject plane, >1 = foreground. */
export const layer = (cam: Cam, depth: number, px = cam.px ?? 540, py = cam.py ?? 960) => {
  const s = Math.pow(cam.s, 0.3 + 0.7 * depth);
  return `translate(${(cam.cx ?? px) + cam.x * depth} ${(cam.cy ?? py) + cam.y * depth}) scale(${s}) translate(${-px} ${-py})`;
};
/**
 * Frame a camera for the composition being rendered: world point (px, py) lands at the frame centre on every layer.
 * Portrait with the defaults = unchanged. Landscape sees ≈ 1.78× the width and 0.56× the height of portrait at the same
 * s, so pick py where the shot's subject is (e.g. a quay at y 1700 → py ≈ 1340) and keep s ≥ ≈ 0.9.
 */
export const framed = (cam: Cam, fr: Frame, px = 540, py = 960): Cam => (fr.wide ? {...cam, cx: fr.cx, cy: fr.cy, px, py} : cam);
/** Screen point of world point (wx, wy) on a layer of the given depth (pin a title or tag to something in the set). */
export const layerPt = (cam: Cam, depth: number, wx: number, wy: number): V2 => {
  const px = cam.px ?? 540, py = cam.py ?? 960, s = Math.pow(cam.s, 0.3 + 0.7 * depth);
  return [(cam.cx ?? px) + cam.x * depth + (wx - px) * s, (cam.cy ?? py) + cam.y * depth + (wy - py) * s];
};

/** Hold the frame until the three KONGLO fonts (Kgl Head / Serif / Text, registered by <StyleFonts />) have loaded. */
const KGL_FONTS = ["400 100px 'Kgl Head'", "400 60px 'Kgl Serif'", "800 60px 'Kgl Text'", "600 40px 'Kgl Text'"];
export const useKglFonts = () => {
  const [handle] = useState(() => delayRender('konglo fonts'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all(KGL_FONTS.map((f) => document.fonts.load(f))).then(() => setReady(true)).catch(() => setReady(true));
  }, []);
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);
  return ready;
};

// ---------- the look ----------
export type Hair = 'pendek' | 'klimis' | 'botak' | 'keriting' | 'panjang' | 'sanggul' | 'cepak';
export type Facial = 'none' | 'kumis' | 'jenggot' | 'janggut' | 'brewok';
export type Headwear = 'none' | 'laurel' | 'kopiah' | 'fez' | 'turban' | 'bowler' | 'kerudung' | 'caping' | 'helm' | 'hoed' | 'morion' | 'tricorn' | 'blangkon';
export type Garment = 'toga' | 'tunik' | 'jas' | 'beskap' | 'kurta' | 'kemeja' | 'kebaya' | 'wambuis';
export type Lower = 'celana' | 'kain' | 'kaki' | 'pof';
export type HandProp = 'none' | 'tongkat' | 'gulungan' | 'senapan';
export type Carry = 'none' | 'koper' | 'buku' | 'keranjang' | 'karung' | 'peti';

export type KongloLook = {
  name: string;
  face: 'oval' | 'kotak' | 'bulat' | 'panjang';
  skin: string;
  hair: Hair; hairColor: string;
  facial: Facial; facialColor?: string;
  brows?: 'tebal' | 'tipis';
  headwear: Headwear; headwearColor?: string; headwearTrim?: string;
  garment: Garment; garmentColor: string; trim?: string; inner?: string; tie?: string;
  lower: Lower; lowerColor: string; batik?: boolean;
  shoes: 'sandal' | 'sepatu' | 'selop' | 'boot'; shoeColor: string;
  cloak?: string; glasses?: boolean; watchChain?: boolean; scarf?: string; brooch?: boolean;
  /** 17th-c. Dutch extras: millstone ruff / falling flat collar, knee-breeches stockings, sash, gold chain, hat plume */
  collar?: 'ruff' | 'kerah'; stocking?: string; sash?: string; chain?: boolean; plume?: string;
  prop: HandProp; propStyle?: 'cane' | 'staff' | 'lituus'; propColor?: string;
  carry: Carry; carryColor?: string;
  build?: number; height?: number;
};

const SKIN = {terang: '#f0c49b', sawo: '#d39a6c', kuning: '#e7b487', coklat: '#b97c52', gelap: '#8f5a3a', zaitun: '#cf9c70'};
export const SKINS = SKIN;

export const KONGLO_CAST: Record<string, KongloLook> = {
  // story roles
  romulus: {name: 'Romulus', face: 'kotak', skin: SKIN.zaitun, hair: 'keriting', hairColor: '#4a2f1f', facial: 'jenggot', facialColor: '#4a2f1f', brows: 'tebal',
    headwear: 'laurel', headwearColor: '#d2a23d', garment: 'toga', garmentColor: '#f4ead4', trim: '#6b3a6e', lower: 'kaki', lowerColor: SKIN.zaitun,
    shoes: 'sandal', shoeColor: '#7a4a2a', cloak: '#a8322a', prop: 'tongkat', propStyle: 'lituus', propColor: '#c99a45', carry: 'none', build: 1.1, height: 1.02},
  saudagarRoma: {name: 'Saudagar Roma', face: 'oval', skin: SKIN.zaitun, hair: 'pendek', hairColor: '#3b271b', facial: 'janggut', facialColor: '#3b271b', brows: 'tebal',
    headwear: 'none', garment: 'tunik', garmentColor: '#c46a3f', trim: '#e9c27a', lower: 'kaki', lowerColor: SKIN.zaitun, shoes: 'sandal', shoeColor: '#6e4428',
    cloak: '#3f6068', prop: 'none', carry: 'none', build: 1.05},
  // cast sheet six
  saudagar: {name: 'Saudagar', face: 'panjang', skin: SKIN.sawo, hair: 'pendek', hairColor: '#e9e1d2', facial: 'jenggot', facialColor: '#ece6da', brows: 'tebal',
    headwear: 'turban', headwearColor: '#f1e6cf', headwearTrim: '#c79a45', garment: 'kurta', garmentColor: '#f3ead8', trim: '#c79a45', lower: 'celana', lowerColor: '#e8dcc4',
    shoes: 'selop', shoeColor: '#7b4b2a', scarf: '#9c3b2c', prop: 'none', carry: 'buku', carryColor: '#7c3a26', build: 1.0},
  juraganPabrik: {name: 'Juragan 1920-an', face: 'bulat', skin: SKIN.kuning, hair: 'klimis', hairColor: '#1f1712', facial: 'kumis', facialColor: '#1f1712',
    headwear: 'kopiah', headwearColor: '#1e1a1c', garment: 'beskap', garmentColor: '#f2ecdf', trim: '#d0a648', lower: 'kain', lowerColor: '#7a4a2c', batik: true,
    shoes: 'selop', shoeColor: '#2a1c15', watchChain: true, prop: 'tongkat', propStyle: 'cane', propColor: '#5a3820', carry: 'none', build: 1.14},
  ceo: {name: 'CEO Modern', face: 'oval', skin: SKIN.terang, hair: 'cepak', hairColor: '#231a15', facial: 'none', headwear: 'none', glasses: true,
    garment: 'jas', garmentColor: '#2f3f57', inner: '#f4f1ea', tie: '#a8322a', lower: 'celana', lowerColor: '#2a374c', shoes: 'sepatu', shoeColor: '#1d1512',
    prop: 'none', carry: 'koper', carryColor: '#5b3a24', build: 1.0, height: 1.02},
  buruh: {name: 'Buruh', face: 'kotak', skin: SKIN.coklat, hair: 'cepak', hairColor: '#1d1511', facial: 'brewok', headwear: 'helm', headwearColor: '#e7b23a',
    garment: 'kemeja', garmentColor: '#4f6f8a', trim: '#7a5a3a', lower: 'celana', lowerColor: '#3d3a3a', shoes: 'boot', shoeColor: '#4a3022', scarf: '#e9e0cf',
    prop: 'none', carry: 'none', build: 1.08},
  pedagangPasar: {name: 'Pedagang Pasar', face: 'bulat', skin: SKIN.sawo, hair: 'panjang', hairColor: '#1f1612', facial: 'none', brows: 'tipis',
    headwear: 'kerudung', headwearColor: '#3f7a74', garment: 'kebaya', garmentColor: '#d9874a', inner: '#f2dcb6', brooch: true, lower: 'kain', lowerColor: '#5e3b2a', batik: true,
    shoes: 'sandal', shoeColor: '#6b432a', prop: 'none', carry: 'keranjang', carryColor: '#b07a40', build: 0.95, height: 0.94},
  // Roman crowd
  wargaA: {name: 'Warga Roma', face: 'oval', skin: SKIN.sawo, hair: 'pendek', hairColor: '#2c1d14', facial: 'none', headwear: 'none', garment: 'tunik', garmentColor: '#d9c39a',
    trim: '#8c5b35', lower: 'kaki', lowerColor: SKIN.sawo, shoes: 'sandal', shoeColor: '#6e4428', prop: 'none', carry: 'none'},
  wargaB: {name: 'Warga Roma', face: 'bulat', skin: SKIN.zaitun, hair: 'panjang', hairColor: '#3a2418', facial: 'none', brows: 'tipis', headwear: 'kerudung',
    headwearColor: '#b06a48', garment: 'kebaya', garmentColor: '#5f7f78', inner: '#e9d4ad', lower: 'kain', lowerColor: '#86624a', shoes: 'sandal', shoeColor: '#6e4428',
    prop: 'none', carry: 'keranjang', carryColor: '#b07a40', build: 0.94, height: 0.94},
  wargaC: {name: 'Tetua Roma', face: 'panjang', skin: SKIN.terang, hair: 'botak', hairColor: '#d9d2c4', facial: 'jenggot', facialColor: '#e4ded2', headwear: 'none',
    garment: 'toga', garmentColor: '#efe2c6', trim: '#9c3b2c', lower: 'kaki', lowerColor: SKIN.terang, shoes: 'sandal', shoeColor: '#6e4428', prop: 'tongkat', propStyle: 'cane',
    propColor: '#6b4426', carry: 'none'},
  wargaD: {name: 'Kuli Pelabuhan', face: 'kotak', skin: SKIN.coklat, hair: 'keriting', hairColor: '#1d1410', facial: 'brewok', headwear: 'none', garment: 'tunik',
    garmentColor: '#8a6a4a', trim: '#5a3c26', lower: 'kaki', lowerColor: SKIN.coklat, shoes: 'sandal', shoeColor: '#4e321f', prop: 'none', carry: 'none', build: 1.12},
  wargaE: {name: 'Pedagang Roma', face: 'oval', skin: SKIN.kuning, hair: 'keriting', hairColor: '#4a2f1f', facial: 'kumis', facialColor: '#4a2f1f', headwear: 'none',
    garment: 'tunik', garmentColor: '#4f7774', trim: '#d9b26a', lower: 'kaki', lowerColor: SKIN.kuning, shoes: 'sandal', shoeColor: '#6e4428', prop: 'none', carry: 'none'},
  // 17th–18th-c. trading-company roles (generic period people, no likenesses)
  direktur: {name: 'Direktur Kongsi', face: 'panjang', skin: SKIN.terang, hair: 'panjang', hairColor: '#8a7a6a', facial: 'janggut', facialColor: '#8a7a6a', brows: 'tebal',
    headwear: 'hoed', headwearColor: '#24201f', headwearTrim: '#a87a28', garment: 'wambuis', garmentColor: '#2a2629', trim: '#5a4c44', collar: 'ruff', lower: 'pof', lowerColor: '#262225',
    stocking: '#2e2a2c', shoes: 'sepatu', shoeColor: '#1d1512', cloak: '#1f1c20', chain: true, prop: 'none', carry: 'none', build: 1.06, height: 1.02},
  koopman: {name: 'Saudagar Kongsi', face: 'oval', skin: SKIN.terang, hair: 'panjang', hairColor: '#5a3a24', facial: 'kumis', facialColor: '#5a3a24',
    headwear: 'hoed', headwearColor: '#3a2c24', headwearTrim: '#7a5a3a', garment: 'wambuis', garmentColor: '#6b4a32', trim: '#a8784a', collar: 'kerah', lower: 'pof', lowerColor: '#4e3a2a',
    stocking: '#d8cdb5', shoes: 'sepatu', shoeColor: '#2a1c15', prop: 'none', carry: 'buku', carryColor: '#7c3a26'},
  burgerA: {name: 'Pemegang Saham', face: 'kotak', skin: SKIN.terang, hair: 'pendek', hairColor: '#c9a46a', facial: 'kumis', facialColor: '#c9a46a',
    headwear: 'hoed', headwearColor: '#3f4a55', garment: 'wambuis', garmentColor: '#4f6070', trim: '#8aa0a8', collar: 'kerah', lower: 'pof', lowerColor: '#3a4652',
    stocking: '#e6dcc6', shoes: 'sepatu', shoeColor: '#2a1c15', prop: 'none', carry: 'none'},
  burgerB: {name: 'Pemegang Saham', face: 'bulat', skin: SKIN.terang, hair: 'sanggul', hairColor: '#7a4a2a', facial: 'none', brows: 'tipis',
    headwear: 'kerudung', headwearColor: '#f1ebdf', garment: 'kebaya', garmentColor: '#3a3436', inner: '#efe4cf', collar: 'ruff', lower: 'kain', lowerColor: '#2f2a2c',
    shoes: 'sepatu', shoeColor: '#2a1c15', prop: 'none', carry: 'keranjang', carryColor: '#b07a40', build: 0.96, height: 0.93},
  burgerC: {name: 'Pemegang Saham', face: 'panjang', skin: SKIN.terang, hair: 'botak', hairColor: '#d9d2c4', facial: 'jenggot', facialColor: '#e4ded2',
    headwear: 'none', garment: 'wambuis', garmentColor: '#2c2a2e', trim: '#6a6064', collar: 'ruff', lower: 'pof', lowerColor: '#2c2a2e', stocking: '#3a3638',
    shoes: 'sepatu', shoeColor: '#1d1512', prop: 'tongkat', propStyle: 'cane', propColor: '#5a3820', carry: 'none'},
  burgerD: {name: 'Pemegang Saham', face: 'oval', skin: SKIN.kuning, hair: 'keriting', hairColor: '#3a2418', facial: 'none',
    headwear: 'hoed', headwearColor: '#6b3a2a', garment: 'wambuis', garmentColor: '#8a5a3a', trim: '#d9b26a', collar: 'kerah', lower: 'pof', lowerColor: '#5a4030',
    stocking: '#ddd0b4', shoes: 'sepatu', shoeColor: '#2a1c15', prop: 'none', carry: 'none', build: 0.98},
  serdadu: {name: 'Serdadu Kongsi', face: 'kotak', skin: SKIN.terang, hair: 'pendek', hairColor: '#6a4a30', facial: 'kumis', facialColor: '#6a4a30',
    headwear: 'morion', headwearColor: '#9aa3a6', garment: 'wambuis', garmentColor: '#b58a52', trim: '#8a6436', collar: 'kerah', sash: '#d9762e', lower: 'pof', lowerColor: '#5a4a3a',
    stocking: '#cfc4ad', shoes: 'boot', shoeColor: '#4a3022', prop: 'senapan', propColor: '#6b4426', carry: 'none', build: 1.04},
  klerk: {name: 'Pegawai Kongsi', face: 'oval', skin: SKIN.terang, hair: 'pendek', hairColor: '#4a3020', facial: 'none',
    headwear: 'none', garment: 'wambuis', garmentColor: '#33393f', trim: '#5a6268', collar: 'kerah', lower: 'pof', lowerColor: '#2c3136', stocking: '#cfc6b2',
    shoes: 'sepatu', shoeColor: '#1d1512', prop: 'none', carry: 'none', build: 0.96},
  pejabat: {name: 'Pejabat Kongsi', face: 'bulat', skin: SKIN.terang, hair: 'panjang', hairColor: '#3a2a20', facial: 'kumis', facialColor: '#3a2a20', brows: 'tebal',
    headwear: 'hoed', headwearColor: '#2a2224', headwearTrim: '#d9a53e', plume: '#efe6d2', garment: 'wambuis', garmentColor: '#7e2c28', trim: '#d9a53e', collar: 'ruff', chain: true,
    lower: 'pof', lowerColor: '#5a2422', stocking: '#e8dcc4', shoes: 'sepatu', shoeColor: '#1d1512', prop: 'none', carry: 'none', build: 1.26},
  rajaLokal: {name: 'Penguasa Lokal', face: 'oval', skin: SKIN.sawo, hair: 'pendek', hairColor: '#1f1612', facial: 'kumis', facialColor: '#1f1612',
    headwear: 'blangkon', headwearColor: '#6a3e22', headwearTrim: '#2a1c15', garment: 'beskap', garmentColor: '#2f3a52', trim: '#d0a648', lower: 'kain', lowerColor: '#7a4a2c', batik: true,
    shoes: 'selop', shoeColor: '#2a1c15', watchChain: true, prop: 'none', carry: 'none', build: 1.02},
  pejabatNegara: {name: 'Pejabat Negara', face: 'kotak', skin: SKIN.terang, hair: 'klimis', hairColor: '#e8e2d6', facial: 'none',
    headwear: 'tricorn', headwearColor: '#1f1c20', headwearTrim: '#d9a53e', garment: 'jas', garmentColor: '#2c4468', inner: '#f1ebdf', lower: 'pof', lowerColor: '#ece4d2',
    stocking: '#f3ede1', shoes: 'sepatu', shoeColor: '#1d1512', prop: 'none', carry: 'none', build: 1.02},
  kuliJawa: {name: 'Kuli Pelabuhan', face: 'kotak', skin: SKIN.coklat, hair: 'cepak', hairColor: '#1d1410', facial: 'none', headwear: 'caping', headwearColor: '#c9a35b',
    garment: 'kemeja', garmentColor: '#a07a4a', trim: '#5a3c26', lower: 'celana', lowerColor: '#4a3a2e', shoes: 'sandal', shoeColor: '#4e321f', prop: 'none', carry: 'none', build: 1.04},
};

// ---------- pose ----------
export type JPose = {
  armF?: number; elbowF?: number; armB?: number; elbowB?: number; // degrees from hanging; + swings toward screen-left
  handF?: V2; handB?: V2; // IK grip targets (rig-local units) — the fist centre lands exactly here
  bendF?: 1 | -1; bendB?: 1 | -1; bFront?: boolean;
  head?: number; lean?: number; look?: V2; turn?: number; // turn: −1..1 eyes/face toward screen-left/right
  walk?: number; // walk phase in cycles (undefined = standing)
  staffLift?: number; // planted staff raised by this many units (hand follows)
  wind?: number; // 0..1 extra wind on cloak / tassel
  mouth?: 'diam' | 'senyum' | 'buka' | 'cemberut';
  brow?: 'datar' | 'naik' | 'marah' | 'sedih';
  idle?: number; noSway?: boolean;
  grip?: V2; // planted prop grip (rig-local) — default per prop
};

const L1 = 178, L2 = 166, FIST = 20;
const SY = -815;
const toR = Math.PI / 180;

const fk = (sx: number, sy: number, a: number, e: number) => {
  const ar = a * toR, er = (a + e) * toR;
  const el: V2 = [sx - Math.sin(ar) * L1, sy + Math.cos(ar) * L1];
  const wr: V2 = [el[0] - Math.sin(er) * L2, el[1] + Math.cos(er) * L2];
  return {el, wr, ang: a + e};
};
const ikRaw = (sx: number, sy: number, tx: number, ty: number, bend: number) => {
  let dx = tx - sx, dy = ty - sy;
  let d = Math.hypot(dx, dy) || 1;
  const maxD = L1 + L2 - 0.5;
  if (d > maxD) { dx *= maxD / d; dy *= maxD / d; d = maxD; }
  const base = Math.atan2(-dx, dy);
  const A = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const B = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
  return {a: (base + bend * A) / toR, e: (-bend * (Math.PI - B)) / toR};
};
/** IK so the FIST centre (not the wrist) lands on the target: two passes. */
const ik = (sx: number, sy: number, tx: number, ty: number, bend: number) => {
  let r = ikRaw(sx, sy, tx, ty, bend);
  for (let k = 0; k < 2; k++) {
    const ang = (r.a + r.e) * toR;
    r = ikRaw(sx, sy, tx + Math.sin(ang) * FIST, ty - Math.cos(ang) * FIST, bend);
  }
  return r;
};

/** Irregular blink: closed for 0.1 s at intervals of 2–4 s (deterministic per seed). */
export const blinkAt = (t: number, seed: number) => {
  let tk = 0.6 + rnd(seed * 7.1) * 2;
  for (let k = 0; k < 40 && tk <= t; k++) {
    if (t - tk < 0.1) return true;
    tk += 2 + rnd(seed * 13.3 + k) * 2;
  }
  return false;
};

const Cap: React.FC<{pts: V2[]; w: number; fill: string; lw: number}> = ({pts, w, fill, lw}) => {
  const P = pts.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ');
  return (
    <>
      <polyline points={P} stroke={J.ink} strokeWidth={w + lw * 2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={P} stroke={fill} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
};
const along = (a: V2, b: V2, q: number): V2 => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];

// garments: hem height + half width at hem
const HEM: Record<Garment, [number, number]> = {
  toga: [-62, 132], tunik: [-300, 104], jas: [-462, 86], beskap: [-470, 88], kurta: [-262, 100], kemeja: [-520, 78], kebaya: [-468, 92], wambuis: [-452, 92],
};
const SLEEVE: Record<Garment, 'long' | 'short' | 'rolled' | 'drape'> = {
  toga: 'drape', tunik: 'short', jas: 'long', beskap: 'long', kurta: 'long', kemeja: 'rolled', kebaya: 'long', wambuis: 'long',
};

const facePts = (f: KongloLook['face']): V2[] => {
  const k = f === 'kotak' ? {jw: 1.12, ch: 0, cw: 1.04} : f === 'bulat' ? {jw: 1.06, ch: -6, cw: 1.1} : f === 'panjang' ? {jw: 0.94, ch: 10, cw: 0.94} : {jw: 1, ch: 0, cw: 1};
  return [
    [2, -72], [40 * k.cw, -60], [53 * k.cw, -18], [50 * k.cw, 18], [38 * k.jw, 46 + k.ch * 0.5], [10 * k.jw, 66 + k.ch], [-14, 70 + k.ch],
    [-38 * k.jw, 52 + k.ch * 0.6], [-49 * k.cw, 16], [-50 * k.cw, -22], [-36 * k.cw, -58],
  ];
};

/**
 * The KONGLO character rig. Origin = between the feet on the ground, units ≈ 1000 tall at s = 1 (realistic
 * proportions, ~7.3 heads). Facing 3/4 toward screen-left. Look (costume) and pose (animation) are independent.
 */
export const Person: React.FC<{
  look: KongloLook; pose?: JPose; t: number; x: number; y: number; s: number; seed?: number; id: string; flip?: boolean; lineW?: number;
}> = ({look: L, pose = {}, t, x, y, s, seed = 1, id, flip = false, lineW}) => {
  const b = L.build ?? 1;
  const hgt = L.height ?? 1;
  const lw = lineW ?? clamp(2.5 / (s * hgt), 3, 8);
  const idle = pose.idle ?? 1;
  const breath = Math.sin((t / 3.4) * Math.PI * 2 + seed * 2.1) * idle;
  const breathLag = Math.sin(((t - 0.14) / 3.4) * Math.PI * 2 + seed * 2.1) * idle;
  const walking = pose.walk !== undefined;
  const ph = (pose.walk ?? 0) * Math.PI * 2;
  const bob = walking ? -Math.abs(Math.cos(ph)) * 10 + 6 : 0;
  const locked = !!(pose.handF || pose.handB) || pose.noSway || L.prop === 'tongkat' || L.prop === 'senapan';
  const sway = locked ? 0 : wiggle(t, 0.16, 0.55, seed) * idle;
  const lean = (pose.lean ?? 0) + (walking ? 3 : 0);
  const sy = SY - breath * 3.2 + bob;
  const sf: V2 = [-92 * b + lean * 4, sy + 24];
  const sb: V2 = [82 * b + lean * 4, sy + 22];
  const [hemY, hemW0] = HEM[L.garment];
  const hemW = hemW0 * (L.garment === 'toga' ? 1 : b);
  const sk = L.skin, skS = shade(sk, 0.3);
  const gc = L.garmentColor, gS = shade(gc, 0.26);

  // ---- legs ----
  const hipY = -500 + bob;
  const legA = walking ? Math.sin(ph) * 24 : 3;
  const legB = walking ? -Math.sin(ph) * 24 : -3;
  const kneeA = walking ? Math.max(0, -Math.cos(ph)) * 34 : 0;
  const kneeB = walking ? Math.max(0, Math.cos(ph)) * 34 : 0;
  const leg = (hx0: number, th: number, kn: number) => {
    const hip: V2 = [hx0, hipY];
    const knee: V2 = [hip[0] - Math.sin(th * toR) * 236, hip[1] + Math.cos(th * toR) * 236];
    const ank: V2 = [knee[0] - Math.sin((th - kn) * toR) * 226, knee[1] + Math.cos((th - kn) * toR) * 226];
    const lift = walking ? Math.max(0, ank[1] - -36) : 0;
    return {hip, knee, ank: [ank[0], ank[1] - lift] as V2};
  };
  const lgB = leg(34 * b, legB, kneeB);
  const lgF = leg(-36 * b, legA, kneeA);
  const groundAnk = (a: V2): V2 => (walking ? a : [a[0], -36]);

  // ---- arms ----
  const swingF = walking ? -Math.sin(ph) * 16 : 0;
  const lift = pose.staffLift ?? 0;
  const grip0: V2 | undefined = L.prop === 'tongkat' ? pose.grip ?? (L.propStyle === 'cane' ? [-142, -470] : [-220, -640]) : undefined;
  const grip: V2 | undefined = grip0 ? [grip0[0], grip0[1] - lift] : undefined;
  // shouldered musket: butt in front of the hip, barrel up past the back shoulder; the front hand grips the stock
  const MB: V2 = [40, -500 + bob], MT: V2 = [168, -1290 + bob];
  const musketGrip: V2 | undefined = L.prop === 'senapan' ? along(MB, MT, 0.13) : undefined;
  const tgtF = pose.handF ?? grip ?? musketGrip;
  const armF = tgtF ? ik(sf[0], sf[1], tgtF[0], tgtF[1], pose.bendF ?? -1) : {a: (pose.armF ?? 7) + swingF + sway * 2, e: pose.elbowF ?? -12};
  const carryHang = L.carry !== 'none';
  const armB = pose.handB
    ? ik(sb[0], sb[1], pose.handB[0], pose.handB[1], pose.bendB ?? 1)
    : {a: (pose.armB ?? (carryHang ? -9 : -6)) - swingF + sway * 2, e: pose.elbowB ?? (carryHang ? 4 : -10)};
  const F = fk(sf[0], sf[1], armF.a, armF.e);
  const B = fk(sb[0], sb[1], armB.a, armB.e);

  const sleeve = SLEEVE[L.garment];
  const armDraw = (sh: V2, k: {el: V2; wr: V2; ang: number}, back: boolean) => {
    const skc = back ? skS : sk;
    const gcc = back ? gS : gc;
    const pts: V2[] = [sh, k.el, k.wr];
    return (
      <g>
        <Cap pts={pts} w={38} fill={skc} lw={lw} />
        {sleeve === 'long' && <Cap pts={[sh, k.el, along(k.el, k.wr, 0.86)]} w={50} fill={gcc} lw={lw} />}
        {sleeve === 'long' && L.trim && L.garment !== 'jas' && <Cap pts={[along(k.el, k.wr, 0.8), along(k.el, k.wr, 0.86)]} w={50} fill={back ? shade(L.trim) : L.trim} lw={lw} />}
        {sleeve === 'short' && <Cap pts={[sh, along(sh, k.el, 0.6)]} w={54} fill={gcc} lw={lw} />}
        {sleeve === 'drape' && <Cap pts={[sh, along(sh, k.el, 0.42)]} w={58} fill={gcc} lw={lw} />}
        {sleeve === 'rolled' && <>
          <Cap pts={[sh, along(sh, k.el, 0.9)]} w={52} fill={gcc} lw={lw} />
          <Cap pts={[along(sh, k.el, 0.8), along(sh, k.el, 0.92)]} w={56} fill={back ? shade(lite(gc)) : lite(gc)} lw={lw} />
        </>}
        {L.garment === 'jas' && <Cap pts={[along(k.el, k.wr, 0.84), along(k.el, k.wr, 0.9)]} w={42} fill={L.inner ?? '#fff'} lw={lw} />}
      </g>
    );
  };
  const hand = (k: {wr: V2; ang: number}, closed: boolean, back: boolean) => (
    <g transform={`translate(${k.wr[0].toFixed(1)} ${k.wr[1].toFixed(1)}) rotate(${k.ang.toFixed(2)})`}>
      {closed ? (
        <>
          <ellipse cx={0} cy={FIST} rx={25} ry={23} fill={back ? skS : sk} stroke={J.ink} strokeWidth={lw} />
          <path d={`M -14 ${FIST - 6} q 12 6 24 0`} stroke={J.ink} strokeWidth={lw * 0.6} fill="none" strokeLinecap="round" />
        </>
      ) : (
        <g transform={`scale(${k.ang < -45 ? -1.22 : 1.22} 1.22)`}>
          <path d="M -17 8 Q -32 14 -30 30 Q -22 32 -16 22" fill={back ? skS : sk} stroke={J.ink} strokeWidth={lw * 0.8} strokeLinejoin="round" />
          <path d="M -17 -2 L -19 30 Q -17 54 -2 56 Q 15 55 18 34 L 16 -2 Z" fill={back ? skS : sk} stroke={J.ink} strokeWidth={lw * 0.82} strokeLinejoin="round" />
          <path d="M -9 34 L -10 52 M 0 35 L 0 55 M 9 34 L 10 51" stroke={J.ink} strokeWidth={lw * 0.5} strokeLinecap="round" />
        </g>
      )}
    </g>
  );

  // ---- torso ----
  const nl = -26 + lean * 4, nr = 24 + lean * 4;
  const wf = -74 * b + lean * 2, wb = 70 * b + lean * 2;
  const tor = `M ${nl} ${sy - 20} Q ${sf[0] * 0.55} ${sy - 14} ${sf[0] - 2} ${sy + 2} Q ${sf[0] - 22} ${sy + 24} ${sf[0] - 14} ${sy + 80} L ${wf} -585 L ${-hemW} ${hemY} Q ${0} ${hemY + 16} ${hemW * 0.96} ${hemY} L ${wb} -585 L ${sb[0] + 14} ${sy + 80} Q ${sb[0] + 22} ${sy + 24} ${sb[0] + 2} ${sy + 2} Q ${sb[0] * 0.55} ${sy - 14} ${nr} ${sy - 20} Q ${-2} ${sy - 6} ${nl} ${sy - 20} Z`;
  const shadeBand = `M ${30 * b + lean * 3} ${sy - 40} Q ${12 * b} -650 ${36 * b} ${hemY + 30} L 400 ${hemY + 30} L 400 ${sy - 40} Z`;
  const cid = `${id}-tor`;

  // ---- head ----
  const turn = pose.turn ?? 0;
  const headRot = (pose.head ?? 0) + (locked ? 0 : wiggle(t - 0.1, 0.2, 1.3, seed + 3) * idle) + lean * 0.6;
  const hcx = -6 + lean * 5, hcy = sy - 124 - breathLag * 1.4;
  const closedEye = blinkAt(t, seed);
  const look: V2 = pose.look ?? [-0.3 + turn * 0.6, 0];
  const fpts = facePts(L.face);
  const faceD = spline(fpts, true) + ' Z';
  const hid = `${id}-hd`;
  const hairC = L.hairColor, hairS = shade(hairC, 0.3);
  const fac = L.facialColor ?? L.hairColor;
  const mouth = pose.mouth ?? 'diam';
  const brow = pose.brow ?? 'datar';
  const browW = L.brows === 'tebal' ? 7 : L.brows === 'tipis' ? 3.6 : 5;
  const browC = mixc(L.facial !== 'none' ? fac : hairC, J.ink, 0.45);
  const bOff = brow === 'naik' ? -6 : brow === 'sedih' ? -3 : 0;
  const bTilt = brow === 'marah' ? -5 : brow === 'sedih' ? 5 : 0;
  const showHair = L.headwear !== 'kerudung';
  const tassel = wiggle(t - 0.2, 0.5, 9, seed + 9) + (walking ? Math.sin(ph * 2) * 8 : 0);

  const hairBack = showHair && (L.hair === 'panjang') ? (
    <path d="M -40 -40 Q -60 30 -44 110 L 58 118 Q 76 40 54 -30 Z" fill={hairS} stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />
  ) : null;

  const hairTop = (() => {
    if (!showHair) return null;
    const st = {fill: hairC, stroke: J.ink, strokeWidth: lw, strokeLinejoin: 'round' as const};
    switch (L.hair) {
      case 'botak':
        return <path d="M 30 -36 Q 52 -26 54 4 Q 52 22 44 26 Q 40 6 30 -10 Z" {...st} />;
      case 'cepak':
        return <path d="M -42 -42 Q -40 -76 6 -78 Q 48 -76 55 -30 Q 56 -8 48 2 Q 40 -20 34 -30 Q 0 -52 -42 -42 Z" {...st} />;
      case 'klimis':
        return <>
          <path d="M -46 -36 Q -48 -80 6 -82 Q 54 -80 57 -26 Q 58 -4 49 4 Q 42 -22 30 -34 Q -6 -58 -46 -36 Z" {...st} />
          <path d="M -18 -70 Q 14 -66 44 -42" stroke={hairS} strokeWidth={lw * 1.1} fill="none" strokeLinecap="round" />
        </>;
      case 'keriting': {
        const bumps: V2[] = [[-44, -38], [-36, -60], [-16, -74], [8, -78], [30, -70], [46, -54], [54, -32], [52, -8]];
        return <>
          <path d="M -46 -30 Q -46 -80 6 -82 Q 56 -80 58 -24 Q 58 0 48 6 Q 40 -24 28 -34 Q -6 -50 -46 -30 Z" {...st} />
          {bumps.map(([bx, by], i) => <circle key={i} cx={bx} cy={by} r={13} {...st} />)}
          <path d="M -46 -30 Q -6 -50 28 -34" stroke={hairS} strokeWidth={lw} fill="none" />
        </>;
      }
      case 'sanggul':
        return <>
          <circle cx={46} cy={-56} r={24} {...st} />
          <path d="M -44 -34 Q -46 -80 6 -82 Q 54 -80 57 -26 Q 58 0 50 8 Q 42 -24 30 -34 Q -6 -54 -44 -34 Z" {...st} />
        </>;
      case 'panjang':
        return <path d="M -46 -30 Q -50 -82 6 -84 Q 58 -82 60 -24 Q 62 30 56 70 L 44 70 Q 44 10 32 -32 Q -8 -56 -46 -30 Z" {...st} />;
      default:
        return <path d="M -45 -36 Q -46 -80 6 -82 Q 54 -80 56 -28 Q 57 -6 48 2 Q 42 -22 32 -32 Q 8 -44 -12 -42 Q -30 -48 -45 -36 Z" {...st} />;
    }
  })();

  const facial = (() => {
    const st = {fill: fac, stroke: J.ink, strokeWidth: lw, strokeLinejoin: 'round' as const};
    switch (L.facial) {
      case 'kumis': return <path d="M -44 30 Q -36 20 -20 24 Q -4 20 4 30 Q -6 34 -20 30 Q -34 36 -44 30 Z" {...st} />;
      case 'janggut': return <>
        <path d="M -38 30 Q -30 22 -18 26 Q -4 22 2 30 Q -8 34 -18 31 Q -30 35 -38 30 Z" {...st} />
        <path d="M -34 48 Q -14 44 6 50 Q 4 78 -14 82 Q -32 78 -34 48 Z" {...st} />
      </>;
      case 'jenggot': return <path d="M 44 8 Q 48 40 30 62 Q 6 92 -16 90 Q -40 84 -50 50 Q -52 30 -48 14 Q -40 30 -36 34 Q -30 24 -18 26 Q -4 22 4 32 Q 20 40 36 14 Z" {...st} />;
      case 'brewok': return <path d="M 44 14 Q 44 44 30 58 Q 8 76 -14 72 Q -36 64 -46 40 Q -36 54 -14 58 Q 10 58 26 40 Z" fill={mixc(L.skin, '#2a1c15', 0.35)} />;
      default: return null;
    }
  })();

  const headwear = (() => {
    const c = L.headwearColor ?? '#333';
    const cS = shade(c, 0.35);
    const st = {stroke: J.ink, strokeWidth: lw, strokeLinejoin: 'round' as const};
    switch (L.headwear) {
      case 'laurel': {
        const leaves: React.ReactNode[] = [];
        for (let i = 0; i < 13; i++) {
          const q = i / 12;
          const ang = lerpN(-150, 10, q) * toR;
          const lx = Math.cos(ang) * 54, ly = Math.sin(ang) * 30 - 40;
          const rot = lerpN(-150, 10, q) + 90 + (i % 2 ? 30 : -30);
          leaves.push(<ellipse key={i} cx={lx} cy={ly} rx={7} ry={16} transform={`rotate(${rot} ${lx} ${ly})`} fill={i % 2 ? c : cS} {...st} strokeWidth={lw * 0.8} />);
        }
        return <g>{leaves}</g>;
      }
      case 'kopiah':
        return <>
          <path d="M -48 -38 L -44 -96 Q 4 -106 50 -96 L 54 -36 Q 4 -48 -48 -38 Z" fill={c} {...st} />
          <path d="M 22 -100 Q 38 -98 50 -96 L 54 -36 Q 42 -38 26 -40 Z" fill={cS} />
          <path d="M -48 -38 Q 4 -48 54 -36" stroke={J.ink} strokeWidth={lw} fill="none" />
        </>;
      case 'fez':
        return <>
          <path d="M -46 -40 L -34 -110 Q 6 -118 42 -110 L 52 -38 Q 4 -50 -46 -40 Z" fill={c} {...st} />
          <path d="M 18 -114 Q 32 -112 42 -110 L 52 -38 Q 40 -40 24 -42 Z" fill={cS} />
          <path d={`M 4 -114 Q ${10 + tassel * 0.3} -96 ${18 + tassel} -70`} stroke={J.ink} strokeWidth={lw * 1.2} fill="none" strokeLinecap="round" />
          <path d={`M ${12 + tassel} -74 L ${26 + tassel} -46 L ${14 + tassel} -44 Z`} fill={J.ink} />
        </>;
      case 'turban':
        return <>
          <path d="M -54 -30 Q -62 -96 2 -110 Q 66 -104 62 -26 Q 6 -48 -54 -30 Z" fill={c} {...st} />
          <path d="M 26 -104 Q 66 -90 62 -26 Q 48 -32 34 -36 Q 44 -70 26 -104 Z" fill={cS} />
          <path d="M -52 -52 Q 0 -80 58 -46 M -44 -76 Q 4 -96 46 -80 M -54 -32 Q 0 -60 30 -100" stroke={J.ink} strokeWidth={lw * 0.7} fill="none" strokeLinecap="round" />
          {L.headwearTrim && <circle cx={-12} cy={-66} r={9} fill={L.headwearTrim} {...st} strokeWidth={lw * 0.8} />}
        </>;
      case 'bowler':
        return <>
          <path d="M -40 -46 Q -44 -112 6 -112 Q 54 -110 50 -46 Z" fill={c} {...st} />
          <path d="M -66 -40 Q 4 -60 74 -38 Q 4 -30 -66 -40 Z" fill={c} {...st} />
        </>;
      case 'caping':
        return <path d="M -96 -30 L 6 -120 L 108 -30 Q 6 -44 -96 -30 Z" fill={c} {...st} />;
      case 'hoed': {
        // capotain: tall slightly tapered crown + wide flat brim, band, optional plume
        return <>
          {L.plume && <path d={`M 34 -96 Q ${70 + tassel * 0.6} -150 ${96 + tassel} -128 Q 76 -112 52 -88 Z`} fill={L.plume} {...st} />}
          <path d="M -40 -50 L -34 -150 Q 6 -162 46 -150 L 52 -48 Q 6 -60 -40 -50 Z" fill={c} {...st} />
          <path d="M 20 -158 Q 36 -156 46 -150 L 52 -48 Q 40 -50 26 -52 Z" fill={cS} />
          <path d="M -38 -78 Q 6 -90 50 -76 L 51 -60 Q 6 -72 -39 -62 Z" fill={L.headwearTrim ?? cS} {...st} strokeWidth={lw * 0.8} />
          <path d="M -96 -44 Q 6 -70 110 -42 Q 116 -34 104 -30 Q 6 -52 -92 -32 Q -104 -36 -96 -44 Z" fill={c} {...st} />
          <path d="M 40 -56 Q 80 -50 110 -42 Q 116 -34 104 -30 Q 76 -38 42 -44 Z" fill={cS} />
        </>;
      }
      case 'morion':
        // conquistador-type helmet: comb on top, curved brim peaked front & back
        return <>
          <path d="M -40 -46 Q -44 -112 6 -114 Q 56 -112 54 -46 Z" fill={c} {...st} />
          <path d="M 24 -110 Q 58 -100 54 -46 L 34 -46 Q 42 -84 24 -110 Z" fill={cS} />
          <path d="M -26 -104 Q 4 -150 40 -104 Z" fill={c} {...st} />
          <path d="M -92 -26 Q -60 -58 6 -54 Q 72 -58 104 -24 Q 84 -38 6 -40 Q -70 -38 -92 -26 Z" fill={c} {...st} />
          <path d="M -60 -50 Q 6 -62 70 -50" stroke={lite(c, 0.4)} strokeWidth={lw * 1.2} fill="none" strokeLinecap="round" />
        </>;
      case 'tricorn':
        return <>
          <path d="M -42 -50 Q -40 -104 6 -106 Q 52 -104 52 -50 Z" fill={c} {...st} />
          <path d="M -98 -40 Q -70 -96 -20 -62 Q 6 -96 34 -62 Q 84 -96 112 -40 Q 6 -58 -98 -40 Z" fill={c} {...st} />
          <path d="M -98 -40 Q -70 -96 -20 -62 Q 6 -96 34 -62 Q 84 -96 112 -40" stroke={L.headwearTrim ?? lite(c, 0.4)} strokeWidth={lw * 1.1} fill="none" />
          <circle cx={-20} cy={-60} r={8} fill={L.headwearTrim ?? lite(c, 0.4)} {...st} strokeWidth={lw * 0.6} />
        </>;
      case 'blangkon':
        return <>
          <path d="M -48 -32 Q -52 -92 4 -96 Q 60 -92 58 -30 Q 4 -46 -48 -32 Z" fill={c} {...st} />
          <path d="M -44 -50 Q 4 -70 54 -48 M -40 -70 Q 4 -88 48 -70" stroke={L.headwearTrim ?? cS} strokeWidth={lw * 1.4} fill="none" />
          <path d="M 44 -46 Q 76 -40 74 -8 Q 60 -2 50 -14 Z" fill={cS} {...st} />
        </>;
      case 'helm':
        return <>
          <path d="M -48 -40 Q -50 -108 6 -110 Q 60 -106 58 -40 Z" fill={c} {...st} />
          <path d="M 24 -104 Q 60 -96 58 -40 L 34 -40 Q 40 -76 24 -104 Z" fill={cS} />
          <path d="M 2 -108 L 2 -44" stroke={J.ink} strokeWidth={lw * 0.8} />
          <path d="M -72 -38 Q 4 -54 66 -40 L 64 -32 Q 4 -44 -72 -30 Z" fill={c} {...st} />
        </>;
      default: return null;
    }
  })();

  const kerudung = L.headwear === 'kerudung' ? (() => {
    const c = L.headwearColor ?? '#3f7a74';
    const outer = 'M -60 -20 Q -66 -92 4 -96 Q 72 -92 70 -14 Q 76 70 96 128 L -76 128 Q -64 60 -60 -20 Z';
    const hole = 'M -44 -40 Q -40 -70 4 -70 Q 44 -68 46 -26 Q 48 30 26 60 Q 0 78 -24 70 Q -48 54 -48 10 Z';
    return {outer, hole, c};
  })() : null;

  const headG = (
    <g transform={`translate(${hcx.toFixed(1)} ${hcy.toFixed(1)}) rotate(${headRot.toFixed(2)} 0 60) scale(1.1)`}>
      {hairBack}
      {kerudung && <path d={kerudung.outer} fill={shade(kerudung.c, 0.2)} stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />}
      {/* neck */}
      <path d="M -22 40 L -20 104 L 26 104 L 24 36 Z" fill={skS} stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />
      {L.collar === 'ruff' && <g>
        <ellipse cx={2} cy={92} rx={74} ry={26} fill="#f3eee4" stroke={J.ink} strokeWidth={lw} />
        <path d="M 20 70 Q 70 74 76 92 Q 70 112 20 116 Z" fill="#d9d2c4" />
        {[-58, -40, -22, -4, 14, 32, 50].map((rx2) => <path key={rx2} d={`M ${rx2} ${76 + Math.abs(rx2) * 0.12} Q ${rx2 + 6} 92 ${rx2} ${108 - Math.abs(rx2) * 0.12}`} stroke={J.ink} strokeWidth={lw * 0.5} fill="none" />)}
        <ellipse cx={2} cy={92} rx={74} ry={26} fill="none" stroke={J.ink} strokeWidth={lw} />
      </g>}
      {/* ear */}
      <ellipse cx={42} cy={4} rx={10} ry={17} fill={sk} stroke={J.ink} strokeWidth={lw} />
      <path d="M 42 -4 Q 47 4 42 12" stroke={J.ink} strokeWidth={lw * 0.6} fill="none" />
      {/* face + hard shade band (far side and under the jaw) */}
      <clipPath id={hid}><path d={faceD} /></clipPath>
      <path d={faceD} fill={sk} />
      <g clipPath={`url(#${hid})`}>
        <path d="M 22 -80 Q 8 -10 30 30 Q 10 62 -40 70 L -40 120 L 120 120 L 120 -80 Z" fill={skS} />
      </g>
      <path d={faceD} fill="none" stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />
      {L.facial === 'brewok' && facial}
      {kerudung && <path d={`${kerudung.outer} ${kerudung.hole}`} fillRule="evenodd" fill={kerudung.c} stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />}
      <g transform={`translate(${(turn * 12).toFixed(2)} 0)`}>
      {/* eyes */}
      {[[-30, -6, 15], [6, -6, 17]].map(([ex, ey, ew], i) => closedEye ? (
        <path key={i} d={`M ${ex - ew / 2} ${ey} Q ${ex} ${ey + 4} ${ex + ew / 2} ${ey}`} stroke={J.ink} strokeWidth={lw * 1.1} fill="none" strokeLinecap="round" />
      ) : (
        <g key={i}>
          <path d={`M ${ex - ew / 2} ${ey} Q ${ex} ${ey - 7} ${ex + ew / 2} ${ey} Q ${ex} ${ey + 6} ${ex - ew / 2} ${ey} Z`} fill="#f7efe0" />
          <circle cx={ex + look[0] * 3.2} cy={ey + 0.5 + look[1] * 2} r={4.4} fill={J.ink} />
          <path d={`M ${ex - ew / 2 - 1} ${ey + 0.5} Q ${ex} ${ey - 8} ${ex + ew / 2 + 1} ${ey - 0.5}`} stroke={J.ink} strokeWidth={lw * 1.05} fill="none" strokeLinecap="round" />
        </g>
      ))}
      {/* brows */}
      <path d={`M -42 ${-20 + bOff + bTilt} Q -32 ${-25 + bOff} -20 ${-20 + bOff - bTilt}`} stroke={browC} strokeWidth={browW} fill="none" strokeLinecap="round" />
      <path d={`M -4 ${-21 + bOff - bTilt} Q 8 ${-26 + bOff} 20 ${-20 + bOff + bTilt}`} stroke={browC} strokeWidth={browW} fill="none" strokeLinecap="round" />
      {/* nose */}
      <path d="M -23 -6 L -37 17 L -22 21 Z" fill={skS} />
      <path d="M -23 -6 L -37 17 Q -33 22 -24 21" stroke={J.ink} strokeWidth={lw * 0.85} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {/* mouth */}
      {mouth === 'buka' ? null
        : <path d={mouth === 'senyum' ? 'M -32 37 Q -20 45 -8 37' : mouth === 'cemberut' ? 'M -31 42 Q -20 35 -9 42' : 'M -31 39 Q -20 41 -9 38'}
          stroke={J.ink} strokeWidth={lw * 0.9} fill="none" strokeLinecap="round" />}
      {L.facial !== 'brewok' && facial}
      {mouth === 'buka' && <path d="M -30 38 Q -20 35 -10 38 Q -12 50 -20 51 Q -28 50 -30 38 Z" fill="#5b2a22" stroke={J.ink} strokeWidth={lw * 0.75} strokeLinejoin="round" />}
      {mouth === 'buka' && <path d="M -27 39.5 Q -20 38 -13 39.5" stroke="#f3e6d0" strokeWidth={lw * 0.8} fill="none" strokeLinecap="round" />}
      </g>
      {hairTop}
      {headwear}
      {L.glasses && <g fill="none" stroke={J.ink} strokeWidth={lw * 0.9}>
        <rect x={-42} y={-16} width={22} height={18} rx={5} /><rect x={-6} y={-16} width={25} height={18} rx={5} /><path d="M -20 -9 L -6 -9 M 19 -9 L 40 -4" />
      </g>}
    </g>
  );

  // ---- garment details ----
  const det = (() => {
    const tr = L.trim ?? lite(gc);
    const fold = {stroke: mixc(gc, J.ink, 0.45), strokeWidth: lw * 0.6, fill: 'none', strokeLinecap: 'round' as const};
    const st = {stroke: J.ink, strokeWidth: lw, strokeLinejoin: 'round' as const};
    switch (L.garment) {
      case 'toga':
        return <>
          <path d={`M ${sf[0] + 24} ${sy - 4} C -20 -700 70 -610 ${wb + 16} -462 L ${wb + 22} -404 C 40 -560 -46 -650 ${sf[0] - 2} ${sy + 72} Z`} fill={lite(gc, 0.3)} {...st} />
          <path d={`M ${wb + 22} -404 C 40 -560 -46 -650 ${sf[0] - 2} ${sy + 72}`} stroke={tr} strokeWidth={lw * 3} fill="none" />
          <path d="M -60 -420 Q -70 -250 -84 -90 M -10 -430 Q -14 -260 -22 -80 M 46 -380 Q 58 -230 72 -78" {...fold} />
          <path d={`M ${-hemW} ${hemY} Q 0 ${hemY + 16} ${hemW * 0.96} ${hemY}`} stroke={tr} strokeWidth={lw * 2.4} fill="none" />
        </>;
      case 'tunik':
        return <>
          <path d={`M ${nl + 8} ${sy - 16} L -4 ${sy + 46} L ${nr - 6} ${sy - 16}`} fill={shade(gc, 0.2)} {...st} />
          <path d={`M ${wf - 4} -592 Q 0 -578 ${wb + 4} -592 L ${wb + 4} -566 Q 0 -552 ${wf - 4} -566 Z`} fill={tr} {...st} />
          <path d="M -30 -560 Q -40 -440 -56 -310 M 18 -556 Q 22 -440 30 -306" {...fold} />
          <path d={`M -8 -566 L -18 -500 M -4 -566 L 4 -506`} stroke={tr} strokeWidth={lw * 1.4} strokeLinecap="round" />
        </>;
      case 'jas':
        return <>
          <path d={`M ${nl + 2} ${sy - 18} L -6 -648 L ${nr - 2} ${sy - 18} Q 0 ${sy - 8} ${nl + 2} ${sy - 18} Z`} fill={L.inner ?? '#fff'} {...st} />
          {L.tie && <path d={`M -14 ${sy - 12} L 2 ${sy - 12} L 8 -690 L -4 -652 L -16 -690 Z`} fill={L.tie} {...st} strokeWidth={lw * 0.8} />}
          <path d={`M ${nl} ${sy - 20} L -50 ${sy + 46} L -30 ${sy + 66} L -6 -648 Z`} fill={shade(gc, 0.18)} {...st} />
          <path d={`M ${nr} ${sy - 20} L 46 ${sy + 46} L 26 ${sy + 66} L -6 -648 Z`} fill={shade(gc, 0.18)} {...st} />
          <circle cx={-8} cy={-610} r={6} fill={J.ink} /><circle cx={-8} cy={-548} r={6} fill={J.ink} />
          <path d={`M -6 -648 L -10 ${hemY + 6}`} stroke={J.ink} strokeWidth={lw * 0.8} />
          <path d="M -86 -540 L -40 -540" stroke={J.ink} strokeWidth={lw * 0.8} />
        </>;
      case 'beskap':
        return <>
          <path d={`M ${nl - 2} ${sy - 30} L ${nl} ${sy - 4} Q 0 ${sy + 6} ${nr} ${sy - 4} L ${nr + 2} ${sy - 30} Q 0 ${sy - 20} ${nl - 2} ${sy - 30} Z`} fill={tr} {...st} />
          <path d={`M ${nl + 6} ${sy - 2} Q -40 -680 -54 ${hemY + 6}`} stroke={J.ink} strokeWidth={lw} fill="none" />
          {[0, 1, 2, 3, 4].map((i) => { const q = 0.12 + i * 0.18; return <circle key={i} cx={lerpN(nl + 2, -52, q) + 14} cy={lerpN(sy, hemY, q)} r={5.5} fill={tr} stroke={J.ink} strokeWidth={lw * 0.6} />; })}
          {L.watchChain && <path d={`M -30 -560 Q 10 -520 40 -566`} stroke={J.gold} strokeWidth={lw * 0.9} fill="none" />}
          <path d="M 20 -560 L 62 -560" stroke={J.ink} strokeWidth={lw * 0.7} />
        </>;
      case 'kurta':
        return <>
          <path d={`M ${nl} ${sy - 24} Q 0 ${sy - 12} ${nr} ${sy - 24} L ${nr} ${sy - 6} Q 0 ${sy + 4} ${nl} ${sy - 6} Z`} fill={tr} {...st} />
          <path d={`M -4 ${sy - 4} L -4 -640`} stroke={J.ink} strokeWidth={lw * 0.8} />
          {[0, 1, 2].map((i) => <circle key={i} cx={-4} cy={sy + 24 + i * 40} r={5} fill={tr} stroke={J.ink} strokeWidth={lw * 0.5} />)}
          <path d="M -40 -560 Q -56 -420 -76 -280 M 34 -560 Q 46 -420 66 -280" {...fold} />
          <path d={`M -64 ${hemY + 6} L -66 ${hemY - 40} M 60 ${hemY + 6} L 62 ${hemY - 40}`} stroke={J.ink} strokeWidth={lw * 0.7} />
        </>;
      case 'kemeja':
        return <>
          <path d={`M ${nl - 4} ${sy - 18} L -18 ${sy + 24} L -4 ${sy - 4} Z M ${nr + 4} ${sy - 18} L 12 ${sy + 24} L -2 ${sy - 4} Z`} fill={lite(gc, 0.18)} {...st} />
          <path d={`M -4 ${sy - 2} L -4 -526`} stroke={J.ink} strokeWidth={lw * 0.8} />
          {[0, 1, 2, 3].map((i) => <circle key={i} cx={-4} cy={sy + 30 + i * 62} r={4.5} fill={lite(gc, 0.4)} stroke={J.ink} strokeWidth={lw * 0.5} />)}
          <path d="M -86 -690 L -40 -690 L -42 -640 L -84 -640 Z" fill="none" stroke={J.ink} strokeWidth={lw * 0.7} />
          <path d={`M ${wf - 6} -534 Q 0 -526 ${wb + 6} -534 L ${wb + 6} -506 Q 0 -500 ${wf - 6} -506 Z`} fill={L.trim ?? '#5a3c26'} {...st} />
          <rect x={-16} y={-534} width={24} height={28} rx={3} fill={J.gold} stroke={J.ink} strokeWidth={lw * 0.6} />
        </>;
      case 'wambuis':
        // doublet: centre button row, peplum tabs at the waist, shoulder wings
        return <>
          <path d={`M -4 ${sy - 6} L -6 ${hemY + 4}`} stroke={J.ink} strokeWidth={lw * 0.8} />
          {[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={-5} cy={lerpN(sy + 40, -560, i / 5)} r={5} fill={tr} stroke={J.ink} strokeWidth={lw * 0.5} />)}
          <path d={`M ${wf - 4} -548 Q 0 -536 ${wb + 4} -548`} stroke={J.ink} strokeWidth={lw * 0.8} fill="none" />
          <path d={`M -40 -540 L -44 ${hemY + 4} M 34 -540 L 38 ${hemY + 4}`} stroke={J.ink} strokeWidth={lw * 0.6} />
          <path d={`M ${sf[0] - 16} ${sy + 4} Q ${sf[0] + 6} ${sy - 18} ${sf[0] + 30} ${sy + 2} Q ${sf[0] + 20} ${sy + 46} ${sf[0] - 10} ${sy + 40} Z`} fill={tr} stroke={J.ink} strokeWidth={lw * 0.8} />
          <path d="M -60 -700 Q -70 -620 -66 -566 M 30 -700 Q 40 -620 36 -566" {...fold} />
        </>;
      case 'kebaya':
        return <>
          <path d={`M ${nl} ${sy - 18} L -6 ${hemY + 4} L ${nr} ${sy - 18} Z`} fill={L.inner ?? '#f2dcb6'} {...st} />
          <path d={`M ${nl} ${sy - 18} L -36 ${hemY + 6} M ${nr} ${sy - 18} L 22 ${hemY + 6}`} stroke={lite(gc, 0.3)} strokeWidth={lw * 2.6} />
          <path d={`M ${nl} ${sy - 18} L -36 ${hemY + 6} M ${nr} ${sy - 18} L 22 ${hemY + 6}`} stroke={J.ink} strokeWidth={lw * 0.7} />
          {L.brooch && [0, 1, 2].map((i) => <circle key={i} cx={-8} cy={sy + 50 + i * 46} r={7} fill={J.gold} stroke={J.ink} strokeWidth={lw * 0.6} />)}
        </>;
      default: return null;
    }
  })();

  // ---- lower body ----
  const lc = L.lowerColor;
  const showLegs = L.garment !== 'toga' && L.lower !== 'kain';
  const legW = L.lower === 'celana' ? 62 : 46;
  const pof = L.lower === 'pof';
  const stk = L.stocking ?? '#e6dcc6';
  const legDraw = (lg: {hip: V2; knee: V2; ank: V2}, back: boolean) => {
    const a = groundAnk(lg.ank);
    if (!pof) return <Cap pts={[lg.hip, lg.knee, a]} w={legW} fill={legCol(back)} lw={lw} />;
    const kn = along(lg.hip, lg.knee, 1.06);
    return <>
      <Cap pts={[lg.knee, a]} w={42} fill={back ? shade(stk, 0.25) : stk} lw={lw} />
      <Cap pts={[lg.hip, along(lg.hip, lg.knee, 0.55), kn]} w={74} fill={legCol(back)} lw={lw} />
      <Cap pts={[along(lg.hip, lg.knee, 0.98), along(lg.hip, lg.knee, 1.08)]} w={60} fill={back ? shade(L.trim ?? lite(lc, 0.3), 0.25) : L.trim ?? lite(lc, 0.3)} lw={lw} />
    </>;
  };
  const legCol = (back: boolean) => (back ? shade(lc, 0.25) : lc);
  const foot = (a: V2, back: boolean) => {
    const c = back ? shade(L.shoeColor, 0.25) : L.shoeColor;
    const fy = a[1] + 34;
    if (L.shoes === 'sandal') {
      const skc = back ? skS : sk;
      return <g>
        <path d={`M ${a[0] - 52} ${fy} Q ${a[0] - 54} ${fy - 20} ${a[0] - 24} ${fy - 24} L ${a[0] + 18} ${fy - 26} Q ${a[0] + 24} ${fy - 12} ${a[0] + 22} ${fy} Z`} fill={skc} stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />
        <path d={`M ${a[0] - 56} ${fy} L ${a[0] + 26} ${fy}`} stroke={c} strokeWidth={9} strokeLinecap="round" />
        <path d={`M ${a[0] - 30} ${fy - 22} L ${a[0] - 26} ${fy - 2} M ${a[0] + 2} ${fy - 26} L ${a[0] + 4} ${fy - 4} M ${a[0] - 4} ${fy - 44} L ${a[0] + 14} ${fy - 30}`} stroke={c} strokeWidth={6} strokeLinecap="round" />
      </g>;
    }
    const h = L.shoes === 'boot' ? 46 : 28;
    return <path d={`M ${a[0] - 56} ${fy} Q ${a[0] - 58} ${fy - h + 4} ${a[0] - 26} ${fy - h} L ${a[0] + 20} ${fy - h - 4} Q ${a[0] + 26} ${fy - 12} ${a[0] + 24} ${fy} Z`}
      fill={c} stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />;
  };
  const kain = L.lower === 'kain' && L.garment !== 'toga' ? (() => {
    const sw = walking ? Math.sin(ph) * 10 : 0;
    const d = `M ${wf - 6} -560 L ${wb + 6} -560 L ${100 + sw} -46 Q 0 -34 ${-104 + sw} -46 Z`;
    const kid = `${id}-kain`;
    const motif = mixc(lc, J.ink, 0.35);
    const motif2 = mixc(lc, '#f3d79a', 0.35);
    return <g>
      <clipPath id={kid}><path d={d} /></clipPath>
      <path d={d} fill={lc} />
      <g clipPath={`url(#${kid})`}>
        {L.batik && Array.from({length: 9}).map((_, r) => Array.from({length: 6}).map((__, c2) => {
          const mx = -96 + c2 * 40 + (r % 2) * 20, my = -540 + r * 56;
          return <g key={`${r}-${c2}`}><path d={`M ${mx} ${my - 12} L ${mx + 11} ${my} L ${mx} ${my + 12} L ${mx - 11} ${my} Z`} fill={motif} /><circle cx={mx} cy={my} r={3.5} fill={motif2} /></g>;
        }))}
        <path d="M 30 -100 L 400 -100 L 400 -600 L 46 -600 Q 30 -300 30 -100 Z" fill={J.ink} opacity={0.0} />
        <path d={`M 40 -560 L ${60 + sw} -40 L 300 -40 L 300 -560 Z`} fill={shade(lc, 0.18)} opacity={0.9} />
      </g>
      <path d={d} fill="none" stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />
      <path d={`M -20 -556 L ${-34 + sw} -44 M -4 -556 L ${-12 + sw} -42 M 12 -556 L ${10 + sw} -42`} stroke={mixc(lc, J.ink, 0.55)} strokeWidth={lw * 0.7} />
    </g>;
  })() : null;

  // ---- cloak (behind) ----
  const cloak = L.cloak ? (() => {
    const wd = pose.wind ?? 0;
    const w1 = wiggle(t - 0.25, 0.35 + wd * 0.35, 10 + wd * 22, seed + 5) + (walking ? Math.sin(ph) * 10 : 0) + wd * 34;
    const w2 = wiggle(t - 0.4, 0.3 + wd * 0.3, 12 + wd * 24, seed + 7) + wd * 40;
    const d = `M ${sf[0] + 10} ${sy - 6} Q ${sf[0] - 60} ${sy + 220} ${-190 + w1} -110 Q ${-120 + w1 * 0.5} ${-90 + w2 * 0.4} ${-40 + w2 * 0.3} -120 Q ${40 + w2 * 0.4} ${-96 - w1 * 0.3} ${110 + w2} -110 Q ${170 + w2} -100 ${200 + w2} -130 Q ${sb[0] + 70} ${sy + 220} ${sb[0] - 10} ${sy - 6} Z`;
    const kid = `${id}-ck`;
    return <g>
      <clipPath id={kid}><path d={d} /></clipPath>
      <path d={d} fill={L.cloak} />
      <g clipPath={`url(#${kid})`}><path d={`M 40 ${sy} L ${70 + w2 * 0.5} 0 L 400 0 L 400 ${sy} Z`} fill={shade(L.cloak, 0.3)} /></g>
      <path d={d} fill="none" stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />
      <path d={`M ${-150 + w1 * 0.8} -120 Q -150 -400 ${sf[0] - 30} ${sy + 150}`} stroke={shade(L.cloak, 0.45)} strokeWidth={lw * 0.8} fill="none" />
    </g>;
  })() : null;

  // ---- props ----
  const pc = L.propColor ?? J.wood;
  const planted = L.prop === 'tongkat' && grip ? (() => {
    const gx = grip[0];
    const gy0 = grip0 ? grip0[1] : grip[1];
    if (L.propStyle === 'cane') {
      return <g>
        <path d={`M ${gx + 4} -4 L ${gx} ${grip[1] - 10}`} stroke={J.ink} strokeWidth={16 + lw * 2} strokeLinecap="round" />
        <path d={`M ${gx + 4} -4 L ${gx} ${grip[1] - 10}`} stroke={pc} strokeWidth={16} strokeLinecap="round" />
        <path d={`M ${gx} ${grip[1] - 6} Q ${gx - 6} ${grip[1] - 44} ${gx + 30} ${grip[1] - 44} Q ${gx + 52} ${grip[1] - 40} ${gx + 50} ${grip[1] - 18}`} stroke={J.ink} strokeWidth={16 + lw * 2} fill="none" strokeLinecap="round" />
        <path d={`M ${gx} ${grip[1] - 6} Q ${gx - 6} ${grip[1] - 44} ${gx + 30} ${grip[1] - 44} Q ${gx + 52} ${grip[1] - 40} ${gx + 50} ${grip[1] - 18}`} stroke={pc} strokeWidth={16} fill="none" strokeLinecap="round" />
        <rect x={gx - 8} y={-14} width={20} height={12} fill={J.gold} stroke={J.ink} strokeWidth={lw * 0.7} />
      </g>;
    }
    const top = -1150;
    void gy0;
    return <g transform={`translate(0 ${-lift})`}>
      <path d={`M ${gx + 6} -2 L ${gx} ${top}`} stroke={J.ink} strokeWidth={15 + lw * 2} strokeLinecap="round" />
      <path d={`M ${gx + 6} -2 L ${gx} ${top}`} stroke={pc} strokeWidth={15} strokeLinecap="round" />
      <path d={`M ${gx + 2} ${top + 40} L ${gx - 2} ${top}`} stroke={shade(pc)} strokeWidth={7} strokeLinecap="round" />
      {L.propStyle === 'lituus' ? <>
        <path d={`M ${gx} ${top + 6} Q ${gx - 4} ${top - 70} ${gx + 50} ${top - 70} Q ${gx + 90} ${top - 66} ${gx + 86} ${top - 30} Q ${gx + 80} ${top - 4} ${gx + 54} ${top - 12}`} stroke={J.ink} strokeWidth={15 + lw * 2} fill="none" strokeLinecap="round" />
        <path d={`M ${gx} ${top + 6} Q ${gx - 4} ${top - 70} ${gx + 50} ${top - 70} Q ${gx + 90} ${top - 66} ${gx + 86} ${top - 30} Q ${gx + 80} ${top - 4} ${gx + 54} ${top - 12}`} stroke={pc} strokeWidth={15} fill="none" strokeLinecap="round" />
      </> : <path d={`M ${gx - 18} ${top + 10} L ${gx} ${top - 70} L ${gx + 18} ${top + 10} Z`} fill={J.stone} stroke={J.ink} strokeWidth={lw} />}
    </g>;
  })() : null;

  const carry = (k: {wr: V2; ang: number}) => {
    if (L.carry === 'none' || pose.handB) return null;
    const cc = L.carryColor ?? J.wood;
    const fx = k.wr[0] - Math.sin(k.ang * toR) * FIST, fy = k.wr[1] + Math.cos(k.ang * toR) * FIST;
    const sw = wiggle(t - 0.2, 0.4, 2.5, seed + 2) + (walking ? Math.sin(ph) * 5 : 0);
    const st = {stroke: J.ink, strokeWidth: lw, strokeLinejoin: 'round' as const};
    return (
      <g transform={`translate(${fx.toFixed(1)} ${fy.toFixed(1)}) rotate(${sw.toFixed(2)})`}>
        {L.carry === 'koper' && <>
          <path d="M -18 6 L -18 -10 Q 0 -22 18 -10 L 18 6" stroke={J.ink} strokeWidth={7 + lw} fill="none" />
          <path d="M -18 6 L -18 -10 Q 0 -22 18 -10 L 18 6" stroke={shade(cc)} strokeWidth={7} fill="none" />
          <rect x={-84} y={6} width={168} height={118} rx={10} fill={cc} {...st} />
          <rect x={20} y={6} width={64} height={118} fill={shade(cc)} />
          <rect x={-84} y={6} width={168} height={118} rx={10} fill="none" {...st} />
          <path d="M -84 34 L 84 34" stroke={J.ink} strokeWidth={lw * 0.7} />
          <rect x={-10} y={26} width={20} height={14} fill={J.gold} stroke={J.ink} strokeWidth={lw * 0.6} />
        </>}
        {L.carry === 'buku' && <>
          <rect x={-56} y={-6} width={112} height={150} rx={6} fill={cc} {...st} />
          <rect x={30} y={-6} width={26} height={150} fill={shade(cc)} />
          <rect x={-56} y={-6} width={112} height={150} rx={6} fill="none" {...st} />
          <rect x={-38} y={26} width={60} height={34} fill={J.parchment} stroke={J.ink} strokeWidth={lw * 0.6} />
          <path d="M -30 38 L 14 38 M -30 48 L 6 48" stroke={J.parchInk} strokeWidth={lw * 0.6} />
        </>}
        {L.carry === 'karung' && <>
          <path d="M -14 -4 Q 0 -14 14 -4 L 18 20 L -18 20 Z" fill={shade(cc, 0.2)} {...st} />
          <path d="M -70 30 Q -84 120 -60 190 Q 0 214 62 190 Q 86 120 70 30 Q 40 12 0 20 Q -40 12 -70 30 Z" fill={cc} {...st} />
          <path d="M 30 22 Q 74 40 70 110 Q 72 160 62 190 Q 40 200 24 202 Q 46 120 30 22 Z" fill={shade(cc, 0.24)} />
          <path d="M -30 80 Q 0 92 34 78 M -40 140 Q 0 150 44 138" stroke={mixc(cc, J.ink, 0.45)} strokeWidth={lw * 0.7} fill="none" />
          <path d="M -70 30 Q -84 120 -60 190 Q 0 214 62 190 Q 86 120 70 30 Q 40 12 0 20 Q -40 12 -70 30 Z" fill="none" {...st} />
          <path d="M -22 14 Q 0 26 22 14" stroke={J.ink} strokeWidth={lw * 1.4} fill="none" />
        </>}
        {L.carry === 'peti' && <>
          <path d="M -20 6 L -20 -10 Q 0 -20 20 -10 L 20 6" stroke={J.ink} strokeWidth={7 + lw} fill="none" />
          <rect x={-70} y={6} width={140} height={96} rx={6} fill={cc} {...st} />
          <rect x={20} y={6} width={50} height={96} fill={shade(cc)} />
          <rect x={-50} y={6} width={14} height={96} fill="#4a4448" /><rect x={36} y={6} width={14} height={96} fill="#4a4448" />
          <rect x={-70} y={6} width={140} height={96} rx={6} fill="none" {...st} />
          <rect x={-10} y={34} width={20} height={18} fill={J.gold} stroke={J.ink} strokeWidth={lw * 0.6} />
        </>}
        {L.carry === 'keranjang' && <>
          <path d="M -60 50 Q 0 -70 60 50" stroke={J.ink} strokeWidth={8 + lw} fill="none" />
          <path d="M -60 50 Q 0 -70 60 50" stroke={shade(cc)} strokeWidth={8} fill="none" />
          <circle cx={-30} cy={42} r={20} fill="#e08b3a" {...st} /><circle cx={6} cy={36} r={22} fill="#c7452f" {...st} /><circle cx={38} cy={44} r={18} fill="#8b9a3e" {...st} />
          <path d="M -76 50 L 76 50 L 60 128 L -60 128 Z" fill={cc} {...st} />
          <path d="M 30 50 L 76 50 L 60 128 L 22 128 Z" fill={shade(cc)} />
          <path d="M -70 76 L 70 76 M -64 102 L 64 102" stroke={mixc(cc, J.ink, 0.5)} strokeWidth={lw * 0.7} />
          <path d="M -76 50 L 76 50 L 60 128 L -60 128 Z" fill="none" {...st} />
        </>}
      </g>
    );
  };
  const musket = L.prop === 'senapan' ? (() => {
    const pcm = L.propColor ?? J.wood;
    const c1 = along(MB, MT, 0.36), c2 = along(MB, MT, 0.4);
    return <g>
      <Cap pts={[MB, c1]} w={30} fill={pcm} lw={lw} />
      <Cap pts={[c2, MT]} w={13} fill="#5d6366" lw={lw} />
      <Cap pts={[along(MB, MT, 0.3), along(MB, MT, 0.86)]} w={9} fill={shade(pcm, 0.3)} lw={lw * 0.6} />
      <Cap pts={[c1, c2]} w={22} fill="#8e969a" lw={lw * 0.8} />
      <path d={`M ${MB[0] - 18} ${MB[1] + 10} L ${MB[0] + 20} ${MB[1] - 2}`} stroke={J.ink} strokeWidth={lw * 4.6} strokeLinecap="round" />
      <path d={`M ${MB[0] - 18} ${MB[1] + 10} L ${MB[0] + 20} ${MB[1] - 2}`} stroke={shade(pcm, 0.2)} strokeWidth={lw * 3} strokeLinecap="round" />
    </g>;
  })() : null;
  const scroll = L.prop === 'gulungan' && !pose.handF ? (
    <g transform={`translate(${F.wr[0]} ${F.wr[1]}) rotate(${F.ang})`}>
      <rect x={-12} y={-40} width={24} height={110} rx={10} fill={J.parchment} stroke={J.ink} strokeWidth={lw} />
    </g>
  ) : null;

  const scarf = L.scarf ? (
    <path d={`M ${sb[0] - 52} ${sy - 22} Q ${sb[0] + 4} ${sy - 30} ${sb[0] + 22} ${sy + 10} L ${sb[0] + 14} ${sy + 170} L ${sb[0] - 18} ${sy + 160} L ${sb[0] - 10} ${sy + 30} Q ${sb[0] - 30} ${sy + 6} ${sb[0] - 60} ${sy + 6} Z`}
      fill={L.scarf} stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />
  ) : null;

  const bInFront = pose.bFront ?? !!pose.handB;
  const fClosed = !!tgtF;
  const sc = s * hgt;
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${sway.toFixed(3)}) scale(${(flip ? -sc : sc).toFixed(4)} ${sc.toFixed(4)})`}>
      {cloak}
      {!bInFront && <>{armDraw(sb, B, true)}{hand(B, carryHang, true)}{carry(B)}</>}
      {showLegs && <>
        {legDraw(lgB, true)}
        {foot(groundAnk(lgB.ank), true)}
        {legDraw(lgF, false)}
        {foot(groundAnk(lgF.ank), false)}
      </>}
      {!showLegs && <>{foot(groundAnk(lgB.ank), true)}{foot(groundAnk(lgF.ank), false)}</>}
      {kain}
      <clipPath id={cid}><path d={tor} /></clipPath>
      <path d={tor} fill={gc} />
      <g clipPath={`url(#${cid})`}><path d={shadeBand} fill={gS} /></g>
      <path d={tor} fill="none" stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />
      {det}
      {L.sash && <path d={`M ${sf[0] + 10} ${sy + 4} L ${sf[0] + 46} ${sy - 10} L ${wb + 12} -560 L ${wb - 6} -520 Z`} fill={L.sash} stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />}
      {L.collar === 'kerah' && <path d={`M ${nl - 26} ${sy - 18} Q ${nl - 40} ${sy + 40} -8 ${sy + 54} Q ${nr + 40} ${sy + 40} ${nr + 26} ${sy - 18} Q -2 ${sy - 4} ${nl - 26} ${sy - 18} Z`}
        fill="#f3eee4" stroke={J.ink} strokeWidth={lw} strokeLinejoin="round" />}
      {L.collar === 'kerah' && <path d={`M -4 ${sy - 6} L -6 ${sy + 52}`} stroke={J.ink} strokeWidth={lw * 0.7} />}
      {L.chain && <path d={`M ${sf[0] + 30} ${sy + 20} Q -6 ${sy + 150} ${sb[0] - 24} ${sy + 18}`} stroke={J.ink} strokeWidth={lw * 3.2} fill="none" strokeLinecap="round" />}
      {L.chain && <path d={`M ${sf[0] + 30} ${sy + 20} Q -6 ${sy + 150} ${sb[0] - 24} ${sy + 18}`} stroke={J.gold} strokeWidth={lw * 1.8} fill="none" strokeLinecap="round" strokeDasharray={`${lw * 2} ${lw * 0.8}`} />}
      {L.chain && <circle cx={-6} cy={sy + 92} r={13} fill={J.gold} stroke={J.ink} strokeWidth={lw * 0.8} />}
      {scarf}
      {L.cloak && <circle cx={sf[0] + 30} cy={sy + 8} r={15} fill={J.gold} stroke={J.ink} strokeWidth={lw} />}
      {headG}
      {planted}
      {musket}
      {bInFront && <>{armDraw(sb, B, false)}{hand(B, !!pose.handB || carryHang, false)}</>}
      {armDraw(sf, F, false)}
      {hand(F, fClosed, false)}
      {scroll}
    </g>
  );
};
const lerpN = (a: number, b: number, q: number) => a + (b - a) * q;

// ---------- titles ----------
/** Hard ink edge for HTML text (stroke under the fill, no blur). */
const edge = (w: number, c = J.ink): React.CSSProperties => ({WebkitTextStroke: `${w}px ${c}`, paintOrder: 'stroke fill'});
const hardShadow = (d: number, c = J.ink) => `${d}px ${d}px 0 ${c}`;

/**
 * Big condensed caps title that slams in letter by letter (scale-down + overshoot, staggered), optional exit.
 * align 'center' centres in the column x … x + w (default the full frame width); 'left' starts at x.
 */
export const SlamTitle: React.FC<{t: number; at: number; text: string; x?: number; w?: number; y: number; size: number; color?: string; out?: number; step?: number; align?: 'center' | 'left'; ats?: number[]; colors?: string[]}> = ({
  t, at, text, x = 0, w, y, size, color = J.cream, out, step = 0.035, align = 'center', ats, colors,
}) => {
  const fr = useFrame();
  const qo = out === undefined ? 0 : ae.in(t, out, out + 0.3);
  if (t < at - 0.05 || qo >= 1) return null;
  const chars = [...text];
  return (
    <div style={{position: 'absolute', left: x, width: align === 'center' ? w ?? fr.W - x : undefined, top: y, display: 'flex', justifyContent: align === 'center' ? 'center' : 'flex-start',
      fontFamily: HEADF, fontSize: size, lineHeight: 0.92, letterSpacing: size * 0.012, color, whiteSpace: 'pre', opacity: 1 - qo, transform: `translateY(${-qo * 30}px)`}}>
      {chars.map((ch, i) => {
        const a = ats ? ats[i] : at + i * step;
        const sp = ae.spring(t, a, 1.5, 0.55);
        const op = ae.out(t, a, a + 0.12);
        return (
          <span key={i} style={{display: 'inline-block', opacity: op, color: colors ? colors[i] : color, transform: `translateY(${(1 - Math.min(1, sp)) * -size * 0.18}px) scale(${1 + (1 - sp) * 0.35})`,
            textShadow: hardShadow(Math.max(4, size * 0.035)), ...edge(Math.max(3, size * 0.022))}}>{ch === ' ' ? ' ' : ch}</span>
        );
      })}
    </div>
  );
};

/** Serif accent line revealed left→right (clip wipe with an eased edge) — the documentary sub-title. */
export const SerifLine: React.FC<{t: number; at: number; text: string; y: number; size: number; color?: string; dur?: number; out?: number; x?: number; w?: number; align?: 'center' | 'left'}> = ({
  t, at, text, y, size, color = J.cream, dur = 0.55, out, x = 0, w, align = 'center',
}) => {
  const fr = useFrame();
  const q = ae.out(t, at, at + dur);
  const qo = out === undefined ? 0 : ae.in(t, out, out + 0.3);
  if (q <= 0 || qo >= 1) return null;
  return (
    <div style={{position: 'absolute', left: x, width: align === 'center' ? w ?? fr.W - x : undefined, top: y, display: 'flex', justifyContent: align === 'center' ? 'center' : 'flex-start', opacity: 1 - qo}}>
      <div style={{fontFamily: SERIF, fontSize: size, color, lineHeight: 1.1, whiteSpace: 'nowrap', clipPath: `inset(-20% ${(1 - q) * 100}% -20% -4%)`,
        transform: `translateX(${(1 - q) * -24}px)`, textShadow: hardShadow(Math.max(3, size * 0.045)), ...edge(Math.max(2, size * 0.03))}}>{text}</div>
    </div>
  );
};

/** Small letter-spaced kicker on a flat band (e.g. TERSANGKA PERTAMA). Band wipes, then text rises. */
export const Kicker: React.FC<{t: number; at: number; text: string; y: number; bg?: string; color?: string; size?: number; out?: number; x?: number; w?: number}> = ({
  t, at, text, y, bg = J.red, color = J.cream, size = 46, out, x = 0, w,
}) => {
  const fr = useFrame();
  const qb = ae.out(t, at, at + 0.4);
  const qt = ae.out(t, at + 0.1, at + 0.5);
  const qo = out === undefined ? 0 : ae.in(t, out, out + 0.3);
  if (qb <= 0 || qo >= 1) return null;
  return (
    <div style={{position: 'absolute', left: x, width: w ?? fr.W - x, top: y, display: 'flex', justifyContent: 'center', opacity: 1 - qo}}>
      <div style={{position: 'relative', padding: `${size * 0.18}px ${size * 0.6}px`, clipPath: `inset(0 ${(1 - qb) * 50}% 0 ${(1 - qb) * 50}%)`}}>
        <div style={{position: 'absolute', inset: 0, background: bg, boxShadow: hardShadow(6)}} />
        <div style={{position: 'relative', fontFamily: TEXTF, fontWeight: 800, fontSize: size, letterSpacing: size * 0.22, color, lineHeight: 1.1,
          transform: `translateY(${(1 - qt) * 20}px)`, opacity: qt, whiteSpace: 'nowrap', marginRight: -size * 0.22}}>{text}</div>
      </div>
    </div>
  );
};

// ---------- caption ----------
/**
 * Barlow Condensed 800 caps, white with a hard ink edge band; the spoken word turns amber (frame-exact).
 * Defaults follow the frame: portrait top 1580 / 84 px / margins 64; landscape top H − 190 / 70 px / margins 240.
 */
export const Caption: React.FC<{t: number; pages: CaptionPage[]; y?: number; size?: number}> = ({t, pages, y: y0, size: size0}) => {
  const fr = useFrame();
  const y = y0 ?? fr.pick(1580, fr.H - 190);
  const size = size0 ?? fr.pick(84, 70);
  const pg = pageAt(t, pages);
  if (!pg) return null;
  const exitQ = ae.in(t, pg.end - 0.1, pg.end);
  const side = fr.pick(64, 240);
  return (
    <div style={{position: 'absolute', left: side, right: side, top: y, display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: `0 ${size * 0.26}px`,
      opacity: 1 - exitQ * 0.0}}>
      {pg.words.map((w, k) => {
        const a = pg.start - 0.08 + k * 0.045;
        const q = ae.out(t, a, a + 0.22);
        const active = t >= w.start && t < (pg.words[k + 1]?.start ?? pg.end);
        const done = t >= w.start;
        return (
          <span key={w.i} style={{fontFamily: TEXTF, fontWeight: 800, fontSize: size, lineHeight: 1.08, textTransform: 'uppercase', letterSpacing: 1,
            color: active ? J.amber : done ? J.cream : mixc(J.cream, '#d9c7a8', 0.5), opacity: q, display: 'inline-block',
            transform: `translateY(${(1 - q) * 26}px) scale(${active ? 1.04 : 1})`, transformOrigin: '50% 80%', ...edge(size * 0.16), textShadow: hardShadow(5)}}>
            {display(w.word)}
          </span>
        );
      })}
    </div>
  );
};

// ---------- cast sheet ----------
const SHEET = ['romulus', 'saudagar', 'juraganPabrik', 'ceo', 'buruh', 'pedagangPasar'];
/**
 * KongloCastSheet — the cast lineup: the same Person rig in six castings ("satu rig, ganti pemeran"), so a buyer sees
 * that characters are swappable. `keys` = any KONGLO_CAST preset names (default: six eras, Rome → today); `looks` =
 * your own KongloLook objects instead. Golden-hour backdrop drawn flat (sky bands, sun, ridge, ground bands).
 * Portrait: 2 rows × 3; landscape: 1 row × up to 6. Render it in a 1080×1920 or 1920×1080 composition.
 */
export const KongloCastSheet: React.FC<{keys?: string[]; looks?: KongloLook[]; title?: string; sub?: string}> = ({
  keys = SHEET, looks, title = 'PARA PEMERAN', sub = 'satu rig, ganti pemeran',
}) => {
  const {t} = useTime();
  const fr = useFrame();
  const ready = useKglFonts();
  const cast = (looks ?? keys.map((k) => KONGLO_CAST[k]).filter(Boolean)).slice(0, 6);
  const {W, H, wide} = fr;
  const n = cast.length;
  const cols = wide ? n : Math.min(3, n);
  const ground = wide ? 560 : 860;
  const spots = cast.map((_, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const cw = wide ? Math.min(300, (W - 160) / cols) : 350;
    const x0 = W / 2 - (cw * (cols - 1)) / 2;
    return {x: x0 + col * cw, y: wide ? 940 : row ? 1790 : 1215, s: wide ? 0.4 : 0.4};
  });
  const ridge = spline(Array.from({length: 13}).map((_, i) => [-100 + (i * (W + 200)) / 12, ground - 40 - rnd(i * 3.1 + 3) * 120] as V2));
  if (!ready) return <AbsoluteFill style={{background: J.sky[2]}} />;
  return (
    <AbsoluteFill style={{background: J.sky[2]}}>
      <StyleFonts />
      <svg width={W} height={H} style={{position: 'absolute'}}>
        {J.sky.map((c, i) => {
          const e = [ground * 0.26, ground * 0.49, ground * 0.7, ground * 0.88];
          const y0 = i === 0 ? 0 : e[i - 1];
          return <rect key={i} x={0} y={y0} width={W} height={(i < 4 ? e[i] : ground) - y0 + 1} fill={c} />;
        })}
        <circle cx={W * 0.76} cy={ground - 150} r={90 * 1.55} fill={lite(J.sky[3], 0.3)} />
        <circle cx={W * 0.76} cy={ground - 150} r={90} fill={J.sun} />
        {[[0.22, 0.6, 380, 2], [0.8, 0.5, 260, 6]].map(([fx, fy, w, seed], i) => (
          <g key={i} transform={`translate(${W * fx + Math.sin(t * 0.3 + i) * 12} ${ground * fy})`}>
            {[0, 1].map((sh) => <g key={sh} transform={sh ? '' : 'translate(8 10)'}>
              {Array.from({length: 5}).map((_, k) => {
                const q = k / 4, r = (0.5 + 0.5 * Math.sin(q * Math.PI)) * (w * 0.2) * (0.8 + rnd(seed + k) * 0.4);
                return <circle key={k} cx={(q - 0.5) * w * 0.8} cy={-r * 0.55} r={r} fill={sh ? J.cloud : J.cloudShade} />;
              })}
              <rect x={-w * 0.5} y={-14} width={w} height={14} rx={7} fill={sh ? J.cloud : J.cloudShade} />
            </g>)}
          </g>
        ))}
        <path d={`${ridge} L ${W + 100} ${ground + 10} L -100 ${ground + 10} Z`} fill={J.hillFar} stroke={J.ink} strokeWidth={4} strokeLinejoin="round" />
        <rect x={0} y={ground} width={W} height={H - ground} fill={J.ochre} />
        <rect x={0} y={ground} width={W} height={14} fill={J.ochreShade} />
        {!wide && <rect x={0} y={1306} width={W} height={16} fill={J.ochreShade} />}
        {cast.map((L, i) => (
          <g key={i}>
            <ellipse cx={spots[i].x - 10} cy={spots[i].y + 4} rx={120} ry={16} fill={J.ochreShade} />
            <Person id={`cs${i}`} look={L} t={t} x={spots[i].x} y={spots[i].y} s={spots[i].s} seed={i * 1.7 + 1} />
          </g>
        ))}
      </svg>
      <div style={{position: 'absolute', top: wide ? 46 : 70, width: W, textAlign: 'center', fontFamily: SERIF, fontSize: wide ? 50 : 56, color: J.cream, textShadow: hardShadow(4), ...edge(2)}}>{sub}</div>
      <div style={{position: 'absolute', top: wide ? 104 : 140, width: W, textAlign: 'center', fontFamily: HEADF, fontSize: wide ? 130 : 150, color: J.cream, letterSpacing: 2, textShadow: hardShadow(6), ...edge(3)}}>{title}</div>
      {cast.map((L, i) => (
        <div key={i} style={{position: 'absolute', left: spots[i].x - 170, width: 340, top: spots[i].y + 22, textAlign: 'center'}}>
          <span style={{fontFamily: TEXTF, fontWeight: 800, fontSize: wide ? 30 : 34, letterSpacing: 2, color: J.cream, background: J.ink, padding: '4px 14px', textTransform: 'uppercase', whiteSpace: 'nowrap'}}>{L.name}</span>
        </div>
      ))}
    </AbsoluteFill>
  );
};
