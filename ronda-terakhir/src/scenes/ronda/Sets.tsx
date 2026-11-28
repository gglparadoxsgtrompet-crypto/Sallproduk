// The stage and the village cut from leather: the kelir lit by the blencong, the wooden frame, the banana trunk,
// the audience in the dark, the gunungan, pos ronda with its kentongan and clock, the street lamp, Yudi's house,
// Mbah Karto's door, the bamboo grove, a cricket, the ground strip where the footprints appear.

import React, { useMemo } from "react";
import { Color, DoubleSide, MeshBasicMaterial, ShaderMaterial, Vector4, AdditiveBlending, type BufferGeometry } from "three";
import { FX_LAYER } from "../../core/render/Post.tsx";
import { Solid } from "../../core/qa/scene-qa.tsx";
import { border, circle, diamond, ellipse, leather, outline, pattern, poly, rng, slot, type Pt } from "./shapes.ts";
import { LEATHER } from "./Puppet.tsx";

export const KELIR = { x0: -17, x1: 17, y0: -1.6, y1: 5.0 };

// ---------------- the screen ----------------
export type ScreenState = {
  t: number;
  lampX: number;
  lampY: number;
  dim: number;
  fog: number;
  red: number;
  /** street lamp glow (x, y, radius, intensity) */
  spot: [number, number, number, number];
  /** a flash where the kentongan is struck */
  flash: [number, number, number, number];
};

const screenMat = new ShaderMaterial({
  uniforms: {
    uT: { value: 0 },
    uLamp: { value: [0, 2.2] },
    uDim: { value: 1 },
    uFog: { value: 0 },
    uRed: { value: 0 },
    uSpot: { value: new Vector4() },
    uFlash: { value: new Vector4() },
  },
  vertexShader: /* glsl */ `varying vec2 vP; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform float uT, uDim, uFog, uRed; uniform vec2 uLamp; uniform vec4 uSpot, uFlash; varying vec2 vP;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * n(p); p *= 2.03; a *= 0.5; } return s; }
    void main(){
      vec2 d = (vP - uLamp) * vec2(0.42, 0.62);
      float r2 = dot(d, d);
      float g = exp(-r2 * 0.55);
      float flick = 1.0 + 0.03 * sin(uT * 11.0) + 0.022 * sin(uT * 23.7 + 1.3) + 0.015 * sin(uT * 41.3 + 0.4);
      vec3 cEdge = vec3(0.20, 0.055, 0.02), cMid = vec3(0.86, 0.40, 0.13), cHot = vec3(1.08, 0.86, 0.56);
      vec3 col = mix(cEdge, cMid, smoothstep(0.0, 0.55, g));
      col = mix(col, cHot, smoothstep(0.5, 1.0, g));
      col *= (0.55 + 0.6 * g) * flick;
      // cloth: soft blotches and faint vertical seams of the mori cloth
      col *= 0.94 + 0.08 * fbm(vP * 1.6) - 0.03 * smoothstep(0.985, 1.0, abs(sin(vP.x * 0.9)));
      // the end of the gang is out of the lamp's reach
      col *= mix(1.0, 0.16, smoothstep(6.8, 11.0, vP.x));
      // street lamp + strike flash
      col += vec3(1.0, 0.78, 0.45) * uSpot.w * exp(-dot(vP - uSpot.xy, vP - uSpot.xy) / (uSpot.z * uSpot.z));
      col += vec3(1.0, 0.55, 0.3) * uFlash.w * exp(-dot(vP - uFlash.xy, vP - uFlash.xy) / (uFlash.z * uFlash.z));
      // mist from the bamboo grove
      float f = fbm(vP * vec2(0.35, 0.9) + vec2(-uT * 0.12, uT * 0.02));
      float l = dot(col, vec3(0.3, 0.55, 0.15));
      col = mix(col, vec3(l * 1.05 + 0.05, l * 0.98 + 0.05, l * 0.95 + 0.06), uFog * smoothstep(0.3, 0.8, f) * 0.75);
      // the taboo broken: the light goes blood-red
      col = mix(col, vec3(dot(col, vec3(0.5, 0.35, 0.15))) * vec3(1.35, 0.32, 0.2), uRed);
      // darker toward the frame
      col *= 1.0 - smoothstep(${(KELIR.y1 - 0.9).toFixed(2)}, ${KELIR.y1.toFixed(2)}, vP.y) * 0.85;
      gl_FragColor = vec4(max(col * uDim, 0.0), 1.0);
    }`,
});

export const Screen: React.FC<{ s: ScreenState }> = ({ s }) => {
  const u = screenMat.uniforms;
  u.uT.value = s.t;
  u.uLamp.value = [s.lampX, s.lampY];
  u.uDim.value = s.dim;
  u.uFog.value = s.fog;
  u.uRed.value = s.red;
  (u.uSpot.value as Vector4).set(...s.spot);
  (u.uFlash.value as Vector4).set(...s.flash);
  const w = KELIR.x1 - KELIR.x0, h = KELIR.y1 - KELIR.y0;
  return (
    <mesh position={[(KELIR.x0 + KELIR.x1) / 2, (KELIR.y0 + KELIR.y1) / 2, 0]} material={screenMat}>
      <planeGeometry args={[w, h, 1, 1]} />
    </mesh>
  );
};

// ---------------- frame, banana trunk, audience ----------------
const WOOD = new MeshBasicMaterial({ color: "#1d1009" });
const PLISIR = new MeshBasicMaterial({ color: "#3d0b07" });
const DARK = new MeshBasicMaterial({ color: "#060302" });
const DEBOG = new MeshBasicMaterial({ color: "#1b1509" });

const crest = (() => {
  const pts: Pt[] = [[-1.6, 0, 1], [1.6, 0, 1], [1.2, 0.18], [0.7, 0.3], [0.35, 0.55], [0.0, 0.85, 1], [-0.35, 0.55], [-0.7, 0.3], [-1.2, 0.18]];
  const b = outline(pts, 6);
  return leather(b, [...border(b, 0.07, 0.16, (x, y) => circle(x, y, 0.025)), ellipse(0, 0.32, 0.12, 0.08), diamond(0, 0.6, 0.06)], 0.08);
})();

export const Frame: React.FC = () => (
  <group>
    {/* plisir: the dark red border sewn on the kelir */}
    <mesh position={[0, KELIR.y1 - 0.12, 0.01]} material={PLISIR}>
      <planeGeometry args={[KELIR.x1 - KELIR.x0, 0.24]} />
    </mesh>
    {/* gawangan: top beam with a carved crest, and the posts */}
    <mesh position={[0, KELIR.y1 + 0.18, 0.25]} material={WOOD}>
      <boxGeometry args={[KELIR.x1 - KELIR.x0 + 1.2, 0.36, 0.3]} />
    </mesh>
    <mesh geometry={crest} position={[0, KELIR.y1 + 0.34, 0.25]} material={WOOD} />
    {[KELIR.x0 - 0.3, KELIR.x1 + 0.3].map((x) => (
      <mesh key={x} position={[x, (KELIR.y0 + KELIR.y1) / 2, 0.25]} material={WOOD}>
        <boxGeometry args={[0.45, KELIR.y1 - KELIR.y0 + 0.8, 0.3]} />
      </mesh>
    ))}
    {/* the banana trunk the puppets are planted in */}
    <Solid id="debog" kind="set" touch={["*"]}>
      <mesh position={[0, -1.15, 0.42]} rotation={[0, 0, Math.PI / 2]} material={DEBOG}>
        <cylinderGeometry args={[0.42, 0.42, KELIR.x1 - KELIR.x0, 20, 1]} />
      </mesh>
    </Solid>
    {/* black below the screen */}
    <mesh position={[0, -3.4, 0.2]} material={DARK}>
      <planeGeometry args={[60, 3.6]} />
    </mesh>
  </group>
);

/** the audience on mats in front of the screen (only the opening sees them) */
export const Audience: React.FC = () => {
  const heads = useMemo(() => {
    const r = rng(41);
    return Array.from({ length: 11 }, (_, i) => ({
      x: -5.2 + i * 1.05 + (r() - 0.5) * 0.4,
      z: 9.5 + (r() - 0.5) * 1.6,
      y: 0.15 + (r() - 0.5) * 0.25,
      s: 0.9 + r() * 0.25,
      peci: r() > 0.55,
    }));
  }, []);
  return (
    <group>
      {heads.map((h, i) => (
        <group key={i} position={[h.x, h.y, h.z]} scale={h.s}>
          <mesh material={DARK} position={[0, 0.55, 0]}>
            <sphereGeometry args={[0.36, 18, 12]} />
          </mesh>
          {h.peci ? (
            <mesh material={DARK} position={[0, 0.82, 0]}>
              <cylinderGeometry args={[0.3, 0.32, 0.22, 16]} />
            </mesh>
          ) : null}
          <mesh material={DARK} position={[0, -0.25, 0]} scale={[1.6, 1, 0.9]}>
            <sphereGeometry args={[0.5, 18, 12]} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

// ---------------- ground strip ----------------
const groundGeo = (() => {
  const r = rng(7);
  const pts: Pt[] = [[KELIR.x0, -1.4, 1], [KELIR.x1, -1.4, 1]];
  for (let x = KELIR.x1; x >= KELIR.x0; x -= 0.18) pts.push([x, 0.0 + (r() - 0.5) * 0.03]);
  return leather(outline(pts, 2), [], 0.02);
})();
const tuftGeo = (() => {
  const b: Pt[] = [[-0.1, 0, 1], [-0.07, 0.12, 1], [-0.04, 0.03, 1], [0.0, 0.17, 1], [0.03, 0.03, 1], [0.08, 0.13, 1], [0.1, 0, 1]];
  return leather(outline(b, 1));
})();
export const Ground: React.FC<{ skip?: [number, number][] }> = ({ skip = [] }) => {
  const tufts = useMemo(() => {
    const r = rng(19), out: { x: number; s: number }[] = [];
    for (let x = KELIR.x0 + 0.3; x < KELIR.x1; x += 0.35 + r() * 0.6) if (!skip.some(([a, b]) => x > a && x < b)) out.push({ x, s: 0.7 + r() * 0.8 });
    return out;
  }, [skip]);
  return (
    <group position={[0, 0, 0.05]}>
      <mesh geometry={groundGeo} material={LEATHER} />
      {tufts.map((t, i) => (
        <mesh key={i} geometry={tuftGeo} material={LEATHER} position={[t.x, -0.01, 0]} scale={[t.s, t.s, 1]} />
      ))}
    </group>
  );
};

// ---------------- gunungan ----------------
export const GUNUNGAN = (() => {
  const pts: Pt[] = [[-0.78, 0, 1], [-0.8, 0.3], [-0.74, 0.85], [-0.6, 1.4], [-0.4, 1.95], [-0.19, 2.4], [0, 2.8, 1], [0.19, 2.4], [0.4, 1.95], [0.6, 1.4], [0.74, 0.85], [0.8, 0.3], [0.78, 0, 1]];
  const b = outline(pts, 8);
  const holes = [
    // gapura gate with its doors
    poly([[-0.24, 0.1], [-0.07, 0.1], [-0.07, 0.48], [-0.24, 0.42]]),
    poly([[0.07, 0.1], [0.24, 0.1], [0.24, 0.42], [0.07, 0.48]]),
    slot(0, 0.62, 0.36, 0.05),
    // tree of life: trunk and branches as rows of carved drops
    ...Array.from({ length: 9 }, (_, i) => slot(0, 0.78 + i * 0.15, 0.035, 0.1)),
    ...[-1, 1].flatMap((s) =>
      Array.from({ length: 5 }, (_, k) => {
        const y0 = 0.9 + k * 0.3, len = 0.5 - k * 0.07;
        return Array.from({ length: 5 }, (_, j) => {
          const u = (j + 1) / 6, x = s * (0.08 + u * len), y = y0 + Math.sin(u * Math.PI) * 0.12 + u * 0.1;
          return ellipse(x, y, 0.035, 0.016, s * 0.5);
        });
      }).flat(),
    ),
    ...border(b, 0.06, 0.085, (x, y) => circle(x, y, 0.014)),
    ...border(b, 0.13, 0.11, (x, y) => diamond(x, y, 0.02), (p) => p.y > 0.75),
  ];
  return leather(b, holes, 0.014);
})();

// ---------------- pos ronda ----------------
const posRoof = (() => {
  const pts: Pt[] = [[-1.4, 2.05, 1]];
  for (let x = -1.3; x <= 1.31; x += 0.1) pts.push([x, 2.05 - (Math.round(x * 10) % 2 ? 0.07 : 0), 1]);
  pts.push([1.4, 2.05, 1], [0.95, 2.55, 1], [1.02, 2.62, 1], [-1.02, 2.62, 1], [-0.95, 2.55, 1]);
  const b = outline(pts.reverse(), 1);
  return leather(b, [...pattern(b, { x0: -1.1, x1: 1.1, y0: 2.2, y1: 2.45 }, 0.11, 0.12, (x, y) => slot(x, y, 0.012, 0.09, 0.35), 0.04)]);
})();
const posBale = (() => {
  const pts: Pt[] = [[-1.2, 0.5, 1], [1.2, 0.5, 1], [1.2, 0.64, 1], [-1.2, 0.64, 1]];
  const b = outline(pts, 1);
  return leather(b, Array.from({ length: 22 }, (_, i) => slot(-1.1 + i * 0.105, 0.56, 0.06, 0.06)));
})();
const postGeo = leather(outline([[-0.045, 0, 1], [0.045, 0, 1], [0.045, 2.06, 1], [-0.045, 2.06, 1]], 1), Array.from({ length: 6 }, (_, i) => circle(0, 0.3 + i * 0.3, 0.012)));
const kentonganGeo = (() => {
  const b = outline([[-0.085, 0, 1], [0.085, 0, 1], [0.095, 0.08], [0.095, 0.48], [0.07, 0.56, 1], [-0.07, 0.56, 1], [-0.095, 0.48], [-0.095, 0.08]], 4);
  return leather(b, [slot(0, 0.28, 0.03, 0.3), circle(0, 0.5, 0.012), ...[0.08, 0.12].map((y) => slot(0, y, 0.13, 0.012))]);
})();
const clockGeo = (() => {
  const b = outline(Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * Math.PI * 2) * 0.15, Math.sin((i / 24) * Math.PI * 2) * 0.15, 1] as Pt), 1);
  const holes = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return circle(Math.sin(a) * 0.105, Math.cos(a) * 0.105, i % 3 ? 0.008 : 0.016);
  });
  return leather(b, holes);
})();
const handGeo = (len: number, w: number) => leather(outline([[-w, -0.02, 1], [w, -0.02, 1], [w * 0.5, len, 1], [-w * 0.5, len, 1]], 1));
const HOUR = handGeo(0.06, 0.012), MIN = handGeo(0.095, 0.008);

export const POS_X = 0;
/** where the kentongan hangs (its centre) */
export const KENTONGAN = { x: POS_X + 0.95, top: 1.95, y: 1.32 };

export const PosRonda: React.FC<{ swing: number; clockMin: number }> = ({ swing, clockMin }) => (
  <Solid id="posronda" kind="set" position={[POS_X, 0, 0.03]}>
    <mesh geometry={posRoof} material={LEATHER} />
    <mesh geometry={posBale} material={LEATHER} />
    {[-1.08, 0.55].map((x) => (
      <mesh key={x} geometry={postGeo} material={LEATHER} position={[x, 0, -0.005]} />
    ))}
    {/* the clock on the post */}
    <group position={[-1.08, 1.6, 0.012]}>
      <mesh geometry={clockGeo} material={LEATHER} />
      <mesh geometry={HOUR} material={LEATHER} position={[0, 0, 0.01]} rotation={[0, 0, -((60 + clockMin) / 720) * Math.PI * 2]} />
      <mesh geometry={MIN} material={LEATHER} position={[0, 0, 0.012]} rotation={[0, 0, -(clockMin / 60) * Math.PI * 2]} />
    </group>
    {/* the kentongan on its rope */}
    <group position={[KENTONGAN.x - POS_X, KENTONGAN.top + 0.08, 0.01]} rotation={[0, 0, swing]}>
      <mesh position={[0, -0.18, 0]} material={LEATHER}>
        <boxGeometry args={[0.012, 0.36, 0.006]} />
      </mesh>
      <mesh geometry={kentonganGeo} material={LEATHER} position={[0, -0.36 - 0.56, 0]} />
    </group>
  </Solid>
);

// ---------------- street lamp ----------------
const lampGeo = (() => {
  const b = outline([[-0.05, 0, 1], [0.05, 0, 1], [0.05, 2.9, 1], [0.42, 2.98, 1], [0.42, 3.03, 1], [-0.05, 2.98, 1]], 1);
  return leather(b, Array.from({ length: 9 }, (_, i) => slot(0, 0.3 + i * 0.3, 0.05, 0.012)));
})();
const bulbGeo = leather(outline([[-0.07, 0, 1], [0.07, 0, 1], [0.12, -0.1], [0.0, -0.16], [-0.12, -0.1]], 3), [ellipse(0, -0.08, 0.05, 0.035)]);
export const LAMP = { x: -2.3, bulb: [-2.3 + 0.4, 2.85] as [number, number] };
export const StreetLamp: React.FC = () => (
  <Solid id="lamp" kind="set" position={[LAMP.x, 0, 0.025]}>
    <mesh geometry={lampGeo} material={LEATHER} />
    <mesh geometry={bulbGeo} material={LEATHER} position={[0.4, 2.98, 0.005]} />
  </Solid>
);

// ---------------- houses ----------------
const joglo = (w: number, wallH: number, opening: Pt[], seed: number, extraHoles: (b: import("three").Vector2[]) => import("three").Path[] = () => []) => {
  const hw = w / 2;
  const roof: Pt[] = [
    [-hw - 0.45, wallH, 1], [hw + 0.45, wallH, 1], [hw * 0.55, wallH + 0.55, 1], [hw * 0.62, wallH + 0.58, 1], [hw * 0.25, wallH + 1.25, 1],
    [hw * 0.3, wallH + 1.3, 1], [-hw * 0.3, wallH + 1.3, 1], [-hw * 0.25, wallH + 1.25, 1], [-hw * 0.62, wallH + 0.58, 1], [-hw * 0.55, wallH + 0.55, 1],
  ];
  const rb = outline(roof, 1);
  const r = rng(seed);
  const roofHoles = pattern(rb, { x0: -hw, x1: hw, y0: wallH + 0.12, y1: wallH + 1.15 }, 0.16, 0.14, (x, y) => slot(x, y, 0.1, 0.014, 0.12 * (r() - 0.5)), 0.06);
  const wall = outline([[-hw, 0, 1], [hw, 0, 1], [hw, wallH + 0.02, 1], [-hw, wallH + 0.02, 1]], 1);
  const op = outline(opening, 1);
  return { roof: leather(rb, roofHoles), wall: leather(wall, [poly(op.map((v) => [v.x, v.y] as [number, number])), ...extraHoles(wall)]) };
};

/** Yudi's house: a window, Yudi under a blanket on the bale behind it */
const yudiHouse = joglo(3.0, 2.2, [[-0.95, 0.75, 1], [0.95, 0.75, 1], [0.95, 1.85, 1], [-0.95, 1.85, 1]], 3, (b) =>
  pattern(b, { x0: -1.4, x1: 1.4, y0: 0.15, y1: 0.55 }, 0.12, 0.13, (x, y) => diamond(x, y, 0.025), 0.05),
);
const barGeo = leather(outline([[-0.018, 0.75, 1], [0.018, 0.75, 1], [0.018, 1.85, 1], [-0.018, 1.85, 1]], 1));
const baleGeo = leather(outline([[-0.85, 0.75, 1], [0.85, 0.75, 1], [0.85, 0.98, 1], [-0.85, 0.98, 1]], 1), Array.from({ length: 12 }, (_, i) => slot(-0.75 + i * 0.136, 0.86, 0.07, 0.09)));
const pillowGeo = leather(outline([[-0.62, 0.98], [-0.32, 0.98], [-0.3, 1.1], [-0.46, 1.14], [-0.62, 1.1]], 4), [circle(-0.46, 1.06, 0.012)]);
const yudiHead = leather(
  outline([[-0.5, 1.08], [-0.42, 1.22], [-0.33, 1.27], [-0.25, 1.25, 1], [-0.24, 1.3, 1], [-0.2, 1.26, 1], [-0.22, 1.21], [-0.3, 1.14], [-0.38, 1.08]], 5),
  [ellipse(-0.3, 1.235, 0.014, 0.006, 0.3)],
);
const blanketGeo = (() => {
  const b = outline([[-0.4, 0.98, 1], [0.78, 0.98, 1], [0.75, 1.1], [0.55, 1.2], [0.2, 1.22], [-0.1, 1.24], [-0.3, 1.2]], 6);
  return leather(b, pattern(b, { x0: -0.3, x1: 0.7, y0: 1.02, y1: 1.18 }, 0.08, 0.06, (x, y) => (Math.round(x * 50) % 2 ? circle(x, y, 0.01) : diamond(x, y, 0.016)), 0.025));
})();
const compressGeo = leather(outline([[-0.31, 1.24], [-0.25, 1.28], [-0.24, 1.31], [-0.3, 1.31]], 3));
const glassGeo = leather(outline([[0.6, 0.98, 1], [0.66, 0.98, 1], [0.68, 1.12, 1], [0.58, 1.12, 1]], 1));

export const YUDI_X = -14;
export const YudiHouse: React.FC<{ t: number; shiver: number }> = ({ t, shiver }) => {
  const sh = 1 + shiver * (0.025 * Math.sin(t * 38) + 0.015 * Math.sin(t * 61 + 1));
  return (
    <group position={[YUDI_X, 0, 0.03]}>
      <Solid id="rumahyudi" kind="set">
        <mesh geometry={yudiHouse.roof} material={LEATHER} />
        <mesh geometry={yudiHouse.wall} material={LEATHER} />
        {[-0.48, 0, 0.48].map((x) => (
          <mesh key={x} geometry={barGeo} material={LEATHER} position={[x, 0, 0.02]} />
        ))}
      </Solid>
      <Solid id="yudi" kind="body" touch={["*"]} position={[0, 0, 0.01]}>
        <mesh geometry={baleGeo} material={LEATHER} />
        <mesh geometry={pillowGeo} material={LEATHER} />
        <mesh geometry={yudiHead} material={LEATHER} position={[0, (sh - 1) * 0.8, 0]} />
        <mesh geometry={compressGeo} material={LEATHER} position={[0, (sh - 1) * 0.8, 0.002]} />
        <group position={[0, 0.98, 0]} scale={[1, sh, 1]}>
          <mesh geometry={blanketGeo} material={LEATHER} position={[0, -0.98, 0.003]} />
        </group>
        <mesh geometry={glassGeo} material={LEATHER} position={[0.18, 0, 0]} />
      </Solid>
    </group>
  );
};

/** Mbah Karto's house: an open door he stands in */
export const MBAH_X = -8.6;
const mbahHouse = joglo(2.4, 2.25, [[0.24, 0.0, 1], [0.96, 0.0, 1], [0.96, 1.98, 1], [0.24, 1.98, 1]], 5, (b) => [
  ...pattern(b, { x0: -0.95, x1: -0.25, y0: 0.9, y1: 1.7 }, 0.1, 0.1, (x, y) => slot(x, y, 0.03, 0.07), 0.04, false),
]);
export const MbahHouse: React.FC = () => (
  <Solid id="rumahmbah" kind="set" position={[MBAH_X, 0, 0.02]}>
    <mesh geometry={mbahHouse.roof} material={LEATHER} />
    <mesh geometry={mbahHouse.wall} material={LEATHER} />
  </Solid>
);

// ---------------- bamboo grove ----------------
const bambooGeos = (() => {
  const r = rng(77), out: { geo: BufferGeometry; x: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const x = 4.3 + i * 0.55 + (r() - 0.5) * 0.25, h = 3.6 + r() * 1.0, bend = (r() - 0.35) * 0.9, w = 0.045 + r() * 0.02;
    const left: Pt[] = [], right: Pt[] = [];
    for (let k = 0; k <= 12; k++) {
      const u = k / 12, cx = bend * u * u, y = u * h, ww = w * (1 - u * 0.6);
      left.push([cx - ww, y]);
      right.unshift([cx + ww, y]);
    }
    const b = outline([...left, [bend + 0.002, h + 0.05, 1], ...right] as Pt[], 2);
    const nodes = Array.from({ length: Math.floor(h / 0.42) }, (_, k) => {
      const u = ((k + 1) * 0.42) / h;
      return slot(bend * u * u, (k + 1) * 0.42, w * 1.1, 0.012);
    });
    out.push({ geo: leather(b, nodes), x });
  }
  return out;
})();
const leafGeo = (() => {
  const b = outline([[0, 0, 1], [0.12, 0.03], [0.32, 0.02], [0.5, 0, 1], [0.32, -0.02], [0.12, -0.03]], 4);
  return leather(b, [slot(0.2, 0, 0.18, 0.006)]);
})();
const leaves = (() => {
  const r = rng(91), out: { x: number; y: number; a: number; s: number }[] = [];
  for (const c of bambooGeos) {
    for (let k = 0; k < 9; k++) {
      const y = 1.6 + r() * 2.6;
      out.push({ x: c.x + (r() - 0.5) * 0.5 + (y / 4) * 0.2, y, a: (r() - 0.5) * 2.4 + (r() > 0.5 ? Math.PI : 0), s: 0.6 + r() * 0.5 });
    }
  }
  return out;
})();
export const Bamboo: React.FC<{ t: number }> = ({ t }) => (
  <Solid id="bambu" kind="set" position={[0, 0, 0.02]}>
    {bambooGeos.map((c, i) => (
      <mesh key={i} geometry={c.geo} material={LEATHER} position={[c.x, 0, i * 0.001]} />
    ))}
    {leaves.map((l, i) => (
      <mesh key={i} geometry={leafGeo} material={LEATHER} position={[l.x, l.y, 0.006]} rotation={[0, 0, l.a + 0.06 * Math.sin(t * 0.9 + i)]} scale={[l.s, l.s, 1]} />
    ))}
  </Solid>
);

// ---------------- cricket ----------------
const cricketBody = leather(outline([[-0.07, 0.02], [-0.02, 0.045], [0.05, 0.04], [0.08, 0.025, 1], [0.05, 0.0], [-0.04, 0.0]], 4), [circle(0.06, 0.028, 0.006)]);
const cricketLeg = leather(outline([[0, 0, 1], [0.008, 0, 1], [-0.04, 0.06, 1], [-0.09, -0.02, 1], [-0.082, -0.02, 1], [-0.042, 0.048, 1]], 1));
export const CRICKET = { x: 6.25, y: 0.03 };
export const Cricket: React.FC<{ t: number; sing: number }> = ({ t, sing }) => {
  const wing = sing * (0.5 + 0.5 * Math.sin(t * 70));
  return (
    <group position={[CRICKET.x, CRICKET.y, 0.07]} scale={[1.3, 1.3, 1]}>
      <mesh geometry={cricketBody} material={LEATHER} />
      <mesh geometry={cricketBody} material={LEATHER} position={[-0.01, 0.012 + wing * 0.01, -0.002]} rotation={[0, 0, 0.08 + wing * 0.12]} scale={[0.8, 0.6, 1]} />
      <mesh geometry={cricketLeg} material={LEATHER} position={[-0.02, 0.015, 0.002]} />
      <mesh geometry={cricketLeg} material={LEATHER} position={[0.02, 0.012, 0.002]} scale={[0.6, 0.7, 1]} />
      {[0, 1].map((k) => (
        <mesh key={k} position={[0.1, 0.06 + k * 0.012, 0]} rotation={[0, 0, 0.5 + k * 0.25]} material={LEATHER}>
          <boxGeometry args={[0.13, 0.004, 0.004]} />
        </mesh>
      ))}
    </group>
  );
};

// ---------------- gang end: a gapura nobody walks through ----------------
const gapuraGeo = (() => {
  const b = outline([[-0.75, 0, 1], [-0.45, 0, 1], [-0.45, 1.7, 1], [0.45, 1.7, 1], [0.45, 0, 1], [0.75, 0, 1], [0.75, 2.0, 1], [0.5, 2.3, 1], [0.2, 2.35, 1], [0, 2.6, 1], [-0.2, 2.35, 1], [-0.5, 2.3, 1], [-0.75, 2.0, 1]], 1);
  return leather(b, [...pattern(b, { x0: -0.7, x1: 0.7, y0: 0.2, y1: 2.2 }, 0.1, 0.12, (x, y) => circle(x, y, 0.014), 0.06)]);
})();
export const GAPURA_X = 11.2;
export const Gapura: React.FC = () => (
  <Solid id="gapura" kind="set" position={[GAPURA_X, 0, 0.02]}>
    <mesh geometry={gapuraGeo} material={LEATHER} />
  </Solid>
);

// ---------------- footprints (the screen shows through them: light-coloured, laid in the ground strip) ----------------
const footGeo = (() => {
  // a bare left foot seen from above, toes toward +x, squashed by the ground's perspective
  const sole = outline([[-0.14, 0], [-0.12, 0.03], [-0.06, 0.034], [0.0, 0.028], [0.06, 0.045], [0.1, 0.04], [0.12, 0.015], [0.115, -0.02], [0.08, -0.042], [0.0, -0.036], [-0.06, -0.032], [-0.12, -0.028]], 5);
  return leather(sole, [], 0.004);
})();
const toeGeo = leather(outline(Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * Math.PI * 2) * 0.017, Math.sin((i / 10) * Math.PI * 2) * 0.012, 1] as Pt), 1), [], 0.004);
const TOES: [number, number, number][] = [[0.158, 0.03, 1.2], [0.163, 0.002, 0.9], [0.157, -0.022, 0.8], [0.146, -0.042, 0.7], [0.13, -0.06, 0.6]];
/** a print pressed into the ground: lit leather colour where the light comes through; `o` fades it in */
export const Footprint: React.FC<{ x: number; y: number; dirX: number; left: boolean; o: number; color: string }> = ({ x, y, dirX, left, o, color }) => {
  const m = useMemo(() => new MeshBasicMaterial({ transparent: true, depthWrite: false }), []);
  if (o <= 0.001) return null;
  m.color.set(color);
  m.opacity = o;
  return (
    <group position={[x, y, 0.08]} scale={[dirX * 1.2, left ? 1.6 : -1.6, 1]}>
      <mesh geometry={footGeo} material={m} />
      {TOES.map(([tx, ty, s], i) => (
        <mesh key={i} geometry={toeGeo} material={m} position={[tx, ty, 0]} scale={[s, s, 1]} />
      ))}
    </group>
  );
};

// ---------------- light effects (FX layer, additive) ----------------
const fxMat = (frag: string) =>
  new ShaderMaterial({
    uniforms: { uO: { value: 1 }, uC: { value: new Color("#ffcf8a") }, uK: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: frag,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });

/** expanding ring of sound — drawn as a soft line on the screen */
const RING_FRAG = /* glsl */ `uniform float uO, uK; uniform vec3 uC; varying vec2 vUv;
  void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p);
    float w = 0.05 + 0.05 * uK; float a = (1.0 - smoothstep(0.0, w, abs(r - 0.92))) * uO; gl_FragColor = vec4(uC * a, a); }`;
export const Ring: React.FC<{ x: number; y: number; age: number; size?: number; color?: string; gain?: number }> = ({ x, y, age, size = 1.4, color = "#ffd7a0", gain = 1 }) => {
  const m = useMemo(() => fxMat(RING_FRAG), []);
  if (age < 0 || age > 1.2) return null;
  const k = age / 1.2;
  m.uniforms.uO.value = (1 - k) * (1 - k) * 0.85 * gain * Math.min(1, age / 0.12);
  m.uniforms.uK.value = k;
  (m.uniforms.uC.value as Color).set(color);
  const s = 0.15 + size * Math.sqrt(k);
  return (
    <mesh position={[x, y, 0.09]} scale={[s, s * 0.85, 1]} material={m} layers={FX_LAYER}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
};

/** the torch beam: a soft wedge of light on the screen from the lamp head */
const BEAM_FRAG = /* glsl */ `uniform float uO; uniform vec3 uC; varying vec2 vUv;
  void main(){ float u = vUv.x; float v = (vUv.y - 0.5) * 2.0; float spread = 0.12 + 0.88 * u;
    float a = (1.0 - smoothstep(0.55, 1.0, abs(v) / spread)) * smoothstep(0.0, 0.05, u) * pow(1.0 - u, 1.6) * uO;
    gl_FragColor = vec4(uC * a, a); }`;
export const Beam: React.FC<{ x: number; y: number; ang: number; o: number; len?: number }> = ({ x, y, ang, o, len = 3.2 }) => {
  const m = useMemo(() => fxMat(BEAM_FRAG), []);
  if (o <= 0.001) return null;
  m.uniforms.uO.value = o;
  (m.uniforms.uC.value as Color).set("#fff0c8");
  return (
    <group position={[x, y, 0.004]} rotation={[0, 0, ang]}>
      <mesh position={[len / 2, 0, 0]} material={m} layers={FX_LAYER}>
        <planeGeometry args={[len, len * 0.75]} />
      </mesh>
    </group>
  );
};

/** halo around the street lamp bulb */
const HALO_FRAG = /* glsl */ `uniform float uO; uniform vec3 uC; varying vec2 vUv;
  void main(){ float r = length(vUv * 2.0 - 1.0); float a = exp(-r * r * 6.0) * uO; gl_FragColor = vec4(uC * a, a); }`;
export const Halo: React.FC<{ x: number; y: number; o: number; size?: number; color?: string }> = ({ x, y, o, size = 1.2, color = "#ffd49a" }) => {
  const m = useMemo(() => fxMat(HALO_FRAG), []);
  if (o <= 0.001) return null;
  m.uniforms.uO.value = o;
  (m.uniforms.uC.value as Color).set(color);
  return (
    <mesh position={[x, y, 0.1]} scale={[size, size, 1]} material={m} layers={FX_LAYER}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
};

/** mist in front of the puppets: soft pale veils drifting from the bamboo */
const MIST_FRAG = /* glsl */ `uniform float uO, uK; uniform vec3 uC; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  void main(){ vec2 p = vUv * vec2(6.0, 2.0) + vec2(-uK * 0.25, 0.0);
    float f = n(p) * 0.6 + n(p * 2.1 + 3.0) * 0.4;
    float a = smoothstep(0.35, 0.85, f) * smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y)) * smoothstep(0.0, 0.15, vUv.x) * (1.0 - smoothstep(0.85, 1.0, vUv.x)) * uO;
    gl_FragColor = vec4(uC * a, a); }`;
export const Mist: React.FC<{ x: number; y: number; w: number; h: number; o: number; t: number; z?: number }> = ({ x, y, w, h, o, t, z = 0.15 }) => {
  const m = useMemo(() => {
    const mm = fxMat(MIST_FRAG);
    mm.blending = AdditiveBlending;
    return mm;
  }, []);
  if (o <= 0.001) return null;
  m.uniforms.uO.value = o;
  m.uniforms.uK.value = t;
  (m.uniforms.uC.value as Color).set("#8a7766");
  return (
    <mesh position={[x, y, z]} material={m} layers={FX_LAYER}>
      <planeGeometry args={[w, h]} />
    </mesh>
  );
};

/** the thing behind his back: a puppet held far from the screen throws a huge, soft shadow — drawn as a soft-edged
 *  figure (hunched body, head bent forward, long hair) whose edge blur is the distance from the kelir */
const GHOST_FRAG = /* glsl */ `uniform float uO, uK; varying vec2 vUv;
  float el(vec2 p, vec2 c, vec2 r){ vec2 q = (p - c) / r; return (length(q) - 1.0) * min(r.x, r.y); }
  float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
  void main(){
    vec2 p = vUv * vec2(1.0, 2.0);
    float d = el(p, vec2(0.5, 0.62), vec2(0.27, 0.62));          // body
    d = smin(d, el(p, vec2(0.58, 1.32), vec2(0.17, 0.2)), 0.12);  // head, bent forward
    d = smin(d, el(p, vec2(0.66, 1.02), vec2(0.13, 0.36)), 0.1);  // hair falling in front
    d = smin(d, el(p, vec2(0.78, 0.62), vec2(0.06, 0.4)), 0.08);  // a long arm hanging
    float soft = 0.06 + 0.16 * uK;
    float a = (1.0 - smoothstep(-soft, soft, d)) * uO;
    gl_FragColor = vec4(0.0, 0.0, 0.0, a);
  }`;
const ghostMat = new ShaderMaterial({
  uniforms: { uO: { value: 0 }, uK: { value: 1 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: GHOST_FRAG,
  transparent: true,
  depthWrite: false,
});
/** `s` > 1: farther from the screen = bigger and softer */
export const Ghost: React.FC<{ x: number; o: number; s: number }> = ({ x, o, s }) => {
  if (o <= 0.001) return null;
  ghostMat.uniforms.uO.value = o;
  ghostMat.uniforms.uK.value = Math.max(0, Math.min(1, (s - 0.9) * 2));
  return (
    <mesh position={[x, 1.05 * 2.0 * s * 0.5 * 1.9 - 0.1, 0.065]} scale={[1.9 * s, 3.8 * s, 1]} material={ghostMat}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
};
