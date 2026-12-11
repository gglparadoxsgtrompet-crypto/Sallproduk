import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {CaptionPage} from '../../components/WordCaptions';
import {lerp, useFrame} from '../shared';
import type {Frame} from '../shared';
import {ae, MotionBlur, wiggle, within} from '../motion';
import {Caption, clamp01, Critter, CritterLook, IconCircle, ORBIT_CAST, Person, PersonLook, PersonPose, Pill, popScale, RK, sq, Tag, useOrbFonts} from './kit';
import {
  Boat, Cam, camT, Cloud, countUp, drift, fmtID, framed, glide, GlideKey, Globe, globePt, GlobeView, HouseShell, House, LimbTown, lockCam, onRim,
  P2, Palm, RimGround, rimPt, ROOM_FLOOR, RoomSet, Sofa, SpaceBack, SpeedCard, Speedo, Svg, toS, Tugu,
} from './sets';

// ORBIT StyleGallery demo (8 s QA sheet, never a delivery) — the look's signature moves in ONE continuous camera take:
// a calm guy sipping teh on a sofa (window stars streak: "ngebut", a ringed speedo icon pops) → the camera glides out
// through the dollhouse cut, the town on the limb, to a real spinning globe (axis tilt, equator draw-on, Pontianak pin,
// eased counter to 1.670 km/jam, two moon-bun critters orbiting) → dive over the pole: the view turns into a little planet
// whose rim is the equator; the cast drops in with squash (Raka, Siti, Budi, Dr. Rani, Pak Joko + name tags), house,
// palms, tugu, boat and clouds pop in a cascade; the camera rides the spinning planet (lockCam) so only the stars wheel,
// and a cyan ring arrow says everything turns together. Chevron pill titles at the top, Outfit lower-third captions.
// Landscape (Look-ORBIT-Wide): the same world; framed() puts each pose mid-frame; the room is widened (RoomSet/HouseShell
// `ext`: bookshelf + door), the globe sits left with the speed card in the right column, the little planet is framed
// wider so its side slopes carry the house, palms, tugu and boat. Flat colours only (MotionBlur only on the fast pull-out).

// ===== CAST: change a character = change one line here =====
const CAST = {
  hero: ORBIT_CAST.raka as PersonLook,
  friends: [ORBIT_CAST.siti, ORBIT_CAST.budi, ORBIT_CAST.ilmuwan, ORBIT_CAST.tukang] as PersonLook[],
  moon: ORBIT_CAST.bulan as CritterLook,
  moon2: ORBIT_CAST.februari as CritterLook,
};
const HERO_TEA: PersonLook = {...CAST.hero, prop: 'teh', propHand: 'front', propColor: '#C9772E'};

const fakePage = (text: string, start: number, end: number): CaptionPage[] => {
  const ws = text.split(' ').map((word, i) => ({i, word, start: start + i * 0.28, end: start + i * 0.28 + 0.24}));
  return [{start, end, words: ws}];
};
const PAGES = [
  ...fakePage('Kamu lagi ngebut…', 0.1, 1.45), ...fakePage('tapi nggak kerasa.', 1.5, 2.72), ...fakePage('Bumi muter terus,', 2.8, 3.55),
  ...fakePage('1.670 km per jam!', 3.6, 4.85), ...fakePage('dan semua ikut muter:', 4.95, 6.3), ...fakePage('kamu, rumah, temanmu.', 6.35, 7.95),
];

// ===== clock (s) =====
const PULL: P2 = [1.55, 2.75]; // room → globe (one zoom-about glide)
const DIVE: P2 = [4.9, 5.8]; // side view → pole view (little planet)
const LAND = 5.85; // first cast member lands
const BLUR: Array<[number, number]> = [[1.72, 2.5]];

// ===== world: the globe, the house on its top limb (1/60 scale), the little planet drawn on the same globe =====
const f = (n: number) => n.toFixed(2);
const EARTH = {x: 540, y: 720, r: 300};
const KH = 1 / 60;
const roomW = (lx: number, ly: number): P2 => [540 + (lx - 540) * KH, EARTH.y - EARTH.r + (ly - 2010) * KH];
// little-planet units = the episode's (PC, PR = 640) scaled onto the globe (K = 300 / 640)
const PC = {x: 540, y: 1640}, PR = 640, K = EARTH.r / PR;
const lp = (x: number, y: number): P2 => [EARTH.x + (x - PC.x) * K, EARTH.y + (y - PC.y) * K];
const HS = 0.55; // cast scale on the planet (≈ 204 units tall)
const GH = 12; // grass top above the rim
const EXT_W = 560; // landscape room widening

/** Globe spin: lon0 eases into a steady turn, slows over the dive, keeps turning (one continuous value, no jump). */
const integ = (t: number, keys: Array<[number, number]>) => {
  let sum = 0;
  for (let i = 1; i < keys.length; i++) {
    const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
    if (t <= t0) break;
    const tt = Math.min(t, t1), vv = v0 + ((v1 - v0) * (tt - t0)) / (t1 - t0);
    sum += ((v0 + vv) / 2) * (tt - t0);
  }
  return sum;
};
const SPIN: Array<[number, number]> = [[2.5, 0], [3.1, 16], [4.8, 16], [5.8, 7], [9, 7]];
const lon0At = (t: number) => 128 - integ(t, SPIN);
const rimRot = (t: number) => lon0At(t) - lon0At(LAND); // the rim (equator band) turns with the land disc
const elAt = (t: number) => lerp(15, 90, ae.ease(t, DIVE[0] + 0.05, DIVE[1]));
const tiltAt = (t: number) => 23.4 * ae.ease(t, 2.85, 3.7) * (1 - ae.ease(t, DIVE[0] + 0.05, DIVE[1]));

// ===== cameras (portrait / landscape stations of the same take) =====
const camKeys = (wide: boolean): GlideKey[] => {
  const room = wide ? roomW(540, 1070) : roomW(540, 960);
  const sRoom = (wide ? 0.91 : 1.1) / KH;
  return wide
    ? [
      {t: 0, c: {x: room[0] + 0.5, y: room[1] - 0.3, s: sRoom * 1.045}},
      {t: PULL[0], c: {x: room[0], y: room[1] + 0.25, s: sRoom}},
      {t: PULL[1], c: {x: 540 + 60, y: 742, s: 0.95}},
      {t: 3.65, c: {x: 540 + 330 / 0.97, y: 738, s: 0.97}}, // truck right: the globe moves to the left two thirds, card column right
      {t: DIVE[0], c: {x: 540 + 300 / 1.0, y: 734, s: 1.0}},
      {t: DIVE[1], c: {x: 540, y: 420 - 135 / 2.7, s: 2.7}},
      {t: 8.2, c: {x: 540, y: 420 - 129 / 2.8, s: 2.8}},
    ]
    : [
      {t: 0, c: {x: room[0] + 0.6, y: room[1] - 0.4, s: sRoom * 1.08}},
      {t: PULL[0], c: {x: room[0], y: room[1] + 0.3, s: sRoom}},
      {t: PULL[1], c: {x: 540, y: 735, s: 1}},
      {t: DIVE[0], c: {x: 540, y: 728, s: 1.06}},
      {t: DIVE[1], c: {x: 540, y: 420 - 130 / 2.55, s: 2.55}},
      {t: 8.2, c: {x: 540, y: 420 - 124 / 2.66, s: 2.66}},
    ];
};
const KEYS_P = camKeys(false), KEYS_W = camKeys(true);
const lockW = (t: number) => ae.ease(t, DIVE[1] - 0.1, DIVE[1] + 0.5);
const camAt = (t: number, fr: Frame): Cam => {
  const base = drift(glide(t, fr.wide ? KEYS_W : KEYS_P), t, 5, 2);
  return framed(lockCam(base, EARTH.x, EARTH.y, rimRot(t), lockW(t)), fr);
};

// ===== the room (house-local units) =====
const sipPose = (t: number): PersonPose => {
  const sip = ae.ease(t, 0.15, 0.5) * (1 - ae.ease(t, 0.9, 1.3));
  return {
    sit: true, knee: 0.15, mood: t > 1.6 ? 'smug' : 'calm', lookX: lerp(0.3, -0.2, sip), lookY: lerp(0.1, -0.3, sip), lean: -4 + sip * 2, tilt: -3 * sip,
    front: {a: lerp(38, 92, sip), b: lerp(78, 112, sip)}, back: {a: -12, b: 34},
  };
};
const RoomScene: React.FC<{t: number; ext: number}> = ({t, ext}) => {
  const streak = ae.out(t, 0.45, 0.85);
  const sp = popScale(t, 0.72, 1.1, 2.6);
  const needle = ae.back(t, 0.85, 1.45) * 0.94;
  const shock = t > 0.5;
  const mx = 430 + wiggle(t, 0.15, 10, 1), my = 800 + wiggle(t, 0.2, 8, 2) - (shock ? ae.back(t, 0.45, 0.85) * 20 : 0);
  return (
    <RoomSet t={t} streak={streak} ext={ext}
      moon={<Critter look={CAST.moon} x={mx} y={my} r={58} t={t} seed={4} pose={{mood: shock ? 'shock' : 'happy', lookX: -0.4, lookY: 0.6}} />}>
      <Sofa x={560} y={ROOM_FLOOR} />
      <Person look={HERO_TEA} x={420} y={ROOM_FLOOR} s={1.6} t={t} seed={3} pose={sipPose(t)} />
      <IconCircle x={800} y={930} r={118} q={sp} ring={RK.magenta} fill={RK.space3} label="kenceng!" labelQ={popScale(t, 1.0, 1.2, 2.6)}>
        <Speedo v={needle} />
      </IconCircle>
    </RoomSet>
  );
};

// ===== little-planet dressing (episode units around PC / PR; the group maps them onto the globe) =====
type Member = {look: PersonLook; phi: number; face: 1 | -1; at: number; pose: (t: number) => PersonPose; seed: number};
const MEMBERS: Member[] = [
  {look: CAST.friends[0], phi: -21, face: 1, at: LAND + 0.16, seed: 11, pose: () => ({mood: 'happy', front: {a: 40, b: 70}, back: {a: -8, b: 8}, lookX: 0.4})},
  {look: CAST.friends[1], phi: -10.5, face: 1, at: LAND + 0.08, seed: 12, pose: (t) => ({mood: 'happy', lookX: 0.3,
    front: {a: lerp(14, 150, ae.back(t, 6.5, 6.9)) + wiggle(t, 0.9, 6, 1) * ae.ease(t, 6.7, 7.0), b: 10}, back: {a: -10, b: 8}})},
  {look: HERO_TEA, phi: 0, face: 1, at: LAND, seed: 3, pose: (t) => ({mood: t > 6.9 ? 'smug' : 'calm', front: {a: 8, b: 70}, back: {a: -12, b: 20}, lookX: 0.2, lookY: -0.2})},
  {look: CAST.friends[2], phi: 11.5, face: -1, at: LAND + 0.12, seed: 13, pose: () => ({mood: 'happy', front: {a: 10, b: 150}, back: {a: -8, b: 10}, lookX: 0.3})},
  {look: CAST.friends[3], phi: 22, face: -1, at: LAND + 0.2, seed: 14, pose: () => ({mood: 'smug', front: {a: 12, b: 12}, back: {a: -6, b: 8}, lookX: 0.2})},
];
const PROPS = {house: -40, palmA: -32, palmB: 33, tugu: 41, boat: 54};
const TAG_COL = [RK.magenta, RK.cyan, RK.yellow, RK.orange, RK.lime];

const ringR = (wide: boolean) => PR + (wide ? 360 : 420);
// clouds [rim angle, height above the rim, width]: portrait has room for one high in the middle, wide keeps them low/side
const CLOUDS_P = [[PROPS.house + 4, 360, 210], [6, 470, 170], [PROPS.palmB + 6, 340, 190]];
const CLOUDS_W = [[PROPS.house + 4, 250, 210], [-56, 230, 170], [PROPS.palmB + 6, 245, 190]];
const PlanetDress: React.FC<{t: number}> = ({t}) => {
  const {wide} = useFrame();
  const rp = rimRot(t);
  const groundQ = ae.out(t, DIVE[1] - 0.28, DIVE[1] + 0.05);
  const pq = (at: number) => popScale(t, at, 1.1);
  const ringQ = ae.ease(t, 6.85, 7.55);
  const cloudQ = [pq(6.0), pq(6.08), pq(6.16)];
  return (
    <g transform={`translate(${EARTH.x} ${EARTH.y}) scale(${K.toFixed(6)}) translate(${-PC.x} ${-PC.y})`}>
      {(wide ? CLOUDS_W : CLOUDS_P).map(([a, h, w], i) => (
        cloudQ[i] > 0.01 ? (
          <g key={i} transform={`${onRim(PC.x, PC.y, PR, a + rp + wiggle(t, 0.05, 1.2, i), h)} scale(${f(cloudQ[i])})`}>
            <Cloud x={0} y={0} w={w} />
          </g>
        ) : null
      ))}
      {groundQ > 0.001 && (
        <g transform={`translate(${PC.x} ${PC.y}) scale(${f(lerp(0.985, 1, groundQ))}) translate(${-PC.x} ${-PC.y})`} opacity={clamp01(groundQ * 3)}>
          <RimGround cx={PC.x} cy={PC.y} R={PR} rot={rp} t={t} land={[-62, 46]} sea={[46, 92]} />
        </g>
      )}
      {pq(5.95) > 0.01 && <g transform={`${onRim(PC.x, PC.y, PR, PROPS.tugu + rp, 8)} scale(${f(pq(5.95))})`}><Tugu h={150} /></g>}
      {pq(6.02) > 0.01 && <g transform={`${onRim(PC.x, PC.y, PR, PROPS.boat + rp, 14)} scale(${f(pq(6.02))})`}><Boat w={110} t={t} /></g>}
      {pq(5.82) > 0.01 && <g transform={`${onRim(PC.x, PC.y, PR, PROPS.palmA + rp, 10)} scale(${f(pq(5.82))})`}><Palm h={210} t={t} seed={2} /></g>}
      {pq(5.75) > 0.01 && <g transform={`${onRim(PC.x, PC.y, PR, PROPS.house + rp, 10)} scale(${f(pq(5.75))})`}><House w={170} h={150} wall="#9BE6FF" roof="#E2563F" /></g>}
      {pq(5.88) > 0.01 && <g transform={`${onRim(PC.x, PC.y, PR, PROPS.palmB + rp, 10)} scale(${f(pq(5.88))})`}><Palm h={180} t={t} seed={5} /></g>}
      {MEMBERS.map((m, i) => {
        if (t < m.at - 0.3) return null;
        const drop = (1 - ae.in(t, m.at - 0.3, m.at)) * 280;
        const [sx, sy] = sq(t, m.at, 1.3, 0.16);
        return (
          <g key={i} transform={`${onRim(PC.x, PC.y, PR, m.phi + rp, drop + GH)} scale(${f(sx)} ${f(sy)})`}>
            <Person look={m.look} x={0} y={0} s={HS} t={t} seed={m.seed} pose={m.pose(t)} face={m.face} />
          </g>
        );
      })}
      {/* rotation ring arrow: everything turns together */}
      {ringQ > 0.01 && (() => {
        const rr = ringR(wide), a0 = 44, a1 = a0 - 88 * ringQ;
        const pts = Array.from({length: 32}).map((_, k) => rimPt(PC.x, PC.y, rr, a0 + rp + ((a1 - a0) * k) / 31));
        const [ex, ey] = rimPt(PC.x, PC.y, rr, a1 + rp);
        return (
          <g>
            <path d={`M ${pts.map((p) => `${f(p[0])} ${f(p[1])}`).join(' L ')}`} stroke={RK.cyan} strokeWidth={26} fill="none" strokeLinecap="round" />
            <g transform={`translate(${f(ex)} ${f(ey)}) rotate(${f(a1 + rp + 180)})`}><path d="M 34 0 L -18 -36 L -18 36 Z" fill={RK.cyan} /></g>
          </g>
        );
      })()}
    </g>
  );
};

// ===== the one world =====
const Scene: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const {wide} = fr;
  const cam = camAt(t, fr);
  const lon0 = lon0At(t), el = elAt(t), tilt = tiltAt(t);
  const view: GlobeView = {x: EARTH.x, y: EARTH.y, r: EARTH.r, lon0, el, tilt};
  const sink = 1 - ae.in(t, 2.62, 3.1);
  const eqQ = ae.ease(t, 3.2, 3.85) * (1 - ae.ease(t, 4.7, 4.95));
  const axisQ = ae.out(t, 3.0, 3.5) * (1 - ae.ease(t, 4.55, 5.0));
  const spinQ = ae.ease(t, 3.05, 3.8) * (1 - ae.ease(t, 4.55, 5.0));
  const pinQ = popScale(t, 3.45, 1.2) * (1 - ae.in(t, 4.7, 5.0));
  const sl = ae.out(t, 2.6, 3.1) * (1 - ae.ease(t, 3.9, 4.4));
  // two moon-bun critters orbit the globe (behind it on the far side)
  const moons = [0, 1].map((i) => {
    const q = popScale(t, 3.0 + i * 0.18, 1.0) * (1 - ae.in(t, DIVE[0], DIVE[0] + 0.3));
    const a = (t - 3.9) * 1.1 + i * Math.PI; // at the sides while the Pontianak pin + card are up
    return {q, x: EARTH.x + Math.cos(a) * 345, y: EARTH.y - 30 + Math.sin(a) * 140, front: Math.sin(a) > 0, look: i ? CAST.moon2 : CAST.moon, lx: -Math.cos(a), i};
  });
  const moonEl = (m: (typeof moons)[number]) =>
    m.q > 0.01 ? <Critter key={m.i} look={m.look} x={m.x} y={m.y} r={58 * m.q} t={t} seed={6 + m.i} pose={{mood: 'happy', lookX: m.lx}} /> : null;
  const [pcx, pcy] = toS(cam, EARTH.x, EARTH.y);
  return (
    <>
      <SpaceBack t={t} wheel={-(cam.r ?? 0)} wx={pcx} wy={pcy} />
      <Svg>
        <g transform={camT(cam)}>
          {moons.filter((m) => !m.front).map(moonEl)}
          {sl > 0.01 && [0, 1, 2].map((k) => {
            const rr = EARTH.r * (1.3 + k * 0.1), a0 = 200 + k * 40 + ((t * 120) % 360);
            const p = (a: number) => `${f(EARTH.x + Math.cos((a * Math.PI) / 180) * rr)} ${f(EARTH.y + Math.sin((a * Math.PI) / 180) * rr * 0.32)}`;
            return <path key={k} d={`M ${p(a0)} A ${f(rr)} ${f(rr * 0.32)} 0 0 1 ${p(a0 + 70 * sl)}`} stroke={k === 1 ? RK.cyan : RK.starDim} strokeWidth={9} fill="none" strokeLinecap="round" />;
          })}
          <Globe {...view} t={t} equator={eqQ} axis={axisQ} spinArrow={spinQ} pins={[{lon: 109.33, lat: -0.03, q: pinQ, size: 0.2}]} />
          {moons.filter((m) => m.front).map(moonEl)}
          {sink > 0.001 && (
            <>
              <LimbTown cx={EARTH.x} cy={EARTH.y} R={EARTH.r} t={t} q={sink} skip={wide ? 4.7 : 3.0} />
              <g transform={`translate(540 ${f(EARTH.y - EARTH.r)}) scale(${(KH * sink).toFixed(6)}) translate(-540 -2010)`}>
                <HouseShell t={t} ext={wide ? EXT_W : 0}><RoomScene t={t} ext={wide ? EXT_W : 0} /></HouseShell>
              </g>
            </>
          )}
          {t > DIVE[1] - 0.35 && <PlanetDress t={t} />}
        </g>
        <ScreenLabels t={t} cam={cam} view={view} />
      </Svg>
    </>
  );
};

/** Screen-space tags + the speed card (they never scale with the camera). */
const ScreenLabels: React.FC<{t: number; cam: Cam; view: GlobeView}> = ({t, cam, view}) => {
  const fr = useFrame();
  const [px, py, pz] = globePt(view, 109.33, -0.03);
  const [sx, sy] = toS(cam, px, py);
  const lq = popScale(t, 3.55, 1.2) * clamp01(pz * 4) * (1 - ae.in(t, 4.6, 4.9));
  const [qx, qy] = toS(cam, ...(globePt(view, 145, 0).slice(0, 2) as P2));
  const eq = popScale(t, 3.7, 1.2) * (1 - ae.in(t, 4.45, 4.75));
  const card = ae.out(t, 3.5, 4.0) * (1 - ae.in(t, 4.75, 5.05));
  const cardX = fr.pick(540, 1440), cardY = fr.pick(1190, 560), cardW = fr.pick(900, 740);
  const v = countUp(t, 3.6, 4.4, 1670);
  // cast name tags above the heads (screen space so they stay crisp and level)
  const tags = MEMBERS.map((m, i) => {
    const rp = rimRot(t);
    const [lx, ly] = rimPt(PC.x, PC.y, PR, m.phi + rp, GH + 370 * HS + 70);
    const [wx, wy] = lp(lx, ly);
    const [tx, ty] = toS(cam, wx, wy);
    const q = popScale(t, 6.3 + i * 0.07, 1.2);
    return <Tag key={i} x={tx} y={ty} text={m.look.name} q={q} size={fr.pick(32, 30)} bg={TAG_COL[i]} color={i === 0 ? RK.white : RK.ink} />;
  });
  return (
    <>
      <Tag x={sx} y={sy - 96} text="Pontianak" q={lq} size={40} bg={RK.magenta} color={RK.white} />
      <Tag x={Math.min(fr.W - 180, qx + 60)} y={qy + 64} text="garis khatulistiwa" q={eq} size={34} bg={RK.yellow} color={RK.ink} />
      <SpeedCard x={cardX} y={cardY} w={cardW} q={card} value={fmtID(v)} unit={t > 4.2 ? 'km/jam' : ''} label="kecepatan di khatulistiwa" accent={RK.cyan}
        icon={<Speedo v={0.15 + 0.6 * ae.out(t, 3.6, 4.4)} />} />
      {tags}
    </>
  );
};

export const OrbitDemo: React.FC = () => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const ready = useOrbFonts();
  if (!ready) return <AbsoluteFill style={{background: RK.space}} />;
  return (
    <AbsoluteFill style={{background: RK.space, overflow: 'hidden'}}>
      <MotionBlur t={t} active={within(t, BLUR)} samples={8} shutter={0.5} render={(tt) => <Scene t={tt} />} />
      <Pill t={t} a={0.1} b={1.5} text="Kecepatan Kamu" bg={RK.yellow} />
      <Pill t={t} a={2.9} b={4.85} text="Rotasi Bumi" bg={RK.cyan} />
      <Pill t={t} a={5.9} text="Semua Ikut Muter" bg={RK.mint} />
      <Caption t={t} pages={PAGES} />
    </AbsoluteFill>
  );
};
