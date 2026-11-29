import React, {useEffect, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender} from 'remotion';
import {CaptionPage} from '../../components/WordCaptions';
import {display, pageAt, rnd, useFrame, useTime} from '../shared';
import {ae, lerp, wiggle} from '../motion';

// ORBIT kit — the science-journey explainer genre (science-journey explainer), fully FLAT.
// Deep saturated backdrops, outline-free vector objects with one hard shade band + one thin hard highlight band,
// round-headed people (dot eyes, round nose), cute round "moon-bun" critters, chevron pill titles at top centre,
// icons inside ringed circles with tiny labels, clean bars. No gradients, glows, blur or SVG filters / clipPaths
// (MotionBlur duplicates the tree, so nothing here relies on ids). Everything is a pure function of time t (s).
// Files: kit (palette, casting + Person/Critter rigs, Pill/Tag/IconCircle/Caption, stars, OrbitCastSheet), ./props (planet,
// icons, Rome diorama pieces), ./sets (camera + glide, SpaceBack, Globe, little-planet rim, room/house, flight, data UI).
// Landscape (v1.19): Pill / Caption / Dust / SpaceBack / SkyBack / Svg / Slide size themselves with useFrame(); cameras
// take cx/cy — wrap them with framed(cam, useFrame()) from ./sets so a pose lands mid-frame in 1920×1080 too.

export const RK = {
  // space
  space: '#151347', space2: '#1C1A58', space3: '#24216B', space4: '#2E2B80', ring: '#3D3A98', star: '#EDEBFF', starDim: '#8F8AE0',
  // teal data world
  teal: '#0F4B58', teal2: '#0B3B46', teal3: '#136070', tealBar: '#3E8F9C',
  // plum / dusk
  plum: '#25123F', plum2: '#331A55', plum3: '#45236D', plum4: '#582D85',
  // accents
  magenta: '#FF3D8B', orange: '#FF8A1F', cyan: '#2EE0F0', lime: '#A6E22E', yellow: '#FFD23F', violet: '#9B6CFF',
  coral: '#FF6B5E', mint: '#4EE3A8', sky: '#4DA8FF', amber: '#FFB13B', lilac: '#C79BFF',
  white: '#FFFFFF', ink: '#120F33', sil: '#0D0A29',
};
export const HEAD = "'Orb Head', sans-serif";
export const TEXT = "'Orb Text', sans-serif";

let FONTS_OK = false;
/** Holds the frame until Outfit ('Orb Head' 700/800, 'Orb Text' 600) has loaded, so pills and captions never render in a
 * fallback font. `<StyleFonts />` (../shared) registers the families; render it once in the composition. */
export const useOrbFonts = () => {
  const [ready, setReady] = useState(FONTS_OK);
  const [handle] = useState(() => (FONTS_OK ? null : delayRender('orbit fonts')));
  useEffect(() => {
    if (FONTS_OK) {
      if (handle !== null) continueRender(handle);
      return;
    }
    Promise.all([`700 40px 'Orb Head'`, `800 40px 'Orb Head'`, `600 40px 'Orb Text'`, `500 40px 'Orb Text'`].map((f) => document.fonts.load(f)))
      .then(() => document.fonts.ready)
      .catch(() => undefined)
      .then(() => {
        FONTS_OK = true;
        setReady(true);
        if (handle !== null) continueRender(handle);
      });
  }, [handle]);
  return ready;
};

// ---------- colour + geometry helpers ----------
const hexRgb = (h: string) => {
  if (h.startsWith('rgb')) return h.match(/\d+/g)!.slice(0, 3).map(Number);
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** Flat tone shift: k < 0 darkens toward deep indigo (cool shadows), k > 0 lightens toward white. */
export const tone = (h: string, k: number) => {
  const c = hexRgb(h);
  const tgt = k < 0 ? [22, 14, 62] : [255, 255, 255];
  const q = Math.abs(k);
  const o = c.map((v, i) => Math.round(v + (tgt[i] - v) * q));
  return `rgb(${o[0]},${o[1]},${o[2]})`;
};
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const f = (n: number) => n.toFixed(2);

/** Hard-edged crescent inside circle (cx,cy,r) on the side `angDeg` (screen degrees, 0 = right, 90 = down), max thickness d. */
export const crescent = (cx: number, cy: number, r: number, angDeg: number, d: number) => {
  const a = (angDeg * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a);
  const mx = cx - (ux * d) / 2, my = cy - (uy * d) / 2;
  const h = Math.sqrt(Math.max(0, r * r - (d * d) / 4));
  const vx = -uy, vy = ux;
  const p1 = [mx + vx * h, my + vy * h], p2 = [mx - vx * h, my - vy * h];
  return `M ${f(p1[0])} ${f(p1[1])} A ${f(r)} ${f(r)} 0 1 0 ${f(p2[0])} ${f(p2[1])} A ${f(r)} ${f(r)} 0 0 1 ${f(p1[0])} ${f(p1[1])} Z`;
};

/** Irregular eyelid blink (≤ 0.12 s, every 2–4 s): returns closure 0..1. */
export const blink = (t: number, seed: number) => {
  let at = 0.6 + rnd(seed * 3.1) * 1.8;
  let k = 0;
  while (at < t + 0.2 && k < 40) {
    const d = t - at;
    if (d >= 0 && d < 0.11) return Math.sin((d / 0.11) * Math.PI);
    at += 2 + rnd(seed * 7.3 + k * 1.37) * 2;
    k++;
  }
  return 0;
};

/** Keyframe track with per-segment easing (keyframe-graph style). keys sorted by t; easing of key i applies on the way INTO it. */
export type Key = {t: number; v: number[]; e?: (t: number, a: number, b: number) => number; log?: number[]};
export const track = (t: number, keys: Key[]) => {
  let v = keys[0].v.slice();
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i], p = keys[i - 1];
    if (t <= p.t) break;
    const q = (k.e ?? ae.ease)(t, p.t, k.t);
    v = v.map((_, j) => (k.log?.includes(j) ? Math.exp(lerp(Math.log(p.v[j]), Math.log(k.v[j]), q)) : lerp(p.v[j], k.v[j], q)));
  }
  return v;
};

/** Pop scale (spring, overshoot then settle) that can also leave (ease-in shrink). */
export const popScale = (t: number, a: number, k = 1.1, out?: number) => {
  const s = Math.max(0, ae.spring(t, a, k));
  return out !== undefined ? s * (1 - ae.in(t, out - 0.22, out)) : s;
};
/** Squash pair from a spring value (stretch while flying in, squash on landing). */
export const sq = (t: number, a: number, k = 1.1, amt = 0.14): [number, number] => {
  const x = (t - a) * k * 9;
  if (x <= 0) return [1, 1];
  const w = Math.exp(-x * 0.55) * Math.sin(x * 1.25) * amt;
  return [1 + w, 1 - w];
};

// ---------- casting ----------
export type Mood = 'happy' | 'sad' | 'shock' | 'calm' | 'smug' | 'dizzy';
export type HairStyle = 'short' | 'bob' | 'long' | 'bun' | 'curly' | 'bald' | 'buzz' | 'spiky';
export type Headwear = 'none' | 'laurel' | 'peci' | 'helm' | 'hijab' | 'cap' | 'crest' | 'hood';
export type PropKind = 'none' | 'staff' | 'book' | 'phone' | 'magnifier' | 'calendar' | 'teh' | 'bottle';
export type PersonLook = {
  kind: 'person';
  name: string;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  top: string;
  sleeve?: 'long' | 'short';
  pattern?: 'none' | 'batik' | 'stripes' | 'dots';
  patternColor?: string;
  bottom: string;
  lower?: 'pants' | 'skirt' | 'robe';
  shoes: string;
  over?: 'none' | 'toga' | 'labcoat' | 'vest' | 'cardigan';
  overColor?: string;
  trim?: string;
  headwear?: Headwear;
  headColor?: string;
  headColor2?: string;
  beard?: string;
  mustache?: string;
  glasses?: string;
  blush?: string;
  prop?: PropKind;
  propColor?: string;
  /** which hand holds the prop */
  propHand?: 'front' | 'back';
  /** body proportions (1 = default) */
  height?: number;
  width?: number;
};
export type CritterLook = {
  kind: 'critter';
  name: string;
  body: string;
  ears: 'round' | 'pointy' | 'antenna' | 'bunny' | 'sprout' | 'none';
  earColor?: string;
  pattern: 'craters' | 'spots' | 'belly' | 'none';
  patternColor?: string;
  cheek?: string;
  /** relative size (1 = default) */
  size?: number;
};
export type OrbitLook = PersonLook | CritterLook;

const SKIN = {light: '#F6C9A4', tan: '#E0A577', brown: '#B9774E', deep: '#8A5236'};

/** Story roles + Indonesian everyday people + mascots. Change a character = change one CAST line in the film. */
export const ORBIT_CAST: Record<string, OrbitLook> = {
  romulus: {
    kind: 'person', name: 'Romulus', skin: SKIN.tan, hair: '#4A2A1E', hairStyle: 'curly', top: '#F2E6CF', sleeve: 'short',
    bottom: '#F2E6CF', lower: 'robe', shoes: '#7A4A2A', over: 'toga', overColor: '#D8343F', trim: '#FFD23F',
    headwear: 'laurel', headColor: '#8CC63F', headColor2: '#FFD23F', beard: '#4A2A1E', prop: 'staff', propColor: '#9A6233', propHand: 'back',
  },
  budi: {
    kind: 'person', name: 'Budi', skin: SKIN.brown, hair: '#1E1726', hairStyle: 'short', top: '#1F9E8F', sleeve: 'long', pattern: 'batik',
    patternColor: '#FFD23F', bottom: '#2B2A4A', lower: 'pants', shoes: '#3A2A22', headwear: 'peci', headColor: '#16131F',
  },
  siti: {
    kind: 'person', name: 'Siti', skin: SKIN.light, hair: '#2A1A20', hairStyle: 'bob', top: '#7A5CFF', sleeve: 'long', bottom: '#3A2C7A',
    lower: 'skirt', shoes: '#2A2140', headwear: 'hijab', headColor: '#FF5FA2', blush: '#FF9BB5', prop: 'phone', propColor: '#1E1B33',
  },
  ilmuwan: {
    kind: 'person', name: 'Dr. Rani', skin: SKIN.tan, hair: '#2B1B2E', hairStyle: 'bun', top: '#FF8A1F', sleeve: 'long', bottom: '#34306E',
    lower: 'pants', shoes: '#22203A', over: 'labcoat', overColor: '#F4F6FF', glasses: '#1B1733', prop: 'magnifier', propColor: '#2EE0F0', propHand: 'front',
  },
  tukang: {
    kind: 'person', name: 'Pak Joko', skin: SKIN.deep, hair: '#15111C', hairStyle: 'buzz', top: '#3C6FD8', sleeve: 'short', bottom: '#3B3550',
    lower: 'pants', shoes: '#4A2E1E', over: 'vest', overColor: '#FF8A1F', trim: '#F7F3D6', headwear: 'helm', headColor: '#FFD23F', mustache: '#15111C',
  },
  pelajar: {
    kind: 'person', name: 'Dimas', skin: SKIN.brown, hair: '#1A1420', hairStyle: 'spiky', top: '#F4F6FF', sleeve: 'short', bottom: '#2D3A8C',
    lower: 'pants', shoes: '#1E1B2E', prop: 'book', propColor: '#FF3D8B', propHand: 'front',
  },
  warga1: {
    kind: 'person', name: 'Warga', skin: SKIN.tan, hair: '#3A2418', hairStyle: 'short', top: '#C98A4B', sleeve: 'short', bottom: '#C98A4B',
    lower: 'robe', shoes: '#6A4026', beard: '#3A2418',
  },
  warga2: {
    kind: 'person', name: 'Warga', skin: SKIN.light, hair: '#5A2E1E', hairStyle: 'long', top: '#4EA8A0', sleeve: 'short', bottom: '#4EA8A0',
    lower: 'robe', shoes: '#6A4026',
  },
  prajurit: {
    kind: 'person', name: 'Prajurit', skin: SKIN.tan, hair: '#2A1A14', hairStyle: 'short', top: '#B8323C', sleeve: 'short', bottom: '#B8323C',
    lower: 'skirt', shoes: '#6A4026', headwear: 'crest', headColor: '#C9C3DE', headColor2: '#FF3D5A',
  },
  pendeta: {
    kind: 'person', name: 'Pendeta', skin: SKIN.tan, hair: '#D8D2E6', hairStyle: 'short', top: '#E9E1CC', sleeve: 'long', bottom: '#E9E1CC',
    lower: 'robe', shoes: '#6A4026', headwear: 'hood', headColor: '#6F5BA8', beard: '#D8D2E6',
  },
  raka: {
    kind: 'person', name: 'Raka', skin: SKIN.brown, hair: '#1B1422', hairStyle: 'short', top: '#FFB13B', sleeve: 'short', pattern: 'stripes',
    patternColor: '#FF6B5E', bottom: '#2D3A8C', lower: 'pants', shoes: '#F4F6FF', prop: 'teh', propColor: '#C9772E', propHand: 'front',
  },
  pramugari: {
    kind: 'person', name: 'Pramugari', skin: SKIN.light, hair: '#241826', hairStyle: 'bun', top: '#2EB8A8', sleeve: 'long', pattern: 'batik',
    patternColor: '#FFD23F', bottom: '#2EB8A8', lower: 'skirt', shoes: '#1E1B33', blush: '#FF9BB5',
  },
  penumpang: {
    kind: 'person', name: 'Bu Wati', skin: SKIN.tan, hair: '#2A1A20', hairStyle: 'bob', top: '#9B6CFF', sleeve: 'long', bottom: '#34306E',
    lower: 'pants', shoes: '#22203A', headwear: 'hijab', headColor: '#4EE3A8', glasses: '#1B1733', blush: '#FF9BB5',
  },
  bulan: {kind: 'critter', name: 'Bulan', body: '#2EE0F0', ears: 'round', pattern: 'craters', cheek: '#FF8FB8'},
  februari: {kind: 'critter', name: 'Februari', body: '#FF4F9A', ears: 'bunny', pattern: 'craters', cheek: '#FFC2DA', size: 0.8},
};

/** Twelve month critters — one generator, twelve castings. */
const M_BODY = ['#2EE0F0', '#FF4F9A', '#A6E22E', '#FFD23F', '#FF8A1F', '#4EE3A8', '#9B6CFF', '#FF6B5E', '#4DA8FF', '#FFB13B', '#27C4B5', '#C79BFF'];
const M_EARS: CritterLook['ears'][] = ['round', 'bunny', 'pointy', 'antenna', 'round', 'sprout', 'pointy', 'round', 'bunny', 'antenna', 'pointy', 'round'];
const M_PAT: CritterLook['pattern'][] = ['craters', 'craters', 'spots', 'craters', 'belly', 'craters', 'spots', 'craters', 'belly', 'craters', 'spots', 'craters'];
export const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
export const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const monthCast = (i: number): CritterLook =>
  i === 1
    ? (ORBIT_CAST.februari as CritterLook)
    : {kind: 'critter', name: MONTH_NAMES[i], body: M_BODY[i], ears: M_EARS[i], pattern: M_PAT[i], cheek: tone(M_BODY[i], 0.45), size: 1};

// ---------- CRITTER rig ----------
export type CritterPose = {mood?: Mood; lookX?: number; lookY?: number; sx?: number; sy?: number; rot?: number; bob?: boolean};
export const Critter: React.FC<{look: CritterLook; x: number; y: number; r: number; t: number; seed?: number; pose?: CritterPose; sil?: number}> = ({
  look, x, y, r, t, seed = 1, pose = {}, sil = 0,
}) => {
  if (r <= 0.3) return null;
  const {mood = 'happy', lookX = 0, lookY = 0, sx = 1, sy = 1, rot = 0, bob = true} = pose;
  const breath = 1 + 0.015 * Math.sin(t * 2 * Math.PI * 0.45 + seed);
  const by = bob ? wiggle(t, 0.35, r * 0.05, seed) : 0;
  const rr = rot + (bob ? wiggle(t, 0.22, 2.5, seed + 2) : 0);
  const body = look.body, shade = tone(body, -0.32), hi = tone(body, 0.42), pat = look.patternColor ?? tone(body, -0.18);
  const ear = look.earColor ?? body;
  const cl = blink(t, seed);
  const ex = lookX * r * 0.1, ey = lookY * r * 0.08;
  const shock = mood === 'shock', sad = mood === 'sad', smug = mood === 'smug';
  const eyeRx = r * (shock ? 0.12 : 0.095), eyeRy = r * (shock ? 0.15 : 0.12) * (1 - 0.9 * cl);
  const ink = RK.ink;
  const draw = (S: boolean) => {
    const c = (col: string) => (S ? RK.sil : col);
    return (
      <>
        {/* ears behind body */}
        {look.ears === 'round' && [-1, 1].map((s) => (
          <g key={s}>
            <circle cx={s * r * 0.62} cy={-r * 0.7} r={r * 0.3} fill={c(ear)} />
            <circle cx={s * r * 0.62} cy={-r * 0.7} r={r * 0.15} fill={c(look.cheek ?? hi)} />
          </g>
        ))}
        {look.ears === 'pointy' && [-1, 1].map((s) => (
          <path key={s} d={`M ${f(s * r * 0.82)} ${f(-r * 0.3)} L ${f(s * r * 0.7)} ${f(-r * 1.18)} L ${f(s * r * 0.18)} ${f(-r * 0.86)} Z`} fill={c(ear)} />
        ))}
        {look.ears === 'antenna' && [-1, 1].map((s) => {
          const sw = wiggle(t, 0.5, r * 0.06, seed + s);
          return (
            <g key={s}>
              <path d={`M ${f(s * r * 0.3)} ${f(-r * 0.85)} Q ${f(s * r * 0.36)} ${f(-r * 1.2)} ${f(s * r * 0.5 + sw)} ${f(-r * 1.36)}`} stroke={c(shade)} strokeWidth={r * 0.09} fill="none" strokeLinecap="round" />
              <circle cx={s * r * 0.5 + sw} cy={-r * 1.38} r={r * 0.14} fill={c(look.cheek ?? hi)} />
            </g>
          );
        })}
        {look.ears === 'bunny' && [-1, 1].map((s) => {
          const sw = wiggle(t, 0.3, 4, seed + s * 2);
          return (
            <g key={s} transform={`rotate(${f(s * 14 + sw)} ${f(s * r * 0.34)} ${f(-r * 0.7)})`}>
              <ellipse cx={s * r * 0.34} cy={-r * 1.12} rx={r * 0.17} ry={r * 0.5} fill={c(ear)} />
              <ellipse cx={s * r * 0.34} cy={-r * 1.08} rx={r * 0.075} ry={r * 0.33} fill={c(look.cheek ?? hi)} />
            </g>
          );
        })}
        {look.ears === 'sprout' && (
          <g transform={`rotate(${f(wiggle(t, 0.3, 6, seed))} 0 ${f(-r * 0.95)})`}>
            <path d={`M 0 ${f(-r * 0.92)} L 0 ${f(-r * 1.25)}`} stroke={c(shade)} strokeWidth={r * 0.08} strokeLinecap="round" />
            <ellipse cx={-r * 0.2} cy={-r * 1.3} rx={r * 0.22} ry={r * 0.11} transform={`rotate(-25 ${f(-r * 0.2)} ${f(-r * 1.3)})`} fill={c(RK.lime)} />
            <ellipse cx={r * 0.2} cy={-r * 1.32} rx={r * 0.22} ry={r * 0.11} transform={`rotate(25 ${f(r * 0.2)} ${f(-r * 1.32)})`} fill={c(tone(RK.lime, -0.25))} />
          </g>
        )}
        {/* feet */}
        <ellipse cx={-r * 0.38} cy={r * 0.9} rx={r * 0.26} ry={r * 0.14} fill={c(shade)} />
        <ellipse cx={r * 0.38} cy={r * 0.9} rx={r * 0.26} ry={r * 0.14} fill={c(shade)} />
        {/* body */}
        <circle cx={0} cy={0} r={r} fill={c(body)} />
        {look.pattern === 'belly' && <ellipse cx={0} cy={r * 0.42} rx={r * 0.52} ry={r * 0.36} fill={c(tone(body, 0.3))} />}
        {(look.pattern === 'craters' || look.pattern === 'spots') &&
          ([[-0.56, -0.42, 0.15], [0.6, 0.16, 0.12], [-0.52, 0.5, 0.1], [0.34, -0.66, 0.08]] as const).map(([px, py, pr], i) => (
            <g key={i}>
              <circle cx={px * r} cy={py * r} r={pr * r * (look.pattern === 'spots' ? 1.25 : 1)} fill={c(pat)} />
              {look.pattern === 'craters' && <path d={crescent(px * r, py * r, pr * r, 225, pr * r * 0.45)} fill={c(tone(body, -0.36))} />}
            </g>
          ))}
        <path d={crescent(0, 0, r, 48, r * 0.3)} fill={c(shade)} />
        <path d={crescent(0, 0, r, 228, r * 0.085)} fill={c(hi)} />
        {!S && (
          <>
            {/* face */}
            <ellipse cx={-r * 0.5} cy={r * 0.17} rx={r * 0.13} ry={r * 0.08} fill={look.cheek ?? hi} />
            <ellipse cx={r * 0.5} cy={r * 0.17} rx={r * 0.13} ry={r * 0.08} fill={look.cheek ?? hi} />
            {[-1, 1].map((s) => (
              <g key={s}>
                <ellipse cx={s * r * 0.27 + ex} cy={-r * 0.06 + ey} rx={eyeRx} ry={Math.max(0.6, eyeRy)} fill={ink} />
                {cl < 0.5 && <circle cx={s * r * 0.27 + ex + eyeRx * 0.35} cy={-r * 0.06 + ey - eyeRy * 0.4} r={eyeRx * 0.36} fill={RK.white} />}
                {sad && <path d={`M ${f(s * r * 0.4 + ex)} ${f(-r * 0.3)} L ${f(s * r * 0.14 + ex)} ${f(-r * 0.24)}`} stroke={ink} strokeWidth={r * 0.06} strokeLinecap="round" />}
                {smug && <path d={`M ${f(s * r * 0.4 + ex)} ${f(-r * 0.2)} L ${f(s * r * 0.14 + ex)} ${f(-r * 0.24)}`} stroke={ink} strokeWidth={r * 0.06} strokeLinecap="round" />}
              </g>
            ))}
            {shock ? (
              <ellipse cx={ex} cy={r * 0.24 + ey} rx={r * 0.08} ry={r * 0.11} fill={ink} />
            ) : sad ? (
              <path d={`M ${f(-r * 0.1 + ex)} ${f(r * 0.27 + ey)} Q ${f(ex)} ${f(r * 0.19 + ey)} ${f(r * 0.1 + ex)} ${f(r * 0.27 + ey)}`} stroke={ink} strokeWidth={r * 0.055} fill="none" strokeLinecap="round" />
            ) : (
              <path d={`M ${f(-r * 0.11 + ex)} ${f(r * 0.17 + ey)} Q ${f(ex)} ${f(r * 0.29 + ey)} ${f(r * 0.11 + ex)} ${f(r * 0.17 + ey)}`} stroke={ink} strokeWidth={r * 0.055} fill="none" strokeLinecap="round" />
            )}
          </>
        )}
      </>
    );
  };
  return (
    <g transform={`translate(${f(x)} ${f(y + by + r)}) rotate(${f(rr)}) scale(${f(sx)} ${f(sy * breath)}) translate(0 ${f(-r)})`}>
      {sil < 1 && draw(false)}
      {sil > 0 && <g opacity={sil}>{draw(true)}</g>}
    </g>
  );
};

// ---------- PERSON rig ----------
// Local units: origin = ground between the feet, figure ≈ 370 units tall, faces +x (3/4 view). Arms: a = angle from
// straight down (positive swings toward the facing side), b = extra elbow bend. All looks share this one skeleton.
export type Arm = {a: number; b: number};
export type PersonPose = {front?: Arm; back?: Arm; lookX?: number; lookY?: number; mood?: Mood; tilt?: number; lean?: number;
  /** seated: thighs forward (seat top = 96 units above the feet), shins down */
  sit?: boolean;
  /** extra knee lift when seated (0 = feet on the floor, 1 = knees up, e.g. lounging) */
  knee?: number;
  /** rotation (deg) of the held prop around the hand (bottle pouring, glass tilting) */
  propRot?: number};
const HC = [0, -292] as const;
const HR = 56;
const armPts = (sh: [number, number], arm: Arm) => {
  const a = (arm.a * Math.PI) / 180, b = ((arm.a + arm.b) * Math.PI) / 180;
  const el: [number, number] = [sh[0] + Math.sin(a) * 64, sh[1] + Math.cos(a) * 64];
  const ha: [number, number] = [el[0] + Math.sin(b) * 60, el[1] + Math.cos(b) * 60];
  return {el, ha, ang: arm.a + arm.b};
};

const PropDraw: React.FC<{kind: PropKind; color: string; h: [number, number]; ang: number; c: (s: string) => string}> = ({kind, color, h, ang, c}) => {
  const [hx, hy] = h;
  if (kind === 'staff')
    return (
      <g>
        <path d={`M ${f(hx)} ${f(-6)} L ${f(hx)} ${f(hy - 175)} Q ${f(hx)} ${f(hy - 214)} ${f(hx + 26)} ${f(hy - 214)} Q ${f(hx + 46)} ${f(hy - 212)} ${f(hx + 44)} ${f(hy - 192)} Q ${f(hx + 40)} ${f(hy - 178)} ${f(hx + 24)} ${f(hy - 184)}`}
          stroke={c(color)} strokeWidth={10} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d={`M ${f(hx + 3)} ${f(-6)} L ${f(hx + 3)} ${f(hy - 172)}`} stroke={c(tone(color, -0.3))} strokeWidth={4} fill="none" />
      </g>
    );
  if (kind === 'book')
    return (
      <g transform={`translate(${f(hx)} ${f(hy)}) rotate(${f(-ang + 100)})`}>
        <rect x={-6} y={-30} width={46} height={58} fill={c(color)} />
        <rect x={34} y={-30} width={6} height={58} fill={c(tone(color, -0.3))} />
        <rect x={2} y={-18} width={24} height={6} fill={c(tone(color, 0.5))} />
      </g>
    );
  if (kind === 'phone')
    return (
      <g transform={`translate(${f(hx)} ${f(hy)}) rotate(${f(-ang + 160)})`}>
        <rect x={-13} y={-40} width={28} height={50} rx={5} fill={c(color)} />
        <rect x={-9} y={-36} width={20} height={38} rx={2} fill={c(RK.cyan)} />
      </g>
    );
  if (kind === 'magnifier') {
    const a = ((-ang + 180) * Math.PI) / 180;
    const ex = hx + Math.sin(a) * 56, ey = hy - Math.cos(a) * 56;
    return (
      <g>
        <path d={`M ${f(hx)} ${f(hy)} L ${f(ex)} ${f(ey)}`} stroke={c('#3A2E5C')} strokeWidth={10} strokeLinecap="round" />
        <circle cx={ex + Math.sin(a) * 24} cy={ey - Math.cos(a) * 24} r={26} fill={c(tone(color, 0.55))} stroke={c(color)} strokeWidth={8} />
        <path d={crescent(ex + Math.sin(a) * 24, ey - Math.cos(a) * 24, 22, 220, 7)} fill={c(RK.white)} />
      </g>
    );
  }
  if (kind === 'teh')
    return (
      <g transform={`translate(${f(hx)} ${f(hy)})`}>
        <path d="M -17 -34 L 17 -34 L 13 22 L -13 22 Z" fill={c('#DDF4FF')} />
        <path d="M -15 -14 L 15 -14 L 13 20 L -13 20 Z" fill={c(color)} />
        <rect x={-10} y={-12} width={9} height={9} rx={2} fill={c('#F4FBFF')} />
        <rect x={2} y={-4} width={8} height={8} rx={2} fill={c('#F4FBFF')} />
        <path d="M 6 -34 L 13 -34 L 10 22 L 4 22 Z" fill={c(tone(color, -0.25))} opacity={0.55} />
        <rect x={6} y={-60} width={5} height={44} rx={2} fill={c(RK.magenta)} transform="rotate(14 8 -34)" />
      </g>
    );
  if (kind === 'bottle')
    return (
      <g transform={`translate(${f(hx)} ${f(hy)}) rotate(${f(ang)})`}>
        <rect x={-16} y={-46} width={32} height={78} rx={10} fill={c('#BDEBFF')} />
        <rect x={-16} y={-10} width={32} height={42} rx={8} fill={c(color)} />
        <rect x={-7} y={-62} width={14} height={20} rx={4} fill={c('#BDEBFF')} />
        <rect x={-8} y={-68} width={16} height={9} rx={3} fill={c(RK.sky)} />
        <rect x={-16} y={4} width={32} height={14} fill={c(tone(color, 0.45))} />
        <rect x={6} y={-44} width={6} height={72} rx={3} fill={c(RK.white)} opacity={0.55} />
      </g>
    );
  if (kind === 'calendar')
    return (
      <g transform={`translate(${f(hx)} ${f(hy - 20)})`}>
        <rect x={-30} y={-30} width={60} height={56} fill={c(RK.white)} />
        <rect x={-30} y={-30} width={60} height={14} fill={c(color)} />
        {Array.from({length: 9}).map((_, i) => <rect key={i} x={-22 + (i % 3) * 16} y={-10 + Math.floor(i / 3) * 12} width={10} height={8} fill={c(tone(color, -0.1))} />)}
      </g>
    );
  return null;
};

export const Person: React.FC<{
  look: PersonLook; x: number; y: number; s: number; t: number; pose?: PersonPose; face?: 1 | -1; seed?: number; sil?: number; silColor?: string;
}> = ({look, x, y, s, t, pose = {}, face = 1, seed = 1, sil = 0, silColor = RK.sil}) => {
  if (s <= 0.001) return null;
  const L = look;
  const {front = {a: 8, b: 6}, back = {a: -6, b: 6}, lookX = 0, lookY = 0, mood = 'calm', tilt = 0, lean = 0, sit = false, knee = 0, propRot = 0} = pose;
  const br = 0.012 * Math.sin(t * 2 * Math.PI * 0.32 + seed);
  const sway = wiggle(t, 0.2, 0.9, seed) + lean;
  const headLag = wiggle(t - 0.12, 0.2, 1.6, seed) + tilt;
  const cl = blink(t, seed + 0.5);
  const W = L.width ?? 1, H = L.height ?? 1;
  const skinS = tone(L.skin, -0.2), topS = tone(L.top, -0.24), topH = tone(L.top, 0.3), botS = tone(L.bottom, -0.22);
  const shF: [number, number] = [44, -220], shB: [number, number] = [-44, -220];
  const aF = armPts(shF, front), aB = armPts(shB, back);
  const hw = L.headwear ?? 'none';
  const hairHidden = hw === 'hijab' || hw === 'hood';
  const lower = L.lower ?? 'pants';
  const ex = lookX * 5, ey = lookY * 4;
  const headT = `rotate(${f(headLag)} 0 -240)`;

  const draw = (S: boolean) => {
    const c = (col: string) => (S ? silColor : col);
    const arm = (p: ReturnType<typeof armPts>, sh: [number, number], isBack: boolean, holds: boolean) => {
      const sleeve = c(isBack ? topS : L.top);
      const skin = c(isBack ? skinS : L.skin);
      const short = (L.sleeve ?? 'long') === 'short';
      const coat = L.over === 'labcoat' || L.over === 'cardigan';
      const sl = coat ? c(isBack ? tone(L.overColor ?? '#fff', -0.2) : L.overColor ?? '#fff') : sleeve;
      return (
        <g>
          {holds && L.prop && L.prop !== 'none' && <PropDraw kind={L.prop} color={L.propColor ?? '#888'} h={p.ha} ang={L.prop === 'bottle' ? propRot : p.ang} c={c} />}
          {short && !coat ? (
            <>
              <path d={`M ${f(p.el[0])} ${f(p.el[1])} L ${f(p.ha[0])} ${f(p.ha[1])}`} stroke={skin} strokeWidth={19} strokeLinecap="round" />
              <path d={`M ${f(sh[0])} ${f(sh[1])} L ${f(p.el[0])} ${f(p.el[1])}`} stroke={sl} strokeWidth={26} strokeLinecap="round" />
            </>
          ) : (
            <path d={`M ${f(sh[0])} ${f(sh[1])} L ${f(p.el[0])} ${f(p.el[1])} L ${f(p.ha[0])} ${f(p.ha[1])}`} stroke={sl} strokeWidth={24} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          )}
          <circle cx={p.ha[0]} cy={p.ha[1]} r={13} fill={skin} />
        </g>
      );
    };
    const hairCol = c(L.hair), hairS = c(tone(L.hair, -0.25));
    const hc = c(L.headColor ?? '#333'), hc2 = c(L.headColor2 ?? tone(L.headColor ?? '#333', -0.25));
    // wreath leaves along an ellipse round the head (front half or back half)
    const wreath = (frontHalf: boolean) =>
      Array.from({length: 9}).map((_, i) => {
        const th = (frontHalf ? 0.1 : Math.PI + 0.1) + (i / 8) * (Math.PI - 0.2);
        const lx = Math.cos(th) * 60, ly = -336 + Math.sin(th) * 14;
        const rot = (th * 180) / Math.PI + 90 + (i % 2 ? 30 : -30);
        return <ellipse key={i} cx={lx} cy={ly} rx={13} ry={6.5} transform={`rotate(${f(rot)} ${f(lx)} ${f(ly)})`} fill={i % 2 ? hc : c(tone(L.headColor ?? '#333', -0.25))} />;
      });
    return (
      <>
        {/* ===== back layer: things behind the body ===== */}
        <g transform={headT}>
          {!hairHidden && (L.hairStyle === 'long' || L.hairStyle === 'bob') && (
            <path d={L.hairStyle === 'long' ? 'M -60 -300 C -70 -240 -64 -196 -36 -190 L 6 -196 C 14 -230 -4 -250 -20 -262 Z' : 'M -60 -300 C -66 -262 -56 -238 -30 -234 L 4 -240 C 6 -256 -6 -266 -20 -272 Z'} fill={hairS} />
          )}
          {hw === 'laurel' && wreath(false)}
          {hw === 'hood' && <path d="M -70 -286 C -76 -360 -10 -384 34 -366 C 64 -350 74 -318 70 -282 L 72 -214 L -74 -212 Z" fill={c(tone(L.headColor ?? '#555', -0.2))} />}
        </g>
        {L.over === 'toga' && <path d="M -46 -232 C -84 -190 -92 -96 -80 -34 L -36 -44 L -30 -200 Z" fill={c(tone(L.overColor ?? '#c33', -0.28))} />}
        {arm(aB, shB, true, (L.propHand ?? 'front') === 'back')}
        {/* ===== legs ===== */}
        {sit && (() => {
          const kx = 96, ky = -112 - knee * 34, fy = -8 - knee * 20;
          const leg = (dx: number, col: string, shin: string, shoe: string) => (
            <g>
              <path d={`M ${f(kx + dx)} ${f(ky)} L ${f(kx + dx + 6)} ${f(fy - 4)}`} stroke={shin} strokeWidth={32} strokeLinecap="round" />
              <path d={`M -24 -114 L ${f(kx + dx)} ${f(ky)}`} stroke={col} strokeWidth={36} strokeLinecap="round" />
              <ellipse cx={kx + dx + 22} cy={fy - 1} rx={25} ry={11} fill={shoe} />
            </g>
          );
          const skin = lower === 'skirt';
          return (
            <>
              {leg(-14, c(botS), c(skin ? skinS : botS), c(tone(L.shoes, -0.2)))}
              {leg(0, c(L.bottom), c(skin ? L.skin : L.bottom), c(L.shoes))}
              {lower !== 'pants' && <path d={`M -52 -126 L ${f(kx - 6)} ${f(ky - 18)} L ${f(kx + 12)} ${f(ky + 16)} L -50 -98 Z`} fill={c(L.bottom)} />}
            </>
          );
        })()}
        {!sit && lower === 'pants' && (
          <>
            <rect x={-40} y={-112} width={34} height={104} rx={12} fill={c(L.bottom)} />
            <rect x={6} y={-112} width={34} height={104} rx={12} fill={c(botS)} />
          </>
        )}
        {!sit && lower === 'skirt' && (
          <>
            <rect x={-34} y={-70} width={24} height={62} rx={10} fill={c(skinS)} />
            <rect x={10} y={-70} width={24} height={62} rx={10} fill={c(skinS)} />
            <path d="M -50 -112 L -58 -60 Q 0 -50 60 -60 L 50 -112 Z" fill={c(L.bottom)} />
            <path d="M 26 -112 L 50 -112 L 60 -60 Q 46 -57 34 -56 Z" fill={c(botS)} />
          </>
        )}
        {!sit && lower === 'robe' && (
          <>
            <path d="M -50 -118 L -62 -16 Q 0 -6 62 -16 L 50 -118 Z" fill={c(L.bottom)} />
            <path d="M 28 -118 L 50 -118 L 62 -16 Q 50 -13 38 -12 Z" fill={c(botS)} />
          </>
        )}
        {!sit && <ellipse cx={-20} cy={-9} rx={24} ry={11} fill={c(L.shoes)} />}
        {!sit && <ellipse cx={28} cy={-9} rx={24} ry={11} fill={c(tone(L.shoes, -0.2))} />}
        {/* ===== upper body (breathes) ===== */}
        <g transform={`translate(0 -110) scale(${f(W)} ${f(1 + br)}) translate(0 110)`}>
          <path d="M -48 -100 L -54 -200 Q -54 -236 -18 -236 L 18 -236 Q 54 -236 54 -200 L 48 -100 Z" fill={c(L.top)} />
          {L.pattern === 'batik' && Array.from({length: 12}).map((_, i) => {
            const px = -30 + (i % 4) * 20 + (Math.floor(i / 4) % 2) * 10, py = -206 + Math.floor(i / 4) * 34;
            return <path key={i} d={`M ${px} ${py - 7} L ${px + 7} ${py} L ${px} ${py + 7} L ${px - 7} ${py} Z`} fill={c(L.patternColor ?? '#fff')} />;
          })}
          {L.pattern === 'stripes' && [-198, -168, -138].map((py) => <rect key={py} x={-52} y={py} width={104} height={10} fill={c(L.patternColor ?? '#fff')} />)}
          {L.pattern === 'dots' && Array.from({length: 9}).map((_, i) => <circle key={i} cx={-26 + (i % 3) * 26} cy={-200 + Math.floor(i / 3) * 34} r={5} fill={c(L.patternColor ?? '#fff')} />)}
          <path d="M 32 -235 Q 54 -232 54 -200 L 48 -100 L 30 -100 L 34 -200 Q 35 -224 32 -235 Z" fill={c(topS)} />
          <path d="M -54 -200 Q -54 -236 -18 -236 L -18 -230 Q -47 -229 -47 -198 L -42 -104 L -48 -100 Z" fill={c(topH)} />
          {L.over === 'toga' && (
            <>
              <path d="M -56 -214 L -22 -238 L 52 -128 L 46 -100 L 18 -100 Z" fill={c(L.overColor ?? '#c33')} />
              <path d="M -22 -238 L -14 -236 L 52 -134 L 52 -128 Z" fill={c(L.trim ?? '#fd3')} />
              <path d="M 30 -152 L 52 -128 L 46 -100 L 18 -100 Z" fill={c(tone(L.overColor ?? '#c33', -0.25))} />
            </>
          )}
          {(L.over === 'labcoat' || L.over === 'cardigan') && (
            <>
              <path d={`M -56 -200 Q -56 -236 -20 -236 L -8 -236 L -6 ${L.over === 'labcoat' ? -40 : -96} L -60 ${L.over === 'labcoat' ? -40 : -96} Z`} fill={c(L.overColor ?? '#fff')} />
              <path d={`M 20 -236 Q 56 -236 56 -200 L 60 ${L.over === 'labcoat' ? -40 : -96} L 8 ${L.over === 'labcoat' ? -40 : -96} L 10 -236 Z`} fill={c(tone(L.overColor ?? '#fff', -0.12))} />
              <path d={`M 36 -234 Q 56 -230 56 -200 L 60 ${L.over === 'labcoat' ? -40 : -96} L 40 ${L.over === 'labcoat' ? -40 : -96} Z`} fill={c(tone(L.overColor ?? '#fff', -0.26))} />
              <rect x={18} y={-150} width={22} height={6} fill={c(tone(L.overColor ?? '#fff', -0.26))} />
            </>
          )}
          {L.over === 'vest' && (
            <>
              <path d="M -54 -200 Q -54 -236 -20 -236 L -10 -236 L -8 -104 L -48 -104 Z" fill={c(L.overColor ?? '#f80')} />
              <path d="M 20 -236 Q 54 -236 54 -200 L 48 -104 L 8 -104 L 10 -236 Z" fill={c(tone(L.overColor ?? '#f80', -0.15))} />
              <rect x={-52} y={-158} width={44} height={10} fill={c(L.trim ?? '#fff')} />
              <rect x={8} y={-158} width={44} height={10} fill={c(L.trim ?? '#fff')} />
            </>
          )}
          <rect x={-11} y={-248} width={22} height={18} fill={c(skinS)} />
          {/* ===== head ===== */}
          <g transform={headT}>
            {hw === 'hijab' ? (
              <>
                <path d="M -64 -292 C -66 -364 64 -364 64 -292 C 66 -256 62 -232 56 -214 L -60 -210 C -68 -236 -66 -262 -64 -292 Z" fill={hc} />
                <path d="M 34 -216 L 56 -214 C 62 -232 66 -256 64 -292 C 60 -260 50 -236 34 -216 Z" fill={hc2} />
                <ellipse cx={14} cy={-290} rx={38} ry={44} fill={c(L.skin)} />
              </>
            ) : hw === 'hood' ? (
              <>
                <circle cx={HC[0]} cy={HC[1]} r={HR} fill={c(L.skin)} />
                <path d="M -70 -286 C -76 -360 -10 -384 34 -366 C 64 -350 74 -318 70 -282 C 60 -320 30 -346 -4 -340 C -34 -334 -50 -300 -40 -250 L -74 -214 Z" fill={hc} />
              </>
            ) : (
              <>
                <circle cx={HC[0]} cy={HC[1]} r={HR} fill={c(L.skin)} />
                <path d={crescent(HC[0], HC[1], HR, 160, 15)} fill={c(skinS)} />
                <circle cx={-24} cy={-290} r={11} fill={c(L.skin)} />
                <circle cx={-24} cy={-290} r={5} fill={c(skinS)} />
              </>
            )}
            {!hairHidden && L.hairStyle !== 'bald' && (
              <>
                {L.hairStyle === 'buzz' ? (
                  <path d="M -57 -286 C -62 -344 40 -366 57 -306 C 40 -330 -14 -336 -36 -296 Z" fill={hairCol} />
                ) : (
                  <path d="M -57 -280 C -66 -332 -30 -356 6 -354 C 40 -352 60 -330 58 -306 C 44 -318 24 -322 8 -316 C -6 -312 -12 -300 -14 -286 C -26 -298 -42 -292 -57 -280 Z" fill={hairCol} />
                )}
                {L.hairStyle === 'curly' && ([[-48, -318, 17], [-30, -342, 18], [-4, -352, 18], [24, -348, 17], [44, -330, 14], [-56, -294, 13]] as const).map(([cx, cy, r], i) => (
                  <circle key={i} cx={cx} cy={cy} r={r} fill={i % 2 ? hairS : hairCol} />
                ))}
                {L.hairStyle === 'bun' && <circle cx={-34} cy={-352} r={22} fill={hairCol} />}
                {L.hairStyle === 'spiky' && <path d="M -44 -330 L -40 -370 L -18 -346 L -6 -378 L 10 -350 L 30 -370 L 34 -340 Z" fill={hairCol} />}
                {(L.hairStyle === 'bob' || L.hairStyle === 'long') && <path d="M -57 -282 C -62 -262 -58 -248 -44 -244 L -40 -280 Z" fill={hairCol} />}
              </>
            )}
            {/* face */}
            {!S && (
              <>
                {mood === 'dizzy' ? [16, 40].map((cx) => (
                  <path key={cx} d={`M ${cx - 6} ${-308} L ${cx + 6} ${-296} M ${cx + 6} ${-308} L ${cx - 6} ${-296}`} stroke={RK.ink} strokeWidth={4} strokeLinecap="round" />
                )) : [16, 40].map((cx) => (
                  <g key={cx}>
                    <ellipse cx={cx + ex} cy={-302 + ey + (mood === 'smug' ? 2 : 0)} rx={5.5} ry={Math.max(0.6, (mood === 'shock' ? 8.5 : mood === 'smug' ? 3.2 : 7) * (1 - 0.9 * cl))} fill={RK.ink} />
                    {mood === 'smug' && <path d={`M ${cx - 9 + ex} ${-304 + ey} L ${cx + 9 + ex} ${-304 + ey}`} stroke={c(skinS)} strokeWidth={3.5} strokeLinecap="round" />}
                  </g>
                ))}
                {L.blush && <ellipse cx={34} cy={-278} rx={9} ry={5} fill={L.blush} />}
              </>
            )}
            <circle cx={52 + ex * 0.6} cy={-286} r={10} fill={c(skinS)} />
            {L.beard && <path d="M -36 -286 C -40 -242 -6 -226 18 -228 C 44 -230 58 -250 58 -276 C 50 -266 40 -262 26 -266 C 14 -258 0 -262 -8 -274 C -20 -272 -28 -278 -36 -286 Z" fill={c(L.beard)} />}
            {L.mustache && <path d="M 22 -272 Q 36 -282 54 -272 Q 40 -266 22 -272 Z" fill={c(L.mustache)} />}
            {!S && !L.beard && mood !== 'shock' && mood !== 'dizzy' && <path d="M 30 -268 Q 38 -262 46 -268" stroke={RK.ink} strokeWidth={3.5} fill="none" strokeLinecap="round" />}
            {!S && (mood === 'shock' || mood === 'dizzy') && <ellipse cx={38} cy={-266} rx={5} ry={mood === 'dizzy' ? 4 : 6} fill={RK.ink} />}
            {L.glasses && (
              <g fill="none" stroke={c(L.glasses)} strokeWidth={4.5}>
                <circle cx={16 + ex} cy={-302 + ey} r={13} />
                <circle cx={44 + ex} cy={-302 + ey} r={13} />
                <path d={`M ${29 + ex} ${-303 + ey} L ${31 + ex} ${-303 + ey} M ${3 + ex} ${-304 + ey} L -18 -298`} />
              </g>
            )}
            {/* headwear (front) */}
            {hw === 'laurel' && (
              <>
                {wreath(true)}
                <circle cx={52} cy={-330} r={5} fill={hc2} />
              </>
            )}
            {hw === 'peci' && (
              <>
                <path d="M -52 -326 L -48 -364 Q 0 -374 48 -364 L 54 -326 Q 0 -318 -52 -326 Z" fill={hc} />
                <path d="M -50 -342 Q 0 -350 52 -342 L 52 -336 Q 0 -344 -50 -336 Z" fill={c(tone(L.headColor ?? '#222', 0.25))} />
              </>
            )}
            {hw === 'helm' && (
              <>
                <path d="M -62 -316 C -62 -378 62 -378 62 -316 Z" fill={hc} />
                <path d={crescent(0, -316, 62, 0, 18)} fill="none" />
                <path d="M 30 -366 C 54 -356 62 -336 62 -316 L 44 -316 C 44 -336 40 -352 30 -366 Z" fill={c(tone(L.headColor ?? '#fd3', -0.2))} />
                <rect x={-8} y={-374} width={16} height={58} rx={6} fill={c(tone(L.headColor ?? '#fd3', 0.3))} />
                <rect x={-70} y={-322} width={150} height={12} rx={6} fill={c(tone(L.headColor ?? '#fd3', -0.12))} />
              </>
            )}
            {hw === 'cap' && (
              <>
                <path d="M -58 -308 C -58 -368 56 -368 58 -308 Z" fill={hc} />
                <path d="M 34 -316 L 98 -310 Q 100 -300 88 -300 L 34 -304 Z" fill={hc2} />
              </>
            )}
            {hw === 'crest' && (
              <>
                <path d="M -40 -352 C -30 -404 50 -404 58 -350 C 30 -372 -14 -372 -40 -352 Z" fill={hc2} />
                <path d="M -62 -300 C -64 -372 62 -376 62 -312 L 40 -312 C 30 -322 -20 -326 -34 -300 L -40 -256 L -62 -262 Z" fill={hc} />
                <path d="M 40 -366 C 56 -352 62 -334 62 -312 L 44 -312 C 44 -332 44 -350 40 -366 Z" fill={c(tone(L.headColor ?? '#ccc', -0.25))} />
              </>
            )}
          </g>
        </g>
        {arm(aF, shF, false, (L.propHand ?? 'front') === 'front')}
      </>
    );
  };
  return (
    <g transform={`translate(${f(x)} ${f(y)}) rotate(${f(sway)}) scale(${f(s * face)} ${f(s * H)})`}>
      {sil < 1 && draw(false)}
      {sil > 0 && <g opacity={sil}>{draw(true)}</g>}
    </g>
  );
};

/** World position of a Person's hand (same maths as the rig): for props held outside the rig (bottle stream, glass). */
export const handPos = (
  x: number, y: number, s: number, t: number, pose: PersonPose = {}, which: 'front' | 'back' = 'front', face: 1 | -1 = 1, seed = 1, height = 1,
): [number, number] => {
  const {front = {a: 8, b: 6}, back = {a: -6, b: 6}, lean = 0} = pose;
  const sway = ((wiggle(t, 0.2, 0.9, seed) + lean) * Math.PI) / 180;
  const p = armPts(which === 'front' ? [44, -220] : [-44, -220], which === 'front' ? front : back);
  const px = p.ha[0] * s * face, py = p.ha[1] * s * height;
  return [x + px * Math.cos(sway) - py * Math.sin(sway), y + px * Math.sin(sway) + py * Math.cos(sway)];
};

/** One entry point for any casting: people and critters share the call. */
export const Character: React.FC<{look: OrbitLook; x: number; y: number; size: number; t: number; seed?: number; pose?: PersonPose & CritterPose; face?: 1 | -1; sil?: number}> = ({
  look, x, y, size, t, seed, pose, face, sil,
}) =>
  look.kind === 'person' ? (
    <Person look={look} x={x} y={y} s={size} t={t} seed={seed} pose={pose} face={face} sil={sil} />
  ) : (
    <Critter look={look} x={x} y={y - size * 100 * (look.size ?? 1) * 0.98} r={size * 100 * (look.size ?? 1)} t={t} seed={seed} pose={pose} sil={sil} />
  );

// ---------- typography: chevron pill titles (top centre), labels, captions ----------
/** Section pill: grows out of a thin line (scaleX), then the text rises in; reverse on exit. HTML, screen space.
 * Default place: top centre (portrait y 176, landscape y 64). */
export const Pill: React.FC<{t: number; a: number; b?: number; text: string; x?: number; y?: number; bg?: string; color?: string; size?: number}> = ({
  t, a, b, text, x, y, bg = RK.cyan, color = RK.ink, size = 50,
}) => {
  const fr = useFrame();
  x = x ?? fr.cx;
  y = y ?? fr.pick(176, 64);
  const qin = ae.out(t, a, a + 0.42), qo = b !== undefined ? ae.in(t, b - 0.3, b) : 0;
  const w = Math.max(0.03, qin * (1 - qo));
  const tq = ae.out(t, a + 0.14, a + 0.55) * (b !== undefined ? 1 - ae.in(t, b - 0.42, b - 0.16) : 1);
  if (t < a || (b !== undefined && t >= b)) return null;
  const pad = size * 0.7;
  return (
    <div style={{position: 'absolute', left: x - 500, width: 1000, top: y, display: 'flex', justifyContent: 'center'}}>
      <div style={{position: 'relative', padding: `${size * 0.16}px ${pad}px`, opacity: qin > 0.02 ? 1 : 0}}>
        <div style={{position: 'absolute', inset: 0, background: bg, transform: `scaleX(${w.toFixed(4)})`,
          clipPath: `polygon(${size * 0.4}px 0, calc(100% - ${size * 0.4}px) 0, 100% 50%, calc(100% - ${size * 0.4}px) 100%, ${size * 0.4}px 100%, 0 50%)`}} />
        <div style={{position: 'relative', overflow: 'hidden'}}>
          <div style={{fontFamily: HEAD, fontWeight: 700, fontSize: size, lineHeight: 1.2, color, whiteSpace: 'nowrap',
            transform: `translateY(${((1 - tq) * 105).toFixed(2)}%)`}}>{text}</div>
        </div>
      </div>
    </div>
  );
};

/** Small SVG tag (rounded) with text — for labels inside the world (scales with the camera). */
export const Tag: React.FC<{x: number; y: number; text: string; q: number; size?: number; bg?: string; color?: string; weight?: number}> = ({
  x, y, text, q, size = 30, bg = RK.ink, color = RK.white, weight = 700,
}) => {
  if (q <= 0.001) return null;
  const w = text.length * size * 0.58 + size * 1.1, h = size * 1.45;
  return (
    <g transform={`translate(${f(x)} ${f(y)}) scale(${f(Math.max(0.001, q))})`}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={bg} />
      <text x={0} y={size * 0.35} textAnchor="middle" fill={color} style={{fontFamily: HEAD, fontWeight: weight, fontSize: size}}>{text}</text>
    </g>
  );
};

/** Ringed icon circle (genre staple): flat disc + accent ring + icon (drawn in a 200-unit box) + optional tiny label. */
export const IconCircle: React.FC<{x: number; y: number; r: number; q: number; ring: string; fill?: string; label?: string; labelQ?: number; labelBg?: string; children?: React.ReactNode}> = ({
  x, y, r, q, ring, fill = RK.ink, label, labelQ = 1, labelBg, children,
}) => {
  if (q <= 0.001) return null;
  return (
    <g>
      <g transform={`translate(${f(x)} ${f(y)}) scale(${f(q)})`}>
        <circle r={r} fill={ring} />
        <circle r={r * 0.86} fill={fill} />
        <path d={crescent(0, 0, r * 0.86, 45, r * 0.12)} fill={tone(fill, -0.3)} />
        <g transform={`scale(${f(r / 100)})`}>{children}</g>
      </g>
      {label && <Tag x={x} y={y + r + 30} text={label} q={labelQ * Math.min(1, q)} size={r * 0.4} bg={labelBg ?? ring} color={RK.ink} />}
    </g>
  );
};

/** Lower-third word caption: Outfit 600 white on a thin flat dark pill, active word in the accent colour.
 * Default top: portrait 1548, landscape H − 196 (side margins 64 / 160). */
export const Caption: React.FC<{t: number; pages: CaptionPage[]; y?: number; accent?: string}> = ({t, pages, y, accent = RK.yellow}) => {
  const fr = useFrame();
  const pg = pageAt(t, pages);
  if (!pg) return null;
  const top = y ?? fr.pick(1548, fr.H - 196);
  const side = fr.pick(64, 160);
  const q = ae.out(t, pg.start - 0.08, pg.start + 0.14);
  return (
    <div style={{position: 'absolute', left: side, right: side, top, display: 'flex', justifyContent: 'center', opacity: q,
      transform: `translateY(${((1 - q) * 16).toFixed(2)}px)`}}>
      <div style={{fontFamily: TEXT, fontWeight: 600, fontSize: 58, lineHeight: 1.18, textAlign: 'center', color: RK.white,
        background: 'rgba(12,10,38,0.78)', borderRadius: 999, padding: '8px 34px 12px'}}>
        {pg.words.map((w, i) => {
          const nx = pg.words[i + 1];
          const on = t >= w.start - 0.03 && (nx ? t < nx.start - 0.03 : t < Math.max(pg.end, w.end + 0.08));
          return (
            <React.Fragment key={i}>
              <span style={{color: on ? accent : RK.white}}>{display(w.word)}</span>
              {i < pg.words.length - 1 ? ' ' : ''}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

// ---------- ambience ----------
/** Deterministic star field (no twinkle): small dots + 4-point sparkles, in world units over a box. */
export const makeStars = (n: number, x0: number, y0: number, w: number, h: number, seed: number) =>
  Array.from({length: n}).map((_, i) => ({
    x: x0 + rnd(seed + i * 1.31) * w, y: y0 + rnd(seed + i * 2.77) * h, r: 1.6 + rnd(seed + i * 5.1) * 2.6,
    sparkle: rnd(seed + i * 9.3) > 0.9, dim: rnd(seed + i * 3.7) > 0.5,
  }));
export const Stars: React.FC<{stars: ReturnType<typeof makeStars>; color?: string; dim?: string}> = ({stars, color = RK.star, dim = RK.starDim}) => (
  <g>
    {stars.map((s, i) =>
      s.sparkle ? (
        <path key={i} d={`M ${f(s.x)} ${f(s.y - s.r * 3)} Q ${f(s.x)} ${f(s.y)} ${f(s.x + s.r * 3)} ${f(s.y)} Q ${f(s.x)} ${f(s.y)} ${f(s.x)} ${f(s.y + s.r * 3)} Q ${f(s.x)} ${f(s.y)} ${f(s.x - s.r * 3)} ${f(s.y)} Q ${f(s.x)} ${f(s.y)} ${f(s.x)} ${f(s.y - s.r * 3)} Z`} fill={color} />
      ) : (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={s.dim ? dim : color} />
      ),
    )}
  </g>
);
/** Slow drifting dust motes (constant linear drift, wraps) — screen space, sized to the frame. */
export const Dust: React.FC<{t: number; n?: number; color?: string; seed?: number}> = ({t, n = 26, color = RK.starDim, seed = 3}) => {
  const {W, H} = useFrame();
  const bw = W + 120, bh = H + 80;
  return (
    <g>
      {Array.from({length: n}).map((_, i) => {
        const sp = 10 + rnd(seed + i) * 18;
        const x = ((rnd(seed + i * 1.7) * bw + t * sp * (rnd(seed + i * 4.1) > 0.5 ? 1 : -1)) % bw + bw) % bw - 60;
        const y = ((rnd(seed + i * 2.3) * bh - t * sp * 0.6) % bh + bh) % bh - 40;
        return <circle key={i} cx={x} cy={y} r={2 + rnd(seed + i * 6.1) * 2.5} fill={color} opacity={0.55} />;
      })}
    </g>
  );
};

// ---------- cast sheet ("karakter bisa diganti") ----------
const SHEET_STARS = makeStars(150, -100, -100, 2120, 2120, 41);
const SHEET_BLOBS = Array.from({length: 12}).map((_, i) => ({x: -200 + rnd(5 + i * 3.3) * 2300, y: -200 + rnd(5 + i * 7.1) * 2300, r: 90 + rnd(5 + i * 1.9) * 260}));
const SHEET_POSES: PersonPose[] = [
  {front: {a: 74, b: 30}, back: {a: -35, b: 20}}, {front: {a: 40, b: 70}, back: {a: -8, b: 8}}, {front: {a: 14, b: 10}, back: {a: -10, b: 8}},
  {}, {}, {front: {a: 50, b: 60}, back: {a: -8, b: 10}},
];
// one-row landscape lineup: arms kept closer so held props never reach into the neighbour
const SHEET_POSES_W: PersonPose[] = [
  {front: {a: 44, b: 36}, back: {a: -20, b: 16}}, {front: {a: 26, b: 64}, back: {a: -8, b: 8}}, {front: {a: 14, b: 10}, back: {a: -10, b: 8}},
  {}, {}, {front: {a: 10, b: 150}, back: {a: -8, b: 10}},
];
/** The ORBIT rig in six castings on its own space background, each with a name tag + its ORBIT_CAST key. Portrait: 2 × 3,
 * landscape: one row of 6. `items` swaps the lineup (any OrbitLook, preset or custom). Render it as a still to show a buyer
 * that every character is swappable. */
export const OrbitCastSheet: React.FC<{items?: Array<{key: string; look: OrbitLook}>; title?: string}> = ({
  items = ['romulus', 'siti', 'budi', 'bulan', 'februari', 'ilmuwan'].map((key) => ({key, look: ORBIT_CAST[key]})), title = 'Karakter · bisa diganti',
}) => {
  const fr = useFrame();
  const {t} = useTime();
  const ready = useOrbFonts();
  const tt = 3 + t;
  const cols = fr.pick(2, 6);
  const cellW = fr.pick(500, 290), cellH = 535;
  const x0 = fr.cx - ((cols - 1) * cellW) / 2, y0 = fr.pick(640, 730);
  const accents = [RK.magenta, RK.cyan, RK.yellow, RK.orange, RK.lime, RK.violet];
  if (!ready) return <AbsoluteFill style={{background: RK.space}} />;
  return (
    <AbsoluteFill style={{background: RK.space}}>
      <svg width={fr.W} height={fr.H} style={{position: 'absolute'}}>
        {SHEET_BLOBS.map((b, i) => <circle key={i} cx={b.x} cy={b.y} r={b.r} fill={i % 2 ? RK.space3 : RK.space2} />)}
        <Stars stars={SHEET_STARS} />
        {items.slice(0, 6).map((it, i) => {
          const cx = x0 + (i % cols) * cellW, gy = y0 + Math.floor(i / cols) * cellH;
          const isP = it.look.kind === 'person';
          const k = fr.pick(1, 1.05), rx = fr.pick(190, 134);
          return (
            <g key={it.key}>
              <ellipse cx={cx} cy={gy + 4} rx={rx} ry={44 * k} fill={RK.space4} />
              <ellipse cx={cx} cy={gy} rx={rx * 0.895} ry={36 * k} fill={RK.ring} />
              <Character look={it.look} x={cx - (isP ? 10 : 0)} y={gy} size={(isP ? 0.92 : 1.12) * k} t={tt} seed={i + 1} pose={{...((fr.wide ? SHEET_POSES_W : SHEET_POSES)[i % 6] ?? {}), lookX: 0.4}} />
              <Tag x={cx} y={gy + 82 * k} text={it.look.name} q={1} size={34 * k} bg={accents[i % 6]} color={i === 0 || i === 5 ? RK.white : RK.ink} />
              <text x={cx} y={gy + 136 * k} textAnchor="middle" fill={RK.starDim} style={{fontFamily: TEXT, fontWeight: 500, fontSize: 24 * k}}>
                {`ORBIT_CAST.${it.key}`}
              </text>
            </g>
          );
        })}
      </svg>
      <Pill t={2} a={0} text={title} bg={RK.cyan} y={fr.pick(110, 56)} />
    </AbsoluteFill>
  );
};
