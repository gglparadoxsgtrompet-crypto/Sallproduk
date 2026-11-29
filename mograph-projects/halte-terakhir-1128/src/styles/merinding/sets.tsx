import React from 'react';
import {renderQuality} from '../shared';
import {cl, GlassDrops, HEAD, lightning, mixHex, MR, nightTone, RainLines, Splashes, srnd} from './kit';

// MERINDING sets — all in world coordinates (draw them inside <Stage xf={camXf(...)}>), outline-less flat shapes with
// one hard shade band, wide enough for both 9:16 and 16:9 framings.
//
//   KosFacade   world 2600×2000: a two-storey kos at night in the rain (6 rooms, balcony corridor, side stairs, rooftop
//               shed with a 7th little window, sign board "1–6", gate + street lamp, wet street with reflections).
//               Portrait frame ≈ x 760–1840 / landscape ≈ s 0.9 around (1300, 1050).
//   KosRoom     world 2600×2000: a kos bedroom — rain window centre (1300, 580), bed (seat point (1300, 1268) for a seated
//               <Remaja>), desk + lamp right, wall clock, door left with peephole, lever handle and a light seam under it.
//   Corridor    3-D one-point corridor (doors left, railing + rain right, tube lights that flicker) projected to world
//               2600×2000; `fisheye` bends every edge for the peephole view.
//   DoorClose   world 1400×2000 close-up of the inside of the door: lever handle (turn 0..1), bolt, peephole, light seam
//               with two shadow "feet".
//   Peephole    screen-space fisheye lens on the corridor (breathing, chromatic edge).

const q = () => renderQuality() === 'lite';

// ---------- small pieces ----------
export const WallClock: React.FC<{x: number; y: number; r: number; h: number; m: number; dark?: number; face?: string}> = ({x, y, r, h, m, dark = 0, face = '#E9E4F4'}) => {
  const c = (k: string) => nightTone(k, dark);
  const ma = (m / 60) * Math.PI * 2, ha = ((h % 12) / 12 + m / 720) * Math.PI * 2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx={6} cy={10} r={r} fill="#05071A" opacity={0.35} />
      <circle cx={0} cy={0} r={r} fill={c('#3A3058')} />
      <circle cx={0} cy={0} r={r * 0.86} fill={c(face)} />
      {Array.from({length: 12}, (_, i) => {
        const a = (i / 12) * Math.PI * 2, big = i % 3 === 0;
        return <line key={i} x1={Math.sin(a) * r * 0.74} y1={-Math.cos(a) * r * 0.74} x2={Math.sin(a) * r * (big ? 0.56 : 0.64)} y2={-Math.cos(a) * r * (big ? 0.56 : 0.64)}
          stroke={c('#2A2340')} strokeWidth={big ? 7 : 4} strokeLinecap="round" />;
      })}
      <line x1={0} y1={0} x2={Math.sin(ha) * r * 0.42} y2={-Math.cos(ha) * r * 0.42} stroke={c('#1C1730')} strokeWidth={11} strokeLinecap="round" />
      <line x1={0} y1={0} x2={Math.sin(ma) * r * 0.66} y2={-Math.cos(ma) * r * 0.66} stroke={c(MR.redDk)} strokeWidth={7} strokeLinecap="round" />
      <circle cx={0} cy={0} r={9} fill={c('#1C1730')} />
    </g>
  );
};

/** Distant city skyline (flat rows) with a few warm windows. */
const Skyline: React.FC<{x: number; y: number; w: number; seed?: number; fill?: string; win?: number; flash?: number}> = React.memo(({x, y, w, seed = 3, fill = MR.n3, win = 0.5}) => {
  const els: React.ReactNode[] = [];
  let xx = x;
  let i = 0;
  while (xx < x + w) {
    const bw = 90 + srnd(seed + i * 1.7) * 160, bh = 120 + srnd(seed * 2 + i * 3.1) * 300;
    els.push(<rect key={`b${i}`} x={xx} y={y - bh} width={bw + 2} height={bh + 400} fill={fill} />);
    for (let k = 0; k < 6; k++) {
      if (srnd(seed * 5 + i * 11 + k) > 0.55) continue;
      const wx = xx + 14 + srnd(seed + i * 7 + k * 3) * (bw - 40), wy = y - bh + 24 + srnd(seed * 3 + i + k * 5) * (bh - 60);
      els.push(<rect key={`w${i}-${k}`} x={wx} y={wy} width={14} height={18} fill={MR.amber} opacity={win} />);
    }
    xx += bw;
    i++;
  }
  return <g>{els}</g>;
});

/** Flat moon with a slow cloud passing. */
const Moon: React.FC<{t: number; x: number; y: number; r: number}> = ({t, x, y, r}) => (
  <g>
    <circle cx={x} cy={y} r={r * 1.9} fill={MR.moon} opacity={0.05} />
    <circle cx={x} cy={y} r={r * 1.35} fill={MR.moon} opacity={0.06} />
    <circle cx={x} cy={y} r={r} fill={MR.moon} />
    <circle cx={x + r * 0.3} cy={y - r * 0.2} r={r * 0.18} fill="#CFCBEA" />
    <circle cx={x - r * 0.35} cy={y + r * 0.3} r={r * 0.12} fill="#CFCBEA" />
    <g transform={`translate(${(((t * 14) % 900) - 450).toFixed(1)} 0)`}>
      <path d={`M ${x - 260} ${y + 30} Q ${x - 220} ${y - 30} ${x - 140} ${y} Q ${x - 90} ${y - 50} ${x - 20} ${y + 10} Q ${x + 60} ${y} ${x + 70} ${y + 50} L ${x - 270} ${y + 50} Z`} fill={MR.n3} opacity={0.9} />
    </g>
  </g>
);

// ---------- FACADE ----------
const UNIT_X = (i: number) => 590 + i * 500; // room unit left x (3 per floor)
const FLOOR_Y = [1080, 600]; // top y of floor 1 / floor 2 (ground floor first)
/** Window of a room unit. lit 0..1. */
const FacadeWindow: React.FC<{x: number; y: number; lit: number; curtain?: string; shadow?: boolean}> = ({x, y, lit, curtain = '#C9603F', shadow}) => {
  const glass = mixHex(MR.glass, MR.amber, lit);
  return (
    <g>
      <rect x={x - 10} y={y - 10} width={240} height={190} fill={MR.trim} />
      <rect x={x} y={y} width={220} height={170} fill={glass} />
      {lit > 0.02 && (
        <g opacity={lit}>
          <path d={`M ${x} ${y} L ${x + 70} ${y} Q ${x + 56} ${y + 90} ${x + 30} ${y + 170} L ${x} ${y + 170} Z`} fill={curtain} opacity={0.85} />
          <path d={`M ${x + 220} ${y} L ${x + 150} ${y} Q ${x + 164} ${y + 90} ${x + 190} ${y + 170} L ${x + 220} ${y + 170} Z`} fill={curtain} opacity={0.85} />
          {shadow && <path d={`M ${x + 96} ${y + 170} L ${x + 96} ${y + 92} Q ${x + 110} ${y + 52} ${x + 124} ${y + 92} L ${x + 124} ${y + 170} Z`} fill="#3A1E10" opacity={0.6} />}
        </g>
      )}
      {lit <= 0.02 && <path d={`M ${x + 20} ${y + 150} L ${x + 120} ${y + 20} M ${x + 70} ${y + 160} L ${x + 180} ${y + 30}`} stroke={MR.glassLt} strokeWidth={10} opacity={0.6} />}
      <rect x={x + 106} y={y} width={8} height={170} fill={MR.trim} />
      <rect x={x - 14} y={y + 172} width={248} height={14} fill={MR.concrete} />
    </g>
  );
};
const FacadeDoor: React.FC<{x: number; y: number; n: number; lit?: number}> = ({x, y, n}) => (
  <g>
    <rect x={x - 8} y={y - 8} width={166} height={308} fill={MR.trim} />
    <rect x={x} y={y} width={150} height={300} fill={MR.wood} />
    <rect x={x + 112} y={y} width={38} height={300} fill={MR.woodDk} />
    <rect x={x + 20} y={y + 26} width={90} height={100} fill={MR.woodDk} opacity={0.6} />
    <rect x={x + 20} y={y + 150} width={90} height={120} fill={MR.woodDk} opacity={0.6} />
    <circle cx={x + 124} cy={y + 160} r={7} fill={MR.amberDk} />
    <rect x={x + 44} y={y - 50} width={62} height={38} rx={6} fill={MR.white} opacity={0.85} />
    <text x={x + 75} y={y - 21} textAnchor="middle" fontFamily={HEAD} fontWeight={800} fontSize={30} fill={MR.n1}>{n}</text>
  </g>
);

export type FacadeProps = {t: number; lit?: number[]; attic?: number; flicker?: number[]; strikes?: number[]; rain?: number; shadowIn?: number; lampOn?: number};
/** The kos at night. `lit` = 6 window lights (rooms 1–6: ground floor 1–3, upper 4–6), `attic` = the 7th little window
 *  on the rooftop shed, `flicker` = rooms whose light buzzes, `strikes` = lightning times, `shadowIn` = room whose lit
 *  curtain shows a figure. */
export const KosFacade: React.FC<FacadeProps> = ({t, lit = [1, 0, 1, 0, 1, 1], attic = 0, flicker = [], strikes = [], rain = 1, shadowIn = -1, lampOn = 1}) => {
  const L = lightning(t, strikes);
  const sky = (k: string) => mixHex(k, '#8A94D6', L * 0.55);
  const wins = lit.map((v, i) => (flicker.includes(i + 1) ? v * (srnd(Math.floor(t * 7) + i * 13) > 0.25 ? 1 : 0.35) : v));
  return (
    <g>
      {/* sky in posterised bands */}
      <rect x={-400} y={-600} width={3400} height={3200} fill={sky(MR.n0)} />
      <rect x={-400} y={200} width={3400} height={2400} fill={sky(MR.n1)} />
      <rect x={-400} y={600} width={3400} height={2000} fill={sky(MR.n2)} />
      <Moon t={t} x={2050} y={250} r={78} />
      <Skyline x={-400} y={1000} w={3400} seed={5} fill={sky(MR.n3)} win={0.35} />
      {/* neighbours */}
      <rect x={-300} y={760} width={720} height={1000} fill={MR.n2} />
      {[0, 1, 2].map((k) => <rect key={k} x={-200 + k * 200} y={860 + (k % 2) * 220} width={110} height={130} fill={k === 1 ? MR.amber : MR.glass} opacity={k === 1 ? 0.55 : 1} />)}
      <rect x={2180} y={820} width={800} height={1000} fill={MR.n2} />
      {[0, 1].map((k) => <rect key={k} x={2300 + k * 260} y={920} width={120} height={140} fill={MR.glass} />)}
      {/* rooftop: shed with the 7th window, water tank, antenna, clothesline */}
      <rect x={700} y={380} width={300} height={200} fill={MR.wallDk} />
      <rect x={700} y={360} width={320} height={30} fill={MR.trim} />
      <rect x={810} y={430} width={90} height={80} fill={mixHex(MR.glass, MR.red, attic * 0.9)} />
      {attic > 0.02 && <rect x={810} y={430} width={90} height={80} fill={MR.red} opacity={attic * 0.35} />}
      <rect x={851} y={430} width={8} height={80} fill={MR.trim} />
      <g>
        <rect x={1760} y={430} width={8} height={130} fill={MR.trim} />
        <rect x={1880} y={430} width={8} height={130} fill={MR.trim} />
        <rect x={1730} y={330} width={190} height={120} rx={30} fill={MR.n4} />
        <rect x={1730} y={360} width={190} height={14} fill={MR.n3} />
        <line x1={1960} y1={560} x2={1960} y2={300} stroke={MR.trim} strokeWidth={8} />
        <path d="M 1910 330 L 2010 330 M 1920 370 L 2000 370" stroke={MR.trim} strokeWidth={7} />
        <path d={`M 1570 450 Q 1640 ${470 + Math.sin(t * 1.3) * 4} 1720 440`} stroke={MR.trim} strokeWidth={4} fill="none" />
        {[1610, 1680].map((x, k) => (
          <g key={x} transform={`rotate(${(Math.sin(t * 1.6 + k) * 4).toFixed(2)} ${x} 458)`}>
            <path d={`M ${x - 26} 458 L ${x + 26} 458 L ${x + 22} ${520 + (k % 2) * 20} L ${x - 22} ${520 + (k % 2) * 20} Z`} fill={[MR.n4, '#5A3D6E', MR.n5, '#3F5A6E'][k]} />
          </g>
        ))}
      </g>
      {/* building body */}
      <rect x={500} y={560} width={1600} height={1000} fill={MR.wall} />
      <rect x={1880} y={560} width={220} height={1000} fill={MR.wallDk} />
      <rect x={480} y={540} width={1640} height={40} fill={MR.wallLt} />
      {[1, 0].map((fl) => (
        <g key={fl}>
          {[0, 1, 2].map((u) => {
            const n = fl * 3 + u + 1;
            const x0 = UNIT_X(u), y0 = FLOOR_Y[fl];
            return (
              <g key={u}>
                <FacadeWindow x={x0 + 20} y={y0 + 120} lit={wins[n - 1]} curtain={['#C9603F', '#5F7FC4', '#B9507A', '#3F9A8C', '#C98A3F', '#4AA89A'][n - 1]} shadow={shadowIn === n} />
                <FacadeDoor x={x0 + 300} y={y0 + 140} n={n} />
                <rect x={x0 + 250} y={y0 + 60} width={22} height={22} rx={4} fill={MR.amberLt} opacity={0.5 * (fl === 1 ? lampOn : 1)} />
              </g>
            );
          })}
        </g>
      ))}
      {/* upper balcony slab + railing */}
      <rect x={480} y={1040} width={1640} height={46} fill={MR.concrete} />
      <rect x={480} y={1076} width={1640} height={10} fill={MR.concreteDk} />
      <rect x={480} y={940} width={1640} height={12} fill={MR.n5} />
      {Array.from({length: 33}, (_, i) => <rect key={i} x={490 + i * 50} y={948} width={8} height={94} fill={MR.n5} />)}
      {/* side stairs */}
      <path d="M 300 1560 L 500 1086 L 500 1130 L 340 1560 Z" fill={MR.concreteDk} />
      {Array.from({length: 9}, (_, i) => <rect key={i} x={312 + i * 21} y={1530 - i * 52} width={44} height={10} fill={MR.concrete} />)}
      <path d="M 280 1470 L 480 1000" stroke={MR.n5} strokeWidth={8} />
      {/* fence + gate */}
      <rect x={-300} y={1560} width={1340} height={70} fill={MR.n3} />
      <rect x={1560} y={1560} width={1440} height={70} fill={MR.n3} />
      {Array.from({length: 11}, (_, i) => <rect key={i} x={1050 + i * 48} y={1500} width={10} height={140} fill={MR.n4} />)}
      <rect x={1040} y={1500} width={520} height={10} fill={MR.n4} />
      <g transform="translate(1300 500)">
        <rect x={-200} y={-10} width={12} height={70} fill={MR.trim} /><rect x={188} y={-10} width={12} height={70} fill={MR.trim} />
        <rect x={-260} y={-90} width={520} height={110} rx={12} fill={MR.n1} />
        <rect x={-252} y={-82} width={504} height={94} rx={8} fill="none" stroke={MR.amberDk} strokeWidth={4} />
        <text x={0} y={-24} textAnchor="middle" fontFamily={HEAD} fontWeight={800} fontSize={54} fill={MR.amber} letterSpacing={4}>KOS MELATI</text>
        <text x={0} y={4} textAnchor="middle" fontFamily={HEAD} fontWeight={700} fontSize={22} fill={MR.amberLt} letterSpacing={6} opacity={0.85}>PUTRA · KAMAR 1–6</text>
      </g>
      {/* street lamp */}
      <g>
        <rect x={2290} y={1000} width={14} height={700} fill={MR.n4} />
        <path d="M 2297 1004 Q 2297 960 2240 960 L 2200 960" stroke={MR.n4} strokeWidth={12} fill="none" />
        <path d="M 2170 960 L 2236 960 L 2226 984 L 2180 984 Z" fill={MR.n5} />
        <ellipse cx={2203} cy={988} rx={20} ry={8} fill={MR.amberLt} opacity={lampOn} />
        <path d="M 2183 990 L 2223 990 L 2420 1730 L 1990 1730 Z" fill={MR.amber} opacity={0.08 * lampOn} />
        <ellipse cx={2205} cy={1735} rx={240} ry={40} fill={MR.amber} opacity={0.12 * lampOn} />
      </g>
      {/* wet street with reflections */}
      <rect x={-400} y={1630} width={3400} height={600} fill={MR.n1} />
      <rect x={-400} y={1630} width={3400} height={18} fill={MR.n3} />
      {[0, 1, 2].map((u) => wins[3 + u] > 0.05 && (
        <rect key={u} x={UNIT_X(u) + 60} y={1700 + u * 8} width={150} height={60} rx={30} fill={MR.amber} opacity={0.18 * wins[3 + u]} />
      ))}
      <ellipse cx={900} cy={1820} rx={260} ry={34} fill={MR.n3} />
      <ellipse cx={1800} cy={1880} rx={200} ry={26} fill={MR.n3} />
      {/* rain */}
      {rain > 0 && <>
        <RainLines t={t} x={-400} y={-200} w={3400} h={2200} count={q() ? 90 : 140} speed={1500} len={50} slant={0.16} opacity={0.22 * rain} width={2} seed={11} />
        <RainLines t={t} x={-400} y={-200} w={3400} h={2200} count={q() ? 40 : 60} speed={2300} len={110} slant={0.16} opacity={0.4 * rain} width={3.5} seed={23} />
        <Splashes t={t} x={-200} y={1640} w={3000} count={18} />
      </>}
      {L > 0.01 && <rect x={-400} y={-600} width={3400} height={3200} fill="#B9C2FF" opacity={L * 0.12} />}
    </g>
  );
};

// ---------- ROOM ----------
/** Seat point of the bed: draw a seated <Remaja> at translate(1300 1320). */
export const ROOM_SEAT: [number, number] = [1300, 1320];
export type RoomProps = {t: number; sleeper?: number; shadowOf?: [number, number] | null; lamp?: number; clock?: [number, number]; handle?: number; seam?: number; feet?: number; laptop?: number; strikes?: number[]; rain?: number; curtainSway?: number};
/** Kos bedroom (world 2600×2000). Draw a seated <Remaja> after it at translate(ROOM_SEAT) (1300, 1320); `shadowOf` = the
 *  seated character's seat point → its shadow on the wall from the desk lamp.
 *  lamp 1 = desk lamp on (warm), 0 = off (night tone + moonlight patch). handle 0..1 = lever turned down. seam 0..1 =
 *  corridor light under the door; feet 0..1 = two shadows in it. */
export const KosRoom: React.FC<RoomProps> = ({t, sleeper = 0, shadowOf = null, lamp = 1, clock = [23, 59], handle = 0, seam = 0.8, feet = 0, laptop = 1, strikes = [], rain = 1, curtainSway = 1}) => {
  const dark = (1 - lamp) * 0.95;
  const c = (k: string) => nightTone(k, dark);
  const L = lightning(t, strikes);
  const wall = c('#2C3668'), wallDk = c('#232C5A'), wallLt = c('#36417A');
  const wood = c('#5B4370'), woodDk = c('#45325A'), woodLt = c('#6E5585');
  const win = {x: 1010, y: 250, w: 580, h: 640};
  const sway = Math.sin(t * 0.9) * 6 * curtainSway;
  const hr = handle * -38;
  return (
    <g>
      {/* wall */}
      <rect x={-900} y={-300} width={4400} height={1820} fill={wall} />
      <rect x={-900} y={1150} width={4400} height={370} fill={wallDk} />
      <rect x={-900} y={1140} width={4400} height={14} fill={c('#3B4682')} />
      {/* outside through the window */}
      <g>
        <defs><clipPath id="mrd-win"><rect x={win.x} y={win.y} width={win.w} height={win.h} /></clipPath></defs>
        <g clipPath="url(#mrd-win)">
          <rect x={win.x} y={win.y} width={win.w} height={win.h} fill={mixHex(MR.n1, '#7C86D0', L * 0.6)} />
          <circle cx={win.x + 440} cy={win.y + 120} r={46} fill={MR.moon} opacity={0.85} />
          <Skyline x={win.x - 40} y={win.y + 560} w={win.w + 80} seed={9} fill={MR.n2} win={0.6} />
          <RainLines t={t} x={win.x} y={win.y} w={win.w} h={win.h} count={q() ? 30 : 46} speed={1700} len={60} slant={0.12} opacity={0.45 * rain} width={2.4} seed={5} />
          <GlassDrops t={t} x={win.x} y={win.y} w={win.w} h={win.h} />
        </g>
        <rect x={win.x - 24} y={win.y - 24} width={win.w + 48} height={win.h + 48} fill="none" stroke={woodDk} strokeWidth={30} />
        <rect x={win.x + win.w / 2 - 8} y={win.y} width={16} height={win.h} fill={woodDk} />
        <rect x={win.x} y={win.y + win.h * 0.45} width={win.w} height={14} fill={woodDk} />
        <rect x={win.x - 50} y={win.y + win.h + 18} width={win.w + 100} height={26} fill={woodLt} />
        {L > 0.02 && <path d={`M ${win.x} ${win.y + win.h} L ${win.x + win.w} ${win.y + win.h} L ${win.x + win.w + 260} 1500 L ${win.x - 260} 1500 Z`} fill="#C9D0FF" opacity={L * 0.18} />}
      </g>
      {/* curtains */}
      {[-1, 1].map((s) => {
        const x0 = s < 0 ? win.x - 110 : win.x + win.w + 110;
        const inner = s < 0 ? win.x + 70 : win.x + win.w - 70;
        return (
          <g key={s}>
            <path d={`M ${x0} ${win.y - 70} L ${inner} ${win.y - 70} Q ${inner - s * 60 + sway} ${win.y + 360} ${inner - s * 40 + sway * 1.4} ${win.y + win.h + 70} L ${x0 + s * 10} ${win.y + win.h + 70} Z`} fill={c('#8E3B5A')} />
            <path d={`M ${(x0 + inner) / 2} ${win.y - 60} Q ${(x0 + inner) / 2 - s * 20 + sway} ${win.y + 360} ${(x0 + inner) / 2 - s * 10 + sway * 1.2} ${win.y + win.h + 70}`} stroke={c('#6F2C47')} strokeWidth={14} fill="none" />
          </g>
        );
      })}
      <rect x={win.x - 160} y={win.y - 84} width={win.w + 320} height={16} rx={8} fill={woodDk} />
      {/* moonlight patch on the floor (stronger when the lamp is off) */}
      <path d={`M ${win.x + 40} 1520 L ${win.x + win.w - 40} 1520 L ${win.x + win.w + 180} 1990 L ${win.x - 160} 1990 Z`} fill={MR.moon} opacity={0.04 + 0.07 * (1 - lamp)} />
      <g opacity={0.5 + 0.5 * (1 - lamp)}>
        {Array.from({length: 7}, (_, i) => {
          const k = ((t * 0.9 + srnd(i * 3.1)) % 1);
          const x = win.x + 60 + srnd(i * 7.7) * (win.w - 80) + k * 120;
          return <line key={i} x1={x} y1={1530 + k * 420} x2={x + 16} y2={1530 + k * 420 + 60} stroke="#0A0E26" strokeWidth={5} opacity={0.18 * Math.sin(Math.PI * k)} />;
        })}
      </g>
      {/* poster + hook jacket */}
      <g>
        <rect x={760} y={420} width={170} height={240} fill={c('#E3A93F')} />
        <circle cx={845} cy={510} r={50} fill={c('#2C3668')} />
        <rect x={780} y={590} width={130} height={14} fill={c('#2C3668')} />
        <rect x={780} y={616} width={90} height={12} fill={c('#2C3668')} />
      </g>
      {/* desk + lamp + laptop */}
      <g>
        <rect x={1800} y={1180} width={520} height={30} fill={woodLt} />
        <rect x={1820} y={1210} width={26} height={350} fill={woodDk} />
        <rect x={2274} y={1210} width={26} height={350} fill={woodDk} />
        <rect x={1900} y={1210} width={340} height={120} fill={wood} />
        <rect x={2050} y={1250} width={50} height={10} rx={5} fill={woodDk} />
        {/* books */}
        <rect x={1840} y={1118} width={160} height={30} fill={c('#3F9A8C')} />
        <rect x={1852} y={1148} width={150} height={32} fill={c('#C9603F')} />
        <rect x={1846} y={1086} width={130} height={32} fill={c('#5F7FC4')} />
        {/* laptop */}
        <path d="M 2040 1180 L 2240 1180 L 2256 1172 L 2024 1172 Z" fill={c('#5A6080')} />
        <path d="M 2050 1172 L 2068 1040 L 2228 1040 L 2242 1172 Z" fill={c('#3A3F5C')} />
        <path d="M 2062 1162 L 2078 1054 L 2218 1054 L 2232 1162 Z" fill={mixHex('#1A2142', '#8EC5FF', 0.55 * laptop)} />
        {laptop > 0.05 && <path d="M 2090 1080 L 2200 1080 M 2088 1100 L 2180 1100 M 2086 1120 L 2196 1120" stroke="#E9EEFF" strokeWidth={6} opacity={0.5 * laptop} />}
        {/* lamp */}
        <rect x={2200} y={1160} width={90} height={22} rx={8} fill={c('#2F2A44')} />
        <path d="M 2244 1162 L 2210 1000 L 2120 960" stroke={c('#2F2A44')} strokeWidth={14} fill="none" strokeLinejoin="round" />
        <path d="M 2060 930 L 2160 930 L 2186 1000 L 2034 1000 Z" fill={c('#E3A93F')} transform="rotate(-14 2110 965)" />
        {lamp > 0.02 && <>
          <ellipse cx={2104} cy={1010} rx={30} ry={12} fill={MR.amberLt} opacity={lamp} />
          <path d="M 2060 1006 L 2150 1012 L 2300 1180 L 1860 1180 Z" fill={MR.amber} opacity={0.16 * lamp} />
          <ellipse cx={2080} cy={1180} rx={250} ry={22} fill={MR.amber} opacity={0.22 * lamp} />
        </>}
        {/* mug */}
        <rect x={1960} y={1130} width={44} height={50} rx={8} fill={c('#E9E4F4')} />
        <path d="M 2004 1142 Q 2024 1150 2004 1168" stroke={c('#E9E4F4')} strokeWidth={7} fill="none" />
      </g>
      <WallClock x={2060} y={560} r={96} h={clock[0]} m={clock[1]} dark={dark} />
      {/* wardrobe + hanging towel, far right (16:9 framings) */}
      <g>
        <rect x={2440} y={520} width={520} height={990} fill={woodDk} />
        <rect x={2464} y={544} width={230} height={940} fill={wood} />
        <rect x={2706} y={544} width={230} height={940} fill={wood} />
        <rect x={2670} y={940} width={12} height={90} rx={6} fill={c('#B8B4CC')} />
        <rect x={2718} y={940} width={12} height={90} rx={6} fill={c('#B8B4CC')} />
        <path d="M 2380 700 L 2440 700 L 2440 980 Q 2410 1000 2380 980 Z" fill={c('#C9603F')} />
      </g>
      {/* door (left) */}
      <g>
        <rect x={330} y={610} width={340} height={900} fill={woodDk} />
        <rect x={360} y={640} width={280} height={870} fill={wood} />
        <rect x={590} y={640} width={50} height={870} fill={woodDk} opacity={0.6} />
        <rect x={392} y={690} width={200} height={300} fill={woodDk} opacity={0.5} />
        <rect x={392} y={1040} width={200} height={400} fill={woodDk} opacity={0.5} />
        <circle cx={495} cy={760} r={14} fill={c('#B8B4CC')} />
        <circle cx={495} cy={760} r={6} fill={c('#1A1530')} />
        <rect x={548} y={960} width={60} height={22} rx={6} fill={c('#B8B4CC')} />
        <rect x={578} y={1050} width={34} height={110} rx={12} fill={c('#B8B4CC')} />
        <g transform={`rotate(${hr.toFixed(2)} 595 1086)`}>
          <rect x={520} y={1076} width={90} height={22} rx={11} fill={c('#D8D4EA')} />
        </g>
        <circle cx={595} cy={1086} r={13} fill={c('#9E9AB4')} />
        <rect x={589} y={1122} width={12} height={22} rx={4} fill={c('#1A1530')} />
        {/* calendar on the door */}
        <rect x={420} y={800} width={140} height={150} fill={c('#E9E4F4')} />
        <rect x={420} y={800} width={140} height={34} fill={c(MR.redDk)} />
        {Array.from({length: 12}, (_, i) => <rect key={i} x={430 + (i % 4) * 32} y={846 + Math.floor(i / 4) * 32} width={22} height={22} fill={c('#B9B3CC')} />)}
        {/* seam of light under the door */}
        <rect x={360} y={1500} width={280} height={10} fill={MR.amberLt} opacity={seam} />
        {feet > 0.02 && <>
          <rect x={420} y={1500} width={46} height={10} fill={MR.n0} opacity={feet} />
          <rect x={516} y={1500} width={46} height={10} fill={MR.n0} opacity={feet} />
        </>}
        <path d={`M 360 1510 L 640 1510 L 700 1600 L 300 1600 Z`} fill={MR.amberLt} opacity={0.06 * seam * (1 - feet * 0.6)} />
      </g>
      <rect x={712} y={1020} width={36} height={56} rx={6} fill={c('#B8B4CC')} />
      {/* floor + mat */}
      <rect x={-900} y={1500} width={4400} height={800} fill={c('#1E2550')} />
      {Array.from({length: 7}, (_, i) => <rect key={i} x={-900} y={1560 + i * 70} width={4400} height={4} fill={c('#262E5E')} />)}
      <path d="M 820 1560 L 1780 1560 L 1880 1760 L 720 1760 Z" fill={c('#6A4A6E')} />
      {Array.from({length: 6}, (_, i) => <path key={i} d={`M ${830 - i * 18} ${1580 + i * 30} L ${1770 + i * 18} ${1580 + i * 30}`} stroke={c('#7E5A80')} strokeWidth={8} />)}
      {/* the character's shadow on the wall, thrown left by the desk lamp */}
      {shadowOf && lamp > 0.02 && (
        <g opacity={0.24 * lamp} fill="#0A0E26" transform={`translate(${shadowOf[0] - 1300} ${shadowOf[1] - ROOM_SEAT[1]})`}>
          <circle cx={1060} cy={ROOM_SEAT[1] - 540} r={176} />
          <path d={`M 900 ${ROOM_SEAT[1] - 380} L 1180 ${ROOM_SEAT[1] - 380} L 1220 ${ROOM_SEAT[1] - 40} L 860 ${ROOM_SEAT[1] - 40} Z`} />
        </g>
      )}
      {/* bed (behind the seated character): headboard, mattress, pillow, blanket, frame front */}
      <g>
        <rect x={860} y={1050} width={880} height={260} rx={24} fill={woodDk} />
        <rect x={890} y={1080} width={820} height={210} rx={16} fill={wood} />
        <rect x={870} y={1290} width={860} height={84} rx={18} fill={c('#DCD7EC')} />
        <rect x={870} y={1346} width={860} height={28} rx={10} fill={c('#BDB6D6')} />
        <path d="M 1160 1300 Q 1300 1330 1440 1300" stroke={c('#BDB6D6')} strokeWidth={8} fill="none" />
        <rect x={900} y={1210} width={250} height={104} rx={46} fill={c('#EEEAF7')} />
        <path d="M 1450 1304 Q 1560 1250 1720 1290 L 1730 1356 Q 1600 1370 1450 1356 Z" fill={c('#3F5FA8')} />
        <path d="M 1500 1320 Q 1600 1290 1700 1310" stroke={c('#5A7AC4')} strokeWidth={10} fill="none" />
        {sleeper > 0.01 && (
          <g opacity={sleeper}>
            {/* a body under the blanket, head on the pillow: only a tuft of hair shows */}
            <path d={`M 1000 1262 Q 1010 ${1196 + Math.sin(t * 1.9) * 3} 1110 1200 Q 1200 1170 1330 ${1186 + Math.sin(t * 1.9) * 4} Q 1520 1176 1640 1214 Q 1712 1240 1716 1300 L 990 1300 Z`} fill={c('#3F5FA8')} />
            <path d="M 1120 1214 Q 1300 1196 1460 1206 M 1500 1212 Q 1600 1214 1680 1250" stroke={c('#5A7AC4')} strokeWidth={9} fill="none" strokeLinecap="round" />
            <path d="M 925 1236 Q 930 1196 968 1190 L 958 1172 L 990 1186 L 998 1162 L 1018 1190 Q 1046 1196 1040 1236 Z" fill={c(MR.hair)} />
          </g>
        )}
        <rect x={880} y={1372} width={840} height={118} rx={10} fill={c('#45325A')} />
        <rect x={900} y={1386} width={800} height={10} fill={c('#5B4370')} />
        <rect x={890} y={1484} width={40} height={36} fill={c('#372B4A')} />
        <rect x={1670} y={1484} width={40} height={36} fill={c('#372B4A')} />
      </g>
    </g>
  );
};
// ---------- CORRIDOR (3-D, optional fisheye) ----------
type V3 = [number, number, number];
type P2 = [number, number];
const VP: P2 = [1300, 930];
const CAMX = 0.32; // the viewer stands nearer the railing, so the doors on the left read
const proj = ([X, Y, Z]: V3): P2 => {
  const k = 1 / (1 + Z * 0.55);
  return [VP[0] + (X - CAMX) * 1350 * k, VP[1] + (0.42 - Y) * 2250 * k];
};
/** Fisheye (barrel) mapping around (cx, cy): points near the centre are magnified, edges compressed. */
export const fisheye = (cx: number, cy: number, R: number, k = 0.55) => ([x, y]: P2): P2 => {
  const dx = (x - cx) / R, dy = (y - cy) / R;
  const r = Math.hypot(dx, dy);
  if (r < 1e-6) return [x, y];
  const r2 = Math.tanh(r * (1 + k)) / Math.tanh(1 + k) * 1.04;
  return [cx + (dx / r) * r2 * R, cy + (dy / r) * r2 * R];
};
const polyD = (pts: V3[], map: (p: P2) => P2, seg = 10, closed = true) => {
  const out: P2[] = [];
  const n = pts.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    for (let s = 0; s < seg; s++) {
      const k = s / seg;
      out.push(map(proj([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k])));
    }
  }
  if (!closed) out.push(map(proj(pts[n - 1])));
  return 'M ' + out.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L ') + (closed ? ' Z' : '');
};

export type CorridorProps = {t: number; dusk?: number; fisheyeOn?: boolean; tube?: number[]; flicker?: number[]; strikes?: number[]; doors?: number[]; dim?: number; rain?: number};
/** Kos corridor (world 2600×2000, vanishing point (1300, 930)). `tube` = brightness of the three tube lights (near →
 *  far), `flicker` = which tubes buzz (index), `doors` = numbers on the left doors (near → far). */
export const Corridor: React.FC<CorridorProps> = ({t, dusk = 0, fisheyeOn = false, tube = [1, 1, 1], flicker = [], strikes = [], doors = [6, 5, 4], dim = 0, rain = 1}) => {
  const map = fisheyeOn ? fisheye(1300, 930, 1250, 0.7) : (p: P2) => p;
  const L = lightning(t, strikes);
  const tubes = tube.map((v, i) => (flicker.includes(i) ? v * (srnd(Math.floor(t * 9) + i * 7) > 0.3 ? 1 : srnd(Math.floor(t * 9) * 3 + i) > 0.5 ? 0.15 : 0.5) : v));
  const light = cl((tubes[0] * 0.45 + tubes[1] * 0.35 + tubes[2] * 0.2) * (1 - dim));
  const c = (k: string) => (dusk > 0 ? mixHex(k, '#E8946A', 0.22 * dusk) : nightTone(k, 1 - light));
  const D = (pts: V3[], seg = 10) => polyD(pts, map, seg);
  const ZF = 8;
  return (
    <g>
      <rect x={-300} y={-300} width={3200} height={2600} fill={c('#1A2048')} />
      {/* ceiling */}
      <path d={D([[-1, 1, 0], [1, 1, 0], [1, 1, ZF], [-1, 1, ZF]])} fill={c('#2B3466')} />
      {/* floor */}
      <path d={D([[-1, 0, 0], [1, 0, 0], [1, 0, ZF], [-1, 0, ZF]])} fill={c('#303A66')} />
      {[0.6, 1.4, 2.4, 3.6, 5, 6.6].map((z) => <path key={z} d={polyD([[-1, 0, z], [1, 0, z]], map, 12, false)} stroke={c('#2E375F')} strokeWidth={6} fill="none" />)}
      {[-0.5, 0, 0.5].map((x) => <path key={x} d={polyD([[x, 0, 0], [x, 0, ZF]], map, 14, false)} stroke={c('#2E375F')} strokeWidth={5} fill="none" />)}
      {/* left wall with doors */}
      <path d={D([[-1, 0, 0], [-1, 1, 0], [-1, 1, ZF], [-1, 0, ZF]])} fill={c('#2F3A70')} />
      <path d={D([[-1, 0, 0], [-1, 0.3, 0], [-1, 0.3, ZF], [-1, 0, ZF]])} fill={c('#27305F')} />
      {doors.map((n, i) => {
        const z = 1.1 + i * 2.4;
        return (
          <g key={n}>
            <path d={D([[-1, 0, z - 0.42], [-1, 0.74, z - 0.42], [-1, 0.74, z + 0.42], [-1, 0, z + 0.42]])} fill={c('#4A3A5E')} />
            <path d={D([[-1, 0.06, z - 0.32], [-1, 0.62, z - 0.32], [-1, 0.62, z + 0.32], [-1, 0.06, z + 0.32]])} fill={c('#3C2F50')} />
            <path d={D([[-1, 0.8, z - 0.14], [-1, 0.88, z - 0.14], [-1, 0.88, z + 0.14], [-1, 0.8, z + 0.14]], 4)} fill={c('#E9E4F4')} />
            {/* sandals */}
            <path d={D([[-0.86, 0, z - 0.28], [-0.72, 0, z - 0.28], [-0.72, 0, z - 0.05], [-0.86, 0, z - 0.05]], 3)} fill={c(i === 1 ? '#C9603F' : '#3F9A8C')} />
            <path d={D([[-0.68, 0, z - 0.3], [-0.54, 0, z - 0.3], [-0.54, 0, z - 0.07], [-0.68, 0, z - 0.07]], 3)} fill={c(i === 1 ? '#C9603F' : '#3F9A8C')} />
          </g>
        );
      })}
      {/* right side: low wall + posts, open to the rainy night */}
      <path d={D([[1, 0.34, 0], [1, 1, 0], [1, 1, ZF], [1, 0.34, ZF]])} fill={dusk > 0 ? mixHex(MR.n0, '#E07A52', dusk) : mixHex(MR.n0, '#6A74B8', L * 0.5)} />
      {dusk > 0 && <path d={D([[1, 0.34, 0], [1, 0.62, 0], [1, 0.62, ZF], [1, 0.34, ZF]])} fill={mixHex(MR.n0, '#F2B266', dusk)} />}
      {dusk > 0 && <path d={D([[1, 0.86, 0], [1, 1, 0], [1, 1, ZF], [1, 0.86, ZF]])} fill={mixHex(MR.n0, '#7A4C8C', dusk)} />}
      <path d={D([[1, 0, 0], [1, 0.34, 0], [1, 0.34, ZF], [1, 0, ZF]])} fill={c('#2A3363')} />
      <path d={polyD([[1, 0.34, 0], [1, 0.34, ZF]], map, 14, false)} stroke={c('#3E4980')} strokeWidth={14} fill="none" />
      {[0.4, 2.2, 4.4, 6.8].map((z) => <path key={z} d={D([[1, 0, z], [1, 1, z], [1, 1, z + 0.22], [1, 0, z + 0.22]], 6)} fill={c('#2F3A70')} />)}
      {rain > 0 && dusk <= 0 && (() => {
        const a = map(proj([1, 1, 0.2])), b = map(proj([1, 0.34, ZF]));
        return <RainLines t={t} x={Math.min(a[0], b[0]) - 40} y={a[1]} w={Math.abs(a[0] - b[0]) + 200} h={b[1] - a[1] + 600} count={36} speed={1500} len={50} slant={0.1} opacity={0.3 * rain} width={2.5} seed={41} />;
      })()}
      {/* far end wall + window */}
      <path d={D([[-1, 0, ZF], [1, 0, ZF], [1, 1, ZF], [-1, 1, ZF]], 4)} fill={c('#262F62')} />
      <path d={D([[-0.35, 0.42, ZF], [0.35, 0.42, ZF], [0.35, 0.8, ZF], [-0.35, 0.8, ZF]], 4)} fill={dusk > 0 ? mixHex(MR.n1, '#E8925E', dusk) : mixHex(MR.n1, '#7C86D0', L * 0.6)} />
      {/* tube lights + pools */}
      {[1.3, 4.0, 6.6].map((z, i) => (
        <g key={z}>
          <path d={D([[-0.06, 0, z - 0.5], [0.06, 0, z - 0.5], [0.5, 0, z + 0.5], [-0.5, 0, z + 0.5]], 6)} fill={MR.amberLt} opacity={0.0} />
          <path d={D([[-0.7, 0.002, z - 0.7], [0.7, 0.002, z - 0.7], [0.7, 0.002, z + 0.7], [-0.7, 0.002, z + 0.7]], 6)} fill="#DDE6FF" opacity={dusk > 0 ? 0 : 0.2 * tubes[i] * (1 - dim)} />
          <path d={D([[-0.12, 0.99, z - 0.45], [0.12, 0.99, z - 0.45], [0.12, 0.99, z + 0.45], [-0.12, 0.99, z + 0.45]], 4)} fill={mixHex('#4A5486', '#F2F6FF', dusk > 0 ? 0 : tubes[i] * (1 - dim))} />
        </g>
      ))}
    </g>
  );
};

/** Inside of the door, close (world 1400×2000, door centred at x 700). handle 0..1 lever turned down; rattle adds a
 *  small shake; seam 0..1 corridor light under the door; feet 0..1 two shadows in the seam; red 0..1 tints it. */
export const DoorClose: React.FC<{t: number; handle?: number; rattle?: number; seam?: number; feet?: number; dark?: number}> = ({t, handle = 0, rattle = 0, seam = 0.8, feet = 0, dark = 0.4}) => {
  const c = (k: string) => nightTone(k, dark);
  const rr = rattle * Math.sin(t * 2 * Math.PI * 5.5) * 3;
  return (
    <g>
      <rect x={-600} y={-300} width={2600} height={2600} fill={c('#2C3668')} />
      <rect x={180} y={-100} width={1040} height={2000} fill={c('#45325A')} />
      <rect x={220} y={-100} width={960} height={2000} fill={c('#5B4370')} />
      <rect x={1060} y={-100} width={120} height={2000} fill={c('#4E3A63')} />
      <rect x={300} y={40} width={640} height={620} fill={c('#4E3A63')} />
      <rect x={300} y={820} width={640} height={760} fill={c('#4E3A63')} />
      <rect x={320} y={60} width={600} height={580} fill={c('#5B4370')} />
      <rect x={320} y={840} width={600} height={720} fill={c('#5B4370')} />
      {/* peephole */}
      <circle cx={620} cy={300} r={40} fill={c('#B8B4CC')} />
      <circle cx={620} cy={300} r={22} fill={c('#141028')} />
      <circle cx={612} cy={292} r={7} fill="#FFFFFF" opacity={0.5} />
      {/* bolt */}
      <rect x={820} y={700} width={220} height={50} rx={10} fill={c('#B8B4CC')} />
      <rect x={860} y={712} width={200} height={26} rx={13} fill={c('#D8D4EA')} />
      <rect x={900} y={680} width={30} height={40} rx={8} fill={c('#D8D4EA')} />
      {/* lever handle */}
      <g transform={`translate(${rr.toFixed(2)} 0)`}>
        <rect x={880} y={930} width={130} height={360} rx={50} fill={c('#9E9AB4')} />
        <rect x={892} y={942} width={106} height={336} rx={42} fill={c('#B8B4CC')} />
        <rect x={930} y={1180} width={30} height={60} rx={10} fill={c('#1A1530')} />
        <g transform={`rotate(${(-40 * handle).toFixed(2)} 945 1040)`}>
          <rect x={620} y={1010} width={340} height={64} rx={32} fill={c('#6E6A86')} transform="translate(0 10)" opacity={0.6} />
          <rect x={620} y={1008} width={340} height={64} rx={32} fill={c('#E2DEF2')} />
          <rect x={640} y={1018} width={300} height={16} rx={8} fill="#FFFFFF" opacity={0.6} />
        </g>
        <circle cx={945} cy={1040} r={50} fill={c('#C9C5DD')} />
        <circle cx={945} cy={1040} r={30} fill={c('#E2DEF2')} />
      </g>
      {/* floor + seam */}
      <rect x={-600} y={1880} width={2600} height={500} fill={c('#1E2550')} />
      <rect x={220} y={1868} width={960} height={14} fill={MR.amberLt} opacity={seam} />
      {feet > 0.02 && <>
        <rect x={440} y={1868} width={130} height={14} fill={MR.n0} opacity={feet} />
        <rect x={720} y={1868} width={130} height={14} fill={MR.n0} opacity={feet} />
      </>}
      <path d="M 220 1882 L 1180 1882 L 1320 2100 L 80 2100 Z" fill={MR.amberLt} opacity={0.07 * seam * (1 - 0.7 * feet)} />
    </g>
  );
};

/** Peephole view (screen space, composition size): a fisheye lens on the corridor. `open` 0..1 irises the lens in;
 *  `breathe` scales it slightly like an eye moving closer. */
export const Peephole: React.FC<{t: number; W: number; H: number; open?: number; pan?: number; tube?: number[]; flicker?: number[]; strikes?: number[]; dim?: number}> = ({t, W, H, open = 1, pan = 0, tube, flicker, strikes, dim}) => {
  const R = Math.min(W, H) * 0.42 * (0.2 + 0.8 * open);
  const cx = W / 2, cy = H * (W > H ? 0.5 : 0.45);
  const br = 1 + 0.02 * Math.sin(t * 1.3);
  const s = (2 * R) / 2300 * 1.32 * br;
  const id = 'mrd-peep';
  return (
    <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0, background: '#05060F'}}>
      <defs>
        <clipPath id={id}><circle cx={cx} cy={cy} r={R} /></clipPath>
        <radialGradient id={`${id}-v`} cx="50%" cy="50%" r="50%">
          <stop offset="0.62" stopColor="#05060F" stopOpacity="0" />
          <stop offset="0.9" stopColor="#05060F" stopOpacity="0.55" />
          <stop offset="1" stopColor="#05060F" stopOpacity="0.95" />
        </radialGradient>
      </defs>
      <g clipPath={`url(#${id})`}>
        <g transform={`translate(${cx} ${cy}) scale(${s.toFixed(5)}) translate(${(-1300 - pan).toFixed(1)} -930)`}>
          <Corridor t={t} fisheyeOn tube={tube} flicker={flicker} strikes={strikes} dim={dim} />
        </g>
        <circle cx={cx} cy={cy} r={R} fill={`url(#${id}-v)`} />
      </g>
      <circle cx={cx - 3} cy={cy} r={R + 2} fill="none" stroke="#FF3B4E" strokeWidth={3} opacity={0.35} />
      <circle cx={cx + 3} cy={cy} r={R + 2} fill="none" stroke="#33E6FF" strokeWidth={3} opacity={0.3} />
      <circle cx={cx} cy={cy} r={R + 16} fill="none" stroke="#2A2E44" strokeWidth={26} />
      <circle cx={cx} cy={cy} r={R + 32} fill="none" stroke="#141726" strokeWidth={10} />
      <path d={`M ${cx - R * 0.55} ${cy - R * 0.7} Q ${cx - R * 0.2} ${cy - R * 0.92} ${cx + R * 0.2} ${cy - R * 0.86}`} stroke="#FFFFFF" strokeWidth={10} fill="none" opacity={0.12} strokeLinecap="round" />
    </svg>
  );
};

// ---------- the rule notice + world tags ----------
/** "PERATURAN KOS" sheet taped on the kitchen tiles (world 1600×2000, sheet centred at (800, 960)). `printed` = the
 *  ordinary rules (3 lines), `rule` = the red-marker rule (2–3 lines; the word JANGAN is set bigger and gets the
 *  underline), `w` = 0..1 write-on progress per rule line (w1 / w2 kept for two-line rules), under = 0..1 the underline,
 *  ring = 0..1 a marker loop around the rule. */
export const Notice: React.FC<{t: number; w1?: number; w2?: number; w?: number[]; under?: number; ring?: number; dark?: number; printed?: string[]; rule?: string[]}> = ({
  t, w1 = 1, w2 = 1, w, under = 1, ring = 0, dark = 0.15,
  printed = ['1. Tamu pulang jam 10 malam.', '2. Dapur dibersihkan sendiri.', '3. Bayar kos tiap tanggal 5.'], rule = ['4. Lewat jam 12 malam,', 'JANGAN balas grup kos.'],
}) => {
  const ws = w ?? [w1, w2, w2];
  const c = (k: string) => nightTone(k, dark);
  const x0 = 430, y0 = 430, W = 740, H = 1060;
  const sway = Math.sin(t * 0.8) * 0.6;
  return (
    <g>
      <rect x={-600} y={-300} width={2800} height={2600} fill={c('#3B4A7A')} />
      {Array.from({length: 26}, (_, i) => <rect key={`h${i}`} x={-600} y={-300 + i * 100} width={2800} height={5} fill={c('#33416E')} />)}
      {Array.from({length: 30}, (_, i) => <rect key={`v${i}`} x={-600 + i * 100} y={-300} width={5} height={2600} fill={c('#33416E')} />)}
      <path d="M 300 -300 L 1300 -300 L 1500 2300 L 100 2300 Z" fill="#E9F0FF" opacity={0.05} />
      {/* key hook */}
      <g>
        <rect x={1280} y={560} width={150} height={30} rx={8} fill={c('#5B4370')} />
        <circle cx={1320} cy={610} r={9} fill={c('#B8B4CC')} />
        <path d={`M 1320 610 L ${1316 + Math.sin(t * 1.4) * 4} 700`} stroke={c('#D8D4EA')} strokeWidth={8} strokeLinecap="round" />
        <circle cx={1316} cy={716} r={18} fill="none" stroke={c('#D8D4EA')} strokeWidth={7} />
        <rect x={1300} y={724} width={40} height={30} rx={6} fill={c(MR.amber)} />
        <text x={1320} y={747} textAnchor="middle" fontFamily={HEAD} fontWeight={800} fontSize={24} fill={MR.n1}>6</text>
      </g>
      <g transform={`rotate(${(-1.6 + sway).toFixed(2)} ${x0 + W / 2} ${y0})`}>
        <rect x={x0 + 14} y={y0 + 18} width={W} height={H} fill="#060818" opacity={0.35} />
        <rect x={x0} y={y0} width={W} height={H} fill={c('#F1ECDF')} />
        <rect x={x0 + W / 2 - 80} y={y0 - 26} width={160} height={52} fill={c('#E9DFA8')} opacity={0.85} transform={`rotate(4 ${x0 + W / 2} ${y0})`} />
        <text x={x0 + W / 2} y={y0 + 120} textAnchor="middle" fontFamily={HEAD} fontWeight={800} fontSize={58} fill={c('#2A2340')}>PERATURAN KOS</text>
        <text x={x0 + W / 2} y={y0 + 172} textAnchor="middle" fontFamily={HEAD} fontWeight={700} fontSize={34} letterSpacing={8} fill={c('#7A6E8E')}>MELATI</text>
        <rect x={x0 + 60} y={y0 + 200} width={W - 120} height={5} fill={c('#2A2340')} opacity={0.6} />
        {printed.map((l, i) => (
          <text key={i} x={x0 + 70} y={y0 + 290 + i * 84} fontFamily={HEAD} fontWeight={600} fontSize={40} fill={c('#3C3452')}>{l}</text>
        ))}
        {rule.map((l, i) => {
          const y = y0 + 566 + i * 86, fs = 52, x = x0 + 70 + (i > 0 ? 34 : 0);
          const k = l.indexOf('JANGAN');
          return (
            <g key={i}>
              <defs><clipPath id={`mrd-n${i}`}><rect x={x0 + 60} y={y - 66} width={(W - 90) * (ws[i] ?? 1)} height={92} /></clipPath></defs>
              <g clipPath={`url(#mrd-n${i})`}>
                <text x={x} y={y} fontFamily={HEAD} fontWeight={800} fontSize={fs} fill={c(MR.redDk)}>
                  {k < 0 ? l : <>{l.slice(0, k)}<tspan fontSize={fs * 1.1}>JANGAN</tspan>{l.slice(k + 6)}</>}
                </text>
              </g>
              {k >= 0 && <path d={`M ${x + k * fs * 0.5 - 4} ${y + 14} q ${fs * 2.1} -8 ${fs * 4.3} 0`} stroke={c(MR.red)} strokeWidth={9} fill="none" strokeLinecap="round"
                pathLength={1} strokeDasharray="1 2" strokeDashoffset={1 - under} opacity={under > 0.01 ? 1 : 0} />}
            </g>
          );
        })}
        {ring > 0.01 && <path d={`M ${x0 + 40} ${y0 + 600 + rule.length * 20} C ${x0 + 40} ${y0 + 470} ${x0 + W - 20} ${y0 + 470} ${x0 + W - 24} ${y0 + 590 + rule.length * 20} C ${x0 + W - 28} ${y0 + 690 + rule.length * 45} ${x0 + 60} ${y0 + 700 + rule.length * 45} ${x0 + 50} ${y0 + 600 + rule.length * 20}`}
          stroke={c(MR.red)} strokeWidth={8} fill="none" strokeLinecap="round" pathLength={1} strokeDasharray="1 2" strokeDashoffset={1 - ring} opacity={0.9} />}
        <text x={x0 + W - 70} y={y0 + H - 60} textAnchor="end" fontFamily={HEAD} fontWeight={700} fontSize={38} fill={c('#5A5070')}>— Bu Ratmi</text>
      </g>
    </g>
  );
};

/** Label tag in world coords: amber (or red) pill with a short leader line down to (x, y). q 0..1 pops it. */
export const WorldTag: React.FC<{x: number; y: number; text: string; q: number; dy?: number; red?: boolean; size?: number}> = ({x, y, text, q, dy = -110, red, size = 46}) => {
  if (q <= 0.001) return null;
  const w = text.length * size * 0.56 + 48, h = size * 1.45;
  const bg = red ? MR.red : MR.amber, fg = red ? '#FFFFFF' : MR.n0;
  return (
    <g transform={`translate(${x} ${y})`}>
      <line x1={0} y1={0} x2={0} y2={dy * Math.min(1, q * 1.4)} stroke={bg} strokeWidth={6} strokeLinecap="round" />
      <circle cx={0} cy={0} r={10} fill={bg} />
      <g transform={`translate(0 ${dy}) scale(${q.toFixed(4)})`}>
        <rect x={-w / 2} y={-h / 2 + 6} width={w} height={h} rx={h / 2} fill="#03040D" opacity={0.45} />
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={bg} />
        <text x={0} y={size * 0.36} textAnchor="middle" fontFamily={HEAD} fontWeight={800} fontSize={size} fill={fg} letterSpacing={1}>{text}</text>
      </g>
    </g>
  );
};

// ---------- asleep (top view) + the phone face-down ----------
/** A bed seen from above (world 1400×2000, bed centred at x 700): pillow, a sleeping cast member under the blanket (head
 *  at (660, 640)), the phone beside the pillow. `phoneLit` 0..1 = its screen on (light on the face and pillow),
 *  `buzz` 0..1 = vibrating. Pass `face` = a <Remaja> (mood tired, lid 1) to draw the head; the blanket covers the rest. */
export const SleepBed: React.FC<{t: number; face: React.ReactNode; phoneLit?: number; buzz?: number; dark?: number}> = ({t, face, phoneLit = 0, buzz = 0, dark = 0.55}) => {
  const c = (k: string) => nightTone(k, dark);
  const bx = buzz * Math.sin(t * 2 * Math.PI * 9) * 4;
  const br = Math.sin(t * Math.PI * 2 * 0.25);
  return (
    <g>
      <rect x={-800} y={-400} width={3000} height={2900} fill={c('#1E2550')} />
      {Array.from({length: 12}, (_, i) => <rect key={i} x={-800} y={-400 + i * 260} width={3000} height={6} fill={c('#262E5E')} />)}
      <rect x={170} y={180} width={1060} height={1820} rx={40} fill={c('#45325A')} />
      <rect x={200} y={210} width={1000} height={1760} rx={30} fill={c('#DCD7EC')} />
      <rect x={300} y={300} width={720} height={330} rx={120} fill={c('#EEEAF7')} />
      <path d="M 340 600 Q 660 650 980 600" stroke={c('#C9C3DE')} strokeWidth={14} fill="none" />
      <g transform="translate(660 900) rotate(-6) scale(0.86)">{face}</g>
      {/* blanket up to the chin, breathing */}
      <path d={`M 190 ${880 + br * 4} Q 660 ${820 + br * 8} 1210 ${880 + br * 4} L 1210 2000 L 190 2000 Z`} fill={c('#3F5FA8')} />
      {Array.from({length: 5}, (_, i) => <path key={i} d={`M 190 ${1020 + i * 200 + br * 3} Q 700 ${990 + i * 200 + br * 6} 1210 ${1020 + i * 200 + br * 3}`} stroke={c('#5A7AC4')} strokeWidth={12} fill="none" />)}
      <path d={`M 190 ${880 + br * 4} Q 660 ${820 + br * 8} 1210 ${880 + br * 4}`} stroke={c('#2E4A8C')} strokeWidth={18} fill="none" />
      <ellipse cx={380} cy={912} rx={56} ry={40} fill={c(MR.skin)} stroke={MR.ink} strokeWidth={5} />
      {/* the phone beside the pillow */}
      <g transform={`translate(${1030 + bx} 470) rotate(12)`}>
        {phoneLit > 0.01 && <ellipse cx={0} cy={0} rx={260} ry={300} fill={MR.ui.glow} opacity={0.12 * phoneLit} />}
        <rect x={-62} y={-112} width={124} height={224} rx={20} fill={c('#14161F')} stroke={MR.ink} strokeWidth={5} />
        <rect x={-54} y={-104} width={108} height={208} rx={14} fill={mixHex('#0E121A', '#BFE3FF', 0.55 * phoneLit)} />
        {phoneLit > 0.3 && <>
          <rect x={-40} y={-60} width={80} height={14} rx={6} fill={MR.ui.accent} opacity={phoneLit} />
          <rect x={-40} y={-30} width={60} height={10} rx={5} fill="#FFFFFF" opacity={0.7 * phoneLit} />
          <rect x={-40} y={-12} width={70} height={10} rx={5} fill="#FFFFFF" opacity={0.5 * phoneLit} />
        </>}
      </g>
      {phoneLit > 0.01 && <path d="M 980 520 L 760 640 L 560 760 L 980 760 Z" fill={MR.ui.glow} opacity={0.06 * phoneLit} />}
    </g>
  );
};

/** Close-up of a hand holding the phone screen-down on the blanket (world 1400×2000, phone centred at (700, 950)).
 *  `buzz` 0..1 vibrates it; `leak` 0..1 = the screen lit underneath: light leaks around its edges onto the blanket. */
export const PhoneFaceDown: React.FC<{t: number; buzz?: number; leak?: number; skin?: string; sleeve?: string; dark?: number}> = ({t, buzz = 0, leak = 0, skin = MR.skin, sleeve = MR.teal, dark = 0.55}) => {
  const c = (k: string) => nightTone(k, dark);
  const bx = buzz * Math.sin(t * 2 * Math.PI * 9.5) * 5, by = buzz * Math.cos(t * 2 * Math.PI * 7.5) * 3;
  return (
    <g>
      <rect x={-800} y={-400} width={3000} height={2900} fill={c('#3F5FA8')} />
      {Array.from({length: 9}, (_, i) => <path key={i} d={`M -800 ${-100 + i * 300} Q 700 ${-160 + i * 300} 2200 ${-100 + i * 300}`} stroke={c('#5A7AC4')} strokeWidth={16} fill="none" />)}
      <g transform={`translate(${bx} ${by})`}>
        {leak > 0.01 && <>
          <rect x={420} y={460} width={560} height={980} rx={110} fill={MR.ui.glow} opacity={0.12 * leak} />
          <rect x={470} y={510} width={460} height={880} rx={90} fill={MR.ui.glow} opacity={0.22 * leak} />
          <rect x={500} y={540} width={400} height={820} rx={70} fill="#E4F2FF" opacity={0.35 * leak} />
        </>}
        <rect x={530} y={580} width={360} height={760} rx={64} fill="#05060C" opacity={0.4} transform="translate(14 18)" />
        <rect x={530} y={580} width={360} height={760} rx={64} fill={c('#262A40')} stroke={MR.ink} strokeWidth={6} />
        <rect x={570} y={620} width={150} height={190} rx={40} fill={c('#1B1E30')} />
        <circle cx={612} cy={668} r={26} fill={c('#0C0D16')} stroke={c('#3A3F5C')} strokeWidth={6} />
        <circle cx={612} cy={756} r={26} fill={c('#0C0D16')} stroke={c('#3A3F5C')} strokeWidth={6} />
        <circle cx={680} cy={668} r={10} fill={c('#E8E2C0')} />
        <rect x={690} y={1040} width={40} height={40} rx={8} fill={c('#3A3F5C')} />
        {/* hand: palm under the phone, fingers over the right edge, thumb over the left */}
        <path d="M 900 2300 L 980 1240 Q 1000 1150 940 1140 L 880 1160 L 870 2300 Z" fill={c(skin)} stroke={MR.ink} strokeWidth={6} strokeLinejoin="round" />
        {[0, 1, 2, 3].map((i) => <rect key={i} x={850} y={880 + i * 92} width={110} height={80} rx={38} fill={c(skin)} stroke={MR.ink} strokeWidth={6} />)}
        <path d="M 460 1500 Q 470 1300 560 1210" stroke={MR.ink} strokeWidth={96} fill="none" strokeLinecap="round" />
        <path d="M 460 1500 Q 470 1300 560 1210" stroke={c(skin)} strokeWidth={84} fill="none" strokeLinecap="round" />
        <path d="M 360 2400 L 420 1460 Q 560 1420 980 1500 L 1000 2400 Z" fill={c(skin)} stroke={MR.ink} strokeWidth={6} strokeLinejoin="round" />
        <path d="M 300 2400 L 360 1700 L 1060 1760 L 1080 2400 Z" fill={c(sleeve)} stroke={MR.ink} strokeWidth={6} strokeLinejoin="round" />
      </g>
    </g>
  );
};
