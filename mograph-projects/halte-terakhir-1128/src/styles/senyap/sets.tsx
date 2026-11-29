import React from 'react';
import {useFrame} from '../shared';
import {lerp, wiggle} from '../motion';
import {
  cl, closedPath, Glow, GroundFog, hash, Hills, Layer, LightCone, mixHex, MistBand, Moon, polyD, Pt, Reflection, rgba, SEN, Sky, Stars, Svg,
  UtilityPole,
} from './kit';

// SENYAP sets. Each returns its own depth Layers (use inside a <Shot>), sizes itself to the frame (portrait 1080×1920 /
// landscape 1920×1080) and exposes anchor points so you can place silhouettes: put figures in `children` (drawn on the
// subject plane, inside an <svg> in frame coordinates) and foreground things in `front`.
//   StreetSet   city night street: kos facade with lit windows, gate, lamp post with a warm cone, wires, wet asphalt
//   RoadSet     bus on a winding hill road under the moon (or a flat city road), mist between hill layers
//   Bus         the bus itself (side view, cabin light level, passengers in the windows, head/tail lights)
//   BusInterior one row of seats along the windows; scenery scrolls past; cabin light can die; panes can reflect
//   CorridorSet one-point-perspective kos / hospital corridor: doors, tube lights that flicker and die one by one
//   RoomSet     a room at night: window (outside, mist, reflection), curtains, desk lamp, bed, door (view 'window' | 'door')
//   CloseBackdrop  soft bokeh + mist backdrop for profile close-ups;  CurtainShot  the hand-on-curtain close-up stage

// ---------------------------------------------------------------- SVG mist (inside clipped areas)
/** Soft drifting puffs drawn in SVG (for inside a window or a corridor end, where a CSS band cannot be clipped). */
export const MistPuffs: React.FC<{t: number; uid: string; x0: number; x1: number; y: number; h: number; n?: number; color?: string; a?: number; speed?: number; seed?: number}> = ({
  t, uid, x0, x1, y, h, n = 6, color = SEN.mist, a = 0.35, speed = 12, seed = 1,
}) => {
  const span = x1 - x0;
  return (
    <g>
      <defs>
        <radialGradient id={uid}>
          <stop offset="0" stopColor={color} stopOpacity={a} />
          <stop offset="0.5" stopColor={color} stopOpacity={a * 0.45} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </radialGradient>
      </defs>
      {Array.from({length: n}, (_, i) => {
        const w = span * (0.3 + 0.25 * hash(seed + i * 2.1));
        const raw = x0 - w + ((hash(seed * 7 + i * 3.3) * (span + 2 * w) + t * speed * (0.7 + 0.6 * hash(i + seed))) % (span + 2 * w));
        const yy = y + (hash(seed + i * 5.7) - 0.5) * h * 0.6;
        return <ellipse key={i} cx={raw + w / 2} cy={yy} rx={w / 2} ry={h * (0.3 + 0.25 * hash(seed * 3 + i))} fill={`url(#${uid})`} />;
      })}
    </g>
  );
};

/** Out-of-focus lights (round, soft) for close-up backdrops. */
export const Bokeh: React.FC<{t: number; uid: string; n?: number; warm?: number; seed?: number; y0?: number; y1?: number; a?: number}> = ({t, uid, n = 9, warm = 0.6, seed = 4, y0, y1, a = 0.5}) => {
  const fr = useFrame();
  const top = y0 ?? fr.H * 0.2, bot = y1 ?? fr.H * 0.75;
  return (
    <Svg>
      <defs>
        <radialGradient id={`${uid}w`}><stop offset="0" stopColor={SEN.warm} stopOpacity={0.55} /><stop offset="0.6" stopColor={SEN.warm} stopOpacity={0.3} /><stop offset="1" stopColor={SEN.warm} stopOpacity={0} /></radialGradient>
        <radialGradient id={`${uid}c`}><stop offset="0" stopColor={SEN.cold} stopOpacity={0.45} /><stop offset="0.6" stopColor={SEN.cold} stopOpacity={0.22} /><stop offset="1" stopColor={SEN.cold} stopOpacity={0} /></radialGradient>
      </defs>
      {Array.from({length: n}, (_, i) => {
        const r = fr.pick(60, 50) + hash(seed + i * 3.1) * fr.pick(110, 90);
        const x = hash(seed * 5 + i * 7.7) * fr.W + wiggle(t, 0.05, 12, i);
        const y = lerp(top, bot, hash(seed + i * 1.3));
        return <circle key={i} cx={x} cy={y} r={r} fill={`url(#${uid}${hash(i * 9 + seed) < warm ? 'w' : 'c'})`} opacity={a * (0.5 + 0.5 * hash(i + 2))} />;
      })}
    </Svg>
  );
};

// =====================================================================================================================
// STREET — kos facade, gate, lamp post
// =====================================================================================================================
export const streetLayout = (W: number, H: number) => {
  const wide = W > H;
  return wide
    ? {ground: 790, walk: 930, lampX: 420, lampTop: 250, lampHead: [560, 262] as Pt, bx0: 660, bx1: 1560, roof: 300, floor2: 470, moon: [1640, 150] as Pt,
      win7: {x: 1210, y: 360, w: 150, h: 170}, gateX: 760, gateW: 300, poleX: 1720}
    : {ground: 1330, walk: 1560, lampX: 170, lampTop: 760, lampHead: [318, 778] as Pt, bx0: 150, bx1: 990, roof: 760, floor2: 980, moon: [830, 330] as Pt,
      win7: {x: 690, y: 860, w: 170, h: 200}, gateX: 260, gateW: 300, poleX: 1000};
};

/** A city night street: moon + skyline glow, the kos (two floors, window "7" can glow/hold a figure), fence + gate,
 *  utility pole + wires, a lamp post with a warm cone (`lamp` level), wet asphalt reflection, low ground fog. */
export const StreetSet: React.FC<{
  t: number; lamp?: number; win7?: number; windows?: number; curtain7?: number; inWindow?: React.ReactNode; children?: React.ReactNode; front?: React.ReactNode; mist?: number; uid?: string;
}> = ({t, lamp = 1, win7 = 1, windows = 0.5, curtain7 = 0.25, inWindow, children, front, mist = 1, uid = 'st'}) => {
  const fr = useFrame();
  const W = fr.W, H = fr.H;
  const Lo = streetLayout(W, H);
  const bw = Lo.bx1 - Lo.bx0;
  const wallC = '#161C25';
  // windows on the facade: [x, y, w, h, lit]
  const wins: Array<[number, number, number, number, number]> = fr.wide
    ? [[Lo.bx0 + 70, 360, 150, 170, 0.15], [Lo.bx0 + 300, 360, 150, 170, 0], [Lo.win7.x, Lo.win7.y, Lo.win7.w, Lo.win7.h, -1], [Lo.bx0 + 90, 560, 150, 160, 0.6], [Lo.bx0 + 560, 560, 150, 160, 0]]
    : [[Lo.bx0 + 60, 860, 170, 200, 0.12], [Lo.bx0 + 300, 860, 170, 200, 0], [Lo.win7.x, Lo.win7.y, Lo.win7.w, Lo.win7.h, -1], [Lo.bx0 + 60, 1100, 170, 170, 0.6], [Lo.bx0 + 560, 1100, 170, 170, 0]];
  const L = Math.max(0, lamp);
  const lh = Lo.lampHead;
  return (
    <>
      <Layer z={0}>
        <Sky top={SEN.night0} mid={SEN.night2} low="#4E5A69" horizon={fr.pick(0.5, 0.58)} warm={0.35} />
        <Stars t={t} n={fr.pick(26, 36)} bottom={fr.pick(700, 380)} a={0.55} />
        <Moon x={Lo.moon[0]} y={Lo.moon[1]} r={fr.pick(52, 46)} uid={`${uid}m`} />
      </Layer>
      <Layer z={0.15}>
        <Svg>
          {/* far skyline with a few sleepy windows */}
          {Array.from({length: 11}, (_, i) => {
            const x = -W * 0.3 + i * W * 0.15 + hash(i * 3.3) * 40;
            const h = fr.pick(260, 200) + hash(i * 7.1) * fr.pick(260, 170);
            const top = Lo.ground - fr.pick(140, 80) - h;
            const w = W * 0.11 + hash(i) * 60;
            return (
              <g key={i}>
                <rect x={x} y={top} width={w} height={h + 400} fill="#253041" />
                {Array.from({length: 6}, (_, j) => (hash(i * 13 + j) < 0.22 ? <rect key={j} x={x + 14 + (j % 3) * (w / 3.2)} y={top + 30 + Math.floor(j / 3) * 60} width={w / 7} height={20} fill={SEN.warm} opacity={0.28} /> : null))}
              </g>
            );
          })}
          <rect x={W * 0.86} y={Lo.ground - fr.pick(820, 560)} width={5} height={fr.pick(700, 500)} fill="#253041" />
          <circle cx={W * 0.86 + 2.5} cy={Lo.ground - fr.pick(822, 562)} r={5} fill={SEN.red} opacity={0.35 + 0.35 * (Math.sin(t * 2.2) > 0 ? 1 : 0.2)} />
        </Svg>
        <MistBand t={t} y={Lo.ground - fr.pick(170, 110)} h={fr.pick(300, 220)} opacity={0.32 * mist} speed={9} seed={3} />
      </Layer>
      <Layer z={0.55}>
        <Svg>
          <defs>
            <linearGradient id={`${uid}w7`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={SEN.warmCore} stopOpacity={win7} />
              <stop offset="1" stopColor={SEN.warm} stopOpacity={win7} />
            </linearGradient>
          </defs>
          {/* utility pole + sagging wires */}
          <UtilityPole x={Lo.poleX} y={Lo.ground + 8} h={fr.pick(720, 520)} color="#0F141B" />
          {[0, 1].map((k) => (
            <path key={k} d={`M ${-W * 0.2} ${Lo.ground - fr.pick(680, 480) + k * 18} Q ${W * 0.45} ${Lo.ground - fr.pick(560, 400) + k * 18} ${Lo.poleX} ${Lo.ground - fr.pick(700, 500) + k * 14}`} fill="none" stroke="#0F141B" strokeWidth={2.5} />
          ))}
          {/* the kos: roof, walls, windows */}
          <path d={polyD([[Lo.bx0 - 40, Lo.roof + 40], [Lo.bx0 + bw * 0.5, Lo.roof - fr.pick(90, 70)], [Lo.bx1 + 40, Lo.roof + 40]])} fill="#141920" />
          <rect x={Lo.bx0} y={Lo.roof + 36} width={bw} height={Lo.ground - Lo.roof - 36} fill={wallC} />
          <rect x={Lo.bx0} y={Lo.floor2 + fr.pick(330, 70)} width={bw} height={10} fill="#141920" opacity={0.8} />
          {wins.map(([x, y, w, h, lit], i) => {
            const on = lit < 0 ? win7 : lit * windows;
            return (
              <g key={i}>
                <rect x={x - 8} y={y - 8} width={w + 16} height={h + 16} fill="#11161D" />
                <rect x={x} y={y} width={w} height={h} fill={lit < 0 ? '#1B2029' : mixHex('#161B23', '#5A4630', on)} />
                {lit < 0 && <rect x={x} y={y} width={w} height={h} fill={`url(#${uid}w7)`} />}
                {lit < 0 && inWindow}
                {lit < 0 && (
                  <g fill={mixHex('#2B2420', '#7B5A3A', win7)}>
                    <path d={`M ${x} ${y} L ${x + w * (0.12 + 0.36 * (1 - curtain7))} ${y} L ${x + w * (0.08 + 0.3 * (1 - curtain7))} ${y + h} L ${x} ${y + h} Z`} />
                    <path d={`M ${x + w} ${y} L ${x + w - w * (0.12 + 0.36 * (1 - curtain7))} ${y} L ${x + w - w * (0.1 + 0.3 * (1 - curtain7))} ${y + h} L ${x + w} ${y + h} Z`} />
                  </g>
                )}
                <rect x={x + w / 2 - 3} y={y} width={6} height={h} fill="#11161D" />
                <rect x={x} y={y + h * 0.42} width={w} height={6} fill="#11161D" />
              </g>
            );
          })}
          {win7 > 0.01 && <Glow x={Lo.win7.x + Lo.win7.w / 2} y={Lo.win7.y + Lo.win7.h / 2} r={Lo.win7.w * 1.6} a={0.22 * win7} uid={`${uid}g7`} />}
          {/* plate "7" under the window */}
          <rect x={Lo.win7.x + Lo.win7.w / 2 - 18} y={Lo.win7.y + Lo.win7.h + 18} width={36} height={30} rx={3} fill="#3A3A36" opacity={0.85} />
          <text x={Lo.win7.x + Lo.win7.w / 2} y={Lo.win7.y + Lo.win7.h + 41} textAnchor="middle" fontFamily="'Sny Title', serif" fontSize={24} fill="#C9C1AE">7</text>
          {/* door */}
          <rect x={Lo.bx0 + bw * 0.62 - (fr.wide ? 230 : 0)} y={Lo.ground - fr.pick(250, 200)} width={fr.pick(120, 110)} height={fr.pick(250, 200)} fill="#0E1218" />
          {/* fence + gate */}
          <rect x={-W * 0.3} y={Lo.ground - fr.pick(70, 54)} width={W * 1.6} height={fr.pick(90, 70)} fill="#10151C" />
          {Array.from({length: 13}, (_, i) => <rect key={i} x={Lo.gateX + i * (Lo.gateW / 12)} y={Lo.ground - fr.pick(170, 130)} width={7} height={fr.pick(170, 130)} fill="#10151C" />)}
          <rect x={Lo.gateX} y={Lo.ground - fr.pick(172, 132)} width={Lo.gateW + 7} height={8} fill="#10151C" />
          <rect x={Lo.gateX - 26} y={Lo.ground - fr.pick(200, 156)} width={26} height={fr.pick(205, 160)} fill="#0C1016" />
        </Svg>
      </Layer>
      <Layer z={1}>
        <Svg>
          <defs>
            <linearGradient id={`${uid}rd`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#141A22" />
              <stop offset="1" stopColor="#07090C" />
            </linearGradient>
            <linearGradient id={`${uid}sh`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={SEN.warm} stopOpacity={0.0} />
              <stop offset="0.25" stopColor={SEN.warm} stopOpacity={0.22 * L} />
              <stop offset="1" stopColor={SEN.warm} stopOpacity={0} />
            </linearGradient>
          </defs>
          <rect x={-W * 0.4} y={Lo.ground} width={W * 1.8} height={H * 1.2} fill={`url(#${uid}rd)`} />
          <rect x={-W * 0.4} y={Lo.ground + 4} width={W * 1.8} height={fr.pick(26, 18)} fill="#1B222C" />
          {/* wet asphalt: a long warm streak under the lamp */}
          <rect x={lh[0] - fr.pick(40, 36)} y={Lo.walk - 10} width={fr.pick(80, 72)} height={fr.pick(360, 160)} fill={`url(#${uid}sh)`} />
          <LightCone x={lh[0]} y={lh[1] + 14} length={Lo.walk - lh[1]} spread={fr.pick(21, 24)} level={L} floorY={Lo.walk} uid={`${uid}lc`} a={0.36} />
          {/* lamp post */}
          <rect x={Lo.lampX - 7} y={Lo.lampTop} width={14} height={Lo.walk - Lo.lampTop + 6} fill="#07090C" />
          <path d={`M ${Lo.lampX} ${Lo.lampTop + 6} Q ${Lo.lampX + 10} ${Lo.lampTop - 30} ${lh[0] - 30} ${lh[1] - 20} L ${lh[0]} ${lh[1] - 8}`} fill="none" stroke="#07090C" strokeWidth={10} />
          <path d={polyD([[lh[0] - 30, lh[1] - 6], [lh[0] + 30, lh[1] - 6], [lh[0] + 18, lh[1] + 12], [lh[0] - 18, lh[1] + 12]])} fill="#07090C" />
          <ellipse cx={lh[0]} cy={lh[1] + 13} rx={17} ry={5} fill={mixHex('#3A3326', SEN.warmCore, Math.min(1, L))} />
          <Glow x={lh[0]} y={lh[1] + 14} r={fr.pick(230, 200)} a={0.5 * Math.min(1.2, L)} uid={`${uid}lg`} />
          <rect x={Lo.lampX - 20} y={Lo.walk - 4} width={40} height={10} fill="#07090C" />
          {children}
        </Svg>
        <GroundFog y={Lo.walk + fr.pick(40, 30)} h={fr.pick(380, 220)} opacity={0.16 * mist} />
      </Layer>
      <Layer z={1.35}>
        <Svg>
          {/* foreground: dark hedge corners */}
          {[[-60, H + 20, 1], [W + 40, H + 40, -1]].map(([x, y, sd], i) => (
            <g key={i} fill="#030405">
              {Array.from({length: 6}, (_, j) => <circle key={j} cx={x + sd * j * fr.pick(48, 60)} cy={y - fr.pick(110, 60) - hash(j + i * 7) * fr.pick(120, 60) + j * 12} r={fr.pick(90, 70) - j * 6} />)}
            </g>
          ))}
          {front}
        </Svg>
      </Layer>
    </>
  );
};

// =====================================================================================================================
// BUS
// =====================================================================================================================
export type Rider = {hair?: 'short' | 'long' | 'bun' | 'cap' | 'hijab' | 'peci'; tilt?: number; ghost?: boolean} | null;
/** The bus in side view, facing +x; origin = ground under its middle, ≈ 920 × 330 at s = 1. `cabin` light 0..1. */
export const Bus: React.FC<{t: number; x: number; y: number; s?: number; angle?: number; cabin?: number; riders?: Rider[]; uid: string; dist?: number; moonEdge?: number}> = ({
  t, x, y, s = 1, angle = 0, cabin = 1, riders = [{hair: 'short'}, null, {hair: 'long', tilt: 14}, {hair: 'peci'}, null, {hair: 'hijab'}], uid, dist = 0, moonEdge = 1,
}) => {
  const C = Math.max(0, cabin);
  const body = 'M -460 -44 L -460 -280 Q -460 -312 -428 -312 L 350 -312 Q 392 -312 420 -270 L 458 -205 Q 466 -190 466 -170 L 466 -60 Q 466 -44 452 -44 L 360 -44 A 66 66 0 0 0 228 -44 L -234 -44 A 66 66 0 0 0 -366 -44 Z';
  const winY = -268, winH = 104;
  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle.toFixed(3)}) scale(${s})`}>
      <defs>
        <linearGradient id={`${uid}wg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mixHex('#141A22', SEN.warmCore, C)} />
          <stop offset="1" stopColor={mixHex('#10151C', SEN.warm, C * 0.9)} />
        </linearGradient>
      </defs>
      <ellipse cx={0} cy={2} rx={480} ry={16} fill="#000" opacity={0.6} />
      {C > 0.02 && <Glow x={-60} y={winY + winH / 2} r={620} a={0.16 * C} uid={`${uid}gl`} core={0.2} />}
      <path d={body} fill={SEN.inkSoft} />
      <path d="M -452 -300 Q -452 -308 -428 -308 L 350 -308 Q 386 -308 410 -272" fill="none" stroke="#45536A" strokeWidth={3} opacity={0.75 * moonEdge} />
      <rect x={-260} y={-334} width={330} height={26} rx={8} fill={SEN.inkSoft} />
      {/* windows + riders */}
      {Array.from({length: 6}, (_, i) => {
        const wx = -430 + i * 122;
        const rd = riders[i];
        const sway = wiggle(t, 0.3, 3, i * 3) + (rd?.tilt ?? 0);
        return (
          <g key={i}>
            <rect x={wx} y={winY} width={108} height={winH} rx={10} fill={`url(#${uid}wg)`} />
            {rd && (
              <g transform={`translate(${wx + 58} ${winY + winH + 4}) rotate(${sway.toFixed(2)})`} fill={rd.ghost ? rgba(SEN.ghost, 0.5) : SEN.ink}>
                <path d="M -34 0 L -30 -26 Q -26 -40 -10 -42 L 10 -42 Q 26 -40 30 -26 L 34 0 Z" />
                <circle cx={2} cy={-62} r={18} />
                {rd.hair === 'long' && <path d="M -16 -74 Q 2 -86 18 -72 L 22 -30 L -20 -28 Z" />}
                {rd.hair === 'bun' && <circle cx={-14} cy={-76} r={8} />}
                {rd.hair === 'cap' && <path d="M -16 -70 Q 2 -84 20 -70 L 34 -66 L 18 -64 Z" />}
                {rd.hair === 'peci' && <rect x={-15} y={-88} width={33} height={14} rx={3} />}
                {rd.hair === 'hijab' && <path d="M -20 -64 Q 0 -90 22 -64 L 30 -24 L -28 -24 Z" />}
              </g>
            )}
            <rect x={wx} y={winY} width={108} height={8} fill="#000" opacity={0.25} />
          </g>
        );
      })}
      {/* windshield + destination board + door */}
      <path d="M 372 -296 L 404 -296 Q 420 -290 432 -270 L 452 -212 L 452 -168 L 372 -168 Z" fill={`url(#${uid}wg)`} opacity={0.85} />
      <rect x={378} y={-292} width={46} height={16} rx={3} fill={mixHex('#2A241C', '#E6A54A', 0.55 + 0.45 * C)} opacity={0.9} />
      <rect x={300} y={-268} width={56} height={214} rx={4} fill="#06080B" />
      <line x1={328} y1={-264} x2={328} y2={-58} stroke="#1A2029" strokeWidth={2} />
      {/* lights */}
      <rect x={-466} y={-118} width={10} height={34} rx={3} fill={SEN.red} />
      <Glow x={-462} y={-100} r={120} color={SEN.red} a={0.55} uid={`${uid}tl`} />
      <rect x={452} y={-100} width={16} height={22} rx={4} fill="#FFF3D6" />
      <Glow x={466} y={-89} r={140} color="#FFF1D0" a={0.55} uid={`${uid}hl`} />
      {/* wheels */}
      {[-300, 294].map((wx, i) => (
        <g key={i} transform={`translate(${wx} -48)`}>
          <circle r={52} fill="#030405" />
          <circle r={22} fill="#1A2029" />
          {Array.from({length: 5}, (_, k) => {
            const a = dist / 52 + (k / 5) * Math.PI * 2;
            return <circle key={k} cx={Math.cos(a) * 12} cy={Math.sin(a) * 12} r={3} fill="#2E3846" />;
          })}
        </g>
      ))}
    </g>
  );
};

const bez = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, u: number): Pt => {
  const v = 1 - u;
  return [v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0], v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1]];
};
export const roadLayout = (W: number, H: number) => {
  const wide = W > H;
  const P: [Pt, Pt, Pt, Pt] = wide
    ? [[-300, 860], [600, 880], [1100, 700], [2250, 660]]
    : [[-360, 1470], [300, 1470], [700, 1320], [1440, 1270]];
  return {P, moon: (wide ? [1480, 190] : [800, 420]) as Pt, far: wide ? 520 : 960, mid: wide ? 640 : 1130, road: wide ? 700 : 1240};
};
/** Point + slope (degrees) on the hill road at u 0..1 (left → right), by arc length. */
export const roadAt = (W: number, H: number, u: number): {p: Pt; a: number} => {
  const {P} = roadLayout(W, H);
  const N = 120;
  const pts = Array.from({length: N + 1}, (_, i) => bez(...P, i / N));
  const acc = [0];
  for (let i = 1; i <= N; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const target = cl(u) * acc[N];
  let i = 1;
  while (i < N && acc[i] < target) i++;
  const k = (target - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]);
  const p: Pt = [lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)];
  const a = (Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]) * 180) / Math.PI;
  return {p, a};
};

/**
 * The last bus on a winding hill road at night: moon, three hill layers with tree clumps and poles, mist between them,
 * a far valley of city lights, the road (with guardrail) and the bus at `busU` (0..1 along the road; `cabin` light).
 * Its headlights throw a cone ahead. `city` lights in the valley glow warm.
 */
export const RoadSet: React.FC<{t: number; busU: number; cabin?: number; riders?: Rider[]; mist?: number; city?: number; children?: React.ReactNode; front?: React.ReactNode; uid?: string; busS?: number}> = ({
  t, busU, cabin = 1, riders, mist = 1, city = 1, children, front, uid = 'rd', busS,
}) => {
  const fr = useFrame();
  const W = fr.W, H = fr.H;
  const Lo = roadLayout(W, H);
  const {p, a} = roadAt(W, H, busU);
  const bs = busS ?? fr.pick(0.6, 0.46);
  const roadD = `M ${Lo.P[0][0]} ${Lo.P[0][1]} C ${Lo.P[1][0]} ${Lo.P[1][1]}, ${Lo.P[2][0]} ${Lo.P[2][1]}, ${Lo.P[3][0]} ${Lo.P[3][1]}`;
  const rail = Array.from({length: 40}, (_, i) => roadAt(W, H, i / 39));
  const rad = (a * Math.PI) / 180;
  const hl: Pt = [p[0] + Math.cos(rad) * 230 * bs - Math.sin(rad) * -45 * bs, p[1] + Math.sin(rad) * 230 * bs + Math.cos(rad) * -45 * bs];
  return (
    <>
      <Layer z={0}>
        <Sky top={SEN.night0} mid={SEN.night2} low={SEN.night3} horizon={fr.pick(0.5, 0.56)} />
        <Stars t={t} n={fr.pick(40, 50)} bottom={fr.pick(820, 430)} />
        <Moon x={Lo.moon[0]} y={Lo.moon[1]} r={fr.pick(58, 50)} uid={`${uid}m`} />
      </Layer>
      <Layer z={0.1}>
        <Hills y={Lo.far} amp={fr.pick(170, 120)} color={SEN.hill1} seed={4} trees={10} treeSize={0.7} />
        <MistBand t={t} y={Lo.far + fr.pick(40, 30)} h={fr.pick(260, 180)} opacity={0.4 * mist} speed={7} seed={2} />
      </Layer>
      <Layer z={0.25}>
        <Hills y={Lo.mid} amp={fr.pick(120, 90)} color={SEN.hill2} seed={9} trees={14} treeSize={0.9} poles={[W * 0.2, W * 0.52, W * 0.84]} />
        <Svg>
          {/* valley lights below the middle hill */}
          {city > 0 && Array.from({length: 36}, (_, i) => (
            <circle key={i} cx={hash(i * 3.7) * W * 1.2 - W * 0.1} cy={Lo.mid + fr.pick(60, 40) + hash(i * 1.9) * fr.pick(70, 40)} r={1.8 + hash(i) * 2.2}
              fill={hash(i * 5.1) < 0.75 ? SEN.warm : '#DDE6F0'} opacity={city * (0.35 + 0.4 * hash(i * 2.2)) * (0.8 + 0.2 * Math.sin(t * 1.3 + i))} />
          ))}
        </Svg>
        <MistBand t={t} y={Lo.mid + fr.pick(70, 50)} h={fr.pick(280, 200)} opacity={0.36 * mist} speed={-10} seed={7} />
      </Layer>
      <Layer z={0.6}>
        <Hills y={Lo.road} amp={fr.pick(60, 50)} color={SEN.hill3} seed={13} trees={6} treeSize={1.1} />
        <Svg>
          <path d={roadD} fill="none" stroke="#10151C" strokeWidth={fr.pick(92, 70)} strokeLinecap="round" />
          <path d={roadD} fill="none" stroke="#2A3443" strokeWidth={2} strokeDasharray="26 34" opacity={0.6} />
          {/* guardrail on the valley side */}
          <path d={'M ' + rail.map((r) => `${r.p[0].toFixed(1)} ${(r.p[1] + fr.pick(52, 40)).toFixed(1)}`).join(' L ')} fill="none" stroke="#5B6779" strokeWidth={5} opacity={0.75} />
          {rail.map((r, i) => <rect key={i} x={r.p[0] - 3} y={r.p[1] + fr.pick(50, 38)} width={6} height={fr.pick(30, 24)} fill="#3C4757" />)}
          <LightCone x={hl[0]} y={hl[1]} angle={a + 4} spread={13} length={fr.pick(560, 520)} color="#FFF0CC" level={1} uid={`${uid}hb`} a={0.3} />
          <Bus t={t} x={p[0]} y={p[1] + 8 * bs} s={bs} angle={a} cabin={cabin} riders={riders} uid={`${uid}bus`} dist={busU * 3000} />
          {children}
        </Svg>
        <MistBand t={t} y={Lo.road + fr.pick(110, 80)} h={fr.pick(240, 160)} opacity={0.22 * mist} speed={16} seed={11} />
      </Layer>
      <Layer z={1.3}>
        <Svg>
          <path d={`M ${-W * 0.3} ${H * 0.86} Q ${W * 0.3} ${H * 0.8} ${W * 1.3} ${H * 0.9} L ${W * 1.3} ${H * 1.3} L ${-W * 0.3} ${H * 1.3} Z`} fill="#06080B" />
          {Array.from({length: 18}, (_, i) => {
            const x = -W * 0.2 + i * W * 0.08;
            const y = H * (0.86 + 0.03 * Math.sin(i)) - 4;
            return <path key={i} d={`M ${x} ${y + 10} q 6 -${30 + hash(i) * 40} 14 -${50 + hash(i * 3) * 30} q 2 30 8 ${40 + hash(i * 2) * 20} Z`} fill="#06080B" />;
          })}
          {front}
        </Svg>
      </Layer>
    </>
  );
};

// =====================================================================================================================
// BUS INTERIOR — side view along the windows
// =====================================================================================================================
export const busInLayout = (W: number, H: number) => {
  const wide = W > H;
  return wide
    ? {rack: 150, light: 128, winTop: 220, winBot: 560, wall: 690, floor: 860, panes: 5, seatY: 742, seatGap: 360, seat0: 260}
    : {rack: 420, light: 392, winTop: 500, winBot: 940, wall: 1180, floor: 1460, panes: 3, seatY: 1290, seatGap: 380, seat0: 170};
};
export const busInPanes = (W: number, H: number) => {
  const Lo = busInLayout(W, H);
  const pillar = 46, margin = -30;
  const pw = (W - 2 * margin - pillar * (Lo.panes - 1)) / Lo.panes;
  return Array.from({length: Lo.panes}, (_, i) => ({x: margin + i * (pw + pillar), y: Lo.winTop, w: pw, h: Lo.winBot - Lo.winTop}));
};

/**
 * Inside the bus, looking at one side: luggage rack, a warm light strip (`cabin` 0..1 — let it die with lampLevel),
 * window panes with the night scrolling past (`scenery` hills/city, `speed` px/s), tied curtains, a row of seats with
 * cloth headrest covers. Seat i's seat point = seatAt(i) for a sitting Siluet. `glass[i]` = reflection content for pane i
 * (pane-local coordinates), `reflect` its opacity (rises when the cabin goes dark).
 */
export const BusInterior: React.FC<{t: number; cabin?: number; scenery?: 'hills' | 'city'; speed?: number; glass?: Array<React.ReactNode | null>; reflect?: number; children?: React.ReactNode; front?: React.ReactNode; seats?: number; uid?: string}> = ({
  t, cabin = 1, scenery = 'hills', speed = 260, glass = [], reflect = 0.35, children, front, seats = 3, uid = 'bi',
}) => {
  const fr = useFrame();
  const W = fr.W, H = fr.H;
  const Lo = busInLayout(W, H);
  const panes = busInPanes(W, H);
  const C = Math.max(0, cabin);
  const wall = mixHex('#1E2632', '#55412F', C);
  const wallLo = mixHex('#141A22', '#3A2B1F', C);
  const bump = 1.2 * Math.sin(t * 9.1) * Math.sin(t * 1.3) + wiggle(t, 0.4, 1.5, 3);
  const scroll = t * speed;
  const wy = Lo.winTop, wh = Lo.winBot - Lo.winTop;
  return (
    <>
      <Layer z={0.95}>
        <div style={{position: 'absolute', inset: 0, transform: `translateY(${bump.toFixed(2)}px) rotate(${(0.35 * Math.sin(t * 0.4)).toFixed(3)}deg)`}}>
          <Svg>
            <defs>
              <clipPath id={`${uid}cp`}>{panes.map((p, i) => <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={14} />)}</clipPath>
              <linearGradient id={`${uid}sky`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={SEN.night1} />
                <stop offset="0.6" stopColor={SEN.night3} />
                <stop offset="1" stopColor={SEN.horizon} />
              </linearGradient>
            </defs>
            {/* outside, scrolling past */}
            <g clipPath={`url(#${uid}cp)`}>
              <rect x={-W} y={wy - 20} width={W * 3} height={wh + 40} fill={`url(#${uid}sky)`} />
              <g opacity={0.95}>
                {Array.from({length: 14}, (_, i) => {
                  const span = W * 2.2;
                  const x = ((i * span) / 14 - scroll * 0.12) % span;
                  const xx = x < -W * 0.3 ? x + span : x;
                  const hgt = wh * (0.18 + 0.14 * hash(i * 2.2));
                  return scenery === 'hills'
                    ? <ellipse key={i} cx={xx} cy={wy + wh * 0.78} rx={W * 0.16} ry={hgt} fill={SEN.hill1} />
                    : <rect key={i} x={xx} y={wy + wh * 0.95 - hgt * 1.8} width={W * 0.09} height={hgt * 2} fill="#2F3A4A" />;
                })}
              </g>
              <MistPuffs t={t} uid={`${uid}mp`} x0={-200} x1={W + 200} y={wy + wh * 0.72} h={wh * 0.4} n={7} a={0.4} speed={-speed * 0.18} seed={5} />
              {Array.from({length: 10}, (_, i) => {
                const span = W * 1.8;
                const x = ((i * span) / 10 - scroll * 0.5) % span;
                const xx = x < -W * 0.4 ? x + span : x;
                return scenery === 'hills'
                  ? <g key={i} fill="#18202B">{[0, 1, 2].map((k) => <circle key={k} cx={xx + k * 40} cy={wy + wh * 0.9 - k * 14} r={46 - k * 8} />)}</g>
                  : <g key={i}><rect x={xx} y={wy + wh * 0.35} width={7} height={wh} fill="#141A22" /><circle cx={xx + 30} cy={wy + wh * 0.36} r={10} fill={SEN.warm} opacity={0.6} /></g>;
              })}
              {Array.from({length: 6}, (_, i) => {
                const span = W * 2.4;
                const x = ((i * span) / 6 - scroll * 1.6) % span;
                const xx = x < -W * 0.4 ? x + span : x;
                return <UtilityPole key={i} x={xx} y={wy + wh + 40} h={wh * 1.1} color="#0B0F15" w={1.6} />;
              })}
              <rect x={-W} y={wy - 20} width={W * 3} height={wh + 40} fill={SEN.warm} opacity={0.08 * C} />
            </g>
            {/* walls, rack, light strip */}
            <rect x={-W * 0.5} y={-H * 0.2} width={W * 2} height={wy + H * 0.2} fill={wall} />
            <rect x={-W * 0.5} y={Lo.light - 8} width={W * 2} height={16} fill={mixHex('#2A2F36', SEN.warmCore, C)} />
            {C > 0.02 && <rect x={-W * 0.5} y={Lo.light + 8} width={W * 2} height={fr.pick(120, 80)} fill={SEN.warm} opacity={0.1 * C} />}
            <rect x={-W * 0.5} y={Lo.rack} width={W * 2} height={14} fill="#0D1117" />
            {Array.from({length: Math.ceil(W / 260) + 2}, (_, i) => (
              <g key={i} fill="#0D1117">
                <rect x={i * 260 - 120 + (i % 2) * 40} y={Lo.rack - 70 - (i % 3) * 14} width={150 + (i % 2) * 40} height={70 + (i % 3) * 14} rx={10} />
              </g>
            ))}
            {/* pillars + tied curtains */}
            {panes.slice(0, -1).map((p, i) => {
              const px = p.x + p.w;
              return (
                <g key={i}>
                  <rect x={px} y={wy - 10} width={46} height={wh + 20} fill={wallLo} />
                  <path d={`M ${px - 8} ${wy - 6} Q ${px + 23} ${wy + wh * 0.5} ${px - 4} ${wy + wh + 10} L ${px + 50} ${wy + wh + 10} Q ${px + 26} ${wy + wh * 0.5} ${px + 54} ${wy - 6} Z`} fill={mixHex('#22202A', '#5A3E36', C)} />
                  <rect x={px - 6} y={wy + wh * 0.46} width={58} height={10} rx={4} fill="#0D1117" />
                </g>
              );
            })}
            {panes.map((p, i) => <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={14} fill="none" stroke="#0D1117" strokeWidth={10} />)}
            <rect x={-W * 0.5} y={Lo.winBot} width={W * 2} height={Lo.wall - Lo.winBot + 20} fill={wallLo} />
            <rect x={-W * 0.5} y={Lo.winBot} width={W * 2} height={10} fill="#0D1117" />
            <rect x={-W * 0.5} y={Lo.wall} width={W * 2} height={H} fill={mixHex('#0B0F14', '#2A1E14', C)} />
            <rect x={-W * 0.5} y={Lo.floor} width={W * 2} height={H} fill="#05070A" />
          </Svg>
          {panes.map((p, i) => glass[i] ? <Reflection key={i} x={p.x} y={p.y} w={p.w} h={p.h} opacity={reflect} radius={14}>{glass[i]}</Reflection> : null)}
          <Svg>
            {/* seat row: back + headrest cover + cushion + leg */}
            {Array.from({length: seats}, (_, i) => {
              const sx = Lo.seat0 + i * Lo.seatGap;
              return (
                <g key={i}>
                  <path d={closedPath([[sx - 70, Lo.seatY + 10], [sx - 84, Lo.seatY - 250], [sx - 60, Lo.seatY - 300], [sx - 30, Lo.seatY - 296], [sx - 26, Lo.seatY + 10]])} fill="#0A0D12" />
                  <path d={closedPath([[sx - 86, Lo.seatY - 300], [sx - 58, Lo.seatY - 318], [sx - 24, Lo.seatY - 300], [sx - 30, Lo.seatY - 228], [sx - 84, Lo.seatY - 236]])} fill={mixHex('#4C5563', '#D9CDB4', C)} opacity={0.95} />
                  <rect x={sx - 40} y={Lo.seatY - 6} width={140} height={34} rx={12} fill="#0A0D12" />
                  <rect x={sx + 30} y={Lo.seatY + 20} width={12} height={Lo.floor - Lo.seatY - 10} fill="#07090C" />
                </g>
              );
            })}
            {children}
          </Svg>
        </div>
      </Layer>
      <Layer z={1.25}>
        <Svg>{front}</Svg>
      </Layer>
    </>
  );
};
/** Seat point (for a sitting Siluet: base 'sit', facing +x) of seat i in BusInterior. */
export const busSeatAt = (W: number, H: number, i: number): Pt => {
  const Lo = busInLayout(W, H);
  return [Lo.seat0 + i * Lo.seatGap - 4, Lo.seatY - 4];
};

// =====================================================================================================================
// CORRIDOR — one-point perspective (kos or hospital)
// =====================================================================================================================
export const corridorLayout = (W: number, H: number) => {
  const wide = W > H;
  return wide ? {vx: W / 2, vy: 470, hw: 1080, fy: 640, cy: -560, kf: 0.2} : {vx: W / 2, vy: 860, hw: 640, fy: 1120, cy: -980, kf: 0.17};
};
/** Screen point at depth z (0 near → 1 end wall), lateral u (−1 left wall … 1 right wall), height v (0 floor … 1 ceiling). */
export const corridorPt = (W: number, H: number, z: number, u: number, v = 0): Pt => {
  const L = corridorLayout(W, H);
  const k = 1 / (1 + z * (1 / L.kf - 1));
  return [L.vx + u * L.hw * k, L.vy + lerp(L.fy, L.cy, v) * k];
};
/** Floor point + scale for a figure standing at depth z, lateral u (scale 1 at z = 0 ≈ a 520-unit figure 1.0×). */
export const corridorAt = (W: number, H: number, z: number, u: number) => {
  const L = corridorLayout(W, H);
  const k = 1 / (1 + z * (1 / L.kf - 1));
  return {x: L.vx + u * L.hw * k, y: L.vy + L.fy * k, s: k * (L.fy - L.cy) / 1150};
};

/**
 * A corridor at night. `lights` = level of each ceiling tube from near to far (lampLevel per tube: let them die one by
 * one); `doors` = labels down the right then left wall; door `seamDoor` shows a warm light seam (`seam` level) under it.
 * The end wall has a moonlit window (`endWindow`) — a figure placed in front of it reads as a backlit silhouette.
 * `variant` 'kos' (warm wood doors, tiles) | 'rs' (hospital: pale green-grey, handrails).
 */
export const CorridorSet: React.FC<{t: number; lights?: number[]; doors?: string[]; seamDoor?: number; seam?: number; endWindow?: number; variant?: 'kos' | 'rs'; children?: React.ReactNode; front?: React.ReactNode; uid?: string; mist?: number}> = ({
  t, lights = [1, 1, 1, 1], doors = ['5', '6', '7', '8'], seamDoor = 2, seam = 0, endWindow = 1, variant = 'kos', children, front, uid = 'co', mist = 0.6,
}) => {
  const fr = useFrame();
  const W = fr.W, H = fr.H;
  const P = (z: number, u: number, v = 0) => corridorPt(W, H, z, u, v);
  const lv = (i: number) => Math.max(0, lights[i] ?? 0);
  const total = lights.reduce((a, b) => a + Math.min(1, Math.max(0, b)), 0) / Math.max(1, lights.length);
  const tubesZ = lights.map((_, i) => 0.12 + (i / Math.max(1, lights.length - 1)) * 0.72);
  const rs = variant === 'rs';
  const wallBase = rs ? '#1C2422' : '#1B1F25';
  const wallLit = rs ? '#6E7E75' : '#5E5243';
  const wallC = mixHex(wallBase, wallLit, total * 0.5);
  const floorC = mixHex('#0D1015', rs ? '#4F5A57' : '#3E352B', total * 0.6);
  const ceilC = mixHex('#0A0D12', '#2E2A25', total * 0.5);
  const quad = (pts: Pt[], fill: string, op = 1, key?: string | number) => <path key={key} d={polyD(pts)} fill={fill} opacity={op} />;
  const end = [P(1, -1, 0), P(1, 1, 0), P(1, 1, 1), P(1, -1, 1)];
  const ew = {x0: P(1, -0.42, 0.3)[0], x1: P(1, 0.42, 0.3)[0], y0: P(1, 0, 0.86)[1], y1: P(1, 0, 0.3)[1]};
  // doors: right wall first (near → far), then left
  const doorSpan = (i: number): [number, number, number] => {
    const right = i % 2 === 0 ? 1 : -1;
    const z0 = 0.1 + Math.floor(i / 2) * 0.32 + (right < 0 ? 0.14 : 0);
    return [z0, z0 + 0.12, right];
  };
  return (
    <>
      <Layer z={0.5}>
        <Svg>
          <defs>
            <linearGradient id={`${uid}ew`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={SEN.night2} />
              <stop offset="1" stopColor={SEN.haze} />
            </linearGradient>
            <radialGradient id={`${uid}pool`}>
              <stop offset="0" stopColor={rs ? '#E8F0EA' : SEN.warmCore} stopOpacity={0.55} />
              <stop offset="0.45" stopColor={rs ? '#C9D6CF' : SEN.warm} stopOpacity={0.22} />
              <stop offset="1" stopColor={rs ? '#C9D6CF' : SEN.warm} stopOpacity={0} />
            </radialGradient>
            <clipPath id={`${uid}win`}><rect x={ew.x0} y={ew.y0} width={ew.x1 - ew.x0} height={ew.y1 - ew.y0} /></clipPath>
          </defs>
          {quad(end, mixHex('#141921', wallLit, total * 0.3))}
          {/* moonlit end window with mist */}
          <rect x={ew.x0} y={ew.y0} width={ew.x1 - ew.x0} height={ew.y1 - ew.y0} fill={`url(#${uid}ew)`} opacity={endWindow} />
          <g clipPath={`url(#${uid}win)`} opacity={endWindow}>
            <MistPuffs t={t} uid={`${uid}em`} x0={ew.x0 - 60} x1={ew.x1 + 60} y={lerp(ew.y0, ew.y1, 0.7)} h={(ew.y1 - ew.y0) * 0.8} n={5} a={0.5 * mist} speed={10} />
          </g>
          <rect x={ew.x0} y={ew.y0} width={ew.x1 - ew.x0} height={ew.y1 - ew.y0} fill="none" stroke="#0B0E13" strokeWidth={8} />
          <line x1={(ew.x0 + ew.x1) / 2} y1={ew.y0} x2={(ew.x0 + ew.x1) / 2} y2={ew.y1} stroke="#0B0E13" strokeWidth={6} />
        </Svg>
      </Layer>
      <Layer z={1}>
        <Svg>
          <defs>
            <radialGradient id={`${uid}pl`}>
              <stop offset="0" stopColor={rs ? '#E6EFEA' : SEN.warmCore} stopOpacity={0.5} />
              <stop offset="0.5" stopColor={rs ? '#C5D3CC' : SEN.warm} stopOpacity={0.18} />
              <stop offset="1" stopColor={rs ? '#C5D3CC' : SEN.warm} stopOpacity={0} />
            </radialGradient>
            <linearGradient id={`${uid}moon`} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" stopColor={SEN.cold} stopOpacity={0.22 * endWindow} />
              <stop offset="1" stopColor={SEN.cold} stopOpacity={0} />
            </linearGradient>
          </defs>
          {/* floor, walls, ceiling */}
          {quad([P(0, -1, 0), P(0, 1, 0), P(1, 1, 0), P(1, -1, 0)], floorC)}
          {quad([P(0, -1, 0), P(1, -1, 0), P(1, -1, 1), P(0, -1, 1)], wallC)}
          {quad([P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1)], mixHex(wallC, '#000000', 0.12))}
          {quad([P(0, -1, 1), P(0, 1, 1), P(1, 1, 1), P(1, -1, 1)], ceilC)}
          {/* tiles */}
          {[-0.6, -0.2, 0.2, 0.6].map((u, i) => <line key={i} x1={P(0, u)[0]} y1={P(0, u)[1]} x2={P(1, u)[0]} y2={P(1, u)[1]} stroke="#000" strokeWidth={2} opacity={0.35} />)}
          {Array.from({length: 12}, (_, i) => {
            const z = (i + 0.5) / 12;
            return <line key={i} x1={P(z, -1)[0]} y1={P(z, -1)[1]} x2={P(z, 1)[0]} y2={P(z, 1)[1]} stroke="#000" strokeWidth={1.5} opacity={0.3} />;
          })}
          {/* skirting + handrail (rs) */}
          {[-1, 1].map((u) => <path key={u} d={polyD([P(0, u, 0), P(1, u, 0), P(1, u, 0.06), P(0, u, 0.06)])} fill="#0B0E12" opacity={0.8} />)}
          {rs && [-1, 1].map((u) => <line key={u} x1={P(0, u, 0.36)[0]} y1={P(0, u, 0.36)[1]} x2={P(1, u, 0.36)[0]} y2={P(1, u, 0.36)[1]} stroke="#11161B" strokeWidth={8} />)}
          {/* doors */}
          {doors.map((lab, i) => {
            const [z0, z1, u] = doorSpan(i);
            const pts = [P(z0, u, 0), P(z1, u, 0), P(z1, u, 0.7), P(z0, u, 0.7)];
            const plate = P((z0 + z1) / 2, u, 0.58);
            const k = 1 / (1 + ((z0 + z1) / 2) * (1 / corridorLayout(W, H).kf - 1));
            const sv = i === seamDoor ? Math.max(0, seam) : 0;
            return (
              <g key={i}>
                {quad([P(z0 - 0.012, u, 0), P(z1 + 0.012, u, 0), P(z1 + 0.012, u, 0.74), P(z0 - 0.012, u, 0.74)], '#0A0D11')}
                {quad(pts, mixHex(rs ? '#2E3833' : '#2A1E15', rs ? '#7F8E86' : '#6A4A2E', total * 0.5))}
                <circle cx={P(z1 - 0.015, u, 0.34)[0]} cy={P(z1 - 0.015, u, 0.34)[1]} r={4 * k + 1} fill="#C9B07A" opacity={0.5 + total * 0.3} />
                <text x={plate[0]} y={plate[1]} textAnchor="middle" fontFamily="'Sny Title', serif" fontSize={34 * k + 4} fill="#D9CDB4" opacity={0.35 + 0.5 * total}>{lab}</text>
                {sv > 0.01 && (
                  <g>
                    {quad([P(z0, u * 0.998, 0), P(z1, u * 0.998, 0), P(z1, u * 0.975, 0), P(z0, u * 0.975, 0)], SEN.warmCore, Math.min(1, sv) * 0.9)}
                    {quad([P(z0, u * 0.975, 0), P(z1, u * 0.975, 0), P(z1 + 0.01, u * 0.8, 0), P(z0 - 0.015, u * 0.8, 0)], SEN.warm, Math.min(1, sv) * 0.1)}
                    {quad([P(z0, u * 0.999, 0), P(z1, u * 0.999, 0), P(z1, u * 0.999, 0.04), P(z0, u * 0.999, 0.04)], SEN.warm, Math.min(1, sv) * 0.25)}
                  </g>
                )}
              </g>
            );
          })}
          {/* moonlight from the end window, along the floor */}
          {quad([P(1, -0.5, 0), P(1, 0.5, 0), P(0.3, 0.9, 0), P(0.3, -0.9, 0)], `url(#${uid}moon)`)}
          {/* tube lights + floor/wall pools */}
          {tubesZ.map((z, i) => {
            const L = lv(i);
            const a = P(z, -0.16, 1), b = P(z, 0.16, 1), c = P(z + 0.03, 0.16, 1), d = P(z + 0.03, -0.16, 1);
            const pool = P(z + 0.04, 0, 0);
            const k = 1 / (1 + z * (1 / corridorLayout(W, H).kf - 1));
            return (
              <g key={i}>
                {L > 0.01 && <ellipse cx={pool[0]} cy={pool[1]} rx={corridorLayout(W, H).hw * k * 0.95} ry={corridorLayout(W, H).hw * k * 0.26} fill={`url(#${uid}pl)`} opacity={Math.min(1.1, L)} />}
                {L > 0.01 && [-1, 1].map((u) => {
                  const wp = P(z + 0.03, u, 0.62);
                  return <ellipse key={u} cx={wp[0]} cy={wp[1]} rx={corridorLayout(W, H).hw * k * 0.16} ry={(corridorLayout(W, H).fy - corridorLayout(W, H).cy) * k * 0.34} fill={`url(#${uid}pl)`} opacity={0.7 * Math.min(1, L)} />;
                })}
                {quad([a, b, c, d], mixHex('#2A2E33', rs ? '#F1F6F2' : SEN.warmCore, Math.min(1, L)))}
                {L > 0.01 && <Glow x={(a[0] + b[0]) / 2} y={a[1] + 6 * k} r={260 * k + 30} a={0.42 * Math.min(1.1, L)} color={rs ? '#E2ECE6' : SEN.warm} uid={`${uid}tg${i}`} />}
              </g>
            );
          })}
          {children}
        </Svg>
        <GroundFog y={fr.pick(1500, 820)} h={fr.pick(500, 300)} opacity={0.06 + 0.05 * mist} color={SEN.cold} />
      </Layer>
      <Layer z={1.3}>
        <Svg>{front}</Svg>
      </Layer>
    </>
  );
};

// =====================================================================================================================
// ROOM — window view and door view
// =====================================================================================================================
export const roomLayout = (W: number, H: number) => {
  const wide = W > H;
  return wide
    ? {floor: 800, win: {x: 560, y: 120, w: 800, h: 520}, rod: 96, desk: {x0: 470, x1: 1450, y: 700}, lampX: 1330, chair: {x: 860, y: 760}, bedX1: 330, wardX0: 1640}
    : {floor: 1330, win: {x: 200, y: 330, w: 680, h: 690}, rod: 300, desk: {x0: 110, x1: 970, y: 1150}, lampX: 820, chair: {x: 470, y: 1250}, bedX1: 140, wardX0: 990};
};
/** Seat point of the desk chair (a 'front'-view sitting Siluet here has her back to us, facing the window). */
export const roomChairAt = (W: number, H: number): Pt => {
  const L = roomLayout(W, H);
  return [L.chair.x, L.chair.y];
};

/**
 * A room at night. view 'window': back wall with the window (moonlit sky, neighbour roofs, mist outside — `mist`
 * thickens it; `mirror` 0..1 darkens the outside so the glass turns into a mirror and shows `glass` (pane-local
 * reflection content, w × h of `roomLayout().win`)), curtains (`curtain` 0 open … 1 closed), desk + lamp (`lamp` level),
 * chair, bed and wardrobe edges. view 'door': the other side — bed, wardrobe, a door left ajar onto black.
 */
export const RoomSet: React.FC<{
  t: number; view?: 'window' | 'door'; lamp?: number; mist?: number; mirror?: number; glass?: React.ReactNode; curtain?: number; children?: React.ReactNode;
  front?: React.ReactNode; behindDesk?: React.ReactNode; uid?: string; moon?: number; doorGap?: number;
}> = ({t, view = 'window', lamp = 1, mist = 0.4, mirror = 0, glass, curtain = 0, children, front, behindDesk, uid = 'rm', moon = 1, doorGap = 0.35}) => {
  const fr = useFrame();
  const W = fr.W, H = fr.H;
  const Lo = roomLayout(W, H);
  const L = Math.max(0, lamp);
  const wallC = mixHex('#1A212B', '#3E3228', Math.min(1, L) * 0.55);
  const win = Lo.win;
  const m = cl(mirror);
  const lampHead: Pt = [Lo.lampX, Lo.desk.y - fr.pick(250, 190)];
  if (view === 'door') {
    const dx = fr.pick(560, 1100), dw = fr.pick(300, 260), dTop = Lo.floor - fr.pick(720, 600);
    return (
      <>
        <Layer z={0.9}>
          <Svg>
            <defs>
              <radialGradient id={`${uid}wl`} cx="0.3" cy="0.75"><stop offset="0" stopColor={SEN.warm} stopOpacity={0.35 * L} /><stop offset="1" stopColor={SEN.warm} stopOpacity={0} /></radialGradient>
            </defs>
            <rect x={-W * 0.4} y={-H * 0.2} width={W * 1.8} height={Lo.floor + H * 0.2} fill={wallC} />
            <rect x={-W * 0.4} y={-H * 0.2} width={W * 1.8} height={Lo.floor + H * 0.2} fill={`url(#${uid}wl)`} />
            {/* the door: frame, black gap, leaf swung in */}
            <rect x={dx - 18} y={dTop - 18} width={dw + 36} height={Lo.floor - dTop + 18} fill="#0C0F14" />
            <rect x={dx} y={dTop} width={dw} height={Lo.floor - dTop} fill="#020203" />
            <path d={polyD([[dx + dw * doorGap, dTop], [dx + dw, dTop - 30], [dx + dw, Lo.floor + 30], [dx + dw * doorGap, Lo.floor]])} fill={mixHex('#1B1712', '#4A3524', L * 0.6)} />
            <circle cx={dx + dw * doorGap + 26} cy={(dTop + Lo.floor) / 2 + 20} r={7} fill="#B59A66" opacity={0.6} />
            {/* calendar + clock */}
            <rect x={fr.pick(150, 300)} y={fr.pick(560, 260)} width={fr.pick(150, 130)} height={fr.pick(190, 160)} fill={mixHex('#3A3732', '#9C8D72', L * 0.6)} opacity={0.8} />
            <rect x={fr.pick(150, 300)} y={fr.pick(560, 260)} width={fr.pick(150, 130)} height={fr.pick(40, 34)} fill="#5A2A22" opacity={0.7} />
            <circle cx={fr.pick(760, 1560)} cy={fr.pick(560, 230)} r={fr.pick(58, 50)} fill="#11151B" />
            <circle cx={fr.pick(760, 1560)} cy={fr.pick(560, 230)} r={fr.pick(48, 41)} fill={mixHex('#2B2E33', '#BFB39A', L * 0.6)} />
            <line x1={fr.pick(760, 1560)} y1={fr.pick(560, 230)} x2={fr.pick(760, 1560)} y2={fr.pick(522, 196)} stroke="#11151B" strokeWidth={5} />
            <line x1={fr.pick(760, 1560)} y1={fr.pick(560, 230)} x2={fr.pick(786, 1584)} y2={fr.pick(562, 232)} stroke="#11151B" strokeWidth={4} />
            <rect x={-W * 0.4} y={Lo.floor} width={W * 1.8} height={H} fill="#0B0D10" />
            <Glow x={fr.pick(330, 560)} y={Lo.floor + fr.pick(200, 110)} r={fr.pick(520, 600)} a={0.22 * Math.min(1, L)} uid={`${uid}fp`} core={0.3} />
          </Svg>
        </Layer>
        <Layer z={1}>
          <Svg>
            {/* bed: frame, mattress, pillow, folded blanket */}
            <rect x={fr.pick(-80, 120)} y={Lo.floor - fr.pick(250, 200)} width={fr.pick(560, 640)} height={fr.pick(250, 200)} fill="#0E1116" />
            <rect x={fr.pick(-80, 120)} y={Lo.floor - fr.pick(290, 236)} width={fr.pick(540, 620)} height={fr.pick(70, 56)} rx={18} fill={mixHex('#2C3038', '#8E8371', L * 0.55)} />
            <rect x={fr.pick(-60, 140)} y={Lo.floor - fr.pick(330, 270)} width={fr.pick(170, 160)} height={fr.pick(60, 52)} rx={22} fill={mixHex('#363B44', '#A99C84', L * 0.55)} />
            <rect x={fr.pick(-80, 120)} y={Lo.floor - fr.pick(500, 420)} width={22} height={fr.pick(260, 230)} fill="#0E1116" />
            {/* wardrobe */}
            <rect x={fr.pick(880, 1480)} y={Lo.floor - fr.pick(860, 700)} width={fr.pick(320, 300)} height={fr.pick(860, 700)} fill="#0D1015" />
            <line x1={fr.pick(1040, 1630)} y1={Lo.floor - fr.pick(840, 680)} x2={fr.pick(1040, 1630)} y2={Lo.floor - 20} stroke="#05070A" strokeWidth={4} />
            {children}
          </Svg>
        </Layer>
        <Layer z={1.3}><Svg>{front}</Svg></Layer>
      </>
    );
  }
  const shut = cl(curtain);
  const cw = win.w * (0.16 + 0.36 * shut);
  const sway = wiggle(t, 0.25, 5, 7);
  const curtainPath = (left: boolean) => {
    const x0 = left ? win.x - fr.pick(70, 60) : win.x + win.w + fr.pick(70, 60);
    const x1 = left ? win.x + cw : win.x + win.w - cw;
    const top = Lo.rod, bot = win.y + win.h + fr.pick(70, 60);
    const d = left ? 1 : -1;
    return polyD([[x0, top], [x1, top], [x1 + d * (4 + sway * 0.6), top + (bot - top) * 0.35], [x1 + d * (8 + sway), top + (bot - top) * 0.7], [x1 + d * 2, bot], [x0, bot]]);
  };
  const curtainC = mixHex('#1E2027', '#4F3C33', Math.min(1, L) * 0.85);
  const foldX = (left: boolean, k: number) => (left ? lerp(win.x - fr.pick(70, 60), win.x + cw, k) : lerp(win.x + win.w + fr.pick(70, 60), win.x + win.w - cw, k));
  return (
    <>
      <Layer z={0.85}>
        <Svg>
          <defs>
            <clipPath id={`${uid}wc`}><rect x={win.x} y={win.y} width={win.w} height={win.h} /></clipPath>
            <linearGradient id={`${uid}os`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={SEN.night1} />
              <stop offset="0.7" stopColor={SEN.night3} />
              <stop offset="1" stopColor={SEN.horizon} />
            </linearGradient>
            <radialGradient id={`${uid}lw`} cx="0.5" cy="0.5">
              <stop offset="0" stopColor={SEN.warm} stopOpacity={0.42 * Math.min(1.1, L)} />
              <stop offset="0.5" stopColor={SEN.warm} stopOpacity={0.12 * Math.min(1.1, L)} />
              <stop offset="1" stopColor={SEN.warm} stopOpacity={0} />
            </radialGradient>
          </defs>
          <rect x={-W * 0.4} y={-H * 0.2} width={W * 1.8} height={Lo.floor + H * 0.2} fill={wallC} />
          <ellipse cx={lampHead[0] - fr.pick(40, 60)} cy={lampHead[1] + fr.pick(80, 60)} rx={fr.pick(560, 640)} ry={fr.pick(520, 420)} fill={`url(#${uid}lw)`} />
          {/* outside */}
          <g clipPath={`url(#${uid}wc)`}>
            <rect x={win.x} y={win.y} width={win.w} height={win.h} fill={`url(#${uid}os)`} />
            <Moon x={win.x + win.w * 0.78} y={win.y + win.h * 0.2} r={fr.pick(40, 36)} uid={`${uid}mo`} glow={moon} veil={m * 0.6} />
            <g fill="#141A23">
              <path d={polyD([[win.x - 20, win.y + win.h * 0.72], [win.x + win.w * 0.22, win.y + win.h * 0.6], [win.x + win.w * 0.44, win.y + win.h * 0.72], [win.x + win.w * 0.44, win.y + win.h + 20], [win.x - 20, win.y + win.h + 20]])} />
              <path d={polyD([[win.x + win.w * 0.5, win.y + win.h * 0.78], [win.x + win.w * 0.7, win.y + win.h * 0.66], [win.x + win.w * 1.05, win.y + win.h * 0.76], [win.x + win.w * 1.05, win.y + win.h + 20], [win.x + win.w * 0.5, win.y + win.h + 20]])} />
            </g>
            <rect x={win.x + win.w * 0.2} y={win.y + win.h * 0.74} width={win.w * 0.06} height={win.h * 0.06} fill={SEN.warm} opacity={0.4 * (1 - m)} />
            <MistPuffs t={t} uid={`${uid}mp`} x0={win.x - 80} x1={win.x + win.w + 80} y={win.y + win.h * 0.78} h={win.h * 0.6} n={6} a={0.3 + 0.45 * mist} speed={11} seed={3} />
            <MistPuffs t={t} uid={`${uid}mq`} x0={win.x - 80} x1={win.x + win.w + 80} y={win.y + win.h * 0.45} h={win.h * 0.6} n={5} a={0.5 * mist * mist} speed={-8} seed={9} />
            <rect x={win.x} y={win.y} width={win.w} height={win.h} fill="#06080B" opacity={0.78 * m} />
          </g>
        </Svg>
        {glass && <Reflection x={win.x} y={win.y} w={win.w} h={win.h} opacity={0.12 + 0.6 * m}>{glass}</Reflection>}
        <Svg>
          {/* frame + mullions */}
          <rect x={win.x} y={win.y} width={win.w} height={win.h} fill="none" stroke="#120E0B" strokeWidth={fr.pick(24, 22)} />
          <rect x={win.x + win.w / 2 - 7} y={win.y} width={14} height={win.h} fill="#120E0B" />
          <rect x={win.x} y={win.y + win.h * 0.38 - 7} width={win.w} height={14} fill="#120E0B" />
          <rect x={win.x - 30} y={win.y + win.h + 8} width={win.w + 60} height={fr.pick(20, 18)} fill="#0E0B09" />
          {/* curtain rod + curtains */}
          <rect x={win.x - fr.pick(110, 100)} y={Lo.rod - 8} width={win.w + fr.pick(220, 200)} height={10} rx={5} fill="#0A0C10" />
          <path d={curtainPath(true)} fill={curtainC} />
          <path d={curtainPath(false)} fill={curtainC} />
          {[true, false].map((left) => [0.18, 0.36, 0.55, 0.72, 0.88].map((k, i) => {
            const x = foldX(left, k), w = Math.abs(foldX(left, k + 0.09) - x);
            return <rect key={`${left}${i}`} x={left ? x : x - w} y={Lo.rod + 4} width={w} height={win.y + win.h + fr.pick(66, 56) - Lo.rod} fill={i % 2 ? '#000' : '#FFFFFF'} opacity={i % 2 ? 0.22 : 0.035 * Math.min(1, L)} />;
          }))}
          {[true, false].map((left) => <rect key={`${left}e`} x={left ? win.x + cw - 10 : win.x + win.w - cw} y={Lo.rod + 4} width={10} height={win.y + win.h + fr.pick(66, 56) - Lo.rod} fill={left ? '#000' : SEN.warm} opacity={left ? 0.3 : 0.12 * Math.min(1, L)} />)}
          {/* wardrobe edge (right), bed edge (left) on the back wall plane */}
          <rect x={Lo.wardX0} y={Lo.floor - fr.pick(900, 680)} width={W} height={fr.pick(900, 680)} fill="#0C0F13" />
          <rect x={-W * 0.4} y={Lo.floor} width={W * 1.8} height={H} fill="#0A0C0F" />
          {/* moonlight patch on the floor */}
          <path d={polyD([[win.x + 40, Lo.floor + 20], [win.x + win.w - 40, Lo.floor + 20], [win.x + win.w + 60, Lo.floor + fr.pick(330, 200)], [win.x - 60, Lo.floor + fr.pick(330, 200)]])} fill={SEN.cold} opacity={0.05 * (1 - m) * moon} />
          {behindDesk}
        </Svg>
      </Layer>
      <Layer z={1}>
        <Svg>
          {/* desk + lamp */}
          <rect x={Lo.desk.x0} y={Lo.desk.y} width={Lo.desk.x1 - Lo.desk.x0} height={fr.pick(26, 22)} fill="#120E0A" />
          <rect x={Lo.desk.x0 + 20} y={Lo.desk.y + 20} width={24} height={Lo.floor - Lo.desk.y + fr.pick(160, 90)} fill="#0A0806" />
          <rect x={Lo.desk.x1 - 44} y={Lo.desk.y + 20} width={24} height={Lo.floor - Lo.desk.y + fr.pick(160, 90)} fill="#0A0806" />
          <rect x={Lo.desk.x0 + 70} y={Lo.desk.y - 18} width={150} height={18} fill="#1A1611" />
          <rect x={Lo.desk.x0 + 90} y={Lo.desk.y - 34} width={120} height={16} fill="#231C14" />
          <rect x={Lo.desk.x0 + 330} y={Lo.desk.y - 6} width={170} height={8} fill={mixHex('#2B2A27', '#E7D8B8', Math.min(1, L) * 0.8)} transform={`rotate(-4 ${Lo.desk.x0 + 400} ${Lo.desk.y})`} />
          <rect x={Lo.lampX - 90} y={Lo.desk.y - 52} width={44} height={52} rx={6} fill="#14110D" />
          {/* the lamp: base, arm, shade */}
          <rect x={Lo.lampX - 40} y={Lo.desk.y - 12} width={80} height={12} rx={4} fill="#0A0806" />
          <path d={`M ${Lo.lampX} ${Lo.desk.y - 10} L ${Lo.lampX + 30} ${Lo.desk.y - fr.pick(150, 110)} L ${lampHead[0] - 10} ${lampHead[1] + 20}`} fill="none" stroke="#0A0806" strokeWidth={9} strokeLinejoin="round" />
          <path d={polyD([[lampHead[0] - 50, lampHead[1] + 46], [lampHead[0] - 30, lampHead[1]], [lampHead[0] + 22, lampHead[1] + 4], [lampHead[0] + 30, lampHead[1] + 50]])} fill="#0A0806" />
          <LightCone x={lampHead[0] - 10} y={lampHead[1] + 46} angle={98} spread={30} length={Lo.desk.y - lampHead[1] - 30} level={L} uid={`${uid}lc`} a={0.5} floorY={Lo.desk.y} poolW={fr.pick(520, 460)} />
          <ellipse cx={lampHead[0] - 10} cy={lampHead[1] + 48} rx={34} ry={6} fill={mixHex('#2E271E', SEN.warmCore, Math.min(1, L))} />
          <Glow x={lampHead[0] - 10} y={lampHead[1] + 52} r={fr.pick(240, 210)} a={0.55 * Math.min(1.2, L)} uid={`${uid}lg`} />
          {/* chair back (she sits on it facing the window) */}
          {children}
        </Svg>
      </Layer>
      <Layer z={1.25}>
        <Svg>
          {/* bed corner, foreground left */}
          <path d={polyD([[-W * 0.3, Lo.floor - fr.pick(240, 170)], [Lo.bedX1, Lo.floor - fr.pick(240, 170)], [Lo.bedX1 + fr.pick(70, 60), Lo.floor + fr.pick(200, 140)], [-W * 0.3, Lo.floor + fr.pick(200, 140)]])} fill="#07090C" />
          <path d={polyD([[-W * 0.3, Lo.floor - fr.pick(290, 210)], [Lo.bedX1 - 10, Lo.floor - fr.pick(290, 210)], [Lo.bedX1 + 4, Lo.floor - fr.pick(236, 168)], [-W * 0.3, Lo.floor - fr.pick(236, 168)]])} fill={mixHex('#171B21', '#4A4136', L * 0.5)} />
          {front}
        </Svg>
      </Layer>
    </>
  );
};

/** Close-up stage for profiles: deep night gradient, mist, bokeh of far lights, an optional warm side light. */
export const CloseBackdrop: React.FC<{t: number; warm?: number; uid?: string; mist?: number; bokeh?: number; tone?: 'cold' | 'warm'}> = ({t, warm = 0.6, uid = 'cb', mist = 1, bokeh = 1, tone = 'cold'}) => {
  const fr = useFrame();
  return (
    <>
      <Layer z={0}>
        <div style={{position: 'absolute', inset: 0, background: tone === 'warm'
          ? `radial-gradient(80% 60% at 30% 35%, ${rgba('#5C4330', 0.9)} 0%, ${rgba('#1C1813', 1)} 60%, #07080A 100%)`
          : `radial-gradient(90% 60% at 60% 35%, ${rgba('#3D4A5C', 1)} 0%, ${rgba('#18202B', 1)} 55%, #07090C 100%)`}} />
        {bokeh > 0 && <Bokeh t={t} uid={`${uid}bk`} warm={warm} a={0.45 * bokeh} />}
      </Layer>
      <Layer z={0.3}>
        <MistBand t={t} y={fr.H * 0.62} h={fr.pick(520, 360)} opacity={0.18 * mist} speed={12} seed={14} />
        <MistBand t={t} y={fr.H * 0.82} h={fr.pick(420, 300)} opacity={0.14 * mist} speed={-9} seed={6} />
      </Layer>
    </>
  );
};

/**
 * The climax close-up stage: warm-lit curtain folds on one side, the dark window glass on the other (with a faint
 * reflection via `glass`, frame-local), a lamp glow. Put a HandCloseUp in `children`.
 */
export const CurtainShot: React.FC<{t: number; lamp?: number; children?: React.ReactNode; glass?: React.ReactNode; glassA?: number; uid?: string}> = ({t, lamp = 1, children, glass, glassA = 0.35, uid = 'cs'}) => {
  const fr = useFrame();
  const W = fr.W, H = fr.H;
  const L = Math.max(0, lamp);
  const edge = fr.pick(0.56, 0.6) * W;
  return (
    <>
      <Layer z={0.6}>
        <Svg>
          <rect x={-W * 0.3} y={-H * 0.3} width={W * 1.6} height={H * 1.6} fill="#07090C" />
          <rect x={edge - 40} y={-H * 0.3} width={W} height={H * 1.6} fill="#0D1219" />
          <MistPuffs t={t} uid={`${uid}mp`} x0={edge - 100} x1={W + 200} y={H * 0.5} h={H * 0.6} n={5} a={0.12} speed={8} />
        </Svg>
        {glass && <Reflection x={edge - 40} y={0} w={W - edge + 40} h={H} opacity={glassA}>{glass}</Reflection>}
        <Svg>
          <rect x={edge - 50} y={-H * 0.3} width={26} height={H * 1.6} fill="#120E0B" />
        </Svg>
      </Layer>
      <Layer z={1}>
        <Svg>
          <defs>
            <linearGradient id={`${uid}cf`} x1="0" y1="0" x2="1" y2="0">
              {Array.from({length: 13}, (_, i) => (
                <stop key={i} offset={i / 12} stopColor={mixHex('#120C09', '#7E5640', (i % 2 ? 0.25 : 0.9 - 0.04 * i) * Math.min(1, L))} />
              ))}
            </linearGradient>
            <radialGradient id={`${uid}lg`} cx="0.2" cy="0.3">
              <stop offset="0" stopColor={SEN.warm} stopOpacity={0.45 * Math.min(1, L)} />
              <stop offset="1" stopColor={SEN.warm} stopOpacity={0} />
            </radialGradient>
          </defs>
          <path d={`M ${-W * 0.3} ${-H * 0.3} L ${edge - 60 + wiggle(t, 0.3, 6, 2)} ${-H * 0.3} Q ${edge - 30} ${H * 0.4} ${edge - 70 + wiggle(t, 0.25, 8, 5)} ${H * 1.3} L ${-W * 0.3} ${H * 1.3} Z`} fill={`url(#${uid}cf)`} />
          <rect x={-W * 0.3} y={-H * 0.3} width={W * 1.6} height={H * 1.6} fill={`url(#${uid}lg)`} />
          {children}
        </Svg>
      </Layer>
    </>
  );
};

/**
 * What a night window reflects: the lamp-lit room behind the viewer, in pane-local coordinates (w × h) — a warm dim wall,
 * the black doorway, the lamp's hot spot. Put the reflected people in `children` (draw the one who is NOT in the room
 * here too). Use as RoomSet `glass` / BusInterior `glass[i]` / CurtainShot `glass`.
 */
export const MirrorRoom: React.FC<{w: number; h: number; lamp?: number; uid: string; lampAt?: Pt; door?: number; bed?: number; wardrobe?: number; furniture?: boolean; children?: React.ReactNode}> = ({
  w, h, lamp = 1, uid, lampAt, door = 0.1, bed = 0, wardrobe = 0, furniture = false, children,
}) => {
  const L = Math.max(0, lamp);
  const la = lampAt ?? [w * 0.86, h * 0.86];
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}mw`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0A0909" />
          <stop offset="0.55" stopColor={mixHex('#0F0E0E', '#2C2118', Math.min(1, L))} />
          <stop offset="0.8" stopColor={mixHex('#0C0B0B', '#21180F', Math.min(1, L))} />
          <stop offset="1" stopColor="#070605" />
        </linearGradient>
        <radialGradient id={`${uid}mv`} cx="0.7" cy="0.75" r="0.75">
          <stop offset="0" stopColor="#000" stopOpacity={0} />
          <stop offset="1" stopColor="#000" stopOpacity={0.55} />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={w} height={h} fill={`url(#${uid}mw)`} />
      <rect x={w * door - 10} y={h * 0.18 - 10} width={w * 0.24 + 20} height={h * (furniture ? 0.48 : 0.84)} fill="#17110C" opacity={0.9} />
      <rect x={w * door} y={h * 0.18} width={w * 0.24} height={h * (furniture ? 0.47 : 0.84)} fill="#020202" />
      {furniture ? (
        <g>
          {/* bed (left, low) and wardrobe (right, tall): `bed` / `wardrobe` 0..1 lift them out of the dark when named */}
          <rect x={-w * 0.1} y={h * 0.64} width={w * 1.2} height={h * 0.4} fill="#080706" />
          <rect x={-w * 0.05} y={h * 0.6} width={w * 0.44} height={h * 0.12} fill={mixHex('#0C0A08', '#3A2C20', cl(bed) * 0.9)} />
          <rect x={-w * 0.05} y={h * 0.575} width={w * 0.42} height={h * 0.035} rx={10} fill={mixHex('#14100D', '#7A6650', cl(bed))} />
          <rect x={w * 0.02} y={h * 0.555} width={w * 0.12} height={h * 0.028} rx={12} fill={mixHex('#18130F', '#8C7A62', cl(bed))} />
          <rect x={w * 0.72} y={h * 0.2} width={w * 0.32} height={h * 0.48} fill={mixHex('#0A0807', '#33271C', cl(wardrobe) * 0.9)} />
          <line x1={w * 0.86} y1={h * 0.22} x2={w * 0.86} y2={h * 0.67} stroke="#040303" strokeWidth={Math.max(2, w * 0.004)} />
          <circle cx={w * 0.84} cy={h * 0.45} r={Math.max(2, w * 0.006)} fill="#9C8456" opacity={0.3 + 0.5 * cl(wardrobe)} />
        </g>
      ) : <rect x={-10} y={h * 0.8} width={w * 0.5} height={h * 0.3} fill="#0C0A08" />}
      <Glow x={la[0]} y={la[1]} r={w * 0.42} a={0.45 * Math.min(1.1, L)} uid={`${uid}mg`} />
      <ellipse cx={la[0]} cy={la[1]} rx={w * 0.05} ry={w * 0.012} fill={SEN.warmCore} opacity={0.8 * Math.min(1, L)} />
      {children}
      <rect x={0} y={0} width={w} height={h} fill={`url(#${uid}mv)`} />
    </g>
  );
};

/** A desk-chair backrest seen from behind (draw AFTER the seated figure so it covers her lower back). */
export const ChairBack: React.FC<{x: number; y: number; s?: number; color?: string}> = ({x, y, s = 1, color = '#05070A'}) => (
  <g fill={color}>
    <path d={`M ${x - 112 * s} ${y + 20 * s} L ${x - 108 * s} ${y - 96 * s} Q ${x - 104 * s} ${y - 120 * s} ${x - 78 * s} ${y - 122 * s} L ${x + 78 * s} ${y - 122 * s} Q ${x + 104 * s} ${y - 120 * s} ${x + 108 * s} ${y - 96 * s} L ${x + 112 * s} ${y + 20 * s} Z`} />
    <rect x={x - 112 * s} y={y + 10 * s} width={16 * s} height={170 * s} />
    <rect x={x + 96 * s} y={y + 10 * s} width={16 * s} height={170 * s} />
  </g>
);

/**
 * The window glass filling the frame (the reflection close-up): a dark night outside with mist (`mirror` 0..1 hides it),
 * the reflection `glass` in FRAME coordinates (use MirrorRoom w={W} h={H} furniture), window bars (`bars` x / y, null to
 * hide one), a warm curtain edge on the right, a lamp glow low right, and `children` in the foreground (over-the-shoulder
 * silhouette: the real person, drawn big and dark at the bottom edge). `over` = frame-coordinate content drawn on the
 * glass plane at full strength (e.g. a Siluet `eyesOnly` copy, so the eyes stay lit when the room goes dark).
 */
export const GlassShot: React.FC<{t: number; glass?: React.ReactNode; over?: React.ReactNode; mirror?: number; mist?: number; lamp?: number; bars?: {x?: number | null; y?: number | null}; children?: React.ReactNode; uid?: string; reflect?: number}> = ({
  t, glass, over, mirror = 0.85, mist = 0.6, lamp = 1, bars = {}, children, uid = 'gs', reflect,
}) => {
  const fr = useFrame();
  const W = fr.W, H = fr.H;
  const m = cl(mirror);
  const L = Math.max(0, lamp);
  const bx = bars.x === undefined ? W * fr.pick(0.14, 0.2) : bars.x;
  const by = bars.y === undefined ? H * fr.pick(0.2, 0.16) : bars.y;
  return (
    <>
      <Layer z={0.5}>
        <Svg>
          <defs>
            <linearGradient id={`${uid}os`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={SEN.night1} />
              <stop offset="0.75" stopColor={SEN.night3} />
              <stop offset="1" stopColor={SEN.horizon} />
            </linearGradient>
          </defs>
          <rect x={-W * 0.4} y={-H * 0.4} width={W * 1.8} height={H * 1.8} fill={`url(#${uid}os)`} />
          <path d={polyD([[-W * 0.4, H * 0.78], [W * 0.3, H * 0.66], [W * 0.62, H * 0.74], [W * 1.4, H * 0.7], [W * 1.4, H * 1.4], [-W * 0.4, H * 1.4]])} fill="#121821" />
          <MistPuffs t={t} uid={`${uid}m1`} x0={-W * 0.4} x1={W * 1.4} y={H * 0.7} h={H * 0.5} n={6} a={0.25 + 0.4 * mist} speed={14} seed={2} />
          <MistPuffs t={t} uid={`${uid}m2`} x0={-W * 0.4} x1={W * 1.4} y={H * 0.4} h={H * 0.5} n={5} a={0.35 * mist} speed={-9} seed={7} />
          <rect x={-W * 0.4} y={-H * 0.4} width={W * 1.8} height={H * 1.8} fill="#05070A" opacity={0.8 * m} />
        </Svg>
        {glass && <Reflection x={-W * 0.15} y={-H * 0.15} w={W * 1.3} h={H * 1.3} opacity={reflect ?? 0.12 + 0.62 * m}><g transform={`translate(${W * 0.15} ${H * 0.15})`}>{glass}</g></Reflection>}
        {over && <Svg>{over}</Svg>}
      </Layer>
      <Layer z={0.62}>
        <Svg>
          {bx !== null && <rect x={bx - fr.pick(16, 14)} y={-H * 0.4} width={fr.pick(32, 28)} height={H * 1.8} fill="#0E0B09" />}
          {by !== null && <rect x={-W * 0.4} y={by - fr.pick(14, 12)} width={W * 1.8} height={fr.pick(28, 24)} fill="#0E0B09" />}
          <defs>
            <linearGradient id={`${uid}ce`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor={mixHex('#1A1716', '#6E4E3C', Math.min(1, L) * 0.8)} />
              <stop offset="0.5" stopColor={mixHex('#121011', '#3C2A22', Math.min(1, L) * 0.8)} />
              <stop offset="1" stopColor="#0A0909" />
            </linearGradient>
          </defs>
          <path d={`M ${W * 0.93 + wiggle(t, 0.22, 5, 3)} ${-H * 0.4} Q ${W * 0.9} ${H * 0.5} ${W * 0.95 + wiggle(t, 0.2, 6, 8)} ${H * 1.4} L ${W * 1.5} ${H * 1.4} L ${W * 1.5} ${-H * 0.4} Z`} fill={`url(#${uid}ce)`} />
        </Svg>
      </Layer>
      <Layer z={1.15}>
        <Svg>
          <Glow x={W * 0.92} y={H * 1.02} r={fr.pick(620, 520)} a={0.35 * Math.min(1.1, L)} uid={`${uid}lg`} />
          {children}
        </Svg>
      </Layer>
    </>
  );
};
