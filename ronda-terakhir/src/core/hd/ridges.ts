// KREATORLAB HD layer — hazy distant ridges (shared, imperative three.js; wrap in <primitive> from React).
// Two smooth ranges far behind a set, coloured from the look's sky (a near-horizon haze tone), feet sunk in the
// haze, no shadows. They give a tall 9:16 frame a horizon with aerial depth instead of one giant fogged hill.
// MUST stay on FX_LAYER (core/render/Post.tsx): GTAO reads a wall that far as fully occluded → black; DOF skips it.

import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial } from "three";
/** = FX_LAYER of core/render/Post.tsx and of the WORLDFORGE stage (kept here as a literal so plain-Node scripts
 *  that import a world module do not pull in a .tsx file). */
const FX_LAYER = 1;

export type RidgeSpec = {
  /** Distance of each range from `centre` (metres) and its peak height. */
  rings: { r: number; h: number; color: string; seed: number }[];
  centre?: [number, number];
  /** Ground level the feet sink below. */
  base?: number;
  /** Haze colour the feet fade into (the scene's fog / horizon colour). */
  haze?: string;
  /** Only this azimuth span is built (radians, centre `az`), or the full circle. */
  span?: number;
  az?: number;
};

const n1 = (x: number, s: number) => {
  // smooth periodic-ish value noise along the ring (C1)
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  const h = (k: number) => {
    const v = Math.sin((k + s * 13.7) * 127.1) * 43758.5453;
    return v - Math.floor(v);
  };
  return h(i) * (1 - u) + h(i + 1) * u;
};

export const makeRidges = (spec: RidgeSpec) => {
  const g = new Group();
  const [cx, cz] = spec.centre ?? [0, 0];
  const base = spec.base ?? 0;
  const span = spec.span ?? Math.PI * 2, az0 = (spec.az ?? 0) - span / 2;
  const mats: MeshBasicMaterial[] = [];
  spec.rings.forEach(({ r, h, color, seed }, k) => {
    const N = 360;
    const pos = new Float32Array((N + 1) * 2 * 3);
    const col = new Float32Array((N + 1) * 2 * 3);
    const top = new Color(color), foot = new Color(spec.haze ?? color);
    for (let i = 0; i <= N; i++) {
      const a = az0 + (span * i) / N;
      const t = (i / N) * 26;
      // soft rolling silhouette: two octaves, no spikes
      const y = base + h * (0.38 + 0.42 * n1(t, seed) + 0.2 * n1(t * 2.7 + 5, seed + 1));
      const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      pos.set([x, y, z], i * 6);
      pos.set([x, base - h * 0.15, z], i * 6 + 3);
      // the crest keeps the ridge colour, the feet sink into the haze (linear in height → soft gradient)
      const k = Math.min(1, (y - base) / (h * 0.95));
      const ct = foot.clone().lerp(top, 0.35 + 0.65 * k);
      col.set([ct.r, ct.g, ct.b], i * 6);
      col.set([foot.r, foot.g, foot.b], i * 6 + 3);
    }
    const idx: number[] = [];
    for (let i = 0; i < N; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, c, b, d);
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(pos, 3));
    geo.setAttribute("color", new BufferAttribute(col, 3));
    geo.setIndex(idx);
    const m = new MeshBasicMaterial({ vertexColors: true, fog: false, side: 2, depthWrite: true });
    mats.push(m);
    const mesh = new Mesh(geo, m);
    mesh.layers.set(FX_LAYER);
    mesh.renderOrder = -5 + k;
    mesh.frustumCulled = false;
    g.add(mesh);
  });
  return { group: g, materials: mats };
};
