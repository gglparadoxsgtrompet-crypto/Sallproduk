import React from 'react';
import {Easing, interpolate} from 'remotion';

// v1.19 motion layer — the pro motion-design feel shared by ORBIT / TAJUK / CUAN / KONGLO / BATIN (any look may use it).
// Pure functions of time (seconds). Import these instead of inventing per-look easing.
//
//   ae.ease(t, a, b)      Easy Ease (AE default F9): slow in, slow out
//   ae.out(t, a, b)       ease-out expo: fast start, long soft landing (slides, pushes, text in)
//   ae.in(t, a, b)        ease-in: leaving the frame
//   ae.back(t, a, b)      overshoot ~8 % then settle (pops, stamps)
//   ae.spring(t, a, k)    damped spring 0→1 starting at a (k = stiffness 0.6–1.6): squash/scale pops, settles
//   ae.antic(t, a, b)     anticipation: dips −10 % first, then goes (jumps, throws, whip moves)
//   stagger(i, step)      per-item offset for cascades (0.04–0.08 s per item reads as AE "sequence layers")
//   wiggle(t, freq, amp, seed)  smooth low-frequency drift (≤ 1.2 Hz) for idle/secondary motion — never jitter
//   follow(t, a, b, lag)  follow-through: same move delayed by `lag` (hair, tails, hanging labels)
//   <MotionBlur t active render={(tt) => <Scene t={tt}/>} />  sub-frame motion blur (render-prop, NOT children; only while
//                         something moves fast — keep the background inside the rendered scene)

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const EASE = Easing.bezier(0.33, 0, 0.67, 1);
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const IN = Easing.bezier(0.7, 0, 0.84, 0);
const BACK = Easing.bezier(0.34, 1.45, 0.64, 1);
const ANTIC = Easing.bezier(0.6, -0.45, 0.35, 1.0);

const mk = (e: (x: number) => number) => (t: number, a: number, b: number) =>
  b <= a ? (t >= b ? 1 : 0) : interpolate(t, [a, b], [0, 1], {...clamp, easing: e});

export const ae = {
  ease: mk(EASE),
  out: mk(OUT),
  in: mk(IN),
  back: mk(BACK),
  antic: mk(ANTIC),
  /** Damped spring from time a. Returns ~0 → overshoot → 1. k scales speed (1 ≈ settles in 0.6 s). */
  spring: (t: number, a: number, k = 1, damping = 0.42) => {
    const x = (t - a) * k * 9;
    if (x <= 0) return 0;
    return 1 - Math.exp(-x * damping * 1.6) * Math.cos(x * 1.25);
  },
};

export const lerp = (a: number, b: number, q: number) => a + (b - a) * q;
export const mix = (from: number[], to: number[], q: number) => from.map((v, i) => lerp(v, to[i], q));
export const stagger = (i: number, step = 0.06) => i * step;

/** Smooth noise-free drift: sum of two sines, freq in Hz (keep ≤ 1.2), deterministic per seed. */
export const wiggle = (t: number, freq = 0.4, amp = 6, seed = 1) =>
  amp * (0.6 * Math.sin(2 * Math.PI * freq * t + seed * 1.7) + 0.4 * Math.sin(2 * Math.PI * freq * 1.618 * t + seed * 4.1));

/** Follow-through: the same 0→1 progress, delayed by `lag` seconds and eased out (for hair, tails, hanging tags). */
export const follow = (t: number, a: number, b: number, lag = 0.06) => ae.out(t, a + lag, b + lag);

/** Squash & stretch scale pair for a pop or landing (v = 0..1 progress of a spring). */
export const squash = (v: number, amount = 0.12) => {
  const s = 1 + (1 - v) * amount * Math.sin(v * Math.PI);
  return {sx: s, sy: 2 - s};
};

/**
 * Sub-frame motion blur (like AE's motion blur switch / RSMB): renders `render(t')` `samples` times across the shutter
 * and averages them (copy k drawn with opacity 1/(k+1) over the previous ones = equal weights).
 * Use ONLY around fast moves (whips, pushes, flying props): pass `active` true for those windows, otherwise it renders
 * once (cost ×samples while active). shutter = fraction of a frame (0.5 = 180°). Render function must be pure in t.
 */
export const MotionBlur: React.FC<{
  t: number;
  fps?: number;
  active: boolean;
  samples?: number;
  shutter?: number;
  render: (t: number) => React.ReactNode;
}> = ({t, fps = 60, active, samples = 8, shutter = 0.5, render}) => {
  if (!active) return <>{render(t)}</>;
  const span = shutter / fps;
  const out: React.ReactNode[] = [];
  for (let k = 0; k < samples; k++) {
    const tt = t - span / 2 + (span * k) / Math.max(1, samples - 1);
    out.push(
      <div key={k} style={{position: 'absolute', inset: 0, opacity: 1 / (k + 1)}}>
        {render(tt)}
      </div>,
    );
  }
  return <>{out}</>;
};

/** True while any [a, b] window in `windows` contains t (helper for MotionBlur's `active`). */
export const within = (t: number, windows: Array<[number, number]>) => windows.some(([a, b]) => t >= a && t <= b);
