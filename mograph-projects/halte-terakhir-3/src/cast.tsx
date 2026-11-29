import type {CastEntry} from './styles/babad/costumes';

// Casting lineup (character looks, BABAD). Before animating, the episode puts its cast here — one entry per character
// with the identifying cues from the casting sheet as `note` — and `npm run cast` renders out/qc/cast.png to check them.
// Keep each character's Outfit exported from here and import it in Episode.tsx, so the lineup and the film never drift.
// Empty = the lineup shows every costume preset (COSTUMES in src/styles/babad/costumes.tsx).
//
// import {costume} from './styles/babad/costumes';
// export const WIJAYA = costume('majapahit-prajurit', {sash: '#D8433B'});
// export const CAST: CastEntry[] = [{label: 'Raden Wijaya', note: 'gelung · dada terbuka · kain', o: WIJAYA}];
export const CAST: CastEntry[] = [];
