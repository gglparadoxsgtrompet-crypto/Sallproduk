// Camera + finishing chain (from PRECISION; proven in PRECISION, TIMEFORGE and BUILDFORGE).
// The rig applies the shot for this frame before R3F advances, then the composer renders: scene (MSAA) → ground-truth AO → depth of field → restrained
// bloom → Khronos PBR Neutral tone mapping → SMAA → grade (warmth, vignette, fine grain) (render profile, ./kualitas.ts).
// Profile "hemat" leaves out the AO and depth-of-field passes; bloom, grade and SMAA stay.

import React, { useLayoutEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { type Camera, DirectionalLight, HalfFloatType, NeutralToneMapping, Object3D, PerspectiveCamera, Vector2, Vector3, WebGLRenderTarget } from "three";
import { SPLIT_DEFAULT, SPLIT_GLSL, drift as hdDrift, rimDir, type DriftOpts, type Split } from "../hd/hd.ts";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { efekBerat, pasangSMAA } from "./kualitas.ts";
import { useSmaaSiap } from "./smaaSiap.ts";

/**
 * Render layer for additive / volumetric effects (light shafts, glows, halos, beams). Put such
 * meshes on this layer ONLY (`mesh.layers.set(FX_LAYER)`): the camera still renders them, but the
 * depth-based passes (GTAO, depth of field) skip them. Large transparent volumes on the default
 * layer corrupt those passes and can silently blank the whole frame.
 */
export const FX_LAYER = 1;

/** Run a pass with the FX layer hidden from the camera (depth/normal passes must not see effects). */
export const withoutFx = <P extends Pass>(pass: P, camera: Camera): P => {
  const render = pass.render.bind(pass);
  pass.render = (renderer, writeBuffer, readBuffer, deltaTime, maskActive) => {
    camera.layers.disable(FX_LAYER);
    try {
      render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    } finally {
      camera.layers.enable(FX_LAYER);
    }
  };
  return pass;
};

export type Shot = {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  roll?: number;
  /** Focus distance (world units) and lens aperture for the bokeh pass. */
  focus: number;
  aperture: number;
  maxBlur: number;
  exposure: number;
};

/** HD layer (src/core/hd) for the core finishing chain (PRECISION, INNERWORKS, TIMEFORGE). Absent = v1.12 exactly. */
export type PostHD = {
  split?: Split;
  /** S-curve amount (v1.12: 0.24). */
  contrast?: number;
  /** Shadowless directional light from behind the subject, in the camera's frame. */
  rim?: { color: string; intensity: number; up?: number; side?: number };
};

/** The shot as drawn, with the HD drift applied (film seconds, seed per shot). Use it for overlay projections too. */
export const drifted = <S extends { pos: [number, number, number]; target: [number, number, number] }>(shot: S, d?: { t: number; seed: number } & DriftOpts): S => {
  if (!d) return shot;
  const { pos, target } = hdDrift(shot.pos, shot.target, d.t, d.seed, d);
  return { ...shot, pos, target };
};

export const CameraRig: React.FC<{ shot: Shot; near?: number; far?: number }> = ({ shot, near = 1, far = 900 }) => {
  const { camera, gl } = useThree();
  useLayoutEffect(() => {
    const cam = camera as PerspectiveCamera;
    cam.position.set(...shot.pos);
    cam.up.set(Math.sin(shot.roll ?? 0), Math.cos(shot.roll ?? 0), 0);
    cam.lookAt(...shot.target);
    cam.fov = shot.fov;
    cam.near = near;
    cam.far = far;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    cam.layers.enable(FX_LAYER);
    gl.toneMapping = NeutralToneMapping;
    gl.toneMappingExposure = shot.exposure;
  }, [shot, camera, gl, near, far]);
  return null;
};

/**
 * Replaces non-finite pixels (NaN/Inf from a faulty custom shader) right after the scene render.
 * Without it, bloom spreads a single NaN pixel across the whole frame and the frame renders blank
 * with no error — found in testing with a custom light-shaft shader.
 */
const NanGuardShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0);
      gl_FragColor = clamp(c, 0.0, 64.0); }`,
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.14 },
    uGrain: { value: 0.012 },
    uRes: { value: new Vector2(1080, 1920) },
    uHd: { value: 0 },
    uSplitSh: { value: new Vector3() },
    uSplitHi: { value: new Vector3() },
    uContrast: { value: 0.24 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVignette; uniform float uGrain; uniform vec2 uRes;
    uniform float uHd; uniform vec3 uSplitSh; uniform vec3 uSplitHi; uniform float uContrast;
    varying vec2 vUv;
    ${SPLIT_GLSL}
    float hash(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      // ivory highlights, a breath of cool in the shadows
      c.rgb += smoothstep(0.6, 1.0, l) * vec3(0.002, 0.001, -0.003);
      c.rgb += (1.0 - smoothstep(0.0, 0.5, l)) * vec3(-0.004, 0.0, 0.006);
      // gentle S-curve: deeper form shadows without crushing the whites
      if (uHd > 0.5) {
        c.rgb = clamp(hdSplit(c.rgb, uSplitSh, uSplitHi), 0.0, 1.0);
        c.rgb = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), uContrast);
      } else {
        c.rgb = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), 0.24);
      }
      vec2 d = (vUv - 0.5) * vec2(1.0, 1.25);
      c.rgb *= 1.0 - uVignette * smoothstep(0.35, 0.95, length(d));
      float g = hash(vUv * uRes + uTime * 17.0) - 0.5;
      c.rgb += g * uGrain;
      gl_FragColor = c;
    }`,
};

const rim = new DirectionalLight("#fff", 0);
rim.castShadow = false;
const rimAim = new Object3D();
rim.target = rimAim;

export const Post: React.FC<{ shot: Shot; frame: number; ao?: boolean; aoRadius?: number; hd?: PostHD }> = ({ shot, frame, ao = true, aoRadius = 0.28, hd }) => {
  const { gl, scene, camera, size } = useThree();
  const chain = useMemo(() => {
    const w = size.width, h = size.height;
    const rt = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: 4 });
    const composer = new EffectComposer(gl, rt);
    composer.setPixelRatio(1);
    composer.setSize(w, h);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new ShaderPass(NanGuardShader));
    // render profile "hemat": no ambient occlusion, no depth of field (the heaviest optional passes)
    const berat = efekBerat();
    if (ao && berat) {
      const gtao = new GTAOPass(scene, camera, w, h);
      gtao.blendIntensity = 1.0;
      gtao.updateGtaoMaterial({ radius: aoRadius, distanceExponent: 1.8, thickness: 0.5, scale: 1.0, samples: 16, distanceFallOff: 1.0, screenSpaceRadius: false });
      gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 16 });
      composer.addPass(withoutFx(gtao, camera));
    }
    const dof = withoutFx(new BokehPass(scene, camera, { focus: 10, aperture: 0.002, maxblur: 0.008 }), camera);
    if (berat) composer.addPass(dof);
    const bloom = new UnrealBloomPass(new Vector2(w, h), 0.14, 0.45, 2.2);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    // SMAA before the grade: the grade adds per-frame grain, and grain after SMAA flips edges → QA FLICKER
    const smaa = pasangSMAA(composer, w, h);
    const grade = new ShaderPass(GradeShader);
    grade.uniforms.uRes.value.set(w, h);
    composer.addPass(grade);
    // smooth edges at 1× (the default final draws at the delivery size): SMAA is the last pass
    return { composer, dof, grade, smaa };
  }, [gl, scene, camera, size.width, size.height, ao, aoRadius]);
  useSmaaSiap(chain.smaa);

  useLayoutEffect(() => {
    const u = chain.dof.uniforms as unknown as Record<string, { value: number }>;
    u.focus.value = shot.focus;
    u.aperture.value = shot.aperture;
    u.maxblur.value = shot.maxBlur;
    chain.dof.enabled = shot.maxBlur > 0 && shot.aperture > 0;
    chain.grade.uniforms.uTime.value = frame % 997;
    const g = chain.grade.uniforms;
    g.uHd.value = hd ? 1 : 0;
    const sp = hd?.split ?? SPLIT_DEFAULT;
    g.uSplitSh.value.set(...sp.shadow);
    g.uSplitHi.value.set(...sp.highlight);
    g.uContrast.value = hd?.contrast ?? 0.24;
    rim.visible = !!hd?.rim;
    if (hd?.rim) {
      const r = rimDir(shot.pos, shot.target, 1, hd.rim.up ?? 0.6, hd.rim.side ?? 0.45);
      rimAim.position.set(...shot.target);
      rim.position.set(shot.target[0] + r[0] * 60, shot.target[1] + r[1] * 60, shot.target[2] + r[2] * 60);
      rim.color.set(hd.rim.color);
      rim.intensity = hd.rim.intensity;
    }
  }, [frame, chain, shot, hd]);

  useFrame(() => {
    chain.composer.render();
  }, 1);
  return (
    <>
      <primitive object={rimAim} />
      <primitive object={rim} />
    </>
  );
};
