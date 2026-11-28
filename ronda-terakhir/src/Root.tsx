import React from "react";
import { Composition } from "remotion";
import { PRESETS, PRESETS_WIDE } from "./core/film/frame.ts";
import { Showcase } from "./scenes/showcase/Showcase.tsx";
import { hdSize } from "./core/hd/hd.ts";
import { Ronda } from "./scenes/ronda/Ronda.tsx";
import { SECONDS as RONDA_S } from "./scenes/ronda/timing.ts";

// Register each film twice: a preview (540 × 960 @ 30, for approval) and a final (1080 × 1920 @ 60).
// The 3D renders natively at each size, so the preview is cheap and the final is sharp.
// Portrait 9:16 is the default. Only when the user asks for landscape 16:9, register the film again with
// PRESETS_WIDE as `<Name>PreviewWide` / `<Name>FinalWide` (960 × 540 @ 30, 1920 × 1080 @ 60) and direct it for the
// wide frame: Stage3D hands the overlay a 1920 × 1080 layout, wideFov() keeps the lens feel (see core/film/frame.ts).
const { preview, final } = PRESETS;
const wide = PRESETS_WIDE;
// HD twin: give each final a `<Final>HD` twin — the same component and props at 1.5× (1620 × 2880, wide 2880 × 1620).
// scripts/render-final.mjs --comp=<Final> draws the final itself at 1× with SMAA (profile "standar", or "hemat" on a
// lighter computer); only with --hd (KREATORLAB_QUALITY=maks, "kualitas maksimal") does it render the twin and
// lanczos-downscale it to the final's size with a high-quality encode (about 2× the time).
const HD = hdSize(final.width, final.height), HD_WIDE = hdSize(wide.final.width, wide.final.height);

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="RondaPreview" component={Ronda} durationInFrames={Math.ceil(RONDA_S * preview.fps)} fps={preview.fps} width={preview.width} height={preview.height} />
    <Composition id="RondaFinal" component={Ronda} durationInFrames={Math.ceil(RONDA_S * final.fps)} fps={final.fps} width={final.width} height={final.height} />
    <Composition id="RondaFinalHD" component={Ronda} durationInFrames={Math.ceil(RONDA_S * final.fps)} fps={final.fps} width={HD.width} height={HD.height} />
    <Composition id="ShowcasePreview" component={Showcase} durationInFrames={6 * preview.fps} fps={preview.fps} width={preview.width} height={preview.height} />
    <Composition id="ShowcaseFinal" component={Showcase} durationInFrames={6 * final.fps} fps={final.fps} width={final.width} height={final.height} />
    <Composition id="ShowcaseFinalHD" component={Showcase} durationInFrames={6 * final.fps} fps={final.fps} width={HD.width} height={HD.height} />
    <Composition id="ShowcasePreviewWide" component={Showcase} durationInFrames={6 * wide.preview.fps} fps={wide.preview.fps} width={wide.preview.width} height={wide.preview.height} />
    <Composition id="ShowcaseFinalWide" component={Showcase} durationInFrames={6 * wide.final.fps} fps={wide.final.fps} width={wide.final.width} height={wide.final.height} />
    <Composition id="ShowcaseFinalWideHD" component={Showcase} durationInFrames={6 * wide.final.fps} fps={wide.final.fps} width={HD_WIDE.width} height={HD_WIDE.height} />
  </>
);
