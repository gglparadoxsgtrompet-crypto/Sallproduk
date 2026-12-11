import React from 'react';
import {rnd, spline} from '../shared';
import {ae, wiggle} from '../motion';
import {useFrame} from '../shared';
import {Cam, J, layer, lite, mixc, shade, SERIF, HEADF, TEXTF, V2, clamp01} from './kit';
import {Birds, Cloud, Crane, Crate, Sack, SkyBands, Smoke, Sun, Water} from './props';

// KONGLO environment kit, part 2 — the trading-company era (17th–18th c.): Dutch canal houses with stepped
// gables, church tower, windmill, East-Indiaman ships, waving flags, coins / chests / ledgers / quills / candles,
// cannons + flat smoke puffs, palms, a fort, the spice still-life (pala, cengkih, lada), a parchment world map
// (Africa → Japan, Mercator) and a Low-Countries table map. Everything flat-filled with ink outlines; shading = hard
// bands; motion = slow sines. Mood (golden / dusk / night) = a flat multiply grade (<Tone>) + a separate 'lit' layer
// drawn after it (windows, lanterns, candle, moon) — never a gradient or glow.
// Landscape (v1.19): HarbourNL, CouncilRoom and Office are drawn wide enough for a 16:9 frame (world x ≈ −1500…2600);
// give their `cam` through framed(cam, useFrame(), px, py) from ./kit. MapFrame follows the frame size.

const INK = J.ink;
type G = {x: number; y: number; s?: number};
type Layer = 'all' | 'lit';

// ---------- mood ----------
export type MoodKey = 'emas' | 'senja' | 'malam';
export const MOOD: Record<MoodKey, {sky: string[]; tone: string | null; lit: string; litShade: string}> = {
  emas: {sky: J.sky, tone: null, lit: '#f8d77e', litShade: '#e2b25a'},
  senja: {sky: ['#d7957c', '#e2a487', '#ebb595', '#f1c7a4', '#f6d8b8'], tone: '#c7a2b4', lit: '#f6c463', litShade: '#d99a43'},
  malam: {sky: ['#b9c4e6', '#c4cdea', '#cfd6ee', '#d9def1', '#e3e6f4'], tone: '#6c78a6', lit: '#f6cf6a', litShade: '#d9a443'},
};
/** Flat colour grade over everything drawn before it (multiply). Draw 'lit' elements after it. */
export const Tone: React.FC<{c: string | null; o?: number}> = ({c, o = 1}) =>
  c && o > 0.001 ? <rect x={-3000} y={-3000} width={8000} height={9000} fill={c} opacity={o} style={{mixBlendMode: 'multiply'}} /> : null;

// ---------- flags ----------
export const FLAG = {
  voc: ['#e0782e', '#f3eee4', '#2f4f7a'], // company flag (orange-white-blue + plain VOC letters)
  negara: ['#b3352b', '#f3eee4', '#2f4f7a'], // state flag 1799 (red-white-blue, no letters)
};
/**
 * Waving cloth hung from a pole at (x, y) (top of the cloth), flying toward +x (dir 1) or −x (dir −1).
 * Horizontal stripes, cel-banded by the wave slope, optional plain lettering on the middle stripe.
 */
export const Flag: React.FC<G & {w: number; h: number; t: number; colors: string[]; label?: string; seed?: number; dir?: 1 | -1; amp?: number; speed?: number; lw?: number;
  swallow?: boolean; raise?: number}> = ({x, y, s = 1, w, h, t, colors, label, seed = 1, dir = 1, amp = 1, speed = 1, lw = 3, swallow = false}) => {
  const N = 10;
  const wv = (u: number) => (Math.sin(u * Math.PI * 2.1 - t * 4.2 * speed + seed) * 0.11 + Math.sin(u * Math.PI * 3.7 - t * 2.9 * speed + seed * 2) * 0.04) * h * amp * (0.25 + u);
  const slope = (u: number) => wv(u + 0.02) - wv(u);
  const P = (u: number, v: number): V2 => {
    const sw = swallow && u > 0.75 ? Math.abs(v - 0.5) * 2 : 1;
    const uu = swallow && u > 0.75 ? 0.75 + (u - 0.75) * (0.55 + 0.45 * sw) : u;
    return [uu * w * (1 - 0.04 * Math.abs(Math.sin(t * 2 + u * 3))), v * h * (1 - 0.06 * u) + wv(uu) + u * h * 0.05];
  };
  const n = colors.length;
  const quads: React.ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < N; c++) {
      const u0 = c / N, u1 = (c + 1) / N, v0 = i / n, v1 = (i + 1) / n;
      const pts = [P(u0, v0), P(u1 + 0.002, v0), P(u1 + 0.002, v1), P(u0, v1)];
      const col = slope((u0 + u1) / 2) > 0.6 ? shade(colors[i], 0.16) : slope((u0 + u1) / 2) < -1.6 ? lite(colors[i], 0.12) : colors[i];
      quads.push(<polygon key={`${i}-${c}`} points={pts.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ')} fill={col} />);
    }
  }
  const out: V2[] = [];
  for (let c = 0; c <= N; c++) out.push(P(c / N, 0));
  if (swallow) out.push(P(1, 0.5 - 0.001), P(0.82, 0.5), P(1, 0.5 + 0.001));
  for (let c = N; c >= 0; c--) out.push(P(c / N, 1));
  const mid = P(0.5, 0.5);
  const rot = (Math.atan2(slope(0.5), w * 0.02) * 180) / Math.PI;
  return (
    <g transform={`translate(${x} ${y}) scale(${dir * s} ${s})`}>
      {quads}
      <polygon points={out.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ')} fill="none" stroke={INK} strokeWidth={lw / s} strokeLinejoin="round" />
      {label && <text x={0} y={0} transform={`translate(${mid[0]} ${mid[1] + h * 0.11}) rotate(${rot * 0.6}) scale(${dir} 1)`} textAnchor="middle" fontFamily={TEXTF} fontWeight={800}
        fontSize={h * 0.32} letterSpacing={h * 0.02} fill={INK}>{label}</text>}
    </g>
  );
};
export const Pole: React.FC<{x: number; y0: number; y1: number; w?: number; lw?: number}> = ({x, y0, y1, w = 10, lw = 3}) => (
  <g>
    <path d={`M ${x} ${y0} L ${x} ${y1}`} stroke={INK} strokeWidth={w + lw * 2} strokeLinecap="round" />
    <path d={`M ${x} ${y0} L ${x} ${y1}`} stroke={J.woodLite} strokeWidth={w} strokeLinecap="round" />
    <circle cx={x} cy={y1 - w * 0.6} r={w * 0.9} fill={J.gold} stroke={INK} strokeWidth={lw} />
  </g>
);

// ---------- Dutch architecture ----------
const BRICK = ['#a9583c', '#b8673f', '#9a4e36', '#c07a4e', '#8f5a44', '#b5704f'];
/** Dutch canal house: brick facade, white frames, stepped / neck / point gable with hoist beam. Origin = bottom centre. */
export const GableHouse: React.FC<G & {w: number; h: number; floors?: number; seed?: number; gable?: 'trap' | 'hals' | 'punt'; wall?: string; lw?: number;
  lit?: number; layer?: Layer; rise?: number; side?: number; door?: boolean; litC?: string}> = ({
  x, y, s = 1, w, h, floors = 3, seed = 1, gable, wall, lw = 3, lit = 0, layer = 'all', rise = 1, side = 0.16, door = true, litC = '#f6cf6a',
}) => {
  if (rise <= 0.001) return null;
  const wc = wall ?? BRICK[Math.floor(rnd(seed * 1.3) * BRICK.length)];
  const gk = gable ?? (['trap', 'hals', 'punt'] as const)[Math.floor(rnd(seed * 2.7) * 3)];
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const fh = h / floors;
  const cols = w > 150 ? 3 : 2;
  const gh = w * 0.62;
  const sideW = w * side;
  const trimC = '#efe4cc';
  // gable outline (above the body)
  let gp = '';
  if (gk === 'trap') {
    const n = 4, sw = w / 2 / (n + 0.4), sh = gh / n;
    gp = `M ${-w / 2} ${-h}`;
    for (let i = 0; i < n; i++) gp += ` L ${-w / 2 + i * sw} ${-h - (i + 1) * sh} L ${-w / 2 + (i + 1) * sw} ${-h - (i + 1) * sh}`;
    gp += ` L ${-w / 2 + n * sw} ${-h - n * sh - sh * 0.35} L ${w / 2 - n * sw} ${-h - n * sh - sh * 0.35}`;
    for (let i = n - 1; i >= 0; i--) gp += ` L ${w / 2 - (i + 1) * sw} ${-h - (i + 1) * sh} L ${w / 2 - i * sw} ${-h - (i + 1) * sh}`;
    gp += ` L ${w / 2} ${-h} Z`;
  } else if (gk === 'hals') {
    const nw = w * 0.22;
    gp = `M ${-w / 2} ${-h} Q ${-w / 2} ${-h - gh * 0.55} ${-nw} ${-h - gh * 0.62} L ${-nw} ${-h - gh} Q 0 ${-h - gh * 1.18} ${nw} ${-h - gh} L ${nw} ${-h - gh * 0.62} Q ${w / 2} ${-h - gh * 0.55} ${w / 2} ${-h} Z`;
  } else {
    gp = `M ${-w / 2 - 6} ${-h} L 0 ${-h - gh * 0.9} L ${w / 2 + 6} ${-h} Z`;
  }
  const wins: Array<{x: number; y: number; w: number; h: number; on: boolean}> = [];
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      if (f === floors - 1 && door && c === 0) continue;
      const ww = (w / cols) * 0.5, wh = fh * (f === floors - 1 ? 0.56 : 0.62);
      wins.push({x: -w / 2 + (w / cols) * (c + 0.5) - ww / 2, y: -h + fh * f + fh * 0.18, w: ww, h: wh, on: rnd(seed * 9.1 + f * 3.3 + c * 1.7) < lit});
    }
  }
  const atticW = w * 0.2;
  const atticY = -h - gh * (gk === 'punt' ? 0.45 : 0.55);
  const tr = `translate(${x} ${y}) scale(${s}) scale(1 ${rise})`;
  if (layer === 'lit') {
    return <g transform={tr}>
      {wins.filter((q) => q.on).map((q, i) => <g key={i}>
        <rect x={q.x} y={q.y} width={q.w} height={q.h} fill={litC} stroke={INK} strokeWidth={(lw * 0.8) / s} />
        <path d={`M ${q.x + q.w / 2} ${q.y} L ${q.x + q.w / 2} ${q.y + q.h} M ${q.x} ${q.y + q.h * 0.45} L ${q.x + q.w} ${q.y + q.h * 0.45}`} stroke={INK} strokeWidth={(lw * 0.7) / s} />
      </g>)}
    </g>;
  }
  return (
    <g transform={tr}>
      {/* side wall (3/4 depth) */}
      {sideW > 0 && <path d={`M ${w / 2} ${-h} L ${w / 2 + sideW} ${-h + sideW * 0.3} L ${w / 2 + sideW} 0 L ${w / 2} 0 Z`} fill={shade(wc, 0.34)} {...st} />}
      <path d={gp} fill={wc} {...st} />
      <rect x={-w / 2} y={-h} width={w} height={h} fill={wc} {...st} />
      {/* brick courses + floor bands */}
      {Array.from({length: floors}).map((_, f) => <rect key={f} x={-w / 2} y={-h + fh * f + fh * 0.96} width={w} height={Math.max(3, fh * 0.05)} fill={trimC} />)}
      {Array.from({length: Math.floor(h / 26)}).map((_, r) => <rect key={`b${r}`} x={-w / 2 + (r % 2) * 14 + 6} y={-h + r * 26 + 12} width={w * 0.18} height={3} fill={shade(wc, 0.14)} />)}
      {/* gable trim + attic + hoist beam */}
      <path d={gp} fill="none" stroke={trimC} strokeWidth={7 / s} strokeLinejoin="round" />
      <path d={gp} fill="none" {...st} />
      <rect x={-atticW / 2} y={atticY} width={atticW} height={atticW * 1.1} fill={J.teal} {...st} />
      <path d={`M 0 ${atticY - 4} L 0 ${atticY - 26}`} stroke={J.woodShade} strokeWidth={10 / s} />
      <path d={`M -2 ${atticY - 24} L ${w * 0.22} ${atticY - 24}`} stroke={INK} strokeWidth={9 / s} strokeLinecap="round" />
      <path d={`M ${w * 0.2} ${atticY - 24} L ${w * 0.2} ${atticY - 4}`} stroke={INK} strokeWidth={2.5 / s} />
      {/* windows */}
      {wins.map((q, i) => <g key={i}>
        <rect x={q.x - 4} y={q.y - 4} width={q.w + 8} height={q.h + 8} fill={trimC} {...st} strokeWidth={(lw * 0.7) / s} />
        <rect x={q.x} y={q.y} width={q.w} height={q.h} fill={J.teal} />
        <rect x={q.x + q.w * 0.55} y={q.y} width={q.w * 0.45} height={q.h} fill={J.tealSoft} />
        <path d={`M ${q.x + q.w / 2} ${q.y} L ${q.x + q.w / 2} ${q.y + q.h} M ${q.x} ${q.y + q.h * 0.45} L ${q.x + q.w} ${q.y + q.h * 0.45}`} stroke={trimC} strokeWidth={4 / s} />
        {i % 3 === 0 && <><rect x={q.x - q.w * 0.42 - 4} y={q.y - 2} width={q.w * 0.38} height={q.h + 4} fill={i % 2 ? '#3f6a4a' : '#8c2f2a'} {...st} strokeWidth={(lw * 0.6) / s} />
          <rect x={q.x + q.w + 6} y={q.y - 2} width={q.w * 0.38} height={q.h + 4} fill={i % 2 ? '#3f6a4a' : '#8c2f2a'} {...st} strokeWidth={(lw * 0.6) / s} /></>}
      </g>)}
      {door && <g>
        <path d={`M ${-w / 2 + w / cols * 0.22} 0 L ${-w / 2 + w / cols * 0.22} ${-fh * 0.72} Q ${-w / 2 + w / cols * 0.5} ${-fh * 0.92} ${-w / 2 + w / cols * 0.78} ${-fh * 0.72} L ${-w / 2 + w / cols * 0.78} 0 Z`}
          fill="#3f5a4a" {...st} />
        <rect x={-w / 2 + w / cols * 0.14} y={-8} width={w / cols * 0.72} height={8} fill={J.stone} {...st} strokeWidth={(lw * 0.6) / s} />
      </g>}
    </g>
  );
};

/** Church tower: square shaft, belfry with arches, clock, octagonal lantern + spire. Origin = base centre. */
export const ChurchTower: React.FC<G & {h: number; w?: number; lw?: number; wall?: string}> = ({x, y, s = 1, h, w = 90, lw = 3, wall = '#b8673f'}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const bH = h * 0.62;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-w / 2} y={-bH} width={w} height={bH} fill={wall} {...st} />
      <rect x={w * 0.14} y={-bH} width={w * 0.36} height={bH} fill={shade(wall, 0.28)} />
      <rect x={-w / 2} y={-bH} width={w} height={bH} fill="none" {...st} />
      {[0.28, 0.55].map((q, i) => <rect key={i} x={-w * 0.16} y={-bH * (1 - q)} width={w * 0.32} height={bH * 0.12} rx={w * 0.16} fill={J.teal} {...st} />)}
      <circle cx={0} cy={-bH * 0.86} r={w * 0.26} fill={J.cream} {...st} />
      <path d={`M 0 ${-bH * 0.86} L 0 ${-bH * 0.86 - w * 0.18} M 0 ${-bH * 0.86} L ${w * 0.13} ${-bH * 0.86 + 4}`} stroke={INK} strokeWidth={4 / s} strokeLinecap="round" />
      <rect x={-w * 0.6} y={-bH - 10} width={w * 1.2} height={14} fill={J.stone} {...st} />
      {/* belfry */}
      <rect x={-w * 0.4} y={-bH - h * 0.14} width={w * 0.8} height={h * 0.14} fill={J.stone} {...st} />
      {[-0.2, 0.2].map((q, i) => <path key={i} d={`M ${w * q - w * 0.1} ${-bH - 6} L ${w * q - w * 0.1} ${-bH - h * 0.09} A ${w * 0.1} ${w * 0.1} 0 0 1 ${w * q + w * 0.1} ${-bH - h * 0.09} L ${w * q + w * 0.1} ${-bH - 6} Z`} fill={J.teal} />)}
      {/* lantern + spire */}
      <path d={`M ${-w * 0.42} ${-bH - h * 0.14} Q 0 ${-bH - h * 0.26} ${w * 0.42} ${-bH - h * 0.14} Z`} fill="#4f7774" {...st} />
      <rect x={-w * 0.16} y={-bH - h * 0.3} width={w * 0.32} height={h * 0.08} fill={J.stone} {...st} />
      <path d={`M ${-w * 0.16} ${-bH - h * 0.3} L 0 ${-h} L ${w * 0.16} ${-bH - h * 0.3} Z`} fill="#4f7774" {...st} />
      <path d={`M 0 ${-h} L ${w * 0.16} ${-bH - h * 0.3} L ${w * 0.04} ${-bH - h * 0.3} Z`} fill={shade('#4f7774', 0.3)} />
      <circle cx={0} cy={-h - 8} r={7} fill={J.gold} {...st} />
    </g>
  );
};

/** Dutch windmill with turning sails. Origin = base centre. */
export const Windmill: React.FC<G & {t: number; lw?: number; speed?: number}> = ({x, y, s = 1, t, lw = 3, speed = 1}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const rot = t * 26 * speed;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M -60 0 L -38 -230 L 38 -230 L 60 0 Z" fill="#7a5a3a" {...st} />
      <path d="M 10 -230 L 38 -230 L 60 0 L 20 0 Z" fill={shade('#7a5a3a', 0.3)} />
      <path d="M -50 -230 Q 0 -300 50 -230 Z" fill={J.terracotta} {...st} />
      <rect x={-16} y={-60} width={32} height={60} fill={J.teal} {...st} />
      <rect x={-66} y={-110} width={132} height={12} fill={J.wood} {...st} />
      <g transform={`translate(0 -250) rotate(${rot})`}>
        {[0, 90, 180, 270].map((a) => <g key={a} transform={`rotate(${a})`}>
          <path d="M -4 0 L -4 -210" stroke={J.woodShade} strokeWidth={9} />
          <rect x={4} y={-206} width={40} height={168} fill="#efe4cc" {...st} />
          <path d="M 4 -150 L 44 -150 M 4 -94 L 44 -94 M 24 -206 L 24 -38" stroke={INK} strokeWidth={2.5 / s} />
        </g>)}
        <circle r={12} fill={J.woodShade} {...st} />
      </g>
    </g>
  );
};

/** East-Indiaman (three-master, high stern, gunports). Origin = waterline centre, bow toward −x. */
export const Indiaman: React.FC<G & {t: number; seed?: number; flag?: 'voc' | 'negara' | 'none'; sails?: 'set' | 'furled'; flip?: boolean; lw?: number; guns?: number;
  sail?: string; hull?: string; layer?: Layer; roll?: number; noBob?: boolean; gunOut?: number}> = ({
  x, y, s = 1, t, seed = 1, flag = 'voc', sails = 'set', flip = false, lw = 3, guns = 6, sail = '#f0e2c2', hull = '#6a4128', layer = 'all', roll = 0, noBob = false, gunOut = 0,
}) => {
  const bob = noBob ? 0 : Math.sin(t * 1.05 + seed) * 6;
  const rot = (noBob ? 0 : Math.sin(t * 0.8 + seed * 2) * 1.2) + roll;
  const bil = wiggle(t, 0.28, 7, seed);
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const};
  const hullS = shade(hull, 0.3);
  const tr = `translate(${x} ${y + bob}) scale(${flip ? -s : s} ${s}) rotate(${rot})`;
  if (layer === 'lit') {
    return <g transform={tr}>
      {[0, 1].map((i) => <rect key={i} x={200 + i * 30} y={-196} width={18} height={22} fill="#f6cf6a" stroke={INK} strokeWidth={lw / s} />)}
      <circle cx={262} cy={-258} r={11} fill="#f6cf6a" stroke={INK} strokeWidth={lw / s} />
    </g>;
  }
  const masts: Array<[number, number]> = [[-160, -470], [20, -560], [170, -430]];
  const sq = (mx: number, top: number, bot: number, hw: number, k: number) => {
    if (sails === 'furled') return <rect key={`f${mx}${top}`} x={mx - hw * 0.9} y={top - 8} width={hw * 1.8} height={16} rx={8} fill={sail} {...st} />;
    return <g key={`s${mx}${top}`}>
      <path d={`M ${mx - hw} ${top} L ${mx + hw} ${top} Q ${mx + hw + 14 + bil * k} ${(top + bot) / 2} ${mx + hw * 0.94} ${bot} L ${mx - hw * 0.94} ${bot} Q ${mx - hw - 14 + bil * k} ${(top + bot) / 2} ${mx - hw} ${top} Z`} fill={sail} {...st} />
      <path d={`M ${mx + hw * 0.3} ${top} L ${mx + hw} ${top} Q ${mx + hw + 14 + bil * k} ${(top + bot) / 2} ${mx + hw * 0.94} ${bot} L ${mx + hw * 0.26} ${bot} Q ${mx + hw * 0.36 + bil * k * 0.6} ${(top + bot) / 2} ${mx + hw * 0.3} ${top} Z`} fill={shade(sail, 0.2)} />
      <path d={`M ${mx - hw} ${top} L ${mx + hw} ${top} Q ${mx + hw + 14 + bil * k} ${(top + bot) / 2} ${mx + hw * 0.94} ${bot} L ${mx - hw * 0.94} ${bot} Q ${mx - hw - 14 + bil * k} ${(top + bot) / 2} ${mx - hw} ${top} Z`} fill="none" {...st} />
      <path d={`M ${mx - hw - 8} ${top} L ${mx + hw + 8} ${top}`} stroke={J.woodShade} strokeWidth={9} strokeLinecap="round" />
    </g>;
  };
  return (
    <g transform={tr}>
      {/* rigging */}
      <path d={`M -160 -470 L -330 -110 M -160 -470 L 20 -560 M 20 -560 L 170 -430 M 170 -430 L 280 -150 M 20 -560 L 260 -170 M -160 -470 L -60 -120 M 20 -560 L 80 -130`} stroke={INK} strokeWidth={2.6 / s} fill="none" />
      {/* bowsprit */}
      <path {...st} d="M -250 -130 L -380 -210" stroke={J.woodShade} strokeWidth={12} />
      {masts.map(([mx, top], i) => <path key={i} {...st} d={`M ${mx} -110 L ${mx} ${top}`} stroke={J.woodShade} strokeWidth={i === 1 ? 14 : 11} />)}
      {/* sails */}
      {sq(-160, -440, -330, 80, 0.8)}{sq(-160, -310, -170, 104, 1)}
      {sq(20, -530, -400, 92, 0.8)}{sq(20, -380, -200, 124, 1)}
      {sails === 'set' && <path d={`M 170 -410 L 170 -200 L ${250 + bil * 0.6} -200 Z`} fill={sail} {...st} />}
      {sails === 'set' && <path d={`M -300 -190 L -230 -190 Q ${-222 + bil * 0.4} -150 -236 -120 L -300 -120 Q ${-306 + bil * 0.4} -150 -300 -190 Z`} fill={sail} {...st} />}
      {/* pennants */}
      {masts.map(([mx, top], i) => <path key={`p${i}`} d={`M ${mx} ${top - 4} L ${mx + 70} ${top + 6 + wiggle(t, 0.6, 6, seed + i)} L ${mx} ${top + 16} Z`} fill={i === 1 ? '#e0782e' : '#f3eee4'} {...st} strokeWidth={(lw * 0.7) / s} />)}
      {/* hull */}
      <path d="M -300 -120 Q -270 -40 -200 4 Q -60 40 160 30 Q 250 20 290 -40 L 300 -200 Q 296 -230 270 -232 L 196 -232 L 190 -170 L 80 -150 L -120 -140 L -240 -150 Z" fill={hull} {...st} />
      <path d="M -270 -40 Q -60 38 160 28 Q 250 18 290 -40 L 290 -10 Q 250 30 160 40 Q -60 50 -200 8 Z" fill={hullS} />
      <path d="M -284 -96 Q -60 -60 296 -92" stroke="#d9a53e" strokeWidth={12} fill="none" />
      <path d="M -284 -96 Q -60 -60 296 -92" stroke={INK} strokeWidth={2.5 / s} fill="none" />
      <path d="M -250 -136 Q -60 -116 194 -150" stroke="#d9a53e" strokeWidth={8} fill="none" />
      {/* stern castle + windows + carving */}
      <rect x={196} y={-232} width={96} height={78} fill={mixc(hull, '#d9a53e', 0.25)} {...st} />
      {[0, 1].map((i) => <rect key={i} x={208 + i * 30} y={-210} width={18} height={22} fill={J.teal} {...st} strokeWidth={(lw * 0.7) / s} />)}
      <path d="M 196 -232 Q 240 -270 292 -240" stroke="#d9a53e" strokeWidth={8} fill="none" />
      <path {...st} d="M 262 -236 L 262 -272" stroke={INK} strokeWidth={4} />
      {/* gunports */}
      {Array.from({length: guns}).map((_, i) => {
        const gx = -180 + i * (330 / Math.max(1, guns - 1));
        const gy = -82 + Math.pow((gx + 40) / 300, 2) * -10;
        return <g key={i}>
          <rect x={gx - 13} y={gy - 12} width={26} height={22} fill="#2a1c15" />
          <rect x={gx - 13} y={gy - 30} width={26} height={16} fill="#a8322a" {...st} strokeWidth={(lw * 0.6) / s} />
          {gunOut > 0 && <rect x={gx - 6} y={gy - 4} width={12} height={22 * gunOut + 4} fill="#3a3436" transform={`rotate(90 ${gx} ${gy})`} />}
        </g>;
      })}
      <path d="M -300 -120 Q -270 -40 -200 4 Q -60 40 160 30 Q 250 20 290 -40 L 300 -200 Q 296 -230 270 -232 L 196 -232 L 190 -170 L 80 -150 L -120 -140 L -240 -150 Z" fill="none" {...st} />
      {/* stern flag */}
      {flag !== 'none' && <><path {...st} d="M 296 -232 L 318 -330" stroke={J.woodShade} strokeWidth={6} />
        <Flag x={318} y={-332} w={110} h={72} t={t} colors={FLAG[flag]} label={flag === 'voc' ? 'VOC' : undefined} seed={seed + 3} lw={lw} s={1} /></>}
    </g>
  );
};

/** Small working boat (sloop) for canals / harbours. */
export const Sloop: React.FC<G & {t: number; seed?: number; flip?: boolean; lw?: number; sail?: boolean; c?: string}> = ({x, y, s = 1, t, seed = 1, flip = false, lw = 3, sail = true, c = '#7a4a2a'}) => {
  const bob = Math.sin(t * 1.3 + seed) * 4;
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  return (
    <g transform={`translate(${x} ${y + bob}) scale(${flip ? -s : s} ${s}) rotate(${Math.sin(t * 0.9 + seed) * 1.5})`}>
      {sail && <><path d="M 0 -20 L 0 -220" stroke={J.woodShade} strokeWidth={8} />
        <path d={`M 6 -210 Q ${70 + wiggle(t, 0.3, 6, seed)} -120 8 -30 Z`} fill="#e9dcc0" {...st} /></>}
      <path d="M -120 -30 L 110 -30 Q 100 10 60 14 L -80 14 Q -114 6 -120 -30 Z" fill={c} {...st} />
      <path d="M -112 -10 Q -60 8 100 -8" stroke={shade(c)} strokeWidth={8} fill="none" />
    </g>
  );
};

// ---------- small props ----------
export const Barrel: React.FC<G & {lw?: number; c?: string; side?: boolean}> = ({x, y, s = 1, lw = 3, c = '#9a6a3e', side = false}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  if (side) return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M -70 -10 Q -80 -50 -70 -90 L 70 -90 Q 80 -50 70 -10 Z" fill={c} {...st} />
    <ellipse cx={70} cy={-50} rx={16} ry={40} fill={lite(c, 0.2)} {...st} />
    <path d="M -36 -90 Q -44 -50 -36 -10 M 30 -90 Q 38 -50 30 -10" stroke="#4a3a30" strokeWidth={8} fill="none" />
  </g>;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M -44 0 Q -56 -60 -44 -120 L 44 -120 Q 56 -60 44 0 Z" fill={c} {...st} />
      <path d="M 14 -120 Q 30 -60 14 0 L 44 0 Q 56 -60 44 -120 Z" fill={shade(c, 0.26)} />
      <path d="M -48 -96 L 48 -96 M -50 -24 L 50 -24" stroke="#4a3a30" strokeWidth={8} />
      <ellipse cx={0} cy={-120} rx={44} ry={12} fill={lite(c, 0.2)} {...st} />
      <path d="M -44 0 Q -56 -60 -44 -120 M 44 0 Q 56 -60 44 -120" fill="none" {...st} />
    </g>
  );
};

/** Flat gold coin lying down (stack-able). */
export const Coin: React.FC<G & {r?: number; lw?: number; c?: string}> = ({x, y, r = 26, lw = 3, c = J.gold}) => (
  <g>
    <ellipse cx={x} cy={y + r * 0.14} rx={r} ry={r * 0.36} fill={J.goldShade} stroke={INK} strokeWidth={lw} />
    <ellipse cx={x} cy={y} rx={r} ry={r * 0.36} fill={c} stroke={INK} strokeWidth={lw} />
    <ellipse cx={x} cy={y} rx={r * 0.62} ry={r * 0.21} fill="none" stroke={J.goldShade} strokeWidth={Math.max(2, lw * 0.7)} />
  </g>
);
/** Coin seen face-on (flying / spinning: squash = |cos| of spin). */
export const CoinFace: React.FC<G & {r?: number; spin?: number; lw?: number}> = ({x, y, r = 26, spin = 0, lw = 3}) => {
  const k = Math.max(0.12, Math.abs(Math.cos(spin)));
  return (
    <g transform={`translate(${x} ${y}) scale(${k} 1)`}>
      <circle r={r} fill={J.goldShade} stroke={INK} strokeWidth={lw / k} transform={`translate(${r * 0.12} 0)`} />
      <circle r={r} fill={J.gold} stroke={INK} strokeWidth={lw / k} />
      <circle r={r * 0.66} fill="none" stroke={J.goldShade} strokeWidth={(lw * 0.8) / k} />
      {k > 0.5 && <text y={r * 0.26} textAnchor="middle" fontFamily={TEXTF} fontWeight={800} fontSize={r * 0.7} fill={J.goldShade}>G</text>}
    </g>
  );
};
export const CoinStack: React.FC<G & {n: number; r?: number; lw?: number; grow?: number}> = ({x, y, n, r = 26, lw = 3, grow = 1}) => {
  const m = Math.max(0, Math.round(n * grow));
  return <g>{Array.from({length: m}).map((_, i) => <Coin key={i} x={x + Math.sin(i * 2.3) * 2} y={y - i * r * 0.2} r={r} lw={lw} />)}</g>;
};

/** Iron-banded money chest; open 0..1 lifts the lid, coins inside when `full` > 0. Origin = bottom centre. */
export const Chest: React.FC<G & {open?: number; full?: number; lw?: number; c?: string}> = ({x, y, s = 1, open = 0, full = 0, lw = 3, c = '#7a4a2a'}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const ang = -open * 105;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-110} y={-120} width={220} height={120} fill={c} {...st} />
      <rect x={40} y={-120} width={70} height={120} fill={shade(c, 0.28)} />
      {full > 0 && <path d={`M -104 -120 Q -60 ${-120 - 40 * full} 0 ${-120 - 46 * full} Q 60 ${-120 - 40 * full} 104 -120 Z`} fill={J.gold} {...st} />}
      {full > 0 && [[-60, -126], [-20, -140], [24, -136], [64, -126]].map(([cx, cy], i) => <ellipse key={i} cx={cx} cy={cy - 30 * full + 30} rx={18} ry={7} fill={J.goldShade} />)}
      {[-80, 80].map((bx) => <rect key={bx} x={bx - 10} y={-120} width={20} height={120} fill="#4a4448" {...st} strokeWidth={(lw * 0.7) / s} />)}
      <rect x={-110} y={-120} width={220} height={120} fill="none" {...st} />
      <rect x={-16} y={-96} width={32} height={30} fill={J.gold} {...st} strokeWidth={(lw * 0.7) / s} />
      <g transform={`translate(-110 -120) rotate(${ang} 0 0)`}>
        <path d="M 0 0 L 220 0 L 220 -40 Q 110 -80 0 -40 Z" fill={lite(c, 0.12)} {...st} />
        {[30, 190].map((bx) => <path key={bx} d={`M ${bx - 10} 0 L ${bx - 10} ${-40 - (bx === 30 ? 16 : 16)} L ${bx + 10} ${-40 - 16} L ${bx + 10} 0 Z`} fill="#4a4448" {...st} strokeWidth={(lw * 0.7) / s} />)}
      </g>
    </g>
  );
};

/** Goose-feather quill. Tip at (x, y); rot in degrees (0 = feather straight up-right). */
export const Quill: React.FC<G & {rot?: number; lw?: number}> = ({x, y, s = 1, rot = 0, lw = 3}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <path d="M 0 0 L 8 -26 L 14 -24 Z" fill={INK} />
    <path d="M 10 -24 Q 30 -120 96 -230 Q 70 -150 56 -80 Q 40 -40 14 -22 Z" fill="#f3eee4" stroke={INK} strokeWidth={lw / s} strokeLinejoin="round" />
    <path d="M 12 -24 Q 50 -110 96 -230" stroke={INK} strokeWidth={(lw * 0.8) / s} fill="none" />
    <path d="M 40 -90 L 60 -96 M 52 -126 L 72 -134 M 64 -160 L 82 -170" stroke="#c9bfae" strokeWidth={3 / s} />
  </g>
);

/** Candle in a brass holder, flat teardrop flame; layer 'lit' draws the flame + optional hard-edged light disc. */
export const Candle: React.FC<G & {t: number; h?: number; lw?: number; layer?: Layer; halo?: number; haloC?: string; seed?: number}> = ({
  x, y, s = 1, t, h = 120, lw = 3, layer = 'all', halo = 0, haloC = '#e9c88f', seed = 1,
}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const fl = 1 + wiggle(t, 0.9, 0.08, seed);
  const lean = wiggle(t, 0.5, 4, seed + 2);
  if (layer === 'lit') {
    return <g transform={`translate(${x} ${y}) scale(${s})`}>
      {halo > 0 && <circle cx={0} cy={-h - 30} r={halo} fill={haloC} />}
      <g transform={`translate(0 ${-h - 4}) rotate(${lean}) scale(${1 / fl} ${fl})`}>
        <path d="M 0 -62 Q 22 -24 16 -6 Q 8 8 0 8 Q -8 8 -16 -6 Q -22 -24 0 -62 Z" fill="#f6b23a" stroke={INK} strokeWidth={lw / s} />
        <path d="M 0 -40 Q 10 -16 7 -4 Q 0 4 -7 -4 Q -10 -16 0 -40 Z" fill="#fff1cf" />
      </g>
    </g>;
  }
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx={0} cy={-6} rx={52} ry={12} fill={J.gold} {...st} />
      <rect x={-12} y={-30} width={24} height={24} fill={J.goldShade} {...st} />
      <rect x={-20} y={-h} width={40} height={h - 30} fill="#f3eee4" {...st} />
      <rect x={6} y={-h} width={14} height={h - 30} fill="#d9d2c4" />
      <path d={`M -20 ${-h + 4} Q -24 ${-h + 30} -18 ${-h + 40}`} stroke="#f3eee4" strokeWidth={8} fill="none" strokeLinecap="round" />
      <rect x={-20} y={-h} width={40} height={h - 30} fill="none" {...st} />
      <path d={`M 0 ${-h} L 0 ${-h - 10}`} stroke={INK} strokeWidth={4 / s} />
    </g>
  );
};

/** Hanging oil lantern (harbour / alley). layer 'lit' = the glass panes. */
export const Lantern: React.FC<G & {t: number; lw?: number; layer?: Layer; seed?: number}> = ({x, y, s = 1, t, lw = 3, layer = 'all', seed = 1}) => {
  const sw = wiggle(t, 0.3, 3, seed);
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  return (
    <g transform={`translate(${x} ${y}) rotate(${sw}) scale(${s})`}>
      {layer === 'all' ? <>
        <path d="M 0 0 L 0 30" stroke={INK} strokeWidth={4 / s} />
        <path d="M -26 30 L 26 30 L 18 46 L -18 46 Z" fill="#3a3436" {...st} />
        <rect x={-20} y={46} width={40} height={56} fill="#f6cf6a" {...st} />
        <path d="M -24 102 L 24 102 L 16 116 L -16 116 Z" fill="#3a3436" {...st} />
      </> : <>
        <rect x={-20} y={46} width={40} height={56} fill="#f6cf6a" {...st} />
        <path d="M 0 46 L 0 102" stroke="#3a3436" strokeWidth={4 / s} />
      </>}
    </g>
  );
};

/** Ship's cannon on a wooden carriage, muzzle toward −x. recoil (units) slides the barrel back. Origin = ground centre. */
export const Cannon: React.FC<G & {recoil?: number; lw?: number; flip?: boolean; c?: string}> = ({x, y, s = 1, recoil = 0, lw = 3, flip = false, c = '#3f3a3c'}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <g transform={`translate(${recoil} 0)`}>
        <path d="M -150 -112 L 70 -132 Q 104 -128 104 -96 Q 104 -66 70 -64 L -150 -84 Z" fill={c} {...st} />
        <path d="M -150 -94 L 70 -88 Q 96 -86 100 -96 Q 104 -66 70 -64 L -150 -84 Z" fill={shade(c, 0.3)} />
        <rect x={-164} y={-118} width={22} height={38} rx={6} fill={c} {...st} />
        {[-80, 0].map((rx) => <rect key={rx} x={rx} y={-126} width={14} height={60} fill={lite(c, 0.18)} {...st} strokeWidth={(lw * 0.6) / s} />)}
        <circle cx={108} cy={-96} r={12} fill={c} {...st} />
      </g>
      <path d="M -60 -70 L 90 -70 L 110 -30 L -80 -30 Z" fill={J.wood} {...st} />
      <path d="M 20 -70 L 90 -70 L 110 -30 L 30 -30 Z" fill={J.woodShade} />
      {[-40, 70].map((wx) => <g key={wx}><circle cx={wx} cy={-26} r={26} fill={J.woodShade} {...st} /><circle cx={wx} cy={-26} r={8} fill="#4a4448" {...st} /></g>)}
    </g>
  );
};
/** Flat smoke burst from time `at`: puffs grow, drift by (dx, dy), fade. Hard-edged circles (no blur). */
export const Puff: React.FC<G & {t: number; at: number; dx?: number; dy?: number; dur?: number; c?: string; cs?: string; n?: number; seed?: number}> = ({
  x, y, s = 1, t, at, dx = -120, dy = -60, dur = 1.6, c = '#f1e6cf', cs = '#d9c7a8', n = 6, seed = 1,
}) => {
  if (t < at || t > at + dur) return null;
  const q = ae.out(t, at, at + dur * 0.8);
  const fade = 1 - ae.in(t, at + dur * 0.45, at + dur);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={fade}>
      {Array.from({length: n}).map((_, i) => {
        const a = (i / n) * Math.PI * 2 + seed;
        const r = (28 + rnd(seed + i) * 26) * (0.35 + q * 0.9);
        const px = dx * q * (0.6 + rnd(seed * 2 + i) * 0.6) + Math.cos(a) * 30 * q;
        const py = dy * q * (0.6 + rnd(seed * 3 + i) * 0.6) + Math.sin(a) * 22 * q;
        return <g key={i}><circle cx={px + 6} cy={py + 8} r={r} fill={cs} /><circle cx={px} cy={py} r={r} fill={c} /></g>;
      })}
    </g>
  );
};
/** Muzzle flash: flat star that opens and closes over 0.18 s (never one frame). */
export const Flash: React.FC<G & {t: number; at: number; flip?: boolean}> = ({x, y, s = 1, t, at, flip = false}) => {
  const k = t - at;
  if (k < 0 || k > 0.2) return null;
  const q = Math.sin((k / 0.2) * Math.PI);
  const pts = Array.from({length: 10}).map((_, i) => {
    const a = (i / 10) * Math.PI * 2;
    const r = (i % 2 ? 30 : 80) * q;
    return `${(Math.cos(a) * r * 1.4 - 40 * q).toFixed(1)},${(Math.sin(a) * r * 0.7).toFixed(1)}`;
  }).join(' ');
  return <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}><polygon points={pts} fill="#f6c45a" stroke={INK} strokeWidth={3} /></g>;
};
/** Water splash column (flat) rising and falling from `at`. */
export const Splash: React.FC<G & {t: number; at: number; h?: number}> = ({x, y, s = 1, t, at, h = 160}) => {
  const k = t - at;
  if (k < 0 || k > 1.2) return null;
  const up = Math.sin(Math.min(1, k / 1.1) * Math.PI);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={`M -40 0 Q -30 ${-h * up * 0.6} -10 ${-h * up} Q 0 ${-h * up * 1.08} 10 ${-h * up} Q 30 ${-h * up * 0.6} 40 0 Z`} fill="#e8f0ea" stroke={INK} strokeWidth={3} />
      <path d={`M -16 0 Q -6 ${-h * up * 0.5} 4 ${-h * up * 0.7} Q 12 ${-h * up * 0.4} 18 0 Z`} fill={J.seaLite} />
    </g>
  );
};

/** Coconut palm swaying. Origin = base. */
export const Palm: React.FC<G & {t: number; seed?: number; lw?: number; h?: number; lean?: number}> = ({x, y, s = 1, t, seed = 1, lw = 3, h = 420, lean = 30}) => {
  const sw = wiggle(t, 0.22, 2.4, seed);
  const top: V2 = [lean + sw * 3, -h];
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={`M -14 0 Q ${lean * 0.2 - 18} ${-h * 0.5} ${top[0] - 8} ${top[1]} L ${top[0] + 8} ${top[1]} Q ${lean * 0.2 + 14} ${-h * 0.5} 16 0 Z`} fill="#8c6a48" {...st} />
      {Array.from({length: 7}).map((_, i) => <path key={i} d={`M ${-8 + lean * 0.1 * (i / 7)} ${-i * h / 7 - 20} q 16 -6 30 0`} stroke={shade('#8c6a48', 0.3)} strokeWidth={4} fill="none" transform={`translate(${(lean * i) / 9} 0)`} />)}
      <g transform={`translate(${top[0]} ${top[1]}) rotate(${sw})`}>
        {[-150, -110, -70, -30, 10, 50, 100, 140].map((a, i) => {
          const r = 170 + rnd(seed + i) * 40;
          const ar = (a * Math.PI) / 180;
          const tip: V2 = [Math.cos(ar) * r, Math.sin(ar) * r * 0.6 + 60];
          const mid: V2 = [Math.cos(ar) * r * 0.5, Math.sin(ar) * r * 0.3 - 30];
          const c = i % 2 ? J.pine : J.pineShade;
          return <path key={i} d={`M 0 0 Q ${mid[0] - 20} ${mid[1] - 26} ${tip[0]} ${tip[1]} Q ${mid[0] + 10} ${mid[1] + 10} 0 0 Z`} fill={c} {...st} />;
        })}
        {[[-14, 14], [10, 18], [0, 30]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={14} fill="#6b5a2a" {...st} />)}
      </g>
    </g>
  );
};

/** Fort curtain wall with crenels and a pointed bastion at the left; gate arch. Origin = ground at the wall's left end. */
export const Fort: React.FC<G & {w: number; h: number; lw?: number; c?: string}> = ({x, y, s = 1, w, h, lw = 3, c = '#e8d6b4'}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const cs = shade(c, 0.28);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={`M -120 0 L -80 ${-h * 1.05} L 140 ${-h * 1.05} L 200 0 Z`} fill={c} {...st} />
      <path d={`M 40 ${-h * 1.05} L 140 ${-h * 1.05} L 200 0 L 70 0 Z`} fill={cs} />
      <rect x={200} y={-h} width={w - 200} height={h} fill={c} {...st} />
      {Array.from({length: Math.floor((w - 200) / 60)}).map((_, i) => <rect key={i} x={214 + i * 60} y={-h - 30} width={34} height={32} fill={c} {...st} />)}
      {Array.from({length: 4}).map((_, i) => <rect key={`b${i}`} x={-70 + i * 54} y={-h * 1.05 - 30} width={32} height={32} fill={c} {...st} />)}
      <path d={`M ${w * 0.6 - 60} 0 L ${w * 0.6 - 60} ${-h * 0.5} A 60 60 0 0 1 ${w * 0.6 + 60} ${-h * 0.5} L ${w * 0.6 + 60} 0 Z`} fill="#3a2a22" {...st} />
      {Array.from({length: 7}).map((_, i) => <path key={`g${i}`} d={`M ${w * 0.6 - 48 + i * 16} ${-h * 0.5 - (i === 3 ? 56 : 40)} L ${w * 0.6 - 48 + i * 16} 0`} stroke="#5a4a42" strokeWidth={5} />)}
      {[0.25, 0.42, 0.62].map((q, i) => <rect key={`r${i}`} x={-120 + 320 * q} y={-h * 0.62 - i * 6} width={22} height={12} fill="#3a2a22" />)}
      <rect x={200} y={-h * 0.16} width={w - 200} height={8} fill={cs} />
      <rect x={-130} y={-10} width={w + 140} height={12} fill={J.stoneShade} {...st} />
    </g>
  );
};

// ---------- spices ----------
/** Woven round tray (tampah) seen at 3/4. */
export const Tampah: React.FC<G & {r: number; lw?: number}> = ({x, y, r, lw = 3}) => (
  <g>
    <ellipse cx={x} cy={y + r * 0.08} rx={r} ry={r * 0.34} fill="#8e6330" stroke={INK} strokeWidth={lw} />
    <ellipse cx={x} cy={y} rx={r} ry={r * 0.32} fill="#c99a55" stroke={INK} strokeWidth={lw} />
    <ellipse cx={x} cy={y} rx={r * 0.86} ry={r * 0.26} fill="#d8ad66" />
    {Array.from({length: 7}).map((_, i) => <ellipse key={i} cx={x} cy={y} rx={r * (0.18 + i * 0.1)} ry={r * (0.055 + i * 0.03)} fill="none" stroke="#b5864a" strokeWidth={2.5} />)}
  </g>
);
/** Nutmeg fruit split open: seed + red mace. */
export const Pala: React.FC<G & {lw?: number; open?: boolean; rot?: number}> = ({x, y, s = 1, lw = 3, open = true, rot = 0}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <path d="M -44 0 Q -50 -50 0 -56 Q 50 -50 44 0 Q 30 30 0 32 Q -30 30 -44 0 Z" fill="#e6bd73" {...st} />
      <path d="M 14 -54 Q 50 -46 44 0 Q 30 30 4 32 Q 34 0 14 -54 Z" fill="#c99a55" />
      {open && <>
        <path d="M -18 -40 Q -26 -6 -12 22 L 14 22 Q 26 -6 16 -40 Z" fill="#5a3a24" {...st} />
        <path d="M -16 -34 Q -6 -14 -14 6 M -2 -40 Q 10 -16 0 20 M 12 -34 Q 2 -12 12 12 M -16 -6 Q 0 -2 14 -10" stroke="#c7352b" strokeWidth={6 / s} fill="none" strokeLinecap="round" />
      </>}
      <path d="M 0 -56 Q 4 -70 14 -76" stroke={J.woodShade} strokeWidth={5 / s} fill="none" strokeLinecap="round" />
      <path d="M -44 0 Q -50 -50 0 -56 Q 50 -50 44 0 Q 30 30 0 32 Q -30 30 -44 0 Z" fill="none" {...st} />
    </g>
  );
};
/** A single clove (stick + 4-petal head). */
export const Cengkih: React.FC<G & {rot?: number; lw?: number}> = ({x, y, s = 1, rot = 0, lw = 2.5}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <path d="M 0 0 L 0 -46" stroke={INK} strokeWidth={11} strokeLinecap="round" />
    <path d="M 0 0 L 0 -46" stroke="#6b3a24" strokeWidth={7} strokeLinecap="round" />
    {[-1, 1].map((d) => <path key={d} d={`M 0 -46 L ${d * 10} -58`} stroke="#6b3a24" strokeWidth={6} strokeLinecap="round" />)}
    <circle cx={0} cy={-60} r={8} fill="#8a4a2a" stroke={INK} strokeWidth={lw} />
  </g>
);
/** Pile of peppercorns (dome of small circles). */
export const Lada: React.FC<G & {w: number; n?: number; seed?: number}> = ({x, y, w, n = 60, seed = 1}) => {
  const pts = React.useMemo(() => Array.from({length: n}).map((_, i) => {
    const u = rnd(seed + i * 1.3) * 2 - 1;
    const hmax = Math.sqrt(Math.max(0, 1 - u * u)) * w * 0.32;
    return {x: u * w * 0.5, y: -rnd(seed + i * 2.9) * hmax, c: rnd(seed + i * 5.1)};
  }).sort((a, b) => a.y - b.y), [w, n, seed]);
  return <g transform={`translate(${x} ${y})`}>
    <path d={`M ${-w * 0.52} 0 Q 0 ${-w * 0.7} ${w * 0.52} 0 Z`} fill="#3a2a22" />
    {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={7} fill={p.c < 0.3 ? '#5a4030' : p.c < 0.6 ? '#2e2420' : '#46342a'} stroke={INK} strokeWidth={2} />)}
  </g>;
};

// ---------- documents ----------
/** Open ledger book (3/4 top view). children are drawn in page space: left page x∈[-w/2,0], right x∈[0,w/2], y∈[-h,0]. */
export const Ledger: React.FC<G & {w: number; h: number; lw?: number; cover?: string; children?: React.ReactNode; lines?: boolean}> = ({x, y, s = 1, w, h, lw = 3, cover = '#7c3a26', children, lines = true}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={`M ${-w / 2 - 18} 14 L ${-w / 2 - 10} ${-h - 10} L ${w / 2 + 10} ${-h - 10} L ${w / 2 + 18} 14 Z`} fill={cover} {...st} />
      <path d={`M ${-w / 2} 0 Q ${-w / 4} 10 0 0 L 0 ${-h} Q ${-w / 4} ${-h + 10} ${-w / 2} ${-h} Z`} fill={J.parchment} {...st} />
      <path d={`M 0 0 Q ${w / 4} 10 ${w / 2} 0 L ${w / 2} ${-h} Q ${w / 4} ${-h + 10} 0 ${-h} Z`} fill={lite(J.parchment, 0.12)} {...st} />
      <path d={`M -40 0 Q -20 6 0 0 L 0 ${-h} Q -20 ${-h + 6} -40 ${-h} Z`} fill={J.parchShade} />
      {lines && Array.from({length: Math.floor(h / 40)}).map((_, i) => <g key={i}>
        <path d={`M ${-w / 2 + 24} ${-h + 50 + i * 40} L -30 ${-h + 52 + i * 40}`} stroke={J.parchShade} strokeWidth={2.5} />
        <path d={`M 30 ${-h + 52 + i * 40} L ${w / 2 - 24} ${-h + 50 + i * 40}`} stroke={J.parchShade} strokeWidth={2.5} />
      </g>)}
      <path d={`M 0 0 L 0 ${-h}`} stroke={INK} strokeWidth={lw / s} />
      {children}
    </g>
  );
};
/** Wax seal (flat), press q 0..1 squashes it in. */
export const WaxSeal: React.FC<G & {r?: number; lw?: number; c?: string; label?: string}> = ({x, y, s = 1, r = 40, lw = 3, c = '#a8322a', label = 'VOC'}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d={spline(Array.from({length: 12}).map((_, i) => { const a = (i / 12) * Math.PI * 2; const rr = r * (1 + (i % 2 ? 0.1 : -0.04)); return [Math.cos(a) * rr, Math.sin(a) * rr] as V2; }), true) + ' Z'} fill={c} stroke={INK} strokeWidth={lw / s} />
    <circle r={r * 0.66} fill={shade(c, 0.2)} stroke={INK} strokeWidth={(lw * 0.7) / s} />
    <text y={r * 0.2} textAnchor="middle" fontFamily={TEXTF} fontWeight={800} fontSize={r * 0.55} fill={lite(c, 0.4)}>{label}</text>
  </g>
);

// ---------- maps ----------
const merc = (lat: number) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
export const WK = 26;
/** World map projection (Mercator), 26 px per degree, (100°E, 0°) at (540, 960). */
export const geoW = (lon: number, lat: number): V2 => [540 + (lon - 100) * WK, 960 - merc(lat) * WK];
type LL = [number, number];
const AFRICA: LL[] = [[-5.9, 35.8], [-9.8, 30.5], [-13.2, 27.6], [-16.5, 22.3], [-17.1, 20.9], [-16.9, 15.0], [-17.4, 14.7], [-16.7, 12.5], [-15.0, 10.8], [-13.3, 9.0], [-11.5, 6.9],
  [-7.5, 4.4], [-4.0, 5.2], [1.0, 6.0], [4.5, 6.3], [6.0, 4.3], [8.9, 4.0], [9.5, 2.0], [9.3, -0.5], [11.8, -4.0], [12.3, -6.0], [13.4, -9.0], [13.8, -12.0], [12.0, -17.0],
  [14.5, -22.9], [15.2, -27.0], [16.5, -28.6], [18.4, -33.9], [19.9, -34.8], [22.5, -34.0], [25.6, -34.0], [27.9, -33.0], [30.9, -30.0], [32.6, -27.0], [32.9, -25.9],
  [35.5, -24.0], [35.3, -22.0], [34.8, -20.0], [36.9, -17.8], [40.5, -15.0], [40.4, -11.0], [39.3, -8.0], [38.8, -6.0], [39.7, -4.0], [41.6, -1.6], [44.0, 1.5], [47.8, 4.6],
  [51.0, 10.4], [51.3, 11.9], [49.0, 11.3], [45.0, 10.5], [43.3, 11.9], [42.6, 15.0], [39.3, 15.9], [37.4, 18.8], [36.8, 22.0], [35.5, 23.9], [34.0, 26.6], [32.6, 29.9],
  [32.3, 31.3], [29.0, 30.9], [25.0, 31.6], [20.1, 32.1], [19.0, 30.3], [15.5, 31.5], [13.0, 32.9], [11.1, 33.3], [10.2, 36.7], [9.8, 37.3], [8.6, 36.9], [3.0, 36.8], [-1.0, 35.6]];
const MADAGASCAR: LL[] = [[49.3, -12.0], [50.5, -15.5], [49.9, -17.0], [48.0, -22.0], [47.0, -25.0], [45.2, -25.5], [43.6, -23.0], [44.0, -20.0], [44.4, -16.2], [46.5, -15.7], [48.0, -13.5]];
const EURASIA: LL[] = [
  // Atlantic Europe north to Denmark, Baltic, north edge, Pacific coast south
  [-5.6, 36.0], [-9.0, 37.0], [-8.8, 42.0], [-9.3, 43.0], [-8.0, 43.7], [-1.8, 43.4], [-1.2, 46.0], [-2.5, 47.3], [-4.7, 48.4], [-1.6, 48.7], [0.1, 49.5], [1.6, 50.2],
  [2.5, 51.1], [3.6, 51.4], [4.2, 52.0], [4.7, 52.9], [5.5, 53.3], [7.0, 53.5], [8.6, 53.9], [8.6, 55.5], [8.2, 57.0], [10.5, 57.7], [10.6, 56.0], [12.5, 55.6], [11.0, 54.0],
  [14.0, 54.0], [18.5, 54.6], [21.0, 56.0], [24.0, 57.5], [24.0, 59.4], [30.0, 60.0], [30.0, 72], [146, 72], [141.0, 52.0], [140.4, 48.0], [138.5, 47.0], [135.5, 43.9],
  [133.0, 42.8], [131.0, 42.6], [129.7, 41.0], [127.5, 39.8], [128.5, 38.5], [129.5, 36.8], [129.3, 35.2], [126.4, 34.4], [125.3, 37.7], [124.0, 39.8], [121.3, 39.0],
  [122.2, 40.4], [121.0, 40.8], [119.5, 39.9], [118.0, 39.0], [118.8, 37.4], [120.8, 37.8], [122.5, 37.0], [120.6, 36.3], [119.2, 34.6], [120.5, 33.3], [121.9, 31.7],
  [121.3, 30.7], [121.9, 29.9], [120.5, 27.2], [119.6, 25.6], [117.5, 23.9], [115.7, 22.8], [113.5, 22.2], [111.0, 21.5], [110.4, 20.3], [109.8, 21.4], [108.0, 21.5],
  [106.8, 20.7], [105.7, 19.0], [106.6, 17.4], [108.8, 15.4], [109.2, 13.4], [109.2, 11.8], [106.8, 10.4], [104.8, 8.6], [103.0, 11.0], [102.3, 12.2], [100.9, 13.4],
  [100.0, 13.3], [99.3, 10.8], [100.0, 9.2], [101.0, 6.9], [103.0, 5.5], [103.4, 4.0], [104.2, 1.4], [103.5, 1.3], [101.3, 2.7], [100.4, 3.9], [100.3, 6.5], [98.3, 8.3],
  [98.7, 10.0], [98.5, 13.0], [97.7, 16.5], [95.4, 15.7], [94.2, 16.0], [94.3, 18.0], [92.3, 20.7], [91.8, 22.3], [90.6, 22.5], [89.0, 21.7], [87.5, 21.7], [86.9, 20.8],
  [84.8, 19.2], [82.3, 16.6], [80.1, 15.5], [80.3, 13.5], [79.8, 11.5], [79.3, 10.3], [78.2, 8.9], [77.5, 8.1], [76.3, 9.5], [75.0, 12.5], [74.4, 14.0], [73.4, 16.0],
  [72.8, 19.0], [72.6, 22.3], [70.3, 21.0], [69.0, 22.3], [70.0, 22.4], [68.8, 23.0], [67.4, 24.0], [66.6, 25.4], [61.6, 25.2], [57.3, 25.7], [56.5, 27.2], [54.8, 26.5],
  [51.4, 27.9], [50.3, 29.3], [48.9, 30.4], [48.0, 29.5], [50.1, 26.6], [50.8, 24.8], [51.6, 24.2], [54.0, 24.1], [56.3, 26.2], [56.4, 24.9], [58.5, 23.6], [59.8, 22.5],
  [57.8, 19.0], [55.0, 17.5], [52.2, 15.6], [48.5, 14.0], [45.0, 12.8], [43.3, 12.7], [42.6, 16.5], [40.0, 20.0], [39.0, 22.0], [37.0, 25.5], [35.0, 28.0], [34.9, 29.5],
  [34.3, 27.8], [32.6, 29.9], [32.6, 31.1], [34.2, 31.3], [34.9, 32.5], [35.6, 33.8], [35.9, 35.0], [36.2, 36.6], [34.6, 36.8], [32.5, 36.1], [30.5, 36.4], [28.5, 36.6],
  [27.3, 37.0], [26.3, 39.0], [26.7, 40.4], [26.0, 40.8], [22.9, 40.5], [24.0, 38.2], [23.1, 38.0], [23.0, 36.5], [21.8, 36.8], [21.1, 38.3], [20.5, 39.5], [19.3, 40.4],
  [19.4, 41.8], [17.6, 43.0], [15.2, 44.2], [13.7, 45.6], [12.3, 45.4], [12.4, 44.2], [14.2, 42.5], [16.0, 41.9], [18.0, 40.7], [18.5, 40.1], [17.2, 40.5], [17.1, 39.0],
  [16.6, 38.4], [15.7, 38.0], [16.1, 38.9], [15.6, 40.1], [14.0, 40.8], [12.3, 41.7], [10.5, 42.9], [10.2, 43.9], [8.8, 44.4], [7.5, 43.8], [4.8, 43.4], [3.0, 43.3],
  [3.2, 41.9], [0.9, 41.0], [-0.3, 39.5], [0.2, 38.8], [-0.5, 38.3], [-2.0, 36.8], [-4.4, 36.7]];
const SCANDI: LL[] = [[30, 72], [30, 60.5], [25, 60.2], [22, 60.4], [21.4, 61.8], [21.2, 63.3], [24.5, 65.5], [22, 65.8], [19.5, 63.6], [17.5, 62.3], [17.3, 60.6], [18.9, 59.9],
  [18.5, 59.0], [16.5, 57.0], [16.0, 56.2], [14.3, 55.5], [12.9, 55.5], [12.6, 56.3], [11.7, 58.0], [11.0, 59.0], [10.5, 59.8], [8.0, 58.1], [6.0, 58.2], [5.2, 59.3],
  [5.0, 61.5], [7.0, 62.8], [10.5, 64.0], [13, 66.5], [16, 68.5], [20, 72]];
const BRITAIN: LL[] = [[-5.7, 50.1], [-3.0, 50.6], [0.0, 50.8], [1.4, 51.2], [1.7, 52.6], [0.3, 53.4], [-0.2, 54.2], [-1.6, 55.6], [-2.0, 57.0], [-1.8, 57.6], [-3.8, 57.6],
  [-5.0, 58.6], [-6.2, 56.5], [-5.0, 55.0], [-3.0, 54.0], [-3.0, 53.3], [-4.6, 53.3], [-4.0, 52.3], [-5.3, 51.8], [-3.0, 51.5], [-4.5, 51.2]];
const IRELAND: LL[] = [[-6.0, 52.2], [-6.2, 53.9], [-5.6, 54.6], [-7.3, 55.3], [-8.5, 54.5], [-10.0, 53.5], [-9.5, 52.0], [-10.2, 51.6], [-8.0, 51.6]];
const ISLANDS: Record<string, LL[]> = {
  srilanka: [[79.9, 9.8], [81.0, 8.5], [81.8, 7.3], [81.6, 6.2], [80.5, 5.9], [79.8, 7.0], [79.8, 8.5]],
  sumatra: [[95.3, 5.6], [97.5, 5.2], [98.7, 3.8], [100.4, 2.2], [101.4, 1.7], [103.0, 0.7], [103.8, -1.0], [104.6, -2.4], [106.0, -3.2], [105.8, -5.8], [104.6, -5.9],
    [102.3, -4.0], [101.0, -2.5], [100.3, -0.8], [99.1, 0.3], [98.7, 1.6], [97.6, 2.8], [96.3, 4.3]],
  jawa: [[105.2, -6.8], [106.0, -5.9], [107.0, -6.0], [108.3, -6.3], [110.4, -6.9], [111.0, -6.4], [112.6, -6.9], [114.4, -7.7], [114.4, -8.6], [112.0, -8.3], [110.0, -8.1],
    [108.0, -7.8], [106.4, -7.3]],
  bali: [[114.5, -8.1], [115.7, -8.4], [115.2, -8.8]],
  lombok: [[116.1, -8.4], [116.7, -8.3], [116.5, -8.9]],
  sumbawa: [[117.0, -8.4], [119.0, -8.3], [118.5, -8.8], [117.0, -9.0]],
  flores: [[119.8, -8.5], [123.0, -8.3], [122.5, -8.7], [120.0, -8.9]],
  timor: [[123.6, -10.3], [125.0, -9.0], [127.0, -8.4], [125.0, -9.6]],
  kalimantan: [[109.0, 1.5], [109.6, 2.1], [111.0, 1.7], [113.0, 3.2], [114.0, 4.6], [115.5, 5.3], [116.7, 6.9], [117.7, 6.0], [119.2, 5.3], [118.0, 4.5], [117.8, 2.0],
    [118.9, 1.0], [117.5, 0.0], [116.5, -2.0], [116.3, -3.8], [114.6, -4.1], [113.0, -3.2], [111.6, -3.2], [110.2, -2.9], [110.0, -1.3], [109.0, -0.5]],
  sulawesi: [[119.3, -5.5], [119.6, -3.5], [118.8, -2.7], [119.8, 0.0], [120.0, 0.7], [121.0, 1.3], [123.0, 1.0], [124.6, 1.5], [125.2, 1.6], [124.3, 0.5], [122.0, 0.5],
    [120.8, 0.0], [120.5, -1.0], [121.5, -1.0], [123.3, -0.9], [121.4, -1.9], [122.4, -3.3], [123.0, -4.6], [121.6, -4.8], [121.3, -3.6], [120.5, -2.8], [120.4, -5.5]],
  halmahera: [[127.6, 1.9], [128.6, 1.5], [128.0, 0.5], [128.8, -0.5], [127.9, -0.8], [127.5, 0.6]],
  seram: [[128.0, -3.0], [130.8, -3.4], [129.5, -3.6]],
  buru: [[126.0, -3.1], [127.2, -3.3], [126.5, -3.8]],
  papua: [[131.0, -1.0], [132.5, -0.4], [134.0, -0.9], [135.0, -3.3], [137.5, -1.5], [141.0, -2.6], [145.7, -4.8], [147.5, -6.1], [148.0, -8.0], [150.0, -10.3], [147.0, -10.0],
    [144.0, -7.8], [141.0, -9.1], [139.0, -8.1], [138.0, -8.4], [137.8, -5.3], [135.0, -4.4], [133.0, -4.0], [132.0, -2.8], [130.9, -2.0]],
  australia: [[113.0, -22.0], [114.0, -22.0], [116.7, -20.6], [121.0, -19.5], [122.3, -17.0], [125.0, -14.5], [128.0, -15.0], [130.0, -13.0], [132.5, -11.5], [136.0, -12.0],
    [136.0, -14.5], [135.5, -15.0], [140.0, -17.5], [141.5, -13.0], [142.5, -10.7], [143.5, -14.0], [145.3, -15.0], [146.3, -19.0], [149.0, -21.5], [153.0, -25.0],
    [153.5, -28.0], [152.0, -33.0], [150.0, -37.5], [146.0, -39.0], [140.0, -38.0], [137.5, -35.5], [135.0, -34.8], [131.0, -31.5], [124.0, -33.9], [118.0, -35.0],
    [115.0, -34.3], [115.6, -31.0], [114.0, -26.0]],
  luzon: [[120.0, 18.5], [122.3, 18.5], [122.0, 16.0], [124.0, 13.0], [121.5, 13.8], [120.6, 14.5], [120.0, 16.0]],
  visayas: [[122.0, 11.5], [125.0, 11.5], [124.5, 10.0], [122.5, 10.0]],
  mindanao: [[122.0, 7.0], [124.0, 8.5], [125.5, 9.5], [126.6, 7.5], [125.5, 5.6], [124.0, 6.5]],
  palawan: [[117.2, 8.4], [119.5, 11.4], [119.0, 10.4], [117.5, 8.5]],
  taiwan: [[120.1, 23.0], [121.5, 25.3], [121.9, 24.6], [120.8, 22.0]],
  hainan: [[108.6, 19.2], [110.5, 20.1], [111.0, 19.6], [109.6, 18.2]],
  kyushu: [[129.6, 33.3], [131.0, 33.9], [131.9, 33.0], [131.2, 31.3], [130.2, 31.2], [129.8, 32.7]],
  shikoku: [[132.5, 33.2], [134.7, 34.2], [134.2, 33.2], [133.0, 32.7]],
  honshu: [[130.9, 34.0], [132.0, 35.3], [133.5, 35.6], [135.8, 35.6], [136.8, 37.3], [138.5, 37.8], [140.0, 40.0], [140.0, 41.4], [141.5, 41.3], [141.9, 39.0], [141.0, 37.0],
    [140.8, 35.7], [139.8, 35.0], [138.8, 34.6], [137.0, 34.6], [136.8, 34.3], [135.1, 33.9], [135.1, 34.6], [133.3, 34.4], [132.0, 33.9]],
  hokkaido: [[140.0, 41.5], [141.0, 43.2], [141.7, 45.4], [143.3, 44.3], [145.5, 43.3], [143.5, 42.0], [141.0, 42.5]],
};
const BLACKSEA: LL[] = [[28.0, 41.3], [29.0, 41.2], [31.0, 41.1], [34.0, 42.0], [36.0, 41.6], [38.0, 40.9], [41.5, 41.5], [41.7, 42.6], [40.0, 43.4], [38.0, 44.5], [37.0, 45.3],
  [35.0, 45.0], [33.5, 44.5], [32.5, 45.4], [33.6, 46.0], [31.5, 46.6], [30.2, 45.8], [29.6, 45.2], [28.6, 44.0], [28.0, 43.0]];
const CASPIAN: LL[] = [[46.7, 44.7], [47.5, 43.0], [48.5, 41.8], [49.5, 40.2], [49.0, 38.5], [49.0, 37.5], [51.0, 36.8], [53.9, 37.0], [53.9, 38.5], [53.0, 40.0], [52.8, 41.5],
  [51.3, 43.0], [50.0, 44.6], [52.0, 45.0], [53.0, 46.8], [51.0, 47.0], [49.0, 46.4], [47.5, 45.5]];

const wpath = (pts: LL[]) => spline(pts.map(([lo, la]) => geoW(lo, la)), true) + ' Z';
const LANDS = [AFRICA, MADAGASCAR, EURASIA, SCANDI, BRITAIN, IRELAND, ...Object.values(ISLANDS)];
const MAPC = {sea: '#88aea3', shallow: '#a6c7b4', ripple: '#5f8a82', land: J.parchment, landS: J.parchShade, ink: J.parchInk};
/** Parchment world map (Europe/Africa → Japan). Static geometry memoised at module level. */
export const MapDunia: React.FC<{t: number; hi?: string[]; hiQ?: number; hiC?: string}> = ({t, hi = [], hiQ = 0, hiC = '#e9b98a'}) => {
  const d = React.useMemo(() => ({lands: LANDS.map(wpath), black: wpath(BLACKSEA), casp: wpath(CASPIAN), isl: ISLANDS}), []);
  const ripples = React.useMemo(() => Array.from({length: 140}).map((_, i) => {
    const lo = -20 + rnd(i * 2.1) * 170, la = -38 + rnd(i * 5.3) * 70;
    return {p: geoW(lo, la), ph: rnd(i) * 6.28};
  }), []);
  const st = {stroke: MAPC.ink, strokeWidth: 3.2, strokeLinejoin: 'round' as const};
  const hiPaths = hi.map((k) => wpath(ISLANDS[k] ?? []));
  return (
    <g>
      <rect x={-4000} y={-3000} width={12000} height={9000} fill={MAPC.sea} />
      {d.lands.map((p, i) => <path key={`c${i}`} d={p} fill="none" stroke={MAPC.shallow} strokeWidth={30} strokeLinejoin="round" />)}
      {ripples.map((r, i) => {
        const dx = Math.sin(t * 0.6 + r.ph) * 6;
        return <path key={i} d={`M ${r.p[0] - 18 + dx} ${r.p[1]} q 9 -7 18 0 q 9 7 18 0`} stroke={MAPC.ripple} strokeWidth={3} fill="none" strokeLinecap="round" />;
      })}
      {d.lands.map((p, i) => <path key={`s${i}`} d={p} fill={MAPC.landS} transform="translate(5 7)" />)}
      {d.lands.map((p, i) => <path key={`o${i}`} d={p} fill="none" {...st} strokeWidth={6.4} />)}
      {d.lands.map((p, i) => <path key={`l${i}`} d={p} fill={MAPC.land} />)}
      <path d={d.black} fill={MAPC.sea} {...st} />
      <path d={d.casp} fill={MAPC.sea} {...st} />
      {hiPaths.map((p, i) => <path key={`h${i}`} d={p} fill={hiC} opacity={hiQ} />)}
    </g>
  );
};
/** Parchment frame (screen space, follows the frame size) for map shots. */
export const MapFrame: React.FC = () => {
  const {W, H} = useFrame();
  return (
    <>
      <rect x={24} y={24} width={W - 48} height={H - 48} fill="none" stroke={J.parchInk} strokeWidth={6} />
      <rect x={40} y={40} width={W - 80} height={H - 80} fill="none" stroke={J.parchInk} strokeWidth={3} />
    </>
  );
};
/** Route line drawn on progressively (0..1) with a dashed sea-lane overlay. */
export const Route: React.FC<{pts: V2[]; q: number; c?: string; w?: number; gap?: string}> = ({pts, q, c = J.red, w = 9, gap = MAPC.sea}) => {
  const d = React.useMemo(() => spline(pts), [pts]);
  if (q <= 0.001) return null;
  return <>
    <path d={d} pathLength={1} strokeDasharray={`${q} 2`} stroke={c} strokeWidth={w} fill="none" strokeLinecap="round" />
    <path d={d} pathLength={1} strokeDasharray={`${q} 2`} stroke={gap} strokeWidth={w * 0.4} fill="none" strokeLinecap="round" opacity={0.0} />
  </>;
};
/** Point along a polyline (straight segments) at q 0..1 by length — for a ship riding a route. */
export const alongPts = (pts: V2[], q: number): {p: V2; ang: number} => {
  const L: number[] = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const target = clamp01(q) * L[L.length - 1];
  let i = 1;
  while (i < pts.length - 1 && L[i] < target) i++;
  const f = (target - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
  const a = pts[i - 1], b = pts[i];
  return {p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], ang: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI};
};

// Low Countries table map (detail scale)
const NK = 560;
export const geoNL = (lon: number, lat: number): V2 => [540 + (lon - 4.8) * NK * 0.62, 980 - (lat - 52.2) * NK];
const NL_LAND: LL[] = [[2.0, 51.0], [2.5, 51.1], [3.4, 51.37], [3.55, 51.45], [3.45, 51.55], [3.7, 51.62], [3.95, 51.75], [4.05, 51.98], [4.25, 52.15], [4.5, 52.45], [4.62, 52.7],
  [4.72, 52.95], [4.85, 52.92], [5.05, 52.65], [5.3, 52.72], [5.1, 52.5], [4.95, 52.42], [5.15, 52.35], [5.45, 52.3], [5.65, 52.38], [5.88, 52.52], [5.85, 52.8], [5.55, 52.85],
  [5.4, 53.05], [5.45, 53.22], [6.0, 53.4], [6.9, 53.38], [7.2, 53.25], [7.3, 53.55], [8.0, 53.65], [8.6, 53.7], [8.6, 50.4], [2.0, 50.4]];
const NL_WATER: LL[][] = [
  [[3.4, 51.39], [3.8, 51.38], [4.25, 51.37], [4.3, 51.43], [3.9, 51.44], [3.55, 51.47]], // Westerschelde
  [[3.72, 51.6], [4.0, 51.58], [4.2, 51.6], [4.0, 51.66], [3.8, 51.68]], // Oosterschelde
  [[4.05, 51.82], [4.4, 51.85], [4.6, 51.88], [4.4, 51.92], [4.1, 51.9]], // Maas mouth
];
const NL_ISL: LL[][] = [
  [[4.72, 53.0], [4.9, 53.18], [4.75, 53.1]], [[5.05, 53.28], [5.4, 53.4], [5.1, 53.33]], [[5.55, 53.43], [6.0, 53.48], [5.7, 53.46]],
];
export const MapNL: React.FC<{t: number}> = ({t}) => {
  const d = React.useMemo(() => ({
    land: spline(NL_LAND.map(([a, b]) => geoNL(a, b)), true) + ' Z',
    water: NL_WATER.map((w) => spline(w.map(([a, b]) => geoNL(a, b)), true) + ' Z'),
    isl: NL_ISL.map((w) => spline(w.map(([a, b]) => geoNL(a, b)), true) + ' Z'),
  }), []);
  const ripples = React.useMemo(() => Array.from({length: 30}).map((_, i) => ({p: geoNL(2.2 + rnd(i * 2.1) * 2.2, 52.0 + rnd(i * 5.3) * 1.6), ph: rnd(i) * 6.28})).filter((r) => r.p[0] < geoNL(4.2, 52)[0] + (r.p[1] < 900 ? 40 : -100)), []);
  const st = {stroke: MAPC.ink, strokeWidth: 3.6, strokeLinejoin: 'round' as const};
  return (
    <g>
      <rect x={-1000} y={-1000} width={3200} height={4000} fill={MAPC.sea} />
      <path d={d.land} fill="none" stroke={MAPC.shallow} strokeWidth={40} />
      {d.isl.map((p, i) => <path key={i} d={p} fill="none" stroke={MAPC.shallow} strokeWidth={30} />)}
      {ripples.map((r, i) => <path key={i} d={`M ${r.p[0] - 18 + Math.sin(t * 0.6 + r.ph) * 6} ${r.p[1]} q 9 -7 18 0 q 9 7 18 0`} stroke={MAPC.ripple} strokeWidth={3} fill="none" strokeLinecap="round" />)}
      <path d={d.land} fill={MAPC.landS} transform="translate(6 8)" />
      <path d={d.land} fill={MAPC.land} {...st} />
      {d.isl.map((p, i) => <path key={i} d={p} fill={MAPC.land} {...st} />)}
      {d.water.map((p, i) => <path key={i} d={p} fill={MAPC.sea} {...st} />)}
      {/* rivers */}
      <path d={spline([geoNL(4.45, 51.9), geoNL(5.2, 51.85), geoNL(6.0, 51.85), geoNL(6.6, 51.82)])} stroke="#6c968d" strokeWidth={6} fill="none" strokeLinecap="round" />
      <path d={spline([geoNL(4.9, 52.38), geoNL(5.5, 52.1), geoNL(6.1, 52.2), geoNL(6.7, 52.4)])} stroke="#6c968d" strokeWidth={5} fill="none" strokeLinecap="round" />
      <text x={geoNL(3.0, 52.7)[0]} y={geoNL(3.0, 52.7)[1]} textAnchor="middle" fontFamily={SERIF} fontSize={40} letterSpacing={6} fill="#3f6460">Laut Utara</text>
      <text x={geoNL(5.45, 52.62)[0]} y={geoNL(5.45, 52.62)[1]} textAnchor="middle" fontFamily={SERIF} fontSize={26} letterSpacing={3} fill="#3f6460">Zuiderzee</text>
    </g>
  );
};

/** Map place label: dot + serif name, pops with a spring at `at`. */
export const Place: React.FC<{p: V2; t: number; at: number; name: string; size?: number; dx?: number; dy?: number; anchor?: 'start' | 'end' | 'middle'; dot?: string; k?: number}> = ({
  p, t, at, name, size = 40, dx = 22, dy = -16, anchor = 'start', dot = J.red, k = 1,
}) => {
  const q = ae.spring(t, at, 1.3, 0.55);
  if (t < at) return null;
  const o = ae.out(t, at, at + 0.15);
  return (
    <g transform={`translate(${p[0]} ${p[1]}) scale(${k})`} opacity={o}>
      <g transform={`scale(${Math.min(1.15, q)})`}><rect x={-11} y={-11} width={22} height={22} transform="rotate(45)" fill={dot} stroke={J.ink} strokeWidth={4} /></g>
      <text x={dx} y={dy + (1 - Math.min(1, q)) * 14} textAnchor={anchor} fontFamily={SERIF} fontSize={size} fill={J.ink} stroke={J.parchment} strokeWidth={size * 0.16} paintOrder="stroke fill">{name}</text>
    </g>
  );
};

// ======================================================================= sets
const Lyr: React.FC<{cam: Cam; d: number; children: React.ReactNode}> = ({cam, d, children}) => <g transform={layer(cam, d)}>{children}</g>;

/** Hard-edged full moon (lit layer). */
export const FullMoon: React.FC<G & {r: number}> = ({x, y, r}) => (
  <g><circle cx={x} cy={y} r={r * 1.5} fill="#cfd3e6" opacity={0.0} /><circle cx={x} cy={y} r={r} fill="#fbf1d6" stroke={INK} strokeWidth={3} />
    <circle cx={x - r * 0.3} cy={y - r * 0.2} r={r * 0.2} fill="#ecdcb4" /><circle cx={x + r * 0.28} cy={y + r * 0.3} r={r * 0.14} fill="#ecdcb4" /></g>
);

// far skyline of a Dutch port: houses (seeded), church tower, windmill
// i 0–21 = the portrait row (x −260…1400); i −8…−1 and 22…29 extend it for landscape frames (v1.19)
const SKY_ROW = Array.from({length: 38}).map((_, k) => k - 8).map((i) => ({x: -260 + i * 78 + rnd(i * 3.3) * 20, w: 96 + rnd(i * 1.7) * 50, h: 170 + rnd(i * 5.1) * 120,
  f: 3 + Math.floor(rnd(i * 2.2) * 2), seed: i >= 0 ? i + 1 : 60 - i}));
/**
 * Dutch harbour at golden hour / dusk / night. Parallax layers; slots for ships (far/mid), quay people, foreground.
 * Night/dusk: everything is graded by a flat multiply tone, then the lit layer (moon, windows, lanterns, `lit` slot).
 */
export const HarbourNL: React.FC<{t: number; cam: Cam; mood?: MoodKey; sunX?: number; far?: React.ReactNode; mid?: React.ReactNode; quay?: React.ReactNode;
  fg?: React.ReactNode; lit?: React.ReactNode; crane?: boolean; lights?: number; water?: React.ReactNode; moon?: boolean}> = ({
  t, cam, mood = 'emas', sunX = 770, far, mid, quay, fg, lit, crane = true, lights = 0.55, water, moon = true,
}) => {
  const M = MOOD[mood];
  const night = mood === 'malam';
  return (
    <>
      <Lyr cam={cam} d={0}>
        <SkyBands edges={[250, 500, 700, 860]} colors={M.sky} />
        {!night && <Sun x={sunX} y={mood === 'senja' ? 960 : 905} r={mood === 'senja' ? 110 : 92} />}
      </Lyr>
      <Lyr cam={cam} d={0.06}>
        <Cloud x={180 + t * 7} y={560} w={420} seed={2} c={night ? '#d6dcf0' : J.cloud} cs={night ? '#b7bfdc' : J.cloudShade} />
        <Cloud x={880 + t * 5} y={420} w={300} s={0.9} seed={5} c={night ? '#d6dcf0' : J.cloud} cs={night ? '#b7bfdc' : J.cloudShade} />
        {!night && <Birds t={t} list={[[300, 760, 0.7], [360, 790, 0.55], [640, 640, 0.6], [690, 680, 0.45]]} seed={3} />}
      </Lyr>
      <Lyr cam={cam} d={0.16}>
        {SKY_ROW.map((h, i) => <GableHouse key={i} x={h.x} y={1004} s={0.62} w={h.w} h={h.h} floors={h.f} seed={h.seed} side={0} lw={3} />)}
        <ChurchTower x={250} y={1004} h={560} w={96} s={0.82} />
        <Windmill x={960} y={1004} s={0.5} t={t} />
        {!night && <Smoke x={600} y={850} t={t} seed={1} s={0.5} />}
        <rect x={-1600} y={998} width={4300} height={14} fill={J.stoneShade} />
      </Lyr>
      <Lyr cam={cam} d={0.42}>
        <Water x0={-600} x1={1700} y0={1008} y1={1480} t={t} sunX={night ? undefined : sunX} />
        <Water x0={-1600} x1={-598} y0={1008} y1={1480} t={t} seed={7} />
        <Water x0={1698} x1={2700} y0={1008} y1={1480} t={t} seed={9} />
        {water}
        {far}
      </Lyr>
      <Lyr cam={cam} d={0.62}>{mid}</Lyr>
      <Lyr cam={cam} d={0.9}>
        <rect x={-1500} y={1452} width={4100} height={700} fill={J.ochre} />
        {[1452, 1500, 1566, 1650, 1760, 1900].map((yy, i) => <rect key={i} x={-1500} y={yy} width={4100} height={i === 0 ? 30 : 6} fill={i === 0 ? lite(J.stone, 0.1) : J.ochreShade} />)}
        <rect x={-1500} y={1482} width={4100} height={8} fill={J.stoneDeep} />
        {Array.from({length: 42}).map((_, i) => <rect key={i} x={-1500 + i * 100 + (i % 2) * 30} y={1500} width={6} height={66} fill={J.ochreShade} />)}
        {crane && <Crane x={1000} y={1560} s={0.7} t={t} flip />}
        <Barrel x={70} y={1590} s={0.7} /><Barrel x={140} y={1600} s={0.66} c="#8a5a34" /><Barrel x={104} y={1520} s={0.6} side />
        <Crate x={820} y={1650} w={130} h={100} />
        <Sack x={740} y={1660} s={0.8} />
        {quay}
      </Lyr>
      <Lyr cam={cam} d={1.15}>
        <g transform="translate(90 1900)">
          <path d="M -60 0 L -52 -150 Q 0 -176 52 -150 L 60 0 Z" fill={J.stoneShade} stroke={INK} strokeWidth={4} />
          <ellipse cx={0} cy={-152} rx={54} ry={16} fill={J.stone} stroke={INK} strokeWidth={4} />
          {[0, 1, 2].map((i) => <ellipse key={i} cx={0} cy={-60 - i * 22} rx={66} ry={16} fill="none" stroke={INK} strokeWidth={14} />)}
          {[0, 1, 2].map((i) => <ellipse key={`r${i}`} cx={0} cy={-60 - i * 22} rx={66} ry={16} fill="none" stroke="#c9a46a" strokeWidth={8} />)}
        </g>
        <Barrel x={1010} y={1950} s={1.3} c="#8a5a34" />
        {fg}
      </Lyr>
      <Tone c={M.tone} />
      {M.tone && <>
        <Lyr cam={cam} d={0}>{night && moon && <FullMoon x={860} y={300} r={58} />}</Lyr>
        <Lyr cam={cam} d={0.16}>{SKY_ROW.map((h, i) => <GableHouse key={i} x={h.x} y={1004} s={0.62} w={h.w} h={h.h} floors={h.f} seed={h.seed} side={0} lw={3} layer="lit" lit={lights} litC={M.lit} />)}</Lyr>
        {lit}
      </>}
    </>
  );
};

/** VOC plaque (carved wooden shield with plain letters); crack 0..1 draws a split and drops a chip. */
export const Plaque: React.FC<G & {crack?: number; t?: number; lw?: number}> = ({x, y, s = 1, crack = 0, lw = 4}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const shield = 'M -130 -110 L 130 -110 L 130 10 Q 130 90 0 130 Q -130 90 -130 10 Z';
  const crackD = 'M 10 -110 L -4 -60 L 18 -30 L -10 10 L 12 44 L -6 84 L 4 128';
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={shield} fill={J.wood} {...st} transform="translate(0 0) scale(1.12)" />
      <path d={shield} fill="#2f4f7a" {...st} />
      <path d={'M 40 -110 L 130 -110 L 130 10 Q 130 90 0 130 Q 70 60 40 -110 Z'} fill={shade('#2f4f7a', 0.25)} />
      <path d={shield} fill="none" {...st} />
      <text x={0} y={36} textAnchor="middle" fontFamily={HEADF} fontSize={128} letterSpacing={4} fill={J.gold} stroke={INK} strokeWidth={4} paintOrder="stroke fill">VOC</text>
      <path d="M -150 -134 Q 0 -170 150 -134 L 150 -116 Q 0 -150 -150 -116 Z" fill={J.gold} {...st} />
      {crack > 0 && <>
        <path d={crackD} pathLength={1} strokeDasharray={`${crack} 1`} stroke={INK} strokeWidth={9 / s} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <path d={crackD} pathLength={1} strokeDasharray={`${crack} 1`} stroke={'#d9c7a8'} strokeWidth={3 / s} fill="none" strokeLinejoin="round" transform="translate(5 0)" />
      </>}
    </g>
  );
};
/** Brass chandelier hanging from y=0 at x; swing in degrees. */
export const Chandelier: React.FC<{x: number; y: number; swing?: number; lw?: number}> = ({x, y, swing = 0, lw = 4}) => (
  <g transform={`rotate(${swing} ${x} 0)`}>
    <path d={`M ${x} -100 L ${x} ${y}`} stroke={INK} strokeWidth={5} />
    <path d={`M ${x - 150} ${y + 60} Q ${x} ${y + 130} ${x + 150} ${y + 60}`} stroke={INK} strokeWidth={14 + lw} fill="none" strokeLinecap="round" />
    <path d={`M ${x - 150} ${y + 60} Q ${x} ${y + 130} ${x + 150} ${y + 60}`} stroke={J.gold} strokeWidth={14} fill="none" strokeLinecap="round" />
    <ellipse cx={x} cy={y + 40} rx={34} ry={46} fill={J.gold} stroke={INK} strokeWidth={lw} />
    <ellipse cx={x} cy={y + 96} rx={22} ry={16} fill={J.goldShade} stroke={INK} strokeWidth={lw} />
    {[-150, -75, 75, 150].map((dx) => <g key={dx}>
      <rect x={x + dx - 9} y={y + (Math.abs(dx) > 100 ? 4 : 38)} width={18} height={50} fill="#f3eee4" stroke={INK} strokeWidth={lw * 0.8} />
      <ellipse cx={x + dx} cy={y + (Math.abs(dx) > 100 ? 58 : 92)} rx={22} ry={7} fill={J.gold} stroke={INK} strokeWidth={lw * 0.8} />
    </g>)}
  </g>
);
/** Dutch table globe on a stand. */
export const Globe: React.FC<G & {t: number; lw?: number}> = ({x, y, s = 1, t, lw = 4}) => {
  const rot = (t * 14) % 360;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M -40 0 L 40 0 L 20 -50 L -20 -50 Z" fill={J.wood} stroke={INK} strokeWidth={lw} />
      <path d="M 0 -50 L 0 -80" stroke={J.woodShade} strokeWidth={14} />
      <circle cx={0} cy={-170} r={92} fill="#88aea3" stroke={INK} strokeWidth={lw} />
      <clipPath id="globeclip"><circle cx={0} cy={-170} r={92} /></clipPath>
      <g clipPath="url(#globeclip)">
        {[0, 1, 2].map((i) => {
          const ph = ((rot + i * 120) % 360) / 360;
          const gx = -150 + ph * 300;
          return <path key={i} d={`M ${gx} -230 Q ${gx + 40} -200 ${gx + 20} -160 Q ${gx - 10} -120 ${gx + 30} -100 L ${gx - 30} -110 Q ${gx - 50} -170 ${gx} -230 Z`} fill={J.parchment} stroke={INK} strokeWidth={3} />;
        })}
        <path d="M 30 -262 A 92 92 0 0 1 30 -78 L 100 -78 L 100 -262 Z" fill={shade('#88aea3', 0.2)} opacity={0.55} />
      </g>
      <circle cx={0} cy={-170} r={92} fill="none" stroke={INK} strokeWidth={lw} />
      <path d="M -104 -170 A 104 104 0 0 1 104 -170" stroke={INK} strokeWidth={14} fill="none" />
      <path d="M -104 -170 A 104 104 0 0 1 104 -170" stroke={J.gold} strokeWidth={8} fill="none" />
    </g>
  );
};

/** Leaded window (arched) showing a slice of sky; lattice of diamonds. */
const LeadWindow: React.FC<{x: number; y: number; w: number; h: number; sky: string[]; id: string}> = ({x, y, w, h, sky, id}) => {
  const d = `M ${x} ${y + h} L ${x} ${y + w / 2} A ${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2} L ${x + w} ${y + h} Z`;
  return (
    <g>
      <path d={d} fill={J.stoneShade} stroke={INK} strokeWidth={4} transform={`translate(${x + w / 2} ${y + h}) scale(1.12 1.04) translate(${-x - w / 2} ${-y - h})`} />
      <clipPath id={id}><path d={d} /></clipPath>
      <g clipPath={`url(#${id})`}>
        {sky.map((c, i) => <rect key={i} x={x} y={y + (h * i) / sky.length} width={w} height={h / sky.length + 1} fill={c} />)}
        {Array.from({length: 14}).map((_, i) => <path key={i} d={`M ${x - h + i * 50} ${y + h} L ${x + i * 50} ${y}`} stroke="#5a4c44" strokeWidth={3} />)}
        {Array.from({length: 14}).map((_, i) => <path key={`b${i}`} d={`M ${x + w + h - i * 50} ${y + h} L ${x + w - i * 50} ${y}`} stroke="#5a4c44" strokeWidth={3} />)}
      </g>
      <path d={d} fill="none" stroke={INK} strokeWidth={4} />
      <path d={`M ${x + w / 2} ${y} L ${x + w / 2} ${y + h} M ${x} ${y + h * 0.55} L ${x + w} ${y + h * 0.55}`} stroke={J.woodShade} strokeWidth={12} />
      <rect x={x - 16} y={y + h} width={w + 32} height={26} fill={J.stone} stroke={INK} strokeWidth={4} />
    </g>
  );
};

/** Company council room ("kamer"): leaded windows, panelling, VOC plaque, chandelier, long green table, marble floor. */
export const CouncilRoom: React.FC<{t: number; cam: Cam; mood?: MoodKey; people?: React.ReactNode; onTable?: React.ReactNode; crack?: number; swing?: number; fg?: React.ReactNode;
  plaque?: boolean; lit?: React.ReactNode}> = ({t, cam, mood = 'emas', people, onTable, crack = 0, swing = 0, fg, plaque = true, lit}) => {
  const M = MOOD[mood];
  const wall = '#e1b985', panel = J.wood;
  return (
    <>
      <Lyr cam={cam} d={0.3}>
        <rect x={-1500} y={-400} width={4100} height={2600} fill={wall} />
        {/* hard sun patches from the windows */}
        <path d="M 360 300 L 520 330 L 600 1080 L 430 1060 Z" fill={lite(wall, 0.22)} />
        <path d="M 960 300 L 1100 330 L 1180 1080 L 1030 1060 Z" fill={lite(wall, 0.22)} />
        <LeadWindow x={60} y={250} w={250} h={790} sky={M.sky} id="crw1" />
        <LeadWindow x={770} y={250} w={250} h={790} sky={M.sky} id="crw2" />
        {/* panelling */}
        <rect x={-1500} y={1060} width={4100} height={400} fill={panel} stroke={INK} strokeWidth={4} />
        {Array.from({length: 24}).map((_, i) => <rect key={i} x={-1440 + i * 170} y={1100} width={130} height={300} fill={J.woodLite} stroke={INK} strokeWidth={4} />)}
        <rect x={-1500} y={1050} width={4100} height={22} fill={J.woodShade} stroke={INK} strokeWidth={4} />
        {plaque && <Plaque x={540} y={720} s={0.95} crack={crack} />}
        {/* framed map painting under the plaque */}
        <rect x={390} y={880} width={300} height={150} fill={J.woodShade} stroke={INK} strokeWidth={4} />
        <rect x={404} y={894} width={272} height={122} fill={J.parchment} />
        <path d="M 420 980 Q 470 920 530 960 Q 590 1000 650 930 L 660 1000 L 420 1000 Z" fill={J.parchShade} />
        <path d="M 470 1000 Q 520 930 560 960" stroke={J.red} strokeWidth={4} fill="none" strokeDasharray="10 8" />
      </Lyr>
      <Lyr cam={cam} d={0.42}><Chandelier x={540} y={300} swing={swing + wiggle(t, 0.18, 0.8, 3)} /></Lyr>
      <Lyr cam={cam} d={0.62}>
        {/* marble floor */}
        <rect x={-1700} y={1540} width={4500} height={800} fill="#efe4cc" />
        {Array.from({length: 4}).map((_, r) => Array.from({length: 32}).map((__, c) => (r + c) % 2 ? null :
          <path key={`${r}-${c}`} d={`M ${-1620 + c * 140 + (r % 2) * 70} ${1540 + r * 110} l 70 55 l -70 55 l -70 -55 Z`} fill="#3a3436" />))}
        {people}
      </Lyr>
      <Lyr cam={cam} d={0.78}>
        {/* the long table: green cloth with a front skirt (hides legs) */}
        <rect x={-900} y={1236} width={2880} height={30} fill={'#4f7d5a'} stroke={INK} strokeWidth={4} />
        <path d="M -900 1266 L 1980 1266 L 1980 1580 L -900 1580 Z" fill="#3f6a4a" stroke={INK} strokeWidth={4} />
        <path d="M -900 1266 L 1980 1266 L 1980 1300 L -900 1300 Z" fill={shade('#3f6a4a', 0.25)} />
        {Array.from({length: 58}).map((_, i) => <path key={i} d={`M ${-880 + i * 50} 1580 L ${-880 + i * 50 + 6} 1600`} stroke={J.gold} strokeWidth={6} />)}
        <rect x={-900} y={1572} width={2880} height={12} fill={J.gold} stroke={INK} strokeWidth={3} />
        {onTable}
      </Lyr>
      {fg && <Lyr cam={cam} d={1.12}>{fg}</Lyr>}
      <Tone c={M.tone} />
      {lit}
    </>
  );
};

/** Night office: plaster wall, shelves of ledgers, window with moonlit harbour. Desk / people go in the slots. */
const LEDGERS = Array.from({length: 18}).map((_, i) => ({w: 34 + rnd(i * 2.3) * 20, h: 120 + rnd(i * 3.1) * 50, c: ['#7c3a26', '#4f6070', '#6b4a32', '#3f6a4a', '#8c5b35'][i % 5]}));
export const Office: React.FC<{t: number; cam: Cam; mood?: MoodKey; back?: React.ReactNode; mid?: React.ReactNode; desk?: React.ReactNode; fg?: React.ReactNode; lit?: React.ReactNode;
  winX?: number}> = ({t, cam, mood = 'malam', back, mid, desk, fg, lit, winX = 640}) => {
  const M = MOOD[mood];
  return (
    <>
      <Lyr cam={cam} d={0.3}>
        <rect x={-1500} y={-400} width={4100} height={2600} fill="#cfa57a" />
        <rect x={-1500} y={1150} width={4100} height={900} fill={J.wood} />
        <rect x={-1500} y={1140} width={4100} height={20} fill={J.woodShade} stroke={INK} strokeWidth={4} />
        {/* window with harbour + moon */}
        <g>
          <rect x={winX - 20} y={300} width={360} height={560} fill={J.stoneShade} stroke={INK} strokeWidth={4} />
          <clipPath id="offw"><rect x={winX} y={320} width={320} height={520} /></clipPath>
          <g clipPath="url(#offw)">
            <SkyBands edges={[460, 560, 640, 700]} colors={M.sky} x0={winX} w={340} />
            {Array.from({length: 6}).map((_, i) => <GableHouse key={i} x={winX + 20 + i * 62} y={760} s={0.42} w={110} h={200 + (i % 3) * 40} floors={3} seed={i + 4} side={0} />)}
            <rect x={winX} y={756} width={340} height={100} fill={J.sea} />
            <Indiaman x={winX + 200} y={800} s={0.22} t={t} seed={4} sails="furled" flag="none" />
          </g>
          <path d={`M ${winX + 160} 320 L ${winX + 160} 840 M ${winX} 580 L ${winX + 320} 580`} stroke={J.woodShade} strokeWidth={14} />
          <rect x={winX - 36} y={850} width={392} height={26} fill={J.stone} stroke={INK} strokeWidth={4} />
        </g>
        {/* shelves */}
        {[360, 620, 880].map((sy, k) => <g key={sy}>
          {LEDGERS.slice(k * 6, k * 6 + 6).reduce<{x: number; n: React.ReactNode[]}>((acc, b, i) => {
            acc.n.push(<g key={i}><rect x={acc.x} y={sy - b.h} width={b.w} height={b.h} fill={b.c} stroke={INK} strokeWidth={3} />
              <rect x={acc.x + 6} y={sy - b.h + 20} width={b.w - 12} height={10} fill={J.gold} /></g>);
            acc.x += b.w + 4; return acc;
          }, {x: 40, n: []}).n}
          <rect x={20} y={sy} width={400} height={20} fill={J.wood} stroke={INK} strokeWidth={4} />
        </g>)}
        {back}
      </Lyr>
      <Lyr cam={cam} d={0.6}>{mid}</Lyr>
      <Lyr cam={cam} d={0.8}>{desk}</Lyr>
      {fg && <Lyr cam={cam} d={1.1}>{fg}</Lyr>}
      <Tone c={M.tone} />
      {M.tone && mood === 'malam' && <Lyr cam={cam} d={0.3}><FullMoon x={winX + 250} y={420} r={34} /></Lyr>}
      {lit}
    </>
  );
};

/** Label tag with a leader line from an item: flat ink band, cream condensed caps. Pops at `at`. */
export const Tag: React.FC<{t: number; at: number; from: V2; to: V2; text: string; size?: number; bg?: string; fg?: string; out?: number}> = ({
  t, at, from, to, text, size = 46, bg = J.ink, fg = J.cream, out,
}) => {
  if (t < at) return null;
  const qo = out === undefined ? 0 : ae.in(t, out, out + 0.3);
  if (qo >= 1) return null;
  const ql = ae.out(t, at, at + 0.35);
  const qb = ae.spring(t, at + 0.12, 1.4, 0.55);
  const end: V2 = [from[0] + (to[0] - from[0]) * ql, from[1] + (to[1] - from[1]) * ql];
  const w = text.length * size * 0.5 + size * 0.9;
  return (
    <g opacity={1 - qo}>
      <circle cx={from[0]} cy={from[1]} r={9} fill={J.cream} stroke={INK} strokeWidth={4} />
      <path d={`M ${from[0]} ${from[1]} L ${end[0]} ${end[1]}`} stroke={INK} strokeWidth={5} strokeLinecap="round" />
      {t > at + 0.12 && <g transform={`translate(${to[0]} ${to[1]}) scale(${Math.min(1.12, qb)})`}>
        <rect x={-w / 2 + 6} y={-size * 0.72 + 6} width={w} height={size * 1.3} fill={INK} />
        <rect x={-w / 2} y={-size * 0.72} width={w} height={size * 1.3} fill={bg} stroke={INK} strokeWidth={4} />
        <text x={0} y={size * 0.3} textAnchor="middle" fontFamily={TEXTF} fontWeight={800} fontSize={size} letterSpacing={size * 0.08} fill={fg}>{text}</text>
      </g>}
    </g>
  );
};

/** Charter document (parchment) with heading, ruled text, ribbon + wax seal; tear 0..1 splits it along a jagged line. */
const TEAR: V2[] = Array.from({length: 15}).map((_, i) => [(i % 2 ? 16 : -12) + rnd(i * 4.1) * 14, -440 + i * (880 / 14)] as V2);
export const Charter: React.FC<G & {tear?: number; lw?: number; title?: string; seal?: boolean}> = ({x, y, s = 1, tear = 0, lw = 4, title = 'OCTROOI', seal = true}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const W2 = 330, H2 = 440;
  const body = (
    <>
      <rect x={-W2} y={-H2} width={W2 * 2} height={H2 * 2} fill={J.parchment} />
      <rect x={W2 - 70} y={-H2} width={70} height={H2 * 2} fill={J.parchShade} />
      <rect x={-W2 + 26} y={-H2 + 26} width={W2 * 2 - 52} height={H2 * 2 - 52} fill="none" stroke={J.parchInk} strokeWidth={3} />
      <text x={0} y={-H2 + 130} textAnchor="middle" fontFamily={SERIF} fontSize={92} fill={J.ink}>{title}</text>
      <path d={`M -150 ${-H2 + 160} L 150 ${-H2 + 160}`} stroke={J.parchInk} strokeWidth={3} />
      {Array.from({length: 13}).map((_, i) => <path key={i} d={`M ${-W2 + 70} ${-H2 + 220 + i * 40} L ${W2 - 70 - (i % 4 === 3 ? 160 : 0)} ${-H2 + 220 + i * 40}`} stroke={J.parchDeep} strokeWidth={5} strokeLinecap="round" strokeDasharray={i % 2 ? '60 14 90 14' : '110 14 40 14'} />)}
      <path d={`M ${W2 - 280} ${H2 - 110} q 30 -40 60 0 t 60 0 t 50 -10`} stroke={J.ink} strokeWidth={4} fill="none" />
    </>
  );
  const edgeL = `M ${-W2} ${-H2} L ${TEAR[0][0]} ${-H2} ${TEAR.map((p) => `L ${p[0]} ${p[1]}`).join(' ')} L ${TEAR[TEAR.length - 1][0]} ${H2} L ${-W2} ${H2} Z`;
  const edgeR = `M ${W2} ${-H2} L ${TEAR[0][0]} ${-H2} ${TEAR.map((p) => `L ${p[0]} ${p[1]}`).join(' ')} L ${TEAR[TEAR.length - 1][0]} ${H2} L ${W2} ${H2} Z`;
  const q = clamp01(tear);
  const half = (d: string, side: -1 | 1, id: string) => (
    <g transform={`translate(${side * q * 120} ${q * 40}) rotate(${side * q * 7})`}>
      <clipPath id={id}><path d={d} /></clipPath>
      <path d={d} fill={J.parchShade} transform="translate(8 10)" />
      <g clipPath={`url(#${id})`}>{body}</g>
      <path d={d} fill="none" {...st} />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {q <= 0.001 ? <>
        <rect x={-W2 + 8} y={-H2 + 10} width={W2 * 2} height={H2 * 2} fill={J.parchShade} />
        {body}
        <rect x={-W2} y={-H2} width={W2 * 2} height={H2 * 2} fill="none" {...st} />
      </> : <>{half(edgeL, -1, 'chL')}{half(edgeR, 1, 'chR')}</>}
      {seal && q <= 0.001 && <>
        <path d={`M -60 ${H2 - 40} L -90 ${H2 + 80} L -60 ${H2 + 60} L -40 ${H2 + 90} L -30 ${H2 - 30} Z`} fill={J.red} {...st} />
        <WaxSeal x={-60} y={H2 - 50} r={48} />
      </>}
    </g>
  );
};

/** Wooden hand stamp + its red imprint. press: 0 = up/out of frame, 1 = down; mark 0..1 = imprint visible. */
export const InkStamp: React.FC<G & {text: string; press: number; mark: number; rot?: number; lw?: number}> = ({x, y, s = 1, text, press, mark, rot = -8, lw = 4}) => {
  const st = {stroke: INK, strokeWidth: lw / s, strokeLinejoin: 'round' as const};
  const w = text.length * 52 + 60;
  const lift = (1 - press) * 900;
  const sq = mark > 0 ? 1 + Math.exp(-mark * 6) * 0.08 : 1;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      {mark > 0 && <g transform={`scale(${sq} ${2 - sq})`} opacity={Math.min(1, mark * 3)}>
        <rect x={-w / 2} y={-62} width={w} height={124} fill="none" stroke={J.red} strokeWidth={12} />
        <rect x={-w / 2 + 16} y={-46} width={w - 32} height={92} fill="none" stroke={J.red} strokeWidth={4} />
        <text x={0} y={30} textAnchor="middle" fontFamily={HEADF} fontSize={96} letterSpacing={6} fill={J.red}>{text}</text>
      </g>}
      {press > 0.001 && <g transform={`translate(0 ${-lift})`}>
        <rect x={-w / 2 - 10} y={-110} width={w + 20} height={48} fill={J.wood} {...st} />
        <rect x={-w / 2 - 10} y={-70} width={w + 20} height={14} fill="#7e2c28" {...st} />
        <path d="M -40 -110 L -30 -200 L 30 -200 L 40 -110 Z" fill={J.woodLite} {...st} />
        <ellipse cx={0} cy={-230} rx={70} ry={44} fill={J.wood} {...st} />
      </g>}
    </g>
  );
};
