// Wayang villagers for "Ronda Terakhir": head in profile, wide frontal chest, long jointed arms on rods (tuding), a
// main rod (gapit) down into the banana trunk. Pak Darto (blangkon, lurik shirt, kawung sarung), Mbah Karto (iket,
// hunched back, beard, cane). Arms are posed with angles or reached with a two-link IK, all from the film clock.

import React, { useMemo } from "react";
import { MeshBasicMaterial, Vector2, type BufferGeometry } from "three";
import { Solid } from "../../core/qa/scene-qa.tsx";
import { border, circle, diamond, ellipse, leather, outline, pattern, slot, type Pt } from "./shapes.ts";

export const LEATHER = new MeshBasicMaterial({ color: "#140b06" });
export const ROD = new MeshBasicMaterial({ color: "#0b0603" });

const D = Math.PI / 180;
/** direction of a limb at angle a (degrees, 0 = hanging down, + = swinging forward) */
export const dir = (a: number) => new Vector2(Math.sin(a * D), -Math.cos(a * D));

export type Arm = { sh: number; el: number };
export type Rig = {
  body: BufferGeometry;
  upper: BufferGeometry;
  fore: BufferGeometry;
  L1: number;
  L2: number;
  shF: [number, number];
  shB: [number, number];
  mouth: [number, number];
};

/** two-link IK in puppet space: angles that put the wrist on `p` (elbow bends down/back) */
export const reach = (rig: Rig, front: boolean, p: [number, number]): Arm => {
  const s = front ? rig.shF : rig.shB;
  const v = new Vector2(p[0] - s[0], p[1] - s[1]);
  const d = Math.min(rig.L1 + rig.L2 - 1e-3, Math.max(0.05, v.length()));
  const base = Math.atan2(v.x, -v.y) / D; // angle of the shoulder→target line
  const cosA = (rig.L1 * rig.L1 + d * d - rig.L2 * rig.L2) / (2 * rig.L1 * d);
  const A = Math.acos(Math.max(-1, Math.min(1, cosA))) / D;
  const cosB = (rig.L1 * rig.L1 + rig.L2 * rig.L2 - d * d) / (2 * rig.L1 * rig.L2);
  const B = 180 - Math.acos(Math.max(-1, Math.min(1, cosB))) / D;
  // elbow below the line: shoulder turns back by A, forearm forward by B
  return { sh: base - A, el: B };
};
export const wrist = (rig: Rig, front: boolean, a: Arm) => {
  const s = front ? rig.shF : rig.shB;
  const e = new Vector2(...s).add(dir(a.sh).multiplyScalar(rig.L1));
  return e.add(dir(a.sh + a.el).multiplyScalar(rig.L2));
};
export const mixArm = (a: Arm, b: Arm, k: number): Arm => ({ sh: a.sh + (b.sh - a.sh) * k, el: a.el + (b.el - a.el) * k });

// ---------- arms (shared) ----------
const upperPts: Pt[] = [[-0.05, 0.05], [0.0, 0.075], [0.05, 0.05], [0.045, -0.2], [0.034, -0.44], [0.0, -0.52], [-0.034, -0.44], [-0.045, -0.2]];
const forePts: Pt[] = [
  [-0.032, 0.03], [0.032, 0.03], [0.028, -0.3], [0.022, -0.44], [0.05, -0.47], [0.1, -0.49], [0.135, -0.525, 1], [0.09, -0.53], [0.11, -0.56, 1],
  [0.05, -0.56], [0.01, -0.58], [-0.03, -0.55], [-0.035, -0.47], [-0.025, -0.3],
];
const armGeos = (() => {
  const up = outline(upperPts, 5);
  const fo = outline(forePts, 5);
  return {
    upper: leather(up, [diamond(0, -0.05, 0.018), circle(0, -0.13, 0.009)]),
    fore: leather(fo, [circle(0, -0.4, 0.008), slot(0, -0.43, 0.04, 0.008)]),
  };
})();

// ---------- Pak Darto ----------
const dartoPts: Pt[] = [
  [-0.2, 0.0, 1], [-0.16, 0.1], [-0.27, 0.15, 1], [-0.25, 0.45], [-0.23, 0.85], [-0.22, 1.08], [-0.19, 1.17, 1], [-0.23, 1.38], [-0.29, 1.55],
  [-0.27, 1.64, 1], [-0.1, 1.69], [-0.09, 1.77], [-0.19, 1.8], [-0.25, 1.88], [-0.19, 1.95, 1], [-0.12, 2.05], [0.0, 2.12], [0.12, 2.1],
  [0.18, 2.03, 1], [0.165, 1.985, 1], [0.19, 1.935], [0.215, 1.9], [0.3, 1.845, 1], [0.22, 1.83, 1], [0.275, 1.795, 1], [0.205, 1.785, 1],
  [0.215, 1.755], [0.2, 1.72], [0.17, 1.7, 1], [0.1, 1.68], [0.09, 1.64, 1], [0.19, 1.58], [0.24, 1.42], [0.25, 1.25], [0.21, 1.14, 1],
  [0.25, 1.05], [0.27, 0.7], [0.3, 0.3], [0.33, 0.15, 1], [0.16, 0.12], [0.2, 0.06], [0.34, 0.0, 1], [0.06, 0.0, 1], [0.03, 0.05, 1], [-0.02, 0.0, 1],
];
export const DARTO: Rig = (() => {
  const b = outline(dartoPts, 6);
  const holes = [
    ellipse(0.185, 1.905, 0.018, 0.008, -0.15), // eye
    ...pattern(b, { x0: -0.16, x1: 0.14, y0: 1.99, y1: 2.07 }, 0.05, 0.04, (x, y) => circle(x, y, 0.009), 0.025), // blangkon batik
    ...pattern(b, { x0: -0.2, x1: 0.22, y0: 1.24, y1: 1.54 }, 0.065, 0.3, (x, y) => slot(x, y + 0.15, 0.012, 0.26), 0.035, false), // lurik stripes
    ...pattern(b, { x0: -0.17, x1: 0.22, y0: 1.13, y1: 1.13 }, 0.05, 1, (x, y) => slot(x, y, 0.03, 0.014), 0.012, false), // belt
    ...pattern(b, { x0: -0.2, x1: 0.26, y0: 0.27, y1: 0.97 }, 0.095, 0.095, (x, y) => kawung(x, y), 0.05), // sarung kawung
    ...border(b, 0.022, 0.07, (x, y) => circle(x, y, 0.006), (p) => p.y < 0.2 && p.y > 0.12), // hem dots
  ];
  return { body: leather(b, holes), ...armGeos, L1: 0.5, L2: 0.5, shF: [0.12, 1.58], shB: [-0.17, 1.58], mouth: [0.24, 1.78] };
})();
function kawung(x: number, y: number) {
  // four-petal kawung reduced to a single carved petal pair (holes may not touch)
  return ellipse(x, y, 0.02, 0.011, ((Math.round(x * 100) + Math.round(y * 100)) % 2) * Math.PI * 0.5);
}

// ---------- Mbah Karto ----------
const mbahPts: Pt[] = [
  [-0.18, 0, 1], [-0.14, 0.1], [-0.24, 0.14, 1], [-0.22, 0.5], [-0.22, 0.9], [-0.2, 1.08, 1], [-0.26, 1.3], [-0.28, 1.45], [-0.22, 1.56, 1],
  [-0.08, 1.6], [0.0, 1.64], [-0.06, 1.7], [-0.15, 1.7, 1], [-0.1, 1.76], [-0.19, 1.79, 1], [-0.06, 1.83], [0.08, 1.88], [0.18, 1.84], [0.22, 1.78, 1],
  [0.215, 1.745, 1], [0.24, 1.7], [0.27, 1.66, 1], [0.24, 1.645, 1], [0.26, 1.61], [0.245, 1.6, 1], [0.27, 1.5, 1], [0.2, 1.55], [0.15, 1.57, 1],
  [0.17, 1.46], [0.21, 1.3], [0.22, 1.17], [0.18, 1.06, 1], [0.22, 0.98], [0.24, 0.6], [0.27, 0.28], [0.3, 0.14, 1], [0.14, 0.11], [0.18, 0.05],
  [0.31, 0, 1], [0.05, 0, 1], [0.02, 0.05, 1], [-0.03, 0, 1],
];
export const MBAH: Rig = (() => {
  const b = outline(mbahPts, 6);
  const holes = [
    ellipse(0.205, 1.73, 0.017, 0.007, -0.2),
    slot(0.17, 1.765, 0.035, 0.006, 0.25), // brow wrinkle
    ...pattern(b, { x0: -0.05, x1: 0.15, y0: 1.79, y1: 1.85 }, 0.045, 0.04, (x, y) => diamond(x, y, 0.012), 0.02), // iket
    ...pattern(b, { x0: -0.2, x1: 0.18, y0: 1.18, y1: 1.45 }, 0.06, 0.07, (x, y) => circle(x, y, 0.011), 0.04), // surjan dots
    ...pattern(b, { x0: -0.18, x1: 0.24, y0: 0.25, y1: 0.98 }, 0.1, 0.12, (x, y) => slot(x, y, 0.09, 0.012, 0.6), 0.05), // parang slashes
  ];
  return { body: leather(b, holes), ...armGeos, L1: 0.48, L2: 0.5, shF: [0.1, 1.42], shB: [-0.18, 1.45], mouth: [0.25, 1.68] };
})();

// ---------- props ----------
const stickPts: Pt[] = [[-0.018, 0.0, 1], [0.018, 0.0, 1], [0.03, 0.26], [0.04, 0.3], [0.0, 0.33], [-0.04, 0.3], [-0.03, 0.26]];
export const STICK = leather(outline(stickPts, 4), [circle(0, 0.27, 0.01)]);
const senterPts: Pt[] = [[-0.03, -0.05, 1], [0.03, -0.05, 1], [0.03, 0.1, 1], [0.055, 0.15, 1], [-0.055, 0.15, 1], [-0.03, 0.1, 1]];
export const SENTER = leather(outline(senterPts, 1), [slot(0, 0.02, 0.012, 0.06)]);
const canePts: Pt[] = [[-0.015, 0, 1], [0.015, 0, 1], [0.015, 1.05], [0.06, 1.12], [0.04, 1.16], [-0.015, 1.1]];
export const CANE = leather(outline(canePts, 4));

// ---------- component ----------
export type Pose = {
  x: number;
  y?: number;
  /** +1 facing right, −1 facing left; anything between = mid-turn (the puppet is flipped on the screen) */
  face: number;
  lean?: number;
  front: Arm;
  back: Arm;
};

const Rod: React.FC<{ a: Vector2; b: Vector2; w?: number; z?: number }> = ({ a, b, w = 0.012, z = 0.02 }) => {
  const len = a.distanceTo(b), ang = Math.atan2(b.y - a.y, b.x - a.x);
  return (
    <mesh position={[(a.x + b.x) / 2, (a.y + b.y) / 2, z]} rotation={[0, 0, ang]} material={ROD}>
      <boxGeometry args={[len, w, 0.008]} />
    </mesh>
  );
};

const ArmMesh: React.FC<{ rig: Rig; front: boolean; a: Arm; z: number; children?: React.ReactNode }> = ({ rig, front, a, z, children }) => {
  const s = front ? rig.shF : rig.shB;
  return (
    <group position={[s[0], s[1], z]} rotation={[0, 0, a.sh * D]}>
      <mesh geometry={rig.upper} material={LEATHER} />
      <group position={[0, -rig.L1, 0.004]} rotation={[0, 0, a.el * D]}>
        <mesh geometry={rig.fore} material={LEATHER} />
        <group position={[0, -rig.L2, 0.004]}>{children}</group>
      </group>
    </group>
  );
};

export const Puppet: React.FC<{
  id: string;
  rig: Rig;
  pose: Pose;
  z?: number;
  frontHold?: React.ReactNode;
  backHold?: React.ReactNode;
  extra?: React.ReactNode;
  touch?: string[];
}> = ({ id, rig, pose, z = 0.06, frontHold, backHold, extra, touch }) => {
  const wF = wrist(rig, true, pose.front), wB = wrist(rig, false, pose.back);
  const rodLen = useMemo(() => -1.0, []);
  // rods hang from the hands to the dalang below the screen; they keep a slight outward slant
  const rodF = new Vector2(wF.x + 0.12, rodLen), rodB = new Vector2(wB.x - 0.1, rodLen);
  return (
    <group position={[pose.x, pose.y ?? 0, z]} scale={[pose.face, 1, 1]}>
      <group rotation={[0, 0, (pose.lean ?? 0) * D]}>
        <Solid id={id} kind="body" touch={touch}>
          <ArmMesh rig={rig} front={false} a={pose.back} z={-0.012}>
            {backHold}
          </ArmMesh>
          <mesh geometry={rig.body} material={LEATHER} />
          <ArmMesh rig={rig} front a={pose.front} z={0.014}>
            {frontHold}
          </ArmMesh>
          {extra}
        </Solid>
        <Rod a={new Vector2(0.02, 1.2)} b={new Vector2(0.0, -1.0)} w={0.022} z={-0.02} />
        <Rod a={wF} b={rodF} z={0.03} />
        <Rod a={wB} b={rodB} z={-0.024} />
      </group>
    </group>
  );
};
