// "Halte Terakhir" · Bagian 1 dari 3 — SENYAP. Original fiction: Raka misses the 23.00 bus after overtime at a warehouse
// on the edge of town; old Pak Darman, who sweeps the shelter every night, tells him not to take the midnight bus.
// The shelter's tube dies, one headlight comes out of the mist, the bus stops, its door opens by itself; every seat is
// taken by passengers who neither move nor breathe. Raka turns to ask Pak Darman — the bench is empty. He climbs in,
// and in the bus window the shelter's reflection shows Pak Darman still there… and Raka himself, sitting beside him.
import React from 'react';
import {AbsoluteFill, Audio, staticFile, useCurrentFrame} from 'remotion';
import project from './project.json';
import {SfxTrack} from './components/SfxTrack';
import {FontFaces} from './Fonts';
import {at, endOf, words} from './lib/words';
import {pagesFor, StyleFonts, useFrame} from './styles/shared';
import {ae, lerp} from './styles/motion';
import {
  Bersambung, cl, eyesLevel, Glow, Grain, lampLevel, Layer, MistBand, SEN, SenyapCaption, SenyapFonts, SeriesHeader, Shot, Sky, Svg, TimeMark,
  useSenyapFonts, Vignette,
} from './styles/senyap/kit';
import {headLift, SENYAP_CAST, Siluet, SiluetLook} from './styles/senyap/figure';
import {BusInterior, busSeatAt, CloseBackdrop, GlassShot, RoadSet, roadAt, Rider} from './styles/senyap/sets';
import {Broom, HalteBus, HalteReflection, halteLayout, HalteSet} from './halte';

// ---------- CAST (swap a character here) ----------
const CAST = {
  hero: SENYAP_CAST.raka,
  guard: {...SENYAP_CAST.darsa, name: 'Pak Darman'} as SiluetLook,
  riders: [SENYAP_CAST.bapak, SENYAP_CAST.ibu, SENYAP_CAST.nenek] as SiluetLook[],
};
const RIDERS: Rider[] = [{hair: 'short'}, {hair: 'hijab'}, {hair: 'peci'}, {hair: 'long'}, {hair: 'bun'}, {hair: 'cap'}];

// ---------- words → cues ----------
const Q = {
  naik0: endOf('ikut naik'), raka0: at('Raka baru'), gudang: at('gudang'),
  malam: at('Malam itu'), tertinggal: at('tertinggal'), sebelas: endOf('jam sebelas'),
  diHalte: at('Di halte'), darman: at('Pak Darman'), menyapu: at('menyapu'),
  tunggu: at('Tunggu pagi'), dialogEnd: endOf('dua belas', 1),
  senyum: at('Raka cuma'), senyumEnd: endOf('tersenyum'),
  kabut: at('Kabut turun'), layang: endOf('jalan layang'),
  lampu: at('Lampu halte'), berkedip: at('berkedip'), padam: at('padam'), padamEnd: endOf('padam satu'),
  dari: at('Dari kejauhan'), mesin: at('mesin bus'),
  satuLampu: at('Satu lampu'), muncul: at('muncul'),
  bus: at('Bus itu'), berhenti: at('berhenti'), depanRaka: endOf('depan Raka'), pintu: at('Pintunya'), sendiri0: endOf('terbuka sendiri'),
  dalam: at('Di dalam'), penuh: endOf('kursinya penuh'), semua: at('Semua penumpang'), menghadap: at('menghadap'),
  tidak1: at('Tidak ada yang bergerak'), napas: at('bernapas'),
  menoleh: at('Raka menoleh'), bertanya: at('bertanya'),
  tapi: at('Tapi bangku'), kosong: at('kosong'),
  melangkah: at('Raka melangkah'), satu: at('Satu anak'), dua: at('dua', 2), duaEnd: endOf('dua', 2),
  kaca: at('Di kaca'), pantulan: at('pantulan'), belakang: endOf('belakangnya'),
  masih: at('Pak Darman masih'), duduk: at('duduk Raka'), end: endOf('Raka sendiri'),
  bagian: at('Bagian dua'),
};
const CARD = Q.end + 0.55;
const EYES = Q.end - 0.15;
const DIES = Q.end + 0.35;
const PAGES = pagesFor(words, 5, 30);
const DIALOG = [{from: Q.tunggu - 0.2, to: Q.dialogEnd + 0.4, who: 'Pak Darman'}];
const talk = (t: number, a: number, b: number) => {
  const w = words.find((x) => x.start >= a - 0.05 && x.end <= b + 0.05 && t >= x.start && t <= x.end);
  return w ? 0.32 * Math.sin((Math.PI * (t - w.start)) / Math.max(0.08, w.end - w.start)) : 0;
};

// ---------- shot spans ----------
const S = {
  hook: [0, Q.raka0 - 0.3], gudang: [Q.raka0 - 0.6, Q.malam - 0.3], lewat: [Q.malam - 0.6, Q.diHalte - 0.3],
  bench: [Q.diHalte - 0.6, Q.tunggu - 0.3], cuGuard: [Q.tunggu - 0.55, Q.senyum - 0.2], cuHero: [Q.senyum - 0.35, Q.kabut - 0.3],
  kabut: [Q.kabut - 0.6, Q.lampu - 0.3], lampu: [Q.lampu - 0.55, Q.dari - 0.3], jauh: [Q.dari - 0.55, Q.satuLampu - 0.3],
  head: [Q.satuLampu - 0.5, Q.bus - 0.3], stop: [Q.bus - 0.55, Q.dalam - 0.3], inside: [Q.dalam - 0.55, Q.menoleh - 0.3],
  turn: [Q.menoleh - 0.5, Q.tapi - 0.15], empty: [Q.tapi - 0.35, Q.melangkah - 0.3], steps: [Q.melangkah - 0.55, Q.kaca - 0.3],
  glass: [Q.kaca - 0.55, CARD + 0.75],
} as const;

const L = halteLayout();
const PS = 0.6; // people scale at the shelter
const BUS_S = 0.75;
const BUS_STOP = 640 - 328 * BUS_S; // door lands at x ≈ 640
const SIT_L = 500, SIT_R = 690; // Raka / Pak Darman on the bench
const sitPose = (tilt = 6) => ({base: 'sit' as const, view: 'front' as const, turn: 0, tilt, hands: {L: [34, 160] as [number, number], R: [-34, 160] as [number, number]}});
const dist = (t: number) => t * 260;

/** Pak Darman sweeping (side view, facing the bench), with his broom. */
const Sweeper: React.FC<{t: number; x: number; uid: string; sweep?: number; lamp?: number}> = ({t, x, uid, sweep = 1, lamp = 1}) => {
  const s = PS;
  const sw = sweep * Math.sin(t * 2.6) * 34;
  const hand: [number, number] = [x - (64 + sw * 0.3) * s, L.walk - 175 * s];
  const foot: [number, number] = [x - (150 + sw) * s, L.walk];
  return (
    <g>
      <Broom hand={hand} foot={foot} s={s} />
      <Siluet look={CAST.guard} pose={{lean: 16, tilt: 14, turn: 1, hands: {L: [44 + sw * 0.3, 150], R: [70 + sw * 0.3, 196]}}} t={t} x={x} y={L.walk} s={s} flip uid={uid}
        rim={{dx: 2, dy: -3, a: 0.45 * lamp}} />
    </g>
  );
};

// ===================================================================================================== 1 · the rule
const Hook: React.FC<{t: number}> = ({t}) => {
  const lamp = lampLevel(t, {flicker: [[0.15, 0.6]], seed: 3});
  const tube = lampLevel(t, {seed: 5, hum: 0.04});
  return (
    <Shot t={t} from={S.hook[0]} to={S.hook[1]} fadeIn={0} fadeOut={0.5} seed={1}
      keys={[[0, 60, 150, 1.2], [S.hook[1], 120, 230, 1.32]]}>
      <HalteSet t={t} lamp={lamp} tubes={[tube, tube]} uid="hk">
        <Sweeper t={t} x={860} uid="hkg" lamp={tube} />
      </HalteSet>
    </Shot>
  );
};

// ===================================================================================================== 2 · Raka after overtime
const Gudang: React.FC<{t: number}> = ({t}) => {
  const k = cl((t - S.gudang[0]) / (S.gudang[1] - S.gudang[0]));
  const x = lerp(-60, 330, k);
  const lamp = lampLevel(t, {seed: 7});
  const under = Math.max(0, 1 - Math.abs(x - L.lampHead[0]) / 260);
  return (
    <Shot t={t} from={S.gudang[0]} to={S.gudang[1]} fadeIn={0.5} fadeOut={0.35} seed={2}
      keys={[[S.gudang[0], -300, -20, 1.4], [S.gudang[1], -180, 130, 1.45]]}>
      <HalteSet t={t} lamp={lamp} uid="gd">
        <Siluet look={CAST.hero} pose={{base: 'walk', phase: x / (230 * PS), tilt: 6}} t={t} x={x} y={L.walk} s={PS} uid="gdh"
          rim={{dx: -1, dy: -3, a: 0.8 * under * lamp}} cast={{kx: 0.4, ky: 0.2, a: 0.45 * under * lamp}} />
        <Sweeper t={t} x={860} uid="gdg" />
      </HalteSet>
    </Shot>
  );
};

/** The 23.00 bus leaving without him: on the hill road, its tail-light shrinking into the mist. */
const Lewat: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const u = lerp(0.46, 0.98, ae.ease(t, Q.malam - 0.4, Q.diHalte));
  const rk = roadAt(fr.W, fr.H, 0.3).p;
  const run = ae.ease(t, Q.tertinggal - 0.2, Q.sebelas);
  return (
    <Shot t={t} from={S.lewat[0]} to={S.lewat[1]} fadeIn={0.45} fadeOut={0.35} seed={3}
      keys={[[S.lewat[0], -80, 220, 1.12], [S.lewat[1], 60, 200, 1.2]]}>
      <RoadSet t={t} busU={u} cabin={1} riders={[{hair: 'short'}, null, {hair: 'long', tilt: 10}, null, {hair: 'cap'}, null]} uid="lw">
        <Siluet look={CAST.hero} pose={run < 0.99 ? {base: 'walk', phase: t * 1.6, lean: 10} : {turn: 1, tilt: -4, shrug: 0.4}} t={t} x={rk[0] + 140 * run} y={rk[1] + 10} s={0.42} uid="lwh" />
      </RoadSet>
    </Shot>
  );
};

// ===================================================================================================== 3 · the shelter, Pak Darman
const Bench: React.FC<{t: number}> = ({t}) => {
  const arrive = ae.out(t, S.bench[0], Q.darman - 0.2);
  const sitting = t > Q.darman - 0.1;
  const x = lerp(160, SIT_L, arrive);
  const tube = lampLevel(t, {seed: 11, hum: 0.04});
  const sweep = 1 - ae.ease(t, Q.menyapu + 0.6, Q.menyapu + 1.4);
  const gx = lerp(880, SIT_R + 140, ae.ease(t, Q.menyapu + 0.6, Q.tunggu - 0.4));
  return (
    <Shot t={t} from={S.bench[0]} to={S.bench[1]} fadeIn={0.45} fadeOut={0.3} seed={4}
      keys={[[S.bench[0], 40, 320, 1.55], [S.bench[1], 80, 350, 1.72]]}>
      <HalteSet t={t} tubes={[tube, tube]} uid="bn">
        {sitting
          ? <Siluet look={CAST.hero} pose={sitPose(lerp(10, 4, ae.ease(t, Q.darman, Q.darman + 0.8)))} t={t} x={SIT_L} y={L.benchY} s={PS} uid="bnh" rim={{dx: 0, dy: -3, a: 0.6 * tube}} />
          : <Siluet look={CAST.hero} pose={{base: 'walk', phase: x / (230 * PS)}} t={t} x={x} y={L.walk} s={PS} uid="bnw" rim={{dx: 0, dy: -3, a: 0.5 * tube}} />}
        <Sweeper t={t} x={gx} uid="bng" sweep={sweep} lamp={tube} />
      </HalteSet>
    </Shot>
  );
};

const CloseUp: React.FC<{t: number; span: readonly [number, number]; who: 'hero' | 'guard'; turnTo?: number}> = ({t, span, who}) => {
  const fr = useFrame();
  const hero = who === 'hero';
  const s = 2.7;
  const headY = 0.4 * fr.H;
  const x = hero ? fr.W * 0.42 : fr.W * 0.6;
  const look = hero ? CAST.hero : CAST.guard;
  let turn = 1, tilt = hero ? -2 : 8, mouth = 0;
  if (!hero) {
    mouth = talk(t, Q.tunggu, Q.dialogEnd);
    tilt = 8 + 8 * ae.ease(t, at('Jangan naik'), at('Jangan naik') + 0.5);
  } else if (span === S.cuHero) {
    tilt = lerp(-2, 6, ae.ease(t, Q.senyum, Q.senyumEnd)); // a small nod, a smile
  } else {
    turn = lerp(1, -0.8, ae.ease(t, Q.menoleh + 0.1, Q.menoleh + 0.9)); // he turns back toward the bench
    tilt = 2;
  }
  return (
    <Shot t={t} from={span[0]} to={span[1]} fadeIn={0.3} fadeOut={0.3} seed={hero ? 6 : 7}
      keys={[[span[0], 0, 0, 1], [span[1], hero ? 14 : -14, -10, 1.07]]}>
      <CloseBackdrop t={t} tone={hero && span !== S.turn ? 'warm' : 'cold'} warm={hero ? 0.55 : 0.35} uid={hero ? (span === S.turn ? 'cuc' : 'cua') : 'cub'} />
      <Layer z={1}>
        <Svg>
          <Siluet look={look} pose={{turn, tilt, mouth, shrug: span === S.turn ? 0.4 : 0}} t={t} x={x} y={headY + 433 * s * (look.height ?? 1)} s={s} flip={!hero} uid={hero ? 'cuh' : 'cug'}
            rim={{dx: hero ? -3 : 3, dy: -4, a: 0.9}} breath={1.5} />
        </Svg>
      </Layer>
    </Shot>
  );
};

// ===================================================================================================== 4 · mist, the tube dies
const Kabut: React.FC<{t: number}> = ({t}) => {
  const mist = lerp(1, 2.2, ae.ease(t, Q.kabut - 0.3, Q.layang + 0.8));
  const tube = lampLevel(t, {seed: 13, hum: 0.04});
  return (
    <Shot t={t} from={S.kabut[0]} to={S.kabut[1]} fadeIn={0.5} fadeOut={0.35} seed={8}
      keys={[[S.kabut[0], 0, -260, 1.3], [S.kabut[1], 0, 230, 1.15]]}>
      <HalteSet t={t} tubes={[tube, tube]} mist={mist} uid="kb">
        <Siluet look={CAST.hero} pose={sitPose(8)} t={t} x={SIT_L} y={L.benchY} s={PS} uid="kbh" rim={{dx: 0, dy: -3, a: 0.6}} />
        <Siluet look={CAST.guard} pose={sitPose(14)} t={t} x={SIT_R} y={L.benchY} s={PS} uid="kbg" rim={{dx: 0, dy: -3, a: 0.5}} />
      </HalteSet>
    </Shot>
  );
};

const Lampu: React.FC<{t: number}> = ({t}) => {
  const t1 = lampLevel(t, {flicker: [[Q.berkedip - 0.1, Q.padam]], off: Q.padam + 0.15, seed: 21});
  const t0 = lampLevel(t, {flicker: [[Q.berkedip, Q.berkedip + 0.7]], seed: 22, hum: 0.05});
  return (
    <Shot t={t} from={S.lampu[0]} to={S.lampu[1]} fadeIn={0.4} fadeOut={0.35} seed={9}
      keys={[[S.lampu[0], 80, 310, 1.6], [S.lampu[1], 110, 340, 1.76]]}>
      <HalteSet t={t} tubes={[t0, t1]} mist={2} uid="lp">
        <Siluet look={CAST.hero} pose={{...sitPose(4), turn: lerp(0, 0.5, ae.ease(t, Q.berkedip, Q.berkedip + 0.6))}} t={t} x={SIT_L} y={L.benchY} s={PS} uid="lph" rim={{dx: 0, dy: -3, a: 0.6 * t0}} />
        <Siluet look={CAST.guard} pose={sitPose(16)} t={t} x={SIT_R} y={L.benchY} s={PS} uid="lpg" rim={{dx: 0, dy: -3, a: 0.5 * t1}} />
      </HalteSet>
    </Shot>
  );
};

// ===================================================================================================== 5 · the midnight bus
const Jauh: React.FC<{t: number}> = ({t}) => {
  const u = lerp(0.02, 0.2, ae.ease(t, S.jauh[0], S.jauh[1] + 0.5));
  return (
    <Shot t={t} from={S.jauh[0]} to={S.jauh[1]} fadeIn={0.5} fadeOut={0.35} seed={10}
      keys={[[S.jauh[0], -260, 200, 1.35], [S.jauh[1], -200, 220, 1.5]]}>
      <RoadSet t={t} busU={u} cabin={0.45} riders={RIDERS} mist={1.8} city={0.6} uid="jh" />
    </Shot>
  );
};

/** One headlight comes out of the mist, straight at us. */
const Headlight: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const g = ae.ease(t, Q.satuLampu - 0.1, Q.muncul + 0.8);
  const near = ae.ease(t, Q.muncul, S.head[1]);
  return (
    <Shot t={t} from={S.head[0]} to={S.head[1]} fadeIn={0.4} fadeOut={0.25} seed={11} keys={[[S.head[0], 0, 0, 1], [S.head[1], 0, 0, 1.1]]}>
      <Layer z={0}><Sky top={SEN.night0} mid={SEN.night1} low={SEN.night2} horizon={0.6} /></Layer>
      <Layer z={0.4}>
        <Svg>
          <path d={`M ${fr.W * 0.47} ${fr.H * 0.6} L ${fr.W * 0.53} ${fr.H * 0.6} L ${fr.W * 1.4} ${fr.H * 1.1} L ${-fr.W * 0.4} ${fr.H * 1.1} Z`} fill="#0D1218" />
          <path d={`M ${fr.W * 0.5} ${fr.H * 0.6} L ${fr.W * 0.5} ${fr.H * 1.1}`} stroke="#2A3443" strokeWidth={6} strokeDasharray="40 60" />
          <Glow x={fr.W * 0.5} y={fr.H * 0.585} r={lerp(60, 520, g) * (1 + 0.5 * near)} color="#FFF1D0" a={0.75 * g} uid="hlg" core={0.08} />
          <ellipse cx={fr.W * 0.5} cy={fr.H * 0.585} rx={lerp(4, 18, g) * (1 + near)} ry={lerp(3, 12, g) * (1 + near)} fill="#FFFBEF" opacity={g} />
          <ellipse cx={fr.W * 0.5} cy={fr.H * 0.585} rx={fr.W * 0.6 * g} ry={3} fill="#FFF1D0" opacity={0.35 * g} />
        </Svg>
      </Layer>
      <Layer z={0.7}>
        <MistBand t={t} y={fr.H * 0.5} h={600} opacity={0.3} speed={10} seed={3} />
        <MistBand t={t} y={fr.H * 0.66} h={500} opacity={0.32} speed={-14} seed={9} />
        <MistBand t={t} y={fr.H * 0.8} h={500} opacity={0.22} speed={8} seed={12} />
      </Layer>
    </Shot>
  );
};

const Stop: React.FC<{t: number}> = ({t}) => {
  const k = ae.out(t, S.stop[0], Q.depanRaka);
  const busX = lerp(-900, BUS_STOP, k);
  const door = ae.ease(t, Q.pintu + 0.1, Q.sendiri0 + 0.2);
  const t0 = lampLevel(t, {seed: 25, hum: 0.06});
  const stand = ae.ease(t, Q.berhenti, Q.berhenti + 0.6);
  const bus: HalteBus = {x: busX, s: BUS_S, cabin: 0.5, door, riders: RIDERS, dist: busX};
  const hx = lerp(SIT_L, 590, ae.ease(t, Q.berhenti + 0.3, Q.pintu));
  return (
    <Shot t={t} from={S.stop[0]} to={S.stop[1]} fadeIn={0.35} fadeOut={0.35} seed={12}
      keys={[[S.stop[0], -40, 260, 1.22], [Q.depanRaka, 20, 280, 1.3], [S.stop[1], 80, 320, 1.5]]}>
      <HalteSet t={t} tubes={[t0, 0]} mist={1.8} bus={bus} uid="sp">
        <Siluet look={CAST.guard} pose={sitPose(18)} t={t} x={SIT_R} y={L.benchY} s={PS} uid="spg" rim={{dx: 0, dy: -3, a: 0.4 * t0}} />
        {stand < 0.99 && <Siluet look={CAST.hero} pose={sitPose(4)} t={t} x={SIT_L} y={L.benchY} s={PS} uid="sph" opacity={1 - stand} />}
        {stand > 0.01 && <Siluet look={CAST.hero} pose={{view: 'side', turn: -1, tilt: 4, shrug: 0.3}} t={t} x={hx} y={L.walk} s={PS} flip uid="sps" opacity={stand}
          rim={{dx: -2, dy: -3, a: 0.7 * door}} />}
      </HalteSet>
    </Shot>
  );
};

/** Inside: every seat taken, everyone sitting upright facing forward, nobody moving. */
const Inside: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const cabin = 0.55 * lampLevel(t, {flicker: [[Q.napas - 0.2, Q.napas + 0.5]], seed: 31});
  return (
    <Shot t={t} from={S.inside[0]} to={S.inside[1]} fadeIn={0.45} fadeOut={0.35} seed={13} float={2}
      keys={[[S.inside[0], -60, 40, 1.0], [Q.tidak1, 40, 20, 1.08], [S.inside[1], 120, -20, 1.22]]}>
      <BusInterior t={t} cabin={cabin} scenery="hills" speed={0} reflect={0.3} uid="in">
        {CAST.riders.map((look, i) => {
          const [sx, sy] = busSeatAt(fr.W, fr.H, i);
          return <Siluet key={i} look={look} pose={{base: 'sit', view: 'side', turn: 1, tilt: 0, lean: 0, hands: {L: [30, 150], R: [36, 152]}}} t={0} x={sx} y={sy} s={1.0} uid={`inr${i}`} breath={0}
            rim={{dx: 2, dy: -3, a: 0.5 * cabin}} />;
        })}
      </BusInterior>
    </Shot>
  );
};

// ===================================================================================================== 6 · the empty bench, the steps
const Empty: React.FC<{t: number}> = ({t}) => {
  const t0 = lampLevel(t, {flicker: [[Q.kosong - 0.1, Q.kosong + 0.5]], seed: 27, hum: 0.06});
  const bus: HalteBus = {x: BUS_STOP, s: BUS_S, cabin: 0.5, door: 1, riders: RIDERS, dist: BUS_STOP};
  return (
    <Shot t={t} from={S.empty[0]} to={S.empty[1]} fadeIn={0.2} fadeOut={0.35} seed={14}
      keys={[[S.empty[0], 120, 350, 1.85], [S.empty[1], 150, 370, 2.0]]}>
      <HalteSet t={t} tubes={[t0, 0]} mist={2} bus={bus} uid="em">
        <Broom hand={[SIT_R + 40, L.benchY - 150]} foot={[SIT_R + 96, L.walk]} s={PS} />
      </HalteSet>
    </Shot>
  );
};

const Steps: React.FC<{t: number}> = ({t}) => {
  const doorX = BUS_STOP + 328 * BUS_S;
  const k1 = ae.out(t, Q.satu - 0.1, Q.satu + 0.35), k2 = ae.out(t, Q.dua - 0.1, Q.dua + 0.35);
  const walk = ae.ease(t, S.steps[0], Q.satu - 0.15);
  const x = lerp(doorX + 150, doorX + 10, walk);
  const y = L.walk - 34 * k1 - 34 * k2;
  const t0 = lampLevel(t, {seed: 28, hum: 0.06});
  const bus: HalteBus = {x: BUS_STOP, s: BUS_S, cabin: 0.5, door: 1, riders: RIDERS, dist: BUS_STOP};
  return (
    <Shot t={t} from={S.steps[0]} to={S.steps[1]} fadeIn={0.35} fadeOut={0.35} seed={15}
      keys={[[S.steps[0], doorX - 540 + 40, 1500 - 960, 2.2], [S.steps[1], doorX - 540 + 10, 1470 - 960, 2.45]]}>
      <HalteSet t={t} tubes={[t0, 0]} mist={1.6} bus={bus} uid="sx">
        <Siluet look={CAST.hero} pose={walk < 0.99 ? {base: 'walk', phase: x / (230 * PS), view: 'side'} : {view: 'side', turn: -1, tilt: 6, lean: 8}} t={t} x={x} y={y} s={PS} flip uid="sxh"
          rim={{dx: -2, dy: -3, a: 0.9}} />
      </HalteSet>
    </Shot>
  );
};

// ===================================================================================================== 7 · the bus window
const Glass: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const W = fr.W, H = fr.H;
  const tube = lampLevel(t, {flicker: [[DIES - 0.6, DIES]], off: DIES, seed: 33, hum: 0.05});
  const guardQ = ae.ease(t, Q.masih - 0.3, Q.masih + 0.6);
  const meQ = ae.ease(t, Q.duduk - 0.2, Q.duduk + 0.7);
  const eyes = eyesLevel(t, EYES);
  const floorY = H * 0.74;
  const s = 1.25;
  const me = {x: W * 0.42, y: floorY - H * 0.075 + 10};
  const reflection = (
    <HalteReflection W={W} H={H} tube={tube} uid="gr">
      <Glow x={W * 0.62} y={floorY - 420 * s} r={360} a={0.25 * tube} uid="grb1" color="#C9D6E0" />
      <Siluet look={CAST.guard} pose={{view: 'front', turn: 0, tilt: 10, hands: {L: [-16, 210], R: [16, 210]}}} t={t} x={W * 0.64} y={floorY} s={s} uid="grg" opacity={guardQ} />
      {meQ > 0.01 && <Siluet look={CAST.hero} pose={{...sitPose(lerp(16, 0, ae.ease(t, Q.end - 0.6, Q.end))), hands: {L: [34, 160], R: [-34, 160]}}} t={t} x={me.x} y={me.y} s={s} uid="grh"
        solid={1} opacity={meQ} eyes={eyes} />}
    </HalteReflection>
  );
  return (
    <Shot t={t} from={S.glass[0]} to={S.glass[1]} fadeIn={0.45} fadeOut={1.0} seed={16}
      keys={[[S.glass[0], 0, 0, 1.0], [Q.masih, 30, -20, 1.08], [Q.end, -40, -40, 1.2], [CARD, -60, -60, 1.3]]}>
      <GlassShot t={t} lamp={0.4} mirror={0.9} mist={0.4} uid="gl" bars={{x: W * 0.9, y: H * 0.12}} glass={reflection}
        over={meQ > 0.01 ? <Siluet look={CAST.hero} pose={{...sitPose(lerp(16, 0, ae.ease(t, Q.end - 0.6, Q.end)))}} t={t} x={me.x} y={me.y} s={s} uid="gre" eyes={eyes} eyesOnly /> : null}>
        <Siluet look={CAST.hero} pose={{view: 'front', turn: 0, tilt: 4}} t={t} x={W * 0.07} y={H * 0.74 + headLift(CAST.hero) * 4.0} s={4.0} uid="gls" rim={{dx: 0, dy: -4, a: 0.4}} />
      </GlassShot>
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
    <Hook t={t} /><Gudang t={t} /><Lewat t={t} /><Bench t={t} />
    <CloseUp t={t} span={S.cuGuard} who="guard" /><CloseUp t={t} span={S.cuHero} who="hero" />
    <Kabut t={t} /><Lampu t={t} /><Jauh t={t} /><Headlight t={t} /><Stop t={t} /><Inside t={t} />
    <CloseUp t={t} span={S.turn} who="hero" /><Empty t={t} /><Steps t={t} /><Glass t={t} />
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
          <SeriesHeader t={t} title="Halte Terakhir" part={1} of={3} inAt={0.2} outAt={CARD - 0.8} fiksi={t < 6} />
          <TimeMark t={t} text="23.04" inAt={Q.malam - 0.2} outAt={Q.diHalte - 0.6} />
          <TimeMark t={t} text="00.00" inAt={Q.lampu - 0.2} outAt={Q.dari - 0.6} />
          <SenyapCaption t={t} pages={PAGES} dialog={DIALOG} y={1590} hidden={[[Q.bagian - 0.2, 999]]} />
          <Bersambung t={t} at={CARD} next="Bagian 2 · Penumpang Kursi Kosong" />
        </>
      )}
      <SfxTrack />
      {sound.musicFile && <Audio src={staticFile(sound.musicFile)} volume={musicGain} />}
      {project.voiceoverFile && <Audio src={staticFile(project.voiceoverFile)} />}
    </AbsoluteFill>
  );
};
