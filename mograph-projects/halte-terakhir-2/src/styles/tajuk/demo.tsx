import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {useFrame} from '../shared';
import {ae, lerp, MotionBlur, stagger, wiggle, within} from '../motion';
import {
  CapPage, Engraved, handAt, HEAD, Highlight, Marker, mixPose, Paper, REST, S, slide, Stroke, TajukCaption, TajukPose, TAJUK_CAST, TEXT, TypeOn,
  useTajukFonts,
} from './kit';
import {
  Cam, camGlide, camOn, ChartHead, Coin, drift, GlyphRow, glyphCenter, PROFILE, PushIn, QuoteLine, SheetUp, ShelfSet, shelfLayout, SlabWipe, Stamp, stampK,
  Svg, TajukProfile, toScreen,
} from './sets';

// TAJUK StyleGallery demo (8 s QA sheet, never a delivery) — the editorial video-essay look's signature moves in one run:
// a minimarket shelf wall of engraved products, labels flip down, the camera glides into the Rp9.999 label and a red
// marker loops every 9, the 10.000 label flips in beside it → red slab wipe: the engraved shopper (TajukLook) in front of
// a giant serif red "1", one coin held up, "Bedanya cuma / 1 rupiah" typed on with a highlighter sweep → paper sheet slides
// up: the same casting in profile, the digits fly into the eye, the brain window opens on a big red 9, “Efek digit kiri”
// → push-in to a clean sage chart: an engraved researcher points, the $49 bar shoots up, PALING LAKU tag, red marker
// loop, a 2003 stamp slams. Captions: black bar, active word on a yellow chip.
// Landscape (Look-TAJUK-Wide): the same worlds through camOn(cam, fr); every shot splits visual ⅔ + type ⅓ (titles on
// the free side), the chart widens and gains the second researcher. Flat colours only; the camera never parks.

type P2 = [number, number];
const fakePage = (text: string, start: number, end: number): CapPage[] => {
  const ws = text.split(' ').map((word, i) => ({i, word, start: start + i * 0.26, end: start + i * 0.26 + 0.22}));
  return [{start, end, words: ws}];
};
const PAGES = [
  ...fakePage('Kenapa harga selalu', 0.12, 0.95), ...fakePage('Rp9.999?', 1.0, 1.72), ...fakePage('Bedanya cuma', 2.15, 2.75), ...fakePage('1 rupiah.', 2.8, 3.55),
  ...fakePage('Otak kita bacanya', 3.95, 4.7), ...fakePage('dari kiri.', 4.75, 5.62), ...fakePage('Mana yang paling laku?', 6.1, 6.95), ...fakePage('$49!', 7.0, 7.95),
];

// ---------- casting: change a character here only ----------
const CAST = {
  shopper: TAJUK_CAST.pembeli, // full figure in B, the same look in profile in C
  researcherA: TAJUK_CAST.peneliti,
  researcherB: TAJUK_CAST.penelitiB, // landscape only (the wide chart has room for two)
};

// ---------- clock (s): transition windows ----------
const SLAB: P2 = [1.8, 2.22]; // shelf → giant 1 (red slab sweeps right → left)
const SHEET: P2 = [3.6, 4.0]; // → profile head (new paper sheet slides up)
const PUSH: P2 = [5.7, 6.1]; // → chart (layer pushes in from the right)
const ZOOM: P2 = [0.36, 1.05]; // glide into the 9.999 label
const SHOOT: P2 = [6.55, 6.92]; // the $49 bar shoots up
const BLUR: P2[] = [SLAB, SHEET, PUSH, ZOOM, SHOOT];
const kq = (t: number, w: P2) => ae.ease(t, w[0], w[1]);

// =====================================================================================================================
// A · the shelf wall
const H = shelfLayout.hero, N = shelfLayout.next;
const shelfCam = (t: number, wide: boolean): Cam => {
  const z = wide ? 0.92 : 1;
  return drift(camGlide(t, [
    [0, {cx: wide ? 600 : 560, cy: 1000, s: 0.92 * z}], [ZOOM[0], {cx: 550, cy: 1050, s: 1.12 * z}], [ZOOM[1], {cx: H.x, cy: H.y + 6, s: 3.9 * z}],
    [1.25, {cx: H.x + 4, cy: H.y + 4, s: 4.1 * z}], [1.62, {cx: (H.x + N.x) / 2, cy: H.y - 10, s: 2.1 * z}], [SLAB[1], {cx: (H.x + N.x) / 2 + 14, cy: H.y - 20, s: 2.22 * z}],
  ]), t, 1, 2);
};
const SceneShelf: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const c = shelfCam(t, fr.wide);
  const nineAt = [0.93, 1.01, 1.09, 1.17];
  const mq = (t0: number) => ae.out(t, t0, t0 + 0.32);
  const qm = ae.spring(t, 1.45, 1.3) * (1 - ae.in(t, SLAB[0], SLAB[0] + 0.1));
  const chip = ae.out(t, 1.42, 1.72) * (1 - ae.in(t, SLAB[0], SLAB[0] + 0.1));
  const qPos: P2 = fr.pick([540, 640], [960, 250]);
  const chipPos: P2 = fr.pick([64, 1290], [110, 760]);
  return (
    <AbsoluteFill>
      <Paper color="#E4E0D2" grain={0.05} />
      <Svg>
        <g transform={camOn(c, fr)}>
          <ShelfSet t={t} labelFx={(l) => {
            if (l.idx === N.idx) return {fold: ae.back(t, 1.28, 1.64)};
            const dist = Math.abs(l.x - H.x) / 1500 + Math.abs(l.board - 1) * 0.08;
            const fold = ae.back(t, 0.04 + dist * 0.55, 0.38 + dist * 0.55);
            if (l.idx === H.idx) return {fold, marks: [0, 2, 3, 4].map((i, j) => ({i, q: mq(nineAt[j])}))};
            return {fold};
          }} />
        </g>
        {qm > 0.01 ? (
          <g transform={`translate(${qPos[0]} ${qPos[1] + wiggle(t, 0.4, 5, 3)}) scale(${qm})`}>
            <circle r={66} fill={S.ink} />
            <text y={34} textAnchor="middle" style={{fontFamily: HEAD, fontWeight: 900, fontSize: 104}} fill={S.white}>?</text>
          </g>
        ) : null}
        <g opacity={chip} transform={`translate(${(1 - chip) * -40} 0)`}>
          <rect x={chipPos[0]} y={chipPos[1]} width={330} height={62} fill={S.yellow} />
          <text x={chipPos[0] + 18} y={chipPos[1] + 44} style={{fontFamily: TEXT, fontWeight: 700, fontSize: 36, letterSpacing: 1}} fill={S.ink}>KENAPA NGGAK?</text>
        </g>
      </Svg>
    </AbsoluteFill>
  );
};

// =====================================================================================================================
// B · "Bedanya cuma 1 rupiah": the shopper in front of a giant red 1, one coin up
const GB = 1440, SB_X = 300, SB_S = 0.8;
const BED = 2.15, CUMA = 2.42, SATU = 2.82, RUPIAH = 3.08;
const shopperB = {...CAST.shopper, prop: 'basket' as const};
const poseB = (t: number): TajukPose => {
  const shrug = ae.back(t, CUMA - 0.04, CUMA + 0.36) * (1 - ae.ease(t, SATU - 0.06, SATU + 0.3));
  const up = ae.back(t, SATU - 0.04, SATU + 0.42);
  const look = ae.out(t, SATU + 0.1, SATU + 0.6);
  const p = mixPose(REST, {armL: [24, 80], tilt: 6, browUp: 1, mouth: 0.2}, shrug);
  const arm: P2 = [lerp(p.armL[0], 128, up), lerp(p.armL[1], 22, up)];
  return {...p, armL: arm, tilt: lerp(p.tilt, -7, look), look: lerp(0, -0.5, look), browUp: lerp(p.browUp, 0.8, up), mouth: lerp(p.mouth, 0.35, up)};
};
const rp1Cam = (t: number, wide: boolean): Cam => drift(camGlide(t, wide
  ? [[SLAB[0], {cx: 262, cy: 960, s: 1.28}], [SATU - 0.05, {cx: 240, cy: 958, s: 1.2}], [SATU + 0.9, {cx: 118, cy: 990, s: 0.86}], [SHEET[1], {cx: 110, cy: 985, s: 0.88}]]
  : [[SLAB[0], {cx: SB_X + 30, cy: 930, s: 1.52}], [SATU - 0.05, {cx: SB_X + 50, cy: 918, s: 1.44}], [SATU + 0.9, {cx: 540, cy: 940, s: 0.98}], [SHEET[1], {cx: 534, cy: 930, s: 1.02}]],
), t, 1, 4);
const SceneRp1: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const c = rp1Cam(t, fr.wide);
  const rise = ae.out(t, SATU - 0.12, SATU + 0.5);
  const sl = slide(t, SLAB[0] - 0.05, 0.7, -260);
  const pose = {...poseB(t), lean: sl.lean};
  const hand = handAt(shopperB, SB_X + sl.off, GB, SB_S, pose, -1, t, 5);
  const coin = ae.back(t, SATU, SATU + 0.35);
  const tx = fr.pick(64, 110), ty = fr.pick(250, 400);
  return (
    <AbsoluteFill>
      <Paper />
      <Svg>
        <g transform={camOn(c, fr)}>
          <g transform={`translate(0 ${(1 - rise) * 160})`}>
            <text x={700} y={GB + 40} textAnchor="middle" style={{fontFamily: HEAD, fontWeight: 900, fontSize: 1380, fontVariantNumeric: 'lining-nums'}} fill={S.red}>1</text>
          </g>
          <path d={`M -1600 ${GB - 4} L 2600 ${GB - 10} L 2600 ${GB + 1400} L -1600 ${GB + 1400} Z`} fill={S.paperDeep} />
          <rect x={-1600} y={GB - 6} width={4200} height={4} fill={S.ink} opacity={0.75} />
          <ellipse cx={SB_X + sl.off} cy={GB + 2} rx={110} ry={14} fill={S.ink} opacity={0.12} />
          <Engraved id="dShB" look={shopperB} t={t} x={SB_X + sl.off} y={GB} s={SB_S} screen={1} seed={5} pose={pose} />
          {coin > 0.01 ? <g transform={`translate(${hand[0]} ${hand[1] - 34}) scale(${coin})`}><Coin x={0} y={0} r={34} flip={Math.cos(t * 3)} /></g> : null}
        </g>
        <g opacity={ae.out(t, BED - 0.02, BED + 0.2)}>
          <TypeOn text="Bedanya cuma" q={(t - BED) / 0.4} x={tx} y={ty} size={92} />
        </g>
        <Highlight x={tx - 8} y={ty + 68} w={560} h={70} q={ae.out(t, RUPIAH, RUPIAH + 0.4)} />
        <g opacity={ae.out(t, SATU - 0.04, SATU + 0.16)}>
          <TypeOn text="1 rupiah" q={(t - SATU + 0.02) / 0.5} x={tx} y={ty + 128} size={136} />
        </g>
        {fr.wide ? (
          <g opacity={ae.out(t, RUPIAH + 0.2, RUPIAH + 0.5)} transform={`translate(${(1 - ae.out(t, RUPIAH + 0.2, RUPIAH + 0.6)) * -40} 0)`}>
            <rect x={tx} y={ty + 190} width={420} height={62} fill={S.ink} />
            <text x={tx + 18} y={ty + 233} style={{fontFamily: TEXT, fontWeight: 700, fontSize: 34, letterSpacing: 1.5}} fill={S.white}>Rp9.999 vs Rp10.000</text>
          </g>
        ) : null}
      </Svg>
    </AbsoluteFill>
  );
};

// =====================================================================================================================
// C · the profile head: the digits fly into the eye, the first 9 lands big in the brain
const PH = {x: 330, y: 930, s: 1.15};
const OTAK = 4.0, EFEK = 4.78, DIGIT = 5.05, KIRI = 5.3;
const flyStart = (i: number) => 4.25 + i * 0.13;
const FLY = 0.46;
const headCam = (t: number, wide: boolean): Cam => {
  const o = wide ? {x: 251, y: 40, s: 0.95} : {x: 0, y: 0, s: 1};
  return drift(camGlide(t, [[SHEET[0], {cx: 540 + o.x, cy: 960 + o.y, s: o.s}], [4.2, {cx: 548 + o.x, cy: 950 + o.y, s: 1.02 * o.s}], [4.75, {cx: 590 + o.x, cy: 935 + o.y, s: 1.07 * o.s}],
    [5.45, {cx: 552 + o.x, cy: 985 + o.y, s: 0.99 * o.s}], [PUSH[1], {cx: 536 + o.x, cy: 1002 + o.y, s: 1.0 * o.s}]]), t, 1, 6);
};
const BrainDigits: React.FC<{t: number}> = ({t}) => {
  const items = [{i: 0, x: -10, y: 70, size: 250}, {i: 2, x: 104, y: -38, size: 64}, {i: 3, x: 140, y: 36, size: 58}, {i: 4, x: 96, y: 96, size: 52}];
  const throb = t > DIGIT ? 1 + 0.08 * Math.sin((t - DIGIT) * 8) * Math.exp(-(t - DIGIT) * 2.5) : 1;
  return (
    <g>
      {items.map((it) => {
        const land = flyStart(it.i) + FLY + 0.08;
        const k = ae.back(t, land, land + 0.32);
        if (k <= 0.004) return null;
        const first = it.i === 0;
        return (
          <g key={it.i} transform={`translate(${it.x} ${it.y}) scale(${(k * (first ? throb : 1)).toFixed(4)})`} opacity={first ? 1 : lerp(1, 0.45, ae.ease(t, land + 0.3, land + 1))}>
            <text x={0} y={0} textAnchor="middle" style={{fontFamily: HEAD, fontWeight: 900, fontSize: it.size, fontVariantNumeric: 'lining-nums'}} fill={first ? S.red : S.grey}>9</text>
          </g>
        );
      })}
    </g>
  );
};
const SceneHead: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const c = headCam(t, fr.wide);
  const eye = toScreen(c, [PH.x + PROFILE.eye[0] * PH.s, PH.y + PROFILE.eye[1] * PH.s], fr.cx, fr.cy);
  const brain = ae.out(t, OTAK - 0.04, OTAK + 0.5);
  const numIn = (i: number) => ae.back(t, 3.95 + i * 0.06, 4.35 + i * 0.06);
  // digits row + quote block: top band (portrait) / right column (landscape)
  const D = fr.pick({x: 800, y: 660, size: 140}, {x: 1420, y: 420, size: 140});
  const Qb = fr.pick({x: 540, y: 262, k: 1}, {x: 1385, y: 760, k: 0.9});
  const qx = (x: number) => Qb.x + (x - 540) * Qb.k, qy = (y: number) => Qb.y + (y - 262) * Qb.k;
  return (
    <AbsoluteFill>
      <Paper color={S.sage} grain={0.05} />
      <Svg>
        <g transform={camOn(c, fr)}>
          <circle cx={PH.x + 40} cy={PH.y - 40} r={430} fill={S.yellow} />
          <TajukProfile id="dPh" look={CAST.shopper} t={t} x={PH.x} y={PH.y} s={PH.s} screen={1.1 * c.s} brain={brain} inBrain={<BrainDigits t={t} />} />
        </g>
        <GlyphRow text="9.999" x={D.x} y={D.y} size={D.size} fx={(i) => {
          if (i === 1) return {op: numIn(1) * (1 - ae.ease(t, flyStart(1), flyStart(1) + 0.3)), dy: (1 - numIn(1)) * 40};
          const st = flyStart(i);
          const f = ae.in(t, st, st + FLY);
          const [gx, gy] = glyphCenter('9.999', i, D.x, D.y, D.size);
          const arc = -Math.sin(f * Math.PI) * 90;
          return {dx: (eye[0] - gx) * f, dy: (eye[1] - gy) * f + arc + (1 - numIn(i)) * 40, s: lerp(1, 0.16, f), op: numIn(i) * (1 - ae.ease(t, st + FLY - 0.08, st + FLY))};
        }} />
        {fr.wide ? (
          // landscape: after the flight the row comes back, read from the left — the first 9 heavy, the rest fading
          <GlyphRow text="9.999" x={D.x} y={D.y + 30} size={D.size} fx={(i) => {
            const q = ae.back(t, 5.25 + stagger(i, 0.06), 5.6 + stagger(i, 0.06));
            return i === 0 ? {op: Math.min(1, q * 3), s: 1.25 * q, color: S.red} : {op: Math.min(1, q * 3) * 0.32, dy: (1 - q) * 30};
          }} />
        ) : null}
        <g opacity={ae.out(t, EFEK - 0.1, EFEK + 0.2)}>
          <text x={qx(540)} y={qy(150)} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 600, fontSize: 30, letterSpacing: 4}} fill={S.teal}>KATA PENELITI</text>
        </g>
        <QuoteLine t={t} at={EFEK - 0.02} text="“Efek digit kiri”" x={qx(540)} y={qy(262)} size={104 * Qb.k} hl={[qx(372), 540 * Qb.k]} hlAt={DIGIT} dur={0.6} />
        <Stroke d={`M ${qx(820)} ${qy(312)} L ${qx(700)} ${qy(312)}`} q={ae.out(t, KIRI, KIRI + 0.35)} w={9} />
        <Stroke d={`M ${qx(728)} ${qy(290)} L ${qx(700)} ${qy(312)} L ${qx(728)} ${qy(334)}`} q={ae.out(t, KIRI + 0.25, KIRI + 0.45)} w={9} />
      </Svg>
    </AbsoluteFill>
  );
};

// =====================================================================================================================
// D · sales chart with the researchers: the $49 bar shoots up
const SceneSales: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const L = fr.pick(
    {base: 1240, xs: [600, 760, 920], bw: 130, hmax: 600, ax: 150, as: 0.62, line: [64, 1016], stamp: [168, 520] as P2, src: [96, 1420] as P2, head: 250, hs: 72, pen: [535, 508] as P2, ls: 56},
    {base: 742, xs: [880, 1120, 1360], bw: 170, hmax: 440, ax: 420, as: 0.56, line: [150, 1810], stamp: [1540, 128] as P2, src: [110, 852] as P2, head: 128, hs: 68, pen: [795, 270] as P2, ls: 66},
  );
  const c = drift(camGlide(t, [[PUSH[0], {cx: fr.cx, cy: fr.cy + 6, s: 0.99}], [SHOOT[0], {cx: fr.cx, cy: fr.cy - 5, s: 1.01}], [SHOOT[1] + 0.8, {cx: fr.cx + 6, cy: fr.cy - 15, s: 1.05}],
    [8.2, {cx: fr.cx + 8, cy: fr.cy - 20, s: 1.06}]]), t, 0.8, 15);
  const g = (i: number) => ae.out(t, PUSH[0] + 0.2 + stagger(i, 0.08), PUSH[0] + 0.8 + stagger(i, 0.08));
  const shoot = ae.back(t, SHOOT[0], SHOOT[1] + 0.2);
  const hs = [lerp(0.5, 0.6, shoot), lerp(0.5, 1, shoot), lerp(0.5, 0.45, shoot)].map((v, i) => v * L.hmax * g(i));
  const sA = slide(t, PUSH[0] - 0.05, 0.75, -520);
  const point = ae.back(t, 6.45, 6.9);
  const poseA: TajukPose = {lean: sA.lean, look: lerp(0.1, 0.55, point), tilt: lerp(0, 5, point), armR: [lerp(10, 98, point), lerp(-8, -14, point)], armL: [10, -6], browUp: 0.4 * point};
  const sB = slide(t, PUSH[0] + 0.1, 0.75, 520);
  const poseB: TajukPose = {lean: sB.lean, look: lerp(-0.2, -0.55, point), tilt: lerp(0, -4, point), armR: [12, -10], armL: [10, -6], mouth: 0.25 * point};
  const bx = L.xs[1];
  const tag = ae.back(t, SHOOT[0] + 0.25, SHOOT[0] + 0.6);
  return (
    <AbsoluteFill>
      <Paper color={S.sage} grain={0.05} />
      <Svg>
        <g transform={camOn(c, fr)}>
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={L.xs[0] - L.bw} y={L.base - (L.hmax / 4.2) * (i + 1)} width={L.xs[2] - L.xs[0] + L.bw * 2} height={3} fill={S.sageLine} />)}
          <text x={L.pen[0]} y={L.pen[1]} style={{fontFamily: TEXT, fontWeight: 600, fontSize: 24, letterSpacing: 2}} fill={S.grey}>PENJUALAN</text>
          {L.xs.map((x, i) => (
            <g key={i}>
              {i === 1 ? <rect x={x - L.bw * 0.62} y={L.base + 22} width={L.bw * 1.24 * ae.out(t, SHOOT[0] + 0.1, SHOOT[0] + 0.4)} height={84} fill={S.yellow} /> : null}
              <rect x={x - L.bw / 2} y={L.base - hs[i]} width={L.bw} height={hs[i]} fill={i === 1 ? S.red : '#3A3833'} />
              <text x={x} y={L.base + 86} textAnchor="middle" opacity={g(i)} style={{fontFamily: HEAD, fontWeight: 900, fontSize: L.ls, fontVariantNumeric: 'lining-nums'}} fill={S.ink}>{['$44', '$49', '$54'][i]}</text>
            </g>
          ))}
          <rect x={L.line[0]} y={L.base - 2} width={L.line[1] - L.line[0]} height={5} fill={S.ink} />
          <Marker cx={bx} cy={L.base + 62} rx={L.ls * 1.25} ry={50} q={ae.out(t, SHOOT[0] + 0.3, SHOOT[0] + 0.75)} seed={5} w={8} />
          {tag > 0.01 ? (
            <g transform={`translate(${bx} ${L.base - hs[1] - 56}) scale(${tag})`}>
              <rect x={-140} y={-36} width={280} height={62} fill={S.ink} />
              <text x={0} y={10} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 700, fontSize: 34, letterSpacing: 2}} fill={S.white}>PALING LAKU</text>
            </g>
          ) : null}
          <ellipse cx={L.ax + sA.off} cy={L.base + 2} rx={100} ry={12} fill={S.ink} opacity={0.12} />
          <Engraved id="dRa" look={CAST.researcherA} t={t} x={L.ax + sA.off} y={L.base} s={L.as} screen={L.as * c.s} seed={2} pose={poseA} />
          {fr.wide ? (
            <g>
              <ellipse cx={1650 + sB.off} cy={L.base + 2} rx={96} ry={12} fill={S.ink} opacity={0.12} />
              <Engraved id="dRb" look={CAST.researcherB} t={t} x={1650 + sB.off} y={L.base} s={L.as} screen={L.as * c.s} seed={7} pose={poseB} />
            </g>
          ) : null}
          <Stamp x={L.stamp[0]} y={L.stamp[1]} text="2003" k={stampK(t, 6.3)} rot={-9} size={60} />
          <text x={L.src[0]} y={L.src[1]} style={{fontFamily: TEXT, fontWeight: 500, fontSize: 22}} fill={S.grey} opacity={g(0)}>Sumber: Anderson &amp; Simester, 2003 · disederhanakan</text>
        </g>
        <ChartHead t={t} at={PUSH[0] + 0.3} title="Mana yang paling laku?" sub="BAJU YANG SAMA · TIGA HARGA" x={fr.cx} y={L.head} size={L.hs} />
      </Svg>
    </AbsoluteFill>
  );
};

// =====================================================================================================================
const Shot: React.FC<{t: number}> = ({t}) => {
  if (t < SLAB[0]) return <SceneShelf t={t} />;
  if (t < SLAB[1]) return <SlabWipe q={kq(t, SLAB)} a={<SceneShelf t={t} />} b={<SceneRp1 t={t} />} />;
  if (t < SHEET[0]) return <SceneRp1 t={t} />;
  if (t < SHEET[1]) return <SheetUp q={kq(t, SHEET)} a={<SceneRp1 t={t} />} b={<SceneHead t={t} />} />;
  if (t < PUSH[0]) return <SceneHead t={t} />;
  if (t < PUSH[1]) return <PushIn q={kq(t, PUSH)} a={<SceneHead t={t} />} b={<SceneSales t={t} />} />;
  return <SceneSales t={t} />;
};

export const TajukDemo: React.FC = () => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const ready = useTajukFonts();
  if (!ready) return <AbsoluteFill style={{background: S.paper}} />;
  return (
    <AbsoluteFill style={{background: S.paper, overflow: 'hidden'}}>
      <MotionBlur t={t} active={within(t, BLUR)} samples={8} shutter={0.5} render={(tt) => <Shot t={tt} />} />
      <TajukCaption t={t} pages={PAGES} />
    </AbsoluteFill>
  );
};
