import React from 'react';
import {AbsoluteFill, Easing, interpolate} from 'remotion';
import {CaptionPage} from '../../components/WordCaptions';
import {useFrame, useTime} from '../shared';
import {ae, MotionBlur, wiggle, within} from '../motion';
import {
  Arrow, Caption, clamp01, CU, Critter, CUAN_CAST, CuanLook, CuanPose, drawOn, HAND, kaya, Letters, MarkerLine, Pt, Slam, Sparkle, wEll, wLine,
} from './kit';
import {
  Axes, CamKey, camView, CoinArc, CoinFace, CoinHeap, Coconut, framed, Gerobak, Gorengan, Hut, IslandLand, Mark, mixP, Page, Palm, Poof, PriceBoard,
  PriceTag, PrintPress, Rays, Sea, Shot, Spatula, toScreen, track,
} from './sets';

// CUAN StyleGallery demo (8 s QA sheet, never a delivery) — the look's signature moves in one run:
// a gorengan cart, the price board flips Rp1.000 → Rp2.000 ("×2" slam) → HARD CUT to the deadpan close-up: the coin in
// Kapi's hand shrinks and sweats ("UANGNYA.") → sideways glide (motion blur) to the island: the chief yanks the cloth off
// a giant printing press, jumps onto its lever, coins spew in arcs and the counter ticks 10 → 20 → the camera glides to
// four islanders of four species (the casting system) who turn "kaya" with a poof (shades + gold chain) → glide up to the
// marker chart: "INFLASI*" slams, a thick red line shoots off the top of the frame, Kapi looks up, deadpan.
// Landscape (Look-CUAN-Wide): the same worlds through framed() cameras re-posed for 16:9 — the visual sits in the left
// two thirds, hand-lettered titles in a right-hand column; the island shows press, chief and crowd in one wide shot.
// Flat colours only; every outline seeded once (no boil); the camera always glides (PCHIP tracks + handheld drift).

// ===== CAST: change a character = change its line =====
const CAST = {
  buyer: CUAN_CAST.kapi,
  seller: CUAN_CAST.tukangGorengan,
  chief: CUAN_CAST.kepalaPulau,
  crowd: [CUAN_CAST.mangOjol, CUAN_CAST.buSiti, CUAN_CAST.ayamJago, CUAN_CAST.akuntan] as CuanLook[],
  /** back row: one base look, three shirts */
  back: [{...CUAN_CAST.warga, outfitColor: '#3E8ED0'}, {...CUAN_CAST.warga, outfitColor: '#7B5BB8', fur: '#9C6A44', headwear: 'caping', hatColor: '#E2B65A'},
    {...CUAN_CAST.warga, outfitColor: '#3EA65A'}] as CuanLook[],
};

// ===== fake VO words (the demo has no audio): [first word, last word + 1, page end] =====
const W8: Array<[string, number]> = [
  ['Dulu', 0.05], ['gorengan', 0.28], ['seribu,', 0.58], ['sekarang', 0.94], ['dua', 1.2], ['ribu.', 1.42],
  ['Yang', 1.96], ['berubah?', 2.12], ['Uangnya.', 2.42],
  ['Mesin', 3.82], ['cetak', 4.05], ['nyala:', 4.25], ['cetak', 4.62], ['koin', 4.8], ['baru!', 4.98],
  ['Semua', 5.62], ['merasa', 5.82], ['kaya.', 6.02],
  ['Itu', 6.98], ['inflasi.', 7.1], ['Harga', 7.45], ['ikut', 7.64], ['naik.', 7.8],
];
const PAGE_DEF: Array<[number, number, number]> = [[0, 3, 0.92], [3, 6, 1.88], [6, 9, 3.25], [9, 12, 4.56], [12, 15, 5.56], [15, 18, 6.92], [18, 20, 7.42], [20, 23, 8.05]];
const PAGES: CaptionPage[] = PAGE_DEF.map(([a, b, end]) => ({
  start: W8[a][1], end,
  words: W8.slice(a, b).map(([word, start], k) => ({i: a + k, word, start, end: a + k + 1 < b ? W8[a + k + 1][1] - 0.04 : end})),
}));

// ===== clock (s) =====
const T_FLIP = 1.13, T_X2 = 1.42, CUT = 1.9 - 1 / 120, T_YANG = 1.96, T_UANG = 2.42;
const GL1: [number, number] = [3.2, 3.75]; // close-up → island (sideways glide)
const T_MESIN = 3.9; // cloth flies off the press
const J0 = 4.2, J1 = 4.36, J2 = 4.53, L1 = 4.7; // crouch, jump, hang, lever down
const SPEW = Array.from({length: 10}, (_, i) => L1 + 0.04 + i * 0.05); // one coin per 0.05 s: the counter ticks at 20 Hz max
const ARC = 0.3;
const PAN = [5.55, 6.0] as const; // camera glides from the press to the islanders
const T_KAYA = 6.02;
const GL2: [number, number] = [6.5, 7.0]; // island → chart (camera glides up: the chart's ground + Kapi enter from the top)
const T_INF = 7.1, T_SHOOT = 7.16;
const GLIDE_E = Easing.bezier(0.5, 0, 0.3, 1);
const gq = (t: number, w: [number, number]) => interpolate(t, w, [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: GLIDE_E});
const BLUR: Array<[number, number]> = [GL1, [J1, L1 + 0.12], [PAN[0], PAN[1]], GL2, [T_SHOOT, T_SHOOT + 0.5]];
const pulse = (t: number, a: number, d = 0.12) => (t >= a && t < a + d ? Math.sin(((t - a) / d) * Math.PI) : 0);
const cyc = (t: number, a: number, per: number) => (t < a ? 0 : ((t - a) % per) / per);
const keyed = (t: number, keys: Array<[number, Pt]>, dur = 0.2): Pt => {
  let v = keys[0][1];
  for (let i = 1; i < keys.length; i++) v = mixP(v, keys[i][1], ae.ease(t, keys[i][0], keys[i][0] + dur));
  return v;
};

// ===================================================================== 1+2 — the gorengan cart (wide shot + deadpan close-up)
const G = 1500, CART_X = 515, CART_S = 0.78, KAPI_X = 165, SELL_X = 925;
const CAM_CART: Record<'p' | 'w', CamKey[]> = {
  p: [
    {at: 0, c: {x: 545, y: 1052, s: 1.03}}, {at: CUT - 0.01, c: {x: 551, y: 1040, s: 1.09}},
    {at: CUT, cut: true, c: {x: 120, y: 1150, s: 2.45}}, {at: 2.35, c: {x: 112, y: 1160, s: 2.55}},
    {at: 2.8, c: {x: 100, y: 1178, s: 2.68}}, {at: GL1[1], c: {x: 95, y: 1176, s: 2.76}},
  ],
  w: [
    {at: 0, c: {x: 765, y: 1185, s: 1.06}}, {at: CUT - 0.01, c: {x: 770, y: 1178, s: 1.09}},
    {at: CUT, cut: true, c: {x: 140, y: 1150, s: 1.6}}, {at: 2.35, c: {x: 130, y: 1155, s: 1.66}},
    {at: 2.8, c: {x: 85, y: 1172, s: 1.8}}, {at: GL1[1], c: {x: 80, y: 1172, s: 1.86}},
  ],
};
const BOARD_W: Pt = [CART_X - 40 * CART_S, G - 860 * CART_S + 30];

const CartSet: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const cam = framed(track(t, CAM_CART[fr.pick('p', 'w')]), fr);
  const cu = t >= CUT;
  const flip = ae.ease(t, T_FLIP, T_FLIP + 0.3);
  const boardPop = pulse(t, 0.58, 0.25) * 0.06;
  // Kapi: bakwan up on "ribu", coin up on "yang", the coin shrinks + sweats on "uangnya"
  const lift = ae.antic(t, T_X2 - 0.05, T_X2 + 0.3);
  const liftL = ae.antic(t, T_YANG - 0.02, T_YANG + 0.36);
  const handR = mixP([128, -168], [158, -300], lift);
  const handL = mixP([-124, -168], [-122, -300], liftL);
  const shrink = 1 - 0.45 * ae.back(t, T_UANG, T_UANG + 0.35);
  const coinSq = 1 + pulse(t, T_UANG, 0.3) * 0.18;
  const kPose: CuanPose = {
    handR, handL, bendR: -1, bendL: 1,
    gaze: keyed(t, [[0, [0.6, 0]], [0.62, [0.7, -1]], [T_FLIP + 0.1, [0.8, -0.9]], [T_X2 + 0.3, [0, 0]], [2.08, [-1, -0.4]], [T_UANG + 0.5, [-0.4, 0.3]]]),
    head: -7 * ae.ease(t, 0.5, 0.8) * (1 - ae.ease(t, T_X2, T_X2 + 0.25)) + 4 * ae.back(t, 2.08, 2.38),
    eyes: t > T_X2 + 0.1 ? 'half' : undefined,
    holdR: <g transform="translate(14 -36) rotate(-12)"><Gorengan kind="bakwan" s={0.72} seed={2} /></g>,
    holdL: (
      <g transform={`translate(-4 ${-26 - 40 * shrink}) scale(${coinSq} ${2 - coinSq})`}>
        <CoinFace r={40 * shrink} gaze={keyed(t, [[0, [0, 0]], [T_UANG + 0.1, [0.8, 0.8]]], 0.25)} sweat={cyc(t, T_UANG + 0.25, 1.1)} />
      </g>
    ),
  };
  const st = t * 2 * Math.PI * 0.8;
  const sPose: CuanPose = {
    handR: [150 + Math.sin(st) * 12, -252 + Math.cos(st) * 8], bendR: -1, handL: [-118, -150], gaze: keyed(t, [[0, [0.8, 0.7]], [T_X2, [0.9, -0.2]]]),
    head: wiggle(t, 0.3, 1.5, 4), holdR: <g transform="rotate(-58)"><Spatula len={100} /></g>,
  };
  const board = (
    <g transform={`scale(${1 + boardPop} ${1 - boardPop})`}>
      <PriceBoard a="Rp1.000" b="Rp2.000" flip={flip} w={520} h={230} title="GORENGAN" seed={3} />
    </g>
  );
  const bc = toScreen(cam, BOARD_W);
  const coinS = toScreen(cam, [KAPI_X + handL[0] - 4, G + handL[1] - 26 - 40 * shrink]);
  const col = fr.wide ? 1570 : 0; // landscape: titles live in a right-hand column
  return (
    <Page>
      <g transform={camView(cam, t)}>
        <path d={wLine([-900, G], [2000, G + 4], 1101, 3, 12)} stroke={CU.ink} strokeWidth={7} fill="none" strokeLinecap="round" />
        {[[-560, 1580], [-120, 1560], [260, 1590], [720, 1570], [1080, 1600], [1500, 1575]].map(([x, y], i) => (
          <path key={i} d={wLine([x, y], [x + 60, y - 2], 1110 + i, 1.5)} stroke={CU.greyLine} strokeWidth={6} fill="none" strokeLinecap="round" />
        ))}
        <path d={wEll(CART_X, G - 4, 330, 16, 1102, 0.02)} fill={CU.shadow} />
        <Critter look={CAST.seller} t={t} x={SELL_X} y={G} dir={-1} seed={11} pose={sPose} />
        <g transform={`translate(${CART_X} ${G}) scale(${CART_S})`}>
          <Gerobak t={t} board={board} tinX={-60} />
        </g>
        <Critter look={CAST.buyer} t={t} x={KAPI_X} y={G} seed={3} pose={kPose} />
      </g>
      {!cu && (
        <>
          <Letters text="DULU" x={col || 250} y={fr.pick(330, 250)} size={120} t={t} at={0.04} seed={1201} first={1.12} halo={12} out={0.7} />
          {!fr.wide && <Arrow a={[330, 360]} b={[380, 520]} bend={-40} t={t} at={0.3} seed={1202} w={9} out={0.7} />}
          {fr.wide && <Arrow a={[1420, 250]} b={[bc[0] + 260 * cam.s, bc[1] - 10]} bend={50} t={t} at={0.3} seed={1202} w={9} out={0.7} />}
          {t > 0.58 && t < T_FLIP + 0.1 && (
            <path d={wEll(bc[0], bc[1], 190 * cam.s, 70 * cam.s, 1203, 0.06)} fill="none" stroke={CU.green} strokeWidth={10} strokeLinecap="round"
              {...drawOn(ae.out(t, 0.58, 0.9) * (1 - ae.in(t, T_FLIP - 0.12, T_FLIP + 0.02)))} />
          )}
          <Letters text="SEKARANG" x={col || 330} y={fr.pick(330, 250)} size={110} t={t} at={0.94} seed={1204} first={1.12} halo={12} rate={0.03} />
          {t > T_X2 + 0.05 && (
            <path d={wEll(bc[0], bc[1], 200 * cam.s, 74 * cam.s, 1205, 0.06)} fill="none" stroke={CU.red} strokeWidth={10} strokeLinecap="round" {...drawOn(ae.out(t, T_X2 + 0.05, T_X2 + 0.4))} />
          )}
          <Slam t={t} at={T_X2} x={fr.pick(860, 1590)} y={470} seed={1206} ticks={110}>
            <Letters text="×2" x={0} y={44} size={fr.pick(150, 190)} t={t} at={T_X2} color={CU.red} rate={0} rot={-8} seed={1207} halo={12} />
          </Slam>
          {fr.wide && <Letters text="harga gorengan" x={1570} y={650} size={58} t={t} at={T_X2 + 0.15} seed={1208} rot={-3} halo={8} rate={0.02} />}
        </>
      )}
      {cu && (
        <>
          <Letters text="YANG BERUBAH:" x={fr.pick(540, 450)} y={fr.pick(260, 300)} size={86} t={t} at={T_YANG + 0.06} seed={1214} halo={10} rate={0.03} />
          <Slam t={t} at={T_UANG} x={fr.pick(560, 450)} y={fr.pick(385, 450)} seed={1215} ticks={170}>
            <Letters text="UANGNYA." x={0} y={52} size={150} t={t} at={T_UANG} color={CU.red} rate={0} rot={-3} seed={1216} halo={12} />
          </Slam>
          <Arrow a={fr.pick<Pt>([500, 560], [560, 560])} b={fr.pick<Pt>([coinS[0] + 30, coinS[1] - 110], [coinS[0] - 70, coinS[1] + 10])} bend={fr.pick(40, -50)} t={t} at={T_UANG + 0.25} seed={1217} w={9} />
          <Letters text="(nilainya ngecil)" x={fr.pick(250, 450)} y={fr.pick(490, 620)} size={52} t={t} at={T_UANG + 0.45} seed={1218} halo={8} rate={0.02} rot={-3} />
        </>
      )}
    </Page>
  );
};

// ===================================================================== 3 — the island press + the "kaya" casting swap
const GI = 1170; // press + chief stand at the front of the island
const PRESS: Pt = [1050, GI], PS = 0.9, CHIEF_S = 0.42;
const PIVOT: Pt = [PRESS[0] - 170 * PS, PRESS[1] - 250 * PS], LEVER = 205 * PS;
const CHUTE: Pt = [PRESS[0] + 285 * PS, PRESS[1] - 112 * PS], PHEAP: Pt = [1335, 1210];
const CHIEF0: Pt = [PRESS[0] - 215, GI];
const CROWD_X = [170, 330, 490, 650], CROWD_Y = 1100, CROWD_S = 0.5;
const BACK_X = [250, 410, 570], BACK_Y = 1015, BACK_S = 0.44;
const CAM_ISLAND: Record<'p' | 'w', CamKey[]> = {
  p: [
    {at: GL1[0], c: {x: 1150, y: 960, s: 1.22}}, {at: 4.4, c: {x: 1100, y: 950, s: 1.27}},
    {at: 4.95, c: {x: 1090, y: 968, s: 1.24}}, {at: PAN[0], c: {x: 1094, y: 972, s: 1.23}},
    {at: PAN[1], c: {x: 410, y: 870, s: 1.66}}, {at: GL2[1], c: {x: 404, y: 866, s: 1.74}},
  ],
  w: [
    {at: GL1[0], c: {x: 900, y: 930, s: 0.95}}, {at: 4.4, c: {x: 922, y: 925, s: 0.99}},
    {at: PAN[0], c: {x: 955, y: 930, s: 1.0}}, {at: PAN[1], c: {x: 520, y: 960, s: 1.3}}, {at: GL2[1], c: {x: 502, y: 958, s: 1.38}},
  ],
};
const leverAng = (t: number) => {
  const pull = ae.in(t, J2, L1);
  const bounce = t > L1 ? Math.sin((t - L1) * 22) * Math.exp(-(t - L1) * 9) * 4 : 0;
  return -35 - 75 * pull + bounce;
};
const handleAt = (la: number): Pt => {
  const r = (la * Math.PI) / 180;
  return [PIVOT[0] + Math.sin(r) * LEVER, PIVOT[1] - Math.cos(r) * LEVER];
};
/** the chief: yanks the cloth, crouches, jumps to the lever handle, hangs while it drops, ends standing holding it */
const chiefAt = (t: number): {x: number; y: number; pose: CuanPose} => {
  const yank = ae.antic(t, T_MESIN - 0.05, T_MESIN + 0.2);
  const reach = ae.ease(t, T_MESIN - 0.32, T_MESIN - 0.05);
  const gaze = keyed(t, [[3.2, [1, -0.3]], [T_MESIN + 0.25, [0.6, -0.8]], [J0 - 0.1, [-0.3, -1]]], 0.18);
  if (t < J0) {
    const hR = mixP(mixP([115, -140], [210, -230], reach), [120, -330], yank);
    return {x: CHIEF0[0], y: GI, pose: {gaze, handR: hR, bendR: -1, handL: [-112, -140], mouth: t > T_MESIN + 0.1 ? 'o' : 'datar', eyes: t > T_MESIN + 0.2 ? 'open' : undefined}};
  }
  const crouch = ae.ease(t, J0, J1) * (1 - ae.out(t, J1, J1 + 0.08));
  const jump = ae.out(t, J1, J2);
  const hdl = handleAt(leverAng(t));
  const hangFeet: Pt = [hdl[0] + 10, hdl[1] + 432 * CHIEF_S];
  const along = mixP(CHIEF0, hangFeet, jump);
  const arcY = along[1] - Math.sin(jump * Math.PI) * 50;
  const feetY = Math.min(GI, t > J2 ? hangFeet[1] : arcY);
  const handsUp = ae.out(t, J0 + 0.1, J1 + 0.12);
  const hx = (hdl[0] - (t > J2 ? hangFeet[0] : along[0])) / CHIEF_S;
  const hy = (hdl[1] - feetY) / CHIEF_S;
  const dangle = t > J2 && t < J2 + 0.35 ? Math.sin((t - J2) * 18) * 6 * Math.exp(-(t - J2) * 5) : 0;
  return {x: t > J2 ? hangFeet[0] : along[0], y: feetY, pose: {
    handL: mixP([-112, -140], [hx - 14, hy], handsUp), handR: mixP([112, -140], [hx + 14, hy], handsUp), bendL: 1, bendR: -1,
    squash: [1 + crouch * 0.08, 1 - crouch * 0.12], lean: dangle - 4 * jump, gaze: [-0.2, -1], mouth: 'o', eyes: 'open',
  }};
};
const heapSlot = (i: number): Pt => {
  const per = [4, 3, 2, 1];
  let k = i, row = 0;
  while (row < 3 && k >= per[row]) { k -= per[row]; row++; }
  return [PHEAP[0] + (k - (per[row] - 1) / 2) * 40, PHEAP[1] - 10 - row * 15];
};
const pulseDown = (t: number, a: number) => (t < a - 0.06 ? 0 : t < a ? (t - a + 0.06) / 0.06 : 1 - ae.ease(t, a + 0.04, a + 0.3));
const CLOUD: Pt[] = [[-150, 0], [-110, -60], [-30, -90], [50, -70], [120, -80], [170, -20], [120, 30], [-120, 30]];
const CLOUD_D = (() => {
  let d = `M ${CLOUD[0][0]} ${CLOUD[0][1]}`;
  for (let k = 1; k <= CLOUD.length; k++) {
    const a = CLOUD[k - 1], b = CLOUD[k % CLOUD.length];
    d += ` Q ${(a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.35} ${(a[1] + b[1]) / 2 - Math.abs(b[0] - a[0]) * 0.35} ${b[0]} ${b[1]}`;
  }
  return d + ' Z';
})();

const IslandSet: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const cam = framed(track(t, CAM_ISLAND[fr.pick('p', 'w')]), fr);
  const ch = chiefAt(t);
  const plate = Math.max(pulseDown(t, L1), pulseDown(t, L1 + 0.42));
  const wheel = 720 * ae.ease(t, L1 - 0.02, L1 + 1.1);
  const cover = ae.in(t, T_MESIN, T_MESIN + 0.4);
  const landed = SPEW.filter((s) => t > s + ARC).length;
  const rays = ae.out(t, L1, L1 + 0.35) * (1 - ae.in(t, PAN[0], PAN[0] + 0.35));
  const sun: Pt = fr.pick([1440, 330], [1640, 520]);
  const people = [...CAST.back.map((L, i) => ({L, x: BACK_X[i], y: BACK_Y, s: BACK_S, k: i * 2 + 1})), ...CAST.crowd.map((L, i) => ({L, x: CROWD_X[i], y: CROWD_Y, s: CROWD_S, k: i * 2}))];
  const crowd = people.map(({L, x, y, s: cs, k}, i) => {
    const at = T_KAYA + k * 0.05;
    const rich = t >= at;
    const swap = rich ? pulse(t, at, 0.25) : 0;
    const cheer = ae.antic(t, SPEW[2] + i * 0.05, SPEW[2] + 0.35 + i * 0.05) * (1 - ae.ease(t, 5.45 + i * 0.04, 5.75 + i * 0.04));
    const pose: CuanPose = {
      gaze: keyed(t, [[3, [1, -0.2]], [SPEW[0], [1, -0.7]], [5.6 + i * 0.05, [0.3, 0]], [T_KAYA + 0.3, [0, 0]]]),
      handR: mixP([106, -124], [120, -300], cheer), bendR: -1, head: (i % 2 ? 3 : -3) + 4 * cheer,
      eyes: rich ? 'half' : undefined, squash: [1 + swap * 0.08, 1 - swap * 0.06],
    };
    return {i, look: rich ? kaya(L) : L, pose, at, x, y, s: cs};
  });
  return (
    <Page>
      <g transform={camView(cam, t)}>
        {/* sky */}
        <path d={wEll(sun[0], sun[1], 110, 110, 1401)} fill={CU.gold} stroke={CU.ink} strokeWidth={10} />
        {Array.from({length: 8}, (_, k) => {
          const a = (k / 8) * Math.PI * 2 + t * 0.15;
          return <path key={k} d={`M ${sun[0] + Math.cos(a) * 155} ${sun[1] + Math.sin(a) * 155} L ${sun[0] + Math.cos(a) * 210} ${sun[1] + Math.sin(a) * 210}`} stroke={CU.ink} strokeWidth={13} strokeLinecap="round" />;
        })}
        {[[720, 330, 0.9], [1180, 170, 0.7], [-60, 420, 0.8], [1980, 330, 0.8]].map(([x, y, s], i) => (
          <g key={i} transform={`translate(${x + wiggle(t, 0.05, 30, i)} ${y}) scale(${s})`}>
            <path d={CLOUD_D} fill="#FFFFFF" stroke={CU.ink} strokeWidth={9} strokeLinejoin="round" />
          </g>
        ))}
        {[[300, 520], [900, 480]].map(([x, y], i) => (
          <path key={`g${i}`} d={`M ${x - 40} ${y} q 20 -26 40 0 q 20 -26 40 0`} transform={`translate(${wiggle(t, 0.2, 20, i)} ${wiggle(t, 0.3, 10, i + 4)})`} fill="none" stroke={CU.ink} strokeWidth={10} strokeLinecap="round" />
        ))}
        <Sea cx={800} cy={1150} rx={1700} ry={580} t={t} />
        <IslandLand cx={800} cy={1110} rx={1080} ry={235} />
        <g transform="translate(-60 995)"><Hut s={0.55} /></g>
        <g transform="translate(40 1070)"><Palm h={520} t={t} lean={-10} seed={1} coconuts={2} /></g>
        <g transform="translate(1530 1030)"><Palm h={560} t={t} lean={-6} seed={3} coconuts={3} /></g>
        <g transform="translate(1660 1110)"><Coconut r={30} seed={4} /></g>
        {/* the press */}
        <g transform={`translate(${PRESS[0]} ${PRESS[1] - 260})`}><Rays t={t} r={900} q={rays} /></g>
        <path d={wEll(PRESS[0] + 20, PRESS[1] - 4, 240, 18, 1402, 0.02)} fill={CU.shadow} />
        <g transform={`translate(${PRESS[0]} ${PRESS[1]}) scale(${PS})`}>
          <PrintPress t={t} plate={plate} wheel={wheel} lever={(-35 - leverAng(t)) / 75} cover={cover} />
        </g>
        <g transform={`translate(${PHEAP[0]} ${PHEAP[1]})`}><CoinHeap n={landed} w={170} seed={9} /></g>
        {SPEW.map((s, i) => <CoinArc key={i} t={t} t0={s} dur={ARC} a={CHUTE} b={heapSlot(i)} hop={110 + (i % 3) * 30} r={22} seed={i + 50} />)}
        <Critter look={CAST.chief} t={t} x={ch.x} y={ch.y} s={CHIEF_S} seed={31} pose={ch.pose} shadow={ch.y > GI - 10} />
        {/* the islanders: four species, one rig */}
        {crowd.map((c) => (
          <g key={c.i}>
            <Critter look={c.look} t={t} x={c.x} y={c.y} s={c.s} seed={40 + c.i} pose={c.pose} />
            <g transform={`translate(${c.x + 40 * c.s} ${c.y - 320 * c.s})`}><Poof t={t} at={c.at} r={128 * c.s} /></g>
          </g>
        ))}
        <Mark t={t} at={T_MESIN - 0.3} x={CHIEF0[0]} y={GI - 300} text="!" size={130} rot={8} out={J0 - 0.1} />
      </g>
      {/* screen-space titles */}
      <Slam t={t} at={T_MESIN} x={fr.cx} y={fr.pick(300, 150)} seed={1542} ticks={170} out={L1 - 0.12}>
        <Letters text="MESIN CETAK" x={0} y={46} size={fr.pick(132, 120)} t={t} at={T_MESIN} rate={0} rot={-3} seed={1543} halo={12} />
      </Slam>
      <Slam t={t} at={L1 - 0.06} x={fr.cx} y={fr.pick(300, 150)} seed={1544} ticks={200} out={PAN[0] + 0.1}>
        <Letters text="CETAK KOIN BARU!" x={0} y={44} size={116} t={t} at={L1 - 0.06} color={CU.red} rate={0} rot={-4} seed={1545} halo={12} />
      </Slam>
      {t > L1 && t < PAN[0] + 0.35 && (() => {
        const n = 10 + landed;
        const pop = landed === 10 ? pulse(t, SPEW[9] + ARC, 0.3) * 0.25 : 0;
        const [x, y] = fr.pick<Pt>([210, 580], [1720, 560]);
        return (
          <g opacity={1 - ae.in(t, PAN[0] + 0.15, PAN[0] + 0.35)}>
            <Letters text="KOIN:" x={x} y={y - 120} size={66} t={t} at={L1 + 0.05} seed={1550} halo={10} rate={0.02} />
            <g transform={`translate(${x} ${y}) scale(${1 + pop})`}>
              <text x={0} y={60} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: 170}} fill={n >= 20 ? CU.red : CU.ink} stroke="#FFFFFF" strokeWidth={14} paintOrder="stroke" strokeLinejoin="round">{n}</text>
            </g>
          </g>
        );
      })()}
      {t > PAN[0] + 0.3 && (
        <>
          <Letters text="MERASA KAYA" x={fr.cx} y={fr.pick(300, 150)} size={120} t={t} at={5.84} seed={1570} halo={12} rate={0.03} first={1.1} />
          <Sparkle x={fr.pick(150, 520)} y={fr.pick(240, 110)} r={28} t={t} at={T_KAYA} seed={4} />
          <Sparkle x={fr.pick(940, 1420)} y={fr.pick(330, 190)} r={34} t={t} at={T_KAYA + 0.15} seed={5} />
          <Sparkle x={fr.pick(860, 1360)} y={fr.pick(200, 80)} r={18} t={t} at={T_KAYA + 0.3} seed={6} />
        </>
      )}
    </Page>
  );
};

// ===================================================================== 4 — the marker chart: INFLASI* (line shoots off the top)
const G4 = 1500, KX = 230;
const CAM_CHART: Record<'p' | 'w', CamKey[]> = {
  p: [{at: GL2[0], c: {x: 560, y: 1010, s: 1.0}}, {at: T_SHOOT, c: {x: 562, y: 1000, s: 1.02}}, {at: 8.05, c: {x: 570, y: 930, s: 1.06}}],
  w: [{at: GL2[0], c: {x: 870, y: 1225, s: 1.0}}, {at: T_SHOOT, c: {x: 872, y: 1222, s: 1.02}}, {at: 8.05, c: {x: 880, y: 1215, s: 1.06}}],
};
const AX: Pt = [470, 1420];
/** the inflation line: creeps, then shoots off the top of the frame (sampled once) */
const LINE: Pt[] = Array.from({length: 61}, (_, i) => {
  const u = i / 60;
  return [500 + 470 * u, 1380 - 150 * u - 2600 * u ** 6];
});
const LINE_D = 'M ' + LINE.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L ');
const LINE_LEN = (() => {
  const acc = [0];
  for (let i = 1; i < LINE.length; i++) acc.push(acc[i - 1] + Math.hypot(LINE[i][0] - LINE[i - 1][0], LINE[i][1] - LINE[i - 1][1]));
  return acc;
})();
const lineTip = (q: number): {p: Pt; a: number} => {
  const L = LINE_LEN[LINE_LEN.length - 1] * clamp01(q);
  let i = 1;
  while (i < LINE.length - 1 && LINE_LEN[i] < L) i++;
  const k = (L - LINE_LEN[i - 1]) / Math.max(1e-6, LINE_LEN[i] - LINE_LEN[i - 1]);
  return {p: mixP(LINE[i - 1], LINE[i], clamp01(k)), a: Math.atan2(LINE[i][1] - LINE[i - 1][1], LINE[i][0] - LINE[i - 1][0])};
};

const ChartSet: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const cam = framed(track(t, CAM_CHART[fr.pick('p', 'w')]), fr);
  const axQ = ae.ease(t, GL2[0] + 0.15, GL2[1] + 0.15);
  const q = 0.22 * ae.ease(t, GL2[1], T_SHOOT) + 0.13 * ae.in(t, T_SHOOT, T_SHOOT + 0.22) + 0.65 * ae.out(t, T_SHOOT + 0.2, T_SHOOT + 0.75);
  const tip = lineTip(q);
  const look = ae.ease(t, T_SHOOT + 0.1, T_SHOOT + 0.5);
  const KS = fr.pick(1.35, 1.1); // Kapi is smaller in 16:9 so he fits the height
  const HAND4: Pt = [KX + 150 * KS, G4 - 262 * KS];
  const tagS = 1 + 0.25 * ae.back(t, 7.64, 7.84) + 0.25 * ae.back(t, 7.8, 7.98);
  const kPose: CuanPose = {
    handR: [150, -262], bendR: -1, handL: [-116, -150], eyes: 'half',
    gaze: keyed(t, [[6, [0.6, 0]], [T_INF, [0.2, 0.1]], [T_SHOOT + 0.1, [1, -0.6]], [T_SHOOT + 0.45, [0.5, -1]]]),
    head: -10 * look, holdR: <g transform="translate(14 -36) rotate(-12)"><Gorengan kind="bakwan" s={0.72} seed={2} /></g>,
  };
  const row = (k: number, label: string, at: number, sign: string, color: string) => (
    <g key={k}>
      <Letters text={label} x={1300} y={560 + k * 120} size={70} t={t} at={at} seed={1650 + k} halo={10} rate={0.03} anchor="start" />
      <Mark t={t} at={at + 0.1} x={1720} y={536 + k * 120} text={sign} size={110} color={color} />
    </g>
  );
  return (
    <Page>
      <g transform={camView(cam, t)}>
        <path d={wLine([-900, G4], [2000, G4 + 4], 1701, 3, 12)} stroke={CU.ink} strokeWidth={7} fill="none" />
        <path d={wEll(KX + 30, G4 - 4, 200, 16, 1702, 0.02)} fill={CU.shadow} />
        <Axes o={AX} w={560} h={1300} q={axQ} seed={3} />
        {[1, 2, 3].map((k) => (
          <path key={k} d={wLine([AX[0] + 14, AX[1] - k * 330], [AX[0] + 560, AX[1] - k * 330], 1710 + k, 2, 5)} stroke={CU.greyLine} strokeWidth={5} fill="none"
            {...drawOn(ae.out(t, GL2[1] + k * 0.06, GL2[1] + 0.3 + k * 0.06))} />
        ))}
        <MarkerLine d={LINE_D} q={q} color={CU.red} w={20} />
        {q > 0.02 && (
          <g transform={`translate(${tip.p[0]} ${tip.p[1]}) rotate(${(tip.a * 180) / Math.PI})`}>
            <path d="M -34 -26 L 0 0 L -34 26" fill="none" stroke={CU.ink} strokeWidth={32} strokeLinecap="round" strokeLinejoin="round" />
            <path d="M -34 -26 L 0 0 L -34 26" fill="none" stroke={CU.red} strokeWidth={20} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
        <Critter look={CAST.buyer} t={t} x={KX} y={G4} s={KS} seed={3} pose={kPose} />
        {/* the price tag on a string from Kapi's hand swells on "harga · ikut · naik" */}
        {t > 7.3 && (
          <g>
            <path d={`M ${HAND4[0] + 20} ${HAND4[1] - 20} Q ${HAND4[0] + 50} ${HAND4[1] + 40} ${HAND4[0] + 70} ${HAND4[1] + 70}`} stroke={CU.ink} strokeWidth={5} fill="none" {...drawOn(ae.out(t, 7.3, 7.45))} />
            <g transform={`translate(${HAND4[0] + 78} ${HAND4[1] + 76}) rotate(${12 + wiggle(t, 0.5, 4, 3)}) scale(${tagS * clamp01(ae.spring(t, 7.4, 1.4))})`}>
              <PriceTag text="HARGA" w={210} h={96} seed={5} />
            </g>
          </g>
        )}
      </g>
      <Slam t={t} at={T_INF} x={fr.pick(540, 1480)} y={fr.pick(330, 300)} seed={1603} ticks={fr.pick(230, 200)}>
        <Letters text="INFLASI*" x={0} y={60} size={fr.pick(190, 160)} t={t} at={T_INF} color={CU.red} rate={0} rot={-3} seed={1604} halo={14} />
      </Slam>
      <Letters text="*salah satu penyebab" x={fr.pick(560, 1480)} y={fr.pick(480, 430)} size={fr.pick(56, 50)} t={t} at={T_INF + 0.25} seed={1605} halo={10} rate={0.014} rot={-2} />
      {fr.wide && (
        <>
          {row(0, 'UANG', 7.3, '↑', CU.green)}
          {row(1, 'BARANG', 7.42, '=', CU.ink)}
          {row(2, 'HARGA', 7.54, '↑', CU.red)}
        </>
      )}
    </Page>
  );
};

// ===================================================================== demo
const Scene: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  if (t < GL1[0]) return <CartSet t={t} />;
  if (t < GL1[1]) {
    const q = gq(t, GL1);
    return (
      <>
        <Shot ox={-fr.W * q}><CartSet t={t} /></Shot>
        <Shot ox={fr.W * (1 - q)}><IslandSet t={t} /></Shot>
      </>
    );
  }
  if (t < GL2[0]) return <IslandSet t={t} />;
  if (t < GL2[1]) {
    const q = gq(t, GL2);
    return (
      <>
        <Shot oy={fr.H * q}><IslandSet t={t} /></Shot>
        <Shot oy={-fr.H * (1 - q)}><ChartSet t={t} /></Shot>
      </>
    );
  }
  return <ChartSet t={t} />;
};

export const CuanDemo: React.FC = () => {
  const {t} = useTime();
  return (
    <AbsoluteFill style={{background: CU.bg, overflow: 'hidden'}}>
      <MotionBlur t={t} active={within(t, BLUR)} render={(tt) => <Scene t={tt} />} />
      <Caption t={t} pages={PAGES} />
    </AbsoluteFill>
  );
};
