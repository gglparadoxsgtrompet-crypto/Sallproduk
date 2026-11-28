// Sound plan of a film (classic and light styles): the film says what should be heard and when, from the SAME times its
// picture uses (a label's appearance, an impact, a cut, a card), so the sound follows the picture when the timing changes.
// scripts/sound.mjs reads the plan from the composition and scripts/sfx-engine.mjs turns it into a bed (music + room +
// SFX); render-final.mjs --sound mixes it under the VO with ducking. Use in the film's top component:
//   useSoundPlan({ duration: SECONDS, place: "teras", music: [{ t: 0, mood: "penasaran" }, { t: 17, mood: "kagum" }],
//     cues: [...cameraWhooshes(RIG, SECONDS), { t: 2.6, kind: "pop" }, { t: 11.9, kind: "impact-hard" }] });

import { getInputProps } from "remotion";
import { sample, type Key } from "../motion/track.ts";

export type CueKind =
  | "whoosh" | "whoosh-fast" | "pop" | "click" | "tick" | "impact-hard" | "impact-soft" | "blade" | "riser" | "thump" | "boom"
  | "ding" | "slide" | "sparkle" | "rain";
export type Mood = "penasaran" | "tegang" | "kagum" | "tenang" | "ceria" | "hangat" | "misteri";
export type Place = "ruangan" | "dapur" | "teras" | "luar" | "jalan" | "alam" | "studio";
export type SoundCue = {
  /** film seconds: the moment of the hit (whooshes and slides peak / land here); a riser and rain START here (a riser
   *  swells over `dur` into the hit at t + dur) */
  t: number;
  kind: CueKind;
  /** dB relative to the kind's default level */
  g?: number;
  /** −1 (left) … 1 (right) */
  pan?: number;
  /** seconds, for riser / blade / slide / whoosh / rain (rain: t = where it starts) */
  dur?: number;
  /** pitch (Hz) for pop / click / ding */
  f?: number;
  /** an ElevenLabs sound-effect prompt for a sound made for this film ("helmet hitting a steel anvil"); used when that
   *  effect is in the library (~/.kreatorlab/sfx), the synthesised kind otherwise */
  prompt?: string;
};
export type SoundPlan = {
  duration: number;
  place?: Place;
  /** mood changes in film seconds; null = no music (only room + SFX) */
  music?: { t: number; mood: Mood }[] | null;
  /** dB on the music (default 0) */
  musicLevel?: number;
  cues: SoundCue[];
  seed?: number;
};

let logged = false;
/** Registers the film's sound plan. Renders nothing; only scripts/sound.mjs (inputProps.kreatorlabSound) reads it. */
export const useSoundPlan = (plan: SoundPlan) => {
  let on = false;
  try { on = !!(getInputProps() as { kreatorlabSound?: boolean })?.kreatorlabSound; } catch { /* outside a render */ }
  if (on && !logged) {
    logged = true;
    console.log("KREATORLAB_SOUND " + JSON.stringify(plan));
  }
};

/**
 * Whooshes where the camera moves fast, read from the film's own rig (channels tx ty tz az el dist fov, keyed in
 * seconds): the view's angular speed + the change of distance, sampled every 1/30 s; one cue per move, at its fastest
 * moment; "whoosh-fast" for a whip. `min` = speed (≈ degrees of view per second / 60) that counts as a move.
 */
export const cameraWhooshes = (rig: Key[], seconds: number, o: { min?: number; gap?: number; g?: number } = {}): SoundCue[] => {
  const min = o.min ?? 0.55, gap = o.gap ?? 1.1, dt = 1 / 30;
  const speed: number[] = [];
  let prev = sample(rig, 0);
  for (let t = dt; t <= seconds; t += dt) {
    const v = sample(rig, t);
    const dist = Math.max(1e-3, (v[5] + prev[5]) / 2);
    const move = Math.hypot(v[0] - prev[0], v[1] - prev[1], v[2] - prev[2]) / dist; // target travel, in view widths
    const turn = (Math.abs(v[3] - prev[3]) + Math.abs(v[4] - prev[4])) / 60; // az / el, ≈ per 60°
    const zoom = Math.abs(Math.log(v[5] / prev[5])) + Math.abs(Math.log(v[6] / prev[6]));
    speed.push((move + turn + zoom) / dt);
    prev = v;
  }
  const cues: SoundCue[] = [];
  let last = -9;
  for (let i = 1; i < speed.length - 1; i++) {
    const s = speed[i], t = (i + 1) * dt;
    if (s < min || s < speed[i - 1] || s < speed[i + 1] || t - last < gap) continue;
    cues.push({ t, kind: s > min * 3 ? "whoosh-fast" : "whoosh", g: (o.g ?? 0) + Math.min(4, Math.log2(s / min) * 2) - 2, pan: (cues.length % 2 ? 0.5 : -0.5) });
    last = t;
  }
  return cues;
};
