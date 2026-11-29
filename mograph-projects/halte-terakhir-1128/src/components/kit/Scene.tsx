import React from 'react';
import {interpolate, Easing} from 'remotion';
import {halusDissolve, halusDrift, useHalus} from '../../lib/halus';
import {useFrame} from '../../format';

// HALUS (v1.16) scene helpers for the two base looks built from this kit.
//   MIDNIGHT (level 'drift', the dark editorial UI kit): <KitScene look="MIDNIGHT"> around the VISUAL of a scene (phone,
//     money, charts, map) — headlines (KineticHeadline), SimulasiBadge, captions stay outside and still. Cuts stay cuts.
//   MINIATUR (level 'full', IsoCity + PersonFigure + Warung): IsoCity drifts by itself (prop `halusScene`), PersonFigure
//     and Warung bring soft contact shadows + idle; <KitScene look="MINIATUR" at={sceneStart}> also zoom-dissolves a scene
//     in over the previous one (keep the previous one mounted until at + 0.3). Draw <HalusLightDiv ink={C.navy}> over it.
// With HALUS off every helper is a pass-through: the kit renders exactly as v1.15.

const INOUT = Easing.inOut(Easing.cubic);
const io = (t: number, a: number, b: number) => interpolate(t, [a, b], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: INOUT});

/** Drift of a scene chain: scene k runs from starts[k] to starts[k + 1] (the last to `end`); drifts blend over ±0.3 s
 *  around each start (no jump when a scene continues under a camera move). Zoom always covers the pan (no bare edge). */
export const kitDrift = (t: number, starts: number[], end: number, amount = 1, W = 1080, i0 = 0) => {
  let z = 1, px = 0;
  starts.forEach((a, k) => {
    const d = halusDrift(t, a, starts[k + 1] ?? end, i0 + k, amount);
    const w = k === 0 ? 1 : io(t, a - 0.3, a + 0.3);
    z += (d.z - z) * w;
    px += (d.px - px) * w;
  });
  return {z: Math.max(z, 1 + (2 * Math.abs(px)) / W), px};
};

/**
 * Scene wrapper (HTML layers). HALUS on → slow drift about (fx, fy) for the scene on screen from `from` to `to` (scene
 * index `i` picks push-in / pull-back / pan), and with `at` set (MINIATUR, level 'full' only) a zoom-dissolve entrance
 * at `at`. HALUS off (or MIDNIGHT's `at`) → pass-through. Put headlines, badges, captions OUTSIDE it.
 */
export const KitScene: React.FC<{
  look: 'MIDNIGHT' | 'MINIATUR'; t: number; from: number; to: number; i?: number; amount?: number; fx?: number; fy?: number;
  at?: number | null; children: React.ReactNode;
}> = ({look, t, from, to, i = 0, amount = 1, fx, fy, at = null, children}) => {
  const h = useHalus(look);
  const fr = useFrame();
  if (!h.drift) return <>{children}</>;
  const {z, px} = kitDrift(t, [from], to, amount, fr.W, i);
  const d = h.full && at !== null ? halusDissolve(t, at) : {opacity: 1, z: 1};
  return (
    <div style={{position: 'absolute', left: 0, top: 0, width: fr.W, height: fr.H, opacity: d.opacity === 1 ? undefined : d.opacity,
      transformOrigin: `${fx ?? fr.W / 2}px ${fy ?? fr.H * 0.47}px`, transform: `translateX(${px.toFixed(2)}px) scale(${(z * d.z).toFixed(5)})`}}>
      {children}
    </div>
  );
};
