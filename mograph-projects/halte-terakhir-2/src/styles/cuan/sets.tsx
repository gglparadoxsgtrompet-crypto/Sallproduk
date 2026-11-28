import React from 'react';
import {Easing} from 'remotion';
import {rnd, useFrame} from '../shared';
import {ae, wiggle} from '../motion';
import {clamp01, Coin, CU, drawOn, drawSeg, HAND, LW, Pt, wEll, wLine, wob, wRect} from './kit';

// CUAN sets & props — the reusable pieces of a full CUAN episode (deadpan finance cartoon):
//   camera:  Cam / CamKey / track / framed / camView / toScreen / keyed / mixP / Shot (whip-pan offset wrapper) / Page
//   food:    Gorengan (bakwan / tempe / pisang / tahu), Gerobak (gorengan cart: glass case, wok, flip price board, money tin)
//   island:  Sea, IslandLand, Palm, Coconut, CoconutPile, Stall (warung stand with awning + sign), Hut
//   money:   PrintPress (iron press, wheel, lever, chute, cloth cover), CoinHeap, CoinArc
//   comedy:  Scramble (fight dust cloud), ThinkBubble, Ribbon (banner), Confetti, Poof, Mark (! ?), Stamp, Rays
//   data:    Calendar (tear-off year page), PriceTag, Bomb (lit / defused), Flag, Axes, Spatula, Popper
// Everything flat: fat ink outlines, flat fills, one darker flat patch; every wobble seeded once (no boil).
// Landscape (v1.19): cameras rest on 540/960 (portrait) unless framed(cam, useFrame()) sets cx/cy = 960/540, so the same
// pose lands mid-frame and the wide frame sees more world left/right. Page and Shot size themselves to the composition.

// ===================================================================== camera
export type Cam = {x: number; y: number; s: number; cx?: number; cy?: number};
/** Put a camera pose at the centre of the frame being rendered (portrait unchanged; landscape centre 960/540). */
export const framed = (c: Cam, fr: {cx: number; cy: number}): Cam => ({...c, cx: fr.cx, cy: fr.cy});
export const CAM_EASE = {
  lin: (x: number) => x, snap: Easing.bezier(0.75, 0, 0.22, 1), whip: Easing.bezier(0.7, 0, 0.28, 1), ease: Easing.bezier(0.33, 0, 0.67, 1),
  in: Easing.bezier(0.6, 0, 0.9, 0.6), out: Easing.bezier(0.16, 1, 0.3, 1),
};
/** Camera key. `cut: true` starts a new shot (hard cut); inside a shot the keys are joined by a C1 monotone spline. */
export type CamKey = {at: number; c: Cam; e?: keyof typeof CAM_EASE; cut?: boolean};
/** Monotone cubic (PCHIP, Fritsch–Carlson) through (xs, ys) at x: speed is continuous, never overshoots, and only reaches 0
 *  where a channel turns around — so the camera glides through its keys instead of stopping at each one. */
export const pchip = (xs: number[], ys: number[], x: number) => {
  const n = xs.length;
  if (n === 1 || x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  const h = xs.slice(1).map((v, i) => v - xs[i]);
  const d = h.map((hh, i) => (ys[i + 1] - ys[i]) / hh);
  const m = xs.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    if (d[i - 1] * d[i] <= 0) return 0;
    const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
    return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  });
  let k = 0;
  while (k < n - 2 && x > xs[k + 1]) k++;
  const u = (x - xs[k]) / h[k], u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * ys[k] + (u3 - 2 * u2 + u) * h[k] * m[k] + (-2 * u3 + 3 * u2) * ys[k + 1] + (u3 - u2) * h[k] * m[k + 1];
};
/** Living camera: world point at screen centre + scale (scale splined in log space). Keys with `cut` split it into shots. */
export const track = (t: number, keys: CamKey[]): Cam => {
  let a = 0;
  for (let i = 1; i < keys.length; i++) if (keys[i].cut && keys[i].at <= t) a = i;
  let b = keys.length;
  for (let i = a + 1; i < keys.length; i++) if (keys[i].cut) { b = i; break; }
  const seg = keys.slice(a, b);
  const xs = seg.map((k) => k.at);
  return {
    x: pchip(xs, seg.map((k) => k.c.x), t), y: pchip(xs, seg.map((k) => k.c.y), t),
    s: Math.exp(pchip(xs, seg.map((k) => Math.log(k.c.s)), t)),
  };
};
/** SVG transform for a camera, with the constant slow handheld drift (HALUS: the picture never freezes). */
export const camView = (c: Cam, t: number, drift = 3) => {
  const dx = wiggle(t, 0.11, drift, 1) / c.s, dy = wiggle(t, 0.09, drift, 2) / c.s;
  return `translate(${c.cx ?? 540} ${c.cy ?? 960}) scale(${c.s}) translate(${-(c.x + dx)} ${-(c.y + dy)})`;
};
export const toScreen = (c: Cam, p: Pt): Pt => [(c.cx ?? 540) + (p[0] - c.x) * c.s, (c.cy ?? 960) + (p[1] - c.y) * c.s];
export const mixP = (p0: Pt, p1: Pt, q: number): Pt => [p0[0] + (p1[0] - p0[0]) * q, p0[1] + (p1[1] - p0[1]) * q];
/** Point keyframes: [time, value] eased between neighbours over `dur` seconds. */
export const keyed = (t: number, keys: Array<[number, Pt]>, dur = 0.18, e: (t: number, a: number, b: number) => number = ae.ease): Pt => {
  let v = keys[0][1];
  for (let i = 1; i < keys.length; i++) v = mixP(v, keys[i][1], e(t, keys[i][0], keys[i][0] + dur));
  return v;
};
/** Number keyframes, same idea. */
export const keyedN = (t: number, keys: Array<[number, number]>, dur = 0.18, e: (t: number, a: number, b: number) => number = ae.ease) => {
  let v = keys[0][1];
  for (let i = 1; i < keys.length; i++) v += (keys[i][1] - v) * e(t, keys[i][0], keys[i][0] + dur);
  return v;
};
/** One full-frame set, offset for whip-pans (both sets side by side on one white canvas, never an empty mid-frame).
 *  Offsets are in px of the current frame: ±fr.W for a sideways glide, ±fr.H for a vertical one. */
export const Shot: React.FC<{ox?: number; oy?: number; children: React.ReactNode}> = ({ox = 0, oy = 0, children}) => {
  const {W, H} = useFrame();
  return <div style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transform: `translate(${ox}px, ${oy}px)`}}>{children}</div>;
};
/** Full-frame SVG (sized to the composition) with the white page drawn INSIDE (so motion blur averages correctly). */
export const Page: React.FC<{children: React.ReactNode; bg?: string}> = ({children, bg = CU.bg}) => {
  const {W, H} = useFrame();
  return (
    <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0}}>
      <rect x={-20} y={-20} width={W + 40} height={H + 40} fill={bg} />
      {children}
    </svg>
  );
};

// ===================================================================== food
export type GorenganKind = 'bakwan' | 'tempe' | 'pisang' | 'tahu';
const FRY = '#E3A33C', FRY_D = '#B9741F', FRY_L = '#F3C766';
/** One gorengan, centred at 0,0 (~120 px wide at s 1). */
export const Gorengan: React.FC<{kind?: GorenganKind; s?: number; rot?: number; seed?: number}> = ({kind = 'bakwan', s = 1, rot = 0, seed = 1}) => {
  const k = `${kind}${seed % 4}`;
  if (kind === 'bakwan') {
    const pts: Pt[] = Array.from({length: 13}, (_, i) => {
      const a = (i / 13) * Math.PI * 2;
      const r = 1 + (rnd(seed * 3 + i * 1.3) - 0.5) * 0.34;
      return [Math.cos(a) * 66 * r, Math.sin(a) * 44 * r] as Pt;
    });
    return (
      <g transform={`rotate(${rot}) scale(${s})`}>
        <path d={wob(`gk-${k}`, pts, seed + 500, 2)} fill={FRY} stroke={CU.ink} strokeWidth={LW - 1} strokeLinejoin="round" />
        <path d={wob(`gk2-${k}`, pts.map(([x, y]) => [x * 0.55 + 12, y * 0.5 + 10] as Pt), seed + 501, 2)} fill={FRY_D} />
        {[[-30, -12, 20], [8, -20, -30], [28, 6, 40], [-12, 14, 10], [40, -14, -10]].map(([x, y, r], i) => (
          <rect key={i} x={x - 11} y={y - 3.5} width={22} height={7} rx={3.5} transform={`rotate(${r + seed * 7} ${x} ${y})`} fill={i % 2 ? '#F08A3C' : '#5BAA3A'} stroke={CU.ink} strokeWidth={2.5} />
        ))}
        <path d={wLine([-44, -22], [-14, -32], seed + 502, 2, 2)} stroke={FRY_L} strokeWidth={7} strokeLinecap="round" fill="none" />
      </g>
    );
  }
  if (kind === 'tempe') {
    return (
      <g transform={`rotate(${rot}) scale(${s})`}>
        <path d={wRect(-62, -36, 124, 72, seed + 510, 3)} fill={FRY} stroke={CU.ink} strokeWidth={LW - 1} />
        <path d={wRect(-44, -22, 88, 44, seed + 511, 2)} fill={FRY_L} />
        {[[-28, -8], [-6, 6], [16, -10], [30, 8], [-20, 10], [4, -12]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx={6} ry={4} fill="#F8E8B4" stroke={FRY_D} strokeWidth={2.5} />)}
      </g>
    );
  }
  if (kind === 'pisang') {
    return (
      <g transform={`rotate(${rot}) scale(${s})`}>
        <path d={wob(`gp-${k}`, [[-76, 6], [-60, -22], [-10, -34], [46, -28], [80, -6], [70, 18], [20, 26], [-40, 26]], seed + 520, 2.5)} fill={FRY} stroke={CU.ink} strokeWidth={LW - 1} strokeLinejoin="round" />
        {[-40, -8, 24, 52].map((x, i) => <path key={i} d={wLine([x, -22], [x + 8, 18], seed + 521 + i, 2, 2)} stroke={FRY_D} strokeWidth={6} fill="none" strokeLinecap="round" />)}
      </g>
    );
  }
  return (
    <g transform={`rotate(${rot}) scale(${s})`}>
      <path d={wRect(-46, -40, 92, 80, seed + 530, 3)} fill={FRY_D} stroke={CU.ink} strokeWidth={LW - 1} />
      <path d={wRect(-40, -40, 80, 30, seed + 531, 2)} fill={FRY} stroke={CU.ink} strokeWidth={4} />
    </g>
  );
};

/** Long-handled frying scoop (serok) held at its grip (0,0), pointing right. */
export const Spatula: React.FC<{len?: number}> = ({len = 230}) => (
  <g>
    <path d={`M -20 0 L ${len} 0`} stroke={CU.ink} strokeWidth={16} strokeLinecap="round" />
    <path d={`M -20 0 L ${len} 0`} stroke="#8A5A33" strokeWidth={7} strokeLinecap="round" />
    <path d={wEll(len + 40, 0, 44, 30, 540)} fill="#DADADA" stroke={CU.ink} strokeWidth={LW - 1} />
    {[-14, 0, 14].map((y, i) => <path key={i} d={`M ${len + 8} ${y} L ${len + 72} ${y}`} stroke="#9A9A9A" strokeWidth={3} />)}
    {[20, 40, 60].map((x, i) => <path key={`v${i}`} d={`M ${len + x} -24 L ${len + x} 24`} stroke="#9A9A9A" strokeWidth={3} />)}
  </g>
);

/** Price board (wood, hand-lettered). flip 0..1 turns it over from `a` to `b` (scaleY through 0, settles with a swing). */
export const PriceBoard: React.FC<{a: string; b?: string; flip?: number; w?: number; h?: number; colorA?: string; colorB?: string; title?: string; seed?: number}> = ({
  a, b, flip = 0, w = 420, h = 170, colorA = CU.ink, colorB = CU.red, title, seed = 1,
}) => {
  const q = clamp01(flip);
  const sy = Math.abs(Math.cos(q * Math.PI));
  const back = q > 0.5 && b !== undefined;
  const swing = q >= 1 ? 0 : Math.sin(q * Math.PI) * 4;
  return (
    <g transform={`rotate(${swing})`}>
      <path d={wLine([-w * 0.32, -h / 2 - 60], [-w * 0.32, -h / 2], seed + 1, 1)} stroke={CU.ink} strokeWidth={6} fill="none" />
      <path d={wLine([w * 0.32, -h / 2 - 60], [w * 0.32, -h / 2], seed + 2, 1)} stroke={CU.ink} strokeWidth={6} fill="none" />
      <g transform={`scale(1 ${Math.max(0.02, sy)})`}>
        <path d={wRect(-w / 2, -h / 2, w, h, seed + 3, 2.5)} fill={back ? '#FFF6E2' : '#FFFFFF'} stroke={CU.ink} strokeWidth={LW} />
        <path d={wRect(-w / 2 + 14, -h / 2 + 14, w - 28, h - 28, seed + 4, 1.5)} fill="none" stroke={CU.wood} strokeWidth={5} />
        {title && <text x={0} y={-h / 2 + 52} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: 40}} fill={CU.ink}>{title}</text>}
        <text x={0} y={title ? h / 2 - 34 : h * 0.2} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: title ? 86 : 100}} fill={back ? colorB : colorA}>{back ? b : a}</text>
      </g>
    </g>
  );
};

/** Gorengan cart (gerobak), side view. Origin = ground centre. Width ~640, glass case top at y −660. */
export const Gerobak: React.FC<{t: number; board?: React.ReactNode; tin?: number; steam?: number; showcase?: boolean; handles?: boolean; tinX?: number}> = ({t, board, tin = 0, steam = 1, showcase = true, handles = false, tinX = -232}) => {
  const W = 300;
  const bubbles = Array.from({length: 7}, (_, i) => {
    const ph = (t * (1.3 + rnd(i) * 0.6) + rnd(i + 9)) % 1;
    return {x: 250 + (rnd(i * 3) - 0.5) * 120, y: -418 - ph * 10, r: 5 + ph * 7, o: Math.sin(ph * Math.PI)};
  });
  return (
    <g>
      {/* push handles + leg */}
      {handles && (
        <>
          <path d={wLine([W - 10, -330], [W + 140, -300], 601, 2)} stroke={CU.ink} strokeWidth={22} strokeLinecap="round" fill="none" />
          <path d={wLine([W - 10, -330], [W + 140, -300], 601, 2)} stroke="#8A5A33" strokeWidth={10} strokeLinecap="round" fill="none" />
          <path d={wLine([W + 100, -306], [W + 110, -10], 602, 2)} stroke={CU.ink} strokeWidth={14} strokeLinecap="round" fill="none" />
        </>
      )}
      {/* lower cabinet */}
      <path d={wRect(-W, -400, W * 2, 300, 603, 3)} fill="#3E7BC4" stroke={CU.ink} strokeWidth={LW} />
      <path d={wRect(-W + 26, -372, W - 40, 244, 604, 2)} fill="none" stroke="#2A5A97" strokeWidth={6} />
      <path d={wRect(14, -372, W - 40, 244, 605, 2)} fill="none" stroke="#2A5A97" strokeWidth={6} />
      <circle cx={-26} cy={-250} r={8} fill={CU.ink} /><circle cx={26} cy={-250} r={8} fill={CU.ink} />
      <path d={wRect(-W - 20, -424, W * 2 + 40, 32, 606, 2)} fill="#C9945A" stroke={CU.ink} strokeWidth={LW} />
      {/* wheels */}
      {[-W + 90, W - 110].map((wx, i) => (
        <g key={i} transform={`translate(${wx} -70)`}>
          <path d={wEll(0, 0, 70, 70, 610 + i)} fill="#4A4A4A" stroke={CU.ink} strokeWidth={LW} />
          <path d={wEll(0, 0, 44, 44, 612 + i)} fill="#DADADA" stroke={CU.ink} strokeWidth={5} />
          {[0, 60, 120].map((r) => <path key={r} d="M -40 0 L 40 0" transform={`rotate(${r})`} stroke={CU.ink} strokeWidth={5} />)}
          <circle r={10} fill={CU.ink} />
        </g>
      ))}
      {/* stove + wajan on the right end */}
      <path d={wRect(150, -470, 200, 48, 620, 2)} fill="#5A5A5A" stroke={CU.ink} strokeWidth={LW} />
      <path d="M 162 -470 Q 250 -398 338 -470 Z" fill="#2E2E2E" />
      <path d={wob('wajan', [[130, -486], [370, -486], [340, -446], [250, -430], [160, -446]], 621, 2)} fill="#3A3A3A" stroke={CU.ink} strokeWidth={LW} strokeLinejoin="round" />
      <path d={wEll(250, -484, 112, 14, 622)} fill="#F2C14E" stroke={CU.ink} strokeWidth={5} />
      {bubbles.map((b, i) => <circle key={i} cx={b.x} cy={b.y} r={b.r} fill="#FFE59A" stroke={CU.ink} strokeWidth={3} opacity={b.o} />)}
      <g transform="translate(200 -500) rotate(-12)"><Gorengan kind="bakwan" s={0.55} seed={3} /></g>
      <g transform="translate(296 -496) rotate(10)"><Gorengan kind="tempe" s={0.5} seed={4} /></g>
      {/* steam */}
      {steam > 0 && [0, 1, 2].map((k) => {
        const ph = (t * 0.55 + k / 3) % 1;
        const x0 = 200 + k * 50;
        return (
          <g key={k} opacity={steam * Math.sin(ph * Math.PI)} transform={`translate(0 ${-ph * 50})`}>
            <path d={wLine([x0, -540], [x0 + 16, -760], 630 + k, 14, 5)} stroke={CU.greyLine} strokeWidth={9} strokeLinecap="round" fill="none"
              {...drawSeg(clamp01(ph * 1.4 - 0.4), clamp01(ph * 1.4))} />
          </g>
        );
      })}
      {/* glass case on the left two thirds */}
      {showcase && (
        <g>
          <path d={wRect(-W + 10, -660, 420, 236, 640, 2.5)} fill="#F4FAFC" stroke={CU.ink} strokeWidth={LW} />
          {/* trays of gorengan */}
          {[0, 1].map((row) => (
            <g key={row}>
              <path d={wLine([-W + 24, -500 - row * 100], [W - 172, -500 - row * 100], 650 + row, 1.5)} stroke={CU.ink} strokeWidth={5} fill="none" />
              {Array.from({length: 5}, (_, i) => {
                const kinds: GorenganKind[] = ['bakwan', 'tempe', 'pisang', 'tahu', 'bakwan'];
                return <g key={i} transform={`translate(${-W + 66 + i * 78} ${-528 - row * 100}) rotate(${(rnd(i + row * 7) - 0.5) * 20})`}><Gorengan kind={kinds[(i + row * 2) % 5]} s={0.5} seed={i + row * 5} /></g>;
              })}
            </g>
          ))}
          <path d={wLine([-W + 40, -640], [-W + 120, -440], 660, 2)} stroke="#FFFFFF" strokeWidth={14} strokeLinecap="round" fill="none" />
          <path d={wLine([-W + 180, -640], [-W + 230, -520], 661, 2)} stroke="#FFFFFF" strokeWidth={9} strokeLinecap="round" fill="none" />
          <path d={wRect(-W - 4, -684, 448, 30, 662, 2)} fill="#C9945A" stroke={CU.ink} strokeWidth={LW} />
        </g>
      )}
      {/* money tin on the left end of the ledge */}
      <g transform={`translate(${tinX} -424)`}><MoneyTin fill={tin} t={t} /></g>
      {/* board on two posts above the case */}
      <path d={wLine([-W + 40, -684], [-W + 40, -800], 670, 1.5)} stroke={CU.ink} strokeWidth={12} fill="none" />
      <path d={wLine([W - 200, -684], [W - 200, -800], 671, 1.5)} stroke={CU.ink} strokeWidth={12} fill="none" />
      {board && <g transform="translate(-40 -860)">{board}</g>}
    </g>
  );
};

/** Biscuit-tin money box (base at 0,0). fill 0..1 = coins inside; > 1 = overflowing heap on top. */
export const MoneyTin: React.FC<{fill: number; t: number}> = ({fill}) => {
  const f = Math.max(0, fill);
  const over = Math.max(0, f - 1);
  const n = Math.round(Math.min(1, f) * 6);
  const heap = Math.round(over * 16);
  return (
    <g>
      {Array.from({length: heap}, (_, i) => {
        const row = Math.floor(Math.sqrt(i * 2));
        const x = (rnd(i * 4.1) - 0.5) * (110 - row * 18), y = -116 - row * 16 - rnd(i) * 8;
        return <ellipse key={`h${i}`} cx={x} cy={y} rx={22} ry={9} fill={i % 3 ? CU.gold : CU.goldLight} stroke={CU.ink} strokeWidth={3.5} />;
      })}
      <path d={wRect(-70, -110, 140, 110, 680, 2)} fill="#D9433A" stroke={CU.ink} strokeWidth={LW - 1} />
      <path d={wRect(-56, -86, 112, 60, 681, 1.5)} fill="#FFF6E2" stroke={CU.ink} strokeWidth={4} />
      <text x={0} y={-44} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: 34}} fill={CU.ink}>Rp</text>
      {Array.from({length: n}, (_, i) => (
        <ellipse key={i} cx={-40 + (i % 3) * 40} cy={-112 - Math.floor(i / 3) * 6} rx={22} ry={8} fill={CU.gold} stroke={CU.ink} strokeWidth={3.5} />
      ))}
    </g>
  );
};

/** A coin with a deadpan face (sheepish when look < 0): dot eyes, flat mouth, optional sweat drop. Centre 0,0. */
export const CoinFace: React.FC<{r: number; gaze?: Pt; sweat?: number; seed?: number}> = ({r, gaze = [0, 0], sweat = 0, seed = 1}) => (
  <g>
    <path d={wEll(0, 0, r, r, seed + 560, 0.03)} fill={CU.gold} stroke={CU.ink} strokeWidth={LW - 1} />
    <path d={wEll(0, 0, r * 0.72, r * 0.72, seed + 561, 0.04)} fill="none" stroke={CU.goldDark} strokeWidth={Math.max(3, r * 0.1)} />
    <path d={wEll(r * 0.28, -r * 0.3, r * 0.16, r * 0.1, seed + 562)} fill={CU.goldLight} transform={`rotate(-30 ${r * 0.28} ${-r * 0.3})`} />
    {[-0.28, 0.24].map((x, i) => <circle key={i} cx={(x + gaze[0] * 0.14) * r} cy={(-0.08 + gaze[1] * 0.12) * r} r={r * 0.085} fill={CU.ink} />)}
    <path d={`M ${(-0.16 + gaze[0] * 0.1) * r} ${0.3 * r} L ${(0.14 + gaze[0] * 0.1) * r} ${0.28 * r}`} stroke={CU.ink} strokeWidth={Math.max(3, r * 0.08)} strokeLinecap="round" />
    {sweat > 0.01 && (
      <path d="M 0 -24 Q 15 2 0 13 Q -15 2 0 -24 Z" transform={`translate(${r * 0.78} ${-r * 0.55 + sweat * r * 0.5}) scale(${(r / 60) * ae.back(sweat, 0, 0.3) * (1 - ae.in(sweat, 0.85, 1))})`}
        fill="#8FD3F5" stroke={CU.ink} strokeWidth={4.5} strokeLinejoin="round" />
    )}
  </g>
);

// ===================================================================== island
export const SEA = '#CDEBF7', SEA_D = '#9ED4EC', SAND = '#F3D79A', SAND_D = '#DDB66E';
/** Outlined sea blob with wave ticks (flat). */
export const Sea: React.FC<{cx: number; cy: number; rx: number; ry: number; t: number}> = ({cx, cy, rx, ry, t}) => (
  <g>
    <path d={wEll(cx, cy, rx, ry, 700, 0.03, 22)} fill={SEA} stroke={CU.ink} strokeWidth={LW + 1} />
    {Array.from({length: 14}, (_, i) => {
      const a = rnd(i * 5.3) * Math.PI * 2, r = 0.45 + rnd(i * 2.1) * 0.45;
      const x = cx + Math.cos(a) * rx * r + wiggle(t, 0.25, 8, i), y = cy + Math.sin(a) * ry * r;
      return <path key={i} d={`M ${x - 26} ${y} q 13 -12 26 0 q 13 -12 26 0`} fill="none" stroke={SEA_D} strokeWidth={7} strokeLinecap="round" />;
    })}
  </g>
);
/** Sand island: top surface + a darker flat front band. */
export const IslandLand: React.FC<{cx: number; cy: number; rx: number; ry: number}> = ({cx, cy, rx, ry}) => (
  <g>
    <path d={wEll(cx, cy + 46, rx * 1.01, ry, 710, 0.025, 20)} fill={SAND_D} stroke={CU.ink} strokeWidth={LW} />
    <path d={wEll(cx, cy, rx, ry, 711, 0.025, 20)} fill={SAND} stroke={CU.ink} strokeWidth={LW} />
    {Array.from({length: 18}, (_, i) => {
      const a = rnd(i * 3.7) * Math.PI * 2, r = rnd(i * 1.3) * 0.8;
      return <path key={i} d={`M ${cx + Math.cos(a) * rx * r - 8} ${cy + Math.sin(a) * ry * r} l 16 -2`} stroke={SAND_D} strokeWidth={6} strokeLinecap="round" />;
    })}
  </g>
);
/** Coconut (brown, three-eyes dimple). face: deadpan dot eyes + flat mouth. */
export const Coconut: React.FC<{r?: number; seed?: number; face?: boolean; blink?: number; gaze?: Pt}> = ({r = 40, seed = 1, face, blink = 0, gaze = [0, 0]}) => (
  <g>
    <path d={wEll(0, 0, r, r * 0.94, 720 + (seed % 7), 0.05)} fill="#8A5A33" stroke={CU.ink} strokeWidth={LW - 1} />
    <path d={wEll(r * 0.22, -r * 0.2, r * 0.52, r * 0.46, 730 + (seed % 5), 0.06)} fill="#A9744A" />
    {!face && [[-0.18, -0.42], [0.08, -0.5], [-0.04, -0.28]].map(([x, y], i) => <circle key={i} cx={x * r} cy={y * r} r={r * 0.07} fill="#4A2E1A" />)}
    {face && (
      <g>
        {[-0.3, 0.22].map((x, i) => <ellipse key={i} cx={(x + gaze[0] * 0.06) * r} cy={(-0.08 + gaze[1] * 0.05) * r} rx={r * 0.09} ry={r * 0.09 * Math.max(0.15, 1 - blink)} fill={CU.ink} />)}
        <path d={`M ${-0.16 * r} ${0.3 * r} L ${0.12 * r} ${0.3 * r}`} stroke={CU.ink} strokeWidth={Math.max(3, r * 0.06)} strokeLinecap="round" />
      </g>
    )}
  </g>
);
/** Pyramid pile of n coconuts, base centre at 0,0. */
export const CoconutPile: React.FC<{n: number; r?: number; face?: boolean; t?: number; hide?: number}> = ({n, r = 40, face, t = 0, hide = 0}) => {
  const out: React.ReactNode[] = [];
  let i = 0;
  const rows = [4, 3, 2, 1];
  for (let row = 0; row < rows.length && i < n; row++) {
    for (let k = 0; k < rows[row] && i < n; k++, i++) {
      if (i < hide) continue;
      const x = (k - (rows[row] - 1) / 2) * r * 1.9, y = -r * 0.9 - row * r * 1.55;
      const bl = face ? blinkCoco(t, i) : 0;
      out.push(<g key={i} transform={`translate(${x} ${y})`}><Coconut r={r} seed={i + 1} face={face} blink={bl} gaze={[Math.sin(i * 1.3) * 0.4, 0]} /></g>);
    }
  }
  return <g>{out}</g>;
};
const blinkCoco = (t: number, i: number) => {
  const per = 2.6 + (i % 4) * 0.7, ph = (t + i * 0.83) % per;
  return ph < 0.1 ? Math.sin((ph / 0.1) * Math.PI) : 0;
};
/** Palm tree, base at (0,0), height h; fronds sway gently. */
export const Palm: React.FC<{h?: number; t: number; lean?: number; seed?: number; coconuts?: number}> = ({h = 520, t, lean = 8, seed = 1, coconuts = 3}) => {
  const segs = 7;
  const top: Pt = [Math.sin((lean * Math.PI) / 180) * h, -h];
  const sway = wiggle(t, 0.22, 3, seed);
  return (
    <g>
      {Array.from({length: segs}, (_, i) => {
        const k0 = i / segs, k1 = (i + 1) / segs;
        const p0: Pt = [top[0] * k0 * k0, top[1] * k0], p1: Pt = [top[0] * k1 * k1, top[1] * k1];
        return <path key={i} d={wob(`palmseg${seed}-${i}-${h}`, [[p0[0] - 26 + i, p0[1]], [p1[0] - 22 + i, p1[1]], [p1[0] + 22 - i, p1[1]], [p0[0] + 26 - i, p0[1]]], seed * 10 + i, 1.5)}
          fill={i % 2 ? '#B9814F' : '#C9945A'} stroke={CU.ink} strokeWidth={LW - 1} strokeLinejoin="round" />;
      })}
      <g transform={`translate(${top[0]} ${top[1]}) rotate(${sway})`}>
        {[-150, -110, -70, -30, 10, 200, 160].map((a, i) => {
          const L = 230 - (i % 3) * 20;
          const rad = (a * Math.PI) / 180;
          const tip: Pt = [Math.cos(rad) * L, Math.sin(rad) * L * 0.8 + 70];
          const mid: Pt = [Math.cos(rad) * L * 0.55, Math.sin(rad) * L * 0.4 - 30];
          return (
            <path key={i} d={wob(`frond${seed}-${i}`, [[0, 0], [mid[0] - 22 * Math.sin(rad), mid[1] - 26], tip, [mid[0] + 22 * Math.sin(rad), mid[1] + 20]], seed * 20 + i, 2)}
              fill={i % 2 ? '#3FA34D' : '#2E8A3C'} stroke={CU.ink} strokeWidth={LW - 1} strokeLinejoin="round" />
          );
        })}
        {Array.from({length: coconuts}, (_, i) => <g key={i} transform={`translate(${-34 + i * 30} ${30 + (i % 2) * 10})`}><Coconut r={24} seed={i + 3} /></g>)}
      </g>
    </g>
  );
};
/** Warung stand: table, two posts, striped awning, hanging sign slot. Origin = ground centre; table top at y −top. */
export const Stall: React.FC<{w?: number; top?: number; h?: number; sign?: React.ReactNode; children?: React.ReactNode; signY?: number}> = ({w = 300, top = 150, h = 430, sign, children, signY}) => (
  <g>
    <path d={wLine([-w / 2 + 16, -top], [-w / 2 + 16, -h], 740, 1.5)} stroke={CU.ink} strokeWidth={16} strokeLinecap="round" fill="none" />
    <path d={wLine([w / 2 - 16, -top], [w / 2 - 16, -h], 741, 1.5)} stroke={CU.ink} strokeWidth={16} strokeLinecap="round" fill="none" />
    <path d={wLine([-w / 2 + 16, -top], [-w / 2 + 16, -h], 740, 1.5)} stroke="#C9945A" strokeWidth={6} strokeLinecap="round" fill="none" />
    <path d={wLine([w / 2 - 16, -top], [w / 2 - 16, -h], 741, 1.5)} stroke="#C9945A" strokeWidth={6} strokeLinecap="round" fill="none" />
    {/* awning: stripes + scalloped edge */}
    <defs><clipPath id={`cu-awn-${w}`}><path d={`M ${-w / 2 - 30} ${-h - 70} L ${w / 2 + 30} ${-h - 70} L ${w / 2 + 40} ${-h + 10} L ${-w / 2 - 40} ${-h + 10} Z`} /></clipPath></defs>
    <path d={`M ${-w / 2 - 30} ${-h - 70} L ${w / 2 + 30} ${-h - 70} L ${w / 2 + 40} ${-h + 10} L ${-w / 2 - 40} ${-h + 10} Z`} fill="#FFFFFF" />
    <g clipPath={`url(#cu-awn-${w})`}>
      {Array.from({length: 9}, (_, i) => <rect key={i} x={-w / 2 - 40 + i * ((w + 80) / 8) - 14} y={-h - 80} width={(w + 80) / 16} height={100} fill="#E0392D" transform={`skewX(${(i - 4) * 2})`} />)}
    </g>
    <path d={wob(`awn${w}`, [[-w / 2 - 30, -h - 70], [w / 2 + 30, -h - 70], [w / 2 + 40, -h + 10], [-w / 2 - 40, -h + 10]], 742, 1.5)} fill="none" stroke={CU.ink} strokeWidth={LW} strokeLinejoin="round" />
    {Array.from({length: 6}, (_, i) => {
      const x0 = -w / 2 - 40 + (i * (w + 80)) / 6, x1 = x0 + (w + 80) / 6;
      return <path key={`s${i}`} d={`M ${x0} ${-h + 10} Q ${(x0 + x1) / 2} ${-h + 46} ${x1} ${-h + 10} Z`} fill={i % 2 ? '#E0392D' : '#FFFFFF'} stroke={CU.ink} strokeWidth={5} strokeLinejoin="round" />;
    })}
    {sign && <g transform={`translate(0 ${signY ?? -h + 100})`}>{sign}</g>}
    {children}
    {/* table */}
    <path d={wRect(-w / 2, -top, w, 36, 743, 2)} fill="#C9945A" stroke={CU.ink} strokeWidth={LW} />
    <path d={wRect(-w / 2 + 10, -top + 36, w - 20, top - 46, 744, 2)} fill="#B9814F" stroke={CU.ink} strokeWidth={LW - 1} />
    {[-0.25, 0, 0.25].map((k, i) => <path key={i} d={wLine([k * w, -top + 46], [k * w, -16], 745 + i, 1.5)} stroke="#8A5A33" strokeWidth={5} fill="none" />)}
  </g>
);
/** Thatched hut on short stilts (village filler). */
export const Hut: React.FC<{s?: number}> = ({s = 1}) => (
  <g transform={`scale(${s})`}>
    {[-90, 90].map((x, i) => <path key={i} d={wLine([x, 0], [x, -70], 760 + i, 1)} stroke={CU.ink} strokeWidth={14} fill="none" strokeLinecap="round" />)}
    <path d={wRect(-120, -230, 240, 160, 762, 2)} fill="#E8C48A" stroke={CU.ink} strokeWidth={LW} />
    {[-80, -40, 0, 40, 80].map((x, i) => <path key={i} d={wLine([x, -224], [x, -76], 763 + i, 1.5)} stroke="#C99A5A" strokeWidth={5} fill="none" />)}
    <path d={wRect(-30, -170, 60, 100, 770, 1.5)} fill="#6E4428" stroke={CU.ink} strokeWidth={LW - 1} />
    <path d={wob('hutroof', [[-170, -210], [0, -340], [170, -210], [120, -200], [0, -214], [-120, -200]], 771, 3)} fill="#D9A84E" stroke={CU.ink} strokeWidth={LW} strokeLinejoin="round" />
    {[-110, -60, -10, 40, 90].map((x, i) => <path key={`r${i}`} d={wLine([x * 0.5, -310 + Math.abs(x) * 0.2], [x, -214], 772 + i, 2)} stroke="#B9873A" strokeWidth={5} fill="none" />)}
  </g>
);

// ===================================================================== money machines
/** Comically big iron printing press. Origin = ground centre (~340 wide, ~470 tall at s 1).
 *  plate 0..1 = platen down, wheel = handwheel angle (deg), lever 0..1 = pulled, cover 0..1 = cloth flown off. */
export const PrintPress: React.FC<{plate?: number; wheel?: number; lever?: number; cover?: number; t: number}> = ({plate = 0, wheel = 0, lever = 0, cover = 1}) => {
  const IR = '#46586B', IR_D = '#33414F', IR_L = '#6A8096';
  const py = -330 + plate * 70;
  const la = -35 - lever * 75; // lever angle: rest up-left (−35°) → pulled down-left (−110°)
  return (
    <g>
      {/* lever on the left */}
      <g transform={`translate(-170 -250) rotate(${la})`}>
        <path d="M 0 0 L 0 -190" stroke={CU.ink} strokeWidth={22} strokeLinecap="round" />
        <path d="M 0 0 L 0 -190" stroke={IR_L} strokeWidth={10} strokeLinecap="round" />
        <path d={wEll(0, -205, 26, 26, 801)} fill={CU.red} stroke={CU.ink} strokeWidth={LW - 1} />
      </g>
      {/* frame */}
      <path d={wRect(-200, -60, 400, 60, 802, 2)} fill={IR_D} stroke={CU.ink} strokeWidth={LW} />
      <path d={wRect(-170, -470, 60, 420, 803, 2)} fill={IR} stroke={CU.ink} strokeWidth={LW} />
      <path d={wRect(110, -470, 60, 420, 804, 2)} fill={IR} stroke={CU.ink} strokeWidth={LW} />
      <path d={wRect(-190, -500, 380, 64, 805, 2)} fill={IR} stroke={CU.ink} strokeWidth={LW} />
      <path d={wRect(-40, -536, 80, 40, 806, 1.5)} fill={IR_D} stroke={CU.ink} strokeWidth={LW - 1} />
      {/* screw + platen */}
      <path d={`M 0 -500 L 0 ${py}`} stroke={CU.ink} strokeWidth={30} />
      <path d={`M 0 -500 L 0 ${py}`} stroke={IR_L} strokeWidth={16} strokeDasharray="8 8" />
      <path d={wRect(-116, py, 232, 44, 807, 1.5)} fill={IR_L} stroke={CU.ink} strokeWidth={LW} />
      {/* bed with a coin plate */}
      <path d={wRect(-116, -160, 232, 50, 808, 1.5)} fill={IR_D} stroke={CU.ink} strokeWidth={LW} />
      {[-60, 0, 60].map((x, i) => <ellipse key={i} cx={x} cy={-162} rx={24} ry={8} fill={CU.gold} stroke={CU.ink} strokeWidth={4} />)}
      {/* rivets + plate */}
      {[[-140, -440], [140, -440], [-140, -90], [140, -90]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={7} fill={CU.ink} />)}
      <path d={wRect(-70, -110, 140, 40, 809, 1.5)} fill={CU.gold} stroke={CU.ink} strokeWidth={5} />
      <text x={0} y={-80} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: 30}} fill={CU.ink}>CETAK</text>
      {/* chute on the right */}
      <path d={wob('chute', [[170, -200], [250, -170], [290, -120], [270, -100], [170, -140]], 810, 2)} fill={IR_D} stroke={CU.ink} strokeWidth={LW} strokeLinejoin="round" />
      {/* handwheel */}
      <g transform={`translate(205 -360) rotate(${wheel})`}>
        <path d={wEll(0, 0, 88, 88, 811)} fill="none" stroke={CU.ink} strokeWidth={26} />
        <path d={wEll(0, 0, 88, 88, 811)} fill="none" stroke={IR_L} strokeWidth={12} />
        {[0, 60, 120].map((r) => <path key={r} d="M -84 0 L 84 0" transform={`rotate(${r})`} stroke={CU.ink} strokeWidth={10} />)}
        <path d={wEll(0, 0, 20, 20, 812)} fill={CU.red} stroke={CU.ink} strokeWidth={5} />
        <path d="M 84 0 L 120 0" stroke={CU.ink} strokeWidth={16} strokeLinecap="round" />
      </g>
      {/* cloth cover (flies off up-right as cover → 1) */}
      {cover < 1 && (
        <g transform={`translate(${cover * 520} ${-cover * 700}) rotate(${cover * 70}) scale(${1 - cover * 0.3})`}>
          <path d={wob('cloth', [[-240, 0], [-230, -260], [-180, -470], [-40, -570], [120, -560], [220, -470], [250, -250], [240, 0], [140, -20], [40, 4], [-80, -16]], 813, 4)}
            fill="#E6E0D2" stroke={CU.ink} strokeWidth={LW} strokeLinejoin="round" />
          {[[-140, -60, -110, -420], [-20, -20, 10, -520], [110, -40, 150, -440]].map(([x1, y1, x2, y2], i) => (
            <path key={i} d={wLine([x1, y1], [x2, y2], 814 + i, 6, 3)} stroke="#C9C0AC" strokeWidth={8} fill="none" strokeLinecap="round" />
          ))}
        </g>
      )}
    </g>
  );
};
/** Heap of coins (side view), base centre 0,0. n = coins in it (grows by rows). */
export const CoinHeap: React.FC<{n: number; w?: number; seed?: number}> = ({n, w = 260, seed = 1}) => {
  const out: React.ReactNode[] = [];
  let i = 0;
  for (let row = 0; i < n; row++) {
    const per = Math.max(1, Math.round((w / 46) * (1 - row * 0.16)));
    for (let k = 0; k < per && i < n; k++, i++) {
      const x = (k - (per - 1) / 2) * 44 + (rnd(seed + i * 1.7) - 0.5) * 10, y = -10 - row * 15 + (rnd(seed + i * 2.9) - 0.5) * 6;
      out.push(<ellipse key={i} cx={x} cy={y} rx={24} ry={9} fill={i % 4 === 0 ? CU.goldDark : i % 2 ? CU.gold : CU.goldLight} stroke={CU.ink} strokeWidth={3.5} />);
    }
  }
  return <g>{out}</g>;
};
/** A coin flying along a ballistic arc from a to b over [t0, t0+dur]; spins (scaleX = cos). Returns null outside. */
export const CoinArc: React.FC<{t: number; t0: number; dur?: number; a: Pt; b: Pt; hop?: number; r?: number; seed?: number}> = ({t, t0, dur = 0.45, a, b, hop = 160, r = 26, seed = 1}) => {
  if (t < t0 || t > t0 + dur) return null;
  const q = (t - t0) / dur;
  const x = a[0] + (b[0] - a[0]) * q, y = a[1] + (b[1] - a[1]) * q - Math.sin(q * Math.PI) * hop;
  const spin = Math.cos(((t - t0) * 1.4 + seed * 0.3) * Math.PI * 2); // ≤ 1.4 turns/s — faster reads as flicker
  return <g transform={`translate(${x} ${y}) scale(${Math.max(0.15, Math.abs(spin))} 1)`}><Coin r={r} seed={seed} /></g>;
};

// ===================================================================== comedy pieces
/** Cartoon fight cloud: lobes breathe smoothly, fists/feet/stars/coins poke out and retract (no strobing). */
export const Scramble: React.FC<{t: number; at: number; r?: number; seed?: number; items?: Array<'fist' | 'foot' | 'star' | 'coin' | 'coco' | 'head'>}> = ({
  t, at, r = 200, seed = 1, items = ['fist', 'star', 'foot', 'coin', 'coco', 'fist', 'head', 'star', 'coin'],
}) => {
  if (t < at) return null;
  const grow = ae.back(t, at, at + 0.35);
  const lobes = Array.from({length: 9}, (_, i) => {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const rr = r * (0.48 + 0.1 * Math.sin(t * 2 * Math.PI * 1.6 + i * 1.9 + seed));
    return {x: Math.cos(a) * r * 0.62, y: Math.sin(a) * r * 0.42, rr};
  });
  const pokes = items.map((kind, i) => {
    const per = 0.9 + (i % 3) * 0.17;
    const ph = ((t - at) / per + i * 0.37) % 1;
    const out = Math.sin(clamp01(ph) * Math.PI) ** 0.7;
    const a = (i / items.length) * Math.PI * 2 + 0.5 + Math.floor((t - at) / per + i * 0.37) * 1.1;
    return {kind, a, out};
  });
  return (
    <g transform={`scale(${grow})`}>
      {pokes.map((p, i) => {
        const d = r * (0.8 + 0.62 * p.out); // lobes reach ~1.1 r: pokes must clear them to read
        const x = Math.cos(p.a) * d, y = Math.sin(p.a) * d * 0.7;
        const rot = (p.a * 180) / Math.PI;
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            {p.kind === 'fist' && <g transform={`rotate(${rot})`}><path d={`M ${-r * 0.4} 0 L 0 0`} stroke={CU.ink} strokeWidth={46} strokeLinecap="round" /><path d={`M ${-r * 0.4} 0 L 0 0`} stroke="#A9714A" strokeWidth={32} strokeLinecap="round" /><path d={wEll(4, 0, 30, 27, 900 + i)} fill="#A9714A" stroke={CU.ink} strokeWidth={LW} /></g>}
            {p.kind === 'foot' && <g transform={`rotate(${rot})`}><path d={`M ${-r * 0.4} 0 L 0 0`} stroke={CU.ink} strokeWidth={50} strokeLinecap="round" /><path d={`M ${-r * 0.4} 0 L 0 0`} stroke="#A9714A" strokeWidth={36} strokeLinecap="round" /><path d={wEll(10, 0, 40, 22, 910 + i)} fill="#7C4E2F" stroke={CU.ink} strokeWidth={LW} /></g>}
            {p.kind === 'star' && <path d="M 0 -34 L 9 -10 L 34 -10 L 14 6 L 22 32 L 0 16 L -22 32 L -14 6 L -34 -10 L -9 -10 Z" transform={`rotate(${rot + t * 60}) scale(${0.6 + 0.5 * p.out})`} fill={CU.gold} stroke={CU.ink} strokeWidth={5} strokeLinejoin="round" />}
            {p.kind === 'coin' && <g transform={`scale(${(0.6 + 0.4 * p.out) * Math.max(0.2, Math.abs(Math.cos(t * 5 + i)))} ${0.6 + 0.4 * p.out})`}><Coin r={30} seed={920 + i} /></g>}
            {p.kind === 'coco' && <g transform={`rotate(${t * 90 + i * 40})`}><Coconut r={30} seed={i} /></g>}
            {p.kind === 'head' && <g transform={`rotate(${rot - 90}) scale(0.9)`}><path d={wEll(0, 0, 46, 40, 930 + i)} fill="#A9714A" stroke={CU.ink} strokeWidth={LW} /><path d={wEll(20, 6, 22, 24, 931 + i)} fill="#7C4E2F" /><circle cx={-6} cy={-6} r={5} fill={CU.ink} /><circle cx={14} cy={-8} r={5} fill={CU.ink} /></g>}
          </g>
        );
      })}
      {lobes.map((l, i) => <circle key={`o${i}`} cx={l.x} cy={l.y} r={l.rr + LW} fill={CU.ink} />)}
      {lobes.map((l, i) => <circle key={`f${i}`} cx={l.x} cy={l.y} r={l.rr} fill={i % 3 === 0 ? '#F1EEE8' : '#FFFFFF'} />)}
      <circle cx={0} cy={0} r={r * 0.5} fill="#FFFFFF" />
      {[0, 1, 2].map((k) => {
        const a = t * 2.2 + k * 2.1;
        return <path key={`sw${k}`} d={`M ${Math.cos(a) * r * 0.3} ${Math.sin(a) * r * 0.2} q 30 -30 60 0`} transform={`rotate(${(a * 180) / Math.PI})`} stroke={CU.greyLine} strokeWidth={7} fill="none" strokeLinecap="round" />;
      })}
    </g>
  );
};
/** Thought bubble (scalloped cloud) with trailing dots toward `tail` (relative). Springs in on q (0..1+). */
export const ThinkBubble: React.FC<{w: number; h: number; q: number; tail: Pt; children?: React.ReactNode; seed?: number}> = ({w, h, q, tail, children, seed = 1}) => {
  if (q <= 0.001) return null;
  const n = 12;
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([Math.cos(a) * w * 0.5, Math.sin(a) * h * 0.5]);
  }
  let d = '';
  for (let i = 0; i < n; i++) {
    const p0 = pts[i], p1 = pts[(i + 1) % n];
    const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
    const bulge = 1.16 + (rnd(seed + i) - 0.5) * 0.08;
    d += `${i === 0 ? `M ${p0[0].toFixed(1)} ${p0[1].toFixed(1)}` : ''} Q ${(mx * bulge).toFixed(1)} ${(my * bulge).toFixed(1)} ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}`;
  }
  const sc = Math.max(0, q);
  return (
    <g>
      {[0.92, 0.72, 0.5].map((k, i) => {
        const v = clamp01(q * 3 - i * 0.5);
        const x = tail[0] * k, y = tail[1] * k;
        return v > 0 ? <path key={i} d={wEll(0, 0, 10 + i * 8, 9 + i * 7, 950 + i)} transform={`translate(${x} ${y}) scale(${v})`} fill="#FFFFFF" stroke={CU.ink} strokeWidth={LW - 1} /> : null;
      })}
      <g transform={`scale(${sc})`}>
        <path d={d + ' Z'} fill="#FFFFFF" stroke={CU.ink} strokeWidth={LW} strokeLinejoin="round" />
        {children}
      </g>
    </g>
  );
};
/** Ribbon banner with folded tails; unfurls from the centre (q 0..1). */
export const Ribbon: React.FC<{w: number; h?: number; q: number; color?: string; dark?: string; children?: React.ReactNode; seed?: number}> = ({w, h = 130, q, color = CU.red, dark = '#A8261D', children, seed = 1}) => {
  if (q <= 0.001) return null;
  const sx = ae.out(q, 0, 1);
  const tailQ = clamp01((q - 0.55) / 0.45);
  return (
    <g>
      {[-1, 1].map((k) => (
        <g key={k} transform={`translate(${k * (w / 2 - 20) * sx} 30) scale(${k * tailQ} ${tailQ})`}>
          <path d={wob(`rtail${seed}`, [[0, -h / 2], [140, -h / 2], [100, 0], [140, h / 2], [0, h / 2]], seed + 960, 2)} fill={dark} stroke={CU.ink} strokeWidth={LW} strokeLinejoin="round" />
        </g>
      ))}
      <g transform={`scale(${sx} 1)`}>
        <path d={wRect(-w / 2, -h / 2, w, h, seed + 961, 2.5)} fill={color} stroke={CU.ink} strokeWidth={LW} />
        <path d={wLine([-w / 2 + 20, -h / 2 + 16], [w / 2 - 20, -h / 2 + 16], seed + 962, 1.5)} stroke="#FFFFFF" strokeWidth={5} fill="none" opacity={0.5} />
      </g>
      <g opacity={clamp01((q - 0.4) / 0.3)}>{children}</g>
    </g>
  );
};
/** Paper confetti burst from (0,0) at `at`: up-and-out, gravity + drag, flips (scaleY = cos), settles out of frame. */
export const Confetti: React.FC<{t: number; at: number; n?: number; seed?: number; spread?: number; power?: number; dir?: number; life?: number}> = ({t, at, n = 34, seed = 1, spread = 1.2, power = 1400, dir = -Math.PI / 2, life = 3}) => {
  if (t < at || t > at + life) return null;
  const dt = t - at;
  const fade = 1 - ae.ease(dt, life - 0.6, life);
  const cols = [CU.red, CU.green, CU.gold, '#3E8ED0', '#E07AA0'];
  return (
    <g opacity={fade}>
      {Array.from({length: n}, (_, i) => {
        const a = dir + (rnd(seed + i * 1.3) - 0.5) * spread;
        const v = power * (0.55 + rnd(seed + i * 2.7) * 0.6);
        const k = 2.2; // drag
        const e = (1 - Math.exp(-k * dt)) / k;
        const x = Math.cos(a) * v * e + wiggle(t, 0.7, 26, i) * clamp01(dt * 2);
        const y = Math.sin(a) * v * e + 520 * (dt - e) / k * 1.6;
        const flip = Math.cos(t * (5 + rnd(i) * 4) + i);
        return <rect key={i} x={-12} y={-7} width={24} height={14} rx={2} transform={`translate(${x} ${y}) rotate(${i * 37 + t * 140 * (i % 2 ? 1 : -1)}) scale(1 ${Math.max(0.12, Math.abs(flip))})`}
          fill={cols[i % cols.length]} stroke={CU.ink} strokeWidth={3} />;
      })}
    </g>
  );
};
/** Cartoon poof (casting swap / landing): ring of puffs that swell and shrink over 0.45 s. */
export const Poof: React.FC<{t: number; at: number; r?: number}> = ({t, at, r = 90}) => {
  const q = (t - at) / 0.45;
  if (q <= 0 || q >= 1) return null;
  const sw = Math.sin(q * Math.PI);
  return (
    <g>
      {Array.from({length: 7}, (_, i) => {
        const a = (i / 7) * Math.PI * 2;
        const d = r * (0.35 + q * 0.75);
        return <path key={i} d={wEll(0, 0, r * 0.32, r * 0.3, 970 + i)} transform={`translate(${Math.cos(a) * d} ${Math.sin(a) * d * 0.8}) scale(${sw})`} fill="#FFFFFF" stroke={CU.ink} strokeWidth={LW - 1} />;
      })}
    </g>
  );
};
/** A hand-lettered mark ("!", "?", "✓") that springs in. */
export const Mark: React.FC<{t: number; at: number; x: number; y: number; text?: string; size?: number; rot?: number; out?: number; color?: string}> = ({
  t, at, x, y, text = '!', size = 130, rot = 0, out, color = CU.ink,
}) => {
  if (t < at) return null;
  const oq = out !== undefined ? ae.in(t, out, out + 0.18) : 0;
  if (oq >= 1) return null;
  const v = ae.spring(t, at, 1.3);
  return (
    <g transform={`translate(${x} ${y + Math.sin((t - at) * 2.2) * 4}) rotate(${rot + (1 - clamp01(v)) * -16}) scale(${Math.max(0, v) * (1 - oq)})`}>
      <text x={0} y={size * 0.35} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: size}} fill={color} stroke="#FFFFFF" strokeWidth={12} paintOrder="stroke" strokeLinejoin="round">{text}</text>
    </g>
  );
};
/** Rubber stamp frame (double border) around children; place inside <Slam>. */
export const StampBox: React.FC<{w: number; h: number; color?: string; children?: React.ReactNode; seed?: number}> = ({w, h, color = CU.green, children, seed = 1}) => (
  <g>
    <path d={wRect(-w / 2, -h / 2, w, h, seed + 980, 3)} fill="#FFFFFF" stroke={color} strokeWidth={12} />
    <path d={wRect(-w / 2 + 16, -h / 2 + 16, w - 32, h - 32, seed + 981, 2)} fill="none" stroke={color} strokeWidth={5} />
    {children}
  </g>
);
/** Mock-epic flat rays (pale wedges, rotating slowly) — no glow. */
export const Rays: React.FC<{t: number; r: number; q: number; n?: number; color?: string}> = ({t, r, q, n = 12, color = '#FFF0B3'}) => {
  if (q <= 0.001) return null;
  return (
    <g transform={`rotate(${t * 9}) scale(${ae.out(q, 0, 1)})`}>
      {Array.from({length: n}, (_, i) => {
        const a0 = (i / n) * Math.PI * 2, a1 = a0 + Math.PI / n;
        return <path key={i} d={`M 0 0 L ${Math.cos(a0) * r} ${Math.sin(a0) * r} L ${Math.cos(a1) * r} ${Math.sin(a1) * r} Z`} fill={color} />;
      })}
    </g>
  );
};

// ===================================================================== data pieces
/** Tear-off calendar page (rings on top, red header). */
export const Calendar: React.FC<{w?: number; h?: number; head?: string; big: string; seed?: number; bigColor?: string}> = ({w = 300, h = 330, head = 'TAHUN', big, seed = 1, bigColor = CU.ink}) => (
  <g>
    <path d={wRect(-w / 2 + 10, -h / 2 + 12, w, h, seed + 990, 2.5)} fill={CU.grey} stroke={CU.ink} strokeWidth={LW} />
    <path d={wRect(-w / 2, -h / 2, w, h, seed + 991, 2.5)} fill="#FFFFFF" stroke={CU.ink} strokeWidth={LW} />
    <path d={wRect(-w / 2, -h / 2, w, 86, seed + 992, 2)} fill={CU.red} stroke={CU.ink} strokeWidth={LW} />
    <text x={0} y={-h / 2 + 62} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: 50}} fill="#FFFFFF">{head}</text>
    {[-0.3, 0, 0.3].map((k, i) => <path key={i} d={`M ${k * w} ${-h / 2 - 22} L ${k * w} ${-h / 2 + 18}`} stroke={CU.ink} strokeWidth={14} strokeLinecap="round" />)}
    <text x={0} y={h / 2 - 66} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: w * 0.4}} fill={bigColor}>{big}</text>
  </g>
);
/** Price tag (hole on the left, string up). Anchor = string top-left (0,0) hangs the tag. */
export const PriceTag: React.FC<{text: string; w?: number; h?: number; color?: string; seed?: number; fill?: string}> = ({text, w = 240, h = 120, color = CU.ink, seed = 1, fill = '#FFFFFF'}) => (
  <g>
    <path d={wob(`tag${w}${h}${seed}`, [[0, -h / 2], [w, -h / 2], [w, h / 2], [0, h / 2], [-h * 0.42, 0]], seed + 1000, 2)} fill={fill} stroke={CU.ink} strokeWidth={LW} strokeLinejoin="round" />
    <circle cx={-h * 0.12} cy={0} r={h * 0.1} fill="#FFFFFF" stroke={CU.ink} strokeWidth={5} />
    <text x={w * 0.46} y={h * 0.2} textAnchor="middle" style={{fontFamily: HAND, fontWeight: 700, fontSize: h * 0.56}} fill={color}>{text}</text>
  </g>
);
/** Round cartoon bomb. lit 0..1 fuse burning; defused → fuse stub + a small smoke curl. */
export const Bomb: React.FC<{t: number; r?: number; defused?: number}> = ({t, r = 110, defused = 0}) => {
  const fuseLen = 1 - defused * 0.5;
  return (
    <g>
      <path d={wEll(0, 0, r, r, 1010)} fill="#2A2A2A" stroke={CU.ink} strokeWidth={LW} />
      <path d={wEll(-r * 0.35, -r * 0.38, r * 0.22, r * 0.14, 1011)} fill="#5A5A5A" transform={`rotate(-30 ${-r * 0.35} ${-r * 0.38})`} />
      <path d={wRect(-r * 0.3, -r * 1.16, r * 0.6, r * 0.3, 1012, 1.5)} fill="#5A5A5A" stroke={CU.ink} strokeWidth={LW - 1} />
      <path d={`M 0 ${-r * 1.16} q ${r * 0.3 * fuseLen} ${-r * 0.4 * fuseLen} ${r * 0.6 * fuseLen} ${-r * 0.3 * fuseLen}`} fill="none" stroke="#8A6A3A" strokeWidth={10} strokeLinecap="round" />
      {defused < 0.5 ? (
        <g transform={`translate(${r * 0.6 * fuseLen} ${-r * 1.46 * 1}) rotate(${t * 240}) scale(${1 - defused * 2})`}>
          <path d="M 0 -30 L 8 -8 L 30 0 L 8 8 L 0 30 L -8 8 L -30 0 L -8 -8 Z" fill="#F6C431" stroke={CU.ink} strokeWidth={4.5} strokeLinejoin="round" />
          <path d="M 0 -14 L 4 -4 L 14 0 L 4 4 L 0 14 L -4 4 L -14 0 L -4 -4 Z" fill="#F28A2E" />
        </g>
      ) : (
        <path d={`M ${r * 0.3} ${-r * 1.4} q 20 -30 0 -54 q -20 -24 6 -50`} fill="none" stroke={CU.greyLine} strokeWidth={8} strokeLinecap="round" transform={`translate(0 ${-(t % 1) * 0})`} {...drawOn(clamp01((defused - 0.5) * 3))} />
      )}
    </g>
  );
};
/** Red-white flag on a pole, base at (0,0); waves smoothly. */
export const Flag: React.FC<{t: number; h?: number; w?: number}> = ({t, h = 420, w = 210}) => {
  const fh = w * 0.62;
  const wave = (x: number) => Math.sin(t * 2 * Math.PI * 0.6 - x / 60) * 10 * (x / w);
  const edge = (y: number) => Array.from({length: 8}, (_, i) => { const x = (i / 7) * w; return `${x.toFixed(1)},${(y + wave(x)).toFixed(1)}`; });
  const top = edge(-h + 10), mid = edge(-h + 10 + fh / 2), bot = edge(-h + 10 + fh);
  return (
    <g>
      <polygon points={[...top, ...mid.slice().reverse()].join(' ')} fill="#E0392D" />
      <polygon points={[...mid, ...bot.slice().reverse()].join(' ')} fill="#FFFFFF" />
      <polygon points={[...top, ...bot.slice().reverse()].join(' ')} fill="none" stroke={CU.ink} strokeWidth={LW} strokeLinejoin="round" />
      <path d={wLine([0, 0], [0, -h - 20], 1020, 1.5)} stroke={CU.ink} strokeWidth={16} strokeLinecap="round" fill="none" />
      <path d={wLine([0, 0], [0, -h - 20], 1020, 1.5)} stroke="#C9945A" strokeWidth={6} strokeLinecap="round" fill="none" />
      <circle cx={0} cy={-h - 28} r={14} fill={CU.gold} stroke={CU.ink} strokeWidth={5} />
    </g>
  );
};
/** Hand-drawn chart axes from origin o, width w, height h, drawn on with q. */
export const Axes: React.FC<{o: Pt; w: number; h: number; q: number; seed?: number}> = ({o, w, h, q, seed = 1}) => (
  <g fill="none" stroke={CU.ink} strokeWidth={9} strokeLinecap="round">
    <path d={wLine([o[0], o[1] + 10], [o[0], o[1] - h], seed + 1030, 2)} {...drawOn(ae.out(q, 0, 0.6))} />
    <path d={wLine([o[0] - 10, o[1]], [o[0] + w, o[1]], seed + 1031, 2)} {...drawOn(ae.out(q, 0.2, 1))} />
    {q > 0.6 && <path d={`M ${o[0] - 22} ${o[1] - h + 28} L ${o[0]} ${o[1] - h} L ${o[0] + 22} ${o[1] - h + 28}`} />}
    {q > 0.95 && <path d={`M ${o[0] + w - 28} ${o[1] - 22} L ${o[0] + w} ${o[1]} L ${o[0] + w - 28} ${o[1] + 22}`} />}
  </g>
);
/** Party popper cone held at its base (0,0), pointing up-right. */
export const Popper: React.FC = () => (
  <g transform="rotate(-35)">
    <path d={wob('popper', [[-26, 0], [26, 0], [12, -120], [-12, -120]], 1040, 1.5)} fill={CU.gold} stroke={CU.ink} strokeWidth={LW - 1} strokeLinejoin="round" />
    {[-90, -60, -30].map((y, i) => <path key={i} d={`M -18 ${y + 8} L 18 ${y - 8}`} stroke={CU.red} strokeWidth={8} />)}
    <path d={wEll(0, -122, 16, 6, 1041)} fill="#FFFFFF" stroke={CU.ink} strokeWidth={4} />
  </g>
);
/** Pointer stick held at its grip (0,0), pointing right. */
export const Pointer: React.FC<{len?: number}> = ({len = 260}) => (
  <g>
    <path d={`M -16 0 L ${len} 0`} stroke={CU.ink} strokeWidth={14} strokeLinecap="round" />
    <path d={`M -16 0 L ${len} 0`} stroke="#C9945A" strokeWidth={6} strokeLinecap="round" />
    <circle cx={len} cy={0} r={10} fill={CU.red} stroke={CU.ink} strokeWidth={4} />
  </g>
);

// ===================================================================== party pieces
/** Bunting: a sagging string of flat pennants from a to b; sways gently. */
export const Bunting: React.FC<{a: Pt; b: Pt; t: number; n?: number; sag?: number; seed?: number}> = ({a, b, t, n = 11, sag = 90, seed = 1}) => {
  const cols = [CU.red, CU.gold, CU.green, '#3E8ED0', '#E07AA0'];
  const at = (k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + Math.sin(k * Math.PI) * (sag + wiggle(t, 0.25, 6, seed))];
  const pts = Array.from({length: 25}, (_, i) => at(i / 24));
  return (
    <g>
      <path d={'M ' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L ')} fill="none" stroke={CU.ink} strokeWidth={6} strokeLinecap="round" />
      {Array.from({length: n}, (_, i) => {
        const k = (i + 0.5) / n;
        const p = at(k);
        const sw = wiggle(t, 0.4, 5, seed + i);
        return <path key={i} d="M -32 0 L 32 0 L 0 62 Z" transform={`translate(${p[0]} ${p[1]}) rotate(${sw})`} fill={cols[i % cols.length]} stroke={CU.ink} strokeWidth={5} strokeLinejoin="round" />;
      })}
    </g>
  );
};
/** Party balloon (flat, one hard highlight) on a wavy string; bobs slowly. Origin = string end. */
export const Balloon: React.FC<{t: number; color?: string; len?: number; seed?: number; r?: number}> = ({t, color = CU.red, len = 260, seed = 1, r = 70}) => {
  const bob = wiggle(t, 0.3, 10, seed), sway = wiggle(t, 0.22, 5, seed + 2);
  const top: Pt = [sway * 3, -len + bob];
  return (
    <g>
      <path d={`M 0 0 Q ${top[0] - 30} ${top[1] * 0.5} ${top[0]} ${top[1]}`} fill="none" stroke={CU.ink} strokeWidth={4} />
      <g transform={`translate(${top[0]} ${top[1]}) rotate(${sway})`}>
        <path d="M -10 4 L 10 4 L 0 -12 Z" fill={color} stroke={CU.ink} strokeWidth={4} strokeLinejoin="round" />
        <path d={wEll(0, -r * 1.12, r, r * 1.15, seed + 1100)} fill={color} stroke={CU.ink} strokeWidth={LW} />
        <path d={wEll(-r * 0.38, -r * 1.5, r * 0.16, r * 0.28, seed + 1101)} fill="#FFFFFF" transform={`rotate(25 ${-r * 0.38} ${-r * 1.5})`} />
      </g>
    </g>
  );
};
