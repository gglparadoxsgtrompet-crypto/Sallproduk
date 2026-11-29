import React from 'react';
import {rnd} from '../shared';
import {ae, wiggle} from '../motion';
import {crescent, HEAD, popScale, RK, sq, tone} from './kit';

// ORBIT props + sets: planet, robber arm, icons (in a 200-unit box), the floating-island diorama of early Rome
// (round huts, palisade, river + waterfall, cypresses), dusk hills and a banded sun. Flat shapes only.

const f = (n: number) => n.toFixed(2);

// ---------- space ----------
export const Planet: React.FC<{x: number; y: number; r: number; t: number}> = ({x, y, r, t}) => {
  const rot = t * 2.2; // slow constant spin of the land masses
  const land = '#7FD13B', landS = '#5FAE2E', sea = '#3B6CFF';
  return (
    <g transform={`translate(${f(x)} ${f(y)})`}>
      <circle r={r * 1.18} fill={RK.space3} />
      <circle r={r * 1.08} fill={RK.space4} />
      <circle r={r} fill={sea} />
      <g transform={`rotate(${f(rot)})`}>
        <path d={`M ${-r * 0.55} ${-r * 0.35} C ${-r * 0.3} ${-r * 0.7} ${r * 0.1} ${-r * 0.55} ${r * 0.05} ${-r * 0.3} C ${0} ${-r * 0.05} ${-r * 0.3} ${r * 0.05} ${-r * 0.45} ${r * 0.25} C ${-r * 0.65} ${r * 0.1} ${-r * 0.7} ${-r * 0.15} ${-r * 0.55} ${-r * 0.35} Z`} fill={land} />
        <path d={`M ${r * 0.25} ${r * 0.1} C ${r * 0.55} ${-r * 0.05} ${r * 0.7} ${r * 0.3} ${r * 0.5} ${r * 0.5} C ${r * 0.3} ${r * 0.7} ${r * 0.05} ${r * 0.55} ${r * 0.12} ${r * 0.35} C ${r * 0.15} ${r * 0.25} ${r * 0.12} ${r * 0.18} ${r * 0.25} ${r * 0.1} Z`} fill={land} />
        <path d={`M ${r * 0.35} ${-r * 0.62} C ${r * 0.5} ${-r * 0.7} ${r * 0.62} ${-r * 0.55} ${r * 0.5} ${-r * 0.42} C ${r * 0.4} ${-r * 0.36} ${r * 0.28} ${-r * 0.5} ${r * 0.35} ${-r * 0.62} Z`} fill={landS} />
        <ellipse cx={-r * 0.1} cy={r * 0.62} rx={r * 0.22} ry={r * 0.08} fill={landS} />
      </g>
      {/* flat cloud puffs (drift slowly) */}
      {[[-0.32, -0.12], [0.3, 0.38]].map(([cx, cy], i) => {
        const dx = cx * r + wiggle(t, 0.06, r * 0.04, i);
        return (
          <g key={i}>
            <rect x={dx - r * 0.2} y={cy * r} width={r * 0.4} height={r * 0.09} rx={r * 0.045} fill="#EAF2FF" />
            <circle cx={dx - r * 0.06} cy={cy * r + r * 0.01} r={r * 0.075} fill="#EAF2FF" />
            <circle cx={dx + r * 0.07} cy={cy * r + r * 0.03} r={r * 0.055} fill="#EAF2FF" />
          </g>
        );
      })}
      <path d={crescent(0, 0, r, 40, r * 0.36)} fill="#1F2E9E" opacity={0.55} />
      <path d={crescent(0, 0, r, 222, r * 0.07)} fill="#9FC0FF" />
    </g>
  );
};

/** Big flat background blobs (nebula shapes without blur). */
export const SpaceBlobs: React.FC<{seed?: number; x0?: number; y0?: number; w?: number; h?: number; colors?: string[]}> = ({
  seed = 5, x0 = -600, y0 = -400, w = 2300, h = 3400, colors = [RK.space2, RK.space3],
}) => (
  <g>
    {Array.from({length: 12}).map((_, i) => (
      <circle key={i} cx={x0 + rnd(seed + i * 3.3) * w} cy={y0 + rnd(seed + i * 7.1) * h} r={90 + rnd(seed + i * 1.9) * 260} fill={colors[i % colors.length]} />
    ))}
  </g>
);

/** The mystery robber's arm: dark toga sleeve + gold armband, mitt hand that closes (0 open → 1 fist). */
export const RobberArm: React.FC<{sx: number; sy: number; hx: number; hy: number; close: number; scale?: number}> = ({sx, sy, hx, hy, close, scale = 1}) => {
  const k = scale;
  const ang = Math.atan2(hy - sy, hx - sx);
  const deg = (ang * 180) / Math.PI;
  const mx = (sx + hx) / 2 + Math.sin(ang) * 60 * k, my = (sy + hy) / 2 - Math.cos(ang) * 60 * k;
  const sleeve = '#3A1C5E', sleeveS = '#2A1247', skin = '#A86A4A';
  const fl = (1 - close) * 22;
  return (
    <g>
      <path d={`M ${f(sx)} ${f(sy)} Q ${f(mx)} ${f(my)} ${f(hx)} ${f(hy)}`} stroke={sleeveS} strokeWidth={50 * k} fill="none" strokeLinecap="round" />
      <path d={`M ${f(sx)} ${f(sy)} Q ${f(mx)} ${f(my)} ${f(hx)} ${f(hy)}`} stroke={sleeve} strokeWidth={36 * k} fill="none" strokeLinecap="round" />
      <g transform={`translate(${f(hx)} ${f(hy)}) rotate(${f(deg)})`}>
        <rect x={-34 * k} y={-27 * k} width={16 * k} height={54 * k} rx={6 * k} fill={RK.yellow} />
        <rect x={-34 * k} y={-27 * k} width={16 * k} height={12 * k} fill={tone(RK.yellow, -0.25)} />
        {/* fingers (extend when open) */}
        {[-14, -4, 6, 15].map((oy, i) => (
          <rect key={i} x={6 * k} y={(oy - 4.5) * k} width={(14 + fl) * k} height={9 * k} rx={4.5 * k} fill={skin} />
        ))}
        <circle cx={4 * k} cy={0} r={20 * k} fill={skin} />
        <ellipse cx={0} cy={-19 * k} rx={9 * k} ry={6 * k} fill={tone(skin, -0.15)} />
      </g>
    </g>
  );
};

// ---------- icons (200-unit box, centre 0,0) ----------
export const IconScroll: React.FC = () => (
  <g>
    <rect x={-48} y={-36} width={96} height={72} fill="#F6E7C1" />
    <rect x={20} y={-36} width={28} height={72} fill="#E5CE9E" />
    {[-16, 0, 16].map((y) => <rect key={y} x={-34} y={y - 3} width={i0(y)} height={6} rx={3} fill="#C79A5A" />)}
    <circle cx={-52} cy={-30} r={12} fill="#E5CE9E" />
    <circle cx={-52} cy={30} r={12} fill="#E5CE9E" />
    <rect x={-64} y={-30} width={24} height={60} fill="#E5CE9E" />
    <rect x={44} y={-42} width={18} height={84} rx={9} fill="#C79A5A" />
  </g>
);
const i0 = (y: number) => (y === 16 ? 40 : 60);
export const IconCrown: React.FC = () => (
  <g>
    <path d="M -56 30 L -60 -30 L -30 -2 L 0 -44 L 30 -2 L 60 -30 L 56 30 Z" fill={RK.yellow} />
    <path d="M 0 -44 L 30 -2 L 60 -30 L 56 30 L 20 30 Z" fill={tone(RK.yellow, -0.22)} />
    <rect x={-58} y={22} width={116} height={18} fill={tone(RK.yellow, -0.12)} />
    <circle cx={0} cy={6} r={9} fill={RK.magenta} />
    <circle cx={-34} cy={12} r={6} fill={RK.cyan} />
    <circle cx={34} cy={12} r={6} fill={RK.cyan} />
  </g>
);
export const IconCalendar: React.FC<{n?: string}> = ({n = '2'}) => (
  <g>
    <rect x={-50} y={-44} width={100} height={92} rx={10} fill={RK.white} />
    <rect x={-50} y={-44} width={100} height={26} rx={10} fill={RK.magenta} />
    <rect x={-50} y={-30} width={100} height={12} fill={RK.magenta} />
    <rect x={-32} y={-56} width={10} height={24} rx={5} fill={tone(RK.white, -0.3)} />
    <rect x={22} y={-56} width={10} height={24} rx={5} fill={tone(RK.white, -0.3)} />
    <text x={0} y={36} textAnchor="middle" fill={RK.ink} style={{fontFamily: HEAD, fontWeight: 800, fontSize: 56}}>{n}</text>
  </g>
);
export const IconPin: React.FC<{color?: string}> = ({color = RK.magenta}) => (
  <g>
    <path d="M 0 52 C -14 26 -40 6 -40 -16 C -40 -40 -22 -56 0 -56 C 22 -56 40 -40 40 -16 C 40 6 14 26 0 52 Z" fill={color} />
    <path d="M 0 52 C 14 26 40 6 40 -16 C 40 -40 22 -56 0 -56 C 18 -44 24 -28 20 -10 C 16 10 8 30 0 52 Z" fill={tone(color, -0.25)} />
    <circle cx={0} cy={-16} r={14} fill={RK.white} />
  </g>
);

// ---------- Rome diorama ----------
/** Cylinder slab (floating island): side strata + grass lip + top. */
export const Slab: React.FC<{cx: number; cy: number; rx: number; ry: number; h: number; top: string; side: string; side2?: string; lip?: string}> = ({
  cx, cy, rx, ry, h, top, side, side2, lip,
}) => {
  const sidePath = (hh: number) => `M ${f(cx - rx)} ${f(cy)} L ${f(cx - rx)} ${f(cy + hh)} A ${f(rx)} ${f(ry)} 0 0 0 ${f(cx + rx)} ${f(cy + hh)} L ${f(cx + rx)} ${f(cy)} Z`;
  const x0 = cx + rx * 0.42, y0 = cy + ry * Math.sqrt(1 - 0.42 * 0.42);
  const shadeSide = (hh: number) => `M ${f(x0)} ${f(y0)} L ${f(x0)} ${f(y0 + hh)} A ${f(rx)} ${f(ry)} 0 0 0 ${f(cx + rx)} ${f(cy + hh)} L ${f(cx + rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 0 1 ${f(x0)} ${f(y0)} Z`;
  return (
    <g>
      <path d={sidePath(h)} fill={tone(side, -0.25)} />
      <path d={shadeSide(h)} fill={tone(side, -0.42)} />
      {side2 && <path d={sidePath(h * 0.5)} fill={side} />}
      {side2 && <path d={shadeSide(h * 0.5)} fill={tone(side, -0.18)} />}
      {lip && <path d={sidePath(14)} fill={lip} />}
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={top} />
    </g>
  );
};

/** Round hut with conical thatch roof — pops up from the ground (q = spring value). */
export const Hut: React.FC<{x: number; y: number; s: number; t: number; at: number; wall?: string; roof?: string}> = ({
  x, y, s, t, at, wall = '#E3A866', roof = '#C9873A',
}) => {
  const q = popScale(t, at, 1.15);
  if (q <= 0.002) return null;
  const [ax, ay] = sq(t, at + 0.12, 1.2, 0.12);
  const wS = tone(wall, -0.25), rS = tone(roof, -0.25), rH = tone(roof, 0.25);
  return (
    <g transform={`translate(${f(x)} ${f(y)}) scale(${f(s * q * ax)} ${f(s * q * ay)})`}>
      <ellipse cx={0} cy={0} rx={34} ry={10} fill="rgba(20,10,40,0.28)" />
      <path d="M -28 -42 L -28 0 A 28 8 0 0 0 28 0 L 28 -42 Z" fill={wall} />
      <path d="M 10 -42 L 10 7.5 A 28 8 0 0 0 28 0 L 28 -42 Z" fill={wS} />
      <path d="M -16 4 L -16 -22 Q -9 -30 -2 -22 L -2 7 Z" fill="#4A2A2A" />
      <path d="M -40 -38 L 0 -96 L 40 -38 A 40 11 0 0 1 -40 -38 Z" fill={roof} />
      <path d="M 0 -96 L 40 -38 A 40 11 0 0 1 12 -28 Z" fill={rS} />
      <path d="M 0 -96 L -40 -38 L -33 -38 L 0 -90 Z" fill={rH} />
      <rect x={-3} y={-104} width={6} height={12} fill={rS} />
    </g>
  );
};

export const Cypress: React.FC<{x: number; y: number; h: number; t: number; at: number; color?: string}> = ({x, y, h, t, at, color = '#2F8A5C'}) => {
  const q = popScale(t, at, 1.1);
  if (q <= 0.002) return null;
  const sw = wiggle(t, 0.25, 1.5, x);
  return (
    <g transform={`translate(${f(x)} ${f(y)}) scale(${f(q)}) rotate(${f(sw)})`}>
      <rect x={-3} y={-12} width={6} height={12} fill="#6A3A2A" />
      <path d={`M 0 -8 C -16 ${f(-h * 0.3)} -13 ${f(-h * 0.8)} 0 ${f(-h)} C 13 ${f(-h * 0.8)} 16 ${f(-h * 0.3)} 0 -8 Z`} fill={color} />
      <path d={`M 0 -8 C 16 ${f(-h * 0.3)} 13 ${f(-h * 0.8)} 0 ${f(-h)} C 5 ${f(-h * 0.7)} 6 ${f(-h * 0.3)} 0 -8 Z`} fill={tone(color, -0.3)} />
    </g>
  );
};

/** Palisade posts along the front arc of an ellipse (draw in back-to-front order by the caller's choice). */
export const Fence: React.FC<{cx: number; cy: number; rx: number; ry: number; t: number; at: number; from?: number; to?: number; n?: number}> = ({
  cx, cy, rx, ry, t, at, from = 0.15, to = 0.85, n = 16,
}) => (
  <g>
    {Array.from({length: n}).map((_, i) => {
      const th = Math.PI * (from + ((to - from) * i) / (n - 1));
      const px = cx + Math.cos(th) * rx, py = cy + Math.sin(th) * ry;
      const q = popScale(t, at + i * 0.025, 1.4);
      if (q <= 0.002) return null;
      return (
        <g key={i} transform={`translate(${f(px)} ${f(py)}) scale(1 ${f(q)})`}>
          <path d="M -5 0 L -5 -26 L 0 -32 L 5 -26 L 5 0 Z" fill="#9A6233" />
          <path d="M 1 0 L 1 -31 L 5 -26 L 5 0 Z" fill="#7A4A26" />
        </g>
      );
    })}
  </g>
);

/** Dusk backdrop for Rome: plum sky, banded sun disc, two hill layers with cypress silhouettes, a few stars. */
export const DuskSky: React.FC<{t: number; sunX: number; sunY: number}> = ({t, sunX, sunY}) => (
  <g>
    <rect x={-1500} y={-1500} width={4080} height={4920} fill={RK.plum} />
    {Array.from({length: 26}).map((_, i) => (
      <circle key={i} cx={-200 + rnd(i * 3.1 + 2) * 1500} cy={-200 + rnd(i * 5.7 + 1) * 900} r={1.8 + rnd(i * 1.3) * 2.4} fill={i % 3 ? '#B78BE0' : '#F3E3FF'} />
    ))}
    <circle cx={sunX} cy={sunY} r={290} fill="#4E2370" />
    <circle cx={sunX} cy={sunY} r={250} fill="#E2563F" />
    <circle cx={sunX} cy={sunY} r={214} fill="#FF8A3D" />
    <circle cx={sunX} cy={sunY} r={176} fill="#FFB347" />
    <path d={crescent(sunX, sunY, 176, 220, 22)} fill="#FFD27A" />
    <path d="M -400 1060 C -200 960 0 990 160 1010 C 340 1030 420 930 600 940 C 780 950 860 1000 1060 960 C 1200 930 1400 980 1500 1000 L 1500 2400 L -400 2400 Z" fill="#3C1C58" />
    {[[-40, 1000, 120], [60, 990, 150], [700, 950, 130], [980, 975, 110]].map(([x, y, h], i) => (
      <path key={i} d={`M ${x} ${y} C ${x - 14} ${y - h * 0.3} ${x - 11} ${y - h * 0.8} ${x} ${y - h} C ${x + 11} ${y - h * 0.8} ${x + 14} ${y - h * 0.3} ${x} ${y} Z`} fill="#3C1C58" />
    ))}
    <path d="M -400 1140 C -160 1080 60 1120 260 1110 C 460 1100 620 1060 820 1080 C 1000 1100 1200 1060 1500 1090 L 1500 2400 L -400 2400 Z" fill="#4C2470" />
    <path d={`M -400 1500 L 1500 1500 L 1500 2400 L -400 2400 Z`} fill="#3A1A57" />
    <path d={`M -400 1470 C 0 1440 600 1450 1500 1480 L 1500 1520 L -400 1520 Z`} fill="#4A2268" />
  </g>
);

/** Floating island of early Rome (753 SM): river + waterfall, Palatine hill with huts, palisade, cypresses. */
export const RomeIsland: React.FC<{t: number; at: number; cx?: number; cy?: number}> = ({t, at, cx = 650, cy = 1090}) => {
  const RX = 390, RY = 150;
  const flow = (t * 40) % 60;
  const hx = cx + 40, hy = cy - 60; // hill centre
  return (
    <g>
      <Slab cx={cx} cy={cy} rx={RX} ry={RY} h={120} top="#8DBF3F" side="#B8613F" side2="x" lip="#6E9A33" />
      {/* soil specks on the side */}
      {[[-260, 70], [-120, 120], [60, 110], [220, 80], [-30, 160]].map(([dx, dy], i) => (
        <ellipse key={i} cx={cx + dx} cy={cy + dy} rx={12} ry={6} fill={tone('#B8613F', -0.45)} />
      ))}
      {/* river across the top, leaving over the front edge as a waterfall */}
      <path d={`M ${cx - 330} ${cy - 70} C ${cx - 200} ${cy - 40} ${cx - 210} ${cy + 40} ${cx - 90} ${cy + 70} C ${cx - 40} ${cy + 86} ${cx - 10} ${cy + 120} ${cx} ${cy + 150}`} stroke="#3FB6E8" strokeWidth={44} fill="none" strokeLinecap="butt" />
      <path d={`M ${cx - 330} ${cy - 70} C ${cx - 200} ${cy - 40} ${cx - 210} ${cy + 40} ${cx - 90} ${cy + 70} C ${cx - 40} ${cy + 86} ${cx - 10} ${cy + 120} ${cx} ${cy + 150}`} stroke="#9BE6FF" strokeWidth={6} fill="none" strokeDasharray="22 38" strokeDashoffset={-flow} />
      <rect x={cx - 22} y={cy + 146} width={44} height={118} fill="#3FB6E8" />
      {[0, 1, 2].map((i) => <rect key={i} x={cx - 14 + i * 12} y={cy + 150 + ((flow * 1.6 + i * 37) % 100)} width={4} height={22} fill="#9BE6FF" />)}
      <ellipse cx={cx} cy={cy + 266} rx={30} ry={8} fill="#9BE6FF" />
      {/* Palatine hill */}
      <Slab cx={hx} cy={hy} rx={210} ry={78} h={44} top="#A3D14E" side="#C9784A" lip="#83B23E" />
      <Fence cx={hx} cy={hy} rx={196} ry={70} t={t} at={at + 0.3} />
      {/* huts (back to front) */}
      <Hut x={hx - 110} y={hy - 30} s={0.8} t={t} at={at + 0.05} />
      <Hut x={hx + 40} y={hy - 44} s={0.85} t={t} at={at + 0.12} wall="#EDB878" />
      <Hut x={hx + 140} y={hy - 18} s={0.8} t={t} at={at + 0.19} />
      <Hut x={hx - 30} y={hy + 6} s={1.05} t={t} at={at + 0.26} wall="#EDB878" roof="#D8963F" />
      <Hut x={hx + 100} y={hy + 30} s={0.9} t={t} at={at + 0.33} />
      <Hut x={hx - 140} y={hy + 30} s={0.75} t={t} at={at + 0.4} />
      {/* trees around */}
      <Cypress x={cx + 300} y={cy - 20} h={120} t={t} at={at + 0.2} />
      <Cypress x={cx + 340} y={cy + 20} h={90} t={t} at={at + 0.27} />
      <Cypress x={cx - 250} y={cy - 70} h={100} t={t} at={at + 0.34} />
      <Cypress x={cx + 230} y={cy + 90} h={80} t={t} at={at + 0.41} color="#3B9A68" />
      {/* field rows */}
      {[0, 1, 2].map((i) => (
        <rect key={i} x={cx + 120 + i * 4} y={cy + 52 + i * 18} width={110} height={8} rx={4} fill="#6E9A33" transform={`rotate(-8 ${cx + 170} ${cy + 70})`} />
      ))}
    </g>
  );
};

// ---------- suspects set: ancient skyline ground + floating clue props ----------
/** Flat silhouette ground line for the suspect lineup (temple, aqueduct, cypresses). gy = ground level (world). */
export const RuinSkyline: React.FC<{gy: number}> = ({gy}) => {
  const far = '#3A1C5E', near = '#2C1550', lip = '#4A2672', sky = RK.plum;
  return (
    <g>
      {/* temple */}
      <path d={`M 40 ${gy - 214} L 175 ${gy - 282} L 310 ${gy - 214} Z`} fill={far} />
      <rect x={48} y={gy - 216} width={254} height={26} fill={far} />
      {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={66 + i * 50} y={gy - 190} width={20} height={176} fill={far} />)}
      <rect x={32} y={gy - 22} width={286} height={22} fill={far} />
      {/* aqueduct */}
      <rect x={730} y={gy - 236} width={420} height={236} fill={far} />
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M ${770 + i * 120} ${gy} L ${770 + i * 120} ${gy - 140} A 40 40 0 0 1 ${850 + i * 120} ${gy - 140} L ${850 + i * 120} ${gy} Z`} fill={sky} />
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path key={i} d={`M ${742 + i * 66} ${gy - 196} L ${742 + i * 66} ${gy - 214} A 18 18 0 0 1 ${778 + i * 66} ${gy - 214} L ${778 + i * 66} ${gy - 196} Z`} fill={sky} />
      ))}
      {[[380, 150], [420, 110], [660, 130], [612, 96]].map(([x, h], i) => (
        <path key={i} d={`M ${x} ${gy} C ${x - 15} ${gy - h * 0.3} ${x - 12} ${gy - h * 0.8} ${x} ${gy - h} C ${x + 12} ${gy - h * 0.8} ${x + 15} ${gy - h * 0.3} ${x} ${gy} Z`} fill={far} />
      ))}
      {/* ground */}
      <rect x={-600} y={gy} width={2300} height={1400} fill={near} />
      <rect x={-600} y={gy} width={2300} height={9} fill={lip} />
      {[[140, 40], [300, 90], [700, 60], [900, 120], [480, 150]].map(([x, dy], i) => (
        <ellipse key={i} cx={x} cy={gy + dy} rx={36} ry={7} fill={lip} />
      ))}
    </g>
  );
};

/** Torn calendar page (clue prop). */
export const PageProp: React.FC<{label?: string}> = ({label = 'FEB'}) => (
  <g>
    <path d="M -40 -50 L 40 -50 L 40 34 L 30 44 L 20 34 L 10 44 L 0 34 L -10 44 L -20 34 L -30 44 L -40 34 Z" fill={RK.white} />
    <path d="M 20 -50 L 40 -50 L 40 34 L 30 44 L 20 34 Z" fill={tone(RK.white, -0.14)} />
    <rect x={-40} y={-50} width={80} height={24} fill={RK.magenta} />
    <text x={0} y={-31} textAnchor="middle" fill={RK.white} style={{fontFamily: HEAD, fontWeight: 800, fontSize: 18}}>{label}</text>
    {Array.from({length: 12}).map((_, i) => <rect key={i} x={-30 + (i % 4) * 16} y={-16 + Math.floor(i / 4) * 15} width={10} height={9} fill={i === 10 ? RK.magenta : tone(RK.white, -0.22)} />)}
  </g>
);
export const MagnifierProp: React.FC = () => (
  <g>
    <rect x={-7} y={26} width={14} height={52} rx={7} fill="#6A3FA0" transform="rotate(-35)" />
    <circle r={36} fill={RK.cyan} />
    <circle r={27} fill={tone(RK.cyan, 0.55)} />
    <path d={crescent(0, 0, 27, 220, 8)} fill={RK.white} />
  </g>
);
export const HourglassProp: React.FC = () => (
  <g>
    <rect x={-34} y={-52} width={68} height={10} rx={5} fill={RK.amber} />
    <rect x={-34} y={42} width={68} height={10} rx={5} fill={RK.amber} />
    <path d="M -26 -42 L 26 -42 L 4 0 L 26 42 L -26 42 L -4 0 Z" fill={tone(RK.cyan, 0.6)} />
    <path d="M -16 -30 L 16 -30 L 2 -4 L -2 -4 Z" fill={RK.yellow} />
    <path d="M -20 42 L 20 42 L 0 18 Z" fill={RK.yellow} />
    <rect x={-30} y={-42} width={6} height={84} fill={tone(RK.amber, -0.2)} />
  </g>
);
export const QBubbleProp: React.FC = () => (
  <g>
    <path d="M -14 30 L -24 52 L 6 34 Z" fill={RK.white} />
    <circle r={38} fill={RK.white} />
    <path d={crescent(0, 0, 38, 45, 9)} fill={tone(RK.white, -0.15)} />
    <text x={0} y={17} textAnchor="middle" fill={RK.plum3} style={{fontFamily: HEAD, fontWeight: 800, fontSize: 50}}>?</text>
  </g>
);
