import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {CaptionPage} from '../../components/WordCaptions';
import {useFrame} from '../shared';
import {
  Bersambung, blinkAt, camXf, Caption, darts, DipBlack, eio, eout, GlitchCut, Grain, kick, MerindingFonts, MR, RedPulse, SeriesHeader, Stage,
  tremble, useMerindingFonts, Vignette,
} from './kit';
import {MRD_CAST, Remaja} from './cast';
import {KosFacade, KosRoom, ROOM_SEAT, SleepBed} from './sets';
import {Feed, FeedItem, GroupHeader, InitialAvatar, inH, InputBar, MBubble, outH, phoneAnchor, PhoneShell, PinnedBar, SCR, StatusBar, SysPill} from './phone';

// MERINDING StyleGallery demo (8 s QA sheet, never a delivery) — the look's signature moves in one take:
// A 0–1.7 s   the kos at night in the rain: lit windows, room 6 lit, lightning; series header
//             "TERKIRIM DARI AKUNKU · BAGIAN 1 DARI 3"
// B 1.7–3.2   the room: Raka on his bed, phone light on his face, the phone buzzes → eye darts → uneasy, sweat
// C 3.2–5.3   the phone (Sapa app, original slate + amber): "Raka sedang mengetik…" with the typing dots on HIS side →
//             his own bubble pops with a red rim → glitch → "Terkirim dari akunmu"
// D 5.3–6.3   glitch cut → the "photo": Raka asleep seen from above, flash-lit, stamped 00:03
// E 6.25–7.0  back in the room: he is awake — lightning, and someone lies under his blanket behind him; red pulse
// F 7.0–8     BERSAMBUNG... (red Bebas card) + next part title
// Landscape (Look-MERINDING-Wide): the same beats re-composed — facade whole, room with door/desk, phone on the right
// with Raka reacting on the left.

const fakePage = (text: string, start: number, end: number): CaptionPage[] => {
  const ws = text.split(' ');
  const step = Math.min(0.28, (end - start - 0.15) / ws.length);
  return [{start, end, words: ws.map((word, i) => ({i, word, start: start + i * step, end: start + i * step + step * 0.85}))}];
};
const PAGES = [
  ...fakePage('Lewat jam dua belas,', 0.15, 1.6), ...fakePage('HP-nya bergetar.', 1.8, 3.1), ...fakePage('Raka sedang mengetik…', 3.4, 4.4),
  ...fakePage('Padahal jempolnya diam.', 4.45, 5.25), ...fakePage('Lalu masuk foto.', 5.4, 6.25), ...fakePage('Raka belum tidur.', 6.35, 7.2),
];
const HOT = ['jam', 'dua', 'belas', 'HP-nya', 'Raka', 'foto.'];
const SCARY = ['mengetik…', 'diam.', 'belum', 'tidur.'];

const T = {room: 1.7, buzz: 2.15, phone: 3.2, type: 3.35, msg: 3.85, del: 4.55, peep: 5.3, door: 6.25, turn: 6.38, end: 7.0};

const RAKA = MRD_CAST.raka;
const ITEMS: FeedItem[] = [
  {key: 'd', at: -1, h: 40, gap: 18, align: 'center', node: () => <SysPill kind="date">HARI INI</SysPill>},
  {key: 'b1', at: -1, h: inH(1), gap: 16, align: 'in', avatar: <InitialAvatar size={56} name="Bima" color="#E0823A" />,
    node: () => <MBubble side="in" name="Bima · Kamar 1" nameColor="#F0A060" lines={['Jemuran siapa nih?']} time="21:14" />},
  {key: 'r1', at: -1, h: outH(1), gap: 16, align: 'out', node: () => <MBubble side="out" lines={['Punyaku, makasih!']} time="21:15" read />},
  {key: 'me', at: T.msg, typeAt: T.type, typingOut: true, typingRed: true, h: outH(1), gap: 16, align: 'out',
    glitch: [[T.msg + 0.05, T.msg + 0.22], [T.del - 0.2, T.del + 0.05]],
    node: (t) => <MBubble side="out" lines={['Kenapa belum tidur?']} time="00:00" read scary={eout(t, T.msg, T.msg + 0.3)} />},
  {key: 'sys', at: T.del + 0.1, h: 46, gap: 16, align: 'center', node: () => <SysPill kind="warn">Terkirim dari akunmu</SysPill>},
];
const FEED_TOP = SCR.status + SCR.bar + SCR.pin;
const FEED_H = SCR.h - FEED_TOP - SCR.input;

const PhoneScreen: React.FC<{t: number}> = ({t}) => {
  const typing = t >= T.type && t < T.msg;
  return (
    <>
      <StatusBar time="00:00" />
      <GroupHeader title="Kos Melati" sub="Bu Ratmi, Bima, Dini, Raka, +2" typing={typing ? 'Raka' : null} typingRed />
      <PinnedBar who="Bu Ratmi" text="Lewat jam 12, HP jangan di dekat bantal." hi={0} />
      <Feed t={t} items={ITEMS} top={FEED_TOP} height={FEED_H} />
      <InputBar />
    </>
  );
};

const Scene: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const W = fr.wide;
  // ---------- A: facade ----------
  if (t < T.room) {
    return (
      <Stage xf={camXf(fr, W ? {x: 1300, y: 1060, s: 0.6, r: 0} : {x: 1500, y: 1000, s: 0.8, r: 0}, t, {from: 0, to: T.room, push: 0.06, seed: 2})}>
        <KosFacade t={t} lit={[eout(t, 0, 0.01) * (t < 0.9 ? 1 : 0), 0, t < 0.6 ? 1 : 0, 0, 1, 1]} strikes={[1.05]} flicker={[5]} />
      </Stage>
    );
  }
  // ---------- B: room (and the left half of the wide phone stage) ----------
  const roomScene = (tt: number, phoneStage: boolean) => {
    const buzz = tt >= T.buzz && tt < T.buzz + 0.7 ? 1 : 0;
    const mood = tt < T.buzz + 0.25 ? 'calm' : phoneStage && tt > T.msg ? 'scared' : 'uneasy';
    const gz = darts(tt, [T.buzz + 0.2, T.buzz + 0.55, T.buzz + 0.85, T.msg + 0.1], 3, [0, 0.55], 0.9);
    const sq = kick(tt, T.buzz + 0.22, 0.45);
    const pose = W ? (phoneStage ? {x: 1840, y: 1060, s: 0.66, r: 0} : {x: 1180, y: 1060, s: 0.72, r: 0}) : {x: 1300, y: 1060, s: 0.95, r: 0};
    return (
      <Stage xf={camXf(fr, pose, tt, {from: T.room, to: T.peep, push: 0.05, seed: 5, punchHits: [T.buzz + 0.2]})}>
        <KosRoom t={tt} lamp={1} clock={[0, 0]} seam={0.8} shadowOf={ROOM_SEAT} />
        <g transform={`translate(${ROOM_SEAT[0]} ${ROOM_SEAT[1]})`}>
          <Remaja t={tt} look={RAKA} mood={mood} pose="phone" gaze={gz} lid={blinkAt(tt, 7, [T.buzz + 0.05])} sweat={eout(tt, T.buzz + 0.4, T.buzz + 0.8)}
            tremble={eout(tt, T.buzz + 0.3, T.buzz + 0.8) * 0.6} glow={1} uid="demo-raka" sx={1 + sq * 0.04} sy={1 - sq * 0.04} />
        </g>
        {buzz > 0 && [0, 1].map((k) => (
          <path key={k} d={`M ${1300 + (k ? 80 : -80)} ${1080} q ${k ? 18 : -18} 20 0 40 q ${k ? -18 : 18} 20 0 40`} stroke={MR.amberLt} strokeWidth={8} fill="none" strokeLinecap="round"
            opacity={0.9 * (1 - (tt - T.buzz) / 0.7)} transform={`translate(${(k ? 1 : -1) * 20 * ((tt - T.buzz) / 0.7)} 0)`} />
        ))}
      </Stage>
    );
  };
  if (t < T.phone) return roomScene(t, false);
  // ---------- C: phone ----------
  if (t < T.peep) {
    const rise = eio(t, T.phone, T.phone + 0.45);
    const k = kick(t, T.msg, 0.6);
    const tr = tremble(t, eout(t, T.msg, T.msg + 0.4) * 1.6, 3);
    const a = phoneAnchor(fr);
    return (
      <>
        {W ? roomScene(t, true) : <div style={{position: 'absolute', inset: 0, background: MR.n1}}>{roomScene(t, true)}<div style={{position: 'absolute', inset: 0, background: '#04061A', opacity: 0.55}} /></div>}
        <PhoneShell pose={{x: 0, y: (1 - rise) * 1300, s: 1 + 0.04 * eio(t, T.msg, T.del), r: k * 2.5 + (1 - rise) * 8}} anchor={a} hand={MR.skin} tremble={tr}
          screen={<PhoneScreen t={t} />} light={1} />
      </>
    );
  }
  // ---------- D: the photo (Raka asleep, from above, flash-lit) ----------
  if (t < T.door) {
    const flash = 1 - eout(t, T.peep, T.peep + 0.35);
    return (
      <>
        <Stage xf={camXf(fr, W ? {x: 700, y: 760, s: 0.66, r: 0} : {x: 700, y: 760, s: 1.1, r: 0}, t, {from: T.peep, to: T.door, push: 0.06, seed: 7})} bg={MR.n1}>
          <SleepBed t={T.peep} face={<Remaja t={T.peep} look={RAKA} uid="demo-sleep" mood="tired" pose="down" lid={1} sit={false} />} dark={0.12} />
        </Stage>
        <div style={{position: 'absolute', inset: 0, background: '#F4F7FF', opacity: 0.85 * flash}} />
        <div style={{position: 'absolute', right: fr.pick(90, 640), top: fr.pick(1180, 700), fontFamily: "'Mrd Head', 'Baloo 2', sans-serif", fontWeight: 700, fontSize: 56,
          color: '#FFB36B', letterSpacing: 4}}>00:03</div>
      </>
    );
  }
  // ---------- E: awake — and someone under his blanket ----------
  const strike = T.turn;
  return (
    <Stage xf={camXf(fr, W ? {x: 1300, y: 1060, s: 0.8, r: 0} : {x: 1220, y: 1040, s: 1.08, r: 0}, t, {from: T.door, to: T.end, push: 0.06, seed: 9, punchHits: [strike]})}>
      <KosRoom t={t} lamp={0.3} clock={[0, 3]} sleeper={eout(t, strike - 0.02, strike + 0.12)} strikes={[strike]} shadowOf={ROOM_SEAT} />
      <g transform={`translate(${ROOM_SEAT[0]} ${ROOM_SEAT[1]})`}>
        <Remaja t={t} look={RAKA} mood="terror" pose="phoneUp" glow={1} sweat={1} tremble={1} dread={1} pale={0.6} gaze={[0, 0.6]} uid="demo-raka-e" dark={0.5} />
      </g>
    </Stage>
  );
};

export const MerindingDemo: React.FC = () => {
  const fr = useFrame();
  const t = useCurrentFrame() / useVideoConfig().fps;
  const ready = useMerindingFonts();
  return (
    <AbsoluteFill style={{background: MR.n1, overflow: 'hidden'}}>
      <MerindingFonts />
      {ready && <>
        <Scene t={t} />
        <Vignette amount={0.7} />
        <RedPulse t={t} hits={[T.turn]} hold={0.9} />
        <Grain t={t} />
        <GlitchCut t={t} at={T.peep} />
        <GlitchCut t={t} at={T.door} dur={0.16} />
        <DipBlack t={t} at={T.room} dur={0.3} />
        {t < T.end && <SeriesHeader t={t} title="TERKIRIM DARI AKUNKU" part={1} of={3} inAt={0.05} shrinkAt={1.45} />}
        {t < T.end && <Caption t={t} pages={PAGES} hot={HOT} scary={SCARY} box={fr.wide && t >= T.phone && t < T.peep ? {left: 110, width: 900, top: fr.H - 232} : undefined} />}
        <Bersambung t={t} inAt={T.end} series="Terkirim dari Akunku" next="Raka yang Lain" />
      </>}
    </AbsoluteFill>
  );
};
