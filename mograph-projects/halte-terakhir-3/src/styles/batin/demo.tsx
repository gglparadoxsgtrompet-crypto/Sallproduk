import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {CaptionPage} from '../../components/WordCaptions';
import {useFrame} from '../shared';
import {ae, lerp, MotionBlur, within, wiggle} from '../motion';
import {
  Arrow, BATIN_CAST, BatinLook, BatinPose, bez, bezD, BigWord, BNK, bodyWorld, Burst, CamKey, Caption, cl, glideCam, HandLabel, headOf, Ink, InkCam,
  InkCanvas, inView, Person, Plant, Pt, QMark, restHand, seg, Sketch, TitleBand, useBatinFonts,
} from './kit';
import {
  bedBackParts, bedFrontParts, Blanket, BrainBuddy, BrainPose, Bubble, cafeTableParts, cafeWindowParts, chairParts, Checklist, CheckerFloor, HangLamp,
  Invoice, Lamp, Laptop, nightstandParts, nightWindowParts, NOTE_YELLOW, OrderIcon, OTAK_CAST, rectD, rot, RubberStamp, SignBoard, WallBlob, WallClock,
} from './sets';

// BATIN StyleGallery demo (8 s QA sheet, never a delivery) — the look's signature moves on ONE continuous ink canvas:
// A  a bedroom at night draws itself on (pen draw-on, then the hard diagonal colour wipe); the title band drops in letter
//    by letter; the sleeper's thought bubbles pop (half-done laptop "belum kelar", an unchecked list, a tiny grey "done"
//    bubble) and get red ink rings → the camera GLIDES along a drawn arrow (motion blur only during the travel) to
// B  a 1920s Berlin café that draws on as we arrive: Bluma watches a waiter whose orders float as linked bubbles; the
//    guest pays (coins) → the bubbles pop, "?" → glide on to
// F  the brain mascot: unfinished tasks orbit its head, fly into a TAGIHAN invoice, "NAGIH!", then it slams DICATAT.
// Cast on screen: sleeper (bima), Bluma, waiter, two guests (herr, frau), brain (OTAK_CAST.pink) — all from ONE CAST object.
// Landscape (Look-BATIN-Wide): the same three regions laid out left → right (the camera trucks sideways); the title sits
// in a left text column beside the room; café and brain each get a label column. Flat colours only, no glows/gradients.

const CAST = {
  sleeper: BATIN_CAST.bima,
  bluma: BATIN_CAST.bluma,
  waiter: BATIN_CAST.pelayan,
  guests: [BATIN_CAST.herr, BATIN_CAST.frau] as BatinLook[],
  brain: OTAK_CAST.pink,
};

const fakePage = (text: string, start: number, end: number): CaptionPage[] => {
  const n = text.split(' ').length;
  const step = Math.min(0.3, (end - start - 0.1) / n);
  const ws = text.split(' ').map((word, i) => ({i, word, start: start + i * step, end: start + i * step + step * 0.85}));
  return [{start, end, words: ws}];
};
const PAGES = [
  ...fakePage('Tugas belum kelar...', 0.1, 1.15), ...fakePage('kok kepikiran terus?', 1.2, 2.4),
  ...fakePage('Konon, kafe di Berlin:', 2.6, 3.55), ...fakePage('pelayan hafal semua pesanan', 3.6, 4.55), ...fakePage('dibayar? langsung lupa.', 4.6, 5.5),
  ...fakePage('Otakmu lagi nagih.', 5.7, 6.93), ...fakePage('Dicatat, baru tenang.', 6.95, 8.1),
];

// ---------- clock (s) ----------
const Q = {
  lap: 0.75, list: 1.15, done: 1.5, grey: 1.85, shock: 2.0,
  konon: 2.5, n1920: 2.75, kafe: 2.75, berlin: 3.05, bluma: 3.3, watch: 3.45,
  hafal: 3.6, semua: 3.75, pesanan: 4.0, selama: 4.15, belum: 3.95, begitu: 4.5, dibayar: 4.75, lupa: 5.0,
  otakmu: 6.0, merge: 6.5, show: 6.65, raise: 6.95, slam: 7.35,
};
const TR = {ab: [2.35, 3.25] as const, bf: [5.45, 6.35] as const};
const BLUR: Array<[number, number]> = [[TR.ab[0] + 0.08, TR.ab[1] - 0.08], [TR.bf[0] + 0.08, TR.bf[1] - 0.08], [Q.slam - 0.16, Q.slam + 0.04]];

// ---------- world layout: three regions on one paper (local coords; per-format offsets) ----------
const OFF = (wide: boolean) => ({A: [0, 0] as Pt, B: (wide ? [2200, 0] : [0, 1800]) as Pt, F: (wide ? [4100, 0] : [0, 3480]) as Pt});
type Box = [number, number, number, number];
const BOX = {A: [-250, 300, 1300, 1800] as Box, B: [-820, 0, 1600, 1700] as Box, F: [-100, 280, 1700, 1700] as Box};
const shiftBox = (b: Box, o: Pt): Box => [b[0] + o[0], b[1] + o[1], b[2] + o[0], b[3] + o[1]];

// camera keys [t, x, y, scale] in world coords — portrait stacks the regions top → bottom, landscape left → right
const KEYS_P: CamKey[] = [
  [-0.2, 560, 1012, 1.05], [1.2, 566, 996, 1.03], [TR.ab[0], 600, 965, 1.06],
  [(TR.ab[0] + TR.ab[1]) / 2, 650, 1880, 0.86], [TR.ab[1], 620, 2740, 0.97],
  [3.9, 470, 2780, 1.04], [4.7, 600, 2755, 1.05], [TR.bf[0], 610, 2770, 1.04],
  [(TR.bf[0] + TR.bf[1]) / 2, 700, 3570, 0.86], [TR.bf[1], 530, 4480, 1.08],
  [7.2, 532, 4482, 1.13], [8.2, 530, 4485, 1.16],
];
const KEYS_W: CamKey[] = [
  [-0.2, 0, 1100, 0.72], [1.9, 40, 1095, 0.73], [TR.ab[0], 420, 1100, 0.78],
  [(TR.ab[0] + TR.ab[1]) / 2, 1570, 1100, 0.68], [TR.ab[1], 2720, 1110, 0.72],
  [4.4, 2740, 1105, 0.73], [TR.bf[0], 2760, 1110, 0.72],
  [(TR.bf[0] + TR.bf[1]) / 2, 3800, 1150, 0.7], [TR.bf[1], 4840, 1200, 0.9],
  [8.2, 4850, 1195, 0.95],
];
const CAM_P = glideCam(KEYS_P), CAM_W = glideCam(KEYS_W, {float: 40});

const mix2 = (p: Pt, q2: Pt, k: number): Pt => [lerp(p[0], q2[0], k), lerp(p[1], q2[1], k)];
const wob = (t: number, at: number, amp: number, f = 1.5, decay = 2.6) => (t < at ? 0 : amp * Math.exp(-(t - at) * decay) * Math.sin(2 * Math.PI * f * (t - at)));
/** spring in at `at`, pop out (grow a touch, shrink to nothing) at `out`. */
const inOut = (t: number, at: number, out = 1e9, k = 1.2) => {
  const qi = ae.spring(t, at, k);
  if (t < out) return qi;
  const qo = ae.in(t, out, out + 0.28);
  return qi * (1 + 0.15 * Math.sin(Math.PI * Math.min(1, qo * 1.6))) * (1 - qo);
};

// =====================================================================================================
// A — the sleeper's room
// =====================================================================================================
const BED = {x: 630, floor: 1510, w: 680, top: 210};
const MAT_TOP = BED.floor - BED.top;
const SL = {x: 610, y: 1250, s: 0.72, seed: 3};
const HIP = 350 * SL.s;
const BUB = {laptop: {x: 560, y: 700, r: 190}, list: {x: 880, y: 880, r: 118}, done: {x: 1004, y: 1104, r: 52}};
const sleeperA = (t: number) => -84 + wob(t, Q.shock, 3, 1.2, 2);
const sleeperPose = (t: number): BatinPose => {
  const L = CAST.sleeper;
  return {
    hands: {L: restHand(L, 'L'), R: restHand(L, 'R')}, shapes: {L: 'hold', R: 'hold'}, bend: {L: 'down', R: 'down'}, tilt: 10, turn: 0.2,
    look: t < Q.lap ? [0.2, 0.1] : [0.9, 0.35], mood: t < Q.lap ? 'neutral' : t < Q.shock ? 'worried' : 'shock',
  };
};
const slHead = (t: number): Pt => {
  const p = bodyWorld(headOf(CAST.sleeper), 0, HIP, SL.s, t, SL.seed, 0, 0.6);
  const r = rot(p, sleeperA(t));
  return [SL.x + r[0], SL.y + r[1]];
};
const Notebook: React.FC<{x: number; y: number; r: number}> = ({x, y, r}) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`}>
    <path d={rectD(-30, -38, 60, 76)} fill={NOTE_YELLOW} stroke={BNK.ink} strokeWidth={3.6} strokeLinejoin="round" />
    <path d={rectD(-30, -38, 10, 76)} fill={BNK.terra} stroke={BNK.ink} strokeWidth={3} />
  </g>
);
const Pen: React.FC<{x: number; y: number; r: number; s?: number}> = ({x, y, r, s = 1}) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M -4 -44 L 4 -44 L 4 0 L 0 10 L -4 0 Z" fill={BNK.navy} stroke={BNK.ink} strokeWidth={3} strokeLinejoin="round" />
  </g>
);

const RegionA: React.FC<{t: number}> = ({t}) => {
  const d = (a0: number, b0: number) => ae.ease(t, a0 - 0.55, b0 - 0.45); // the room is already half drawn on frame 0
  const lampOn = cl(ae.out(t, 0.8, 1.3));
  const head = slHead(t);
  const from: Pt = [head[0] + 30, head[1] - 50];
  const dotsQ = (at0: number) => ae.ease(t, at0 - 0.35, at0);
  const grow = 1 + 0.12 * ae.back(t, Q.shock - 0.05, Q.shock + 0.35);
  const ring = (k: number) => ae.ease(t, Q.shock + k * 0.12, Q.shock + 0.45 + k * 0.12);
  return (
    <g>
      <WallBlob uid="wallA" x={560} y={980} w={1270} h={1140} color="#D3D7DC" q={d(-0.5, 0.45)} seed={2} />
      <path d={rectD(-200, BED.floor, 1500, 130)} fill={BNK.stain} opacity={cl(d(0, 0.5) * 3)} />
      <Ink d={`M -200 ${BED.floor} L 1300 ${BED.floor + 2}`} q={d(-0.2, 0.6)} w={4.5} />
      {[0, 1].map((k) => <Ink key={k} d={`M ${-100 + k * 80} ${BED.floor + 44 + k * 36} L ${1200 - k * 60} ${BED.floor + 46 + k * 36}`} q={d(0.1 + k * 0.1, 0.8 + k * 0.1)} w={2.6} />)}
      <Sketch uid="winA" parts={nightWindowParts(230, 320)} x={160} y={900} draw={d(-0.4, 0.5)} fill={d(0.2, 0.7)} box={[-170, 170, -370, 20]} />
      <WallClock uid="clkA" x={985} y={590} r={60} draw={d(-0.2, 0.6)} fill={d(0.3, 0.8)} hour={1.15 + t / 60} />
      <Sketch uid="nsA" parts={nightstandParts(150, 250)} x={165} y={BED.floor} draw={d(0.0, 0.7)} fill={d(0.45, 0.9)} box={[-90, 90, -280, 10]} />
      <Lamp uid="lampA" x={140} y={BED.floor - 264} s={0.92} draw={d(0.1, 0.8)} fill={d(0.5, 1.0)} on={lampOn} />
      <Sketch uid="bedB" parts={bedBackParts(BED.w, BED.top, BNK.white)} x={BED.x} y={BED.floor} draw={d(-0.3, 0.6)} fill={d(0.3, 0.9)} box={[-400, 400, -480, 10]} />
      <defs><clipPath id="dSlClip"><rect x={-400} y={0} width={2000} height={MAT_TOP + 40} /></clipPath></defs>
      <g clipPath="url(#dSlClip)"><g transform={`translate(${SL.x} ${SL.y}) rotate(${sleeperA(t)})`}>
        <Person look={CAST.sleeper} pose={sleeperPose(t)} t={t} x={0} y={HIP} s={SL.s} uid="dSleeper" seed={SL.seed} draw={ae.ease(t, 0.0, 0.7)} fill={ae.ease(t, 0.5, 0.95)} shadow={false} idle={0.6} />
      </g></g>
      <Sketch uid="bedF" parts={bedFrontParts(BED.w, BED.top)} x={BED.x} y={BED.floor} draw={d(-0.2, 0.7)} fill={d(0.35, 0.95)} box={[-400, 400, -340, 10]} />
      <Blanket uid="blkA" x0={BED.x - BED.w / 2} x1={BED.x + BED.w / 2 - 20} top={MAT_TOP} hipX={SL.x} q={0} draw={d(0.3, 1.1)} fill={d(0.8, 1.3)} t={t} color={BNK.teal} />
      {d(0.9, 1.3) > 0 && (
        <g opacity={cl(d(0.9, 1.3) * 3)}>
          <Notebook x={742} y={1194} r={-70} />
          <Pen x={764} y={1188} r={-60} s={0.8} />
        </g>
      )}
      {/* thought bubbles: unfinished tasks big, the finished ones tiny and grey */}
      <Bubble uid="dbL" x={BUB.laptop.x} y={BUB.laptop.y} r={BUB.laptop.r} q={inOut(t, Q.lap, 1e9, 1.1) * grow} from={from} dots={dotsQ(Q.lap)} t={t} seed={2}>
        <Laptop uid="dlap" draw={ae.ease(t, Q.lap + 0.05, Q.lap + 0.6)} fill={ae.ease(t, Q.lap + 0.35, Q.lap + 0.75)} done={0.5 * ae.out(t, Q.lap + 0.4, Q.list + 0.3)} s={0.92} />
        <HandLabel uid="dblm" x={0} y={110} anchor="middle" text="belum kelar" q={ae.ease(t, Q.list - 0.1, Q.list + 0.4)} size={40} color={BNK.accent} />
      </Bubble>
      <Bubble uid="dbC" x={BUB.list.x} y={BUB.list.y} r={BUB.list.r} q={inOut(t, Q.list, 1e9, 1.2) * grow} from={from} dots={dotsQ(Q.list)} t={t} seed={5}>
        <Checklist uid="dcl" items={['cucian', 'email dosen', 'bayar kos']} checks={[0, 0, 0]} draw={ae.ease(t, Q.list, Q.list + 0.6)} fill={ae.ease(t, Q.list + 0.3, Q.list + 0.7)} s={0.74} />
      </Bubble>
      <Bubble uid="dbD" x={BUB.done.x} y={BUB.done.y} r={BUB.done.r} q={inOut(t, Q.done, 1e9, 1.3) * (1 - 0.25 * ae.ease(t, Q.grey, Q.grey + 0.4))} t={t} seed={8} rim="#9A9387" rimW={4}>
        <Checklist uid="ddl" items={['mandi', 'makan']} checks={[ae.ease(t, Q.done + 0.15, Q.grey), ae.ease(t, Q.done + 0.3, Q.grey + 0.15)]}
          draw={ae.ease(t, Q.done, Q.done + 0.4)} fill={ae.ease(t, Q.done + 0.2, Q.done + 0.5)} grey={ae.ease(t, Q.grey, Q.grey + 0.2)} s={0.4} />
      </Bubble>
      {[BUB.laptop, BUB.list].map((b, k) => {
        const q = ring(k);
        if (q <= 0) return null;
        const R = b.r * grow + 22;
        const [px, py] = [b.x, b.y + wiggle(t, 0.28, 4, k ? 5 : 2)];
        return <Ink key={k} d={`M ${px + R} ${py - 10} C ${px + R} ${py - R * 1.1} ${px - R * 1.05} ${py - R} ${px - R} ${py + 8} C ${px - R * 0.96} ${py + R * 1.02} ${px + R * 1.06} ${py + R} ${px + R + 4} ${py - 30}`} q={q} w={6} c={BNK.accent} />;
      })}
    </g>
  );
};

// =====================================================================================================
// B — the café (Berlin, 1920s). Local coords: floor y = 1500.
// =====================================================================================================
const CAFE_FLOOR = 1500;
const TABLE_TOP = CAFE_FLOOR - 250;
const WAITER = {x: 610, y: CAFE_FLOOR, s: 0.86, seed: 21};
const BLUMA_C = {x: 175, y: CAFE_FLOOR + 80, s: 0.8, seed: 31};
const GUESTS = [{x: 905, y: CAFE_FLOOR + 80, s: 0.8, seed: 41}, {x: 1085, y: CAFE_FLOOR + 80, s: 0.8, seed: 47}];
const ORDERS: Array<{kind: 'kopi' | 'kue' | 'teh' | 'pretzel'; x: number; y: number; to: number}> = [
  {kind: 'kopi', x: 480, y: 750, to: 0}, {kind: 'kue', x: 600, y: 644, to: 0}, {kind: 'teh', x: 760, y: 664, to: 1}, {kind: 'pretzel', x: 880, y: 792, to: 1},
];
const waiterPose = (t: number): BatinPose => {
  const restL = restHand(CAST.waiter, 'L');
  const qT = ae.back(t, Q.hafal - 0.1, Q.hafal + 0.25) * (1 - ae.ease(t, Q.semua + 0.1, Q.semua + 0.45));
  const qOpen = ae.back(t, Q.semua + 0.1, Q.pesanan + 0.1) * (1 - ae.ease(t, Q.selama, Q.selama + 0.3));
  const qWag = ae.out(t, Q.selama, Q.selama + 0.25) * (1 - ae.ease(t, Q.begitu - 0.1, Q.begitu + 0.2));
  const qScr = ae.out(t, Q.lupa + 0.1, Q.lupa + 0.45);
  let hL = restL;
  hL = mix2(hL, [-46, -716], qT);
  hL = mix2(hL, [-170, -520], qOpen);
  hL = mix2(hL, [-120, -600 + Math.sin((t - Q.selama) * 2 * Math.PI * 2.2) * 10], qWag);
  hL = mix2(hL, [-56 + wiggle(t, 1.1, 6, 3), -760], qScr);
  const lookGuest = ae.out(t, Q.begitu - 0.05, Q.begitu + 0.3);
  return {
    hands: {L: hL, R: [158, -588]}, bend: {R: 'down'}, shapes: {L: qWag > 0.4 ? 'point' : qOpen > 0.4 ? 'palm' : qT > 0.5 ? 'point' : 'open', R: 'palm'},
    mood: t < Q.hafal ? 'smile' : t < Q.begitu ? 'smug' : t < Q.lupa ? 'neutral' : 'hmm',
    look: mix2([-0.2, -0.1], [0.9, 0.2], lookGuest), turn: lerp(-0.1, 0.25, lookGuest), tilt: lerp(-3, 4, qScr) + (qT > 0.5 ? -4 : 0),
  };
};
const blumaPose = (t: number): BatinPose => {
  const watch = ae.out(t, Q.watch, Q.watch + 0.4);
  const write = ae.ease(t, Q.hafal, Q.hafal + 0.4) * (1 - ae.ease(t, Q.lupa + 0.3, Q.lupa + 0.6));
  const restL = restHand(CAST.bluma, 'L');
  const hL = mix2(restL, [40 + Math.sin(t * 2 * Math.PI * 3.4) * 4 * write, -440 + Math.sin(t * 2 * Math.PI * 2.3) * 3 * write], write);
  return {
    hands: {L: hL, R: [70, -430]}, shapes: {L: 'hold', R: 'hold'},
    mood: t < Q.bluma ? 'smile' : t < Q.watch ? 'proud' : t < Q.lupa + 0.2 ? 'think' : 'grin',
    look: mix2([0.2, 0], [0.95, -0.35], watch), turn: lerp(0.1, 0.32, watch), tilt: lerp(0, -3, watch),
  };
};
const guestPose = (t: number, i: number): BatinPose => {
  const L = CAST.guests[i];
  const pay = i === 0 ? ae.back(t, Q.begitu - 0.05, Q.dibayar - 0.02) * (1 - ae.ease(t, Q.dibayar + 0.35, Q.lupa + 0.4)) : 0;
  const sip = i === 1 ? ae.ease(t, Q.semua, Q.semua + 0.5) * (1 - ae.ease(t, Q.selama + 0.5, Q.begitu + 0.3)) : 0;
  const hR = mix2(mix2(restHand(L, 'R'), [86, -380], 0.6), [-10, -330], pay);
  const hL = mix2(mix2(restHand(L, 'L'), [-80, -380], 0.6), [-40, -560], sip);
  return {
    hands: {L: hL, R: hR}, shapes: {L: 'hold', R: pay > 0.4 ? 'palm' : 'open'},
    mood: i === 0 ? (t < Q.begitu ? 'neutral' : 'smile') : t < Q.lupa ? 'smile' : 'grin',
    look: i === 0 ? [-0.7, 0] : [-0.8, -0.1], turn: i === 0 ? -0.2 : -0.3, tilt: i === 1 ? -3 + sip * 6 : 0,
  };
};
const TeaCup: React.FC<{x: number; y: number}> = ({x, y}) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M -18 -22 h 36 v 16 q 0 12 -12 12 h -12 q -12 0 -12 -12 Z" fill={BNK.white} stroke={BNK.ink} strokeWidth={3.4} strokeLinejoin="round" />
    <path d="M 18 -18 q 12 0 12 9 q 0 9 -12 9" fill="none" stroke={BNK.ink} strokeWidth={3} />
  </g>
);

const RegionB: React.FC<{t: number; wide: boolean}> = ({t, wide}) => {
  const c0 = TR.ab[0] - 0.25; // the café draws on while the camera glides to it
  const d = (o: number, len = 0.6) => ae.ease(t, c0 + o, c0 + o + len);
  const f = (o: number) => ae.ease(t, c0 + o + 0.4, c0 + o + 0.75);
  const linkQ = (i: number) => ae.ease(t, Q.semua + 0.15 + i * 0.12, Q.pesanan + 0.3 + i * 0.12) * (1 - ae.ease(t, Q.lupa + i * 0.1, Q.lupa + 0.25 + i * 0.1));
  const coins = ae.spring(t, Q.dibayar, 1.4);
  const sight = ae.ease(t, Q.watch + 0.1, Q.hafal + 0.2) * (1 - ae.ease(t, Q.lupa + 0.3, Q.lupa + 0.6));
  const bEye = bodyWorld([headOf(CAST.bluma)[0] + 20, headOf(CAST.bluma)[1]], BLUMA_C.x, BLUMA_C.y, BLUMA_C.s, t, BLUMA_C.seed);
  const wHead = bodyWorld(headOf(CAST.waiter), WAITER.x, WAITER.y, WAITER.s, t, WAITER.seed);
  const seated = (k: string, look: BatinLook, pose: BatinPose, P: {x: number; y: number; s: number; seed: number}, draw: number, fill: number, chairX: number) => (
    <g key={k}>
      <Sketch uid={`dch${k}`} parts={chairParts(400)} x={chairX} y={CAFE_FLOOR} draw={draw} fill={fill} box={[-70, 70, -410, 10]} />
      <defs><clipPath id={`dclip${k}`}><rect x={P.x - 300} y={P.y - 900} width={600} height={TABLE_TOP + 2 - (P.y - 900)} /></clipPath></defs>
      <g clipPath={`url(#dclip${k})`}>
        <Person look={look} pose={pose} t={t} x={P.x} y={P.y} s={P.s} uid={`dp${k}`} seed={P.seed} draw={draw} fill={fill} shadow={false} />
      </g>
    </g>
  );
  // "Konon... 1920-an": above the café in portrait, in a left text column in landscape
  const konon = wide ? {x: -730, y: 700, nx: -520, ny: 860} : {x: 250, y: 220, nx: 400, ny: 330};
  return (
    <g>
      <WallBlob uid="dwallB" x={600} y={840} w={1720} h={1360} color="#EBD9BB" q={ae.ease(t, c0 - 0.1, c0 + 0.6)} seed={5} />
      <HandLabel uid="dkonon" x={konon.x} y={konon.y} text="Konon..." q={ae.ease(t, Q.konon - 0.05, Q.konon + 0.5)} size={70} color="#6B625A" />
      <HandLabel uid="d1920" x={konon.nx} y={konon.ny} anchor="middle" text="1920-an" q={ae.ease(t, Q.n1920 - 0.05, Q.n1920 + 0.45)} size={wide ? 104 : 88} color={BNK.accent} under={ae.ease(t, Q.n1920 + 0.4, Q.n1920 + 0.7)} />
      <HangLamp uid="dhl1" x={130} y={30} len={300} draw={d(0.1)} fill={f(0.1)} t={t} seed={1} />
      <HangLamp uid="dhl2" x={1080} y={30} len={330} draw={d(0.25)} fill={f(0.25)} t={t} seed={4} color={BNK.teal} />
      <Sketch uid="dcwin" parts={cafeWindowParts(480, 440)} x={740} y={1040} draw={d(0)} fill={f(0)} box={[-280, 280, -470, 30]}>
        {d(0) > 0.6 && <text x={0} y={-330} textAnchor="middle" fontFamily="'Btn Head', sans-serif" fontSize={50} fill={BNK.brown} letterSpacing={8} opacity={cl((d(0) - 0.6) * 4)}>KAFFEE</text>}
      </Sketch>
      <WallClock uid="dclkB" x={1078} y={720} r={50} draw={d(0.35)} fill={f(0.35)} hour={4.3 + t / 90} color={BNK.paperLite} />
      <Plant uid="dplB" x={-120} y={CAFE_FLOOR} s={1.0} t={t} draw={d(0.4)} fill={f(0.4)} />
      <CheckerFloor uid="dchk" x0={-300} x1={1500} y={CAFE_FLOOR} q={d(0.1, 0.9)} />
      {ORDERS.map((o, i) => {
        const q = linkQ(i);
        if (q <= 0) return null;
        const tx = GUESTS[o.to].x + (i % 2 ? 26 : -26), ty = TABLE_TOP - 8;
        return <path key={i} d={`M ${o.x} ${o.y} Q ${(o.x + tx) / 2 + 60} ${(o.y + ty) / 2 - 80} ${tx} ${ty}`} fill="none" stroke={BNK.accent} strokeWidth={3.6} strokeDasharray="10 12" strokeLinecap="round" opacity={cl(q * 3)} />;
      })}
      {seated('bl', CAST.bluma, blumaPose(t), BLUMA_C, ae.ease(t, 2.6, 3.2), ae.ease(t, 3.05, 3.4), 130)}
      {CAST.guests.map((g, i) => seated(`g${i}`, g, guestPose(t, i), GUESTS[i], d(0.3 + i * 0.12), f(0.3 + i * 0.12), GUESTS[i].x - 20))}
      <Sketch uid="dtbl1" parts={cafeTableParts(240, 250)} x={170} y={CAFE_FLOOR} draw={d(0.2)} fill={f(0.2)} box={[-150, 150, -290, 10]} />
      <Sketch uid="dtbl2" parts={cafeTableParts(380, 250, BNK.white, false)} x={995} y={CAFE_FLOOR} draw={d(0.3)} fill={f(0.3)} box={[-210, 210, -290, 10]} />
      {d(0.6) > 0.5 && <TeaCup x={1060} y={TABLE_TOP - 2} />}
      {coins > 0.01 && [0, 1, 2].map((k) => (
        <g key={k} transform={`translate(${900 + k * 4} ${TABLE_TOP - 6 - k * 9}) scale(${cl(ae.spring(t, Q.dibayar + k * 0.06, 1.4))})`}>
          <ellipse rx={22} ry={8} fill={BNK.mustard} stroke={BNK.ink} strokeWidth={3.4} />
        </g>
      ))}
      <Person look={CAST.waiter} pose={waiterPose(t)} t={t} x={WAITER.x} y={WAITER.y} s={WAITER.s} uid="dwaiter" seed={WAITER.seed}
        draw={ae.ease(t, Q.kafe - 0.3, Q.kafe + 0.4)} fill={ae.ease(t, Q.kafe + 0.2, Q.kafe + 0.6)} />
      <SignBoard uid="dsign" x={740} y={wide ? 470 : 420} title="CAFÉ BERLIN" q={seg(t, Q.berlin - 0.1, Q.berlin + 0.7)} t={t} w={500} />
      <HandLabel uid="dbz" x={185} y={874} text="Bluma Zeigarnik" q={ae.ease(t, Q.bluma - 0.05, Q.bluma + 0.5)} size={46} under={ae.ease(t, Q.bluma + 0.45, Q.bluma + 0.75)} />
      {sight > 0 && <path d={`M ${bEye[0] + 30} ${bEye[1] - 6} Q ${(bEye[0] + wHead[0]) / 2} ${bEye[1] - 140} ${wHead[0] - 60} ${wHead[1] - 10}`} fill="none" stroke={BNK.ink} strokeWidth={4}
        strokeDasharray="2 14" strokeLinecap="round" opacity={cl(sight * 2)} />}
      {ORDERS.map((o, i) => {
        const at = Q.semua + i * 0.14;
        return (
          <g key={i}>
            <Bubble uid={`dord${i}`} x={o.x} y={o.y} r={64} q={inOut(t, at, Q.lupa + i * 0.1, 1.3)} t={t} seed={20 + i} rimW={4.5}><OrderIcon kind={o.kind} q={1} /></Bubble>
            <Burst x={o.x} y={o.y} q={seg(t, Q.lupa + i * 0.1 + 0.18, Q.lupa + i * 0.1 + 0.75)} r={58} n={4} a0={-Math.PI / 2} spread={Math.PI * 1.5} w={4} />
          </g>
        );
      })}
      <HandLabel uid="dhafal" x={wide ? 1260 : 200} y={wide ? 640 : 560} text="hafal semua!" q={ae.ease(t, Q.hafal, Q.semua + 0.4)} size={52} />
      <HandLabel uid="dblmbyr" x={wide ? 1260 : 1010} y={wide ? 740 : 560} anchor={wide ? 'start' : 'end'} text="belum dibayar" q={ae.ease(t, Q.belum, Q.belum + 0.45)} size={52} color={BNK.accent} under={ae.ease(t, Q.belum + 0.35, Q.belum + 0.65)} />
      <QMark x={wHead[0] + 70} y={wHead[1] - 120} t={t} at={Q.lupa + 0.3} s={1.2} seed={3} />
    </g>
  );
};

// =====================================================================================================
// F — the brain sends the bill, then stamps it DICATAT. Local coords: brain feet at (360, 1450).
// =====================================================================================================
const BR = {x: 360, y: 1450, s: 1.45, seed: 71};
const INV: Pt = [270, -150]; // invoice centre in brain-local units (drawn BEHIND the brain so the stamp lands on top)
const INV_S = 0.84;
const SPOT: Pt = [INV[0] + 6.1, INV[1] + 39.2]; // the stamp spot on the invoice (rotated −4°, scaled)
const HIT: Pt = [SPOT[0], SPOT[1] - 70]; // hand position whose stamp face lands on SPOT (stamp hangs 70 below the hand)
const brainPose = (t: number): BrainPose => {
  const raise = ae.antic(t, Q.raise, Q.slam - 0.12);
  const slam = ae.in(t, Q.slam - 0.14, Q.slam);
  const lift = ae.out(t, Q.slam + 0.1, Q.slam + 0.45);
  const point = ae.back(t, Q.show - 0.1, Q.show + 0.2) * (1 - ae.ease(t, Q.raise - 0.22, Q.raise));
  const HOLD: Pt = [190, -170]; // holds the stamp well above the floor (the antic dip never pushes it into the ground)
  let hR: Pt = mix2([168, -96], HOLD, ae.ease(t, Q.raise - 0.22, Q.raise));
  hR = mix2(hR, [INV[0] - 60, INV[1] - 30], point);
  hR = mix2(hR, [HIT[0] + 40, HIT[1] - 190], raise);
  hR = mix2(hR, HIT, slam);
  hR = mix2(hR, [HIT[0] + 30, HIT[1] - 110], lift);
  hR = mix2(hR, HOLD, ae.ease(t, Q.slam + 0.45, Q.slam + 0.85));
  const up = ae.back(t, Q.otakmu + 0.2, Q.otakmu + 0.5) * (1 - ae.ease(t, Q.merge - 0.1, Q.merge + 0.2));
  const hL = mix2([-168, -96], [-150, -340], up);
  return {
    hands: {L: hL, R: hR}, point: {R: point > 0.5}, look: t < Q.merge ? [-0.3, -0.6] : t < Q.slam ? [0.9, 0.3] : [0, 0.2],
    mood: t < Q.otakmu + 0.3 ? 'neutral' : t < Q.show ? 'smug' : t < Q.slam + 0.1 ? 'stern' : 'happy',
    tilt: wob(t, Q.show, 4, 1.4, 3) + (t > Q.slam ? 3 * ae.ease(t, Q.slam + 0.3, Q.slam + 0.8) : 0), squash: 0.06 * Math.max(0, wob(t, Q.slam, 1, 2.2, 5)),
  };
};
const RegionF: React.FC<{t: number; wide: boolean}> = ({t, wide}) => {
  const f0 = TR.bf[0] + 0.1;
  const toW = (p: Pt): Pt => [BR.x + p[0] * BR.s, BR.y + p[1] * BR.s];
  const inv = toW(INV);
  const invQ = ae.spring(t, Q.show - 0.05, 1.2);
  const stamped = seg(t, Q.slam, Q.slam + 0.5);
  const stampQ = ae.spring(t, Q.raise - 0.12, 1.4);
  const rx = wide ? 420 : 300;
  const orbit = (i: number): Pt => {
    const a = t * 0.5 + (i * Math.PI * 2) / 3;
    const p: Pt = [BR.x + Math.cos(a) * rx, 880 + Math.sin(a) * 110];
    return mix2(p, inv, ae.in(t, Q.merge + i * 0.06, Q.show + i * 0.06));
  };
  const spot = toW(SPOT);
  const colX = wide ? 1130 : 110;
  return (
    <g>
      <WallBlob uid="dwallF" x={wide ? 760 : 580} y={wide ? 980 : 900} w={wide ? 1760 : 1240} h={wide ? 1300 : 1400} color="#EFD9D3" q={ae.ease(t, f0 - 0.3, f0 + 0.4)} seed={12} />
      <HandLabel uid="dotakmu" x={colX} y={wide ? 820 : 470} text="otakmu" q={ae.ease(t, Q.otakmu, Q.otakmu + 0.5)} size={84} under={ae.ease(t, Q.otakmu + 0.45, Q.otakmu + 0.75)} />
      <HandLabel uid="dbukan" x={colX} y={wide ? 910 : 560} text="lagi nagih..." q={ae.ease(t, Q.otakmu + 0.3, Q.otakmu + 0.8)} size={50} color="#6B625A" />
      <Ink d={`M ${BR.x - 560} ${BR.y} L ${BR.x + 720} ${BR.y + 2}`} q={ae.ease(t, f0 + 0.1, f0 + 0.8)} w={4.5} />
      {invQ > 0.01 && (
        <g transform={`translate(${inv[0]} ${inv[1]}) rotate(${wob(t, Q.slam, 3, 2, 4)})`}>
          <Invoice q={cl(invQ)} s={INV_S * BR.s * (0.8 + 0.2 * invQ)} rot={-4} stamp={stamped} />
        </g>
      )}
      <BrainBuddy look={CAST.brain} pose={brainPose(t)} t={t} x={BR.x} y={BR.y} s={BR.s} uid="dbrain" seed={BR.seed}
        draw={ae.ease(t, f0 + 0.1, f0 + 0.75)} fill={ae.ease(t, f0 + 0.55, f0 + 0.95)}
        holdR={stampQ > 0.01 ? <g transform={`translate(0 70) scale(${cl(stampQ)})`}><RubberStamp q={1} s={0.82} /></g> : undefined} />
      {['bab 2', 'email', 'cucian'].map((tx, i) => {
        const p = orbit(i);
        const q = ae.spring(t, Q.otakmu + 0.1 + i * 0.12, 1.2) * (1 - 0.85 * ae.in(t, Q.merge + i * 0.06, Q.show + i * 0.06));
        if (t > Q.show + 0.1 + i * 0.06) return null;
        return (
          <Bubble key={i} uid={`dorb${i}`} x={p[0]} y={p[1]} r={62} q={q} t={t} seed={40 + i} rimW={4}>
            <text x={0} y={12} textAnchor="middle" fontFamily="'Btn Hand', cursive" fontWeight={700} fontSize={32} fill={BNK.ink}>{tx}</text>
          </Bubble>
        );
      })}
      <Burst x={spot[0]} y={spot[1]} q={seg(t, Q.slam, Q.slam + 0.6)} r={150} n={5} a0={-Math.PI / 2} spread={2.6} c={BNK.accent} />
      <BigWord x={wide ? 1340 : 720} y={wide ? 1100 : 760} text="NAGIH!" q={ae.back(t, Q.show, Q.show + 0.35)} size={wide ? 104 : 110} color={BNK.accent} rot={-6} />
    </g>
  );
};

// =====================================================================================================
// the canvas
// =====================================================================================================
const STAINS: Array<[number, number, number]> = [[1300, 300, 300], [-100, 1900, 280], [1300, 2100, 260], [-160, 4100, 300], [1250, 4300, 280], [2600, 1700, 260], [3500, 400, 280], [5000, 1500, 260], [-700, 400, 240]];
const ARROWS = (wide: boolean): Array<[Pt, Pt, Pt, Pt]> => wide
  ? [[[1230, 1250], [1420, 1400], [1560, 1250], [1640, 1060]], [[3720, 1240], [3880, 1400], [4000, 1180], [4060, 1010]]]
  : [[[930, 1650], [1110, 1760], [1060, 1930], [860, 1990]], [[1140, 3420], [1300, 3600], [1150, 3800], [920, 3850]]];

const Scene: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const o = OFF(fr.wide);
  const cam: InkCam = (fr.wide ? CAM_W : CAM_P)(t);
  const v = (b: Box, off: Pt) => inView(cam, shiftBox(b, off), fr.W, fr.H);
  const arrows = ARROWS(fr.wide);
  const g = (p: Pt, el: React.ReactNode) => <g transform={`translate(${p[0]} ${p[1]})`}>{el}</g>;
  return (
    <InkCanvas cam={cam} stains={STAINS}>
      {v(BOX.B, o.B) && g(o.B, <RegionB t={t} wide={fr.wide} />)}
      {v(BOX.F, o.F) && g(o.F, <RegionF t={t} wide={fr.wide} />)}
      {v(BOX.A, o.A) && g(o.A, <RegionA t={t} />)}
      {[TR.ab, TR.bf].map((tr, i) => {
        const q = ae.ease(t, tr[0] - 0.12, tr[1] - 0.12);
        if (q <= 0) return null;
        const P = arrows[i];
        const e = bez(...P, 1);
        return <Arrow key={i} d={bezD(...P)} q={q} end={e.p} dir={e.a} c={i ? BNK.accent : undefined} />;
      })}
    </InkCanvas>
  );
};

export const BatinDemo: React.FC = () => {
  const fr = useFrame();
  const t = useCurrentFrame() / useVideoConfig().fps;
  const ready = useBatinFonts();
  if (!ready) return <AbsoluteFill style={{background: BNK.paper}} />;
  return (
    <AbsoluteFill style={{background: BNK.paper, overflow: 'hidden'}}>
      <MotionBlur t={t} active={within(t, BLUR)} samples={10} shutter={0.8} render={(tt) => <Scene t={tt} />} />
      {fr.wide
        ? <TitleBand t={t} lines={['KENAPA TUGAS YANG', 'BELUM SELESAI', 'TERUS KEPIKIRAN?']} inAt={-0.6} outAt={1.85} left={110} width={700} top={320} size={72} align="left" hl="BELUM SELESAI" />
        : <TitleBand t={t} lines={['KENAPA TUGAS YANG', 'BELUM SELESAI', 'TERUS KEPIKIRAN?']} inAt={-0.6} outAt={1.85} top={110} size={94} hl="BELUM SELESAI" />}
      <Caption t={t} pages={PAGES} />
    </AbsoluteFill>
  );
};
