// "Halte Terakhir" Bagian 2 — an original SENYAP set: the inside of the night bus seen straight down the aisle
// (one-point perspective). Rows of seats on both sides, a warm light strip, windows with the night passing, an end
// window (rear: the road behind and the shelter lamp; front: the windshield and the headlight cone). Passengers are
// seated silhouettes; `facing` = they face the camera (we look toward the back) or show their backs (we look forward).
import React from 'react';
import {useFrame} from './styles/shared';
import {lerp} from './styles/motion';
import {cl, Glow, hash, Layer, LightCone, MistBand, mixHex, polyD, Pt, rgba, SEN, Svg} from './styles/senyap/kit';
import {Siluet, SiluetLook} from './styles/senyap/figure';

export const AISLE = {F: 520, vpY: 860, eye: 1.55, half: 1.25, ceil: 2.2, rows: [2.4, 3.35, 4.3, 5.25, 6.2, 7.15, 8.1, 9.05, 10.0], end: 11.2};
/** project a bus-space point (X lateral m, h height above floor m, d depth m) to the frame */
export const proj = (W: number, X: number, h: number, d: number): Pt => {
  const s = AISLE.F / d;
  return [W / 2 + X * s, AISLE.vpY + (AISLE.eye - h) * s];
};
export const seatXs = [-0.95, -0.47, 0.47, 0.95];
/** Siluet scale for a person at depth d (1.7 m tall ≈ 520 × s units) */
export const sAt = (d: number) => (1.7 * AISLE.F) / (d * 520);

export type Passenger = {row: number; seat: number; look: SiluetLook; shift?: number; eyes?: number; tilt?: number} ;

export const BusAisle: React.FC<{
  t: number; cabin?: number; facing: boolean; passengers: Passenger[]; empty?: {row: number; seat: number; glow?: number} | null;
  speed?: number; endView?: 'rear' | 'front'; halteLamp?: number; children?: React.ReactNode; front?: React.ReactNode; uid: string;
  /** extra content drawn at a given depth (person standing in the aisle etc.): [depth, node] */
  inAisle?: Array<[number, React.ReactNode]>;
}> = ({t, cabin = 0.6, facing, passengers, empty = null, speed = 0, endView = 'rear', halteLamp = 0, children, front, uid, inAisle = []}) => {
  const fr = useFrame();
  const W = fr.W, H = fr.H;
  const C = Math.max(0, cabin);
  const P = (X: number, h: number, d: number) => proj(W, X, h, d);
  const dN = 0.35, dE = AISLE.end;
  const hw = AISLE.half, cz = AISLE.ceil;
  const wall = mixHex('#141A22', '#4A3828', C * 0.9);
  const wallDark = mixHex('#0C1016', '#2A1E14', C * 0.9);
  const winLo = 0.85, winHi = 1.85;
  // the end window
  const e0 = P(-hw, 0, dE), e1 = P(hw, cz, dE);
  const w0 = P(-1.0, winLo, dE), w1 = P(1.0, winHi + 0.1, dE);
  const scroll = t * speed;
  // passing lights on the side windows (move toward the camera when the bus drives)
  const passing = speed > 0 ? Array.from({length: 8}, (_, i) => {
    const span = 14;
    const d = dE - (((i * span) / 8 + scroll * 0.9) % span);
    return {d, side: i % 2 ? 1 : -1, h: 1.3 + 0.3 * hash(i * 3.1)};
  }).filter((p) => p.d > 1.2 && p.d < dE) : [];
  // all depth-sorted things: rows + aisle items
  type Item = {d: number; node: React.ReactNode};
  const items: Item[] = [];
  AISLE.rows.forEach((d, r) => {
    seatXs.forEach((X, si) => {
      const pass = passengers.find((p) => p.row === r && p.seat === si);
      const isEmpty = empty && empty.row === r && empty.seat === si;
      const sbD = facing ? d + 0.25 : d - 0.25; // seat back: behind a facing person, in front of a back-view person
      const k = AISLE.F / sbD;
      const [sx, sy] = P(X, facing ? 1.38 : 1.02, sbD);
      const sw = 0.44 * k, sh = (facing ? 1.0 : 0.66) * k;
      const back = (
        <g key={`sb${r}${si}`}>
          <rect x={sx - sw / 2} y={sy} width={sw} height={sh} rx={0.06 * k} fill={facing ? mixHex('#1C222C', '#3A2C20', C) : '#0A0D12'} />
          <rect x={sx - sw / 2 + 0.03 * k} y={sy - 0.02 * k} width={sw - 0.06 * k} height={0.22 * k} rx={0.05 * k} fill={mixHex('#3E4652', '#C9BCA2', C * 0.85)} opacity={facing ? 0.55 : 0.85} />
        </g>
      );
      const person = pass ? (() => {
        const s = sAt(d);
        const out = X < 0 ? -1 : 1;
        const sh2 = (pass.shift ?? 0);
        const [px, py] = P(X + out * 0.16 * sh2, 0.46, d);
        return (
          <Siluet key={`p${r}${si}`} look={pass.look} pose={{base: 'sit', view: 'front', turn: 0, tilt: pass.tilt ?? 2, lean: out * -11 * sh2, hands: {L: [12, 196], R: [-12, 196]}}} t={0} x={px} y={py} s={s}
            uid={`${uid}p${r}${si}`} breath={0} eyes={pass.eyes ?? 0} rim={{dx: 0, dy: -3, a: 0.95}} />
        );
      })() : null;
      const emptyGlow = isEmpty ? (() => {
        const [gx, gy] = P(X, 1.0, d);
        return <Glow key={`eg${r}${si}`} x={gx} y={gy} r={0.7 * (AISLE.F / d)} a={0.18 * (empty?.glow ?? 1)} color={SEN.cold} uid={`${uid}eg`} />;
      })() : null;
      items.push({d: sbD, node: back});
      if (facing && pass) {
        // seat cushion edge in front of the knees, so the figure reads as seated
        const kd = d - 0.32, kk = AISLE.F / kd;
        const [cx2, cy2] = P(X, 0.46, kd);
        items.push({d: kd, node: <rect key={`cu${r}${si}`} x={cx2 - 0.23 * kk} y={cy2} width={0.46 * kk} height={0.46 * kk} fill="#07090C" />});
      }
      if (person) items.push({d, node: person});
      if (emptyGlow) items.push({d: d + 0.01, node: emptyGlow});
    });
  });
  inAisle.forEach(([d, node]) => items.push({d, node}));
  items.sort((a, b) => b.d - a.d);
  const segs = [dN, ...AISLE.rows.map((d) => d + 0.5), dE];
  return (
    <>
      <Layer z={1}>
        <Svg>
          <defs>
            <linearGradient id={`${uid}ew`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={SEN.night0} /><stop offset="0.7" stopColor={SEN.night2} /><stop offset="1" stopColor="#3A4555" />
            </linearGradient>
          </defs>
          {/* back wall + end window */}
          <rect x={-W} y={-H} width={W * 3} height={H * 3} fill={wallDark} />
          <rect x={e0[0]} y={e1[1]} width={e1[0] - e0[0]} height={e0[1] - e1[1]} fill={wall} />
          <rect x={w0[0]} y={w1[1]} width={w1[0] - w0[0]} height={w0[1] - w1[1]} fill={`url(#${uid}ew)`} />
          {endView === 'rear' ? (
            <g>
              <path d={polyD([[w0[0] + (w1[0] - w0[0]) * 0.42, w0[1] - (w0[1] - w1[1]) * 0.42], [w0[0] + (w1[0] - w0[0]) * 0.58, w0[1] - (w0[1] - w1[1]) * 0.42], [w1[0], w0[1]], [w0[0], w0[1]]])} fill="#0D1218" />
              {halteLamp > 0.01 && <Glow x={w0[0] + (w1[0] - w0[0]) * 0.44} y={w0[1] - (w0[1] - w1[1]) * 0.5} r={60} a={0.7 * halteLamp} color={SEN.warm} uid={`${uid}hl`} core={0.1} />}
            </g>
          ) : (
            <g>
              <path d={polyD([[w0[0] + (w1[0] - w0[0]) * 0.46, w0[1] - (w0[1] - w1[1]) * 0.45], [w0[0] + (w1[0] - w0[0]) * 0.54, w0[1] - (w0[1] - w1[1]) * 0.45], [w1[0], w0[1]], [w0[0], w0[1]]])} fill="#141A22" />
              <LightCone x={(w0[0] + w1[0]) / 2} y={w0[1]} angle={-90} spread={16} length={(w0[1] - w1[1]) * 0.55} color="#FFF0CC" level={0.8} uid={`${uid}hc`} a={0.22} />
            </g>
          )}
          <rect x={w0[0]} y={w1[1]} width={w1[0] - w0[0]} height={w0[1] - w1[1]} fill="none" stroke="#06080B" strokeWidth={6} />
          {/* side walls, windows, pillars */}
          {[-1, 1].map((side) => (
            <g key={side}>
              <path d={polyD([P(side * hw, 0, dN), P(side * hw, 0, dE), P(side * hw, cz, dE), P(side * hw, cz, dN)])} fill={wall} />
              {segs.slice(0, -1).map((a, i) => {
                const b = segs[i + 1];
                const pa = a + 0.06, pb = b - 0.06;
                return (
                  <g key={i}>
                    <path d={polyD([P(side * hw, winLo, pa), P(side * hw, winLo, pb), P(side * hw, winHi, pb), P(side * hw, winHi, pa)])} fill={mixHex('#0E141C', '#1E2733', 0.5)} />
                    <path d={polyD([P(side * hw, winLo, pa), P(side * hw, winLo, pb), P(side * hw, winLo + 0.35, pb), P(side * hw, winLo + 0.35, pa)])} fill="#0A0E14" opacity={0.8} />
                  </g>
                );
              })}
              {passing.filter((p) => p.side === side).map((p, i) => {
                const [x, y] = P(side * hw, p.h, p.d);
                return <Glow key={i} x={x} y={y} r={0.5 * (AISLE.F / p.d)} a={0.45} color={SEN.warm} uid={`${uid}ps${side}${i}`} />;
              })}
              {/* luggage rack */}
              <path d={polyD([P(side * hw, 1.95, dN), P(side * hw, 1.95, dE), P(side * (hw - 0.3), 1.95, dE), P(side * (hw - 0.3), 1.95, dN)])} fill="#0B0E13" />
            </g>
          ))}
          {/* ceiling + light strip */}
          <path d={polyD([P(-hw, cz, dN), P(-hw, cz, dE), P(hw, cz, dE), P(hw, cz, dN)])} fill={mixHex('#10141A', '#3B2C1F', C)} />
          <path d={polyD([P(-0.07, cz - 0.02, 1.3), P(-0.07, cz - 0.02, dE), P(0.07, cz - 0.02, dE), P(0.07, cz - 0.02, 1.3)])} fill={mixHex('#2A2F36', SEN.warmCore, C)} opacity={0.4 + 0.6 * Math.min(1, C)} />
          {C > 0.02 && <Glow x={W / 2} y={P(0, cz, 3)[1] + 60} r={W * 0.9} a={0.12 * C} uid={`${uid}cg`} />}
          {/* floor + aisle */}
          <path d={polyD([P(-hw, 0, dN), P(-hw, 0, dE), P(hw, 0, dE), P(hw, 0, dN)])} fill="#07090C" />
          <path d={polyD([P(-0.26, 0.001, dN), P(-0.26, 0.001, dE), P(0.26, 0.001, dE), P(0.26, 0.001, dN)])} fill={mixHex('#0F1318', '#3A2A1C', C * 0.8)} />
          {items.map((it, i) => <g key={i}>{it.node}</g>)}
          {children}
        </Svg>
        <MistBand t={t} y={AISLE.vpY - 40} h={360} opacity={0.06} speed={6} seed={5} />
      </Layer>
      {front && <Layer z={1.2}><Svg>{front}</Svg></Layer>}
    </>
  );
};

/** A printed paper bus ticket, big, in warm lamp light. `stamp` 0..1 slams the red-brown "SEKALI JALAN" in. */
export const Ticket: React.FC<{x: number; y: number; w: number; rot?: number; lamp: number; stamp: number; uid: string; font: string}> = ({x, y, w, rot = -4, lamp, stamp, uid, font}) => {
  const h = w * 0.46;
  const L = Math.max(0, lamp);
  const paper = mixHex('#2A2620', '#E9DCC0', Math.min(1, L) * 0.92);
  const ink = mixHex('#141210', '#3A3127', Math.min(1, L));
  const sq = stamp > 0 ? 1 + 0.25 * (1 - cl(stamp * 3)) : 1;
  const teeth = Array.from({length: 18}, (_, i) => {
    const yy = (i / 17) * h;
    return `L ${w + (i % 2 ? 10 : 0)} ${yy.toFixed(1)}`;
  }).join(' ');
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <Glow x={w / 2} y={h / 2} r={w * 0.9} a={0.22 * L} uid={`${uid}g`} />
      <path d={`M 0 0 ${teeth} L 0 ${h} Z`} fill={paper} />
      <rect x={18} y={18} width={w - 46} height={h - 36} fill="none" stroke={ink} strokeWidth={2} opacity={0.6} />
      <text x={w * 0.5} y={h * 0.24} textAnchor="middle" fontFamily={font} fontSize={w * 0.07} letterSpacing={w * 0.012} fill={ink}>BUS MALAM</text>
      <line x1={40} y1={h * 0.32} x2={w - 60} y2={h * 0.32} stroke={ink} strokeWidth={1.5} opacity={0.6} />
      <text x={44} y={h * 0.47} fontFamily={font} fontSize={w * 0.04} letterSpacing={w * 0.006} fill={ink}>PENUMPANG · RAKA</text>
      <text x={44} y={h * 0.6} fontFamily={font} fontSize={w * 0.04} letterSpacing={w * 0.006} fill={ink}>JAM · 00.00</text>
      <text x={w - 66} y={h * 0.6} textAnchor="end" fontFamily={font} fontSize={w * 0.04} fill={ink}>№ 0000</text>
      {stamp > 0.01 && (
        <g transform={`translate(${w * 0.5} ${h * 0.79}) rotate(-6) scale(${sq})`} opacity={cl(stamp * 2.5)}>
          <rect x={-w * 0.29} y={-h * 0.11} width={w * 0.58} height={h * 0.2} rx={6} fill="none" stroke={rgba('#8E2A1E', 0.95)} strokeWidth={4} />
          <text x={0} y={h * 0.045} textAnchor="middle" fontFamily={font} fontSize={w * 0.062} letterSpacing={w * 0.01} fill={rgba('#8E2A1E', 0.95)}>SEKALI JALAN</text>
        </g>
      )}
    </g>
  );
};

export {lerp};
