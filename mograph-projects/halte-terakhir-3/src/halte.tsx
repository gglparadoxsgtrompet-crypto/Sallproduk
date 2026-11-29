// "Halte Terakhir" — an original SENYAP set built for this episode: a bus shelter at the edge of town under an elevated
// road (jalan layang), a warehouse with one sleepy window, a street lamp, two tube lights under the shelter roof, a
// bus-stop sign, wet asphalt. Portrait 1080×1920 layout. People and the bus are passed in as children / `bus`.
import React from 'react';
import {useFrame} from './styles/shared';
import {Glow, hash, Hills, Layer, LightCone, MistBand, Moon, polyD, SEN, Sky, Stars, Svg, UtilityPole, GroundFog, rgba} from './styles/senyap/kit';
import {Bus, Rider} from './styles/senyap/sets';

export const halteLayout = () => ({
  back: 1250, // far curb
  busY: 1468, // bus ground line
  curb: 1490,
  walk: 1690, // feet of people on the sidewalk
  roof: 1222,
  x0: 330,
  x1: 940,
  bench: [400, 770] as [number, number],
  benchY: 1598,
  tubes: [500, 780],
  lampHead: [250, 948] as [number, number],
  signX: 1010,
  deck: 860,
});

export type HalteBus = {x: number; s: number; cabin: number; door: number; riders?: Rider[]; dist: number};

/** The bus in the halte street, with its front door that can open (door 0..1 → warm opening). */
const HalteBusEl: React.FC<{t: number; b: HalteBus; uid: string}> = ({t, b, uid}) => {
  const L = halteLayout();
  return (
    <g>
      <Bus t={t} x={b.x} y={L.busY} s={b.s} cabin={b.cabin} riders={b.riders} uid={uid} dist={b.dist} />
      {b.door > 0.01 && (
        <g transform={`translate(${b.x} ${L.busY}) scale(${b.s})`}>
          <rect x={300} y={-266} width={56} height={212} rx={3} fill="#2C2016" />
          <rect x={300} y={-266} width={56 * b.door} height={212} rx={3} fill="#C98F4E" opacity={0.85} />
          <rect x={300} y={-266} width={56 * b.door} height={212} rx={3} fill="#FFE2B0" opacity={0.25 * b.door} />
          {/* two steps inside the door */}
          <rect x={302} y={-112} width={52} height={10} fill="#3A2A1C" opacity={b.door} />
          <rect x={302} y={-82} width={52} height={10} fill="#3A2A1C" opacity={b.door} />
          <Glow x={328} y={-60} r={190} a={0.35 * b.door} uid={`${uid}dg`} core={0.2} />
        </g>
      )}
    </g>
  );
};

export const HalteSet: React.FC<{
  t: number; lamp?: number; tubes?: [number, number]; mist?: number; gudang?: number; bus?: HalteBus | null; broom?: 'held' | 'leaning' | null;
  children?: React.ReactNode; uid: string; dawn?: number;
}> = ({t, lamp = 1, tubes = [1, 1], mist = 1, gudang = 1, bus = null, children, uid, dawn = 0}) => {
  const fr = useFrame();
  const W = fr.W, H = fr.H;
  const L = halteLayout();
  const lm = Math.max(0, lamp);
  return (
    <>
      <Layer z={0}>
        <Sky top={SEN.night0} mid={SEN.night2} low="#4A5666" horizon={0.56} warm={0.3} />
        <Stars t={t} n={30} bottom={760} a={0.5} />
        <Moon x={820} y={360 + 260 * dawn} r={50} uid={`${uid}m`} />
        {dawn > 0.005 && <div style={{position: 'absolute', inset: '-20%', opacity: dawn, background: 'linear-gradient(180deg, #3E4C66 0%, #7D7F95 38%, #C79A86 52%, #E7B98E 58%, #8A8E9C 100%)'}} />}
      </Layer>
      <Layer z={0.12}>
        <Hills y={1080} amp={110} color={SEN.hill1} seed={5} trees={8} treeSize={0.7} />
        <MistBand t={t} y={1060} h={240} opacity={0.32 * mist} speed={7} seed={2} />
      </Layer>
      <Layer z={0.3}>
        <Svg>
          {/* far city blocks */}
          {Array.from({length: 9}, (_, i) => {
            const x = 380 + i * 110 + hash(i * 2.7) * 30;
            const h = 90 + hash(i * 5.3) * 170;
            return (
              <g key={i}>
                <rect x={x} y={L.back - h} width={96} height={h} fill="#202A38" />
                {hash(i * 9.1) < 0.4 && <rect x={x + 30} y={L.back - h + 26} width={18} height={14} fill={SEN.warm} opacity={0.3} />}
              </g>
            );
          })}
          {/* the warehouse (gudang) on the left, one lit window */}
          <path d={polyD([[-160, L.back], [-160, 1050], [130, 975], [420, 1050], [420, L.back]])} fill="#1A222D" />
          <path d={polyD([[-170, 1052], [130, 968], [430, 1052], [430, 1064], [130, 982], [-170, 1064]])} fill="#10151C" />
          <rect x={40} y={1110} width={180} height={140} fill="#0E1218" />
          {[0, 1, 2, 3, 4, 5].map((k) => <line key={k} x1={40} y1={1120 + k * 22} x2={220} y2={1120 + k * 22} stroke="#1E2631" strokeWidth={3} />)}
          <rect x={290} y={1100} width={46} height={34} fill={SEN.warm} opacity={0.55 * gudang} />
          <Glow x={313} y={1117} r={110} a={0.25 * gudang} uid={`${uid}gw`} />
        </Svg>
      </Layer>
      <Layer z={0.42}>
        <Svg>
          {/* jalan layang: deck, parapet, pillars, deck lamps */}
          {[120, 520, 920].map((x, i) => <rect key={i} x={x - 34} y={L.deck + 40} width={68} height={L.back - L.deck - 40} fill="#141A23" />)}
          <rect x={-W * 0.4} y={L.deck} width={W * 1.8} height={46} fill="#11161E" />
          <rect x={-W * 0.4} y={L.deck - 18} width={W * 1.8} height={18} fill="#1A212C" />
          <rect x={-W * 0.4} y={L.deck + 46} width={W * 1.8} height={6} fill="#0A0E13" />
          {[60, 400, 740, 1080].map((x, i) => (
            <g key={i}>
              <rect x={x - 3} y={L.deck - 120} width={6} height={104} fill="#10151C" />
              <rect x={x - 3} y={L.deck - 122} width={34} height={6} fill="#10151C" />
              <Glow x={x + 28} y={L.deck - 112} r={60} a={0.22} uid={`${uid}dl${i}`} color={SEN.cold} />
            </g>
          ))}
        </Svg>
        <MistBand t={t} y={L.deck + 120} h={260} opacity={0.3 * mist} speed={-8} seed={7} />
        <MistBand t={t} y={L.back - 70} h={220} opacity={0.26 * mist} speed={11} seed={4} />
      </Layer>
      <Layer z={0.62}>
        <Svg>
          {/* road, far curb, wet reflections */}
          <rect x={-W * 0.5} y={L.back - 16} width={W * 2} height={18} fill="#1C2430" />
          <rect x={-W * 0.5} y={L.back} width={W * 2} height={L.curb - L.back} fill="#0F141B" />
          <line x1={-W * 0.5} y1={(L.back + L.curb) / 2} x2={W * 1.5} y2={(L.back + L.curb) / 2} stroke="#2A3443" strokeWidth={4} strokeDasharray="60 70" opacity={0.6} />
          <rect x={L.lampHead[0] - 20} y={L.back + 20} width={40} height={L.curb - L.back - 30} fill={SEN.warm} opacity={0.1 * lm} />
          {bus && <HalteBusEl t={t} b={bus} uid={`${uid}bus`} />}
        </Svg>
      </Layer>
      <Layer z={0.8}>
        <Svg>
          <defs>
            <linearGradient id={`${uid}sw`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1A212B" />
              <stop offset="1" stopColor="#080A0E" />
            </linearGradient>
          </defs>
          {/* sidewalk + curb */}
          <rect x={-W * 0.5} y={L.curb} width={W * 2} height={H} fill={`url(#${uid}sw)`} />
          <rect x={-W * 0.5} y={L.curb} width={W * 2} height={8} fill="#3A4556" opacity={0.8} />
          {/* utility pole + wires on the right */}
          <UtilityPole x={1150} y={L.walk} h={760} color="#0C1016" />
          <path d={`M ${-W * 0.3} ${L.walk - 690} Q ${W * 0.5} ${L.walk - 590} 1150 ${L.walk - 720}`} fill="none" stroke="#0C1016" strokeWidth={2.5} />
          {/* street lamp (left) */}
          <rect x={110} y={L.lampHead[1] - 10} width={12} height={L.walk - L.lampHead[1] + 10} fill="#0B0E13" />
          <path d={`M 116 ${L.lampHead[1]} Q 150 ${L.lampHead[1] - 50} ${L.lampHead[0]} ${L.lampHead[1] - 8}`} fill="none" stroke="#0B0E13" strokeWidth={9} />
          <path d={`M ${L.lampHead[0] - 40} ${L.lampHead[1] - 12} L ${L.lampHead[0] + 30} ${L.lampHead[1] - 12} L ${L.lampHead[0] + 18} ${L.lampHead[1] + 4} L ${L.lampHead[0] - 28} ${L.lampHead[1] + 4} Z`} fill="#0B0E13" />
          <LightCone x={L.lampHead[0] - 5} y={L.lampHead[1] + 4} spread={22} length={L.walk - L.lampHead[1] + 20} level={lm} floorY={L.walk} uid={`${uid}lc`} a={0.36} />
          <Glow x={L.lampHead[0] - 5} y={L.lampHead[1] + 6} r={150} a={0.5 * lm} uid={`${uid}lg`} />
          {/* the shelter: back panel (dark glass), roof, posts */}
          <rect x={L.x0 + 20} y={L.roof + 40} width={L.x1 - L.x0 - 40} height={L.benchY - L.roof - 50} fill="#0C1118" opacity={0.42} />
          <rect x={L.x0 + 20} y={L.roof + 40} width={L.x1 - L.x0 - 40} height={L.benchY - L.roof - 50} fill="none" stroke="#0A0D12" strokeWidth={8} />
          <line x1={(L.x0 + L.x1) / 2} y1={L.roof + 40} x2={(L.x0 + L.x1) / 2} y2={L.benchY - 10} stroke="#0A0D12" strokeWidth={6} />
          <path d={polyD([[L.x0 - 40, L.roof + 10], [L.x1 + 40, L.roof - 6], [L.x1 + 40, L.roof + 22], [L.x0 - 40, L.roof + 34]])} fill="#07090C" />
          {[L.x0, L.x1].map((x, i) => <rect key={i} x={x - 9} y={L.roof + 20} width={18} height={L.walk - L.roof - 16} fill="#07090C" />)}
          {bus && bus.door > 0.01 && (
            <g>
              <rect x={bus.x + 300 * bus.s} y={L.busY - 266 * bus.s} width={56 * bus.s * bus.door} height={212 * bus.s} rx={3} fill="#E0A55C" opacity={0.75} />
              <Glow x={bus.x + 328 * bus.s} y={L.busY - 150 * bus.s} r={260} a={0.45 * bus.door} uid={`${uid}dg2`} core={0.15} />
            </g>
          )}
          {/* tube lights under the roof */}
          {L.tubes.map((x, i) => {
            const v = Math.max(0, tubes[i]);
            return (
              <g key={i}>
                <rect x={x - 70} y={L.roof + 34} width={140} height={10} rx={5} fill={v > 0.05 ? '#F4F1E6' : '#2A2F36'} opacity={0.35 + 0.65 * Math.min(1, v)} />
                <LightCone x={x} y={L.roof + 44} spread={30} length={L.walk - L.roof - 30} color="#DDE8EF" level={v} floorY={L.walk} uid={`${uid}tc${i}`} a={0.2} />
                <Glow x={x} y={L.roof + 40} r={200} color="#E7F0F4" a={0.26 * v} uid={`${uid}tg${i}`} />
              </g>
            );
          })}
          {/* bench */}
          <rect x={L.bench[0]} y={L.benchY - 6} width={L.bench[1] - L.bench[0]} height={16} rx={4} fill="#06080B" />
          {[L.bench[0] + 30, L.bench[1] - 30].map((x, i) => <rect key={i} x={x - 6} y={L.benchY + 8} width={12} height={L.walk - L.benchY - 8} fill="#06080B" />)}
          {/* bus-stop sign */}
          <rect x={L.signX - 5} y={1180} width={10} height={L.walk - 1180} fill="#090C10" />
          <rect x={L.signX - 46} y={1150} width={92} height={100} rx={8} fill="#2B3647" />
          <rect x={L.signX - 40} y={1156} width={80} height={88} rx={6} fill="#5E6E83" opacity={0.6} />
          <path d={`M ${L.signX - 28} 1222 L ${L.signX - 28} 1178 Q ${L.signX - 28} 1170 ${L.signX - 20} 1170 L ${L.signX + 22} 1170 Q ${L.signX + 30} 1170 ${L.signX + 30} 1180 L ${L.signX + 30} 1222 Z`} fill="#0C1118" />
          <rect x={L.signX - 22} y={1178} width={44} height={18} fill="#5E6E83" opacity={0.7} />
          <circle cx={L.signX - 16} cy={1226} r={7} fill="#0C1118" /><circle cx={L.signX + 18} cy={1226} r={7} fill="#0C1118" />
          {children}
        </Svg>
        <GroundFog y={L.walk - 300} h={420} opacity={0.18 * mist} />
      </Layer>
      <Layer z={1.25}>
        <Svg>
          <rect x={-W * 0.4} y={L.walk + 120} width={W * 1.8} height={H} fill="#040507" opacity={0.85} />
          {Array.from({length: 14}, (_, i) => {
            const x = -W * 0.2 + i * W * 0.11;
            const y = L.walk + 130;
            return <path key={i} d={`M ${x} ${y} q 8 -${40 + hash(i) * 40} 18 -${60 + hash(i * 3) * 30} q 2 30 10 ${50 + hash(i * 2) * 20} Z`} fill="#040507" />;
          })}
        </Svg>
      </Layer>
    </>
  );
};

/** A broom as a thin stick + bristle head, from the hand point to the ground. */
export const Broom: React.FC<{hand: [number, number]; foot: [number, number]; s: number}> = ({hand, foot, s}) => {
  const dx = foot[0] - hand[0], dy = foot[1] - hand[1];
  const len = Math.hypot(dx, dy);
  const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (
    <g>
      <line x1={hand[0]} y1={hand[1]} x2={foot[0] - (dx / len) * 50 * s} y2={foot[1] - (dy / len) * 50 * s} stroke={SEN.ink} strokeWidth={7 * s} strokeLinecap="round" />
      <g transform={`translate(${foot[0]} ${foot[1]}) rotate(${ang - 90})`}>
        <path d={`M ${-10 * s} ${-60 * s} L ${10 * s} ${-60 * s} L ${30 * s} 0 L ${-30 * s} 0 Z`} fill={SEN.ink} />
      </g>
    </g>
  );
};

/** What the bus window reflects: the shelter behind Raka, small and cold, in frame coordinates. */
export const HalteReflection: React.FC<{W: number; H: number; tube: number; uid: string; children?: React.ReactNode}> = ({W, H, tube, uid, children}) => {
  const v = Math.max(0, tube);
  const roofY = H * 0.3, floorY = H * 0.74;
  return (
    <g>
      <rect x={0} y={0} width={W} height={H} fill="#0B1016" />
      <rect x={0} y={floorY} width={W} height={H - floorY} fill="#070A0E" />
      <rect x={0} y={floorY - 6} width={W} height={6} fill="#2A3443" opacity={0.6} />
      {/* shelter roof + posts */}
      <rect x={W * 0.08} y={roofY - 26} width={W * 0.9} height={30} fill="#030405" />
      <rect x={W * 0.14} y={roofY} width={16} height={floorY - roofY} fill="#030405" />
      <rect x={W * 0.9} y={roofY} width={16} height={floorY - roofY} fill="#030405" />
      <rect x={W * 0.5 - 110} y={roofY + 6} width={220} height={12} rx={6} fill={v > 0.05 ? '#F4F1E6' : '#2A2F36'} opacity={0.3 + 0.7 * Math.min(1, v)} />
      <LightCone x={W * 0.5} y={roofY + 18} spread={30} length={floorY - roofY + 10} color="#DDE8EF" level={v} floorY={floorY} uid={`${uid}c`} a={0.22} />
      <Glow x={W * 0.5} y={roofY + 14} r={W * 0.4} color="#E7F0F4" a={0.3 * v} uid={`${uid}g`} />
      {/* bench */}
      <rect x={W * 0.22} y={floorY - H * 0.075} width={W * 0.6} height={14} rx={4} fill="#030405" />
      {[W * 0.26, W * 0.78].map((x, i) => <rect key={i} x={x} y={floorY - H * 0.075} width={10} height={H * 0.075} fill="#030405" />)}
      {children}
      <rect x={0} y={0} width={W} height={H} fill={rgba('#000', 0.15)} />
    </g>
  );
};
