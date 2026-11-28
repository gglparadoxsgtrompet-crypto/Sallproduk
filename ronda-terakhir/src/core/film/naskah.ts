// The script clock (shared by every style built on the core): the film's own narration text → times.
// `voice(script, words)` gives captions and `at("a phrase")` anchors; write every camera key, event, label and sound
// cue of a film from those anchors (never as bare seconds), and the film follows whatever the buyer's script says and
// however fast it is read — a new recording or an edited script moves the whole film with it.
//   import vo from "../../../public/audio/vo.timing.json";            // npm run vo -- public/audio/vo.mp3 (whisper word times)
//   const S = voice(SCRIPT, vo.words, { duration: vo.duration });       // no recording yet: voice(SCRIPT, null)
//   const T = { cut: S.at("Kita potong"), sum: S.at("Jadi yang kuat") }; // a phrase must be in the script, exactly
//   export const SECONDS = S.end + 2.4;
// The VO is then muxed at offset 0 (render-final --vo=… without --offset), or pass { offset } here and to --offset.

export type Word = { t: number; w: string };
export type Cap = { a: number; b: number; text: string };
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Start time of every script word: matched to the recording's words where they agree, interpolated in between
 *  (a transcriber writes "30 cm" for "tiga puluh senti" — the captions keep the script). */
const align = (sw: string[], words: Word[]) => {
  const a = sw.map(norm), b = words.map((x) => norm(x.w)), n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] && a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const hit: (number | null)[] = new Array(n).fill(null);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[i] && a[i] === b[j]) { hit[i] = words[j].t; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  const known = hit.map((t, i) => (t === null ? null : i)).filter((i): i is number => i !== null);
  if (!known.length) return sw.map((_, i) => (words[Math.min(m - 1, Math.round((i * (m - 1)) / Math.max(1, n - 1)))]?.t ?? i * 0.4));
  return hit.map((t, i) => {
    if (t !== null) return t;
    const p = [...known].reverse().find((k) => k < i), q = known.find((k) => k > i);
    if (p === undefined) return Math.max(0, (hit[q!] as number) - (q! - i) * 0.3);
    if (q === undefined) return (hit[p] as number) + (i - p) * 0.3;
    return (hit[p] as number) + (((hit[q] as number) - (hit[p] as number)) * (i - p)) / (q - p);
  });
};

/**
 * The film's clock. `script` = the narration exactly as written (ElevenLabs tags in [brackets] are ignored);
 * `words` = the recording's word times, or null for a planned read at `wps` words per second.
 */
export const voice = (script: string, words: Word[] | null, o: { wps?: number; lead?: number; duration?: number; offset?: number } = {}) => {
  const sw = script.replace(/\[[^\]]*\]/g, " ").split(/\s+/).filter(Boolean);
  let times: number[];
  if (words && words.length) times = align(sw, words).map((t) => t + (o.offset ?? 0));
  else {
    let t = o.lead ?? 0.3;
    const wps = o.wps ?? 2.7;
    times = sw.map((w) => {
      const at = t;
      t += (0.55 + norm(w).length / 9) / wps + (/[.!?]$/.test(w) ? 0.42 : /[,;:]$/.test(w) ? 0.16 : 0);
      return at;
    });
  }
  const last = times[times.length - 1] + 0.25 + norm(sw[sw.length - 1]).length * 0.06;
  const end = Math.max((o.duration ?? 0) + (o.offset ?? 0), last);
  const find = (phrase: string) => {
    const p = phrase.split(/\s+/).map(norm).filter(Boolean);
    for (let i = 0; i + p.length <= sw.length; i++) if (p.every((x, k) => norm(sw[i + k]) === x)) return i;
    throw new Error(`voice.at: "${phrase}" is not in the script`);
  };
  return {
    words: sw, times, end,
    /** when the first word of `phrase` is spoken */
    at: (phrase: string) => times[find(phrase)],
    /** when the word after `phrase` starts (or the phrase's own end at the end of the script) */
    after: (phrase: string) => { const i = find(phrase) + phrase.split(/\s+/).filter(Boolean).length; return i < sw.length ? times[i] : last; },
    /** captions: 2–4 words per chunk, broken at punctuation, timed word by word */
    caps: (max = 4, chars = 26): Cap[] => {
      const out: { i: number; n: number }[] = [];
      let i0 = 0;
      for (let i = 0; i < sw.length; i++) {
        const n = i - i0 + 1, len = sw.slice(i0, i + 1).join(" ").length;
        const stop = /[.!?,;:]$/.test(sw[i]) || i === sw.length - 1;
        const full = n >= max || (i + 1 < sw.length && len + 1 + sw[i + 1].length > chars);
        if (stop || full) { out.push({ i: i0, n }); i0 = i + 1; }
      }
      // never leave a single short word alone when it can join its neighbour
      for (let k = out.length - 1; k > 0; k--) {
        const c = out[k], p = out[k - 1];
        if (c.n === 1 && p.n < max && !/[.!?]$/.test(sw[p.i + p.n - 1]) && sw.slice(p.i, c.i + 1).join(" ").length <= chars + 6) { p.n += 1; out.splice(k, 1); }
      }
      // a lone word after a full chunk takes the previous chunk's last word with it (never across punctuation)
      for (let k = 1; k < out.length; k++) {
        const c = out[k], p = out[k - 1];
        if (c.n === 1 && p.n >= 3 && !/[.!?,;:]$/.test(sw[p.i + p.n - 1])) { p.n -= 1; c.i -= 1; c.n = 2; }
      }
      return out.map((c, k) => {
        const a = times[c.i], nextA = k + 1 < out.length ? times[out[k + 1].i] : last;
        const lastW = times[c.i + c.n - 1] + 0.3 + norm(sw[c.i + c.n - 1]).length * 0.05;
        return { a, b: Math.min(nextA - 0.04, Math.max(lastW, a + 0.5)), text: sw.slice(c.i, c.i + c.n).join(" "), at: sw.slice(c.i, c.i + c.n).map((_, j) => times[c.i + j]) } as Cap & { at: number[] };
      });
    },
  };
};
export type Voice = ReturnType<typeof voice>;

