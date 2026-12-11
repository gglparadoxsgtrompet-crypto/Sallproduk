import React from 'react';
import {useFrame} from '../shared';
import {cl, HEAD, mixHex, MR, nightTone, srnd, tremble} from './kit';

// MERINDING cast — `Remaja`, the round-headed teen in a hoodie (front and back view), with fear acting built in:
// irregular blinks, eye darts (gaze), sweat drops that slide, trembling, a gulp, pale skin, purple dread lines, phone
// light on the face, and a room-light switch (dark). Origin (0, 0) = the seat point between the hips; the head centre
// is at (0, −470), head ≈ 300 px wide, a seated character is ≈ 920 px tall from hair to shoes. Outlined in MR.ink (the
// environments are not), so the cast always pops off the night set.
//
//   <Remaja t look={MRD_CAST.raka} mood="scared" pose="phone" sit gaze={[0.6, -0.2]} lid={blink} sweat={1} tremble={0.6}
//     glow={1} dark={0.7} uid="raka" />
// Moods: calm smile laugh tired curious suspicious uneasy scared terror shock · Poses: phone phoneUp type down mouth
// cheeks hug reach · `view="back"` draws the back (hair, hood, hoodie back) — used for the "photo from behind" reveal.

export type MrdHair = 'messy' | 'short' | 'ponytail' | 'bob' | 'hijab' | 'bun';
export type MrdLook = {
  name: string; skin: string; hair: MrdHair; hairColor: string; top: 'hoodie' | 'kaos' | 'daster'; topColor: string; pants: string; shoes: string;
  hijabColor?: string; glasses?: boolean; old?: boolean; dots?: string;
};
export const MRD_CAST: Record<string, MrdLook> = {
  raka: {name: 'Raka', skin: MR.skin, hair: 'messy', hairColor: MR.hair, top: 'hoodie', topColor: MR.teal, pants: MR.denim, shoes: '#E6E4F0'},
  sari: {name: 'Sari', skin: '#E9AD84', hair: 'ponytail', hairColor: '#2A1A22', top: 'hoodie', topColor: '#C9506A', pants: '#2E2A44', shoes: '#F2EEF8'},
  dini: {name: 'Dini', skin: '#F0C39E', hair: 'hijab', hairColor: '#000000', hijabColor: '#E3A93F', top: 'hoodie', topColor: '#5468CF', pants: '#2B2F4F', shoes: '#ECE8F4'},
  bima: {name: 'Bima', skin: '#C98E67', hair: 'short', hairColor: '#15101E', top: 'hoodie', topColor: '#E0823A', pants: '#2C3560', shoes: '#DADCEB', glasses: true},
  nadia: {name: 'Nadia', skin: '#F6C9A6', hair: 'bob', hairColor: '#3A2232', top: 'kaos', topColor: '#7DC6E8', pants: '#3B3A66', shoes: '#F0ECF8'},
  buRatmi: {name: 'Bu Ratmi', skin: '#E2A983', hair: 'bun', hairColor: '#5A5468', top: 'daster', topColor: '#8F4E9E', dots: '#E7B6EE', pants: '#8F4E9E', shoes: '#B98A5E', old: true},
};

export type MrdMood = 'calm' | 'smile' | 'laugh' | 'tired' | 'curious' | 'suspicious' | 'uneasy' | 'scared' | 'terror' | 'shock';
export type MrdPose = 'phone' | 'phoneUp' | 'type' | 'down' | 'mouth' | 'cheeks' | 'hug' | 'reach';
type Face = {rx: number; ry: number; pr: number; lid: number; bi: number; bo: number; up: number; mouth: string; happy?: boolean; oneBrow?: boolean};
const FACE: Record<MrdMood, Face> = {
  calm: {rx: 40, ry: 47, pr: 15, lid: 0.12, bi: 0, bo: 0, up: 0, mouth: 'smile'},
  smile: {rx: 40, ry: 47, pr: 15, lid: 0, bi: 0, bo: 0, up: 4, mouth: 'grin', happy: true},
  laugh: {rx: 40, ry: 47, pr: 15, lid: 0, bi: 0, bo: 0, up: 8, mouth: 'laugh', happy: true},
  tired: {rx: 40, ry: 46, pr: 14, lid: 0.52, bi: 0, bo: 4, up: -4, mouth: 'flat'},
  curious: {rx: 43, ry: 50, pr: 16, lid: 0.04, bi: 0, bo: 0, up: 8, mouth: 'o', oneBrow: true},
  suspicious: {rx: 41, ry: 46, pr: 14, lid: 0.46, bi: -12, bo: 4, up: -6, mouth: 'side'},
  uneasy: {rx: 43, ry: 50, pr: 12, lid: 0.06, bi: 16, bo: -2, up: 6, mouth: 'wavy'},
  scared: {rx: 47, ry: 56, pr: 9, lid: 0, bi: 26, bo: -4, up: 16, mouth: 'wobble'},
  terror: {rx: 52, ry: 62, pr: 6, lid: 0, bi: 34, bo: -6, up: 26, mouth: 'scream'},
  shock: {rx: 50, ry: 59, pr: 7, lid: 0, bi: 10, bo: 10, up: 28, mouth: 'O'},
};
type Pt = [number, number];
type Arm = {hand: Pt; elbow: Pt; shape?: 'mitt' | 'flat'};
const POSES: Record<MrdPose, {L: Arm; R: Arm; phone?: Pt; phoneRot?: number}> = {
  phone: {L: {hand: [-46, -196], elbow: [-178, -120]}, R: {hand: [46, -196], elbow: [178, -120]}, phone: [0, -214], phoneRot: 0},
  phoneUp: {L: {hand: [-48, -292], elbow: [-196, -168]}, R: {hand: [48, -292], elbow: [196, -168]}, phone: [0, -312], phoneRot: 0},
  type: {L: {hand: [-46, -204], elbow: [-180, -124]}, R: {hand: [40, -232], elbow: [186, -140]}, phone: [0, -222], phoneRot: -4},
  down: {L: {hand: [-150, 30], elbow: [-176, -120]}, R: {hand: [150, 30], elbow: [176, -120]}},
  mouth: {L: {hand: [-34, -392], elbow: [-170, -190]}, R: {hand: [34, -386], elbow: [170, -190]}},
  cheeks: {L: {hand: [-150, -430], elbow: [-222, -230]}, R: {hand: [150, -430], elbow: [222, -230]}},
  hug: {L: {hand: [86, -186], elbow: [-120, -120]}, R: {hand: [-86, -170], elbow: [120, -110]}},
  reach: {L: {hand: [-150, 30], elbow: [-176, -120]}, R: {hand: [250, -330], elbow: [200, -170]}},
};

const quad = (a: Pt, c: Pt, b: Pt) => `M ${a[0].toFixed(1)} ${a[1].toFixed(1)} Q ${c[0].toFixed(1)} ${c[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
/** Wavy line: `n` humps from x0 to x1 at y, amplitude a, phase ph. */
const wave = (x0: number, x1: number, y: number, a: number, n: number, ph = 0) => {
  let d = `M ${x0} ${y}`;
  const step = (x1 - x0) / (n * 8);
  for (let i = 1; i <= n * 8; i++) {
    const x = x0 + i * step;
    d += ` L ${x.toFixed(1)} ${(y + Math.sin((i / 8) * Math.PI * 2 + ph) * a).toFixed(1)}`;
  }
  return d;
};

export type RemajaProps = {
  t: number; look: MrdLook; mood?: MrdMood; pose?: MrdPose; sit?: boolean; view?: 'front' | 'back';
  gaze?: Pt; lid?: number; sweat?: number; tremble?: number; pale?: number; dread?: number; glow?: number; dark?: number;
  turn?: number; tilt?: number; lean?: number; sx?: number; sy?: number; gulp?: number; talk?: number; uid: string; seed?: number; shadow?: boolean; phoneScreen?: string;
};

/** The teen rig. Draw it inside an SVG <g transform="translate(x y) scale(s)">. */
export const Remaja: React.FC<RemajaProps> = ({
  t, look, mood = 'calm', pose = 'phone', sit = true, view = 'front', gaze = [0, 0], lid = 0, sweat = 0, tremble: trem = 0, pale = 0, dread = 0,
  glow = 0, dark = 0, turn = 0, tilt = 0, lean = 0, sx = 1, sy = 1, gulp = 0, talk = 0, uid, seed = 1, shadow = true, phoneScreen,
}) => {
  const F = FACE[mood];
  const c = (h: string) => nightTone(h, dark);
  const ink = MR.ink;
  const skin = c(mixHex(look.skin, MR.skinPale, cl(pale) * 0.7));
  const skinDk = c(mixHex(mixHex(look.skin, '#000000', 0.12), MR.skinPale, cl(pale) * 0.6));
  const top = c(look.topColor), topDk = c(mixHex(look.topColor, '#0A0E26', 0.28)), topLt = c(mixHex(look.topColor, '#FFFFFF', 0.14));
  const hair = c(look.hairColor), hijab = c(look.hijabColor ?? look.topColor), hijabDk = c(mixHex(look.hijabColor ?? look.topColor, '#0A0E26', 0.25));
  const pants = c(look.pants), pantsDk = c(mixHex(look.pants, '#000000', 0.25));
  const shoe = c(look.shoes);
  // breathing (faster when afraid) + trembling
  const fear = mood === 'scared' || mood === 'terror' || mood === 'shock' ? 1 : mood === 'uneasy' ? 0.5 : 0;
  const br = Math.sin(t * Math.PI * 2 * (0.32 + 0.5 * fear) + seed);
  const tr = tremble(t, trem * 2.2, seed);
  const trH = tremble(t + 0.13, trem * 2.6, seed + 4);
  const P = POSES[pose];
  const headY = -470 - (look.top === 'daster' ? 4 : 0);
  const hx = turn * 34; // fake 3/4 head turn: features slide
  const back = view === 'back';
  const legs = sit ? (
    <g>
      {[-1, 1].map((s) => (
        <g key={s}>
          <path d={`M ${s * 70 - 42} 30 L ${s * 70 + 42} 30 L ${s * 74 + 34} 176 L ${s * 74 - 34} 176 Z`} fill={pants} stroke={ink} strokeWidth={5} strokeLinejoin="round" />
          <path d={`M ${s * 74 - 34} 150 L ${s * 74 + 34} 150`} stroke={pantsDk} strokeWidth={6} />
          <ellipse cx={s * 66} cy={24} rx={66} ry={40} fill={pants} stroke={ink} strokeWidth={5} />
          <path d={`M ${s * 66 - 46} 34 Q ${s * 66} 56 ${s * 66 + 46} 34`} stroke={pantsDk} strokeWidth={5} fill="none" />
          <path d={`M ${s * 74 - 50} 204 Q ${s * 74 - 52} 166 ${s * 74} 166 Q ${s * 74 + 54} 166 ${s * 78 + 54} 206 Q ${s * 74} 218 ${s * 74 - 50} 204 Z`} fill={shoe} stroke={ink} strokeWidth={5} strokeLinejoin="round" />
        </g>
      ))}
    </g>
  ) : (
    <g>
      {[-1, 1].map((s) => (
        <g key={s}>
          <path d={`M ${s * 66 - 52} -4 L ${s * 66 + 50} -4 L ${s * 74 + 40} 318 L ${s * 74 - 40} 318 Z`} fill={pants} stroke={ink} strokeWidth={5} strokeLinejoin="round" />
          <path d={`M ${s * 74 - 54} 340 Q ${s * 74 - 54} 304 ${s * 74} 304 Q ${s * 74 + 58} 304 ${s * 80 + 58} 342 Q ${s * 74} 354 ${s * 74 - 54} 340 Z`} fill={shoe} stroke={ink} strokeWidth={5} strokeLinejoin="round" />
        </g>
      ))}
    </g>
  );
  const daster = look.top === 'daster';
  const torsoD = daster
    ? `M -132 ${sit ? 60 : 300} L -140 -210 Q -148 -292 -92 -308 L 92 -308 Q 148 -292 140 -210 L 132 ${sit ? 60 : 300} Q 0 ${sit ? 84 : 320} -132 ${sit ? 60 : 300} Z`
    : 'M -128 2 L -138 -210 Q -146 -292 -92 -308 L 92 -308 Q 146 -292 138 -210 L 128 2 Q 0 18 -128 2 Z';
  const torso = (
    <g transform={`translate(0 ${(br * 2).toFixed(2)}) scale(1 ${(1 + br * 0.008).toFixed(4)})`}>
      {look.top === 'hoodie' && !back && (
        <path d="M -118 -296 Q -150 -380 -96 -404 Q 0 -360 96 -404 Q 150 -380 118 -296 Z" fill={topDk} stroke={ink} strokeWidth={5} strokeLinejoin="round" />
      )}
      <path d={torsoD} fill={top} stroke={ink} strokeWidth={5} strokeLinejoin="round" />
      {daster && Array.from({length: 14}, (_, i) => (
        <circle key={i} cx={-100 + srnd(i * 3.3) * 200} cy={-260 + srnd(i * 5.1) * (sit ? 300 : 540)} r={9} fill={c(look.dots ?? MR.white)} opacity={0.8} />
      ))}
      <path d={daster ? `M 70 -300 Q 140 -290 140 -210 L 132 ${sit ? 60 : 300} Q 108 ${sit ? 66 : 306} 92 ${sit ? 64 : 304} Q 112 -120 70 -300 Z` : 'M 70 -300 Q 140 -290 138 -210 L 128 2 Q 108 8 92 7 Q 112 -120 70 -300 Z'} fill={topDk} opacity={0.55} />
      {!daster && <path d="M -128 2 L -130 -26 Q 0 -12 130 -26 L 128 2 Q 0 18 -128 2 Z" fill={topDk} />}
      {look.top === 'hoodie' && !back && (
        <g>
          <path d="M -78 -128 L 78 -128 Q 96 -86 88 -40 L -88 -40 Q -96 -86 -78 -128 Z" fill={topLt} stroke={ink} strokeWidth={4} strokeLinejoin="round" />
          <path d="M -78 -128 L -88 -40 M 78 -128 L 88 -40" stroke={topDk} strokeWidth={4} />
          <path d="M -60 -312 Q 0 -262 60 -312" fill={topDk} stroke={ink} strokeWidth={4} />
          {[-1, 1].map((s) => (
            <g key={s}>
              <path d={`M ${s * 24} -292 Q ${s * 30} -250 ${s * 26} ${-214 + (s > 0 ? 6 : 0)}`} stroke={MR.white} strokeWidth={6} fill="none" strokeLinecap="round" opacity={dark > 0.5 ? 0.6 : 1} />
              <rect x={s * 26 - 5} y={-216 + (s > 0 ? 6 : 0)} width={10} height={16} rx={4} fill={c('#C9CBD9')} />
            </g>
          ))}
        </g>
      )}
      {look.top === 'hoodie' && back && (
        <path d="M -104 -300 Q -128 -200 -70 -150 Q 0 -126 70 -150 Q 128 -200 104 -300 Q 0 -276 -104 -300 Z" fill={topDk} stroke={ink} strokeWidth={5} strokeLinejoin="round" />
      )}
      {look.top !== 'hoodie' && !back && <path d="M -46 -308 Q 0 -270 46 -308" fill={skin} stroke={ink} strokeWidth={4} />}
    </g>
  );
  const arm = (a: Arm, s: number) => {
    const sh: Pt = [s * 128, -268];
    const hand: Pt = [a.hand[0] + trH.x * 0.6, a.hand[1] + trH.y * 0.6];
    const sleeve = look.top === 'kaos';
    const mid: Pt = [(sh[0] + a.elbow[0]) / 2 * 0.98, (sh[1] + a.elbow[1]) / 2];
    return (
      <g key={s}>
        <path d={quad(sh, a.elbow, hand)} stroke={ink} strokeWidth={64} fill="none" strokeLinecap="round" />
        <path d={quad(sh, a.elbow, hand)} stroke={sleeve ? skin : top} strokeWidth={54} fill="none" strokeLinecap="round" />
        {sleeve && <path d={quad(sh, [(sh[0] + mid[0]) / 2, (sh[1] + mid[1]) / 2], mid)} stroke={top} strokeWidth={58} fill="none" strokeLinecap="round" />}
        {!sleeve && <circle cx={hand[0]} cy={hand[1]} r={30} fill={topDk} />}
      </g>
    );
  };
  const handAt = (a: Arm, s: number) => {
    const h: Pt = [a.hand[0] + trH.x * 0.6, a.hand[1] + trH.y * 0.6];
    return <ellipse key={`h${s}`} cx={h[0]} cy={h[1]} rx={30} ry={32} fill={skin} stroke={ink} strokeWidth={5} />;
  };
  const ph = P.phone;
  const phone = ph && !back ? (
    <g transform={`translate(${(ph[0] + trH.x * 0.6).toFixed(2)} ${(ph[1] + trH.y * 0.6).toFixed(2)}) rotate(${P.phoneRot ?? 0})`}>
      <rect x={-50} y={-84} width={100} height={168} rx={16} fill={c('#262A40')} stroke={ink} strokeWidth={5} />
      <circle cx={-24} cy={-58} r={9} fill={c('#11131F')} />
      <circle cx={-24} cy={-34} r={6} fill={c('#11131F')} />
      <rect x={10} y={-66} width={22} height={6} rx={3} fill={c('#3A3F5C')} />
    </g>
  ) : null;
  // ---------- head ----------
  const eyeCx = (s: number) => s * 54 + hx;
  const eyeCy = headY + 2;
  const lidQ = Math.max(F.lid, lid);
  const pr = F.pr * (1 + (fear ? 0.06 * Math.sin(t * 40 + seed) * trem : 0));
  const eye = (s: number) => {
    const cx = eyeCx(s), cy = eyeCy;
    const rx = F.rx * (look.old ? 0.82 : 1), ry = F.ry * (look.old ? 0.78 : 1);
    if (F.happy) return <path key={s} d={`M ${cx - 32} ${cy + 8} Q ${cx} ${cy - 30} ${cx + 32} ${cy + 8}`} stroke={ink} strokeWidth={9} fill="none" strokeLinecap="round" />;
    if (lidQ >= 0.96) return <path key={s} d={`M ${cx - 32} ${cy + 4} Q ${cx} ${cy + 22} ${cx + 32} ${cy + 4}`} stroke={ink} strokeWidth={8} fill="none" strokeLinecap="round" />;
    const id = `${uid}-eye${s}`;
    const px = cx + gaze[0] * (rx - pr - 6) + tr.x * 0.4, py = cy + gaze[1] * (ry - pr - 8) + (mood === 'tired' ? 10 : 0);
    const lidY = cy - ry + lidQ * ry * 2;
    return (
      <g key={s}>
        <defs><clipPath id={id}><ellipse cx={cx} cy={cy} rx={rx} ry={ry} /></clipPath></defs>
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={c(MR.white)} />
        <g clipPath={`url(#${id})`}>
          <circle cx={px} cy={py} r={pr} fill={ink} />
          <circle cx={px + pr * 0.35} cy={py - pr * 0.4} r={Math.max(2.5, pr * 0.32)} fill="#FFFFFF" />
          {lidQ > 0.002 && <rect x={cx - rx - 4} y={cy - ry - 6} width={rx * 2 + 8} height={lidY - (cy - ry) + 6} fill={skin} />}
          {lidQ > 0.002 && <line x1={cx - rx} y1={lidY} x2={cx + rx} y2={lidY} stroke={ink} strokeWidth={5} strokeLinecap="round" />}
        </g>
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={ink} strokeWidth={5} />
        {look.old && <path d={`M ${cx + s * (rx + 6)} ${cy - 6} l ${s * 14} -8 M ${cx + s * (rx + 6)} ${cy + 6} l ${s * 14} 6`} stroke={c(MR.skinDk)} strokeWidth={4} strokeLinecap="round" />}
      </g>
    );
  };
  const brow = (s: number) => {
    const cx = eyeCx(s), y0 = eyeCy - F.ry - 22 - F.up;
    const inner = y0 - F.bi, outer = y0 - F.bo;
    let a: Pt = [cx - s * -30, inner], b: Pt = [cx + s * 34, outer];
    if (F.oneBrow && s > 0) { a = [a[0], a[1] - 22]; b = [b[0], b[1] - 12]; }
    a = [a[0], a[1] + tr.y * 0.3];
    b = [b[0], b[1] + tr.y * 0.3];
    const mid: Pt = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 8];
    return <path key={s} d={quad(a, mid, b)} stroke={look.hair === 'hijab' || look.hair === 'bun' ? c(MR.hair) : hair} strokeWidth={12} fill="none" strokeLinecap="round" />;
  };
  const my = headY + 72;
  const wob = 2.5 + trem * 3;
  const mouthEl = (() => {
    if (gulp > 0.05) return <path d={`M ${hx - 16} ${my} L ${hx + 16} ${my + 2}`} stroke={ink} strokeWidth={6} strokeLinecap="round" />;
    if (talk > 0.02) {
      const o = talk * (0.25 + 0.75 * Math.abs(Math.sin(t * Math.PI * 2 * 2.6 + seed)) * (0.6 + 0.4 * Math.abs(Math.sin(t * 7.1))));
      return (
        <g>
          <path d={`M ${hx - 26} ${my - 2} Q ${hx} ${my - 8} ${hx + 26} ${my - 2} Q ${hx + 22} ${my + 6 + 26 * o} ${hx} ${my + 8 + 28 * o} Q ${hx - 22} ${my + 6 + 26 * o} ${hx - 26} ${my - 2} Z`} fill="#5A1630" stroke={ink} strokeWidth={5} strokeLinejoin="round" />
          {o > 0.3 && <ellipse cx={hx} cy={my + 6 + 22 * o} rx={12} ry={5 * o} fill="#E8707E" />}
        </g>
      );
    }
    switch (F.mouth) {
      case 'smile': return <path d={`M ${hx - 22} ${my - 4} Q ${hx} ${my + 10} ${hx + 22} ${my - 4}`} stroke={ink} strokeWidth={6} fill="none" strokeLinecap="round" />;
      case 'grin': return <path d={`M ${hx - 40} ${my - 8} Q ${hx} ${my + 30} ${hx + 40} ${my - 8} Q ${hx} ${my + 2} ${hx - 40} ${my - 8} Z`} fill="#5A1630" stroke={ink} strokeWidth={5} strokeLinejoin="round" />;
      case 'laugh': return (
        <g>
          <path d={`M ${hx - 44} ${my - 12} L ${hx + 44} ${my - 12} Q ${hx + 40} ${my + 42} ${hx} ${my + 42} Q ${hx - 40} ${my + 42} ${hx - 44} ${my - 12} Z`} fill="#5A1630" stroke={ink} strokeWidth={5} strokeLinejoin="round" />
          <ellipse cx={hx} cy={my + 28} rx={20} ry={10} fill="#E8707E" />
          <rect x={hx - 34} y={my - 10} width={68} height={10} rx={3} fill="#FFFFFF" />
        </g>
      );
      case 'flat': return <path d={`M ${hx - 18} ${my} L ${hx + 18} ${my}`} stroke={ink} strokeWidth={6} strokeLinecap="round" />;
      case 'o': return <ellipse cx={hx} cy={my + 2} rx={11} ry={14} fill="#5A1630" stroke={ink} strokeWidth={5} />;
      case 'side': return <path d={`M ${hx - 12} ${my} L ${hx + 26} ${my - 7}`} stroke={ink} strokeWidth={6} strokeLinecap="round" />;
      case 'wavy': return <path d={wave(hx - 28, hx + 28, my, wob, 2, t * 9 * trem)} stroke={ink} strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 'wobble': {
        const top = wave(hx - 36, hx + 36, my - 6, wob, 2.5, t * 10 * trem);
        return (
          <g>
            <path d={`${top} L ${hx + 32} ${my + 18} Q ${hx} ${my + 30} ${hx - 32} ${my + 18} Z`} fill="#5A1630" stroke={ink} strokeWidth={5} strokeLinejoin="round" />
            <path d={wave(hx - 30, hx + 30, my + 2, wob * 0.7, 2.5, t * 10 * trem + 1)} stroke="#FFFFFF" strokeWidth={8} fill="none" />
          </g>
        );
      }
      case 'scream': {
        const top = wave(hx - 40, hx + 40, my - 14, wob, 2.5, t * 11 * trem);
        return (
          <g>
            <path d={`${top} L ${hx + 34} ${my + 44} Q ${hx} ${my + 64} ${hx - 34} ${my + 44} Z`} fill="#4A0E26" stroke={ink} strokeWidth={5} strokeLinejoin="round" />
            <path d={wave(hx - 34, hx + 34, my - 4, wob * 0.7, 2.5, t * 11 * trem + 1)} stroke="#FFFFFF" strokeWidth={10} fill="none" />
            <ellipse cx={hx} cy={my + 42} rx={18} ry={9} fill="#D35C70" />
          </g>
        );
      }
      case 'O': return (
        <g>
          <ellipse cx={hx} cy={my + 10} rx={24} ry={32} fill="#4A0E26" stroke={ink} strokeWidth={5} />
          <ellipse cx={hx} cy={my + 28} rx={13} ry={8} fill="#D35C70" />
        </g>
      );
      default: return null;
    }
  })();
  const headId = `${uid}-head`;
  const faceRx = look.hair === 'hijab' ? 122 : 150, faceRy = look.hair === 'hijab' ? 126 : 142;
  const faceCy = look.hair === 'hijab' ? headY + 12 : headY;
  const hairBack = (() => {
    if (look.hair === 'ponytail') {
      const sw = Math.sin(t * 2.1 + seed) * 6;
      return <path d={`M 96 ${headY - 70} Q ${200 + sw} ${headY - 40} ${178 + sw} ${headY + 90} Q ${150 + sw} ${headY + 150} ${120} ${headY + 60} Q 150 ${headY - 10} 90 ${headY - 40} Z`} fill={hair} stroke={ink} strokeWidth={5} strokeLinejoin="round" />;
    }
    if (look.hair === 'bob') return <path d={`M -168 ${headY + 40} Q -186 ${headY - 150} 0 ${headY - 168} Q 186 ${headY - 150} 168 ${headY + 40} Q 170 ${headY + 110} 120 ${headY + 104} L -120 ${headY + 104} Q -170 ${headY + 110} -168 ${headY + 40} Z`} fill={hair} stroke={ink} strokeWidth={5} />;
    if (look.hair === 'hijab') return (
      <g>
        <path d={`M -186 ${headY + 10} Q -200 ${headY - 186} 0 ${headY - 190} Q 200 ${headY - 186} 186 ${headY + 10} Q 196 ${headY + 140} 150 ${headY + 200} L 160 ${headY + 250} Q 0 ${headY + 300} -160 ${headY + 250} L -150 ${headY + 200} Q -196 ${headY + 140} -186 ${headY + 10} Z`} fill={hijab} stroke={ink} strokeWidth={5} strokeLinejoin="round" />
        <path d={`M -150 ${headY + 200} Q 0 ${headY + 250} 150 ${headY + 200}`} stroke={hijabDk} strokeWidth={10} fill="none" />
      </g>
    );
    if (look.hair === 'bun') return <circle cx={0} cy={headY - 150} r={54} fill={hair} stroke={ink} strokeWidth={5} />;
    return null;
  })();
  const hairFront = (() => {
    const cap = (d: string) => <path d={d} fill={hair} stroke={ink} strokeWidth={5} strokeLinejoin="round" />;
    switch (look.hair) {
      case 'messy': return cap(`M -152 ${headY + 8} Q -170 ${headY - 120} -86 ${headY - 156} L -96 ${headY - 196} L -40 ${headY - 166} L -20 ${headY - 214} L 24 ${headY - 166} L 70 ${headY - 200} L 84 ${headY - 150} Q 168 ${headY - 120} 152 ${headY + 8} L 138 ${headY - 52} Q 110 ${headY - 70} 96 ${headY - 46} L 70 ${headY - 92} Q 30 ${headY - 60} -10 ${headY - 84} Q -40 ${headY - 50} -70 ${headY - 78} Q -100 ${headY - 46} -126 ${headY - 64} Z`);
      case 'short': return cap(`M -150 ${headY - 10} Q -160 ${headY - 150} 0 ${headY - 152} Q 160 ${headY - 150} 150 ${headY - 10} L 140 ${headY - 60} Q 60 ${headY - 96} -30 ${headY - 82} Q -100 ${headY - 74} -140 ${headY - 50} Z`);
      case 'ponytail': return cap(`M -152 ${headY + 6} Q -168 ${headY - 150} 0 ${headY - 152} Q 168 ${headY - 150} 152 ${headY + 6} L 140 ${headY - 40} Q 120 ${headY - 90} 20 ${headY - 96} Q 60 ${headY - 60} -40 ${headY - 70} Q -110 ${headY - 66} -142 ${headY - 30} Z`);
      case 'bob': return cap(`M -158 ${headY + 30} Q -170 ${headY - 150} 0 ${headY - 154} Q 170 ${headY - 150} 158 ${headY + 30} L 146 ${headY - 40} Q 80 ${headY - 70} 0 ${headY - 64} Q -80 ${headY - 70} -146 ${headY - 40} Z`);
      case 'bun': return cap(`M -150 ${headY - 6} Q -158 ${headY - 150} 0 ${headY - 150} Q 158 ${headY - 150} 150 ${headY - 6} L 138 ${headY - 70} Q 0 ${headY - 120} -138 ${headY - 70} Z`);
      case 'hijab': return <path d={`M -122 ${headY - 40} Q -110 ${headY - 120} 0 ${headY - 124} Q 110 ${headY - 120} 122 ${headY - 40}`} stroke={hijabDk} strokeWidth={8} fill="none" />;
      default: return null;
    }
  })();
  const sweatEl = sweat > 0.01 ? (
    <g opacity={cl(sweat * 1.4)}>
      {[0, 1].slice(0, mood === 'terror' || sweat > 0.8 ? 2 : 1).map((k) => {
        const per = 1.5 + k * 0.4;
        const ph = ((t + k * 0.7 + seed) % per) / per;
        const x = k === 0 ? 132 + hx * 0.3 : -138 + hx * 0.3, y = headY - 92 + ph * 70 + k * 30;
        const s = (0.85 + 0.3 * Math.min(1, ph * 3)) * (k ? 0.75 : 1);
        return (
          <g key={k} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})`} opacity={ph > 0.8 ? (1 - ph) / 0.2 : 1}>
            <path d="M 0 -30 Q 18 -2 18 10 A 18 18 0 0 1 -18 10 Q -18 -2 0 -30 Z" fill={MR.sweat} stroke={ink} strokeWidth={4} />
            <ellipse cx={-6} cy={6} rx={4} ry={6} fill="#FFFFFF" opacity={0.8} />
          </g>
        );
      })}
    </g>
  ) : null;
  const headG = (
    <g transform={`translate(${(tr.x).toFixed(2)} ${(tr.y + br * 3).toFixed(2)}) rotate(${(tilt + tr.x * 0.15).toFixed(2)} 0 ${headY + 140})`}>
      {hairBack}
      {!back && look.hair !== 'hijab' && [-1, 1].map((s) => (
        <circle key={s} cx={s * 148 + hx * 0.4 - (s * turn > 0 ? s * 30 : 0)} cy={headY + 8} r={26} fill={skin} stroke={ink} strokeWidth={5} />
      ))}
      {back ? (
        <g>
          {look.hair !== 'hijab' && [-1, 1].map((s) => <circle key={s} cx={s * 150} cy={headY + 8} r={26} fill={skin} stroke={ink} strokeWidth={5} />)}
          {look.hair !== 'hijab' && <ellipse cx={0} cy={headY} rx={152} ry={146} fill={hair} stroke={ink} strokeWidth={5} />}
          {look.hair === 'messy' && <path d={`M -60 ${headY - 120} L -40 ${headY - 166} L -10 ${headY - 128} L 24 ${headY - 172} L 44 ${headY - 126}`} fill={hair} stroke={ink} strokeWidth={5} strokeLinejoin="round" />}
          {look.hair === 'messy' && <path d={`M -40 ${headY + 40} Q 0 ${headY + 70} 40 ${headY + 40} M -70 ${headY - 30} Q -30 ${headY - 10} 0 ${headY - 40}`} stroke={c('#2C2447')} strokeWidth={6} fill="none" strokeLinecap="round" />}
          {look.hair === 'ponytail' && <path d={`M -16 ${headY + 60} Q -26 ${headY + 200} 0 ${headY + 250} Q 26 ${headY + 200} 16 ${headY + 60} Z`} fill={hair} stroke={ink} strokeWidth={5} />}
        </g>
      ) : (
        <g>
          <defs><clipPath id={headId}><ellipse cx={0} cy={faceCy} rx={faceRx} ry={faceRy} /></clipPath></defs>
          <ellipse cx={0} cy={faceCy} rx={faceRx} ry={faceRy} fill={skin} stroke={ink} strokeWidth={5} />
          <g clipPath={`url(#${headId})`}>
            <ellipse cx={-40} cy={faceCy + faceRy + 10} rx={faceRx * 1.4} ry={46} fill={skinDk} opacity={0.6} />
            {glow > 0.01 && <ellipse cx={hx} cy={faceCy + 90} rx={170} ry={130} fill={MR.ui.glow} opacity={0.22 * glow} />}
            {dread > 0.01 && (
              <g opacity={dread}>
                <rect x={-200} y={faceCy - faceRy - 10} width={400} height={faceRy * 0.85} fill={MR.dread} opacity={0.42} />
                {[-60, -30, 0, 30, 60].map((x, i) => (
                  <line key={x} x1={x + hx * 0.5} y1={faceCy - faceRy - 10} x2={x + hx * 0.5} y2={faceCy - faceRy + 50 + (i % 2) * 26} stroke={MR.dread} strokeWidth={7} strokeLinecap="round" />
                ))}
              </g>
            )}
          </g>
          {[-1, 1].map((s) => <ellipse key={s} cx={s * 98 + hx} cy={eyeCy + 52} rx={26} ry={14} fill={c(MR.blush)} opacity={pale > 0.5 ? 0.2 : 0.75} />)}
          {eye(-1)}{eye(1)}
          {look.glasses && (
            <g stroke={ink} strokeWidth={6} fill="none">
              <rect x={eyeCx(-1) - 52} y={eyeCy - 46} width={104} height={92} rx={30} />
              <rect x={eyeCx(1) - 52} y={eyeCy - 46} width={104} height={92} rx={30} />
              <line x1={eyeCx(-1) + 52} y1={eyeCy - 10} x2={eyeCx(1) - 52} y2={eyeCy - 10} />
            </g>
          )}
          <path d={`M ${hx - 4} ${eyeCy + 30} Q ${hx + 8} ${eyeCy + 42} ${hx - 2} ${eyeCy + 50}`} stroke={c(MR.skinDk)} strokeWidth={6} fill="none" strokeLinecap="round" />
          {mouthEl}
          {hairFront}
          {brow(-1)}{brow(1)}
          {sweatEl}
        </g>
      )}
    </g>
  );
  const lift = (1 - sy) * 0;
  return (
    <g transform={`rotate(${lean.toFixed(2)} 0 0) translate(0 ${lift}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})`}>
      {shadow && <ellipse cx={0} cy={sit ? 212 : 344} rx={sit ? 190 : 150} ry={22} fill="#04061A" opacity={0.35} />}
      {legs}
      {back && arm(P.L, -1)}{back && arm(P.R, 1)}
      {torso}
      {/* neck */}
      <rect x={-30} y={-344} width={60} height={46} fill={skinDk} stroke={ink} strokeWidth={5} />
      {back && look.top === 'hoodie' && (
        <path d="M -108 -300 Q -128 -400 -60 -410 Q 0 -380 60 -410 Q 128 -400 108 -300 Q 0 -260 -108 -300 Z" fill={topDk} stroke={ink} strokeWidth={5} strokeLinejoin="round" />
      )}
      {headG}
      {!back && phone}
      {!back && arm(P.L, -1)}{!back && arm(P.R, 1)}
      {!back && handAt(P.L, -1)}{!back && handAt(P.R, 1)}
    </g>
  );
};

/** Cast lineup sheet for the buyer ("KARAKTER BISA DIGANTI"): up to 6 looks, portrait 3×2 / landscape one row. */
export const MrdCastSheet: React.FC<{t: number; cast?: MrdLook[]}> = ({t, cast = Object.values(MRD_CAST)}) => {
  const fr = useFrame();
  const n = Math.min(6, cast.length);
  const cols = fr.wide ? n : 3;
  const cw = fr.W / cols, rows = Math.ceil(n / cols);
  const ch = fr.wide ? fr.H * 0.82 : 1500 / rows;
  const s = fr.wide ? 0.42 : 0.5;
  return (
    <div style={{position: 'absolute', inset: 0, background: MR.n2}}>
      <svg width={fr.W} height={fr.H} style={{position: 'absolute', inset: 0}}>
        {cast.slice(0, n).map((lk, i) => {
          const x = cw * (i % cols) + cw / 2, y = (fr.wide ? 120 : 260) + ch * Math.floor(i / cols) + ch * 0.62;
          return (
            <g key={lk.name} transform={`translate(${x} ${y}) scale(${s})`}>
              <Remaja t={t} look={lk} mood={i % 3 === 1 ? 'scared' : 'calm'} pose={i % 2 ? 'down' : 'phone'} sit={false} uid={`cs${i}`} seed={i + 1} />
              <text x={0} y={470} textAnchor="middle" fontFamily={HEAD} fontWeight={800} fontSize={64} fill="#FFFFFF">{lk.name}</text>
            </g>
          );
        })}
      </svg>
      <div style={{position: 'absolute', left: 0, right: 0, top: fr.pick(130, 40), textAlign: 'center', fontFamily: HEAD, fontWeight: 800, fontSize: 44, letterSpacing: 6, color: MR.amber}}>
        KARAKTER BISA DIGANTI
      </div>
    </div>
  );
};

/** Helper: a seated cast member's world points (for props/sight lines): head centre and phone centre. */
export const remajaPoints = (x: number, y: number, s: number) => ({head: [x, y - 470 * s] as Pt, phone: [x, y - 214 * s] as Pt, feet: [x, y + 212 * s] as Pt});

/** Laptop resting on a seated character's lap (draw after the <Remaja>, same transform): we see its lid, the screen light
 *  falls on the face (pass glow to the rig). */
export const LapLaptop: React.FC<{dark?: number; sticker?: string}> = ({dark = 0, sticker = MR.amber}) => {
  const c = (h: string) => nightTone(h, dark);
  return (
    <g>
      <path d="M -170 -40 L 170 -40 L 182 -8 L -182 -8 Z" fill={c('#5A6080')} stroke={MR.ink} strokeWidth={5} strokeLinejoin="round" />
      <path d="M -160 -44 L -150 -300 L 150 -300 L 160 -44 Z" fill={c('#3A3F5C')} stroke={MR.ink} strokeWidth={5} strokeLinejoin="round" />
      <circle cx={0} cy={-172} r={20} fill={c('#2C3048')} />
      <rect x={60} y={-260} width={56} height={40} rx={10} fill={c(sticker)} transform="rotate(-8 88 -240)" />
      <circle cx={-90} cy={-110} r={16} fill={c('#E06A7A')} />
    </g>
  );
};
