import React from 'react';
import {Composition} from 'remotion';
import {Main} from './Main';
import {KitGallery} from './KitGallery';
import {HalusLabel} from './qa/HalusLabel';
import {StyleGallery} from './StyleGallery';
import {GALLERY_SECONDS, LookDemo, LOOKS} from './styles/registry';
import {FORMAT, SIZE} from './format';
import project from './project.json';
import {CAST} from './cast';
import {CastSheet, CostumeCatalog} from './styles/babad/costumes';

const P = SIZE.portrait, L = SIZE.landscape;
const CastLineup: React.FC = () => (CAST.length ? <CastSheet cast={CAST} /> : <CostumeCatalog />);

export const Root: React.FC = () => (
  <>
  {/* The delivered video. Size follows "format" in src/project.json (portrait default, landscape on request). */}
  <Composition
    id="Mograph"
    component={Main}
    width={SIZE[FORMAT].width}
    height={SIZE[FORMAT].height}
    fps={60}
    durationInFrames={Math.max(60, Math.ceil(project.durationSeconds * 60))}
  />
  {/* Casting lineup for character looks (BABAD): npm run cast → out/qc/cast.png. Empty src/cast.tsx = preset catalog. */}
  <Composition id="Cast" component={CastLineup} width={SIZE[FORMAT].width} height={SIZE[FORMAT].height} fps={60} durationInFrames={60} />
  {/* Component kit preview / QA sheet: npm run kit-preview (-wide). Never the delivered video. */}
  <Composition id="KitGallery" component={KitGallery} width={P.width} height={P.height} fps={60} durationInFrames={28 * 60} />
  <Composition id="KitGalleryWide" component={KitGallery} width={L.width} height={L.height} fps={60} durationInFrames={28 * 60} />
  {/* Named style kits QA sheet: npm run style-preview (-wide). Never the delivered video. */}
  <Composition id="StyleGallery" component={StyleGallery} width={P.width} height={P.height} fps={60} durationInFrames={GALLERY_SECONDS * 60} />
  <Composition id="StyleGalleryWide" component={StyleGallery} width={L.width} height={L.height} fps={60} durationInFrames={GALLERY_SECONDS * 60} />
  {/* One look at a time (4 s; SEMESTA/PAPAN 8, TUBUH 7, CHAT/ANGKA 6): npm run stills -- --comp=Look-KASET-Wide out/qc 0.5 1.5 2.5 3.5 */}
  {LOOKS.map(({id, seconds = 4}) => (
    <React.Fragment key={id}>
      <Composition id={`Look-${id}`} component={LookDemo} defaultProps={{id}} width={P.width} height={P.height} fps={60} durationInFrames={seconds * 60} />
      <Composition id={`Look-${id}-Wide`} component={LookDemo} defaultProps={{id}} width={L.width} height={L.height} fps={60} durationInFrames={seconds * 60} />
    </React.Fragment>
  ))}
    {/* QA only: label strip for the HALUS before/after sheets (npm run halus-ba) */}
  <Composition id="HalusLabel" component={HalusLabel} defaultProps={{title: 'LOOK'}} width={1096} height={70} fps={60} durationInFrames={1} />
  </>
);
