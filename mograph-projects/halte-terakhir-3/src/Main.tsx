// "Halte Terakhir" · Bagian 3 dari 3 (tamat) — SENYAP. Original fiction, ending the series: the bus drives through the
// mist; at every stop one passenger gets off and that shelter's lamp dies — one, two, three, the last. Only Raka and the
// conductor remain; the bell does nothing ("Not yet. One more stop."). The mist thickens, the city lights are gone. The
// bus stops at the shelter where he boarded. Pak Darman is there with his broom: "I told you, son. Wait for morning." He
// hands Raka the broom ("Now it's your turn to keep watch"); its handle is still warm. Dawn; Pak Darman walks into the
// mist and is gone. Ever since that night, the keeper of the shelter at the edge of town has been young.
import React from 'react';
import {AbsoluteFill, Audio, staticFile, useCurrentFrame} from 'remotion';
import project from './project.json';
import {SfxTrack} from './components/SfxTrack';
import {FontFaces} from './Fonts';
import {at, endOf, words} from './lib/words';
import {pagesFor, StyleFonts, useFrame} from './styles/shared';
import {ae, lerp} from './styles/motion';
import {
  Bersambung, cl, Glow, Grain, lampLevel, Layer, MistBand, SEN, SenyapCaption, SenyapFonts, SeriesHeader, Shot, Svg,
  useSenyapFonts, Vignette,
} from './styles/senyap/kit';
import {HandCloseUp, SENYAP_CAST, Siluet, SiluetLook} from './styles/senyap/figure';
import {CloseBackdrop, RoadSet} from './styles/senyap/sets';
import {Broom, HalteBus, halteLayout, HalteSet} from './halte';
import {BusAisle, Passenger, proj, sAt} from './aisle';

// ---------- CAST ----------
const CAST = {
  hero: SENYAP_CAST.raka,
  guard: {...SENYAP_CAST.darsa, name: 'Pak Darman'} as SiluetLook,
  kenek: {...SENYAP_CAST.kenek, name: 'Kenek', build: 1.05} as SiluetLook,
  riders: [SENYAP_CAST.ibu, SENYAP_CAST.bapak, SENYAP_CAST.nenek, SENYAP_CAST.sekar] as SiluetLook[],
};
const RIDERS = [{hair: 'short'}, null, {hair: 'hijab'}, null, {hair: 'bun'}, null] as const;

// ---------- words → cues ----------
const Q = {
  kata: at('Kata Pak'), terakhir0: endOf('halte terakhir'),
  bus: at('Bus itu melaju'), setiap: at('Di setiap'), turun: at('penumpang turun'), pintu: at('pintu tertutup'), padam: at('padam'),
  satu: at('Satu', 1), dua: at('Dua'), tiga: at('Tiga'), akhir: at('Penumpang terakhir'), sampai: at('Sampai bus'), kosong: at('kosong'), tinggal: at('Tinggal Raka'),
  berdiri: at('Raka berdiri'), bel: at('menekan bel'), bergerak: endOf('tidak bergerak'),
  belum: at('Belum Mas'), lagiEnd: endOf('satu lagi'),
  luar: at('Di luar'), lampuKota: at('Lampu kota'),
  berhenti: at('Bus berhenti'), terbuka: at('terbuka pelan'),
  mengenal: at('Raka mengenal'), bangku: at('Bangkunya'), lampunya: at('Lampunya'),
  ini: at('Ini halte'), darman: at('Pak Darman berdiri'), sapu: at('memegang sapu'),
  sudah: at('Sudah kubilang'), pagiEnd: endOf('Tunggu pagi'),
  serah: at('Ia menyerahkan'), rakaEnd: endOf('pada Raka'),
  sekarang: at('Sekarang giliranmu'), jagaEnd: endOf('yang menjaga'),
  genggam: at('Raka menggenggam'), hangat: at('hangat'),
  langit: at('Langit mulai'), berjalan: at('berjalan pelan'), hilang: at('hilang di'),
  sejak: at('Sejak malam'), muda: at('masih muda'), end: endOf('masih muda'), tamat: at('Tamat'),
};
const CARD = Q.end + 0.6;
const PAGES = pagesFor(words, 5, 30);
const DIALOG = [
  {from: Q.belum - 0.2, to: Q.lagiEnd + 0.4, who: 'Kenek'},
  {from: Q.sudah - 0.2, to: Q.pagiEnd + 0.4, who: 'Pak Darman'},
  {from: Q.sekarang - 0.2, to: Q.jagaEnd + 0.4, who: 'Pak Darman'},
];
const talk = (t: number, a: number, b: number) => {
  const w = words.find((x) => x.start >= a - 0.05 && x.end <= b + 0.05 && t >= x.start && t <= x.end);
  return w ? 0.32 * Math.sin((Math.PI * (t - w.start)) / Math.max(0.08, w.end - w.start)) : 0;
};

// ---------- shot spans ----------
const S = {
  hook: [0, Q.bus - 0.3], drive: [Q.bus - 0.55, Q.setiap - 0.3], stop: [Q.setiap - 0.55, Q.satu - 0.3],
  count: [Q.satu - 0.55, Q.sampai - 0.3], empty: [Q.sampai - 0.55, Q.berdiri - 0.3],
  bel: [Q.berdiri - 0.55, Q.belum - 0.4], cuKenek: [Q.belum - 0.6, Q.luar - 0.3], fog: [Q.luar - 0.55, Q.berhenti - 0.3],
  arrive: [Q.berhenti - 0.55, Q.mengenal - 0.3], know: [Q.mengenal - 0.55, Q.ini - 0.3], meet: [Q.ini - 0.55, Q.sudah - 0.4],
  cu1: [Q.sudah - 0.6, Q.serah - 0.3], give: [Q.serah - 0.55, Q.sekarang - 0.4], cu2: [Q.sekarang - 0.6, Q.genggam - 0.3],
  grip: [Q.genggam - 0.55, Q.langit - 0.3], dawn: [Q.langit - 0.55, Q.sejak - 0.3], last: [Q.sejak - 0.55, CARD + 0.75],
} as const;

const L = halteLayout();
const PS = 0.6;
const BUS_S = 0.75;
const BUS_STOP = 640 - 328 * BUS_S;
const DOOR_X = BUS_STOP + 328 * BUS_S;

/** a keeper sweeping (side view, facing −x) with the broom */
const Sweeper: React.FC<{t: number; x: number; look: SiluetLook; uid: string; sweep?: number; lamp?: number; opacity?: number}> = ({t, x, look, uid, sweep = 1, lamp = 1, opacity = 1}) => {
  const s = PS;
  const sw = sweep * Math.sin(t * 2.6) * 34;
  return (
    <g opacity={opacity}>
      <Broom hand={[x - (64 + sw * 0.3) * s, L.walk - 175 * s]} foot={[x - (150 + sw) * s, L.walk]} s={s} />
      <Siluet look={look} pose={{lean: 16, tilt: 14, turn: 1, hands: {L: [44 + sw * 0.3, 150], R: [70 + sw * 0.3, 196]}}} t={t} x={x} y={L.walk} s={s} flip uid={uid}
        rim={{dx: 2, dy: -3, a: 0.45 * lamp}} />
    </g>
  );
};
/** standing, broom held upright at his side */
const Holder: React.FC<{t: number; x: number; look: SiluetLook; uid: string; flip?: boolean; turn?: number; mouth?: number; broom?: boolean; opacity?: number; tilt?: number; walk?: number}> = ({
  t, x, look, uid, flip = true, turn = 1, mouth = 0, broom = true, opacity = 1, tilt = 6, walk,
}) => {
  const s = PS;
  const dir = flip ? -1 : 1;
  const hx = x + dir * 34 * s;
  return (
    <g opacity={opacity}>
      {broom && <Broom hand={[hx, L.walk - 300 * s]} foot={[hx + dir * 6 * s, L.walk]} s={s} />}
      <Siluet look={look} pose={walk !== undefined ? {base: 'walk', phase: walk} : {turn, tilt, mouth, hands: {L: [-16, 210], R: broom ? [34, 120] : [16, 210]}}} t={t} x={x} y={L.walk} s={s} flip={flip} uid={uid}
        rim={{dx: 2, dy: -3, a: 0.5}} />
    </g>
  );
};

// ===================================================================================================== 1 · the rule
const Hook: React.FC<{t: number}> = ({t}) => {
  const lamp = lampLevel(t, {flicker: [[0.2, 0.7]], seed: 3});
  const tube = lampLevel(t, {seed: 5, hum: 0.04});
  return (
    <Shot t={t} from={S.hook[0]} to={S.hook[1]} fadeIn={0} fadeOut={0.5} seed={1}
      keys={[[0, 140, 260, 1.45], [S.hook[1], 140, 230, 1.3]]}>
      <HalteSet t={t} lamp={lamp} tubes={[tube, 0]} mist={1.6} uid="hk">
        <Holder t={t} x={860} look={CAST.guard} uid="hkg" turn={lerp(1, 0, ae.ease(t, Q.terakhir0 - 1.2, Q.terakhir0))} />
      </HalteSet>
    </Shot>
  );
};

// ===================================================================================================== 2 · stops in the mist
const Drive: React.FC<{t: number}> = ({t}) => {
  const u = lerp(0.1, 0.6, ae.ease(t, S.drive[0], S.drive[1] + 0.6));
  return (
    <Shot t={t} from={S.drive[0]} to={S.drive[1]} fadeIn={0.45} fadeOut={0.35} seed={2}
      keys={[[S.drive[0], -120, 220, 1.25], [S.drive[1], 80, 200, 1.35]]}>
      <RoadSet t={t} busU={u} cabin={0.5} riders={[...RIDERS]} mist={2.2} city={0.5} uid="dv" />
    </Shot>
  );
};

/** a strange little shelter: one passenger steps off, the door shuts, its lamp dies */
const Stop: React.FC<{t: number}> = ({t}) => {
  const k = ae.ease(t, Q.turun - 0.4, Q.pintu - 0.2);
  const door = ae.ease(t, S.stop[0], S.stop[0] + 0.5) * (1 - ae.ease(t, Q.pintu, Q.pintu + 0.5));
  const bus: HalteBus = {x: BUS_STOP, s: BUS_S, cabin: 0.45, door, dist: 0, riders: [...RIDERS]};
  const tube = lampLevel(t, {flicker: [[Q.padam - 0.5, Q.padam]], off: Q.padam + 0.1, seed: 9});
  const x = lerp(DOOR_X, 860, k);
  return (
    <Shot t={t} from={S.stop[0]} to={S.stop[1]} fadeIn={0.4} fadeOut={0.35} seed={3}
      keys={[[S.stop[0], 40, 280, 1.3], [S.stop[1], 100, 320, 1.48]]}>
      <HalteSet t={t} lamp={0} tubes={[tube, 0]} mist={2.4} gudang={0} bus={bus} uid="sp">
        {k > 0.01 && <Siluet look={CAST.riders[0]} pose={k < 0.99 ? {base: 'walk', phase: x / (230 * PS)} : {view: 'front', turn: 0, tilt: 10}} t={t} x={x} y={L.walk} s={PS} uid="sps"
          opacity={1 - ae.ease(t, Q.padam, Q.padam + 0.6)} rim={{dx: 0, dy: -3, a: 0.5 * tube}} />}
      </HalteSet>
    </Shot>
  );
};

// four passengers left, then one by one they are gone (forward view from the back row)
const FOUR: Passenger[] = [
  {row: 3, seat: 3, look: CAST.riders[1]}, {row: 2, seat: 0, look: CAST.riders[2]}, {row: 1, seat: 2, look: CAST.riders[3]}, {row: 0, seat: 1, look: CAST.riders[0]},
];
const goneAt = () => [Q.satu, Q.dua, Q.tiga, Q.akhir + 0.6];
const Count: React.FC<{t: number}> = ({t}) => {
  const g = goneAt();
  const ps = FOUR.filter((_, i) => t < g[i] + 0.35);
  const cabin = 0.45 * lampLevel(t, {flicker: [[Q.satu - 0.1, Q.satu + 0.3], [Q.dua - 0.1, Q.dua + 0.3], [Q.tiga - 0.1, Q.tiga + 0.3]], seed: 11});
  return (
    <Shot t={t} from={S.count[0]} to={S.count[1]} fadeIn={0.4} fadeOut={0.35} seed={4} float={2}
      keys={[[S.count[0], 0, -30, 1.15], [S.count[1], 0, -40, 1.32]]}>
      <BusAisle t={t} cabin={cabin} facing={false} passengers={ps} speed={3.2} endView="front" uid="ct" />
    </Shot>
  );
};

/** empty bus, looking back: only the conductor stands at the end */
const Empty: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const d = 9.6;
  const [x, y] = proj(fr.W, 0.05, 0, d);
  return (
    <Shot t={t} from={S.empty[0]} to={S.empty[1]} fadeIn={0.4} fadeOut={0.35} seed={5} float={2}
      keys={[[S.empty[0], 0, -10, 1.05], [Q.tinggal, 0, -20, 1.25], [S.empty[1], 0, -40, 2.0]]}>
      <BusAisle t={t} cabin={0.4} facing passengers={[]} speed={3.2} uid="em"
        inAisle={[[d, <Siluet key="k" look={CAST.kenek} pose={{view: 'front', turn: 0, tilt: 6}} t={t} x={x} y={y} s={sAt(d)} uid="emk" rim={{dx: 0, dy: -3, a: 0.5}} opacity={ae.ease(t, Q.kosong, Q.tinggal + 0.6)} />]]} />
    </Shot>
  );
};

/** Raka stands and presses the bell — a small red light that does nothing */
const Bel: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const s = 2.6;
  const reach = ae.ease(t, Q.bel - 0.2, Q.bel + 0.3);
  const press = Q.bel + 0.35;
  const bell = t > press ? 0.5 + 0.5 * Math.sign(Math.sin((t - press) * 14)) : 0;
  const bx = fr.W * 0.72, by = fr.H * 0.2;
  return (
    <Shot t={t} from={S.bel[0]} to={S.bel[1]} fadeIn={0.35} fadeOut={0.3} seed={6}
      keys={[[S.bel[0], 0, 0, 1.0], [S.bel[1], 10, -20, 1.08]]}>
      <CloseBackdrop t={t} tone="cold" warm={0.4} uid="bl" />
      <Layer z={1}>
        <Svg>
          <rect x={bx - 26} y={by - 18} width={52} height={36} rx={8} fill="#0B0E13" />
          <circle cx={bx} cy={by} r={9} fill={SEN.red} opacity={0.3 + 0.7 * bell * (t < Q.bergerak + 0.4 ? 1 : 0)} />
          <Glow x={bx} y={by} r={90} color={SEN.red} a={0.5 * bell * (t < Q.bergerak + 0.4 ? 1 : 0)} uid="blg" />
          <Siluet look={CAST.hero} pose={{turn: 1, tilt: lerp(-14, 4, ae.ease(t, Q.bergerak - 0.6, Q.bergerak)), shrug: 0.4, hands: {R: [lerp(30, (bx - fr.W * 0.4) / s - 40, reach), lerp(200, (by - fr.H * 0.4 - 0) / s - 40, reach)]}}} t={t}
            x={fr.W * 0.4} y={fr.H * 0.4 + 433 * s} s={s} uid="blh" rim={{dx: -3, dy: -4, a: 0.85}} breath={1.6} />
        </Svg>
      </Layer>
    </Shot>
  );
};

const CloseUp: React.FC<{t: number; span: readonly [number, number]; who: 'guard' | 'kenek'; mouthSpan: [number, number]; tone?: 'warm' | 'cold'}> = ({t, span, who, mouthSpan, tone = 'warm'}) => {
  const fr = useFrame();
  const s = 2.7;
  const look = who === 'guard' ? CAST.guard : CAST.kenek;
  return (
    <Shot t={t} from={span[0]} to={span[1]} fadeIn={0.3} fadeOut={0.3} seed={who === 'guard' ? 7 : 8}
      keys={[[span[0], 0, 0, 1], [span[1], -14, -10, 1.07]]}>
      <CloseBackdrop t={t} tone={tone} warm={0.5} uid={`cu${span[0].toFixed(0)}`} />
      <Layer z={1}>
        <Svg>
          <Siluet look={look} pose={{turn: 1, tilt: 6, mouth: talk(t, mouthSpan[0], mouthSpan[1])}} t={t} x={fr.W * 0.6} y={fr.H * 0.4 + 433 * s * (look.height ?? 1)} s={s} flip
            uid={`cuf${span[0].toFixed(0)}`} rim={{dx: 3, dy: -4, a: 0.9}} breath={0.8} />
        </Svg>
      </Layer>
    </Shot>
  );
};

/** thick mist, no city lights; the bus alone on the road */
const Fog: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const city = 1 - ae.ease(t, Q.lampuKota, Q.lampuKota + 1.2);
  const u = lerp(0.35, 0.7, ae.ease(t, S.fog[0], S.fog[1]));
  return (
    <Shot t={t} from={S.fog[0]} to={S.fog[1]} fadeIn={0.45} fadeOut={0.35} seed={9}
      keys={[[S.fog[0], 0, 160, 1.2], [S.fog[1], 60, 180, 1.32]]}>
      <RoadSet t={t} busU={u} cabin={0.45} riders={[null, null, null, null, null, null]} mist={2.8} city={city} uid="fg" />
      <Layer z={0.9}>
        <MistBand t={t} y={fr.H * 0.55} h={700} opacity={0.22 * ae.ease(t, Q.luar, Q.luar + 1.5)} speed={12} seed={4} />
      </Layer>
    </Shot>
  );
};

// ===================================================================================================== 3 · back at the shelter
const Arrive: React.FC<{t: number}> = ({t}) => {
  const k = ae.out(t, S.arrive[0], Q.berhenti + 0.9);
  const bx = lerp(-900, BUS_STOP, k);
  const door = ae.ease(t, Q.terbuka, Q.terbuka + 0.9);
  const tube = lampLevel(t, {seed: 13, hum: 0.05});
  const bus: HalteBus = {x: bx, s: BUS_S, cabin: 0.4, door, dist: bx, riders: [null, null, null, null, null, null]};
  return (
    <Shot t={t} from={S.arrive[0]} to={S.arrive[1]} fadeIn={0.4} fadeOut={0.35} seed={10}
      keys={[[S.arrive[0], -40, 260, 1.22], [S.arrive[1], 40, 300, 1.4]]}>
      <HalteSet t={t} tubes={[tube, 0]} mist={2} bus={bus} uid="ar">
        <Holder t={t} x={870} look={CAST.guard} uid="arg" turn={1} />
      </HalteSet>
    </Shot>
  );
};

/** he knows this place: the bench, the lamp */
const Know: React.FC<{t: number}> = ({t}) => {
  const tube = lampLevel(t, {flicker: [[Q.lampunya - 0.05, Q.lampunya + 0.4]], seed: 15, hum: 0.05});
  const bus: HalteBus = {x: BUS_STOP, s: BUS_S, cabin: 0.4, door: 1, dist: 0, riders: [null, null, null, null, null, null]};
  return (
    <Shot t={t} from={S.know[0]} to={S.know[1]} fadeIn={0.35} fadeOut={0.35} seed={11}
      keys={[[S.know[0], 60, 340, 1.5], [Q.bangku, 60, 420, 1.9], [Q.lampunya, -40, 180, 2.3], [S.know[1], -40, 170, 2.4]]}>
      <HalteSet t={t} tubes={[tube, 0]} mist={1.8} bus={bus} uid="kn" />
    </Shot>
  );
};

const Meet: React.FC<{t: number}> = ({t}) => {
  const tube = lampLevel(t, {seed: 17, hum: 0.05});
  const step = ae.ease(t, S.meet[0], Q.darman - 0.2);
  const bus: HalteBus = {x: BUS_STOP, s: BUS_S, cabin: 0.4, door: 1, dist: 0, riders: [null, null, null, null, null, null]};
  const hx = lerp(DOOR_X, 660, step);
  return (
    <Shot t={t} from={S.meet[0]} to={S.meet[1]} fadeIn={0.4} fadeOut={0.35} seed={12}
      keys={[[S.meet[0], 120, 330, 1.5], [S.meet[1], 160, 360, 1.7]]}>
      <HalteSet t={t} tubes={[tube, 0]} mist={1.8} bus={bus} uid="mt">
        <Siluet look={CAST.hero} pose={step < 0.99 ? {base: 'walk', phase: hx / (230 * PS)} : {turn: 1, tilt: 2, shrug: 0.3}} t={t} x={hx} y={L.walk} s={PS} uid="mth" rim={{dx: -2, dy: -3, a: 0.8}} />
        <Holder t={t} x={870} look={CAST.guard} uid="mtg" turn={lerp(0, 1, ae.ease(t, Q.darman, Q.darman + 0.7))} />
      </HalteSet>
    </Shot>
  );
};

/** the broom passes from the old keeper to Raka */
const Give: React.FC<{t: number}> = ({t}) => {
  const tube = lampLevel(t, {seed: 19, hum: 0.05});
  const k = ae.ease(t, Q.serah, Q.rakaEnd);
  const gx = 830, hx = 700;
  const bxh = lerp(gx - 20, hx + 40, k);
  const bus: HalteBus = {x: BUS_STOP, s: BUS_S, cabin: 0.4, door: 1, dist: 0, riders: [null, null, null, null, null, null]};
  return (
    <Shot t={t} from={S.give[0]} to={S.give[1]} fadeIn={0.35} fadeOut={0.35} seed={13}
      keys={[[S.give[0], 230, 420, 2.0], [S.give[1], 230, 440, 2.15]]}>
      <HalteSet t={t} tubes={[tube, 0]} mist={1.8} bus={bus} uid="gv">
        <Broom hand={[bxh, L.walk - 230 * PS]} foot={[bxh + 8, L.walk]} s={PS} />
        <Siluet look={CAST.guard} pose={{turn: 1, tilt: 10, hands: {L: [-16, 210], R: [lerp(30, 70, k), 140]}}} t={t} x={gx} y={L.walk} s={PS} flip uid="gvg" rim={{dx: 2, dy: -3, a: 0.5 * tube}} />
        <Siluet look={CAST.hero} pose={{turn: 1, tilt: 4, hands: {L: [16, 210], R: [lerp(20, 60, k), lerp(200, 140, k)]}}} t={t} x={hx} y={L.walk} s={PS} uid="gvh" rim={{dx: -2, dy: -3, a: 0.7 * tube}} />
      </HalteSet>
    </Shot>
  );
};

/** close: his hand closes around the broom handle — still warm */
const Grip: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const g = ae.ease(t, Q.genggam + 0.2, Q.genggam + 0.9);
  const warm = ae.ease(t, Q.hangat - 0.2, Q.hangat + 0.6);
  const sx = fr.W * 0.56;
  return (
    <Shot t={t} from={S.grip[0]} to={S.grip[1]} fadeIn={0.35} fadeOut={0.35} seed={14}
      keys={[[S.grip[0], 0, 0, 1.0], [S.grip[1], 0, -20, 1.1]]}>
      <CloseBackdrop t={t} tone="warm" warm={0.5 + 0.3 * warm} uid="gp" bokeh={0.6} />
      <Layer z={1}>
        <Svg>
          <Glow x={sx} y={fr.H * 0.5} r={420} a={0.25 * warm} uid="gpw" />
          <rect x={sx - 14} y={-100} width={28} height={fr.H + 200} rx={10} fill="#0A0806" />
          <rect x={sx - 14} y={-100} width={5} height={fr.H + 200} fill={SEN.warm} opacity={0.35 + 0.35 * warm} />
          <HandCloseUp t={t} x={sx - 70} y={fr.H * 0.5} from={[-160, fr.H * 0.78]} reach={ae.ease(t, S.grip[0], Q.genggam + 0.3)} grip={g} tremble={0.4} s={2.2} light={-40} />
        </Svg>
      </Layer>
    </Shot>
  );
};

/** dawn: Pak Darman walks into the mist and is gone */
const Dawn: React.FC<{t: number}> = ({t}) => {
  const dawn = ae.ease(t, Q.langit - 0.2, Q.langit + 2.5);
  const walk = ae.ease(t, Q.berjalan - 0.2, Q.hilang + 1.0);
  const gone = 1 - ae.ease(t, Q.hilang, Q.hilang + 0.9);
  const gx = lerp(870, 1180, walk);
  return (
    <Shot t={t} from={S.dawn[0]} to={S.dawn[1]} fadeIn={0.45} fadeOut={0.4} seed={15}
      keys={[[S.dawn[0], 80, 200, 1.22], [S.dawn[1], 160, 220, 1.3]]}>
      <HalteSet t={t} lamp={1 - dawn} tubes={[1 - dawn, 0]} mist={2.4} dawn={dawn} uid="dw">
        <Holder t={t} x={640} look={CAST.hero} uid="dwh" flip={false} turn={1} tilt={4} />
        <Holder t={t} x={gx} look={CAST.guard} uid="dwg" flip={false} broom={false} walk={walk > 0.01 && walk < 0.99 ? gx / (230 * PS) : undefined} opacity={gone} />
      </HalteSet>
    </Shot>
  );
};

/** ever since that night: a young keeper sweeps the shelter */
const Last: React.FC<{t: number}> = ({t}) => {
  const tube = lampLevel(t, {seed: 21, hum: 0.04});
  const lamp = lampLevel(t, {flicker: [[Q.muda - 0.1, Q.muda + 0.4]], seed: 23});
  return (
    <Shot t={t} from={S.last[0]} to={S.last[1]} fadeIn={0.5} fadeOut={1.0} seed={16}
      keys={[[S.last[0], 60, 150, 1.2], [CARD, 120, 230, 1.34]]}>
      <HalteSet t={t} lamp={lamp} tubes={[tube, 0]} uid="ls">
        <Sweeper t={t} x={860} look={CAST.hero} uid="lsh" lamp={tube} />
      </HalteSet>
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
    <Hook t={t} /><Drive t={t} /><Stop t={t} /><Count t={t} /><Empty t={t} /><Bel t={t} />
    <CloseUp t={t} span={S.cuKenek} who="kenek" mouthSpan={[Q.belum, Q.lagiEnd]} tone="cold" />
    <Fog t={t} /><Arrive t={t} /><Know t={t} /><Meet t={t} />
    <CloseUp t={t} span={S.cu1} who="guard" mouthSpan={[Q.sudah, Q.pagiEnd]} />
    <Give t={t} />
    <CloseUp t={t} span={S.cu2} who="guard" mouthSpan={[Q.sekarang, Q.jagaEnd]} />
    <Grip t={t} /><Dawn t={t} /><Last t={t} />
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
          <SeriesHeader t={t} title="Halte Terakhir" part={3} of={3} inAt={0.2} outAt={CARD - 0.8} fiksi={t < 6} />
          <SenyapCaption t={t} pages={PAGES} dialog={DIALOG} y={1590} hidden={[[Q.tamat - 0.3, 999]]} />
          <Bersambung t={t} at={CARD} word="Tamat" next="Halte Terakhir · 3 Bagian" />
        </>
      )}
      <SfxTrack />
      {sound.musicFile && <Audio src={staticFile(sound.musicFile)} volume={musicGain} />}
      {project.voiceoverFile && <Audio src={staticFile(project.voiceoverFile)} />}
    </AbsoluteFill>
  );
};
