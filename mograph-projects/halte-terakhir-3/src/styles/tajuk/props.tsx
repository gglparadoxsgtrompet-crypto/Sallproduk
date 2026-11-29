import React, {useMemo} from 'react';
import {spline, rnd} from '../shared';
import {ae, stagger, wiggle} from '../motion';
import {hatchLines, HEAD, Highlight, Marker, NewsColumn, OLD, S, TEXT, tornRect, clamp01} from './kit';

// TAJUK props: old newspaper clipping, engraved moon picture, day-cell chart, engraved city map scrap.
type Pt = [number, number];

/** Flat hard-edged offset "lift" under a paper scrap (no blur). */
export const Lift: React.FC<{d: string; dx?: number; dy?: number}> = ({d, dx = 9, dy = 13}) => (
  <path d={d} fill="#3A3128" opacity={0.13} transform={`translate(${dx} ${dy})`} />
);

// ---------- engraved moon (the "bulan" pun) in a framed night-sky box ----------
export const MoonPlate: React.FC<{x: number; y: number; w: number; h: number; t: number; uid: string; mq?: number}> = ({x, y, w, h, t, uid, mq = 1}) => {
  const cx = x + w * 0.5 + (1 - mq) * (w * 0.7), cy = y + h * 0.5 - Math.sin(mq * Math.PI) * 30 + (1 - mq) * 40;
  const R = Math.min(w, h) * 0.36;
  const k = R / 110;
  const profile = useMemo(() => spline([[30, 106], [-6, 74], [0, 46], [-14, 36], [-4, 26], [-24, 6], [-6, -12], [-14, -30], [-4, -62], [30, -106]].map(([a, b]) => [a, b] as Pt)), []);
  const crescent = `M 30 -106 A 110 110 0 1 0 30 106 ${profile.replace(/^M [^C]+/, '')} Z`;
  const stars = useMemo(() => Array.from({length: 9}, (_, i) => ({x: x + 24 + rnd(i * 3.3) * (w - 48), y: y + 24 + rnd(i * 5.1 + 2) * (h - 48), r: 7 + rnd(i * 1.9) * 6})), [x, y, w, h]);
  return (
    <g>
      <defs><clipPath id={`${uid}box`}><rect x={x} y={y} width={w} height={h} /></clipPath>
        <clipPath id={`${uid}cr`}><path d={crescent} transform={`translate(${cx} ${cy}) scale(${k}) rotate(${wiggle(t, 0.2, 2, 3)})`} /></clipPath></defs>
      <rect x={x} y={y} width={w} height={h} fill="#E9E3D3" />
      <g clipPath={`url(#${uid}box)`}>
        <path d={hatchLines([x, y, x + w, y + h], 0, 6.4)} stroke={S.newsInk} strokeWidth={2.3} />
        {stars.map((s, i) => {
          const sc = s.r * (1 + 0.08 * Math.sin(t * 1.3 + i));
          return <path key={i} d={`M ${s.x} ${s.y - sc} L ${s.x + sc * 0.28} ${s.y - sc * 0.28} L ${s.x + sc} ${s.y} L ${s.x + sc * 0.28} ${s.y + sc * 0.28} L ${s.x} ${s.y + sc} L ${s.x - sc * 0.28} ${s.y + sc * 0.28} L ${s.x - sc} ${s.y} L ${s.x - sc * 0.28} ${s.y - sc * 0.28} Z`} fill="#F3EEDF" stroke={S.newsInk} strokeWidth={2} />;
        })}
        <g transform={`translate(${cx} ${cy}) scale(${k}) rotate(${wiggle(t, 0.2, 2, 3)})`}>
          <path d={crescent} fill="#F0DE95" />
        </g>
        <g clipPath={`url(#${uid}cr)`}>
          <g transform={`translate(${cx} ${cy}) scale(${k}) rotate(${wiggle(t, 0.2, 2, 3)})`}>
            <path d={hatchLines([-120, -120, 120, 120], 35, 7)} stroke={S.newsInk} strokeWidth={2.2 / k} transform="translate(-58 0)" />
            <circle cx={-128} cy={0} r={86} fill="#F0DE95" />
          </g>
        </g>
        <g transform={`translate(${cx} ${cy}) scale(${k}) rotate(${wiggle(t, 0.2, 2, 3)})`} fill="none" stroke={S.newsInk} strokeLinecap="round">
          <path d={crescent} strokeWidth={3.4 / k} strokeLinejoin="round" />
          <path d="M -24 -30 Q -16 -36 -8 -30" strokeWidth={3 / k} />
          <path d="M -20 -26 Q -14 -22 -9 -27" strokeWidth={2 / k} />
          <path d="M -14 34 L -2 32" strokeWidth={2.4 / k} />
          <path d="M -40 -50 Q -34 -40 -38 -30 M -46 10 Q -40 20 -46 30 M -30 60 Q -24 66 -28 76" strokeWidth={2 / k} />
        </g>
      </g>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke={S.newsInk} strokeWidth={4} />
      <rect x={x + 8} y={y + 8} width={w - 16} height={h - 16} fill="none" stroke={S.newsInk} strokeWidth={2} />
    </g>
  );
};

// ---------- the hook: an old Roman broadsheet clipping ----------
export const NEWS = {x: 70, y: 210, w: 940, h: 1210};
export const Newspaper: React.FC<{t: number; hl: number; ring: number; moonIn: number}> = ({t, hl, ring, moonIn}) => {
  const {x, y, w, h} = NEWS;
  const d = useMemo(() => tornRect(x, y, w, h, 11, 10), [x, y, w, h]);
  const cx = x + w / 2;
  const col = (w - 60 - 2 * 28) / 3;
  const c0 = x + 30, c1 = c0 + col + 28, c2 = c1 + col + 28;
  const mv = ae.back(t, moonIn, moonIn + 0.55);
  return (
    <g>
      <Lift d={d} />
      <path d={d} fill={S.news} />
      <text x={cx} y={y + 58} textAnchor="middle" style={{fontFamily: OLD, fontSize: 25, letterSpacing: 5}} fill={S.newsInk}>EDISI PAGI · KABAR DARI FORUM</text>
      <rect x={x + 30} y={y + 74} width={w - 60} height={3} fill={S.newsInk} />
      <text x={cx} y={y + 178} textAnchor="middle" style={{fontFamily: OLD, fontSize: 112, letterSpacing: 1}} fill={S.newsInk}>Warta Roma</text>
      <rect x={x + 30} y={y + 202} width={w - 60} height={6} fill={S.newsInk} />
      <rect x={x + 30} y={y + 214} width={w - 60} height={2.5} fill={S.newsInk} />
      <text x={x + 34} y={y + 250} style={{fontFamily: OLD, fontSize: 26}} fill={S.newsInk}>Roma — Perkara Kalender</text>
      <text x={x + w - 34} y={y + 250} textAnchor="end" style={{fontFamily: OLD, fontSize: 26}} fill={S.newsInk}>Harga: sekeping as</text>
      <rect x={x + 30} y={y + 266} width={w - 60} height={2.5} fill={S.newsInk} />
      {/* headline with the highlighter sweeping behind "SATU BULAN" */}
      <Highlight x={cx - 368} y={y + 318} w={736} h={92} q={hl} />
      <text x={cx} y={y + 400} textAnchor="middle" style={{fontFamily: OLD, fontSize: 128}} fill={S.newsInk}>SATU BULAN</text>
      <text x={cx} y={y + 548} textAnchor="middle" style={{fontFamily: OLD, fontSize: 150}} fill={S.newsInk}>DIRAMPOK!</text>
      <Marker cx={cx} cy={y + 500} rx={420} ry={98} q={ring} seed={7} w={8} />
      <text x={cx} y={y + 616} textAnchor="middle" style={{fontFamily: OLD, fontSize: 36}} fill={S.newsInk}>Hari-harinya hilang, pelakunya belum tertangkap.</text>
      <rect x={x + 30} y={y + 644} width={w - 60} height={2.5} fill={S.newsInk} />
      {/* columns */}
      <text x={c0} y={y + 738} style={{fontFamily: OLD, fontSize: 96}} fill={S.newsInk}>K</text>
      <NewsColumn x={c0 + 62} y={y + 682} w={col - 62} lines={3} size={25} seed={2} lastShort={false} />
      <NewsColumn x={c0} y={y + 782} w={col} lines={13} size={25} seed={5} />
      <rect x={c1 - 15} y={y + 664} width={2} height={h - 700} fill={S.newsInk} />
      <rect x={c2 - 15} y={y + 664} width={2} height={h - 700} fill={S.newsInk} />
      <MoonPlate x={c1} y={y + 668} w={col * 2 + 28} h={300} t={t} uid="moon" mq={mv} />
      <text x={c1} y={y + 1004} style={{fontFamily: OLD, fontSize: 23}} fill={S.newsInk}>Gbr. — Sang Bulan, sebelum perkara.</text>
      <NewsColumn x={c1} y={y + 1046} w={col} lines={6} size={25} seed={9} />
      <NewsColumn x={c2} y={y + 1046} w={col} lines={6} size={25} seed={13} />
    </g>
  );
};

/** Small second scrap ("dari dulu"). */
export const OldNote: React.FC<{x: number; y: number; q: number}> = ({x, y, q}) => {
  const d = useMemo(() => tornRect(0, 0, 470, 230, 31, 9), []);
  if (q <= 0.001) return null;
  const k = ae.back(q, 0, 1);
  return (
    <g transform={`translate(${x + (1 - k) * -420} ${y + (1 - k) * 80}) rotate(${-3.5 + (1 - k) * -10} 235 115)`}>
      <Lift d={d} dx={7} dy={10} />
      <path d={d} fill="#EFE9DA" />
      <text x={235} y={52} textAnchor="middle" style={{fontFamily: OLD, fontSize: 30, letterSpacing: 3}} fill={S.newsInk}>CATATAN LAMA</text>
      <rect x={24} y={66} width={422} height={2.5} fill={S.newsInk} />
      <text x={235} y={124} textAnchor="middle" style={{fontFamily: OLD, fontSize: 50}} fill={S.newsInk}>Sejak zaman Roma</text>
      <NewsColumn x={26} y={168} w={418} lines={2} size={23} seed={21} lastShort />
    </g>
  );
};

// ---------- day-cell chart ----------
export const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
export const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const CH = {x0: 196, pitch: 22.6, cw: 18, top: 440, row: 82, ch: 48};
export const DayChart: React.FC<{t: number; grow: number; q30: number; q31: number; febOn: number; eq: number}> = ({t, grow, q30, q31, febOn, eq}) => {
  const {x0, pitch, cw, top, row, ch} = CH;
  const head = ae.out(t, grow - 0.4, grow + 0.2);
  const fq = ae.out(t, febOn, febOn + 0.4);
  return (
    <g>
      <g opacity={head} transform={`translate(0 ${(1 - head) * 24})`}>
        <Highlight x={540 - 175} y={196} w={350} h={44} q={ae.out(t, q31 + 0.25, q31 + 0.6)} />
        <text x={540} y={232} textAnchor="middle" style={{fontFamily: HEAD, fontWeight: 900, fontSize: 70}} fill={S.ink}>Jatah hari tiap bulan</text>
        <text x={540} y={288} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 600, fontSize: 26, letterSpacing: 3}} fill={S.teal}>KALENDER MASEHI · 12 BULAN · 365 HARI</text>
      </g>
      {/* grid */}
      {[10, 20, 30].map((dd, i) => {
        const gx = x0 + (dd - 0.5) * pitch;
        const q = ae.out(t, grow - 0.2 + i * 0.05, grow + 0.5 + i * 0.05);
        return (
          <g key={dd} opacity={q}>
            <rect x={gx - 1.5} y={top - 26} width={3} height={(row * 12 + 6) * q} fill={S.sageLine} />
            <text x={gx} y={top - 40} textAnchor="middle" style={{fontFamily: TEXT, fontWeight: 600, fontSize: 28}} fill={S.grey}>{dd}</text>
          </g>
        );
      })}
      {MONTHS.map((mn, i) => {
        const ry = top + i * row;
        const a = grow + stagger(i, 0.07);
        const lab = ae.out(t, a - 0.1, a + 0.3);
        const n = DAYS[i];
        const is30 = n === 30, is31 = n === 31, feb = n === 28;
        const cq = is30 ? ae.out(t, q30 + stagger(i % 6, 0.05), q30 + 0.3 + stagger(i % 6, 0.05)) : is31 ? ae.out(t, q31 + stagger(i % 7, 0.04), q31 + 0.3 + stagger(i % 7, 0.04)) : 0;
        const base = '#3A3833';
        const col = is30 ? S.teal : S.red;
        const fill = cq > 0 ? mixHex(base, col, cq) : base;
        const done = ae.out(t, a + n * 0.011, a + n * 0.011 + 0.3);
        return (
          <g key={mn}>
            {feb ? <Highlight x={40} y={ry - 4} w={140} h={ch + 8} q={fq} /> : null}
            <text x={64} y={ry + ch * 0.78} opacity={lab} style={{fontFamily: TEXT, fontWeight: 700, fontSize: 36, letterSpacing: 1}} fill={S.ink}>{mn}</text>
            {Array.from({length: n}, (_, c) => {
              const q = ae.out(t, a + c * 0.011, a + c * 0.011 + 0.28);
              if (q <= 0.001) return null;
              return <rect key={c} x={x0 + c * pitch} y={ry + ch * (1 - q)} width={cw} height={ch * q} fill={fill} />;
            })}
            <text x={x0 + 31 * pitch + 16} y={ry + ch * 0.78} opacity={done} style={{fontFamily: TEXT, fontWeight: 700, fontSize: 34}} fill={feb ? S.red : S.ink}>{n}</text>
            {feb ? [28, 29, 30].map((c, k) => {
              const q = ae.out(t, febOn + 0.1 + k * 0.07, febOn + 0.4 + k * 0.07);
              if (q <= 0.001) return null;
              return <rect key={c} x={x0 + c * pitch + 1.5} y={ry + 1.5} width={cw - 3} height={ch - 3} fill="none" stroke={S.red} strokeWidth={3} strokeDasharray="6 4" opacity={q} />;
            }) : null}
            {feb ? <Marker cx={x0 + 29.4 * pitch} cy={ry + ch / 2} rx={58} ry={46} q={ae.out(t, febOn + 0.35, febOn + 0.8)} seed={4} w={6} /> : null}
          </g>
        );
      })}
      {/* legend + sum */}
      <g opacity={ae.out(t, grow + 1.0, grow + 1.4)}>
        {[[S.red, '31 hari'], [S.teal, '30 hari'], ['#3A3833', '28 hari']].map(([c, l], i) => (
          <g key={l} transform={`translate(${150 + i * 270} 1446)`}>
            <rect x={0} y={-30} width={34} height={34} fill={c} />
            <text x={50} y={0} style={{fontFamily: TEXT, fontWeight: 600, fontSize: 32}} fill={S.ink}>{l}</text>
          </g>
        ))}
      </g>
      <g opacity={eq} transform={`translate(0 ${(1 - eq) * 20})`}>
        <text x={540} y={1512} textAnchor="middle" style={{fontFamily: HEAD, fontWeight: 800, fontSize: 40, fontVariantNumeric: 'lining-nums'}} fill={S.ink}>7 × 31 + 4 × 30 + 28 = 365</text>
      </g>
    </g>
  );
};

const hx = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mixHex = (a: string, b: string, q: number) => {
  const A = hx(a), B = hx(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * clamp01(q)).toString(16).padStart(2, '0')).join('');
};

// ---------- engraved map scrap: the Tiber and the seven hills ----------
const HILLS: Array<{n: string; x: number; y: number; rx: number; ry: number}> = [
  {n: 'QVIRINALIS', x: 560, y: 220, rx: 92, ry: 44},
  {n: 'VIMINALIS', x: 700, y: 300, rx: 70, ry: 36},
  {n: 'ESQVILINVS', x: 760, y: 430, rx: 104, ry: 50},
  {n: 'CAPITOLINVS', x: 420, y: 350, rx: 64, ry: 34},
  {n: 'PALATINVS', x: 500, y: 480, rx: 86, ry: 42},
  {n: 'CAELIVS', x: 700, y: 580, rx: 84, ry: 40},
  {n: 'AVENTINVS', x: 440, y: 620, rx: 82, ry: 40},
];
export const MAP = {w: 940, h: 760};
export const MapScrap: React.FC<{t: number; ring: number; pin: number}> = ({t, ring, pin}) => {
  const {w, h} = MAP;
  const d = useMemo(() => tornRect(0, 0, w, h, 41, 10), [w, h]);
  const river = useMemo(() => spline([[250, -20], [300, 120], [250, 260], [330, 400], [290, 540], [210, 660], [240, 800]] as Pt[]), []);
  const hach = useMemo(() => HILLS.map((hl, i) => {
    let s = '';
    for (let k = 0; k < 34; k++) {
      const a = (k / 34) * Math.PI * 2 + rnd(i * 9 + k) * 0.08;
      const r1 = 0.55 + rnd(i * 3 + k * 1.7) * 0.12;
      s += `M${(hl.x + Math.cos(a) * hl.rx * r1).toFixed(1)} ${(hl.y + Math.sin(a) * hl.ry * r1).toFixed(1)}L${(hl.x + Math.cos(a) * hl.rx).toFixed(1)} ${(hl.y + Math.sin(a) * hl.ry).toFixed(1)}`;
    }
    return s;
  }), []);
  const P = HILLS[4];
  return (
    <g>
      <Lift d={d} />
      <path d={d} fill="#E9E0C9" />
      <defs><clipPath id="mapclip"><path d={d} /></clipPath></defs>
      <g clipPath="url(#mapclip)">
        {/* field hatch */}
        <path d={hatchLines([0, 0, w, h], 0, 14)} stroke="#CFC4AA" strokeWidth={2} />
        {/* river */}
        <path d={river} fill="none" stroke={S.newsInk} strokeWidth={70} strokeLinecap="round" />
        <path d={river} fill="none" stroke="#BFD0C6" strokeWidth={62} strokeLinecap="round" />
        {[0, 1, 2].map((k) => <path key={k} d={river} fill="none" stroke="#7E9C90" strokeWidth={2.4} strokeDasharray={`${14 + k * 6} ${22 + k * 5}`} transform={`translate(${-16 + k * 16} 0)`} strokeDashoffset={-t * 18} />)}
        <text style={{fontFamily: OLD, fontSize: 30, letterSpacing: 6}} fill={S.newsInk} transform="translate(214 300) rotate(72)">TIBERIS</text>
        {/* city wall */}
        <path d={spline([[380, 170], [640, 140], [880, 300], [880, 560], [760, 700], [440, 720], [360, 520], [372, 300]] as Pt[], true)} fill="none" stroke={S.newsInk} strokeWidth={4} strokeDasharray="18 8" />
        {HILLS.map((hl, i) => (
          <g key={hl.n}>
            <ellipse cx={hl.x} cy={hl.y} rx={hl.rx * 0.5} ry={hl.ry * 0.5} fill="#E2D6B8" />
            <path d={hach[i]} stroke={S.newsInk} strokeWidth={2.4} strokeLinecap="round" />
            <text x={hl.x} y={hl.y + hl.ry + 26} textAnchor="middle" style={{fontFamily: OLD, fontSize: 21, letterSpacing: 2}} fill={S.newsInk}>{hl.n}</text>
          </g>
        ))}
        {/* compass rose */}
        <g transform={`translate(${w - 110} 120) rotate(${wiggle(t, 0.15, 3, 2)})`}>
          <circle r={50} fill="none" stroke={S.newsInk} strokeWidth={2.4} />
          <path d="M 0 -62 L 10 0 L 0 62 L -10 0 Z" fill={S.newsInk} />
          <path d="M -62 0 L 0 8 L 62 0 L 0 -8 Z" fill="#E9E0C9" stroke={S.newsInk} strokeWidth={2.4} />
          <text y={-72} textAnchor="middle" style={{fontFamily: OLD, fontSize: 26}} fill={S.newsInk}>U</text>
        </g>
      </g>
      {/* title cartouche */}
      <rect x={560} y={40} width={250} height={80} fill="#F2ECDD" stroke={S.newsInk} strokeWidth={3} />
      <text x={685} y={98} textAnchor="middle" style={{fontFamily: OLD, fontSize: 54, letterSpacing: 10}} fill={S.newsInk}>ROMA</text>
      <path d={d} fill="none" stroke="#B9AD90" strokeWidth={2} />
      {/* the legendary founding spot */}
      <Marker cx={P.x} cy={P.y + 8} rx={150} ry={86} q={ring} seed={12} w={8} />
      {pin > 0.001 ? (
        <g transform={`translate(${P.x} ${P.y - 10 - (1 - ae.back(pin, 0, 1)) * 60}) scale(${0.6 + 0.4 * ae.back(pin, 0, 1)})`} opacity={clamp01(pin * 4)}>
          <path d="M 0 0 C -26 -30 -26 -62 0 -62 C 26 -62 26 -30 0 0 Z" fill={S.red} stroke={S.ink} strokeWidth={3} />
          <circle cy={-40} r={9} fill={S.white} />
        </g>
      ) : null}
    </g>
  );
};
