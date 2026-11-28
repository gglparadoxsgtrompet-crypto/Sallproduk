// Wayang kulit cut-leather shapes: outlines with sharp and smooth points, carved holes (tatahan) that let the
// blencong light through, thin extrusions so the leather has an edge when the camera moves past it.

import { ExtrudeGeometry, Path, Shape, Vector2, type BufferGeometry } from "three";

export type Pt = [number, number] | [number, number, 1];

/** Closed outline through the points: Catmull-Rom between smooth points, a corner at points marked 1. */
export const outline = (pts: Pt[], seg = 6): Vector2[] => {
  const n = pts.length, out: Vector2[] = [];
  const P = (i: number) => pts[(i + n) % n];
  const sharp = (i: number) => P(i).length === 3;
  for (let i = 0; i < n; i++) {
    const a = P(i), b = P(i + 1);
    const ta = sharp(i) ? [0, 0] : [(P(i + 1)[0] - P(i - 1)[0]) * 0.5, (P(i + 1)[1] - P(i - 1)[1]) * 0.5];
    const tb = sharp(i + 1) ? [0, 0] : [(P(i + 2)[0] - P(i)[0]) * 0.5, (P(i + 2)[1] - P(i)[1]) * 0.5];
    const s = sharp(i) && sharp(i + 1) ? 1 : seg;
    for (let k = 0; k < s; k++) {
      const t = k / s, t2 = t * t, t3 = t2 * t;
      const h1 = 2 * t3 - 3 * t2 + 1, h2 = t3 - 2 * t2 + t, h3 = -2 * t3 + 3 * t2, h4 = t3 - t2;
      out.push(new Vector2(h1 * a[0] + h2 * ta[0] + h3 * b[0] + h4 * tb[0], h1 * a[1] + h2 * ta[1] + h3 * b[1] + h4 * tb[1]));
    }
  }
  return out;
};

export const inside = (p: Vector2, poly: Vector2[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};
const segDist = (p: Vector2, a: Vector2, b: Vector2) => {
  const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / Math.max(1e-9, ab.lengthSq())));
  return a.clone().add(ab.multiplyScalar(t)).distanceTo(p);
};
export const edgeDist = (p: Vector2, poly: Vector2[]) => {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(p, poly[i], poly[(i + 1) % poly.length]));
  return d;
};

// ---- hole makers (all wound clockwise-agnostic; three.js fixes winding) ----
export const circle = (x: number, y: number, r: number) => {
  const p = new Path();
  p.absellipse(x, y, r, r, 0, Math.PI * 2, true, 0);
  return p;
};
export const ellipse = (x: number, y: number, rx: number, ry: number, rot = 0) => {
  const p = new Path();
  p.absellipse(x, y, rx, ry, 0, Math.PI * 2, true, rot);
  return p;
};
export const poly = (pts: [number, number][]) => {
  const p = new Path();
  p.moveTo(pts[0][0], pts[0][1]);
  for (const q of pts.slice(1)) p.lineTo(q[0], q[1]);
  p.closePath();
  return p;
};
export const diamond = (x: number, y: number, r: number) => poly([[x, y + r], [x + r * 0.7, y], [x, y - r], [x - r * 0.7, y]]);
export const slot = (x: number, y: number, w: number, h: number, rot = 0) => {
  const c = Math.cos(rot), s = Math.sin(rot);
  const q = (dx: number, dy: number): [number, number] => [x + dx * c - dy * s, y + dx * s + dy * c];
  return poly([q(-w / 2, -h / 2), q(w / 2, -h / 2), q(w / 2, h / 2), q(-w / 2, h / 2)]);
};

type HoleFn = (x: number, y: number) => Path;
/** Carved pattern: holes on a grid inside `region` (and inside the outline, `margin` from its edge). */
export const pattern = (
  body: Vector2[],
  region: { x0: number; x1: number; y0: number; y1: number },
  dx: number,
  dy: number,
  make: HoleFn,
  margin = 0.03,
  stagger = true,
): Path[] => {
  const out: Path[] = [];
  let row = 0;
  for (let y = region.y0; y <= region.y1 + 1e-6; y += dy, row++) {
    for (let x = region.x0 + (stagger && row % 2 ? dx / 2 : 0); x <= region.x1 + 1e-6; x += dx) {
      const p = new Vector2(x, y);
      if (inside(p, body) && edgeDist(p, body) > margin) out.push(make(x, y));
    }
  }
  return out;
};
/** Holes along the outline, `inset` inside it, every `step`. */
export const border = (body: Vector2[], inset: number, step: number, make: HoleFn, keep?: (p: Vector2) => boolean): Path[] => {
  const out: Path[] = [];
  let acc = step / 2;
  for (let i = 0; i < body.length; i++) {
    const a = body[i], b = body[(i + 1) % body.length];
    const len = a.distanceTo(b);
    const dir = b.clone().sub(a).normalize();
    const nrm = new Vector2(-dir.y, dir.x);
    while (acc < len) {
      const p = a.clone().add(dir.clone().multiplyScalar(acc));
      const q1 = p.clone().add(nrm.clone().multiplyScalar(inset)), q2 = p.clone().sub(nrm.clone().multiplyScalar(inset));
      const q = inside(q1, body) ? q1 : q2;
      if (inside(q, body) && edgeDist(q, body) > inset * 0.7 && (!keep || keep(q))) out.push(make(q.x, q.y));
      acc += step;
    }
    acc -= len;
  }
  return out;
};

export const leather = (body: Vector2[], holes: Path[] = [], depth = 0.012): BufferGeometry => {
  const s = new Shape(body);
  s.holes.push(...holes);
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  return g;
};

/** small seeded random (no Math.random in a film) */
export const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
