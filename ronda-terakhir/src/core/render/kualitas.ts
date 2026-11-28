// Kreatorlab — render profile inside the scene (shared by every 3D style). The make / render scripts decide the
// profile (scripts/perangkat.mjs) and pass it as REMOTION_KREATORLAB_QUALITY; previews and stills without it are
// "standar".
//   standar  1× drawing + SMAA right after tone mapping (OutputPass) and BEFORE any pass that adds per-frame
//            grain / noise (grain after SMAA flips edges every frame → QA FLICKER)
//   hemat    standar without the heaviest passes: skip ambient occlusion / depth of field when efekBerat() is false
//   maks     the HD final (1.5× + downscale); SMAA stays on, harmless
import type { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

// SMAA's blend raises colour to a power: a negative or NaN value from an earlier pass (grain pushing near-black below
// 0 in a half-float buffer) turns into coloured specks on dark edges. Clamp to 0–1 (NaN → 0) right before it.
const SiapSMAAShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader:
    "uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); vec3 ok = vec3(equal(c.rgb, c.rgb)); gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0) * ok, clamp(c.a, 0.0, 1.0)); }",
};

export type Kualitas = "hemat" | "standar" | "maks";

export const kualitas = (): Kualitas => {
  const v = (typeof process !== "undefined" && process.env && process.env.REMOTION_KREATORLAB_QUALITY) || "standar";
  return v === "hemat" || v === "maks" ? v : "standar";
};

/** false in "hemat": leave out ambient occlusion, depth of field and other optional heavy passes. */
export const efekBerat = () => kualitas() !== "hemat";

/** Add SMAA now (call it right after OutputPass, before a grain-adding grade). Returns the pass, or null below
 *  delivery size (previews): pass it to useSmaaSiap() as it is.
 *  IMPORTANT: SMAA's lookup textures load asynchronously — also call `useSmaaSiap(smaa)` (./smaaSiap.ts) in the
 *  component that owns the composer, or the first frame of each render tab and every still goes out unsmoothed. */
export const pasangSMAA = (composer: EffectComposer, width: number, height: number): SMAAPass | null => {
  // Only at delivery size (finals 1080×1920 / 1920×1080, HD twins, final-comp stills). Previews (e.g. 540×960) stay
  // exactly as before: the QA gate scans the preview, and SMAA there tipped borderline textures (a tiled floor under
  // a moving camera) over the FLICKER threshold.
  if (Math.min(width, height) < 1080) return null;
  composer.addPass(new ShaderPass(SiapSMAAShader));
  const smaa = new SMAAPass();
  smaa.setSize(width, height);
  composer.addPass(smaa);
  return smaa;
};
