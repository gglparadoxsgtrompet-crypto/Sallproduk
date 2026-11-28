// KREATORLAB HD quality layer — the shared part for the legacy core styles (PRECISION, INNERWORKS, WORLDFORGE,
// TIMEFORGE, BUILDFORGE, and any film built on src/core). Pure TypeScript + GLSL strings, no React, no scene state:
// each style's own stage / post chain imports what it needs and keeps its old path when the look is "klasik".
//
//   HD_SCALE / hdSize()    size of the `<Final>HD` twin: drawn at 1.5× and lanczos-downscaled only for "kualitas maksimal"
//                          (scripts/render-final.mjs --hd / KREATORLAB_QUALITY=maks); the default final is 1× + SMAA
//   drift()                deterministic slow camera drift: aim noise + lens sway, seed per shot (never locked off)
//   rimDir()               where a shadowless rim light goes: behind the subject in the CAMERA's frame
//   SPLIT_GLSL             split toning (cool shades / warm highlights as small RGB offsets) for a grade pass
//   SKY_GLSL               3-stop sky + frozen soft cloud bands (no time input → no shimmer), shared by dome + PMREM
//   srgbToLinear()         Color.setHSL / setRGB in three r186 are LINEAR: convert picked sRGB values first
//
// Nothing here runs unless a style asks for it, so every old ("klasik") render stays byte-for-byte reproducible.

export type V3 = [number, number, number];
export type LookMode = "hd" | "klasik";

/** The "maks" final (--hd) is rendered at this multiple of the delivery size, then lanczos-downscaled. */
export const HD_SCALE = 1.5;
export const hdSize = (width: number, height: number) => ({ width: Math.round(width * HD_SCALE), height: Math.round(height * HD_SCALE) });

// ── drift ────────────────────────────────────────────────────────────────────

const hash1 = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Smooth 1D value noise in [-1, 1] (quintic fade, C2). */
const vnoise = (x: number, seed: number) => {
  const i = Math.floor(x), f = x - i;
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  const a = hash1(i + seed * 17.13), b = hash1(i + 1 + seed * 17.13);
  return (a + (b - a) * u) * 2 - 1;
};
/** Two octaves so the motion never reads as a sine. */
const wobble = (t: number, seed: number) => 0.72 * vnoise(t, seed) + 0.28 * vnoise(t * 2.3 + 5.1, seed + 3.7);

export type DriftOpts = {
  /** Aim noise as a fraction of the subject distance (0.0045 ≈ a hand on a tripod head). */
  aim?: number;
  /** Lens sway (position) as a fraction of the subject distance — gives parallax. */
  sway?: number;
  /** Seconds per wobble (≈ 3 s reads as breathing, not shake). */
  period?: number;
  /** 0..1 multiplier, e.g. 1/3 on a punchline hold. */
  amount?: number;
};
export const DRIFT_DEFAULT: Required<DriftOpts> = { aim: 0.0045, sway: 0.0032, period: 3.1, amount: 1 };

/**
 * Slow deterministic drift for a shot: a pure function of (time, seed). Use the RETURNED pose for the 3D camera
 * AND for every overlay projection (labels, pins), so 2D stays glued to 3D. Seed per shot, so a cut changes the
 * pattern; time is film seconds (frame-rate independent).
 */
export const drift = (pos: V3, target: V3, t: number, seed: number, o: DriftOpts = {}): { pos: V3; target: V3 } => {
  const { aim, sway, period, amount } = { ...DRIFT_DEFAULT, ...o };
  if (amount <= 0) return { pos, target };
  const fx = target[0] - pos[0], fy = target[1] - pos[1], fz = target[2] - pos[2];
  const d = Math.hypot(fx, fy, fz) || 1;
  const f = [fx / d, fy / d, fz / d];
  // right = f × up, up' = right × f (falls back to +x when looking straight down)
  let r = [-f[2], 0, f[0]];
  let rl = Math.hypot(r[0], r[2]);
  if (rl < 1e-4) { r = [1, 0, 0]; rl = 1; }
  r = [r[0] / rl, 0, r[2] / rl];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const s = t / period;
  const ax = wobble(s, seed) * aim * d * amount, ay = wobble(s + 11.3, seed + 1.9) * aim * d * 0.7 * amount;
  const px = wobble(s * 0.8 + 3.3, seed + 4.1) * sway * d * amount, py = wobble(s * 0.8 + 7.7, seed + 6.3) * sway * d * 0.6 * amount;
  return {
    pos: [pos[0] + r[0] * px + u[0] * py, pos[1] + r[1] * px + u[1] * py, pos[2] + r[2] * px + u[2] * py],
    target: [target[0] + r[0] * ax + u[0] * ay, target[1] + r[1] * ax + u[1] * ay, target[2] + r[2] * ax + u[2] * ay],
  };
};

// ── rim ──────────────────────────────────────────────────────────────────────

/**
 * Unit direction from the subject toward a rim light, in the camera's frame: mostly behind the subject (away from
 * the camera), raised, a little to one side. Every shot gets an edge, whatever the sun does.
 */
export const rimDir = (camPos: V3, target: V3, back = 1, up = 0.65, side = 0.42): V3 => {
  const fx = target[0] - camPos[0], fz = target[2] - camPos[2];
  const l = Math.hypot(fx, fz) || 1;
  const f = [fx / l, fz / l];
  const r = [-f[1], f[0]];
  const v: V3 = [f[0] * back + r[0] * side, up, f[1] * back + r[1] * side];
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n, v[2] / n];
};

// ── colour ───────────────────────────────────────────────────────────────────

/** sRGB 0..1 → linear (three's Color.setRGB / setHSL take linear values in r186). */
export const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

export type Split = { shadow: V3; highlight: V3 };
/** Defaults: cool shades, warm highlights, small (offsets in display space, after tone mapping). */
export const SPLIT_DEFAULT: Split = { shadow: [-0.006, 0.002, 0.014], highlight: [0.014, 0.006, -0.01] };

/** GLSL: `vec3 hdSplit(vec3 c, vec3 shadow, vec3 highlight)` — call in a grade pass after OutputPass. */
export const SPLIT_GLSL = /* glsl */ `
  vec3 hdSplit(vec3 c, vec3 sh, vec3 hi){
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c += (1.0 - smoothstep(0.0, 0.45, l)) * sh;
    c += smoothstep(0.5, 1.0, l) * hi;
    return c;
  }`;

// ── sky ──────────────────────────────────────────────────────────────────────

/**
 * GLSL helpers for a film sky (used by the visible dome AND its PMREM, so reflections show the same clouds):
 *   vec3 hdSky3(float e, vec3 horizon, vec3 mid, vec3 zenith)  three stops by elevation e = dir.y (≥ 0)
 *   float hdCloud(vec3 d, float cover, float seed)             0..1 soft bands / puffs projected on a high plane
 * The clouds take no time input: a frozen sky never shimmers between frames.
 */
export const SKY_GLSL = /* glsl */ `
  float hdH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float hdN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hdH(i), hdH(i + vec2(1, 0)), f.x), mix(hdH(i + vec2(0, 1)), hdH(i + vec2(1, 1)), f.x), f.y); }
  float hdF(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * hdN(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
  vec3 hdSky3(float e, vec3 hz, vec3 mid, vec3 zen){
    float u = clamp(e, 0.0, 1.0);
    vec3 c = mix(hz, mid, smoothstep(0.015, 0.3, u));   // keep a horizon band for the haze to melt into
    return mix(c, zen, smoothstep(0.2, 0.92, u));
  }
  float hdCloud(vec3 d, float cover, float seed){
    if (d.y <= 0.004) return 0.0;
    vec2 p = d.xz / (d.y + 0.08);           // a cloud plane: perspective squeezes them toward the horizon
    vec2 q = p * vec2(0.9, 2.4) + seed;      // stretched along x: stratus-like bands
    float n = hdF(q * 0.85 + vec2(hdF(q * 0.4) * 1.3, 0.0));
    float c = smoothstep(1.0 - cover, 1.0 - cover + 0.32, n);
    return c * smoothstep(0.004, 0.09, d.y) * (1.0 - smoothstep(0.55, 0.95, d.y) * 0.6);
  }`;
