import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {useFrame} from '../shared';
import {ae, lerp} from '../motion';
import {Candle, Caption, camKeys, EndCard, LongShadow, PelitaFonts, PelitaPage, Scenes, SeriesHeader, usePelitaFonts} from './kit';
import {CAST_PELITA, Cat, Door, mixPose, Person, POSE, Sleeper, StiltHouse, walk} from './props';
import {CloseUp, groundY, pathY, RanduPath, Room} from './sets';

// PELITA StyleGallery demo (8 s QA sheet, never a delivery) — the look's signature moves:
// A  a girl walks the path home toward a stilt house whose one lit window is the only light in the kampung; her long
//    shadow stretches toward us (series header centred top, white sans captions low).
// B  inside: one candle on the floor; an elder lies on her mattress; a man crouches by the flame, tending it; both
//    throw HUGE flickering shadows on the wall. Dialogue caption with an amber speaker label.
// C  the door with a light seam, feet shadows breaking the seam, a knock; the cat arches, hackles up.
// D  the candle dies → "Bersambung" end card with the next part's title.
// Landscape (Look-PELITA-Wide): the same shots re-placed for 16:9 by the sets (fr.pick) — wider stages, cast spread.

const page = (text: string, start: number, end: number, who = ''): PelitaPage => {
  const ws = text.split(' ');
  const step = Math.min(0.32, (end - start - 0.15) / ws.length);
  return {start, end, who, words: ws.map((word, i) => ({i, word, start: start + i * step, end: start + i * step + step * 0.85}))};
};
const PAGES: PelitaPage[] = [
  page('Rumah Nenek belum berlistrik.', 0.15, 1.3), page('Malam cuma diterangi pelita.', 1.35, 2.75),
  page('Jaga apinya sampai subuh.', 2.95, 4.85, 'Wak Dullah'),
  page('Lalu pintu itu… diketuk.', 5.15, 6.85),
];
const T = {A: 0, B: 2.6, C: 5.0, D: 6.8, end: 7.02};

// ---------- A: the path home, one lit window ----------
const ShotA: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const g = pathY(fr.wide);
  const cam = camKeys([[0, 0, fr.pick(-60, -30), 1], [2.8, fr.pick(20, 40), fr.pick(-80, -50), 1.08]])(t);
  const win: [number, number] = [fr.pick(200, 330), g - 70];
  const kid = fr.pick(lerp(-20, -230, t / 2.8), lerp(-80, -400, t / 2.8));
  const pose = walk(t, {hz: 1.15, stride: 0.95});
  const kidLook = CAST_PELITA.anakPr;
  const ks = fr.pick(1.2, 1.05);
  return (
    <RanduPath t={t} cam={cam} light={win} power={0.85}
      back={<StiltHouse x={fr.pick(200, 330)} y={g - 24} t={t} s={0.5} lit={0.9} />}>
      <LongShadow uid="dA" foot={[kid, g + 120]} light={win} len={2.2} opacity={0.82}>
        <Person look={kidLook} pose={pose} x={kid} y={g + 120} s={ks} flip t={t} />
      </LongShadow>
      <Person look={kidLook} pose={pose} x={kid} y={g + 120} s={ks} flip t={t} />
    </RanduPath>
  );
};

// ---------- B: tending the flame beside the sleeping elder, huge wall shadows ----------
const ShotB: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const fy = groundY(fr.wide) + 10;
  const cam = camKeys([[T.B - 0.6, fr.pick(0, 0), fr.pick(70, 40), 1.1], [T.C + 0.6, fr.pick(20, 30), fr.pick(40, 20), 1.17]])(t);
  const candle: [number, number] = [fr.pick(230, 330), fy];
  const flame: [number, number] = [candle[0], fy - 72 * 1.1 - 2];
  const manX = fr.pick(120, 200);
  const manPose = mixPose(POSE.crouch, {...POSE.crouch, sh: [40, 74], el: [20, 6]}, 0.6 + 0.4 * Math.sin(t * 4));
  const man = CAST_PELITA.om;
  const ms = 1.0;
  const cast = (c: string) => (
    <g>
      <Person look={man} pose={manPose} x={manX} y={fy - 6} s={ms} flip t={t} c={c} />
      <Sleeper look={CAST_PELITA.nenek} x={fr.pick(-130, -80)} y={fy} s={fr.pick(1.0, 1.0)} t={t} c={c} />
    </g>
  );
  return (
    <Room t={t} cam={cam} lamp={flame} k={2.3} kx={1.55} cast={cast} uid="dB" window="moon">
      <Candle x={candle[0]} y={candle[1]} s={1.1} t={t} />
    </Room>
  );
};

// ---------- C: the door with a light seam, a knock, the cat ----------
const ShotC: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const fy = groundY(fr.wide) + 10;
  const cam = camKeys([[T.C, fr.pick(40, 80), fr.pick(-80, -60), 1.0], [T.D + 0.5, fr.pick(80, 140), fr.pick(-110, -80), 1.12]])(t);
  const knocks = [T.C + 0.95, T.C + 1.3];
  const seam = ae.ease(t, T.C + 0.1, T.C + 0.6) * (0.9 + 0.25 * knocks.reduce((m, k) => m + Math.exp(-Math.max(0, t - k) * 6) * (t > k ? 1 : 0), 0));
  const doorX = fr.pick(-10, 160);
  const arch = ae.ease(t, T.C + 0.95, T.C + 1.2);
  return (
    <Room t={t} cam={cam} lamp={[fr.pick(-700, -1100), fy - 140]} power={0.62} k={1.6} dress={false} uid="dC" motes={false} r={fr.pick(1300, 1400)}
      back={<g />}
      >
      <Door x={doorX} y={fy} w={fr.pick(240, 250)} h={fr.pick(560, 520)} t={t} seam={seam} feet={ae.ease(t, T.C + 0.5, T.C + 0.9)} feetX={Math.sin(t * 1.3) * 4} knocks={knocks} />
      {arch < 0.5
        ? <Cat x={doorX + fr.pick(380, -230)} y={fy} s={fr.pick(1.7, 1.8)} t={t} pose="sit" flip={!fr.wide} eyes={0.9} />
        : <Cat x={doorX + fr.pick(390, -250)} y={fy} s={fr.pick(1.7, 1.8)} t={t} pose="arch" flip={!fr.wide} eyes={1} />}
    </Room>
  );
};

// ---------- D: the candle dies ----------
const ShotD: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const out = ae.ease(t, T.D + 0.08, T.D + 0.32);
  const lx = fr.W / 2, ly = fr.pick(980, 560);
  return (
    <CloseUp t={t} light={[lx, ly - 60]} power={1 - out * 0.96} r={fr.pick(900, 800)}>
      <Candle x={lx} y={ly + 160} s={2.6} t={t} out={out} />
    </CloseUp>
  );
};

export const PelitaDemo: React.FC = () => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const ready = usePelitaFonts();
  return (
    <AbsoluteFill style={{background: '#050201', overflow: 'hidden'}}>
      <PelitaFonts />
      {ready && (
        <>
          <Scenes t={t} shots={[
            {from: T.A, to: T.B, render: (tt) => <ShotA t={tt} />},
            {from: T.B, to: T.C, in: 'dissolve', dur: 0.5, render: (tt) => <ShotB t={tt} />},
            {from: T.C, to: T.D, in: 'cut', render: (tt) => <ShotC t={tt} />},
            {from: T.D, to: 9, in: 'cut', render: (tt) => <ShotD t={tt} />},
          ]} />
          <SeriesHeader t={t} title="Sebelum Subuh" part={1} of={3} outAt={T.end - 0.2} />
          <Caption t={t} pages={PAGES} />
          <EndCard t={t} inAt={T.end} next="Bagian 2: Api yang Padam" series="Sebelum Subuh · Bagian 1 dari 3" disclaimer="Cerita fiksi" />
        </>
      )}
    </AbsoluteFill>
  );
};
