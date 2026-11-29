import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {CaptionPage} from '../../components/WordCaptions';
import {lerp, rnd, useFrame} from '../shared';
import {ae} from '../motion';
import {Cam, Caption, clamp01, framed, J, KONGLO_CAST, Kicker, layer, Person, SERIF, SerifLine, SlamTitle, useKglFonts, V2} from './kit';
import {alongPts, Candle, CoinStack, CouncilRoom, geoW, Globe, HarbourNL, Indiaman, MapDunia, MapFrame, Place, Quill, Route} from './sets';

// KONGLO StyleGallery demo (8 s QA sheet, never a delivery) — the look's signature moves in one run:
// golden-hour Dutch harbour cold open (slow parallax Ken Burns, East-Indiamen, the period cast on the quay, a docker
// walking) with the documentary title stack: serif "Kisah" → PERUSAHAAN slams in letter by letter → SEKUAT NEGARA
// (NEGARA in amber) → dissolve (both cameras keep moving) → parchment world map: trade routes draw on from Batavia to the
// Cape, Ceylon, Nagasaki and Maluku, little ships ride them, "2 ABAD" + a JALUR DAGANG kicker → dissolve into the
// company council room at DUSK (flat multiply grade, candle on the lit layer): four directors behind the green table, the
// VOC plaque cracks on "RUNTUH", the room jolts, dust falls, the directors look up. Captions: Barlow caps, amber word.
// Landscape (Look-KONGLO-Wide): the same worlds through framed(cam, fr, px, py) — the harbour action sits in the left two
// thirds with the title stack in the right column, the map shows the whole Cape → Nagasaki span, the council room
// slides right so RUNTUH stands on the bare wall at the left. Flat colours only.

const fakePage = (text: string, start: number, end: number, i0: number): CaptionPage[] => {
  const ws = text.split(' ');
  const step = (end - start - 0.1) / ws.length;
  return [{start, end, words: ws.map((word, i) => ({i: i0 + i, word, start: start + i * step, end: start + (i + 0.85) * step}))}];
};
const PAGES = [
  ...fakePage('Kisah perusahaan', 0.1, 0.95, 0), ...fakePage('sekuat negara...', 1.0, 2.7, 10), ...fakePage('selama hampir dua abad', 3.0, 4.15, 20),
  ...fakePage('menguasai jalur dagang', 4.2, 5.35, 30), ...fakePage('Lalu... runtuh', 5.55, 6.55, 40), ...fakePage('dari dalam.', 6.6, 7.85, 50),
];

// ---- shot clock (s): each shot dissolves in over the previous one, both cameras keep moving
type Shot = {in: number; full: number; out: number};
const S: Record<'harbour' | 'map' | 'room', Shot> = {
  harbour: {in: -1, full: 0, out: 3.12},
  map: {in: 2.78, full: 3.1, out: 5.6},
  room: {in: 5.22, full: 5.55, out: 99},
};
const CRACK = 6.3;
const kb = (t: number, s: Shot, a: Cam, b: Cam, pad = 0.4): Cam => {
  const k = ae.ease(t, s.in - pad, Math.min(8, s.out) + pad);
  return {x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), s: lerp(a.s, b.s, k)};
};
const bump = (t: number, at: number, amp = 10, f = 13, d = 6) => (t > at ? Math.exp(-(t - at) * d) * Math.sin((t - at) * f) * amp : 0);
const Svg: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {W, H} = useFrame();
  return <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>{children}</svg>;
};
const C = KONGLO_CAST;

// ================= 1 · golden harbour =================
const Harbour: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const cam = framed(kb(t, S.harbour, fr.wide ? {x: 30, y: 10, s: 0.8} : {x: 30, y: 10, s: 1.0}, fr.wide ? {x: -40, y: -14, s: 0.88} : {x: -40, y: -14, s: 1.09}, 0.5), fr, 700, 1180);
  return (
    <Svg>
      <HarbourNL t={t} cam={cam}
        far={<><Indiaman x={640} y={1070} s={0.26} t={t} seed={3} flip /><Indiaman x={930} y={1150} s={0.42} t={t} seed={2} sails="furled" />
</>}
        mid={<Indiaman x={330} y={1335} s={0.92} t={t} seed={1} />}
        quay={<>
          <Person id="h1" look={C.koopman} t={t} x={260} y={1690} s={0.36} seed={2} pose={{look: [0.5, 0], head: -2}} flip />
          <Person id="h2" look={C.burgerA} t={t} x={560} y={1712} s={0.37} seed={4} pose={{look: [-0.6, 0], armF: 22, elbowF: -40, mouth: t % 0.8 < 0.4 ? 'buka' : 'diam'}} flip />
          <Person id="h3" look={C.burgerB} t={t} x={690} y={1720} s={0.35} seed={6} pose={{look: [-0.6, 0]}} />
          <Person id="h4" look={C.kuliJawa} t={t} x={-60 + t * 112} y={fr.wide ? 1745 : 1790} s={0.39} seed={8} pose={{walk: t * 0.85}} flip />
          {fr.wide && <Person id="h5" look={C.serdadu} t={t} x={1180} y={1700} s={0.36} seed={9} pose={{look: [-0.4, 0]}} />}
        </>} />
    </Svg>
  );
};
const HarbourTitles: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  if (fr.wide) {
    const col = {x: 1170, w: 700};
    return (
      <>
        <SerifLine t={t} at={0.15} text="Kisah" y={96} size={70} {...col} />
        <SlamTitle t={t} at={0.32} text="PERUSAHAAN" y={176} size={150} step={0.035} {...col} />
        <SlamTitle t={t} at={1.0} text="SEKUAT" y={322} size={150} {...col} />
        <SlamTitle t={t} at={1.3} text="NEGARA" y={468} size={150} color={J.amber} step={0.045} {...col} />
      </>
    );
  }
  const w2 = 'SEKUAT NEGARA';
  const ats = [...w2].map((_, i) => (i < 7 ? 1.0 + i * 0.04 : 1.3 + (i - 7) * 0.045));
  return (
    <>
      <SerifLine t={t} at={0.15} text="Kisah" y={150} size={86} />
      <SlamTitle t={t} at={0.32} text="PERUSAHAAN" y={256} size={182} step={0.035} />
      <SlamTitle t={t} at={1.0} ats={ats} colors={[...w2].map((_, i) => (i < 7 ? J.cream : J.amber))} text={w2} y={440} size={168} />
    </>
  );
};

// ================= 2 · two centuries of trade routes =================
const LL = (pts: Array<[number, number]>) => pts.map(([a, b]) => geoW(a, b));
const ROUTES: Array<{pts: V2[]; at: number}> = [
  {pts: LL([[106.8, -6.1], [104.5, -7.6], [90, -18], [60, -30], [35, -37], [18.4, -34.2]]), at: 3.0},
  {pts: LL([[106.8, -6.1], [104, -3], [101, 2.5], [95, 6], [82, 6.5], [79.9, 6.9]]), at: 3.35},
  {pts: LL([[106.8, -6.1], [107, 2], [111, 10], [116, 18], [120, 23.5], [126, 29], [129.87, 32.75]]), at: 3.65},
  {pts: LL([[106.8, -6.1], [116, -5.5], [124, -4.8], [128.2, -3.7], [129.9, -4.5]]), at: 3.95},
];
const BAT = geoW(106.83, -6.1), CAPE = geoW(18.4, -34.2), NAGA = geoW(129.87, 32.75);
const MapShot: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const k = ae.ease(t, S.map.in - 0.3, fr.wide ? S.map.out - 0.3 : S.map.out);
  // portrait: from Batavia glide out toward the Cape; landscape: from Batavia out to the whole Cape → Nagasaki span
  const a: V2 = fr.wide ? [BAT[0] - 260, BAT[1] - 140] : [BAT[0] - 60, BAT[1] - 120];
  const b: V2 = fr.wide ? [(CAPE[0] + NAGA[0]) / 2 - 60, (CAPE[1] + NAGA[1]) / 2 + 20] : [lerp(BAT[0], CAPE[0], 0.6), lerp(BAT[1], CAPE[1], 0.62)];
  const s = fr.wide ? lerp(0.74, 0.5, k) : lerp(0.7, 0.54, k);
  const cx = lerp(a[0], b[0], k), cy = lerp(a[1], b[1], k);
  return (
    <Svg>
      <g transform={`translate(${fr.cx} ${fr.cy}) scale(${s}) translate(${-cx} ${-cy})`}>
        <MapDunia t={t} />
        {ROUTES.map((r, i) => <Route key={i} pts={r.pts} q={ae.ease(t, r.at, r.at + 1.5)} w={9} />)}
        {ROUTES.map((r, i) => {
          if (t < r.at + 0.9) return null;
          const p = alongPts(r.pts, ((t - r.at - 0.9) * 0.22 + i * 0.12) % 1);
          return <Indiaman key={i} x={p.p[0]} y={p.p[1] + 6} s={0.11} t={t} seed={i + 3} flip={Math.cos((p.ang * Math.PI) / 180) > 0} />;
        })}
        <Place p={BAT} t={t} at={3.0} name="Batavia" size={48} dx={-28} dy={44} anchor="end" />
        <Place p={geoW(79.9, 6.9)} t={t} at={3.9} name="Ceylon" size={40} dx={26} dy={14} />
        <Place p={CAPE} t={t} at={4.2} name="Tanjung Harapan" size={46} dx={26} dy={16} />
        <Place p={NAGA} t={t} at={4.45} name="Nagasaki" size={46} dx={-28} dy={-18} anchor="end" />
        <text x={geoW(22, fr.pick(3, -9))[0]} y={geoW(22, fr.pick(3, -9))[1]} textAnchor="middle" fontFamily={SERIF} fontSize={110} letterSpacing={30} fill={J.parchInk}>AFRIKA</text>
        <text x={geoW(79, 21)[0]} y={geoW(79, 21)[1]} textAnchor="middle" fontFamily={SERIF} fontSize={60} letterSpacing={14} fill={J.parchInk}
          opacity={ae.out(t, 4.3, 4.7)}>INDIA</text>
        <text x={geoW(70, -12)[0]} y={geoW(70, -12)[1]} textAnchor="middle" fontFamily={SERIF} fontSize={54} letterSpacing={12} fill="#3f6460">Samudra Hindia</text>
      </g>
      <MapFrame />
    </Svg>
  );
};
const MapTitles: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const ats = [...'2 ABAD'].map((_, i) => (i < 2 ? 3.45 + i * 0.05 : 3.62 + (i - 2) * 0.05));
  if (fr.wide) {
    const col = {x: 110, w: 640};
    return (
      <>
        <SerifLine t={t} at={3.1} text="selama hampir" y={92} size={64} {...col} />
        <SlamTitle t={t} at={3.45} ats={ats} text="2 ABAD" y={176} size={210} color={J.amber} {...col} />
        <Kicker t={t} at={4.25} text="JALUR DAGANG" y={416} {...col} />
      </>
    );
  }
  return (
    <>
      <SerifLine t={t} at={3.1} text="selama hampir" y={140} size={72} />
      <SlamTitle t={t} at={3.45} ats={ats} text="2 ABAD" y={220} size={250} color={J.amber} />
      <Kicker t={t} at={4.25} text="JALUR DAGANG" y={500} />
    </>
  );
};

// ================= 3 · dusk: the council room cracks =================
const DIRS: Array<{k: string; x: number; s: number; flip?: boolean; seed: number}> = [
  {k: 'burgerC', x: 210, s: 0.6, flip: true, seed: 3}, {k: 'koopman', x: 400, s: 0.62, flip: true, seed: 5},
  {k: 'direktur', x: 640, s: 0.66, seed: 1}, {k: 'pejabat', x: 860, s: 0.6, seed: 7},
];
const Room: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  const cam = framed(kb(t, S.room, {x: 0, y: 40, s: fr.wide ? 1.08 : 1.0}, {x: 0, y: fr.wide ? 90 : 110, s: fr.wide ? 1.2 : 1.12}, 0.3), fr, 300, 1010);
  const crack = ae.out(t, CRACK, CRACK + 0.5);
  const jolt = bump(t, CRACK, 6, 9, 3);
  const up = ae.out(t, CRACK + 0.08, CRACK + 0.4);
  const dust = (i: number) => {
    const at = CRACK + 0.05 + i * 0.07;
    if (t < at) return null;
    const q = clamp01((t - at) / 1.6);
    const x = 300 + i * 70 + Math.sin(q * 9 + i) * 10, y = 600 + q * q * 900;
    return <rect key={i} x={x} y={y} width={10} height={10} fill={J.stoneShade} transform={`rotate(${q * 200 + i * 40} ${x + 5} ${y + 5})`} />;
  };
  return (
    <Svg>
      <g transform={`translate(0 ${jolt})`}>
        <CouncilRoom t={t} cam={cam} mood="senja" crack={crack} swing={jolt * 1.2}
          people={DIRS.map((d, i) => (
            <Person key={i} id={`kd${i}`} look={C[d.k]} t={t} x={d.x} y={1640} s={d.s} seed={d.seed} flip={d.flip}
              pose={{look: [lerp(d.flip ? -0.6 : -0.7, (rnd(i) - 0.5) * 0.6, up), lerp(0.2, -1, up)], head: lerp(d.flip ? 2 : -2, -6, up),
                brow: up > 0.5 ? 'naik' : 'datar', mouth: up > 0.5 ? 'buka' : 'diam'}} />
          ))}
          onTable={<>
            <path d="M 300 1240 L 760 1240 L 740 1228 L 320 1228 Z" fill={J.parchment} stroke={J.ink} strokeWidth={3} />
            <Candle x={150} y={1244} t={t} h={90} s={0.9} />
            <Globe x={1100} y={1244} s={0.8} t={t} />
            <CoinStack x={820} y={1236} n={5} r={22} />
            <Quill x={380} y={1232} rot={10} s={0.7} />
            {fr.wide && <><CoinStack x={-140} y={1236} n={4} r={22} /><CoinStack x={-200} y={1236} n={2} r={22} /><Quill x={-420} y={1232} rot={-12} s={0.7} /></>}
          </>}
          lit={<g transform={layer(cam, 0.78)}>
            <Candle x={150} y={1244} t={t} h={90} s={0.9} layer="lit" halo={70} haloC="#e2b48a" />
          </g>} />
        <g transform={layer(cam, 0.3)}>{[0, 1, 2, 3, 4, 5, 6].map(dust)}</g>
      </g>
    </Svg>
  );
};
const RoomTitles: React.FC<{t: number}> = ({t}) => {
  const fr = useFrame();
  if (fr.wide) {
    const col = {x: 90, w: 640};
    return (
      <>
        <SerifLine t={t} at={5.6} text="Lalu..." y={110} size={76} {...col} />
        <SlamTitle t={t} at={CRACK} text="RUNTUH" y={196} size={230} step={0.05} {...col} />
        <SerifLine t={t} at={6.65} text="dari dalam." y={436} size={86} color={J.amber} {...col} />
      </>
    );
  }
  return (
    <>
      <SerifLine t={t} at={5.6} text="Lalu..." y={130} size={78} />
      <SlamTitle t={t} at={CRACK} text="RUNTUH" y={210} size={270} step={0.05} />
      <SerifLine t={t} at={6.65} text="dari dalam." y={480} size={92} color={J.amber} />
    </>
  );
};

// ================= composition =================
const SHOTS: Array<{s: Shot; scene: React.FC<{t: number}>; titles: React.FC<{t: number}>}> = [
  {s: S.harbour, scene: Harbour, titles: HarbourTitles}, {s: S.map, scene: MapShot, titles: MapTitles}, {s: S.room, scene: Room, titles: RoomTitles},
];

export const KongloDemo: React.FC = () => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const ready = useKglFonts();
  if (!ready) return <AbsoluteFill style={{background: J.sky[2]}} />;
  return (
    <AbsoluteFill style={{background: J.sky[2], overflow: 'hidden'}}>
      {SHOTS.map((e, i) => {
        if (t < e.s.in || t >= e.s.out) return null;
        const o = e.s.in < 0 ? 1 : ae.ease(t, e.s.in, e.s.full);
        const nx = SHOTS[i + 1]?.s.in ?? 999;
        const to = 1 - ae.ease(t, nx - 0.16, nx + 0.12); // outgoing titles clear before the next shot's titles land
        const Sc = e.scene, Ti = e.titles;
        return (
          <AbsoluteFill key={i} style={{opacity: o}}>
            <Sc t={t} />
            {to > 0.001 && <AbsoluteFill style={{opacity: to}}><Ti t={t} /></AbsoluteFill>}
          </AbsoluteFill>
        );
      })}
      <Caption t={t} pages={PAGES} />
    </AbsoluteFill>
  );
};
