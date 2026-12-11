import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {CaptionPage} from '../../components/WordCaptions';
import {useFrame} from '../shared';
import {ae, lerp} from '../motion';
import {Bersambung, eyesLevel, Glow, Grain, lampLevel, SenyapCaption, SenyapFonts, SeriesHeader, Shot, useSenyapFonts, Vignette} from './kit';
import {headLift, SENYAP_CAST, Siluet} from './figure';
import {ChairBack, corridorAt, CorridorSet, GlassShot, MirrorRoom, roomChairAt, roomLayout, RoomSet, streetLayout, StreetSet} from './sets';

// SENYAP StyleGallery demo (8 s QA sheet, never a delivery) — the look's signature moves in three dissolves:
// A  a kos at night: moon, skyline glow, mist; window 7 glows warm with a figure standing in it; Sekar walks under a lamp
//    that stutters (series header top-left, thin serif captions)
// B  the kos corridor: the tube lights die one by one, far → near; only the seam under door 7 stays warm; a figure
//    stands against the moonlit end window
// C  her room: she writes at the desk (back to us), the window has turned into a mirror — her reflection, and a pale
//    figure standing behind her chair that is not in the room →
// D  the glass close-up (over her shoulder): the figure materialises black behind her reflection, its eyes switch on →
//    "Bersambung" end card.
// Landscape (Look-SENYAP-Wide): the same shots; every set re-lays itself out for 16:9 (useFrame()).

const CAST = {hero: SENYAP_CAST.sekar, sosok: SENYAP_CAST.sosok};

const fakePage = (text: string, start: number, end: number): CaptionPage[] => {
  const ws = text.split(' ');
  const step = Math.min(0.32, (end - start - 0.15) / ws.length);
  return [{start, end, words: ws.map((word, i) => ({i, word, start: start + i * step, end: start + i * step + step * 0.85}))}];
};
const PAGES: CaptionPage[] = [
  ...fakePage('Lewat tengah malam,', 0.15, 1.15), ...fakePage('tutup gorden jendelamu.', 1.2, 2.2),
  ...fakePage('Lampu lorong berkedip...', 2.5, 3.35), ...fakePage('lalu mati, satu per satu.', 3.4, 4.25),
  ...fakePage('Jangan lihat kacanya lama-lama.', 4.55, 5.85),
  ...fakePage('Di kaca... ada yang berdiri.', 5.95, 6.95),
];
const DIALOG = [{from: 4.5, to: 5.9, who: 'Pak Darsa'}];
const Q = {s1: [0, 2.4], s2: [2.12, 4.42], s3: [4.2, 5.85], s4: [5.6, 7.05], die: [2.95, 3.3, 3.62, 3.95], eyes: 6.1, end: 6.8};

const Street: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const Lo = streetLayout(fr.W, fr.H);
  const s = fr.pick(0.62, 0.5);
  const x = lerp(Lo.lampX - fr.pick(40, 160), Lo.lampX + fr.pick(380, 460), t / 2.4);
  const w7 = Lo.win7;
  const under = Math.max(0, 1 - Math.abs(x - Lo.lampHead[0]) / fr.pick(260, 300));
  const lamp = lampLevel(t, {flicker: [[1.35, 1.9]], seed: 4});
  return (
    <Shot t={t} from={Q.s1[0]} to={Q.s1[1]} fadeIn={0} fadeOut={0.3} keys={[[0, 0, 0, 1.0], [2.4, (w7.x + w7.w / 2 - fr.cx) * 0.35, (w7.y - fr.cy) * 0.25, 1.14]]}>
      <StreetSet t={t} lamp={lamp} win7={1} curtain7={0.2} uid="dst"
        inWindow={<Siluet look={CAST.sosok} pose={{view: 'front', turn: 0}} t={t} x={w7.x + w7.w * 0.55} y={w7.y + w7.h + fr.pick(150, 120)} s={w7.h / fr.pick(460, 430)} uid="dsw" />}>
        <Siluet look={CAST.hero} pose={{base: 'walk', phase: (x - Lo.lampX) / (230 * s), tilt: 6}} t={t} x={x} y={Lo.walk} s={s} uid="dsh"
          rim={{dx: -2, dy: -3, a: 0.7 * under * Math.min(1, lamp)}} cast={{kx: -0.5, ky: 0.22, a: 0.55 * under * Math.min(1, lamp)}} />
      </StreetSet>
    </Shot>
  );
};

const Corridor: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const lights = [0, 1, 2, 3].map((i) => lampLevel(t, {flicker: [[Q.die[3 - i] - 0.5, Q.die[3 - i]]], off: Q.die[3 - i], seed: 10 + i}));
  const f = corridorAt(fr.W, fr.H, 0.97, 0.06);
  return (
    <Shot t={t} from={Q.s2[0]} to={Q.s2[1]} fadeIn={0.32} fadeOut={0.28} keys={[[Q.s2[0], 0, 0, 1], [Q.s2[1], 0, fr.pick(-30, -20), 1.12]]} seed={3}>
      <CorridorSet t={t} lights={lights} seam={1} seamDoor={2} uid="dco">
        <Siluet look={CAST.sosok} pose={{view: 'front', turn: 0, tilt: 8}} t={t} x={f.x} y={f.y} s={f.s} uid="dcs" color="#07090C" />
      </CorridorSet>
    </Shot>
  );
};

const Room: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const Lo = roomLayout(fr.W, fr.H);
  const [cx, cy] = roomChairAt(fr.W, fr.H);
  const s = fr.pick(0.95, 0.68);
  const lamp = lampLevel(t, {flicker: [[6.0, 6.35]], seed: 7});
  const win = Lo.win;
  // reflection, in pane coordinates: the lamp-lit room behind her, herself seated (offset: the camera sits higher and to
  // the left of her), and the pale figure standing behind her chair — which is not in the room
  const ghostQ = ae.ease(t, 4.8, 5.6);
  const glass = (
    <MirrorRoom w={win.w} h={win.h} lamp={lamp} uid="dmr" lampAt={[win.w * 0.88, win.h * 0.84]}>
      <Siluet look={CAST.sosok} pose={{view: 'front', turn: 0, tilt: 10}} t={t} x={win.w * 0.36} y={win.h * 1.04} s={fr.pick(0.62, 0.5)} uid="dgs" ghost={0.8} opacity={ghostQ} />
      <Siluet look={CAST.hero} pose={{base: 'sit', view: 'front', turn: 0, tilt: 12, hands: {L: [58, 178], R: [-58, 178]}}} t={t} x={win.w * 0.6} y={win.h * 0.88} s={fr.pick(0.5, 0.4)} uid="dgh" />
      <rect x={win.w * 0.3} y={win.h * 0.88 - fr.pick(40, 32)} width={win.w * 0.8} height={win.h * 0.3} fill="#0A0806" />
    </MirrorRoom>
  );
  return (
    <Shot t={t} from={Q.s3[0]} to={Q.s3[1]} fadeIn={0.34} fadeOut={0.3} keys={[[Q.s3[0], 0, 0, 1], [Q.s3[1], (win.x + win.w / 2 - fr.cx) * 0.45, (win.y + win.h * 0.45 - fr.cy) * 0.5, 1.3]]} seed={5}>
      <RoomSet t={t} lamp={lamp} mirror={0.88} mist={0.8} glass={glass} uid="drm">
        <Siluet look={CAST.hero} pose={{base: 'sit', view: 'front', turn: 0, tilt: 14, hands: {L: [40, 150], R: [-40, 150]}}} t={t} x={cx} y={cy} s={s} uid="dhr"
          rim={{dx: 0, dy: -3, a: 0.8 * Math.min(1, lamp)}} />
        <ChairBack x={cx} y={cy} s={s} />
      </RoomSet>
    </Shot>
  );
};


// D — the glass close-up: her reflection at the desk, the figure behind her chair materialises black, its eyes switch on
const Glass: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const W = fr.W, H = fr.H;
  const lamp = lampLevel(t, {seed: 8});
  const ms = fr.pick(2.3, 1.8), mx = W * 0.6, my = H * 0.55 + headLift(CAST.hero, 'sit') * ms;
  const gs = fr.pick(2.1, 1.6), gx = W * fr.pick(0.4, 0.43), gy = H * fr.pick(0.4, 0.34) + headLift(CAST.sosok) * gs;
  const eyes = eyesLevel(t, Q.eyes);
  const glass = (
    <MirrorRoom w={W} h={H} lamp={lamp} uid="dgm" furniture lampAt={[W * 0.9, H * 0.86]} door={0.12}>
      <Glow x={mx + 40 * ms} y={my - headLift(CAST.hero, 'sit') * ms} r={fr.pick(560, 500)} a={0.34 * Math.min(1, lamp)} uid="dgb" core={0.25} />
      <Siluet look={CAST.sosok} pose={{view: 'front', turn: 0, tilt: 14}} t={t} x={gx} y={gy} s={gs} uid="dgg" ghost={0.85} solid={ae.ease(t, 5.7, 6.05)} />
      <Siluet look={CAST.hero} pose={{base: 'sit', view: 'front', turn: 0, tilt: 10, hands: {L: [58, 178], R: [-58, 178]}}} t={t} x={mx} y={my} s={ms} uid="dgh" />
      <rect x={mx - 210 * ms} y={my - 64 * ms} width={W} height={H} fill="#0B0806" />
    </MirrorRoom>
  );
  return (
    <Shot t={t} from={Q.s4[0]} to={Q.s4[1]} fadeIn={0.3} fadeOut={0.3} keys={[[Q.s4[0], 0, 0, 1.04], [Q.s4[1], fr.pick(-60, -80), fr.pick(-120, -60), 1.22]]} seed={6}>
      <GlassShot t={t} lamp={lamp} mirror={0.9} uid="dgl" reflect={0.8} glass={glass}
        over={<Siluet look={CAST.sosok} pose={{view: 'front', turn: 0, tilt: 14}} t={t} x={gx} y={gy} s={gs} uid="dge" eyes={eyes} eyesOnly />}>
        <Siluet look={CAST.hero} pose={{base: 'sit', view: 'front', turn: 0, tilt: 10}} t={t} x={W * fr.pick(0.1, 0.08)} y={H * fr.pick(0.9, 0.88) + headLift(CAST.hero, 'sit') * fr.pick(4.2, 2.8)}
          s={fr.pick(4.2, 2.8)} uid="dgs2" rim={{dx: 0, dy: -4, a: 0.5}} />
      </GlassShot>
    </Shot>
  );
};

export const SenyapDemo: React.FC = () => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const ready = useSenyapFonts();
  return (
    <AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
      <SenyapFonts />
      {ready && (
        <>
          <Street t={t} />
          <Corridor t={t} />
          <Room t={t} />
          <Glass t={t} />
          <Vignette />
          <Grain t={t} a={0.06} />
          <SeriesHeader t={t} title="Pantulan Kamar Ujung" part={1} of={3} inAt={-0.6} outAt={Q.end - 0.4} />
          <SenyapCaption t={t} pages={PAGES} dialog={DIALOG} />
          <Bersambung t={t} at={Q.end} next="Bagian 2 · Penghuni Lama" />
        </>
      )}
    </AbsoluteFill>
  );
};
