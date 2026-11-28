// "Ciri": the look that belongs to ONE creator, for the styles built straight on the core (ULIK, SKALA). The seed in
// the project's `src/ciri.json` (made once per computer by new-project.mjs) picks each knob of a style's skin, so two
// buyers who make the same topic do not publish the same-looking film, and one creator's films stay recognisably theirs.
//   const C = ciri("ulik");                                        // one picker per style (styles pick independently)
//   const AKSEN = C.named("aksen", TERANG, 1).value;               // a named option; "aksen": "#12B886" in ciri.json wins
//   const SUDUT = C.oneOf("sudut", [8, 20, 2] as const, 2);        // one of a list; a pinned value in ciri.json wins
// Rules: seed 0 = the house look (the FIRST option of every list — what the example films show); a value pinned in
// ciri.json (a Preset Kreator's brand colour, "teksnya jangan pakai kotak") wins over the seed; the same seed always
// gives the same look. What changes per FILM (place, time of day, camera, ladder) is not here: that is the variety
// ledger (scripts/variasi.mjs). Try another creator's look without touching files:
//   PROPS='{"ciri":{"seed":4821057}}' node scripts/stills.mjs out/x 6s,21s <Name>Preview

import { getInputProps } from "remotion";
import file from "../../ciri.json";

export type CiriFile = {
  seed: number;
  /** a name from the style's accent list, or any hex colour */
  aksen?: string;
  /** a name from the style's card tones */
  kartu?: string;
  /** corner radius of pills and chips, px (cards scale from it) */
  sudut?: number;
  /** how the spoken word is marked in the captions */
  teks?: string;
  [knob: string]: unknown;
};

const props = (typeof window === "undefined" ? {} : (getInputProps() as { ciri?: Partial<CiriFile> })).ciri ?? {};
export const CIRI_FILE: CiriFile = { ...(file as CiriFile), ...props };
export const SEED = Math.abs(Math.trunc(Number(CIRI_FILE.seed) || 0));

const hash = (seed: number, salt: number) => {
  let x = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
};

/** The picker of one style. `salt` = a different small number per knob. */
export const ciri = (gaya: string) => {
  const g = [...gaya].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7);
  const pick = <T,>(list: readonly T[], salt: number): T => list[SEED === 0 ? 0 : hash((SEED ^ g) >>> 0, salt) % list.length];
  return {
    seed: SEED,
    /** the seed's choice from a list (seed 0 → the first) */
    pick,
    /** a knob with named options: a pinned name wins, then a pinned raw value `raw` accepts (default: a hex colour), then the seed */
    named: <T,>(knob: string, options: Record<string, T>, salt: number, raw: (v: string) => T | undefined = (v) => (/^#[0-9a-f]{3,8}$/i.test(v) ? (v as unknown as T) : undefined)) => {
      const pinned = CIRI_FILE[knob];
      if (typeof pinned === "string") {
        if (pinned in options) return { name: pinned, value: options[pinned] };
        const v = raw(pinned);
        if (v !== undefined) return { name: pinned, value: v };
      }
      const name = pick(Object.keys(options), salt);
      return { name, value: options[name] };
    },
    /** a knob that is one of a list of words or numbers: a pinned value wins (a word must be in the list), then the seed */
    oneOf: <T extends string | number>(knob: string, list: readonly T[], salt: number): T => {
      const pinned = CIRI_FILE[knob];
      if (typeof pinned === "number" && typeof list[0] === "number") return pinned as T;
      if (typeof pinned === "string" && (list as readonly unknown[]).includes(pinned)) return pinned as T;
      return pick(list, salt);
    },
  };
};

// ---- shared vocabulary: a style may use these lists or its own (the first entry is always the style's house look) ----
/** Light, saturated accents: dark text sits on them (label pills, the spoken word) over a dark or photographic picture. */
export const TERANG = { kuning: "#FFCB3D", limau: "#B9E54A", toska: "#45DCC6", langit: "#6CC3FF", mawar: "#FF8FB8", lavender: "#C3ACFF" };
/** Card tones as rgb (the card's own alpha is the style's): warm dark first. */
export const KARTU = { kopi: [22, 17, 11], malam: [12, 18, 36], hutan: [11, 25, 20], anggur: [32, 14, 28], batu: [17, 20, 25] } as Record<string, [number, number, number]>;
/** How the spoken word is marked in the captions: on an accent block · accent with an underline · accent, raised. */
export const TEKS = ["blok", "garis", "tebal"] as const;
export const rgba = (rgb: readonly number[], a: number, k = 1) => `rgba(${rgb.map((v) => Math.round(v * k)).join(",")},${a})`;
