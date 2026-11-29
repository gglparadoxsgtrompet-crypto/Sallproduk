import React from 'react';
import {rnd} from '../shared';
import {ae, lerp, wiggle} from '../motion';
import {BNK, cl, closed, ellD, HAND, HEAD, Ink, open, Part, Pt, ReachArm, renderParts, seg, shade, Sketch, SKIN, TEXT, WipeClip} from './kit';

// BATIN (src/styles/batin) — set pieces + props for the psychology-drawing explainer, all on the kit's grammar:
// ink lines DRAW ON, then a hard-edged diagonal wipe lays flat colour. Everything is a pure function of time and
// takes `draw` / `fill` progress, so a scene can stage it on any word. Reusable across episodes:
//   rooms:   WallBlob, bedBackParts/bedFrontParts + Blanket, nightstandParts, Lamp, nightWindowParts, WallClock, Moon/Stars
//   café:    cafeWindowParts, HangLamp, cafeTableParts, chairParts, CheckerFloor, SignBoard
//   ideas:   Bubble (thought bubble that can move/shrink/drift), Laptop, Checklist, order icons, Zzz, RedX
//   science: TaskCard (puzzle/beads/drawing/tower/maze/sum, can be cut mid-way), BarChart, PaperMini, Balance, Weight
//   writing: StickyPad (lines that write on), PenArm (a big hand writing), SourceLine
//   mascot:  BrainBuddy (castable brain character, BrainLook + OTAK_CAST), Invoice (TAGIHAN + DICATAT stamp), RubberStamp

export const rectD = (x: number, y: number, w: number, h: number) => `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
export const rrD = (x: number, y: number, w: number, h: number, r: number) =>
  `M ${x + r} ${y} L ${x + w - r} ${y} Q ${x + w} ${y} ${x + w} ${y + r} L ${x + w} ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} L ${x + r} ${y + h} Q ${x} ${y + h} ${x} ${y + h - r} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;
export const NOTE_YELLOW = '#F4D97F';
export const NIGHT = '#2C3653';

/** Rotate a point about the origin by deg. */
export const rot = (p: Pt, deg: number): Pt => {
  const r = (deg * Math.PI) / 180;
  return [p[0] * Math.cos(r) - p[1] * Math.sin(r), p[0] * Math.sin(r) + p[1] * Math.cos(r)];
};

// =====================================================================================================
// ROOM
// =====================================================================================================
/** A big flat wash area (hard-edged blob, no outline) that wipes in — the "colour version" behind a scene. */
export const WallBlob: React.FC<{uid: string; x: number; y: number; w: number; h: number; color: string; q: number; seed?: number; slope?: number}> = ({uid, x, y, w, h, color, q, seed = 1, slope = 0.3}) => {
  if (q <= 0) return null;
  const pts: Pt[] = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    // superellipse → a rounded-rectangle-ish wash with soft irregular edges
    const c = Math.cos(a), s = Math.sin(a);
    const e = 0.32;
    const px = Math.sign(c) * Math.pow(Math.abs(c), e), py = Math.sign(s) * Math.pow(Math.abs(s), e);
    const j = 1 + (rnd(seed * 9.1 + i) - 0.5) * 0.05;
    pts.push([x + (px * w * j) / 2, y + (py * h * j) / 2]);
  }
  const d = closed(pts);
  return (
    <g>
      <defs><WipeClip id={`${uid}-bw`} q={q} x0={x - w / 2} x1={x + w / 2} y0={y - h / 2} y1={y + h / 2} slope={slope} /></defs>
      <path d={d} fill={color} clipPath={q >= 1 ? undefined : `url(#${uid}-bw)`} />
    </g>
  );
};

/** Bed, back layer (headboard on the left, mattress, pillow). Origin = floor under the bed's centre. */
export const bedBackParts = (w = 680, top = 210, sheet: string = BNK.white, wood = '#B07F55'): Part[] => [
  {k: 'head', ord: 0, fill: wood, shade: true, d: rrD(-w / 2 - 34, -top - 250, 60, top + 250, 16), lines: [`M ${-w / 2 - 22} ${-top - 200} L ${-w / 2 + 14} ${-top - 200}`]},
  {k: 'mat', ord: 1, fill: sheet, shade: true, d: rrD(-w / 2 + 10, -top, w - 10, 70, 18)},
  {k: 'pillow', ord: 1.5, fill: '#E8EEF3', shade: true, d: `M ${-w / 2 + 34} ${-top - 2} C ${-w / 2 + 26} ${-top - 74} ${-w / 2 + 196} ${-top - 84} ${-w / 2 + 206} ${-top - 8} C ${-w / 2 + 170} ${-top + 8} ${-w / 2 + 70} ${-top + 8} ${-w / 2 + 34} ${-top - 2} Z`,
    lines: [`M ${-w / 2 + 70} ${-top - 46} q 30 -10 60 -4`]},
];
/** Bed, front layer (frame + footboard + legs): drawn OVER the sleeper so legs of a sitting rig hide behind it. */
export const bedFrontParts = (w = 680, top = 210, wood = '#B07F55'): Part[] => [
  {k: 'frame', ord: 0, fill: wood, shade: true, d: rectD(-w / 2 - 4, -top + 62, w + 8, 74), lines: [`M ${-w / 2 + 20} ${-top + 100} L ${w / 2 - 20} ${-top + 100}`], lineW: 2.6},
  {k: 'foot', ord: 0.5, fill: wood, shade: true, d: rrD(w / 2 - 22, -top - 110, 52, top + 110, 14)},
  {k: 'legL', ord: 1, fill: shade(wood, 0.8), d: rectD(-w / 2 + 6, -top + 136, 26, top - 136)},
  {k: 'legR', ord: 1, fill: shade(wood, 0.8), d: rectD(w / 2 - 40, -top + 136, 26, top - 136)},
];
/** The blanket, morphing between "tucked up to the chest" (lying, q=0) and "over the lap" (sitting, q=1). World coords. */
export const Blanket: React.FC<{uid: string; x0: number; x1: number; top: number; hipX: number; q: number; draw: number; fill: number; color?: string; t: number}> = ({uid, x0, x1, top, hipX, q, draw, fill, color = BNK.teal, t}) => {
  if (draw <= 0) return null;
  const br = wiggle(t, 0.3, 3, 4); // breathing rise of the cover
  const lie: Pt[] = [[hipX - 150, top - 56 + br], [hipX - 40, top - 66 + br], [hipX + 80, top - 58], [hipX + 200, top - 52], [x1 - 40, top - 46], [x1 + 6, top - 20], [x1 + 8, top + 64], [hipX - 160, top + 70], [hipX - 176, top + 8]];
  const sit: Pt[] = [[hipX + 6, top - 20], [hipX + 60, top - 40], [hipX + 150, top - 74], [hipX + 230, top - 56], [x1 - 40, top - 44], [x1 + 6, top - 20], [x1 + 8, top + 64], [hipX - 40, top + 70], [hipX - 30, top + 10]];
  const pts = lie.map((p, i) => [lerp(p[0], sit[i][0], q), lerp(p[1], sit[i][1], q)] as Pt);
  const d = closed(pts);
  const fold = open([[lerp(hipX - 140, hipX + 20, q), lerp(top - 30, top - 6, q)], [lerp(hipX - 20, hipX + 120, q), lerp(top - 34, top - 30, q)], [lerp(hipX + 120, hipX + 220, q), lerp(top - 28, top - 26, q)]]);
  const parts: Part[] = [
    {k: 'bl', ord: 0, fill: color, shade: true, d, lines: [fold, open([[x1 - 150, top - 30], [x1 - 110, top + 50]])],
      extra: <g>{[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M ${hipX - 120 + i * 90} ${top + 20} l 14 0 l 0 14 l -14 0 Z`} fill={shade(color, 1.25)} />)}</g>},
  ];
  const {defs, body} = renderParts(parts, {uid, draw, fill, paper: BNK.paper, maxOrd: 1, sd: [10, 7]});
  return <g><defs><WipeClip id={`${uid}-wipe`} q={fill} x0={x0} x1={x1 + 20} y0={top - 120} y1={top + 80} />{defs}</defs>{body}</g>;
};

/** Bedside table with a drawer (origin = floor centre). */
export const nightstandParts = (w = 150, h = 250, wood = '#C99A6B'): Part[] => [
  {k: 'body', ord: 0, fill: wood, shade: true, d: rectD(-w / 2, -h, w, h - 16), lines: [`M ${-w / 2 + 12} ${-h + 96} L ${w / 2 - 12} ${-h + 96}`], dots: [[0, -h + 60], [0, -h + 140]], dotR: 5},
  {k: 'top', ord: 0.4, fill: shade(wood, 0.9), d: rectD(-w / 2 - 10, -h - 14, w + 20, 16)},
  {k: 'feet', ord: 1, d: `M ${-w / 2 + 10} -16 L ${-w / 2 + 14} 0 M ${w / 2 - 10} -16 L ${w / 2 - 14} 0`, lw: 6},
];

/** Desk lamp (origin = base centre). on 0..1 = flat light wedge grows out of the shade (no glow, hard edge). */
export const Lamp: React.FC<{uid: string; x: number; y: number; s?: number; draw: number; fill: number; on: number}> = ({uid, x, y, s = 1, draw, fill, on}) => {
  const parts: Part[] = [
    {k: 'base', ord: 1, fill: BNK.ink, inkFill: true, d: 'M -42 0 Q 0 -26 42 0 Z'},
    {k: 'stem', ord: 0.8, d: 'M 0 -12 L 0 -120', lw: 7},
    {k: 'shade', ord: 0, fill: BNK.mustard, shade: true, d: 'M -48 -110 L 48 -110 L 30 -186 L -30 -186 Z', lines: ['M -40 -126 L 40 -126']},
  ];
  const {defs, body} = renderParts(parts, {uid, draw, fill, paper: BNK.paper, maxOrd: 1, sd: [6, 4]});
  const k = ae.out(on, 0, 1);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs><WipeClip id={`${uid}-wipe`} q={fill} x0={-60} x1={60} y0={-200} y1={10} />{defs}</defs>
      {k > 0.01 && <path d={`M -48 -110 L 48 -110 L ${48 + 150 * k} ${-110 + 150 * k} L ${-48 - 150 * k} ${-110 + 150 * k} Z`} fill="#F7E7AE" opacity={0.75} />}
      {body}
    </g>
  );
};

/** Night window: wooden frame, dark-blue glass, a flat crescent moon and a few stars, curtains. Origin = sill centre. */
export const nightWindowParts = (w = 230, h = 330, curtain: string = BNK.plum, glass: string = NIGHT): Part[] => [
  {k: 'frame', ord: 0, fill: '#C99A6B', shade: true, d: rectD(-w / 2, -h, w, h)},
  {k: 'glass', ord: 0.5, fill: glass, d: rectD(-w / 2 + 16, -h + 16, w - 32, h - 32), lw: 3.4,
    extra: undefined,
    lines: [`M 0 ${-h + 16} L 0 -16`, `M ${-w / 2 + 16} ${-h / 2} L ${w / 2 - 16} ${-h / 2}`], lineW: 3.4},
  {k: 'moon', ord: 1, fill: '#F3E4B0', d: `M ${w * 0.18} ${-h * 0.86} A 34 34 0 1 0 ${w * 0.26} ${-h * 0.62} A 26 26 0 1 1 ${w * 0.18} ${-h * 0.86} Z`, lw: 3},
  {k: 'stars', ord: 1.2, fill: '#F3E4B0', d: [[-w * 0.26, -h * 0.82, 7], [-w * 0.12, -h * 0.66, 5], [-w * 0.3, -h * 0.3, 6], [w * 0.24, -h * 0.26, 5]].map(([sx, sy, r]) => `M ${sx} ${sy - r} L ${sx + r * 0.35} ${sy - r * 0.35} L ${sx + r} ${sy} L ${sx + r * 0.35} ${sy + r * 0.35} L ${sx} ${sy + r} L ${sx - r * 0.35} ${sy + r * 0.35} L ${sx - r} ${sy} L ${sx - r * 0.35} ${sy - r * 0.35} Z`).join(' '), lw: 2.4},
  {k: 'sill', ord: 1, fill: '#B5865A', d: rectD(-w / 2 - 20, -6, w + 40, 20)},
  {k: 'curL', ord: 1.5, fill: curtain, shade: true, d: `M ${-w / 2 - 30} ${-h - 22} L ${-w / 2 + 34} ${-h - 22} Q ${-w / 2 + 8} ${-h * 0.5} ${-w / 2 + 30} ${-8} L ${-w / 2 - 36} ${-8} Z`,
    lines: [`M ${-w / 2 - 6} ${-h - 18} Q ${-w / 2 - 12} ${-h * 0.5} ${-w / 2 - 16} ${-12}`]},
  {k: 'curR', ord: 1.5, fill: curtain, shade: true, d: `M ${w / 2 + 30} ${-h - 22} L ${w / 2 - 34} ${-h - 22} Q ${w / 2 - 8} ${-h * 0.5} ${w / 2 - 30} ${-8} L ${w / 2 + 36} ${-8} Z`,
    lines: [`M ${w / 2 + 6} ${-h - 18} Q ${w / 2 + 12} ${-h * 0.5} ${w / 2 + 16} ${-12}`]},
  {k: 'rod', ord: 2, fill: BNK.brown, d: rectD(-w / 2 - 50, -h - 32, w + 100, 12), lw: 3.4},
];

/** Round wall clock; hands show `hour` (0–12, fractional) and sweep smoothly (never tick-jump). */
export const WallClock: React.FC<{uid: string; x: number; y: number; r?: number; draw: number; fill: number; hour: number; color?: string}> = ({uid, x, y, r = 64, draw, fill, hour, color = BNK.white}) => {
  if (draw <= 0) return null;
  const parts: Part[] = [
    {k: 'rim', ord: 0, fill: BNK.terra, d: ellD(0, 0, r + 12, r + 12), lw: 4.5},
    {k: 'face', ord: 0.5, fill: color, d: ellD(0, 0, r, r), lw: 3.4,
      lines: Array.from({length: 12}).map((_, i) => { const a = (i / 12) * Math.PI * 2; return `M ${Math.cos(a) * (r - 6)} ${Math.sin(a) * (r - 6)} L ${Math.cos(a) * (r - 16)} ${Math.sin(a) * (r - 16)}`; }), lineW: 3},
  ];
  const {defs, body} = renderParts(parts, {uid, draw, fill, paper: BNK.paper, maxOrd: 1, sd: [5, 4]});
  const ha = (hour / 12) * 360, ma = (hour % 1) * 360;
  const hq = seg(draw, 0.6, 1);
  return (
    <g transform={`translate(${x} ${y})`}>
      <defs><WipeClip id={`${uid}-wipe`} q={fill} x0={-r - 14} x1={r + 14} y0={-r - 14} y1={r + 14} />{defs}</defs>
      {body}
      {hq > 0 && (
        <g opacity={cl(hq * 3)}>
          <line x1={0} y1={0} x2={0} y2={-r * 0.48} stroke={BNK.ink} strokeWidth={7} strokeLinecap="round" transform={`rotate(${ha})`} />
          <line x1={0} y1={0} x2={0} y2={-r * 0.74} stroke={BNK.ink} strokeWidth={4.5} strokeLinecap="round" transform={`rotate(${ma})`} />
          <circle r={6} fill={BNK.accent} />
        </g>
      )}
    </g>
  );
};

/** Ink doodle stars (static, never twinkle) + a big crescent moon (for paper "sky" areas). */
export const NightDoodles: React.FC<{x: number; y: number; q: number; s?: number; t: number}> = ({x, y, q, s = 1, t}) => {
  if (q <= 0) return null;
  const stars: Array<[number, number, number]> = [[-380, -40, 18], [-200, 80, 12], [260, -70, 16], [420, 60, 12], [80, 120, 10], [-460, 140, 10]];
  return (
    <g transform={`translate(${x} ${y + wiggle(t, 0.15, 6, 3)}) scale(${s})`}>
      {stars.map(([sx, sy, r], i) => {
        const qq = seg(q, i * 0.08, 0.4 + i * 0.08);
        return <Ink key={i} d={`M ${sx - r} ${sy} Q ${sx} ${sy} ${sx} ${sy - r} Q ${sx} ${sy} ${sx + r} ${sy} Q ${sx} ${sy} ${sx} ${sy + r} Q ${sx} ${sy} ${sx - r} ${sy} Z`} q={qq} w={3.6} />;
      })}
      <path d="M 40 -60 A 70 70 0 1 0 110 40 A 54 54 0 1 1 40 -60 Z" fill={'#F3E4B0'} opacity={cl(seg(q, 0.3, 0.7) * 3)} />
      <Ink d="M 40 -60 A 70 70 0 1 0 110 40 A 54 54 0 1 1 40 -60 Z" q={seg(q, 0.2, 0.8)} w={4.5} />
    </g>
  );
};

// =====================================================================================================
// CAFÉ (1920s)
// =====================================================================================================
/** Big café window with a street of rooftops and a church spire seen through the glass. Origin = sill centre. */
export const cafeWindowParts = (w = 640, h = 440): Part[] => {
  const roofs: string[] = [];
  let x = -w / 2 + 24;
  let i = 0;
  while (x < w / 2 - 60) {
    const bw = 70 + rnd(i * 3.1) * 40, bh = 90 + rnd(i * 5.7) * 80;
    roofs.push(`M ${x} -20 L ${x} ${-20 - bh} L ${x + bw / 2} ${-20 - bh - 34} L ${x + bw} ${-20 - bh} L ${x + bw} -20`);
    x += bw + 6;
    i++;
  }
  return [
    {k: 'frame', ord: 0, fill: '#6E4B33', shade: true, d: rectD(-w / 2, -h, w, h)},
    {k: 'glass', ord: 0.4, fill: '#D6E2E0', d: rectD(-w / 2 + 18, -h + 18, w - 36, h - 36), lw: 3.4,
      lines: [...roofs, `M ${w * 0.22} -20 L ${w * 0.22} ${-h * 0.62} L ${w * 0.25} ${-h * 0.8} L ${w * 0.28} ${-h * 0.62} L ${w * 0.28} -20`, `M ${-w / 2 + 18} ${-h * 0.42} L ${w / 2 - 18} ${-h * 0.42}`], lineW: 2.8},
    {k: 'mull', ord: 0.8, fill: '#6E4B33', d: rectD(-9, -h + 18, 18, h - 36), lw: 3},
    {k: 'sill', ord: 1, fill: '#8A5A3B', d: rectD(-w / 2 - 22, -8, w + 44, 24)},
    {k: 'awn', ord: 1.4, fill: BNK.white, shade: true, d: `M ${-w / 2 - 40} ${-h - 10} L ${w / 2 + 40} ${-h - 10} L ${w / 2 + 20} ${-h + 60} L ${-w / 2 - 20} ${-h + 60} Z`,
      extra: <g>{Array.from({length: 9}).map((_, k) => { const sx = -w / 2 - 40 + k * ((w + 80) / 9); return <path key={k} d={`M ${sx} ${-h - 10} L ${sx + (w + 80) / 18} ${-h - 10} L ${sx + (w + 80) / 18 - 2} ${-h + 60} L ${sx + 2} ${-h + 60} Z`} fill={BNK.red} />; })}</g>,
      lines: Array.from({length: 9}).map((_, k) => { const sx = -w / 2 - 20 + k * ((w + 40) / 9); return `M ${sx} ${-h + 60} q ${(w + 40) / 18} 22 ${(w + 40) / 9} 0`; })},
  ];
};

/** Pendant lamp hanging from the top edge, swinging very gently. */
export const HangLamp: React.FC<{uid: string; x: number; y: number; len: number; draw: number; fill: number; t: number; seed?: number; color?: string}> = ({uid, x, y, len, draw, fill, t, seed = 1, color = BNK.mustard}) => {
  const sw = wiggle(t, 0.18, 2.2, seed);
  return (
    <g transform={`rotate(${sw} ${x} ${y})`}>
      <Sketch uid={uid} x={x} y={y + len} draw={draw} fill={fill} box={[-80, 80, -len - 10, 60]} parts={[
        {k: 'cord', ord: 0, d: `M 0 ${-len} L 0 -30`, lw: 4},
        {k: 'shade', ord: 0.5, fill: color, shade: true, d: 'M -26 -32 L 26 -32 L 70 30 L -70 30 Z', lines: ['M -58 18 L 58 18']},
        {k: 'bulb', ord: 1, fill: '#F7E7AE', d: 'M -18 30 Q 0 54 18 30 Z', lw: 3.4},
      ]} />
    </g>
  );
};

/** Round café table with a long cloth (origin = floor centre). Top at y = -h. */
export const cafeTableParts = (w = 260, h = 260, cloth: string = BNK.white, cup = true): Part[] => {
  const parts: Part[] = [
    {k: 'cloth', ord: 0, fill: cloth, shade: true, d: `M ${-w / 2} ${-h} L ${w / 2} ${-h} L ${w / 2 + 16} ${-h + 120} Q ${w / 4} ${-h + 140} 0 ${-h + 128} Q ${-w / 4} ${-h + 140} ${-w / 2 - 16} ${-h + 120} Z`,
      lines: [`M ${-w / 4} ${-h + 10} L ${-w / 4 - 6} ${-h + 126}`, `M ${w / 5} ${-h + 10} L ${w / 5 + 6} ${-h + 128}`], lineW: 2.6},
    {k: 'leg', ord: 0.6, fill: '#3A332D', inkFill: true, d: `M -8 ${-h + 130} L 8 ${-h + 130} L 8 -10 L -8 -10 Z`},
    {k: 'foot', ord: 0.8, fill: '#3A332D', inkFill: true, d: 'M -60 0 Q 0 -22 60 0 Z'},
  ];
  if (cup) {
    parts.push({k: 'saucer', ord: 1, fill: BNK.white, d: `M ${-w * 0.22 - 34} ${-h - 2} Q ${-w * 0.22} ${-h + 10} ${-w * 0.22 + 34} ${-h - 2} Z`, lw: 3.2});
    parts.push({k: 'cup', ord: 1.1, fill: BNK.white, shade: true, d: `M ${-w * 0.22 - 20} ${-h - 34} h 40 v 22 q 0 12 -12 12 h -16 q -12 0 -12 -12 Z`, lw: 3.4,
      lines: [`M ${-w * 0.22 + 20} ${-h - 28} q 12 0 12 10 q 0 10 -12 10`], lineW: 3});
  }
  return parts;
};

/** Bentwood café chair seen from the front-side (only the back and seat show above the table). */
export const chairParts = (h = 400, wood = '#6E4B33'): Part[] => [
  {k: 'back', ord: 0, d: `M -46 0 L -40 ${-h * 0.55} Q -44 ${-h} 0 ${-h} Q 44 ${-h} 40 ${-h * 0.55} L 46 0`, lw: 9},
  {k: 'backIn', ord: 0.3, d: `M -26 ${-h * 0.55} Q -24 ${-h * 0.86} 0 ${-h * 0.86} Q 24 ${-h * 0.86} 26 ${-h * 0.55}`, lw: 6},
  {k: 'seat', ord: 0.6, fill: wood, d: rectD(-58, -h * 0.5, 116, 18), lw: 3.4},
];

/** Two rows of black-and-cream checker tiles along a floor line, wiping in left→right. */
export const CheckerFloor: React.FC<{uid: string; x0: number; x1: number; y: number; size?: number; rows?: number; q: number}> = ({uid, x0, x1, y, size = 64, rows = 2, q}) => {
  if (q <= 0) return null;
  const tiles: React.ReactNode[] = [];
  const n = Math.ceil((x1 - x0) / size);
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) if ((i + r) % 2 === 0) tiles.push(<path key={`${r}-${i}`} d={rectD(x0 + i * size, y + r * size, size, size)} fill="#2E2A27" />);
  return (
    <g>
      <defs><clipPath id={`${uid}-cf`}><rect x={x0} y={y - 4} width={(x1 - x0) * q} height={rows * size + 8} /></clipPath></defs>
      <g clipPath={`url(#${uid}-cf)`}>
        <rect x={x0} y={y} width={x1 - x0} height={rows * size} fill={BNK.paperLite} />
        {tiles}
      </g>
      <Ink d={`M ${x0} ${y} L ${x1} ${y}`} q={q} w={4.5} />
      <Ink d={`M ${x0} ${y + rows * size} L ${x1} ${y + rows * size}`} q={q} w={3.4} />
    </g>
  );
};

/** Hanging wooden sign with a heavy title and a hand-lettered line under it. Origin = centre of the board. */
export const SignBoard: React.FC<{uid: string; x: number; y: number; w?: number; title: string; sub?: string; q: number; t: number; color?: string}> = ({uid, x, y, w = 520, title, sub, q, t, color = '#6E4B33'}) => {
  const k = ae.spring(Math.max(0, q), 0, 1.2);
  if (q <= 0) return null;
  const sw = wiggle(t, 0.2, 1.4, 5) + (1 - cl(k)) * 8;
  const h = sub ? 150 : 110;
  return (
    <g transform={`translate(${x} ${y - 160}) rotate(${sw}) translate(0 160)`}>
      <Ink d={`M ${-w * 0.34} ${-h / 2} L ${-w * 0.2} -170 M ${w * 0.34} ${-h / 2} L ${w * 0.2} -170`} q={cl(q * 3)} w={4} />
      <g transform={`scale(${0.6 + 0.4 * cl(k)})`}>
        <path d={rrD(-w / 2, -h / 2, w, h, 18)} fill={color} stroke={BNK.ink} strokeWidth={5} />
        <path d={rrD(-w / 2 + 14, -h / 2 + 14, w - 28, h - 28, 10)} fill="none" stroke={BNK.sand} strokeWidth={3} />
        <text x={0} y={sub ? -4 : 22} textAnchor="middle" fontFamily={HEAD} fontSize={64} fill={BNK.paperLite} letterSpacing={3}>{title}</text>
        {sub && <text x={0} y={50} textAnchor="middle" fontFamily={HAND} fontWeight={700} fontSize={36} fill={BNK.sand}>{sub}</text>}
      </g>
      <defs />
      {uid ? null : null}
    </g>
  );
};

// =====================================================================================================
// THOUGHTS
// =====================================================================================================
/** Thought bubble that can pop, grow, move and shrink away (drift). `q` = scale progress (spring it in the scene). */
export const Bubble: React.FC<{uid: string; x: number; y: number; r: number; q: number; ink?: number; from?: Pt; dots?: number; t: number; seed?: number; paper?: string; rim?: string; rimW?: number; children?: React.ReactNode}> = ({
  uid, x, y, r, q, ink = 1, from, dots = 0, t, seed = 1, paper = BNK.paperLite, rim = BNK.ink, rimW = 5, children,
}) => {
  const bob = wiggle(t, 0.28, 4, seed);
  const d = React.useMemo(() => {
    const pts: Pt[] = [];
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const rr = 1 + (rnd(i * 2.1 + seed * 5) - 0.5) * 0.03;
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.92]);
    }
    return closed(pts.map(([a, b]) => [a * 100, b * 100] as Pt));
  }, [seed]);
  return (
    <g>
      {from && dots > 0 && [0, 1, 2].map((i) => {
        const k = (i + 1) / 4.2;
        const p: Pt = [lerp(from[0], x, k) + Math.sin(k * Math.PI) * -26, lerp(from[1], y + r * 0.6, k)];
        const dq = seg(dots, i * 0.22, 0.4 + i * 0.22);
        const rr = 8 + i * 6;
        return dq > 0.01 && <ellipse key={i} cx={p[0]} cy={p[1] + bob * 0.4} rx={rr * dq} ry={rr * 0.9 * dq} fill={paper} stroke={rim} strokeWidth={4} />;
      })}
      {q > 0.01 && (
        <g transform={`translate(${x} ${y + bob}) scale(${(q * r) / 100})`}>
          <defs><clipPath id={`${uid}-bc`}><path d={d} /></clipPath></defs>
          <path d={d} fill={paper} />
          <g clipPath={`url(#${uid}-bc)`}><g transform={`scale(${100 / r})`}>{children}</g></g>
          <Ink d={d} q={ink} w={(rimW * 100) / r / Math.max(0.3, q)} c={rim} />
        </g>
      )}
    </g>
  );
};

/** Laptop with a half-written document (lines up to `done`, then empty dashed lines) and a progress bar. Centre origin. */
export const Laptop: React.FC<{uid: string; draw: number; fill: number; done: number; label?: string; s?: number}> = ({uid, draw, fill, done, label = 'BAB 2', s = 1}) => {
  const parts: Part[] = [
    {k: 'lid', ord: 0, fill: '#3E4350', d: rrD(-120, -150, 240, 164, 12)},
    {k: 'scr', ord: 0.3, fill: BNK.white, d: rectD(-104, -136, 208, 136), lw: 3},
    {k: 'base', ord: 0.6, fill: '#9EA3AC', shade: true, d: `M -146 14 L 146 14 L 160 38 L -160 38 Z`, lines: ['M -30 26 L 30 26']},
  ];
  const {defs, body} = renderParts(parts, {uid, draw, fill, paper: BNK.paper, maxOrd: 1, sd: [5, 4]});
  const lq = seg(draw, 0.5, 1);
  const rows = 6;
  return (
    <g transform={`scale(${s})`}>
      <defs><WipeClip id={`${uid}-wipe`} q={fill} x0={-170} x1={170} y0={-160} y1={45} />{defs}</defs>
      {body}
      {lq > 0 && (
        <g>
          <text x={-88} y={-106} fontFamily={HEAD} fontSize={22} fill={BNK.ink} opacity={cl(lq * 3)}>{label}</text>
          {Array.from({length: rows}).map((_, i) => {
            const yy = -86 + i * 15;
            const filled = i / rows < done;
            const w = i === Math.floor(done * rows) ? (done * rows - i) * 170 : 170;
            return filled
              ? <Ink key={i} d={`M -88 ${yy} L ${-88 + Math.min(170, w)} ${yy}`} q={seg(lq, i * 0.08, 0.4 + i * 0.08)} w={4} />
              : <path key={i} d={`M -88 ${yy} L 82 ${yy}`} stroke="#C9C2B6" strokeWidth={3.4} strokeDasharray="8 9" strokeLinecap="round" opacity={cl(lq * 2)} />;
          })}
          <path d={rectD(-88, 2, 176, 12)} fill="none" stroke={BNK.ink} strokeWidth={3} opacity={cl(lq * 3)} transform="translate(0 -12)" />
          <path d={rectD(-88, -10, 176 * done * cl(lq * 1.4), 12)} fill={BNK.accent} />
        </g>
      )}
    </g>
  );
};

/** A to-do list on a clipboard; `checks[i]` 0..1 = tick drawn on item i; `grey` turns the whole thing to a faded grey. */
export const Checklist: React.FC<{uid: string; items: string[]; checks: number[]; draw: number; fill: number; grey?: number; s?: number}> = ({uid, items, checks, draw, fill, grey = 0, s = 1}) => {
  const h = 70 + items.length * 46;
  const g = grey > 0.5;
  const parts: Part[] = [
    {k: 'board', ord: 0, fill: g ? '#BDB6AA' : '#B5865A', shade: true, d: rrD(-110, -h / 2, 220, h, 14)},
    {k: 'paper', ord: 0.3, fill: g ? '#E7E2D8' : BNK.white, d: rectD(-92, -h / 2 + 26, 184, h - 40), lw: 3.4},
    {k: 'clip', ord: 0.6, fill: BNK.grey, d: rrD(-36, -h / 2 - 12, 72, 30, 8), lw: 3.4},
  ];
  const {defs, body} = renderParts(parts, {uid, draw, fill, paper: BNK.paper, maxOrd: 1, sd: [5, 4]});
  const lq = seg(draw, 0.45, 1);
  const inkC = g ? '#9A9387' : BNK.ink;
  return (
    <g transform={`scale(${s})`}>
      <defs><WipeClip id={`${uid}-wipe`} q={fill} x0={-120} x1={120} y0={-h / 2 - 20} y1={h / 2 + 10} />{defs}</defs>
      {body}
      {items.map((it, i) => {
        const yy = -h / 2 + 64 + i * 46;
        const q = seg(lq, i * 0.15, 0.45 + i * 0.15);
        return (
          <g key={i} opacity={cl(q * 3)}>
            <path d={rectD(-74, yy - 18, 24, 24)} fill="none" stroke={inkC} strokeWidth={3.4} />
            <text x={-38} y={yy + 2} fontFamily={HAND} fontWeight={700} fontSize={25} fill={inkC}>{it}</text>
            {checks[i] > 0 && <Ink d={`M -72 ${yy - 6} L -62 ${yy + 4} L -44 ${yy - 22}`} q={checks[i]} w={5} c={g ? '#9A9387' : BNK.olive} />}
            {checks[i] > 0 && <Ink d={`M -36 ${yy - 6} L ${-36 + it.length * 12} ${yy - 6}`} q={seg(checks[i], 0.4, 1)} w={3} c={inkC} />}
          </g>
        );
      })}
    </g>
  );
};

/** Small café order icons (drawn in ink + flat colour). */
export const OrderIcon: React.FC<{kind: 'kopi' | 'kue' | 'teh' | 'pretzel'; q: number}> = ({kind, q}) => {
  if (q <= 0) return null;
  const o = cl(q * 2.5);
  const sw = {stroke: BNK.ink, strokeWidth: 4.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const};
  if (kind === 'kopi')
    return (<g opacity={o}>
      <path d="M -40 26 Q 0 40 40 26" fill="none" {...sw} />
      <path d="M -30 -14 h 52 v 26 q 0 16 -16 16 h -20 q -16 0 -16 -16 Z" fill={BNK.white} {...sw} />
      <path d="M -26 -6 h 44 v 8 h -44 Z" fill={BNK.brown} />
      <path d="M 22 -8 q 18 0 18 13 q 0 13 -18 13" fill="none" {...sw} />
      <path d="M -12 -26 q -8 -10 0 -20 M 6 -26 q -8 -10 0 -20" fill="none" {...sw} strokeWidth={3.4} />
    </g>);
  if (kind === 'kue')
    return (<g opacity={o}>
      <path d="M -42 22 L 42 22 L 42 -6 L -42 -24 Z" fill={BNK.sand} {...sw} />
      <path d="M -42 -24 L 42 -6 L 42 4 L -42 -12 Z" fill={BNK.rose} {...sw} strokeWidth={3.4} />
      <circle cx={-18} cy={-30} r={9} fill={BNK.accent} {...sw} strokeWidth={3.4} />
    </g>);
  if (kind === 'teh')
    return (<g opacity={o}>
      <path d="M -34 -16 Q -36 26 0 28 Q 36 26 34 -16 Z" fill={BNK.teal} {...sw} />
      <path d="M -40 -18 L 40 -18" {...sw} fill="none" />
      <path d="M 34 -6 q 22 -2 20 18 q -4 10 -22 8" fill="none" {...sw} />
      <path d="M -34 -4 q -22 -12 -30 -26" fill="none" {...sw} />
      <circle cx={0} cy={-26} r={8} fill={BNK.teal} {...sw} strokeWidth={3.4} />
    </g>);
  return (<g opacity={o}>
    <path d="M -6 18 C -48 30 -54 -30 -14 -30 C 8 -30 12 -6 0 6 C -12 -6 -8 -30 14 -30 C 54 -30 48 30 6 18" fill="none" stroke={BNK.ink} strokeWidth={20} strokeLinecap="round" />
    <path d="M -6 18 C -48 30 -54 -30 -14 -30 C 8 -30 12 -6 0 6 C -12 -6 -8 -30 14 -30 C 54 -30 48 30 6 18" fill="none" stroke={BNK.brown} strokeWidth={12} strokeLinecap="round" />
    {[[-26, -14], [20, -16], [0, 14]].map(([a, b], i) => <circle key={i} cx={a} cy={b} r={2.6} fill={BNK.white} />)}
  </g>);
};

/** "z Z z" drifting up from a sleeper; continuous loop (each letter rises, grows, fades in and out smoothly). */
export const Zzz: React.FC<{x: number; y: number; t: number; q: number; s?: number}> = ({x, y, t, q, s = 1}) => {
  if (q <= 0) return null;
  return (
    <g opacity={cl(q * 2)}>
      {[0, 1, 2].map((i) => {
        const ph = ((t * 0.38 + i / 3) % 1 + 1) % 1;
        const op = Math.sin(ph * Math.PI);
        return <text key={i} x={x + ph * 80 * s + Math.sin(ph * 5 + i) * 10} y={y - ph * 170 * s} fontFamily={HEAD} fontSize={(30 + ph * 34) * s} fill={BNK.navy} opacity={op}>z</text>;
      })}
    </g>
  );
};

/** Red ink X drawn over something. */
export const RedX: React.FC<{x: number; y: number; r: number; q: number; w?: number}> = ({x, y, r, q, w = 10}) => (
  <g>
    <Ink d={`M ${x - r} ${y - r} Q ${x} ${y - r * 0.1} ${x + r} ${y + r}`} q={seg(q, 0, 0.5)} w={w} c={BNK.accent} />
    <Ink d={`M ${x + r} ${y - r} Q ${x + r * 0.1} ${y} ${x - r} ${y + r}`} q={seg(q, 0.5, 1)} w={w} c={BNK.accent} />
  </g>
);

/** Small grey source line in the caption font (reveals left→right). */
export const SourceLine: React.FC<{x: number; y: number; text: string; q: number; size?: number; anchor?: 'start' | 'middle' | 'end'; uid: string}> = ({x, y, text, q, size = 30, anchor = 'middle', uid}) => {
  if (q <= 0) return null;
  const w = text.length * size * 0.56 + 20;
  const x0 = anchor === 'start' ? -10 : anchor === 'middle' ? -w / 2 : -w;
  return (
    <g transform={`translate(${x} ${y})`}>
      <defs><clipPath id={`${uid}-sl`}><rect x={x0 - 10} y={-size * 1.3} width={(w + 20) * ae.ease(q, 0, 1)} height={size * 2} /></clipPath></defs>
      <text x={0} y={0} textAnchor={anchor} fontFamily={TEXT} fontWeight={800} fontSize={size} fill="#7D746A" clipPath={`url(#${uid}-sl)`}>{text}</text>
    </g>
  );
};

// =====================================================================================================
// THE EXPERIMENT
// =====================================================================================================
export type TaskKind = 'puzzle' | 'beads' | 'drawing' | 'tower' | 'maze' | 'sum';
/** A small task on a card. p = how far it got (0..1). cut 0..1 = red slash (interrupted). tick 0..1 = finished check. Centre origin. */
export const TaskCard: React.FC<{uid: string; kind: TaskKind; x: number; y: number; rot?: number; s?: number; draw: number; fill: number; p: number; cut?: number; tick?: number; dim?: number}> = ({uid, kind, x, y, rot: r = 0, s = 1, draw, fill, p, cut = 0, tick = 0, dim = 0}) => {
  if (draw <= 0) return null;
  const W = 190, H = 170;
  const parts: Part[] = [{k: 'card', ord: 0, fill: BNK.white, shade: true, d: rrD(-W / 2, -H / 2, W, H, 10)}];
  const {defs, body} = renderParts(parts, {uid, draw, fill, paper: BNK.paper, maxOrd: 1, sd: [6, 5]});
  const iq = seg(draw, 0.4, 1);
  const icon: React.ReactNode[] = [];
  const sw = {stroke: BNK.ink, strokeWidth: 3.6, strokeLinejoin: 'round' as const};
  if (kind === 'puzzle') {
    const cells: Array<[number, number, string]> = [[-34, -30, BNK.sky], [16, -30, BNK.mustard], [-34, 18, BNK.rose], [16, 18, BNK.olive]];
    cells.forEach(([cx, cy, c], i) => {
      const on = p * 4 > i + 0.3;
      icon.push(on ? <path key={i} d={`M ${cx} ${cy} h 18 a 7 7 0 0 1 14 0 h 18 v 46 h -50 Z`} fill={c} {...sw} />
        : <path key={i} d={`M ${cx} ${cy} h 50 v 46 h -50 Z`} fill="none" stroke="#C9C2B6" strokeWidth={3} strokeDasharray="7 7" />);
    });
  } else if (kind === 'beads') {
    icon.push(<path key="s" d="M -70 -10 Q 0 40 70 -10" fill="none" stroke={BNK.ink} strokeWidth={3} />);
    for (let i = 0; i < 7; i++) {
      const u = i / 6, bx = lerp(-60, 60, u), by = -10 + Math.sin(u * Math.PI) * 24;
      if (p * 7 > i + 0.3) icon.push(<circle key={i} cx={bx} cy={by} r={11} fill={[BNK.accent, BNK.teal, BNK.mustard, BNK.plum][i % 4]} {...sw} />);
    }
  } else if (kind === 'drawing') {
    icon.push(<Ink key="h" d="M -50 40 L -50 -4 L 0 -44 L 50 -4 L 50 40 Z M -14 40 L -14 10 L 14 10 L 14 40 M 22 -10 L 40 -10 L 40 8 L 22 8 Z" q={p * iq} w={4} />);
  } else if (kind === 'tower') {
    for (let i = 0; i < 5; i++) if (p * 5 > i + 0.3) icon.push(<path key={i} d={rectD(-30 + (i % 2) * 6, 40 - (i + 1) * 20, 54, 20)} fill={[BNK.terra, BNK.sky, BNK.mustard, BNK.olive, BNK.plum][i]} {...sw} />);
    icon.push(<path key="g" d="M -60 41 L 60 41" stroke={BNK.ink} strokeWidth={4} />);
  } else if (kind === 'maze') {
    icon.push(<path key="m" d="M -56 -50 h 112 v 100 h -112 Z M -56 -16 h 70 M 18 -50 v 34 M -20 18 h 76 M -20 18 v 32" fill="none" stroke={BNK.ink} strokeWidth={3.6} opacity={cl(iq * 3)} />);
    icon.push(<Ink key="pth" d="M -40 -34 L 34 -34 L 34 2 L -36 2 L -36 36 L 40 36" q={p * iq} w={5} c={BNK.accent} />);
  } else {
    const rows = ['3 + 4 = 7', '8 + 5 = 13', '6 + 9 = 15'];
    rows.forEach((tx, i) => { if (p * 3 > i + 0.2) icon.push(<text key={i} x={-64} y={-26 + i * 36} fontFamily={HAND} fontWeight={700} fontSize={28} fill={BNK.ink}>{tx}</text>); });
  }
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} opacity={1 - dim * 0.45}>
      <defs><WipeClip id={`${uid}-wipe`} q={fill} x0={-W / 2 - 10} x1={W / 2 + 10} y0={-H / 2 - 10} y1={H / 2 + 10} />{defs}</defs>
      {body}
      <g opacity={cl(iq * 3)}>{icon}</g>
      {tick > 0 && <Ink d="M 46 -64 L 60 -50 L 84 -82" q={tick} w={7} c={BNK.olive} />}
      {cut > 0 && <Ink d={`M ${-W / 2 - 14} ${H / 2 + 6} L ${W / 2 + 14} ${-H / 2 - 6}`} q={cut} w={9} c={BNK.accent} />}
    </g>
  );
};

/** Hand-drawn two-bar chart (no numbers). Origin = axis corner (bottom-left). */
export const BarChart: React.FC<{draw: number; bars: Array<{label: string; h: number; q: number; color: string; x: number}>; w?: number; h?: number; yLabel?: string; uid: string}> = ({draw, bars, w = 640, h = 420, yLabel, uid}) => {
  if (draw <= 0) return null;
  return (
    <g>
      <Ink d={`M 0 ${-h} L 0 0 L ${w} 0`} q={draw} w={5.5} />
      <Ink d={`M -12 ${-h + 18} L 0 ${-h} L 12 ${-h + 18}`} q={seg(draw, 0.4, 0.7)} w={5} />
      <Ink d={`M ${w - 18} -12 L ${w} 0 L ${w - 18} 12`} q={seg(draw, 0.8, 1)} w={5} />
      {yLabel && <text x={22} y={-h + 18} fontFamily={HAND} fontWeight={700} fontSize={40} fill={BNK.ink} opacity={cl(seg(draw, 0.5, 1) * 3)}>{yLabel}</text>}
      {bars.map((b, i) => {
        const bh = b.h * ae.out(b.q, 0, 1);
        const bw = 150;
        return (
          <g key={i}>
            {b.q > 0 && <path d={rectD(b.x - bw / 2, -bh, bw, bh)} fill={b.color} stroke={BNK.ink} strokeWidth={5} strokeLinejoin="round" />}
            {b.q > 0 && bh > 30 && <path d={rectD(b.x + bw / 2 - 22, -bh + 3, 19, bh - 3)} fill={shade(b.color, 0.82)} />}
            <text x={b.x} y={56} textAnchor="middle" fontFamily={HAND} fontWeight={700} fontSize={42} fill={BNK.ink} opacity={cl(seg(draw, 0.6, 1) * 3)}>{b.label}</text>
          </g>
        );
      })}
      {uid ? null : null}
    </g>
  );
};

/** A tiny research paper (title + lines + mini chart). Centre origin. */
export const PaperMini: React.FC<{seed: number; s?: number; tint?: string}> = ({seed, s = 1, tint = BNK.sky}) => {
  const kind = Math.floor(rnd(seed * 3.3) * 3);
  return (
    <g transform={`scale(${s})`}>
      <path d={rectD(-46, -60, 92, 120)} fill={BNK.white} stroke={BNK.ink} strokeWidth={3.6} strokeLinejoin="round" />
      <path d={rectD(-36, -50, 52, 9)} fill={BNK.ink} />
      {[0, 1, 2].map((i) => <path key={i} d={`M -36 ${-30 + i * 11} L ${30 - (i === 2 ? 22 : 0)} ${-30 + i * 11}`} stroke="#8E877C" strokeWidth={3} />)}
      {kind === 0 && [0, 1, 2, 3].map((i) => <path key={i} d={rectD(-32 + i * 17, 46 - (12 + rnd(seed + i) * 30), 11, 12 + rnd(seed + i) * 30)} fill={tint} stroke={BNK.ink} strokeWidth={2.4} />)}
      {kind === 1 && <path d={`M -34 44 L -14 ${30 - rnd(seed) * 10} L 6 ${24 + rnd(seed + 1) * 10} L 30 6`} fill="none" stroke={BNK.accent} strokeWidth={3.4} strokeLinejoin="round" />}
      {kind === 2 && [0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={-30 + i * 12} cy={40 - i * 5 - rnd(seed + i) * 14} r={3.4} fill={BNK.ink} />)}
      {kind !== 1 && <path d="M -36 48 L 36 48" stroke={BNK.ink} strokeWidth={2.4} />}
    </g>
  );
};

/** Balance scale. tilt in degrees (+ = right pan down). Pans stay level; contents via render props at the dish centre. Origin = floor centre. */
export const Balance: React.FC<{uid: string; x: number; y: number; s?: number; draw: number; fill: number; tilt: number; arm?: number; post?: number; left?: React.ReactNode; right?: React.ReactNode}> = ({uid, x, y, s = 1, draw, fill, tilt, arm = 300, post = 430, left, right}) => {
  const base: Part[] = [
    {k: 'foot', ord: 0, fill: BNK.brown, shade: true, d: 'M -130 0 L 130 0 L 96 -40 L -96 -40 Z'},
    {k: 'post', ord: 0.4, fill: BNK.mustard, shade: true, d: rectD(-16, -post, 32, post - 40)},
    {k: 'cap', ord: 0.8, fill: BNK.mustard, d: ellD(0, -post, 26, 26)},
  ];
  const {defs, body} = renderParts(base, {uid, draw, fill, paper: BNK.paper, maxOrd: 1, sd: [6, 4]});
  const pivot: Pt = [0, -post];
  const ends = [-1, 1].map((sd) => {
    const e = rot([sd * arm, 0], tilt);
    return [pivot[0] + e[0], pivot[1] + e[1]] as Pt;
  });
  const beamQ = seg(draw, 0.3, 0.8);
  const panQ = seg(draw, 0.5, 1);
  const beamD = (() => { const a = rot([-arm - 20, -10], tilt), b = rot([arm + 20, -10], tilt), c = rot([arm + 20, 10], tilt), dd = rot([-arm - 20, 10], tilt); return `M ${a[0]} ${a[1] - post} L ${b[0]} ${b[1] - post} L ${c[0]} ${c[1] - post} L ${dd[0]} ${dd[1] - post} Z`; })();
  const pan = (P: Pt, k: string, content?: React.ReactNode) => {
    const dy = 190;
    const dish = `M ${P[0] - 120} ${P[1] + dy} Q ${P[0]} ${P[1] + dy + 52} ${P[0] + 120} ${P[1] + dy} Z`;
    return (
      <g key={k}>
        <Ink d={`M ${P[0]} ${P[1]} L ${P[0] - 110} ${P[1] + dy} M ${P[0]} ${P[1]} L ${P[0] + 110} ${P[1] + dy}`} q={panQ} w={3.6} />
        {content && panQ > 0.6 && <g transform={`translate(${P[0]} ${P[1] + dy})`}>{content}</g>}
        {panQ > 0 && <path d={dish} fill={fill > 0.5 ? BNK.mustard : BNK.paper} />}
        {panQ > 0 && fill > 0.5 && <path d={`M ${P[0] + 40} ${P[1] + dy + 18} Q ${P[0] + 90} ${P[1] + dy + 14} ${P[0] + 118} ${P[1] + dy + 2}`} fill="none" stroke={shade(BNK.mustard, 0.8)} strokeWidth={10} />}
        <Ink d={dish} q={panQ} w={4.5} />
        <circle cx={P[0]} cy={P[1]} r={9 * panQ} fill={BNK.ink} />
      </g>
    );
  };
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs><WipeClip id={`${uid}-wipe`} q={fill} x0={-140} x1={140} y0={-post - 30} y1={10} />{defs}</defs>
      {body}
      {beamQ > 0 && <path d={beamD} fill={fill > 0.3 ? BNK.mustard : BNK.paper} />}
      <Ink d={beamD} q={beamQ} w={4.5} />
      {pan(ends[0], 'L', left)}
      {pan(ends[1], 'R', right)}
      <circle cx={0} cy={-post} r={10 * cl(draw * 2)} fill={BNK.ink} />
    </g>
  );
};

/** Heavy iron weight with a label (bottom-centre origin). */
export const Weight: React.FC<{w?: number; h?: number; label?: string; q: number; color?: string; icon?: boolean}> = ({w = 190, h = 150, label, q, color = '#4A4E5A', icon = true}) => {
  if (q <= 0) return null;
  const d = `M ${-w / 2} 0 L ${w / 2} 0 L ${w / 2 - 26} ${-h} L ${-w / 2 + 26} ${-h} Z`;
  return (
    <g opacity={cl(q * 4)}>
      <path d={`M -28 ${-h} Q -30 ${-h - 46} 0 ${-h - 46} Q 30 ${-h - 46} 28 ${-h}`} fill="none" stroke={BNK.ink} strokeWidth={12} />
      <path d={d} fill={color} stroke={BNK.ink} strokeWidth={5} strokeLinejoin="round" />
      <path d={`M ${w / 2 - 40} -4 L ${w / 2 - 6} -4 L ${w / 2 - 30} ${-h + 4} L ${w / 2 - 56} ${-h + 4} Z`} fill={shade(color, 0.75)} />
      {icon && <path d={`M -22 ${-h * 0.62} A 26 26 0 1 0 6 ${-h * 0.72}`} fill="none" stroke={BNK.paperLite} strokeWidth={7} strokeLinecap="round" />}
      {icon && <path d={`M -2 ${-h * 0.82} L 10 ${-h * 0.71} L -6 ${-h * 0.63}`} fill="none" stroke={BNK.paperLite} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />}
      {label && <text x={0} y={-16} textAnchor="middle" fontFamily={HEAD} fontSize={30} fill={BNK.paperLite}>{label}</text>}
    </g>
  );
};

// =====================================================================================================
// WRITING
// =====================================================================================================
/** Square sticky note with tape; each line writes on left→right (hard reveal). Centre origin. Returns nothing fancy. */
export const StickyPad: React.FC<{uid: string; x: number; y: number; size?: number; rot?: number; draw: number; fill: number; lines?: Array<{text: string; q: number; size?: number; color?: string; dy?: number; under?: number}>; color?: string; tape?: boolean; s?: number; ruled?: number; bullets?: number[]}> = ({
  uid, x, y, size = 520, rot: r = 0, draw, fill, lines = [], color = NOTE_YELLOW, tape = true, s = 1, ruled = 0, bullets = [],
}) => {
  if (draw <= 0) return null;
  const h = size / 2;
  const parts: Part[] = [
    {k: 'note', ord: 0, fill: color, shade: true, d: `M ${-h} ${-h} L ${h} ${-h} L ${h} ${h - 60} L ${h - 60} ${h} L ${-h} ${h} Z`},
    {k: 'curl', ord: 0.6, fill: shade(color, 0.85), d: `M ${h} ${h - 60} L ${h - 60} ${h} L ${h - 54} ${h - 54} Z`, lw: 3.6},
  ];
  const {defs, body} = renderParts(parts, {uid, draw, fill, paper: BNK.paper, maxOrd: 1, sd: [size * 0.02, size * 0.016]});
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <defs><WipeClip id={`${uid}-wipe`} q={fill} x0={-h - 10} x1={h + 10} y0={-h - 10} y1={h + 10} />{defs}</defs>
      {body}
      {/* ruled lines (draw on) and bullet dots (pop as the pen taps them) */}
      {ruled > 0 && [1, 2, 3].map((i) => {
        const yy = -h + size * 0.22 + i * size * 0.19 + size * 0.03;
        return <Ink key={`r${i}`} d={`M ${-h + size * 0.08} ${yy} L ${h - size * 0.1} ${yy}`} q={seg(ruled, (i - 1) * 0.2, 0.5 + (i - 1) * 0.2)} w={size * 0.006} c={shade(color, 0.8)} />;
      })}
      {bullets.map((bq, i) => bq > 0 && (
        <circle key={`b${i}`} cx={-h + size * 0.045} cy={-h + size * 0.22 + (i + 1) * size * 0.19 - size * 0.03} r={size * 0.014 * Math.min(1.2, ae.spring(bq, 0, 1.2) || 0)} fill={BNK.ink} />
      ))}
      {tape && draw > 0.5 && <path d={`M ${-size * 0.16} ${-h - 20} L ${size * 0.16} ${-h - 24} L ${size * 0.17} ${-h + 22} L ${-size * 0.15} ${-h + 26} Z`} fill={BNK.stone} opacity={0.92} />}
      {lines.map((ln, i) => {
        if (ln.q <= 0) return null;
        const fs = ln.size ?? size * 0.1;
        const yy = -h + size * 0.22 + (ln.dy ?? i * size * 0.19);
        const w = ln.text.length * fs * 0.5 + 20;
        return (
          <g key={i}>
            <defs><clipPath id={`${uid}-ln${i}`}><rect x={-h + size * 0.08 - 6} y={yy - fs * 1.2} width={(w + 12) * ln.q} height={fs * 1.7} /></clipPath></defs>
            <text x={-h + size * 0.08} y={yy} fontFamily={HAND} fontWeight={700} fontSize={fs} fill={ln.color ?? BNK.ink} clipPath={`url(#${uid}-ln${i})`}>{ln.text}</text>
            {(ln.under ?? 0) > 0 && <Ink d={`M ${-h + size * 0.08} ${yy + fs * 0.24} Q ${-h + size * 0.08 + w / 2} ${yy + fs * 0.36} ${-h + size * 0.08 + w - 20} ${yy + fs * 0.2}`} q={ln.under!} w={size * 0.011} c={BNK.accent} />}
          </g>
        );
      })}
    </g>
  );
};
/** Where the pen tip is while line `i` of a StickyPad writes (local → caller adds the pad transform). */
export const padTip = (size: number, i: number, q: number, text: string, fsK = 0.1, dy?: number): Pt => {
  const h = size / 2, fs = size * fsK;
  const w = text.length * fs * 0.5 + 20;
  return [-h + size * 0.08 + w * q - 10, -h + size * 0.22 + (dy ?? i * size * 0.19) - fs * 0.2];
};

/** A big arm reaching in with a pen (pen tip = `tip`, world). J = where the arm comes from (off frame). */
export const PenArm: React.FC<{uid: string; tip: Pt; J: Pt; t: number; skin?: string; sleeve?: string; scale?: number; pen?: string}> = ({uid, tip, J, skin = SKIN.medium, sleeve = BNK.navy, scale = 2.0, pen = BNK.navy}) => {
  // the wrist sits up-right of the tip so the pen leans like a real writing grip
  const W: Pt = [tip[0] + 64 * scale * 0.5, tip[1] + 92 * scale * 0.5];
  return (
    <g>
      <ReachArm uid={uid} J={J} W={W} skin={skin} sleeve={sleeve} stripe={shade(sleeve, 1.2)} shape="hold" scale={scale} />
      <g transform={`translate(${tip[0]} ${tip[1]}) rotate(-34)`}>
        <path d={`M -7 -4 L 7 -4 L 7 ${-128 * scale * 0.5} L -7 ${-128 * scale * 0.5} Z`} fill={pen} stroke={BNK.ink} strokeWidth={4} strokeLinejoin="round" />
        <path d="M -7 -4 L 0 12 L 7 -4 Z" fill={BNK.paperLite} stroke={BNK.ink} strokeWidth={3.4} strokeLinejoin="round" />
        <circle cx={0} cy={10} r={2.6} fill={BNK.ink} />
      </g>
    </g>
  );
};

// =====================================================================================================
// THE BRAIN MASCOT (castable)
// =====================================================================================================
/** Everything visual about the brain character — swap the look, the animation stays. */
export type BrainLook = {name: string; color: string; legs?: string; shoes?: string; glasses?: boolean; bow?: string; cheeks?: string};
export const OTAK_CAST: Record<string, BrainLook> = {
  pink: {name: 'Otak', color: '#E9A3A6', shoes: BNK.navy, cheeks: '#D9787C'},
  mint: {name: 'Otak Mint', color: '#A9D3C2', shoes: BNK.terra, glasses: true},
  lilac: {name: 'Otak Lilac', color: '#C7B3DA', shoes: BNK.mustard, bow: BNK.accent},
  peach: {name: 'Otak Peach', color: '#F0BE96', shoes: BNK.teal, cheeks: '#E08E6C'},
};
export type BrainMood = 'neutral' | 'smug' | 'stern' | 'happy' | 'sleep' | 'shock' | 'calm';
export type BrainPose = {hands?: {L?: Pt; R?: Pt}; mood?: BrainMood; tilt?: number; squash?: number; look?: Pt; point?: {L?: boolean; R?: boolean}; lift?: number};

const BRAIN_OUT: Pt[] = (() => {
  const pts: Pt[] = [];
  const n = 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = i % 2 ? 0.93 : 1.02;
    const flat = Math.sin(a) > 0 ? 0.86 : 1; // flatter underside
    pts.push([Math.cos(a) * 140 * r, -215 + Math.sin(a) * 108 * r * flat]);
  }
  return pts;
})();
const BRAIN_FOLDS = [
  'M 0 -320 C -10 -296 12 -276 0 -252 C -10 -232 8 -218 0 -200',
  'M -112 -268 C -84 -282 -70 -258 -48 -270 C -30 -280 -26 -300 -40 -306',
  'M -128 -214 C -104 -230 -90 -206 -70 -218',
  'M 112 -268 C 84 -282 70 -258 48 -270 C 30 -280 26 -300 40 -306',
  'M 128 -214 C 104 -230 90 -206 70 -218',
  'M -92 -150 C -110 -162 -122 -176 -118 -186',
  'M 92 -150 C 110 -162 122 -176 118 -186',
];
const brainBlink = (t: number, seed: number) => {
  let c = 0;
  for (let k = 0; k < 30; k++) {
    const bt = 0.9 + k * 2.7 + (rnd(seed * 7.7 + k) - 0.5) * 1.4;
    const d = t - bt;
    if (d >= 0 && d < 0.12) c = Math.max(c, Math.sin((d / 0.12) * Math.PI));
  }
  return c;
};

/** The brain character. Local coords: feet centre = 0,0 (up = −y). holdL/holdR render at the hands, under the mittens. */
export const BrainBuddy: React.FC<{look: BrainLook; pose?: BrainPose; t: number; x: number; y: number; s?: number; uid: string; draw?: number; fill?: number; seed?: number; holdL?: React.ReactNode; holdR?: React.ReactNode; flip?: boolean}> = ({
  look: L, pose = {}, t, x, y, s = 1, uid, draw = 1, fill = 1, seed = 1, holdL, holdR, flip = false,
}) => {
  if (draw <= 0) return null;
  const mood = pose.mood ?? 'neutral';
  const breathe = 1 + 0.014 * Math.sin((2 * Math.PI * t) / 2.9 + seed);
  const sq = pose.squash ?? 0;
  const tilt = (pose.tilt ?? 0) + wiggle(t, 0.25, 1.6, seed);
  const lift = pose.lift ?? 0;
  const look = pose.look ?? [0, 0];
  const blink = mood === 'sleep' ? 1 : brainBlink(t, seed);
  const body: Part[] = [
    {k: 'brain', ord: 0, fill: L.color, shade: true, d: closed(BRAIN_OUT), lines: BRAIN_FOLDS, lineW: 4},
  ];
  const {defs, body: bodyN} = renderParts(body, {uid, draw, fill, paper: BNK.paper, maxOrd: 1, sd: [14, 10]});
  const lq = seg(draw, 0.3, 0.8);
  const fq = seg(draw, 0.5, 1);
  const shoe = L.shoes ?? BNK.navy;
  const shoulders: Record<'L' | 'R', Pt> = {L: [-122, -196], R: [122, -196]};
  const hands: Record<'L' | 'R', Pt> = {L: pose.hands?.L ?? [-168, -96], R: pose.hands?.R ?? [168, -96]};
  const arm = (side: 'L' | 'R') => {
    const S = shoulders[side], H = hands[side];
    const sd = side === 'L' ? -1 : 1;
    const mid: Pt = [(S[0] + H[0]) / 2 + sd * 26, (S[1] + H[1]) / 2 + 22];
    return `M ${S[0]} ${S[1]} Q ${mid[0]} ${mid[1]} ${H[0]} ${H[1]}`;
  };
  const mitten = (side: 'L' | 'R') => {
    const [hx, hy] = hands[side];
    const sd = side === 'L' ? -1 : 1;
    const pt = pose.point?.[side];
    return (
      <g key={`m${side}`} opacity={cl(lq * 3)}>
        {pt && <path d={`M ${hx} ${hy - 6} L ${hx + sd * 4} ${hy - 40}`} stroke={BNK.ink} strokeWidth={17} strokeLinecap="round" />}
        {pt && <path d={`M ${hx} ${hy - 6} L ${hx + sd * 4} ${hy - 40}`} stroke={L.color} strokeWidth={9} strokeLinecap="round" />}
        <circle cx={hx} cy={hy} r={19} fill={L.color} stroke={BNK.ink} strokeWidth={4.5} />
        <path d={`M ${hx - sd * 14} ${hy - 8} q ${-sd * 14} -8 ${-sd * 10} -22`} fill="none" stroke={BNK.ink} strokeWidth={4.5} strokeLinecap="round" />
      </g>
    );
  };
  // face
  const ex = 44, ey = -206;
  const lidOpen = 1 - blink;
  const eyeLid = mood === 'smug' || mood === 'calm' ? 0.45 : mood === 'stern' ? 0.3 : 0;
  const eyes = [-1, 1].map((sd) => {
    const cx = sd * ex;
    if (mood === 'sleep' || lidOpen < 0.15)
      return <path key={sd} d={`M ${cx - 18} ${ey} Q ${cx} ${ey + 12} ${cx + 18} ${ey}`} fill="none" stroke={BNK.ink} strokeWidth={5} strokeLinecap="round" />;
    const ry = 24 * lidOpen * (mood === 'shock' ? 1.15 : 1);
    return (
      <g key={sd}>
        <ellipse cx={cx} cy={ey} rx={19} ry={ry} fill={BNK.paperLite} stroke={BNK.ink} strokeWidth={4.5} />
        <circle cx={cx + look[0] * 7} cy={ey + look[1] * 6 + 3} r={mood === 'shock' ? 6 : 8.5} fill={BNK.ink} />
        {eyeLid > 0 && <path d={`M ${cx - 20} ${ey - ry * 0.1} Q ${cx} ${ey - ry - 6} ${cx + 20} ${ey - ry * 0.1} L ${cx + 20} ${ey - ry * (1 - eyeLid * 2) } Q ${cx} ${ey - ry - 8} ${cx - 20} ${ey - ry * (1 - eyeLid * 2)} Z`}
          fill={L.color} stroke={BNK.ink} strokeWidth={4} strokeLinejoin="round" transform={`translate(0 ${ry * eyeLid * 1.1})`} />}
      </g>
    );
  });
  const brows = mood === 'stern' ? [-1, 1].map((sd) => <path key={`b${sd}`} d={`M ${sd * (ex + 22)} ${ey - 36} L ${sd * (ex - 14)} ${ey - 24}`} stroke={BNK.ink} strokeWidth={6} strokeLinecap="round" />)
    : mood === 'smug' ? [-1, 1].map((sd) => <path key={`b${sd}`} d={`M ${sd * (ex + 20)} ${ey - 30 - (sd > 0 ? 8 : 0)} Q ${sd * ex} ${ey - 40} ${sd * (ex - 16)} ${ey - 32}`} fill="none" stroke={BNK.ink} strokeWidth={5.5} strokeLinecap="round" />)
    : mood === 'happy' || mood === 'calm' ? [-1, 1].map((sd) => <path key={`b${sd}`} d={`M ${sd * (ex + 18)} ${ey - 32} Q ${sd * ex} ${ey - 44} ${sd * (ex - 16)} ${ey - 34}`} fill="none" stroke={BNK.ink} strokeWidth={5} strokeLinecap="round" />)
    : null;
  const my = -152;
  const mouth = {
    neutral: <path d={`M -14 ${my} Q 0 ${my + 4} 14 ${my}`} fill="none" stroke={BNK.ink} strokeWidth={5} strokeLinecap="round" />,
    smug: <path d={`M -18 ${my + 2} Q 4 ${my + 10} 22 ${my - 8}`} fill="none" stroke={BNK.ink} strokeWidth={5} strokeLinecap="round" />,
    stern: <path d={`M -16 ${my + 2} L 16 ${my}`} fill="none" stroke={BNK.ink} strokeWidth={5.5} strokeLinecap="round" />,
    happy: <path d={`M -24 ${my - 6} Q 0 ${my - 2} 24 ${my - 6} Q 14 ${my + 22} 0 ${my + 22} Q -14 ${my + 22} -24 ${my - 6} Z`} fill="#8E3A35" stroke={BNK.ink} strokeWidth={4.5} strokeLinejoin="round" />,
    sleep: <ellipse cx={0} cy={my + 4} rx={8} ry={6} fill="#8E3A35" stroke={BNK.ink} strokeWidth={4} />,
    shock: <ellipse cx={0} cy={my + 4} rx={12} ry={16} fill="#8E3A35" stroke={BNK.ink} strokeWidth={4.5} />,
    calm: <path d={`M -16 ${my - 2} Q 0 ${my + 10} 16 ${my - 2}`} fill="none" stroke={BNK.ink} strokeWidth={5} strokeLinecap="round" />,
  }[mood];
  return (
    <g transform={`translate(${x} ${y}) scale(${s * (flip ? -1 : 1)} ${s})`}>
      <defs><WipeClip id={`${uid}-wipe`} q={fill} x0={-170} x1={170} y0={-340} y1={10} />{defs}</defs>
      <ellipse cx={0} cy={2} rx={120 * cl(draw * 3)} ry={14} fill={BNK.shadow} />
      {/* legs */}
      {[-1, 1].map((sd) => <Ink key={`lg${sd}`} d={`M ${sd * 40} -118 L ${sd * 46} -10`} q={lq} w={10} />)}
      {[-1, 1].map((sd) => fq > 0 && <ellipse key={`sh${sd}`} cx={sd * 56} cy={-8} rx={30} ry={14} fill={shoe} stroke={BNK.ink} strokeWidth={4.5} opacity={cl(fq * 3)} />)}
      <g transform={`translate(0 ${-lift}) rotate(${tilt} 0 -120) scale(${(1 + sq) * breathe} ${(1 - sq) / breathe})`}>
        {(['L', 'R'] as const).map((sd) => (
          <g key={`a${sd}`}>
            <Ink d={arm(sd)} q={lq} w={19} />
            <Ink d={arm(sd)} q={lq} w={10} c={L.color} />
          </g>
        ))}
        {bodyN}
        {L.cheeks && fq > 0 && [-1, 1].map((sd) => <ellipse key={`c${sd}`} cx={sd * 78} cy={-168} rx={16} ry={10} fill={L.cheeks} opacity={cl(fq * 3)} />)}
        {fq > 0 && <g opacity={cl(fq * 3)}>{eyes}{brows}{mouth}</g>}
        {L.glasses && fq > 0 && <g opacity={cl(fq * 3)} fill="none" stroke={BNK.ink} strokeWidth={4.5}><circle cx={-ex} cy={ey} r={27} /><circle cx={ex} cy={ey} r={27} /><path d={`M ${-ex + 27} ${ey} Q 0 ${ey - 8} ${ex - 27} ${ey}`} /></g>}
        {L.bow && fq > 0 && <path d="M 0 -322 L -34 -342 L -34 -302 Z M 0 -322 L 34 -342 L 34 -302 Z" fill={L.bow} stroke={BNK.ink} strokeWidth={4} strokeLinejoin="round" opacity={cl(fq * 3)} />}
        {holdL && <g transform={`translate(${hands.L[0]} ${hands.L[1]})`}>{holdL}</g>}
        {holdR && <g transform={`translate(${hands.R[0]} ${hands.R[1]})`}>{holdR}</g>}
        {mitten('L')}
        {mitten('R')}
      </g>
    </g>
  );
};

/** TAGIHAN (invoice) slip with a zig-zag bottom; `stamp` 0..1 slams a red DICATAT imprint. Centre origin. */
export const Invoice: React.FC<{q: number; stamp?: number; s?: number; rot?: number; lines?: string[]; title?: string; stampText?: string}> = ({q, stamp = 0, s = 1, rot: r = 0, lines = ['tugas: bab 2', 'status: BELUM', 'jatuh tempo: ???'], title = 'TAGIHAN', stampText = 'DICATAT'}) => {
  if (q <= 0) return null;
  const W = 230, H = 290;
  const zig: string[] = [];
  for (let i = 0; i <= 10; i++) zig.push(`${W / 2 - (W * i) / 10} ${H / 2 + (i % 2 ? 12 : 0)}`);
  const d = `M ${-W / 2} ${-H / 2} L ${W / 2} ${-H / 2} L ${zig.join(' L ')} Z`;
  const k = ae.out(stamp, 0, 0.35);
  const sk = stamp > 0 ? 1 + (1 - ae.back(stamp, 0, 0.5)) * 0.5 : 1;
  return (
    <g transform={`rotate(${r}) scale(${s * (0.7 + 0.3 * cl(q))})`} opacity={cl(q * 4)}>
      <path d={d} fill={BNK.white} stroke={BNK.ink} strokeWidth={5} strokeLinejoin="round" />
      <path d={rectD(-W / 2 + 3, -H / 2 + 3, W - 6, 58)} fill={BNK.accent} />
      <path d={`M ${-W / 2} ${-H / 2 + 61} L ${W / 2} ${-H / 2 + 61}`} stroke={BNK.ink} strokeWidth={4} />
      <text x={0} y={-H / 2 + 44} textAnchor="middle" fontFamily={HEAD} fontSize={40} fill={BNK.paperLite} letterSpacing={2}>{title}</text>
      {lines.map((ln, i) => <text key={i} x={-W / 2 + 18} y={-H / 2 + 104 + i * 42} fontFamily={HAND} fontWeight={700} fontSize={26} fill={BNK.ink}>{ln}</text>)}
      <path d={`M ${-W / 2 + 18} ${H / 2 - 46} L ${W / 2 - 18} ${H / 2 - 46}`} stroke={BNK.ink} strokeWidth={3} strokeDasharray="8 8" />
      {stamp > 0 && (
        <g transform={`translate(4 ${H / 2 - 98}) rotate(-12) scale(${sk})`} opacity={cl(k * 3)}>
          <path d={rrD(-100, -34, 200, 68, 10)} fill="none" stroke={BNK.accent} strokeWidth={8} />
          <text x={0} y={16} textAnchor="middle" fontFamily={HEAD} fontSize={46} fill={BNK.accent} letterSpacing={3}>{stampText}</text>
        </g>
      )}
    </g>
  );
};

/** Rubber stamp (handle up). Origin = centre of the rubber face. */
export const RubberStamp: React.FC<{q: number; s?: number; rot?: number}> = ({q, s = 1, rot: r = 0}) => {
  if (q <= 0) return null;
  return (
    <g transform={`rotate(${r}) scale(${s})`} opacity={cl(q * 4)}>
      <path d={rectD(-50, -24, 100, 24)} fill={BNK.accent} stroke={BNK.ink} strokeWidth={4.5} strokeLinejoin="round" />
      <path d={rectD(-40, -50, 80, 28)} fill={BNK.brown} stroke={BNK.ink} strokeWidth={4.5} strokeLinejoin="round" />
      <path d={rectD(-10, -100, 20, 52)} fill={BNK.brown} stroke={BNK.ink} strokeWidth={4.5} strokeLinejoin="round" />
      <ellipse cx={0} cy={-112} rx={30} ry={22} fill={BNK.terra} stroke={BNK.ink} strokeWidth={4.5} />
    </g>
  );
};
