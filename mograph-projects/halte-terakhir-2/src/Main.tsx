// "Halte Terakhir" · Bagian 2 dari 3 — SENYAP. Original fiction, continuing part 1: the door shuts behind Raka; every
// seat is taken except one in the last row; nobody turns, nobody blinks. The conductor says the seat was booked in
// Raka's name. The bus leaves the shelter (its lamp still burning). One by one the passengers shift aside, as if making
// room; in the window they are all staring at him, yet when he turns they face forward. The conductor tears a ticket and
// lays it on his lap: two words — "Sekali jalan".
import React from 'react';
import {AbsoluteFill, Audio, staticFile, useCurrentFrame} from 'remotion';
import project from './project.json';
import {SfxTrack} from './components/SfxTrack';
import {FontFaces} from './Fonts';
import {at, endOf, words} from './lib/words';
import {pagesFor, StyleFonts, useFrame} from './styles/shared';
import {ae, lerp} from './styles/motion';
import {
  Bersambung, cl, eyesLevel, Glow, Grain, hash, lampLevel, Layer, SenyapCaption, SenyapFonts, SeriesHeader, Shot, Svg, TITLE,
  useSenyapFonts, Vignette,
} from './styles/senyap/kit';
import {HandCloseUp, headLift, SENYAP_CAST, Siluet, SiluetLook} from './styles/senyap/figure';
import {BusInterior, busSeatAt, CloseBackdrop, GlassShot} from './styles/senyap/sets';
import {Broom, HalteBus, halteLayout, HalteSet} from './halte';
import {AISLE, BusAisle, Passenger, proj, sAt, Ticket} from './aisle';

// ---------- CAST ----------
const CAST = {
  hero: SENYAP_CAST.raka,
  kenek: {...SENYAP_CAST.kenek, name: 'Kenek', build: 1.05} as SiluetLook,
  riders: [SENYAP_CAST.bapak, SENYAP_CAST.ibu, SENYAP_CAST.nenek, SENYAP_CAST.sekar, SENYAP_CAST.perawat, SENYAP_CAST.darsa, SENYAP_CAST.anak] as SiluetLook[],
};
const RIDERS = [{hair: 'short'}, {hair: 'hijab'}, {hair: 'peci'}, {hair: 'long'}, {hair: 'bun'}, {hair: 'cap'}] as const;

// ---------- words → cues ----------
const Q = {
  pintu: at('Pintu bus'), tertutup: at('tertutup'), lampu: at('Lampu kabin'), mesin: at('Mesinnya'),
  semua: at('Semua kursi'), kecuali: at('Kecuali'), baris: at('Di baris'),
  berjalan: at('Raka berjalan'), menoleh0: at('Tidak ada yang menoleh'), berkedip: at('berkedip'),
  ujung: at('Di ujung'), kenek0: at('seorang kenek'),
  kursinya: at('Kursinya sudah'), namaEnd: endOf('nama Raka'),
  diam: at('Raka diam'), apaEnd: endOf('apa-apa'),
  mulai: at('Bus mulai'), menjauh: at('menjauh'), menyala: at('masih menyala'),
  duduk: at('Raka duduk'), dingin: at('dingin'),
  penumpang: at('Penumpang di'), satu1: at('Satu', 1), dua: at('Dua', 0), satuPer: at('Satu per'), tempatEnd: endOf('memberi tempat'),
  melirik: at('Raka melirik'), pantul: at('Di pantulannya'), menatap: at('menatapnya'),
  tapi: at('Tapi saat'), depanEnd: endOf('ke depan'),
  menyobek: at('Kenek menyobek'), menaruh: at('menaruhnya'),
  karcis: at('Di karcis'), sekali: at('Sekali jalan'), end: endOf('Sekali jalan'),
  bagian: at('Bagian tiga'),
};
const CARD = Q.end + 0.65;
const DIES = Q.end + 0.25;
const PAGES = pagesFor(words, 5, 30);
const DIALOG = [{from: Q.kursinya - 0.2, to: Q.namaEnd + 0.4, who: 'Kenek'}];
const talk = (t: number, a: number, b: number) => {
  const w = words.find((x) => x.start >= a - 0.05 && x.end <= b + 0.05 && t >= x.start && t <= x.end);
  return w ? 0.32 * Math.sin((Math.PI * (t - w.start)) / Math.max(0.08, w.end - w.start)) : 0;
};

// ---------- shot spans ----------
const S = {
  hook: [0, Q.pintu - 0.3], door: [Q.pintu - 0.55, Q.lampu - 0.3], cabin: [Q.lampu - 0.55, Q.semua - 0.3],
  aisle: [Q.semua - 0.55, Q.berjalan - 0.3], walk: [Q.berjalan - 0.55, Q.ujung - 0.3], kenek: [Q.ujung - 0.55, Q.kursinya - 0.4],
  cuKenek: [Q.kursinya - 0.6, Q.diam - 0.2], cuHero: [Q.diam - 0.35, Q.mulai - 0.3], leave: [Q.mulai - 0.55, Q.duduk - 0.3],
  sit: [Q.duduk - 0.55, Q.penumpang - 0.3], shift: [Q.penumpang - 0.55, Q.melirik - 0.3], glass: [Q.melirik - 0.55, Q.tapi - 0.15],
  turn: [Q.tapi - 0.3, Q.menyobek - 0.3], hand: [Q.menyobek - 0.55, Q.karcis - 0.3], ticket: [Q.karcis - 0.55, CARD + 0.75],
} as const;

// ---------- passengers: every seat taken but one (last row, inner left) ----------
const EMPTY = {row: 8, seat: 1};
const ALL: Passenger[] = [];
AISLE.rows.forEach((_, r) => [0, 1, 2, 3].forEach((s) => {
  if (r === EMPTY.row && s === EMPTY.seat) return;
  ALL.push({row: r, seat: s, look: CAST.riders[Math.floor(hash(r * 7.3 + s * 3.1) * CAST.riders.length)], tilt: 1 + 3 * hash(r + s * 9)});
}));
/** looking forward from Raka's seat: rows shift aside one by one (row 0 = right in front of him) */
const shiftAt = (t: number, r: number) => {
  const t0 = r === 0 ? Q.satu1 - 0.2 : r === 1 ? Q.dua - 0.2 : Q.satuPer + (r - 2) * 0.45;
  return ae.ease(t, t0, t0 + 0.6);
};

const L = halteLayout();
const BUS_S = 0.75;
const BUS_STOP = 640 - 328 * BUS_S;

// ===================================================================================================== 1 · the empty seat
const Hook: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const [ex, ey] = proj(fr.W, -0.47, 1.0, AISLE.rows[EMPTY.row]);
  return (
    <Shot t={t} from={S.hook[0]} to={S.hook[1]} fadeIn={0} fadeOut={0.5} seed={1} float={3}
      keys={[[0, 0, 0, 1.0], [Q.pintu - 0.3, (ex - fr.cx) * 0.6, (ey - fr.cy) * 0.6, 1.5]]}>
      <BusAisle t={t} cabin={0.5 * lampLevel(t, {seed: 3, hum: 0.04})} facing passengers={ALL} empty={{...EMPTY, glow: ae.ease(t, 3.2, 5.6)}} uid="hk" halteLamp={1} />
    </Shot>
  );
};

// ===================================================================================================== 2 · the door shuts
const Door: React.FC<{t: number}> = ({t}) => {
  const door = 1 - ae.ease(t, Q.tertutup, Q.tertutup + 0.55);
  const bus: HalteBus = {x: BUS_STOP, s: BUS_S, cabin: 0.5, door, dist: 0, riders: [...RIDERS]};
  const t0 = lampLevel(t, {seed: 5, hum: 0.05});
  const doorX = BUS_STOP + 328 * BUS_S;
  return (
    <Shot t={t} from={S.door[0]} to={S.door[1]} fadeIn={0.4} fadeOut={0.35} seed={2}
      keys={[[S.door[0], doorX - 540 - 40, 1340 - 960, 2.0], [S.door[1], doorX - 540, 1330 - 960, 2.25]]}>
      <HalteSet t={t} tubes={[t0, 0]} mist={1.8} bus={bus} uid="dr">
        <Broom hand={[690 + 40, L.benchY - 150]} foot={[690 + 96, L.walk]} s={0.6} />
      </HalteSet>
    </Shot>
  );
};

// ===================================================================================================== 3 · the cabin, the aisle
const Cabin: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const cabin = 0.55 * lampLevel(t, {flicker: [[Q.lampu - 0.1, Q.lampu + 0.5]], seed: 7});
  return (
    <Shot t={t} from={S.cabin[0]} to={S.cabin[1]} fadeIn={0.45} fadeOut={0.35} seed={3} float={2}
      keys={[[S.cabin[0], -80, 60, 1.05], [S.cabin[1], 60, 30, 1.15]]}>
      <BusInterior t={t} cabin={cabin} speed={0} reflect={0.3} uid="cb">
        {[0, 1, 2].map((i) => {
          const [sx, sy] = busSeatAt(fr.W, fr.H, i);
          return <Siluet key={i} look={CAST.riders[(i * 2 + 1) % CAST.riders.length]} pose={{base: 'sit', view: 'side', turn: 1, tilt: 0, hands: {L: [30, 150], R: [36, 152]}}} t={0} x={sx} y={sy} s={1.0} uid={`cbr${i}`} breath={0}
            rim={{dx: 2, dy: -3, a: 0.5 * cabin}} />;
        })}
      </BusInterior>
    </Shot>
  );
};

const Aisle: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const [ex, ey] = proj(fr.W, -0.47, 1.0, AISLE.rows[EMPTY.row]);
  return (
    <Shot t={t} from={S.aisle[0]} to={S.aisle[1]} fadeIn={0.45} fadeOut={0.35} seed={4} float={2}
      keys={[[S.aisle[0], 0, 40, 1.0], [Q.kecuali, 0, 20, 1.05], [S.aisle[1], (ex - fr.cx) * 0.75, (ey - fr.cy) * 0.75, 1.9]]}>
      <BusAisle t={t} cabin={0.5} facing passengers={ALL} empty={{...EMPTY, glow: ae.ease(t, Q.kecuali, Q.kecuali + 0.8)}} uid="as" halteLamp={1} />
    </Shot>
  );
};

/** Raka walks up the aisle, away from us; the passengers face us and do not move. */
const Walk: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const k = ae.ease(t, S.walk[0] + 0.2, S.walk[1] + 1.2);
  const d = lerp(1.25, 6.4, k);
  const [x, y] = proj(fr.W, 0, 0, d);
  return (
    <Shot t={t} from={S.walk[0]} to={S.walk[1]} fadeIn={0.4} fadeOut={0.35} seed={5} float={2}
      keys={[[S.walk[0], 0, -20, 1.0], [S.walk[1], 0, -10, 1.12]]}>
      <BusAisle t={t} cabin={0.5 * lampLevel(t, {seed: 9, hum: 0.05})} facing passengers={ALL} empty={EMPTY} uid="wk" halteLamp={1}
        inAisle={[[d, <Siluet key="w" look={CAST.hero} pose={{base: 'walk', view: 'front', turn: 0, phase: d * 1.4, tilt: 4}} t={t} x={x} y={y} s={sAt(d)} uid="wkh" rim={{dx: 0, dy: -3, a: 0.5}} />]]} />
    </Shot>
  );
};

/** The conductor at the end of the aisle, a roll of tickets in his hand. */
const Kenek: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const d = 10.5;
  const [x, y] = proj(fr.W, 0.05, 0, d);
  const s = sAt(d);
  const q = ae.ease(t, Q.kenek0 - 0.3, Q.kenek0 + 0.8);
  const roll = <g key="roll"><rect x={x + 44 * s} y={y - 250 * s} width={30 * s} height={40 * s} rx={6 * s} fill="#D9CBB0" opacity={0.85} /></g>;
  return (
    <Shot t={t} from={S.kenek[0]} to={S.kenek[1]} fadeIn={0.4} fadeOut={0.35} seed={6} float={2}
      keys={[[S.kenek[0], 0, -40, 1.8], [S.kenek[1], 0, -60, 3.2]]}>
      <BusAisle t={t} cabin={0.5} facing passengers={ALL} empty={EMPTY} uid="kn" halteLamp={1}
        inAisle={[[d, <g key="k" opacity={q}><Siluet look={CAST.kenek} pose={{view: 'front', turn: 0, tilt: 6, hands: {L: [-16, 210], R: [40, 120]}}} t={t} x={x} y={y} s={s} uid="knk" rim={{dx: 0, dy: -3, a: 0.5}} />{roll}</g>]]} />
    </Shot>
  );
};

const CloseUp: React.FC<{t: number; span: readonly [number, number]; who: 'hero' | 'kenek'}> = ({t, span, who}) => {
  const fr = useFrame();
  const hero = who === 'hero';
  const s = 2.7;
  const headY = 0.4 * fr.H;
  const look = hero ? CAST.hero : CAST.kenek;
  const mouth = hero ? 0 : talk(t, Q.kursinya, Q.namaEnd);
  const tilt = hero ? lerp(-2, 8, ae.ease(t, Q.diam, Q.apaEnd)) : 6;
  return (
    <Shot t={t} from={span[0]} to={span[1]} fadeIn={0.3} fadeOut={0.3} seed={hero ? 7 : 8}
      keys={[[span[0], 0, 0, 1], [span[1], hero ? 14 : -14, -10, 1.07]]}>
      <CloseBackdrop t={t} tone={hero ? 'cold' : 'warm'} warm={0.5} uid={hero ? 'cuh' : 'cuk'} />
      <Layer z={1}>
        <Svg>
          <Siluet look={look} pose={{turn: 1, tilt, mouth, shrug: hero ? 0.35 : 0}} t={t} x={hero ? fr.W * 0.42 : fr.W * 0.6} y={headY + 433 * s * (look.height ?? 1)} s={s} flip={!hero}
            uid={hero ? 'cuhh' : 'cukk'} rim={{dx: hero ? -3 : 3, dy: -4, a: 0.9}} breath={hero ? 1.6 : 0} />
        </Svg>
      </Layer>
    </Shot>
  );
};

// ===================================================================================================== 4 · leaving the shelter
const Leave: React.FC<{t: number}> = ({t}) => {
  const k = ae.ease(t, Q.mulai, Q.mulai + 4.2);
  const bx = lerp(BUS_STOP, 1500, k * k);
  const bus: HalteBus = {x: bx, s: BUS_S, cabin: 0.5, door: 0, dist: bx, riders: [...RIDERS]};
  const t0 = lampLevel(t, {seed: 11, hum: 0.05});
  const ghost = ae.ease(t, Q.menyala - 0.1, Q.menyala + 0.9);
  return (
    <Shot t={t} from={S.leave[0]} to={S.leave[1]} fadeIn={0.4} fadeOut={0.35} seed={9}
      keys={[[S.leave[0], 40, 260, 1.3], [Q.menyala, 0, 300, 1.4], [S.leave[1], -20, 340, 1.62]]}>
      <HalteSet t={t} tubes={[t0, 0]} mist={1.6} bus={bus} uid="lv">
        <Broom hand={[690 + 40, L.benchY - 150]} foot={[690 + 96, L.walk]} s={0.6} />
        {ghost > 0.01 && <Siluet look={CAST.hero} pose={{base: 'sit', view: 'front', turn: 0, tilt: 8, hands: {L: [34, 160], R: [-34, 160]}}} t={t} x={500} y={L.benchY} s={0.6} uid="lvg" ghost={0.85} opacity={0.45 * ghost} />}
      </HalteSet>
    </Shot>
  );
};

// ===================================================================================================== 5 · he sits; they shift
const Sit: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const cabin = 0.5 * lampLevel(t, {flicker: [[Q.dingin - 0.1, Q.dingin + 0.4]], seed: 13});
  const down = ae.out(t, Q.duduk - 0.3, Q.duduk + 0.4);
  const [sx, sy] = busSeatAt(fr.W, fr.H, 1);
  return (
    <Shot t={t} from={S.sit[0]} to={S.sit[1]} fadeIn={0.4} fadeOut={0.35} seed={10} float={2}
      keys={[[S.sit[0], sx - fr.cx, sy - 300 - fr.cy, 1.35], [S.sit[1], sx - fr.cx + 20, sy - 320 - fr.cy, 1.5]]}>
      <BusInterior t={t} cabin={cabin} speed={300} reflect={0.3} uid="st">
        {[0, 2].map((i) => {
          const [px, py] = busSeatAt(fr.W, fr.H, i);
          return <Siluet key={i} look={CAST.riders[i + 2]} pose={{base: 'sit', view: 'side', turn: 1, tilt: 0, hands: {L: [30, 150], R: [36, 152]}}} t={0} x={px} y={py} s={1.0} uid={`str${i}`} breath={0} />;
        })}
        <Siluet look={CAST.hero} pose={{base: 'sit', view: 'side', turn: 1, tilt: 6, shrug: 0.4, hands: {L: [30, 150], R: [36, 152]}}} t={t} x={sx} y={sy - 60 * (1 - down)} s={1.0} uid="sth" rim={{dx: 2, dy: -3, a: 0.6 * cabin}} />
      </BusInterior>
    </Shot>
  );
};

const Shift: React.FC<{t: number}> = ({t}) => {
  const ps = ALL.map((p) => ({...p, shift: shiftAt(t, p.row)}));
  return (
    <Shot t={t} from={S.shift[0]} to={S.shift[1]} fadeIn={0.45} fadeOut={0.35} seed={11} float={2}
      keys={[[S.shift[0], 0, -20, 1.12], [Q.satuPer, 0, -30, 1.2], [S.shift[1], 0, -40, 1.45]]}>
      <BusAisle t={t} cabin={0.45 * lampLevel(t, {seed: 15, hum: 0.05})} facing={false} passengers={ps} speed={3.2} endView="front" uid="sh" />
    </Shot>
  );
};

// ===================================================================================================== 6 · the window
const Glass: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const W = fr.W, H = fr.H;
  const eyes = eyesLevel(t, Q.menatap);
  const q = 0.4 + 0.6 * ae.ease(t, Q.pantul - 0.3, Q.pantul + 0.8);
  // the reflection: rows of seated passengers, all turned toward him
  const busts = [[0.26, 0.5, 1.05], [0.5, 0.47, 0.95], [0.74, 0.5, 1.05], [0.36, 0.38, 0.62], [0.62, 0.38, 0.62], [0.16, 0.36, 0.55], [0.84, 0.36, 0.55]].sort((a, b) => a[2] - b[2]);
  const bust = (b: number[], i: number, only: boolean) => {
    const look = CAST.riders[(i * 3) % CAST.riders.length];
    const s = b[2] * 1.6;
    return <Siluet key={`${only ? 'o' : 'b'}${i}`} look={look} pose={{base: 'sit', view: 'front', turn: 0, tilt: 4, hands: {L: [12, 196], R: [-12, 196]}}} t={0} x={W * b[0]} y={H * b[1] + headLift(look, 'sit') * s}
      s={s} uid={`gl${only ? 'o' : 'b'}${i}`} eyes={eyes} breath={0} eyesOnly={only} />;
  };
  const glass = (
    <g opacity={q}>
      <rect x={0} y={0} width={W} height={H} fill="#120E0B" />
      <Glow x={W * 0.5} y={H * 0.18} r={W * 0.9} a={0.3} uid="glg" />
      {busts.map((b, i) => (
        <g key={i}>
          {bust(b, i, false)}
          <rect x={W * b[0] - 150 * b[2] * 1.6} y={H * b[1] + 120 * b[2] * 1.6} width={300 * b[2] * 1.6} height={H} rx={20} fill="#0A0807" />
          <rect x={W * b[0] - 140 * b[2] * 1.6} y={H * b[1] + 120 * b[2] * 1.6} width={280 * b[2] * 1.6} height={10 * b[2]} fill="#3A2A1C" />
        </g>
      ))}
    </g>
  );
  return (
    <Shot t={t} from={S.glass[0]} to={S.glass[1]} fadeIn={0.45} fadeOut={0.12} seed={12}
      keys={[[S.glass[0], 0, 0, 1.0], [Q.menatap, 20, -20, 1.1], [S.glass[1], 30, -30, 1.16]]}>
      <GlassShot t={t} lamp={0.5} mirror={0.9} mist={0.3} uid="gs" bars={{x: W * 0.88, y: H * 0.14}} glass={glass}
        over={<g opacity={q}>{busts.map((b, i) => bust(b, i, true))}</g>}>
        <Siluet look={CAST.hero} pose={{base: 'sit', view: 'front', turn: 0, tilt: 8}} t={t} x={W * 0.1} y={H * 0.9 + headLift(CAST.hero, 'sit') * 4.2} s={4.2} uid="gsh" rim={{dx: 0, dy: -4, a: 0.45}} />
      </GlassShot>
    </Shot>
  );
};

/** He turns: everyone faces forward, as before. */
const Turn: React.FC<{t: number}> = ({t}) => {
  const ps = ALL.map((p) => ({...p, shift: 1}));
  return (
    <Shot t={t} from={S.turn[0]} to={S.turn[1]} fadeIn={0.1} fadeOut={0.35} seed={13} float={2}
      keys={[[S.turn[0], 0, -40, 1.5], [S.turn[1], 0, -50, 1.62]]}>
      <BusAisle t={t} cabin={0.45 * lampLevel(t, {flicker: [[Q.tapi + 0.1, Q.tapi + 0.5]], seed: 17})} facing={false} passengers={ps} speed={3.2} endView="front" uid="tn" />
    </Shot>
  );
};

// ===================================================================================================== 7 · the ticket
const Hand: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const reach = ae.ease(t, S.hand[0], Q.menaruh + 0.3) * (1 - ae.ease(t, Q.menaruh + 0.9, S.hand[1] + 0.3));
  const tear = ae.ease(t, at('selembar') - 0.1, at('karcis', 1) + 0.3);
  const s = 2.2;
  const from: [number, number] = [fr.W + 60, fr.H * 0.18];
  const to: [number, number] = [fr.W * 0.48, fr.H * 0.56];
  const wx = lerp(from[0], to[0], cl(reach)), wy = lerp(from[1], to[1], cl(reach));
  const placed = t > Q.menaruh + 0.5;
  const tx = placed ? to[0] - 40 : wx - 40, ty = placed ? to[1] + 60 : wy + 60;
  return (
    <Shot t={t} from={S.hand[0]} to={S.hand[1]} fadeIn={0.35} fadeOut={0.35} seed={14}
      keys={[[S.hand[0], 0, 0, 1.0], [S.hand[1], 0, 40, 1.08]]}>
      <CloseBackdrop t={t} tone="warm" warm={0.7} uid="hd" bokeh={0.5} />
      <Layer z={1}>
        <Svg>
          {/* Raka's lap: dark trousers across the bottom */}
          <path d={`M -100 ${fr.H * 0.66} Q ${fr.W * 0.5} ${fr.H * 0.6} ${fr.W + 100} ${fr.H * 0.68} L ${fr.W + 100} ${fr.H + 100} L -100 ${fr.H + 100} Z`} fill="#07080A" />
          <Ticket x={tx} y={ty} w={300} rot={-8 + 6 * tear} lamp={0.9} stamp={0} uid="hdt" font={TITLE} />
          <HandCloseUp t={t} x={to[0]} y={to[1]} from={from} reach={reach} grip={placed ? 0.1 : 0.55} tremble={0} s={s} light={-120} />
        </Svg>
      </Layer>
    </Shot>
  );
};

const TicketShot: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const lamp = lampLevel(t, {flicker: [[DIES - 0.5, DIES]], off: DIES, seed: 19});
  const stamp = ae.ease(t, Q.sekali - 0.05, Q.sekali + 0.25);
  return (
    <Shot t={t} from={S.ticket[0]} to={S.ticket[1]} fadeIn={0.4} fadeOut={1.0} seed={15} float={2}
      keys={[[S.ticket[0], 0, 0, 1.0], [Q.sekali, 0, 30, 1.12], [CARD, 0, 40, 1.22]]}>
      <CloseBackdrop t={t} tone="warm" warm={0.6 * Math.min(1, lamp)} uid="tk" bokeh={0.4 * lamp} />
      <Layer z={1}>
        <Svg>
          <rect x={-200} y={-200} width={fr.W + 400} height={fr.H + 400} fill="#07080A" opacity={0.55} />
          <Glow x={fr.W * 0.5} y={fr.H * 0.2} r={fr.W} a={0.3 * lamp} uid="tkg" />
          <Ticket x={fr.W * 0.1} y={fr.H * 0.42} w={fr.W * 0.76} rot={-4} lamp={Math.max(0.12, lamp)} stamp={stamp} uid="tkt" font={TITLE} />
        </Svg>
      </Layer>
    </Shot>
  );
};

// ===================================================================================================== mix + episode
const sound = project as {musicFile?: string | null; musicVolume?: number; musicAutomation?: Array<{frame: number; volume: number}>};
const musicGain = (frame: number): number => {
  const base = sound.musicVolume ?? 0.24;
  const pts = sound.musicAutomation ?? [];
  if (pts.length === 0) return base;
  if (frame <= pts[0].frame) return pts[0].volume;
  if (frame >= pts[pts.length - 1].frame) return pts[pts.length - 1].volume;
  let lo = 1, hi = pts.length - 1;
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (pts[mid].frame >= frame) hi = mid; else lo = mid + 1; }
  const a = pts[lo - 1], b = pts[lo];
  return a.volume + (b.volume - a.volume) * cl((frame - a.frame) / Math.max(1, b.frame - a.frame));
};

const Picture: React.FC<{t: number}> = ({t}) => (
  <>
    <Hook t={t} /><Door t={t} /><Cabin t={t} /><Aisle t={t} /><Walk t={t} /><Kenek t={t} />
    <CloseUp t={t} span={S.cuKenek} who="kenek" /><CloseUp t={t} span={S.cuHero} who="hero" />
    <Leave t={t} /><Sit t={t} /><Shift t={t} /><Glass t={t} /><Turn t={t} /><Hand t={t} /><TicketShot t={t} />
  </>
);

export const Main: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / 60;
  const ready = useSenyapFonts();
  return (
    <AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
      <FontFaces />
      <StyleFonts />
      <SenyapFonts />
      {ready && (
        <>
          <Picture t={t} />
          <Vignette />
          <Grain t={t} a={0.055} />
          <SeriesHeader t={t} title="Halte Terakhir" part={2} of={3} inAt={0.2} outAt={CARD - 0.8} fiksi={t < 6} />
          <SenyapCaption t={t} pages={PAGES} dialog={DIALOG} y={1590} hidden={[[Q.bagian - 0.2, 999]]} />
          <Bersambung t={t} at={CARD} next="Bagian 3 · Tujuan Terakhir" />
        </>
      )}
      <SfxTrack />
      {sound.musicFile && <Audio src={staticFile(sound.musicFile)} volume={musicGain} />}
      {project.voiceoverFile && <Audio src={staticFile(project.voiceoverFile)} />}
    </AbsoluteFill>
  );
};
