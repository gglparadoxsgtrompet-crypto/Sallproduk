import React from 'react';
import {rnd, spline} from '../shared';
import {ae, wiggle} from '../motion';
import {J, lite, mixc, shade, SERIF, HEADF, TEXTF, V2, clamp01} from './kit';

// KONGLO environment kit — parameterised, flat cel-shaded parts for documentary sets:
// sky bands, sun/moon, clouds, ridges, Roman temples / insulae / aqueduct, umbrella pines, cypresses, ships, water,
// harbour crane, dock cargo, smoke, birds, huts, palisade, market tabernae with goods + number boards, parchment map.
// All shapes are flat fills with ink outlines; shading = hard bands; motion = slow sines (never per-frame random).

const INK = J.ink;
type G = {x: number; y: number; s?: number};

// ---------- sky ----------
export const SkyBands: React.FC<{edges: number[]; colors?: string[]; x0?: number; w?: number}> = ({edges, colors = J.sky, x0 = -600, w = 2400}) => (
  <g>
    {colors.map((c, i) => {
      const y0 = i === 0 ? -1200 : edges[i - 1];
      const y1 = i < edges.length ? edges[i] : 3200;
      return <rect key={i} x={x0} y={y0} width={w} height={y1 - y0 + 1} fill={c} />;
    })}
  </g>
);
export const Sun: React.FC<G & {r: number; ring?: string}> = ({x, y, r, ring}) => (
  <g>
    {ring && <circle cx={x} cy={y} r={r * 1.55} fill={ring} />}
    <circle cx={x} cy={y} r={r} fill={J.sun} />
  </g>
);
export const Moon: React.FC<G & {r: number; bg: string}> = ({x, y, r, bg}) => (
  <g>
    <circle cx={x} cy={y} r={r} fill={J.moon} />
    <circle cx={x + r * 0.42} cy={y - r * 0.18} r={r * 0.9} fill={bg} />
  </g>
);
export const Cloud: React.FC<G & {w?: number; seed?: number; c?: string; cs?: string}> = ({x, y, s = 1, w = 360, seed = 1, c = J.cloud, cs = J.cloudShade}) => {
  const n = 5;
  const lumps = Array.from({length: n}).map((_, i) => {
    const q = i / (n - 1);
    const r = (0.5 + 0.5 * Math.sin(q * Math.PI)) * (w * 0.2) * (0.8 + rnd(seed + i) * 0.4);
    return [(q - 0.5) * w * 0.8, -r * 0.55, r] as const;
  });
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {lumps.map(([lx, ly, r], i) => <circle key={`s${i}`} cx={lx + 8} cy={ly + 10} r={r} fill={cs} />)}
      <rect x={-w * 0.5 + 8} y={-4} width={w} height={14} rx={7} fill={cs} />
      {lumps.map(([lx, ly, r], i) => <circle key={i} cx={lx} cy={ly} r={r} fill={c} />)}
      <rect x={-w * 0.5} y={-14} width={w} height={14} rx={7} fill={c} />
    </g>
  );
};

/** Smooth ridge silhouette with a hard lit rim on top (cel). */
export const Ridge: React.FC<{x0: number; x1: number; y: number; amp: number; seed: number; n?: number; fill: string; rim?: string; bottom?: number; rimW?: number}> = ({
  x0, x1, y, amp, seed, n = 7, fill, rim, bottom = 2400, rimW = 10,
}) => {
  const d = React.useMemo(() => {
    const pts: V2[] = Array.from({length: n + 1}).map((_, i) => [x0 + ((x1 - x0) * i) / n, y - amp * (0.35 + 0.65 * rnd(seed * 3.1 + i * 1.7))]);
    return spline(pts) + ` L ${x1} ${bottom} L ${x0} ${bottom} Z`;
  }, [x0, x1, y, amp, seed, n, bottom]);
  return (
    <g>
      {rim && <path d={d} fill={rim} />}
      <path d={d} fill={fill} transform={rim ? `translate(0 ${rimW})` : undefined} />
    </g>
  );
};

// ---------- architecture ----------
export const Temple: React.FC<G & {w: number; h: number; cols?: number; lw?: number; roof?: string}> = ({x, y, s = 1, w, h, cols = 6, lw = 3, roof = J.terracotta}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const step = h * 0.1, colH = h * 0.56, ent = h * 0.1, ped = h * 0.24;
  const cw = (w * 0.8) / (cols * 2 - 1);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {[0, 1, 2].map((i) => <rect key={i} x={-w / 2 - (2 - i) * 6} y={-step * (i + 1) / 1} width={w + (2 - i) * 12} height={step} fill={i % 2 ? J.stone : J.stoneShade} {...st} />)}
      <rect x={-w * 0.42} y={-step * 3 - colH} width={w * 0.84} height={colH} fill={J.stoneDeep} />
      {Array.from({length: cols}).map((_, i) => {
        const cx = -w * 0.4 + i * cw * 2;
        return <g key={i}>
          <rect x={cx} y={-step * 3 - colH} width={cw} height={colH} fill={J.stone} {...st} />
          <rect x={cx + cw * 0.62} y={-step * 3 - colH} width={cw * 0.38} height={colH} fill={J.stoneShade} />
          <rect x={cx - 3} y={-step * 3 - colH - 8} width={cw + 6} height={8} fill={J.stone} {...st} />
        </g>;
      })}
      <rect x={-w * 0.46} y={-step * 3 - colH - ent} width={w * 0.92} height={ent} fill={J.stone} {...st} />
      <path d={`M ${-w * 0.5} ${-step * 3 - colH - ent} L 0 ${-step * 3 - colH - ent - ped} L ${w * 0.5} ${-step * 3 - colH - ent} Z`} fill={J.stone} {...st} />
      <path d={`M ${-w * 0.36} ${-step * 3 - colH - ent - 6} L 0 ${-step * 3 - colH - ent - ped * 0.72} L ${w * 0.36} ${-step * 3 - colH - ent - 6} Z`} fill={J.stoneShade} />
      <path d={`M ${-w * 0.54} ${-step * 3 - colH - ent + 2} L 0 ${-step * 3 - colH - ent - ped - 8} L ${w * 0.54} ${-step * 3 - colH - ent + 2}`} stroke={roof} strokeWidth={10} fill="none" strokeLinejoin="round" />
    </g>
  );
};

export const Insula: React.FC<G & {w: number; h: number; floors?: number; seed?: number; wall?: string; lw?: number; roof?: string; balcony?: boolean}> = ({
  x, y, s = 1, w, h, floors = 3, seed = 1, wall, lw = 3, roof = J.terracotta, balcony = true,
}) => {
  const walls = [J.plaster, '#e7c08c', '#d9a06a', '#eccb9a', '#d48e5e'];
  const wc = wall ?? walls[Math.floor(rnd(seed) * walls.length)];
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const side = w * 0.2;
  const fh = h / floors;
  const nw = Math.max(2, Math.round(w / 70));
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-w / 2} y={-h} width={w} height={h} fill={wc} {...st} />
      <path d={`M ${w / 2} ${-h} L ${w / 2 + side} ${-h + side * 0.4} L ${w / 2 + side} 0 L ${w / 2} 0 Z`} fill={shade(wc, 0.3)} {...st} />
      <path d={`M ${-w / 2 - 8} ${-h} L ${-w / 2 + 10} ${-h - h * 0.16} L ${w / 2 + side - 4} ${-h - h * 0.16 + side * 0.4} L ${w / 2 + side + 8} ${-h + side * 0.4} Z`} fill={roof} {...st} />
      <path d={`M ${-w / 2 - 8} ${-h} L ${w / 2 + side + 8} ${-h + side * 0.4}`} stroke={shade(roof)} strokeWidth={6 / s} />
      {Array.from({length: floors}).map((_, f) => Array.from({length: nw}).map((__, i) => {
        if (rnd(seed * 5 + f * 7 + i) < 0.15) return null;
        const wx = -w / 2 + (w / nw) * (i + 0.5);
        const wy = -h + fh * f + fh * 0.28;
        const ww = Math.min(26, w / nw * 0.42), wh = fh * 0.42;
        const arch = f === floors - 1;
        return <g key={`${f}-${i}`}>
          <path d={arch ? `M ${wx - ww / 2} ${wy + wh} L ${wx - ww / 2} ${wy + ww / 2} A ${ww / 2} ${ww / 2} 0 0 1 ${wx + ww / 2} ${wy + ww / 2} L ${wx + ww / 2} ${wy + wh} Z` : `M ${wx - ww / 2} ${wy} h ${ww} v ${wh} h ${-ww} Z`}
            fill={J.teal} {...st} strokeWidth={(lw * 0.8) / s} />
          <rect x={wx - ww / 2 - 4} y={wy + wh} width={ww + 8} height={5} fill={lite(wc, 0.3)} />
        </g>;
      }))}
      {balcony && floors > 1 && <>
        <rect x={-w * 0.3} y={-h + fh - 6} width={w * 0.6} height={10} fill={J.wood} {...st} />
        {Array.from({length: 6}).map((_, i) => <circle key={i} cx={-w * 0.26 + i * w * 0.1} cy={-h + fh - 14} r={8} fill={i % 2 ? J.pine : '#c7452f'} {...st} strokeWidth={(lw * 0.6) / s} />)}
      </>}
    </g>
  );
};

export const Aqueduct: React.FC<G & {w: number; h: number; n: number; lw?: number}> = ({x, y, s = 1, w, h, n, lw = 3}) => {
  const aw = w / n;
  let d = `M 0 ${-h} L ${w} ${-h} L ${w} 0`;
  for (let i = n - 1; i >= 0; i--) {
    const x0 = i * aw;
    d += ` L ${x0 + aw * 0.86} 0 L ${x0 + aw * 0.86} ${-h * 0.62} A ${aw * 0.36} ${aw * 0.36} 0 0 0 ${x0 + aw * 0.14} ${-h * 0.62} L ${x0 + aw * 0.14} 0`;
  }
  d += ' L 0 0 Z';
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={d} fill={J.stoneShade} stroke={INK} strokeWidth={lw / s} strokeLinejoin="round" />
      <rect x={-4} y={-h - 14} width={w + 8} height={16} fill={J.stone} stroke={INK} strokeWidth={lw / s} />
    </g>
  );
};

export const Pine: React.FC<G & {seed?: number; t?: number; lw?: number}> = ({x, y, s = 1, seed = 1, t = 0, lw = 3}) => {
  const sw = wiggle(t, 0.18, 1.2, seed);
  const lumps: [number, number, number][] = [[-80, -330, 52], [-30, -360, 62], [40, -356, 60], [96, -326, 48], [10, -318, 56], [-120, -300, 36], [130, -300, 34]];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M -8 0 Q -14 -150 6 -300 L 22 -300 Q 6 -150 14 0 Z" fill={J.woodShade} stroke={INK} strokeWidth={lw / s} />
      <path d="M 4 -250 Q 40 -280 70 -300 M 0 -230 Q -40 -270 -70 -296" stroke={J.woodShade} strokeWidth={8} fill="none" strokeLinecap="round" />
      <g transform={`rotate(${sw} 0 -300)`}>
        {lumps.map(([lx, ly, r], i) => <circle key={`o${i}`} cx={lx} cy={ly} r={r + lw / s} fill={INK} />)}
        {lumps.map(([lx, ly, r], i) => <circle key={`b${i}`} cx={lx} cy={ly} r={r} fill={J.pineShade} />)}
        {lumps.map(([lx, ly, r], i) => <circle key={`c${i}`} cx={lx - r * 0.16} cy={ly - r * 0.22} r={r * 0.82} fill={J.pine} />)}
      </g>
    </g>
  );
};
export const Cypress: React.FC<G & {h?: number; t?: number; seed?: number; lw?: number}> = ({x, y, s = 1, h = 300, t = 0, seed = 1, lw = 3}) => {
  const sw = wiggle(t, 0.2, 1.5, seed);
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) rotate(${sw} 0 0)`}>
      <path d={`M 0 ${-h} Q 34 ${-h * 0.6} 30 ${-h * 0.15} Q 20 0 0 0 Q -20 0 -30 ${-h * 0.15} Q -34 ${-h * 0.6} 0 ${-h} Z`} fill={J.pineShade} stroke={INK} strokeWidth={lw / s} />
      <path d={`M 0 ${-h} Q -34 ${-h * 0.6} -30 ${-h * 0.15} Q -20 0 0 0 Q -6 ${-h * 0.5} 0 ${-h} Z`} fill={J.pine} />
    </g>
  );
};

// ---------- sea ----------
export const Water: React.FC<{x0: number; x1: number; y0: number; y1: number; t: number; seed?: number; sunX?: number}> = ({x0, x1, y0, y1, t, seed = 1, sunX}) => {
  const glints = React.useMemo(() => Array.from({length: 46}).map((_, i) => {
    const q = rnd(seed + i * 3.3);
    const yy = y0 + 18 + Math.pow(rnd(seed + i * 7.7), 1.3) * (y1 - y0 - 30);
    const near = (yy - y0) / (y1 - y0);
    const xx = sunX !== undefined && i < 22 ? sunX + (rnd(seed + i) - 0.5) * (120 + near * 380) : x0 + q * (x1 - x0);
    return {x: xx, y: yy, l: 26 + near * 70 + rnd(i) * 30, w: 4 + near * 4, ph: rnd(seed + i * 1.9) * 6.28, sun: sunX !== undefined && i < 22};
  }), [x0, x1, y0, y1, seed, sunX]);
  return (
    <g>
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill={J.sea} />
      <rect x={x0} y={y0} width={x1 - x0} height={(y1 - y0) * 0.22} fill={J.seaLite} />
      <rect x={x0} y={y0 + (y1 - y0) * 0.62} width={x1 - x0} height={(y1 - y0) * 0.38} fill={J.seaDeep} />
      {glints.map((g, i) => {
        const dx = Math.sin(t * 0.7 + g.ph) * 12;
        const l = g.l * (0.75 + 0.25 * Math.sin(t * 0.9 + g.ph * 2));
        return <line key={i} x1={g.x - l / 2 + dx} x2={g.x + l / 2 + dx} y1={g.y} y2={g.y} stroke={g.sun ? J.glint : J.seaLite} strokeWidth={g.w} strokeLinecap="round" />;
      })}
    </g>
  );
};

/** Roman merchant ship (corbita): curved hull, swan-neck stern, square striped sail, bobbing. */
export const Ship: React.FC<G & {t: number; seed?: number; sail?: string; stripe?: string; flip?: boolean; lw?: number}> = ({
  x, y, s = 1, t, seed = 1, sail = '#f0e2c2', stripe = J.terracotta, flip = false, lw = 3,
}) => {
  const bob = Math.sin(t * 1.15 + seed) * 5;
  const rot = Math.sin(t * 0.85 + seed * 2) * 1.4;
  const bil = wiggle(t, 0.3, 6, seed);
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const};
  return (
    <g transform={`translate(${x} ${y + bob}) scale(${flip ? -s : s} ${s}) rotate(${rot})`}>
      {/* rigging */}
      <path d="M -6 -380 L -170 -40 M -6 -380 L 168 -60 M -150 -60 L -232 -190" stroke={INK} strokeWidth={2.6 / s} fill="none" />
      {/* masts */}
      <path {...st} d="M -6 -40 L -6 -390" stroke={J.woodShade} strokeWidth={12} />
      <path {...st} d="M -150 -40 L -236 -200" stroke={J.woodShade} strokeWidth={9} />
      {/* main sail */}
      <path d={`M -120 -350 L 110 -350 Q ${124 + bil} -230 104 -120 L -112 -120 Q ${-132 + bil} -230 -120 -350 Z`} fill={sail} {...st} />
      <path d={`M 40 -350 L 110 -350 Q ${124 + bil} -230 104 -120 L 36 -120 Q ${54 + bil * 0.6} -230 40 -350 Z`} fill={shade(sail, 0.22)} />
      {[-70, -14, 60].map((sx, i) => <path key={i} d={`M ${sx} -350 Q ${sx + 12 + bil * 0.6} -232 ${sx} -120`} stroke={stripe} strokeWidth={16} fill="none" />)}
      <path d={`M -120 -350 L 110 -350 Q ${124 + bil} -230 104 -120 L -112 -120 Q ${-132 + bil} -230 -120 -350 Z`} fill="none" {...st} />
      <path {...st} d="M -134 -352 L 126 -352" stroke={J.woodShade} strokeWidth={10} />
      {/* foresail */}
      <path d={`M -200 -186 L -150 -186 Q ${-140 + bil * 0.4} -140 -156 -100 L -214 -100 Q ${-222 + bil * 0.4} -140 -200 -186 Z`} fill={sail} {...st} />
      {/* hull */}
      <path d="M -230 -60 Q -200 40 -110 48 L 120 48 Q 196 30 214 -54 Q 226 -110 196 -150 Q 176 -170 168 -150 Q 190 -120 184 -80 L 170 -60 Z" fill={J.wood} {...st} />
      <path d="M -214 -10 Q -170 34 -110 40 L 120 40 Q 180 28 204 -14 Z" fill={J.woodShade} />
      <path d="M -224 -40 L 182 -40 M -214 -14 L 194 -18" stroke={J.woodShade} strokeWidth={4 / s} />
      <path {...st} d="M -230 -60 L 170 -60" stroke={J.woodLite} strokeWidth={8} />
      <rect x={90} y={-112} width={70} height={52} fill={J.woodLite} {...st} />
      <path d="M -230 -60 Q -200 40 -110 48 L 120 48 Q 196 30 214 -54 Q 226 -110 196 -150 Q 176 -170 168 -150 Q 190 -120 184 -80 L 170 -60 Z" fill="none" {...st} />
      <path {...st} d="M 120 -60 L 150 40" stroke={J.woodShade} strokeWidth={10} />
    </g>
  );
};

/** Harbour treadwheel crane with a swinging net of amphorae. */
export const Crane: React.FC<G & {t: number; lw?: number; flip?: boolean}> = ({x, y, s = 1, t, lw = 3, flip = false}) => {
  const sw = Math.sin((t / 2.9) * Math.PI * 2) * 3.2;
  const wheel = t * 12;
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const};
  const tip: V2 = [210, -560];
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <path d="M -60 0 L 40 -520 L 70 -516 L 30 0 Z" fill={J.wood} {...st} />
      <path {...st} d="M 60 0 L 50 -500" stroke={J.woodShade} strokeWidth={20} />
      <path {...st} d={`M 40 -520 L ${tip[0]} ${tip[1]}`} stroke={J.wood} strokeWidth={18} />
      <path d={`M 40 -520 L ${tip[0]} ${tip[1]}`} stroke={J.woodShade} strokeWidth={6} />
      <g transform={`translate(-10 -110) rotate(${wheel})`}>
        <circle r={104} fill="none" stroke={INK} strokeWidth={22} />
        <circle r={104} fill="none" stroke={J.woodLite} strokeWidth={16} />
        {Array.from({length: 8}).map((_, i) => <path key={i} d={`M 0 0 L ${Math.cos((i * Math.PI) / 4) * 100} ${Math.sin((i * Math.PI) / 4) * 100}`} stroke={J.woodShade} strokeWidth={7} />)}
        <circle r={14} fill={J.woodShade} {...st} />
      </g>
      <g transform={`translate(${tip[0]} ${tip[1]}) rotate(${sw})`}>
        <path d="M 0 0 L 0 250" stroke={INK} strokeWidth={4 / s} />
        <path d="M -60 250 Q 0 228 60 250 L 64 350 Q 0 380 -64 350 Z" fill={J.wood} {...st} />
        {[-36, 0, 36].map((ax, i) => <Amphora key={i} x={ax} y={340} s={0.5} c={i % 2 ? J.terracotta : '#c98a52'} />)}
        <path d="M -62 280 L 62 300 M -64 320 L 62 280 M -60 340 L 64 330" stroke={INK} strokeWidth={3 / s} opacity={0.8} />
      </g>
    </g>
  );
};

// ---------- cargo ----------
export const Amphora: React.FC<G & {c?: string; lw?: number}> = ({x, y, s = 1, c = J.terracotta, lw = 3}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M -10 -180 L 10 -180 L 12 -150 Q 46 -130 44 -70 Q 40 -20 0 0 Q -40 -20 -44 -70 Q -46 -130 -12 -150 Z" fill={c} {...st} />
      <path d="M 14 -146 Q 46 -128 44 -70 Q 40 -20 0 0 Q 26 -40 24 -90 Q 22 -126 14 -146 Z" fill={shade(c, 0.28)} />
      <path d="M -12 -168 Q -36 -168 -30 -132 M 12 -168 Q 36 -168 30 -132" stroke={INK} strokeWidth={6} fill="none" />
      <path d="M -10 -180 L 10 -180 L 12 -150 Q 46 -130 44 -70 Q 40 -20 0 0 Q -40 -20 -44 -70 Q -46 -130 -12 -150 Z" fill="none" {...st} />
    </g>
  );
};
export const Crate: React.FC<G & {w: number; h: number; c?: string; lw?: number}> = ({x, y, w, h, c = J.woodLite, lw = 3}) => {
  const st = {stroke: INK, strokeWidth: lw, strokeLinejoin: 'round' as const};
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y={-h} width={w} height={h} fill={c} {...st} />
      <rect x={w * 0.18} y={-h} width={w * 0.32} height={h} fill={shade(c, 0.25)} />
      <path d={`M ${-w / 2} ${-h} L ${w / 2} 0 M ${-w / 2} ${-h * 0.5} L ${w / 2} ${-h * 0.5}`} stroke={mixc(c, INK, 0.5)} strokeWidth={lw * 0.8} />
      <rect x={-w / 2} y={-h} width={w} height={h} fill="none" {...st} />
    </g>
  );
};
export const Sack: React.FC<G & {c?: string; lw?: number}> = ({x, y, s = 1, c = '#d8bf8c', lw = 3}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M -46 0 Q -58 -60 -30 -96 L -20 -110 Q 0 -100 20 -110 L 30 -96 Q 58 -60 46 0 Z" fill={c} stroke={INK} strokeWidth={lw / s} strokeLinejoin="round" />
    <path d="M 14 -98 Q 54 -60 46 0 L 18 0 Q 30 -50 14 -98 Z" fill={shade(c, 0.24)} />
    <path d="M -24 -100 Q 0 -90 24 -100" stroke={INK} strokeWidth={5} fill="none" />
  </g>
);
export const Smoke: React.FC<G & {t: number; seed?: number; c?: string}> = ({x, y, s = 1, t, seed = 1, c = '#f0d9b4'}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {Array.from({length: 6}).map((_, i) => {
      const per = 4.2;
      const k = ((t + (i * per) / 6 + seed) % per) / per;
      const r = 16 + k * 46;
      return <circle key={i} cx={wiggle(t, 0.15, 10, seed + i) + k * 90} cy={-k * 260} r={r} fill={c} opacity={Math.min(1, (1 - k) * 2.2) * Math.min(1, k * 8) * 0.9} />;
    })}
  </g>
);
export const Birds: React.FC<{t: number; list: Array<[number, number, number]>; seed?: number; c?: string; circle?: number}> = ({t, list, seed = 1, c = J.ink, circle = 0}) => (
  <g>
    {list.map(([bx, by, bs], i) => {
      const ph = t * 1.4 + i * 1.3 + seed;
      const flap = Math.sin(ph * 2.2) * 0.5 + 0.5;
      const cx = bx + (circle ? Math.cos(t * 0.35 + i * 1.1) * circle : wiggle(t, 0.1, 30, seed + i) + t * 14);
      const cy = by + (circle ? Math.sin(t * 0.35 + i * 1.1) * circle * 0.35 : wiggle(t, 0.13, 10, seed + i * 2));
      const wy = -10 + flap * 16;
      return <path key={i} d={`M ${-22} ${wy} Q -10 ${wy - 10 + flap * 8} 0 2 Q 10 ${wy - 10 + flap * 8} 22 ${wy}`} transform={`translate(${cx} ${cy}) scale(${bs})`} stroke={c} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
    })}
  </g>
);

export const Hut: React.FC<G & {lw?: number; seed?: number}> = ({x, y, s = 1, lw = 3, seed = 1}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const wc = rnd(seed) > 0.5 ? '#c99a66' : '#b98a5a';
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M -60 0 L -56 -70 Q 0 -80 56 -70 L 60 0 Z" fill={wc} {...st} />
      <path d="M 20 -76 Q 50 -74 56 -70 L 60 0 L 24 0 Z" fill={shade(wc, 0.3)} />
      <path d="M -20 0 L -20 -40 Q -10 -50 0 -40 L 0 0 Z" fill={J.teal} {...st} />
      <path d="M -78 -62 L 0 -150 L 78 -62 Q 0 -78 -78 -62 Z" fill="#c9a35b" {...st} />
      <path d="M 0 -150 L 78 -62 Q 50 -70 24 -72 Z" fill="#a78442" />
      <path d="M -40 -100 L -52 -68 M -14 -126 L -26 -72 M 18 -120 L 14 -72" stroke="#8d6d38" strokeWidth={3 / s} />
      <path d="M -60 0 L -56 -70 Q 0 -80 56 -70 L 60 0 Z" fill="none" {...st} />
    </g>
  );
};
export const Palisade: React.FC<G & {w: number; h: number; lw?: number}> = ({x, y, s = 1, w, h, lw = 3}) => {
  const n = Math.round(w / 22);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {Array.from({length: n}).map((_, i) => {
        const px = i * 22, ph = h * (0.86 + rnd(i * 3.1) * 0.14);
        return <path key={i} d={`M ${px} 0 L ${px} ${-ph + 10} L ${px + 10} ${-ph} L ${px + 20} ${-ph + 10} L ${px + 20} 0 Z`} fill={i % 3 === 0 ? J.woodShade : J.wood} stroke={INK} strokeWidth={lw / s} strokeLinejoin="round" />;
      })}
    </g>
  );
};

// ---------- market (tabernae) ----------
type GoodKind = 'jeruk' | 'amfora' | 'karung' | 'roti' | 'anggur' | 'kain' | 'guci';
const GOODS: GoodKind[] = ['jeruk', 'amfora', 'karung', 'roti', 'anggur', 'guci', 'kain'];
const Good: React.FC<{kind: GoodKind; x: number; y: number; s: number; empty?: boolean; lw: number}> = ({kind, x, y, s, empty, lw}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const basket = (fill: string, fill2: string) => <>
    {!empty && [[-16, -30], [4, -36], [20, -28], [-6, -44], [12, -46]].map(([fx, fy], i) => <circle key={i} cx={fx} cy={fy} r={12} fill={i % 2 ? fill2 : fill} {...st} />)}
    <path d="M -34 -26 L 34 -26 L 26 0 L -26 0 Z" fill="#b5803f" {...st} />
    <path d="M 10 -26 L 34 -26 L 26 0 L 6 0 Z" fill="#8e6330" />
    <path d="M -34 -26 L 34 -26 L 26 0 L -26 0 Z" fill="none" {...st} />
    <path d="M -30 -14 L 30 -14" stroke="#7a5428" strokeWidth={3 / s} />
  </>;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {kind === 'jeruk' && basket('#e58a32', '#d2742a')}
      {kind === 'anggur' && basket('#6d3f6a', '#56305a')}
      {kind === 'roti' && basket('#d9a456', '#c08a40')}
      {kind === 'amfora' && !empty && <Amphora x={0} y={0} s={0.36} c={J.terracotta} lw={lw / s * 0.36 * s} />}
      {kind === 'guci' && !empty && <g><path d="M -22 0 Q -34 -26 -16 -42 L -12 -52 L 12 -52 L 16 -42 Q 34 -26 22 0 Z" fill="#7c9a8f" {...st} /><path d="M 8 -46 Q 30 -26 20 0 L 10 0 Q 18 -24 8 -46 Z" fill={shade('#7c9a8f')} /></g>}
      {kind === 'karung' && !empty && <Sack x={0} y={0} s={0.46} lw={lw * 0.46} />}
      {kind === 'kain' && !empty && <g>{[0, 1, 2].map((i) => <rect key={i} x={-30} y={-16 - i * 15} width={60} height={15} rx={4} fill={['#a8322a', '#3f6068', '#d9a53e'][i]} {...st} />)}</g>}
    </g>
  );
};

/** Hanging number board with pendulum follow-through after it pops in at `at`. */
export const NumBoard: React.FC<{x: number; y: number; t: number; at: number; n: string; bg: string; fg?: string; s?: number}> = ({x, y, t, at, n, bg, fg = J.ink, s = 1}) => {
  const sp = ae.spring(t, at, 1.2, 0.5);
  if (t < at) return null;
  const k = t - at;
  const swing = Math.exp(-k * 2.2) * Math.sin(k * 7) * 10;
  const drop = (1 - Math.min(1.08, sp)) * -60;
  return (
    <g transform={`translate(${x} ${y + drop}) scale(${s}) rotate(${swing})`} opacity={ae.out(t, at, at + 0.1)}>
      <path d="M -26 0 L 0 -36 L 26 0" stroke={INK} strokeWidth={4} fill="none" />
      <circle cx={0} cy={-36} r={5} fill={INK} />
      <rect x={-52} y={0} width={104} height={84} rx={8} fill={bg} stroke={INK} strokeWidth={4} />
      <rect x={-52} y={64} width={104} height={20} rx={4} fill={shade(bg, 0.25)} />
      <rect x={-52} y={0} width={104} height={84} rx={8} fill="none" stroke={INK} strokeWidth={4} />
      <text x={0} y={66} textAnchor="middle" fontFamily={HEADF} fontSize={74} fill={fg}>{n}</text>
    </g>
  );
};

/** One taberna (arched shop) — interior, seller slot, counter with goods by fullness, month plaque. */
export const Taberna: React.FC<{x: number; y: number; w: number; h: number; month: string; fullness: number; seed: number; awning: string; t: number;
  seller?: React.ReactNode; lw?: number; dim?: number}> = ({x, y, w, h, month, fullness, seed, awning, t, seller, lw = 3}) => {
  const st = {stroke: INK, strokeWidth: lw, strokeLinejoin: 'round' as const};
  const ow = w * 0.8, oh = h * 0.78;
  const arch = `M ${-ow / 2} 0 L ${-ow / 2} ${-oh + ow / 2} A ${ow / 2} ${ow / 2} 0 0 1 ${ow / 2} ${-oh + ow / 2} L ${ow / 2} 0 Z`;
  const cH = h * 0.2;
  const n = 5;
  const filled = Math.round(fullness * n);
  const flap = wiggle(t, 0.35, 3, seed);
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={arch} fill="#4a3329" {...st} />
      {/* back shelves */}
      <path d={`M ${-ow * 0.42} ${-oh * 0.55} L ${ow * 0.42} ${-oh * 0.55} M ${-ow * 0.42} ${-oh * 0.8} L ${ow * 0.42} ${-oh * 0.8}`} stroke="#6b4a36" strokeWidth={6} />
      {fullness > 0.6 && Array.from({length: 5}).map((_, i) => <rect key={i} x={-ow * 0.38 + i * ow * 0.16} y={-oh * 0.55 - 26} width={ow * 0.1} height={26} fill={i % 2 ? '#8c5b35' : '#6e8a6a'} />)}
      {fullness > 0.6 && Array.from({length: 4}).map((_, i) => <circle key={i} cx={-ow * 0.3 + i * ow * 0.2} cy={-oh * 0.8 - 14} r={13} fill={i % 2 ? '#c98a52' : '#9a6a3e'} />)}
      {/* hanging garlands when full */}
      {fullness > 0.6 && <path d={`M ${-ow * 0.3} ${-oh + ow * 0.36} Q 0 ${-oh + ow * 0.5 + flap} ${ow * 0.3} ${-oh + ow * 0.36}`} stroke="#d9b26a" strokeWidth={8} fill="none" strokeDasharray="2 12" strokeLinecap="round" />}
      {seller}
      {/* awning cloth over the arch top */}
      <path d={`M ${-ow / 2 - 10} ${-oh * 0.78} L ${ow / 2 + 10} ${-oh * 0.78} L ${ow / 2 + 22} ${-oh * 0.66 + flap} ${Array.from({length: 6}).map((_, i) => { const xx = ow / 2 + 22 - ((i + 1) * (ow + 44)) / 6; return `Q ${xx + (ow + 44) / 12} ${-oh * 0.6 + flap} ${xx} ${-oh * 0.66 + flap}`; }).join(' ')} Z`}
        fill={awning} {...st} />
      {Array.from({length: 3}).map((_, i) => <path key={i} d={`M ${-ow / 2 + ow * (0.17 + i * 0.33)} ${-oh * 0.78} L ${-ow / 2 + ow * (0.1 + i * 0.33)} ${-oh * 0.66 + flap}`} stroke={J.cream} strokeWidth={ow * 0.1} />)}
      <path d={`M ${-ow / 2 - 10} ${-oh * 0.78} L ${ow / 2 + 10} ${-oh * 0.78}`} stroke={INK} strokeWidth={lw} />
      {/* counter */}
      <rect x={-ow / 2 - 6} y={-cH} width={ow + 12} height={cH} fill={J.stone} {...st} />
      <rect x={ow / 2 - ow * 0.2} y={-cH} width={ow * 0.2 + 6} height={cH} fill={J.stoneShade} />
      <rect x={-ow / 2 - 12} y={-cH - 10} width={ow + 24} height={12} fill={lite(J.stone, 0.3)} {...st} />
      <rect x={-ow / 2 - 6} y={-cH} width={ow + 12} height={cH} fill="none" {...st} />
      {Array.from({length: n}).map((_, i) => {
        const kind = GOODS[(seed * 3 + i) % GOODS.length];
        const gx = -ow / 2 + 6 + (ow - 12) * ((i + 0.5) / n);
        const show = i < filled;
        const basketish = kind === 'jeruk' || kind === 'anggur' || kind === 'roti';
        if (!show && !basketish) return null;
        return <Good key={i} kind={kind} x={gx} y={-cH - 10} s={(ow / n) / 80} empty={!show} lw={lw} />;
      })}
      {/* plaque */}
      <rect x={-w * 0.4} y={-h - h * 0.02} width={w * 0.8} height={h * 0.15} fill={lite(J.stone, 0.15)} {...st} />
      <text x={0} y={-h + h * 0.1} textAnchor="middle" fontFamily={TEXTF} fontWeight={800} fontSize={h * 0.095} letterSpacing={2} fill={J.ink}>{month}</text>
    </g>
  );
};

// ---------- parchment map of Italia ----------
const LON0 = 12.5, LAT0 = 41.9, KX = 86.4, KY = 116.3;
export const geo = (lon: number, lat: number): V2 => [540 + (lon - LON0) * KX, 1000 + (LAT0 - lat) * KY];
const IT: [number, number][] = [
  [6.0, 48.5], [7.2, 45.9], [6.7, 45.1], [7.0, 44.2], [7.6, 43.8], [8.2, 43.9], [8.9, 44.4], [9.8, 44.1], [10.3, 43.5], [10.5, 42.9], [11.2, 42.4], [11.8, 42.1],
  [12.25, 41.73], [12.6, 41.45], [13.05, 41.22], [13.57, 41.21], [14.05, 40.85], [14.25, 40.83], [14.33, 40.6], [14.77, 40.68], [14.9, 40.25], [15.6, 40.07],
  [15.78, 39.6], [16.1, 38.95], [15.85, 38.65], [15.65, 38.1], [16.06, 37.92], [16.6, 38.4], [17.1, 38.9], [17.13, 39.08], [16.5, 39.75], [17.2, 40.47],
  [17.98, 40.05], [18.36, 39.8], [18.49, 40.15], [17.94, 40.64], [16.87, 41.13], [15.92, 41.63], [16.18, 41.88], [15.0, 42.0], [14.21, 42.46], [13.5, 43.62],
  [12.57, 44.06], [12.3, 44.5], [12.5, 44.95], [12.33, 45.44], [13.1, 45.75], [13.77, 45.65], [13.6, 45.1], [13.9, 44.8], [14.4, 45.3], [15.2, 44.2],
  [16.4, 43.5], [17.6, 43.0], [18.1, 42.6], [18.6, 42.4], [19.4, 41.8], [19.5, 41.0], [19.3, 40.4], [20.1, 39.6], [20.7, 38.9], [22.5, 38.9], [24, 48.5],
];
const SIC: [number, number][] = [[12.43, 37.8], [12.7, 38.13], [13.36, 38.12], [14.0, 38.03], [14.6, 38.05], [15.25, 38.25], [15.55, 38.27], [15.2, 37.7], [15.1, 37.4], [15.3, 37.0], [15.08, 36.65], [14.5, 36.75], [14.0, 37.08], [13.2, 37.4], [12.6, 37.6]];
const SAR: [number, number][] = [[8.2, 41.05], [9.0, 41.25], [9.6, 41.0], [9.8, 40.5], [9.62, 39.9], [9.6, 39.3], [9.1, 39.2], [8.6, 38.9], [8.4, 39.1], [8.5, 39.7], [8.4, 40.3], [8.2, 40.6]];
const COR: [number, number][] = [[9.4, 43.0], [9.55, 42.6], [9.5, 42.1], [9.4, 41.6], [9.15, 41.38], [8.8, 41.6], [8.6, 41.9], [8.6, 42.3], [8.75, 42.6], [9.2, 42.8]];
const AFR: [number, number][] = [[7.0, 30], [7.0, 37.0], [8.6, 36.95], [9.8, 37.3], [10.3, 37.0], [11.1, 37.05], [10.6, 36.4], [11.0, 35.6], [10.4, 34.7], [11.0, 33.5], [13.0, 32.9], [15.0, 32.3], [20, 32], [24, 30]];
const poly = (pts: [number, number][]) => spline(pts.map(([lo, la]) => geo(lo, la)), true) + ' Z';
export const ROMA = geo(12.5, 41.9);
const SPINE: [number, number][] = [[9.6, 44.45], [10.6, 44.1], [11.6, 43.75], [12.6, 43.2], [13.2, 42.6], [13.9, 42.1], [14.5, 41.6], [15.3, 41.0], [15.9, 40.5], [16.1, 39.7], [16.3, 39.1]];
const ALPS: [number, number][] = [[7.0, 45.9], [7.8, 46.1], [8.6, 46.3], [9.5, 46.4], [10.4, 46.4], [11.2, 46.5], [12.1, 46.5], [13.0, 46.4], [7.3, 45.3], [7.4, 44.4]];

export const MapItalia: React.FC<{t: number; route: number; ring: number; ship?: boolean}> = ({t, route, ring}) => {
  const d = React.useMemo(() => ({it: poly(IT), sic: poly(SIC), sar: poly(SAR), cor: poly(COR), afr: poly(AFR)}), []);
  const ROUTE = React.useMemo(() => spline([geo(8.6, 37.6), geo(9.9, 38.4), geo(11.0, 39.5), geo(11.6, 40.6), geo(12.1, 41.35), geo(12.25, 41.73), ROMA]), []);
  const ripples = React.useMemo(() => Array.from({length: 36}).map((_, i) => {
    const [lo, la] = [7.4 + rnd(i * 2.1) * 12, 36.2 + rnd(i * 5.3) * 6];
    return {p: geo(lo, la), ph: rnd(i) * 6.28};
  }), []);
  const land = J.parchment, landS = J.parchShade;
  const st = {stroke: J.parchInk, strokeWidth: 3.2, strokeLinejoin: 'round' as const};
  const shapes = [d.it, d.sic, d.sar, d.cor, d.afr];
  return (
    <g>
      <rect x={-800} y={-800} width={2700} height={3600} fill="#88aea3" />
      {/* coastal shallow band (flat offset outline) */}
      {shapes.map((p, i) => <path key={`c${i}`} d={p} fill="none" stroke="#a6c7b4" strokeWidth={34} strokeLinejoin="round" />)}
      {ripples.map((r, i) => {
        const dx = Math.sin(t * 0.6 + r.ph) * 6;
        return <path key={i} d={`M ${r.p[0] - 18 + dx} ${r.p[1]} q 9 -7 18 0 q 9 7 18 0`} stroke="#5f8a82" strokeWidth={3} fill="none" strokeLinecap="round" />;
      })}
      {shapes.map((p, i) => <path key={`l${i}`} d={p} fill={landS} transform="translate(5 7)" />)}
      {shapes.map((p, i) => <path key={`m${i}`} d={p} fill={land} {...st} />)}
      {/* mountains: Apennine spine + Alps (cel triangles) */}
      {[...SPINE, ...ALPS].map(([lo, la], i) => {
        const [mx, my] = geo(lo, la);
        const k = 0.8 + rnd(i * 3.7) * 0.5;
        return <g key={`mt${i}`} transform={`translate(${mx} ${my}) scale(${k})`}>
          <path d="M -26 10 L 0 -24 L 26 10 Z" fill={J.parchShade} {...st} strokeWidth={2.6} />
          <path d="M 0 -24 L 26 10 L 6 10 Z" fill={J.parchDeep} />
          <path d="M -26 10 L 0 -24 L 26 10" fill="none" {...st} strokeWidth={2.6} />
        </g>;
      })}
      {/* Tiber */}
      <path d={spline([geo(12.25, 41.73), geo(12.42, 41.86), ROMA, geo(12.6, 42.2), geo(12.4, 42.6), geo(12.2, 43.0)])} stroke="#6c968d" strokeWidth={5} fill="none" strokeLinecap="round" />
      {/* route */}
      <path d={ROUTE} pathLength={1} strokeDasharray={`${route} 1`} stroke={J.red} strokeWidth={9} fill="none" strokeLinecap="round" />
      <path d={ROUTE} pathLength={100} strokeDasharray="2.2 1.6" stroke={'#88aea3'} strokeWidth={4} fill="none" opacity={route > 0.001 ? 1 : 0} />
      {/* labels */}
      <text x={geo(14.3, 42.25)[0]} y={geo(14.3, 42.25)[1]} transform={`rotate(51 ${geo(14.3, 42.25)[0]} ${geo(14.3, 42.25)[1]})`} textAnchor="middle" fontFamily={SERIF} fontSize={58} letterSpacing={22} fill={J.parchInk} opacity={0.85}>ITALIA</text>
      <text x={geo(10.6, 40.3)[0]} y={geo(10.6, 40.3)[1]} textAnchor="middle" fontFamily={SERIF} fontSize={34} letterSpacing={5} fill="#3f6460">Laut Tirrenia</text>
      <text x={geo(15.3, 43.2)[0]} y={geo(15.3, 43.2)[1]} transform={`rotate(48 ${geo(15.3, 43.2)[0]} ${geo(15.3, 43.2)[1]})`} textAnchor="middle" fontFamily={SERIF} fontSize={30} letterSpacing={5} fill="#3f6460">Laut Adriatik</text>
      <text x={geo(14.1, 37.45)[0]} y={geo(14.1, 37.45)[1]} textAnchor="middle" fontFamily={SERIF} fontSize={28} letterSpacing={4} fill={J.parchInk}>Sisilia</text>
      <text x={geo(9.05, 40.1)[0]} y={geo(9.05, 40.1)[1]} textAnchor="middle" fontFamily={SERIF} fontSize={24} letterSpacing={3} fill={J.parchInk}>Sardinia</text>
      {/* Roma marker */}
      <g transform={`translate(${ROMA[0]} ${ROMA[1]})`}>
        <path d={spline(Array.from({length: 14}).map((_, i) => { const a = -1.9 + (i / 13) * Math.PI * 2.15; return [Math.cos(a) * (64 + rnd(i) * 5), Math.sin(a) * (54 + rnd(i + 3) * 5)] as V2; }))}
          pathLength={1} strokeDasharray={`${ring} 1.2`} stroke={J.red} strokeWidth={8} fill="none" strokeLinecap="round" opacity={ring > 0.001 ? 1 : 0} />
        <rect x={-13} y={-13} width={26} height={26} transform="rotate(45)" fill={J.red} stroke={J.ink} strokeWidth={4} />
        <text x={-26} y={-34} textAnchor="end" fontFamily={SERIF} fontSize={52} fill={J.ink}>Roma</text>
      </g>
    </g>
  );
};

/** Compass rose (cel) for maps. */
export const Compass: React.FC<G & {t: number}> = ({x, y, s = 1, t}) => (
  <g transform={`translate(${x} ${y}) scale(${s}) rotate(${wiggle(t, 0.1, 2, 4)})`}>
    <circle r={92} fill="none" stroke={J.parchInk} strokeWidth={4} />
    <circle r={76} fill="none" stroke={J.parchInk} strokeWidth={2.5} />
    {[0, 90, 180, 270].map((a) => <g key={a} transform={`rotate(${a})`}>
      <path d="M 0 -110 L 16 -16 L 0 0 Z" fill={J.parchInk} /><path d="M 0 -110 L -16 -16 L 0 0 Z" fill={J.parchShade} stroke={J.parchInk} strokeWidth={2.5} />
    </g>)}
    {[45, 135, 225, 315].map((a) => <g key={a} transform={`rotate(${a})`}><path d="M 0 -66 L 10 -10 L 0 0 L -10 -10 Z" fill={J.red} stroke={J.parchInk} strokeWidth={2} /></g>)}
    <text x={0} y={-122} textAnchor="middle" fontFamily={SERIF} fontSize={34} fill={J.parchInk}>U</text>
  </g>
);

export {clamp01};
