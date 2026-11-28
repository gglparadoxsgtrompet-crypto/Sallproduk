// SMAA's two lookup textures (area / search) are data-URL images that three loads asynchronously: until they are
// uploaded, SMAAPass passes the frame through untouched — so the first frame of every render tab, and every still,
// would go out without antialiasing. useSmaaSiap(smaa) holds that frame (delayRender) until both textures are ready,
// then draws it again. Call it inside the <ThreeCanvas>, in the component that owns the composer which got
// pasangSMAA() from ./kualitas.ts. Never blocks a render: after 3 s it lets the frame go as it is.
import { useLayoutEffect } from "react";
import { useThree } from "@react-three/fiber";
import { continueRender, delayRender } from "remotion";
import type { Texture } from "three";
import type { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";

export const useSmaaSiap = (smaa: SMAAPass | null | undefined) => {
  const advance = useThree((s) => s.advance);
  useLayoutEffect(() => {
    if (!smaa) return;
    const p = smaa as unknown as { _areaTexture?: Texture; _searchTexture?: Texture; areaTexture?: Texture; searchTexture?: Texture };
    const tex = [p._areaTexture ?? p.areaTexture, p._searchTexture ?? p.searchTexture].filter((t): t is Texture => !!t);
    const ready = () => tex.every((t) => t.version > 0);
    if (!tex.length || ready()) return;
    const handle = delayRender("SMAA lookup textures");
    const t0 = performance.now();
    let open = true;
    const done = () => {
      if (!open) return;
      open = false;
      continueRender(handle);
    };
    const poll = () => {
      if (!open) return;
      if (ready() || performance.now() - t0 > 3000) {
        advance(performance.now());
        done();
      } else setTimeout(poll, 4);
    };
    poll();
    return done;
  }, [smaa, advance]);
};
