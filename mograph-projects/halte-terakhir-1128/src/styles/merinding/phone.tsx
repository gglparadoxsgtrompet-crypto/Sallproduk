import React from 'react';
import {Frame, Pose, renderQuality, useFrame} from '../shared';
import {eio, eout, Glitch, HEAD, MR, pop, srnd, UI} from './kit';

// MERINDING phone — the second stage. An ORIGINAL dark group-chat app, "Sapa" (slate UI, amber accent, crescent-bubble
// icon; never WhatsApp's green, logo, ticks or doodle wallpaper). Pieces: PhoneShell (device + a holding hand + screen
// light), StatusBar, LockScreen (big clock), Notif (heads-up card), GroupHeader (+ typing / "anggota" line), PinnedBar,
// the feed engine (FeedItem / Feed / feedLayout: typing dots → bubble pop, auto-scroll, deleted rows), MBubble (known /
// unknown sender, scary red rim, deleted state, glitch), SysPill, InputBar (letters typed one by one, send press),
// ProfileSheet (the profile-photo reveal), avatars (GroupAvatar, Initial, UnknownAvatar) and SapaIcon.
// Screen = 668×1228 px (SCR). Portrait: the phone stands at (540, 806) scale 1 (y 176–1436, caption below it).
// Landscape: phoneAnchor(fr) = (1400, 520) scale 0.66 — the room + character fill the left, caption in the left column.

const U = MR.ui;
export const MPHONE = {w: 700, h: 1260, bezel: 16, r: 78};
export const SCR = {w: MPHONE.w - MPHONE.bezel * 2, h: MPHONE.h - MPHONE.bezel * 2, status: 54, bar: 118, input: 112, pin: 64};
export type PhoneAnchor = {cx: number; cy: number; s: number};
export const phoneAnchor = (fr: Frame): PhoneAnchor => (fr.wide ? {cx: 1400, cy: 520, s: 0.66} : {cx: 540, cy: 806, s: 1});
/** Phone-local point (px from the phone's top-left, bezel included) → canvas point. */
export const toCanvas = (pose: Pose, lx: number, ly: number, a: PhoneAnchor) => {
  const r = (pose.r * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), k = pose.s * a.s;
  const dx = (lx - MPHONE.w / 2) * k, dy = (ly - MPHONE.h / 2) * k;
  return {x: a.cx + pose.x + dx * c - dy * s, y: a.cy + pose.y + dx * s + dy * c};
};

// ---------- glyphs ----------
export const SapaIcon: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 100 100" style={{display: 'inline-block', verticalAlign: 'middle'}}>
    <rect x={2} y={2} width={96} height={96} rx={26} fill={U.accent} />
    <path d="M 22 46 Q 22 22 50 22 Q 78 22 78 46 Q 78 70 50 70 L 36 70 L 24 80 L 28 66 Q 22 60 22 46 Z" fill="#1D1606" />
    <circle cx={58} cy={40} r={12} fill={U.accent} />
    <circle cx={63} cy={36} r={10} fill="#1D1606" />
  </svg>
);
export const HouseGlyph: React.FC<{size: number; color?: string}> = ({size, color = '#1D1606'}) => (
  <svg width={size} height={size} viewBox="0 0 100 100" style={{display: 'block'}}>
    <path d="M 14 50 L 50 18 L 86 50 L 78 50 L 78 84 L 22 84 L 22 50 Z" fill={color} />
    <rect x={42} y={58} width={16} height={26} fill={U.accent} />
  </svg>
);
const PinGlyph: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 100 100" style={{display: 'inline-block', verticalAlign: 'middle'}}>
    <path d="M 36 10 L 64 10 L 60 40 L 76 56 L 24 56 L 40 40 Z" fill={U.accent} />
    <rect x={47} y={56} width={6} height={34} rx={3} fill={U.accent} />
  </svg>
);
const NoGlyph: React.FC<{size: number; color?: string}> = ({size, color = U.sub}) => (
  <svg width={size} height={size} viewBox="0 0 100 100" style={{display: 'inline-block', verticalAlign: 'middle'}}>
    <circle cx={50} cy={50} r={38} fill="none" stroke={color} strokeWidth={10} />
    <line x1={24} y1={76} x2={76} y2={24} stroke={color} strokeWidth={10} />
  </svg>
);
export const CheckTicks: React.FC<{read?: boolean}> = ({read}) => (
  <svg width={30} height={18} viewBox="0 0 30 18" style={{display: 'inline-block', verticalAlign: 'middle'}}>
    <path d="M 2 9 L 7 14 L 17 3" stroke={read ? '#6FB8FF' : '#6B6040'} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    {read && <path d="M 12 11 L 15 14 L 27 3" stroke="#6FB8FF" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
  </svg>
);

// ---------- avatars ----------
export const GroupAvatar: React.FC<{size: number}> = ({size}) => (
  <div style={{width: size, height: size, borderRadius: size / 2, background: U.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>
    <HouseGlyph size={size * 0.62} />
  </div>
);
export const InitialAvatar: React.FC<{size: number; name: string; color: string}> = ({size, name, color}) => (
  <div style={{width: size, height: size, borderRadius: size / 2, background: color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    fontFamily: UI, fontWeight: 800, fontSize: size * 0.42, color: '#10131C'}}>{name.slice(0, 1)}</div>
);
/** The member that should not exist: a dark circle with a door + "7"; pass `photo` to swap in a picture. */
export const UnknownAvatar: React.FC<{size: number; photo?: React.ReactNode; ring?: number}> = ({size, photo, ring = 0}) => (
  <div style={{position: 'relative', width: size, height: size, borderRadius: size / 2, background: '#0A0C12', overflow: 'hidden', flexShrink: 0,
    boxShadow: ring > 0.01 ? `0 0 0 ${Math.round(3 + 3 * ring)}px rgba(255,84,102,${(0.9 * ring).toFixed(3)})` : `0 0 0 2px ${U.line}`}}>
    {photo ?? (
      <svg width={size} height={size} viewBox="0 0 100 100" style={{display: 'block'}}>
        <rect x={30} y={22} width={40} height={66} rx={4} fill="#262B38" />
        <rect x={36} y={28} width={28} height={56} rx={2} fill="#1A1E28" />
        <circle cx={58} cy={58} r={3} fill={U.red} />
        <text x={50} y={52} textAnchor="middle" fontFamily={UI} fontWeight={800} fontSize={22} fill={U.red}>7</text>
      </svg>
    )}
  </div>
);

// ---------- shell ----------
/** The device. `screen` is clipped to the rounded screen, `overlay` is not (fingers, glitches leaving the phone).
 *  `hand` draws a cartoon hand holding it from the bottom-left (skin colour); `thumb` (screen px) moves the thumb onto
 *  the screen for typing/tapping, `press` 0..1 presses it. `light` 0..1 = screen light spilling around the phone. */
export const PhoneShell: React.FC<{pose: Pose; screen: React.ReactNode; overlay?: React.ReactNode; anchor?: PhoneAnchor; hand?: string; thumb?: {x: number; y: number} | null;
  press?: number; light?: number; dim?: number; tremble?: {x: number; y: number}}> = ({pose, screen, overlay, anchor, hand, thumb, press = 0, light = 1, dim = 0, tremble}) => {
  const fr = useFrame();
  const a = anchor ?? phoneAnchor(fr);
  const lite = renderQuality() === 'lite';
  const tx = pose.x + (tremble?.x ?? 0), ty = pose.y + (tremble?.y ?? 0);
  const B = MPHONE.bezel;
  return (
    <div style={{position: 'absolute', left: a.cx - MPHONE.w / 2, top: a.cy - MPHONE.h / 2, width: MPHONE.w, height: MPHONE.h, transformOrigin: '50% 50%',
      transform: `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) rotate(${pose.r.toFixed(3)}deg) scale(${(pose.s * a.s).toFixed(4)})`}}>
      {light > 0.01 && (lite
        ? <>
            <div style={{position: 'absolute', left: -120, top: -100, width: MPHONE.w + 240, height: MPHONE.h + 200, borderRadius: 200, background: U.glow, opacity: 0.05 * light}} />
            <div style={{position: 'absolute', left: -60, top: -50, width: MPHONE.w + 120, height: MPHONE.h + 100, borderRadius: 150, background: U.glow, opacity: 0.05 * light}} />
          </>
        : <div style={{position: 'absolute', left: -80, top: -60, width: MPHONE.w + 160, height: MPHONE.h + 120, borderRadius: 180, background: U.glow, opacity: 0.16 * light, filter: 'blur(60px)'}} />)}
      {hand && <HandBack color={hand} />}
      <div style={{position: 'absolute', left: 14, top: 22, width: MPHONE.w, height: MPHONE.h, borderRadius: MPHONE.r, background: '#03040A', opacity: 0.55}} />
      <div style={{position: 'absolute', left: MPHONE.w - 4, top: 250, width: 10, height: 130, borderRadius: 4, background: '#1D2133'}} />
      <div style={{position: 'absolute', left: -6, top: 220, width: 10, height: 80, borderRadius: 4, background: '#1D2133'}} />
      <div style={{position: 'absolute', left: -6, top: 320, width: 10, height: 80, borderRadius: 4, background: '#1D2133'}} />
      <div style={{position: 'absolute', inset: 0, borderRadius: MPHONE.r, background: '#0A0C14', boxShadow: 'inset 0 0 0 3px #2A3046'}} />
      <div style={{position: 'absolute', left: B, top: B, width: SCR.w, height: SCR.h, borderRadius: MPHONE.r - B, overflow: 'hidden', background: U.bg}}>
        {screen}
        {dim > 0.001 && <div style={{position: 'absolute', inset: 0, background: '#000', opacity: dim}} />}
        <div style={{position: 'absolute', left: SCR.w / 2 - 70, top: 14, width: 140, height: 34, borderRadius: 17, background: '#000'}} />
      </div>
      {overlay && <div style={{position: 'absolute', left: B, top: B, width: SCR.w, height: SCR.h}}>{overlay}</div>}
      {hand && <HandFront color={hand} thumb={thumb ?? null} press={press} />}
    </div>
  );
};
const INK = MR.ink;
const HandBack: React.FC<{color: string}> = ({color}) => (
  <svg width={MPHONE.w + 200} height={MPHONE.h + 300} viewBox={`-100 -100 ${MPHONE.w + 200} ${MPHONE.h + 300}`} style={{position: 'absolute', left: -100, top: -100, overflow: 'visible'}}>
    <path d={`M -60 ${MPHONE.h + 200} L -10 ${MPHONE.h - 260} Q 0 ${MPHONE.h - 330} 70 ${MPHONE.h - 320} L 380 ${MPHONE.h - 140} Q 420 ${MPHONE.h - 80} 380 ${MPHONE.h + 20} L 300 ${MPHONE.h + 200} Z`}
      fill={color} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
    <path d={`M -80 ${MPHONE.h + 200} L -40 ${MPHONE.h + 40} L 330 ${MPHONE.h + 120} L 300 ${MPHONE.h + 200} Z`} fill={MR.teal} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
  </svg>
);
const HandFront: React.FC<{color: string; thumb: {x: number; y: number} | null; press: number}> = ({color, thumb, press}) => {
  // fingers wrap the right edge; the thumb lies along the left edge, or (when `thumb` is set) comes up from below the
  // phone and reaches the screen point — a fixed-length thumb, so it never stretches across the screen
  const B = MPHONE.bezel;
  const tip = thumb ? {x: B + thumb.x, y: B + thumb.y + press * 6} : {x: 40, y: MPHONE.h - 330};
  const base = thumb ? {x: tip.x - 170, y: Math.max(tip.y + 300, MPHONE.h + 40)} : {x: -26, y: MPHONE.h - 170};
  const mid = thumb ? {x: (base.x + tip.x) / 2 - 40, y: (base.y + tip.y) / 2 + 10} : {x: (base.x + tip.x) / 2 - 30, y: (base.y + tip.y) / 2 + 40};
  return (
    <svg width={MPHONE.w + 200} height={MPHONE.h + 300} viewBox={`-100 -100 ${MPHONE.w + 200} ${MPHONE.h + 300}`} style={{position: 'absolute', left: -100, top: -100, overflow: 'visible', pointerEvents: 'none'}}>
      {[0, 1, 2].map((i) => (
        <rect key={i} x={MPHONE.w - 26} y={MPHONE.h - 440 + i * 80} width={62} height={68} rx={31} fill={color} stroke={INK} strokeWidth={6} />
      ))}
      <path d={`M ${base.x} ${base.y} Q ${mid.x} ${mid.y} ${tip.x} ${tip.y}`} stroke={INK} strokeWidth={66} fill="none" strokeLinecap="round" />
      <path d={`M ${base.x} ${base.y} Q ${mid.x} ${mid.y} ${tip.x} ${tip.y}`} stroke={color} strokeWidth={55} fill="none" strokeLinecap="round" />
      <ellipse cx={tip.x + 5} cy={tip.y - 5} rx={13} ry={10} fill="#FFFFFF" opacity={0.35} transform={`rotate(-30 ${tip.x} ${tip.y})`} />
    </svg>
  );
};

// ---------- chrome ----------
export const StatusBar: React.FC<{time: string; battery?: number; dark?: boolean}> = ({time, battery = 0.12, dark = true}) => (
  <div style={{position: 'absolute', left: 0, top: 0, width: SCR.w, height: SCR.status, background: dark ? U.bar : 'transparent', display: 'flex', alignItems: 'center',
    justifyContent: 'space-between', padding: '6px 42px 0', boxSizing: 'border-box', fontFamily: UI, fontWeight: 700, fontSize: 24, color: U.text}}>
    <span>{time}</span>
    <div style={{display: 'flex', alignItems: 'center', gap: 12}}>
      <div style={{display: 'flex', alignItems: 'flex-end', gap: 3}}>
        {[8, 12, 16, 20].map((h, i) => <div key={h} style={{width: 5, height: h, borderRadius: 2, background: i < 2 ? U.text : U.faint}} />)}
      </div>
      <div style={{position: 'relative', width: 42, height: 20, borderRadius: 6, border: `2.5px solid ${U.text}`, boxSizing: 'border-box', padding: 2}}>
        <div style={{width: `${Math.max(8, battery * 100)}%`, height: '100%', borderRadius: 2, background: battery < 0.2 ? U.red : U.text}} />
      </div>
    </div>
  </div>
);

/** Group title bar. sub = members line; `typing` replaces it with "<name> sedang mengetik…" in accent/red. */
export const GroupHeader: React.FC<{title: string; sub: string; typing?: string | null; typingRed?: boolean; subRed?: boolean; avatar?: React.ReactNode}> = ({title, sub, typing, typingRed, subRed, avatar}) => (
  <div style={{position: 'absolute', left: 0, top: SCR.status, width: SCR.w, height: SCR.bar, background: U.bar, display: 'flex', alignItems: 'center', gap: 16,
    padding: '0 26px 0 16px', boxSizing: 'border-box', borderBottom: `2px solid ${U.line}`}}>
    <svg width={26} height={40} viewBox="0 0 26 40"><path d="M 20 6 L 7 20 L 20 34" stroke={U.text} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
    {avatar ?? <GroupAvatar size={74} />}
    <div style={{flex: 1, minWidth: 0}}>
      <div style={{fontFamily: UI, fontWeight: 800, fontSize: 33, color: U.text, letterSpacing: -0.4, whiteSpace: 'nowrap'}}>{title}</div>
      <div style={{fontFamily: UI, fontWeight: 600, fontSize: 23, color: typing ? (typingRed ? U.red : U.accent) : subRed ? U.red : U.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2}}>
        {typing ? `${typing} sedang mengetik…` : sub}
      </div>
    </div>
    <div style={{display: 'flex', flexDirection: 'column', gap: 6}}>
      {[0, 1, 2].map((i) => <div key={i} style={{width: 7, height: 7, borderRadius: 4, background: U.text}} />)}
    </div>
  </div>
);
export const PinnedBar: React.FC<{who: string; text: string; hi?: number}> = ({who, text, hi = 0}) => (
  <div style={{position: 'absolute', left: 0, top: SCR.status + SCR.bar, width: SCR.w, height: SCR.pin, background: hi > 0.01 ? `rgba(245,184,61,${(0.12 + 0.18 * hi).toFixed(3)})` : '#131823',
    display: 'flex', alignItems: 'center', gap: 12, padding: '0 24px', boxSizing: 'border-box', borderBottom: `2px solid ${U.line}`}}>
    <PinGlyph size={30} />
    <div style={{fontFamily: UI, fontSize: 24, color: U.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
      <b style={{color: U.accent, fontWeight: 700}}>{who}:</b> <span style={{color: U.text}}>{text}</span>
    </div>
  </div>
);

/** Night wallpaper for the lock screen (static, original: rain window, moon, a far kos block). */
const LockWall: React.FC = React.memo(() => (
  <svg width={SCR.w} height={SCR.h} style={{position: 'absolute', left: 0, top: 0}}>
    <rect width={SCR.w} height={SCR.h} fill="#0B1029" />
    <rect y={SCR.h * 0.45} width={SCR.w} height={SCR.h} fill="#10173A" />
    <circle cx={500} cy={560} r={70} fill={MR.moon} opacity={0.9} />
    <circle cx={530} cy={540} r={62} fill="#0B1029" />
    {Array.from({length: 24}, (_, i) => <circle key={i} cx={srnd(i * 3.3) * SCR.w} cy={srnd(i * 7.1) * 620 + 60} r={1.5 + srnd(i) * 2.5} fill={MR.moon} opacity={0.6} />)}
    <path d={`M 0 ${SCR.h - 260} L 90 ${SCR.h - 260} L 90 ${SCR.h - 340} L 230 ${SCR.h - 340} L 230 ${SCR.h - 300} L 400 ${SCR.h - 300} L 400 ${SCR.h - 380} L 520 ${SCR.h - 380} L 520 ${SCR.h - 280} L ${SCR.w} ${SCR.h - 280} L ${SCR.w} ${SCR.h} L 0 ${SCR.h} Z`} fill="#080B1F" />
    {[[120, 300], [300, 330], [450, 360], [560, 250]].map(([x, y], i) => <rect key={i} x={x} y={SCR.h - y + 20} width={18} height={22} fill={MR.amber} opacity={0.5} />)}
    {Array.from({length: 40}, (_, i) => {
      const x = srnd(i * 5.7) * SCR.w, y = srnd(i * 2.3) * SCR.h;
      return <line key={`r${i}`} x1={x} y1={y} x2={x - 8} y2={y + 50} stroke={MR.rain} strokeWidth={2} opacity={0.18} />;
    })}
  </svg>
));
export const LockScreen: React.FC<{clock: React.ReactNode; date: string; time: string; children?: React.ReactNode}> = ({clock, date, time, children}) => (
  <div style={{position: 'absolute', inset: 0}}>
    <LockWall />
    <StatusBar time={time} dark={false} />
    <div style={{position: 'absolute', left: 0, top: 150, width: SCR.w, textAlign: 'center', fontFamily: UI, fontWeight: 600, fontSize: 30, color: '#C6CCE0'}}>{date}</div>
    <div style={{position: 'absolute', left: 0, top: 196, width: SCR.w, display: 'flex', justifyContent: 'center'}}>{clock}</div>
    {children}
  </div>
);

/** Heads-up notification card (Sapa). */
export const Notif: React.FC<{title: string; body: React.ReactNode; when?: string; avatar?: React.ReactNode; w?: number; red?: number}> = ({title, body, when = 'sekarang', avatar, w = SCR.w - 36, red = 0}) => (
  <div style={{width: w, background: 'rgba(28,34,48,0.96)', borderRadius: 34, padding: '18px 24px 22px', boxSizing: 'border-box',
    border: `2px solid ${red > 0.01 ? `rgba(255,84,102,${(0.4 + 0.6 * red).toFixed(3)})` : U.line}`, boxShadow: '0 14px 30px rgba(0,0,0,0.45)'}}>
    <div style={{display: 'flex', alignItems: 'center', gap: 10, fontFamily: UI, fontWeight: 600, fontSize: 21, color: U.sub, letterSpacing: 0.3}}>
      <SapaIcon size={30} /><span style={{color: U.text, fontWeight: 700}}>Sapa</span><span>· {when}</span>
    </div>
    <div style={{display: 'flex', alignItems: 'center', gap: 16, marginTop: 12}}>
      {avatar}
      <div style={{flex: 1, minWidth: 0}}>
        <div style={{fontFamily: UI, fontWeight: 800, fontSize: 29, color: U.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>{title}</div>
        <div style={{fontFamily: UI, fontWeight: 500, fontSize: 27, lineHeight: '35px', color: '#C2C8D8', marginTop: 2}}>{body}</div>
      </div>
    </div>
  </div>
);

// ---------- bubbles ----------
export const BUB = {fs: 32, line: 42, name: 30, foot: 28, padT: 14, padB: 10, padX: 22, maxW: 500, r: 26};
export const inH = (lines: number, named = true) => BUB.padT + (named ? BUB.name : 0) + lines * BUB.line + BUB.foot + BUB.padB;
export const outH = (lines: number) => BUB.padT + lines * BUB.line + BUB.foot + BUB.padB;
export const TYPING_H = 66;
export const DELETED_H = BUB.padT + BUB.name + BUB.line + BUB.padB + 6;

/** One chat bubble. side in|out; `name` + `nameColor` for group senders; `unknown` sets the red "~" sender style;
 *  `scary` 0..1 adds a red rim; `deleted` swaps it for "Pesan ini telah dihapus". */
export const MBubble: React.FC<{side: 'in' | 'out'; lines: React.ReactNode[]; time: string; name?: string; nameColor?: string; unknown?: boolean; scary?: number;
  deleted?: boolean; read?: boolean; minW?: number}> = ({side, lines, time, name, nameColor = U.accent, unknown, scary = 0, deleted, read, minW = 200}) => {
  const isIn = side === 'in';
  const bg = isIn ? (unknown ? '#1F1A24' : U.inB) : U.outB;
  const fg = isIn ? U.text : U.outInk;
  const rim = scary > 0.01 ? `0 0 0 ${(2 + 2 * scary).toFixed(1)}px rgba(255,84,102,${(0.95 * scary).toFixed(3)})` : '';
  const glow = scary > 0.01 ? `, 0 0 ${Math.round(26 * scary)}px rgba(255,59,78,${(0.45 * scary).toFixed(3)})` : '';
  return (
    <div style={{position: 'relative', display: 'inline-block', background: bg, borderRadius: BUB.r, borderTopLeftRadius: isIn ? 6 : BUB.r, borderTopRightRadius: isIn ? BUB.r : 6,
      padding: `${BUB.padT}px ${BUB.padX}px ${BUB.padB}px`, boxSizing: 'border-box', minWidth: minW, maxWidth: BUB.maxW + BUB.padX * 2,
      boxShadow: (rim || '0 3px 0 rgba(0,0,0,0.35)') + glow}}>
      {isIn && name && (
        <div style={{fontFamily: UI, fontWeight: 700, fontSize: 23, lineHeight: `${BUB.name}px`, color: unknown ? U.red : nameColor, whiteSpace: 'nowrap'}}>
          {unknown ? `~ ${name}` : name}
          {unknown && <span style={{color: U.faint, fontWeight: 500, marginLeft: 10}}>+62 8••• ••••</span>}
        </div>
      )}
      {deleted ? (
        <div style={{fontFamily: UI, fontStyle: 'italic', fontWeight: 500, fontSize: 29, lineHeight: `${BUB.line}px`, color: U.sub, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 10}}>
          <NoGlyph size={28} /> Pesan ini telah dihapus
        </div>
      ) : lines.map((ln, i) => (
        <div key={i} style={{fontFamily: UI, fontWeight: 500, fontSize: BUB.fs, lineHeight: `${BUB.line}px`, color: fg, whiteSpace: 'nowrap', letterSpacing: -0.3}}>{ln}</div>
      ))}
      {!deleted && (
        <div style={{height: BUB.foot, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 6, fontFamily: UI, fontWeight: 500, fontSize: 19,
          color: isIn ? U.faint : '#7A6630'}}>
          {time}{!isIn && <CheckTicks read={read} />}
        </div>
      )}
    </div>
  );
};
/** Typing dots (smooth 2 Hz wave, never blinking). */
/** Typing dots (smooth 2 Hz wave, never blinking). `out` = typing on YOUR side (amber, right-aligned bubble shape). */
export const TypingBubble: React.FC<{t: number; red?: boolean; out?: boolean}> = ({t, red, out}) => (
  <div style={{display: 'inline-flex', alignItems: 'center', gap: 11, height: TYPING_H, padding: '0 28px', background: out ? U.outB : red ? '#1F1A24' : U.inB, borderRadius: BUB.r,
    borderTopLeftRadius: out ? BUB.r : 6, borderTopRightRadius: out ? 6 : BUB.r, boxSizing: 'border-box',
    boxShadow: red ? '0 0 0 2px rgba(255,84,102,0.7)' : '0 3px 0 rgba(0,0,0,0.35)'}}>
    {[0, 1, 2].map((i) => {
      const w = Math.sin(t * Math.PI * 2 * 2.0 - i * 0.95);
      return <div key={i} style={{width: 15, height: 15, borderRadius: 8, background: out ? U.outInk : red ? U.red : U.sub, transform: `translateY(${(-Math.max(0, w) * 8).toFixed(2)}px)`}} />;
    })}
  </div>
);
/** Outgoing photo message: amber frame, a square `photo` (any node), `load` 0..1 (blurred → sharp), time + ticks. */
export const PHOTO_H = 12 + 400 + 8 + 28 + 10;
export const PhotoBubble: React.FC<{photo: React.ReactNode; time: string; load?: number; read?: boolean; scary?: number}> = ({photo, time, load = 1, read, scary = 0}) => (
  <div style={{display: 'inline-block', background: U.outB, borderRadius: BUB.r, borderTopRightRadius: 6, padding: '12px 12px 10px', boxSizing: 'border-box',
    boxShadow: scary > 0.01 ? `0 0 0 ${(2 + 2 * scary).toFixed(1)}px rgba(255,84,102,${(0.95 * scary).toFixed(3)}), 0 0 ${Math.round(26 * scary)}px rgba(255,59,78,0.4)` : '0 3px 0 rgba(0,0,0,0.35)'}}>
    <div style={{position: 'relative', width: 400, height: 400, borderRadius: 18, overflow: 'hidden', background: '#000'}}>
      <div style={{position: 'absolute', inset: 0, filter: load < 0.98 ? `blur(${((1 - load) * 16).toFixed(1)}px)` : undefined}}>{photo}</div>
      {load < 0.98 && <div style={{position: 'absolute', left: 170, top: 170, width: 60, height: 60, borderRadius: 30, border: '6px solid rgba(255,255,255,0.35)', borderTopColor: '#FFFFFF',
        transform: `rotate(${(load * 720).toFixed(0)}deg)`, opacity: 1 - load}} />}
    </div>
    <div style={{height: 28, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 6, fontFamily: UI, fontWeight: 500, fontSize: 19, color: '#7A6630', marginTop: 8}}>
      {time}<CheckTicks read={read} />
    </div>
  </div>
);
export const SysPill: React.FC<{kind?: 'date' | 'info' | 'warn'; children: React.ReactNode}> = ({kind = 'info', children}) => (
  <div style={{display: 'inline-flex', alignItems: 'center', gap: 10, padding: kind === 'date' ? '6px 20px' : '8px 22px', borderRadius: 20,
    background: kind === 'warn' ? 'rgba(255,84,102,0.16)' : '#1A202C', border: `2px solid ${kind === 'warn' ? 'rgba(255,84,102,0.6)' : U.line}`,
    fontFamily: UI, fontWeight: kind === 'date' ? 700 : 600, fontSize: kind === 'date' ? 20 : 23, letterSpacing: kind === 'date' ? 2 : 0, color: kind === 'warn' ? U.red : U.sub, whiteSpace: 'nowrap'}}>
    {children}
  </div>
);

// ---------- feed engine ----------
export type FeedItem = {
  key: string; at: number; typeAt?: number; h: number; gap: number; align: 'in' | 'out' | 'center'; avatar?: React.ReactNode;
  goneAt?: number; node: (t: number) => React.ReactNode; typingRed?: boolean; typingOut?: boolean; glitch?: Array<[number, number]>;
};
const slotOf = (it: FeedItem, t: number) => {
  const full = it.h + it.gap;
  let v: number;
  if (it.typeAt !== undefined) {
    if (t < it.typeAt) v = 0;
    else if (t < it.at) v = (TYPING_H + it.gap) * (it.typeAt < 0 ? 1 : eout(t, it.typeAt, it.typeAt + 0.26));
    else v = TYPING_H + it.gap + (full - TYPING_H - it.gap) * eout(t, it.at, it.at + 0.24);
  } else v = it.at < 0 ? full : full * eout(t, it.at - 0.02, it.at + 0.26);
  if (it.goneAt !== undefined) v *= 1 - eio(t, it.goneAt + 0.3, it.goneAt + 0.6);
  return v;
};
/** Row tops (feed px, after auto-scroll) at time t — for fingers, rings and highlights. */
export const feedLayout = (items: FeedItem[], t: number, height: number, pad = 20) => {
  let y = pad;
  const rows: Array<{it: FeedItem; y: number}> = [];
  for (const it of items) {
    const s = slotOf(it, t);
    if (s > 0.01) rows.push({it, y});
    y += s;
  }
  const offset = Math.max(0, y + 16 - height);
  return rows.map((r) => ({...r, y: r.y - offset}));
};
/** Moon-and-dot wallpaper (static, 5 % opacity) — Sapa's own, not a doodle pattern. */
const FeedWall: React.FC<{h: number}> = React.memo(({h}) => (
  <svg width={SCR.w} height={h} style={{position: 'absolute', left: 0, top: 0}}>
    {Array.from({length: Math.ceil(h / 150) * 5}, (_, i) => {
      const x = (i % 5) * 140 + ((Math.floor(i / 5) % 2) * 70) + 30, y = Math.floor(i / 5) * 150 + 40;
      return i % 3 === 0
        ? <g key={i} opacity={0.06}><circle cx={x} cy={y} r={12} fill="#FFFFFF" /><circle cx={x + 6} cy={y - 4} r={10} fill={U.bg} /></g>
        : <circle key={i} cx={x} cy={y} r={3} fill="#FFFFFF" opacity={0.05} />;
    })}
  </svg>
));
export const Feed: React.FC<{t: number; items: FeedItem[]; top: number; height: number}> = ({t, items, top, height}) => {
  const rows = feedLayout(items, t, height);
  return (
    <div style={{position: 'absolute', left: 0, top, width: SCR.w, height, overflow: 'hidden', background: U.bg}}>
      <FeedWall h={height} />
      {rows.map(({it, y}) => {
        if (y > height + 40 || y + it.h < -80) return null;
        if (it.goneAt !== undefined && t > it.goneAt + 0.6) return null;
        const typing = it.typeAt !== undefined && t < it.at;
        const q = typing ? (it.typeAt! < 0 ? 1 : pop(t, it.typeAt!, 0.3)) : it.at < 0 ? 1 : pop(t, it.at, 0.34);
        const origin = it.align === 'in' ? '0% 0%' : it.align === 'out' ? '100% 0%' : '50% 50%';
        let g = 0;
        for (const [a, b] of it.glitch ?? []) if (t >= a && t < b) g = 0.5 + 0.5 * srnd(Math.floor(t * 20) * 1.9 + a);
        return (
          <div key={it.key} style={{position: 'absolute', left: 0, top: y, width: SCR.w, padding: '0 20px', boxSizing: 'border-box', display: 'flex',
            justifyContent: it.align === 'in' ? 'flex-start' : it.align === 'out' ? 'flex-end' : 'center', alignItems: 'flex-start', gap: 12}}>
            {it.avatar && <div style={{transform: `scale(${Math.min(1, q).toFixed(4)})`, flexShrink: 0}}>{it.avatar}</div>}
            <div style={{transform: `scale(${q.toFixed(4)})`, transformOrigin: origin}}>
              {typing ? <TypingBubble t={t} red={it.typingRed} out={it.typingOut} /> : <Glitch t={t} amount={g} seed={it.key.length}>{it.node(t)}</Glitch>}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** Bottom input bar; `text` typed so far (a static caret, never blinking), `press` 0..1 on the send button. */
export const InputBar: React.FC<{text?: string; press?: number; caret?: boolean}> = ({text = '', press = 0, caret = false}) => (
  <div style={{position: 'absolute', left: 0, top: SCR.h - SCR.input, width: SCR.w, height: SCR.input, background: U.bar, borderTop: `2px solid ${U.line}`,
    display: 'flex', alignItems: 'center', gap: 14, padding: '0 18px 10px', boxSizing: 'border-box'}}>
    <div style={{flex: 1, height: 70, borderRadius: 35, background: U.card, border: `2px solid ${U.line}`, display: 'flex', alignItems: 'center', padding: '0 24px',
      boxSizing: 'border-box', fontFamily: UI, fontWeight: text ? 600 : 500, fontSize: 29, color: text ? U.text : U.faint, whiteSpace: 'nowrap', overflow: 'hidden'}}>
      {text || 'Tulis pesan…'}
      {caret && <div style={{width: 3, height: 34, background: U.accent, marginLeft: 3, borderRadius: 2}} />}
    </div>
    <div style={{width: 70, height: 70, borderRadius: 35, background: U.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${(1 - press * 0.16).toFixed(3)})`}}>
      <svg width={34} height={34} viewBox="0 0 34 34"><path d="M 5 17 L 29 5 L 23 29 L 17 20 Z" fill={U.outInk} stroke={U.outInk} strokeWidth={3} strokeLinejoin="round" /></svg>
    </div>
  </div>
);

/** Full-screen contact profile that slides up (q 0..1): name, a big square `photo`, status line. */
export const ProfileSheet: React.FC<{q: number; name: string; sub: string; photo: React.ReactNode; badge?: string}> = ({q, name, sub, photo, badge}) => {
  if (q <= 0.001) return null;
  return (
    <div style={{position: 'absolute', inset: 0, background: '#07090E', transform: `translateY(${((1 - q) * SCR.h).toFixed(1)}px)`}}>
      <StatusBar time="00:07" />
      <div style={{position: 'absolute', left: 0, top: SCR.status, width: SCR.w, height: 96, display: 'flex', alignItems: 'center', gap: 14, padding: '0 20px', boxSizing: 'border-box'}}>
        <svg width={26} height={40} viewBox="0 0 26 40"><path d="M 20 6 L 7 20 L 20 34" stroke={U.text} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <div style={{fontFamily: UI, fontWeight: 800, fontSize: 32, color: U.red}}>~ {name}</div>
      </div>
      <div style={{position: 'absolute', left: 0, top: SCR.status + 110, width: SCR.w, height: SCR.w, overflow: 'hidden', background: '#000'}}>{photo}</div>
      <div style={{position: 'absolute', left: 30, top: SCR.status + 130 + SCR.w, right: 30}}>
        {badge && <div style={{display: 'inline-block', fontFamily: UI, fontWeight: 800, fontSize: 22, letterSpacing: 2, color: '#10131C', background: U.red, borderRadius: 10, padding: '4px 12px'}}>{badge}</div>}
        <div style={{fontFamily: UI, fontWeight: 600, fontSize: 27, color: U.sub, marginTop: 14}}>{sub}</div>
        <div style={{fontFamily: HEAD, fontWeight: 700, fontSize: 26, color: U.faint, marginTop: 8}}>Foto profil diperbarui · baru saja</div>
      </div>
    </div>
  );
};

// ---------- keyboard ----------
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
export const KB_H = 430;
/** Screen position (px) of a key's centre on the keyboard (keyboard fully up). `?` and `.` sit on the bottom row. */
export const keyPos = (ch: string) => {
  const c = ch.toLowerCase();
  const kw = SCR.w / 10;
  for (let r = 0; r < ROWS.length; r++) {
    const i = ROWS[r].indexOf(c);
    if (i >= 0) return {x: kw * (i + 0.5) + (r === 1 ? kw / 2 : r === 2 ? kw * 1.5 : 0), y: SCR.h - KB_H + 24 + r * 96 + 42};
  }
  if (c === '?') return {x: kw * 8.6, y: SCR.h - KB_H + 24 + 3 * 96 + 40};
  return {x: SCR.w / 2, y: SCR.h - KB_H + 24 + 3 * 96 + 40};
};
/** Dark keyboard that slides up (q 0..1); `hot` = key being pressed (lights amber). */
export const Keyboard: React.FC<{q: number; hot?: string | null}> = ({q, hot}) => {
  if (q <= 0.001) return null;
  const kw = SCR.w / 10;
  return (
    <div style={{position: 'absolute', left: 0, top: SCR.h - KB_H, width: SCR.w, height: KB_H, background: '#11151E', borderTop: `2px solid ${U.line}`,
      transform: `translateY(${((1 - q) * KB_H).toFixed(1)}px)`}}>
      {ROWS.map((row, r) => row.split('').map((ch, i) => {
        const x = kw * i + (r === 1 ? kw / 2 : r === 2 ? kw * 1.5 : 0) + 5, y = 24 + r * 96;
        const on = hot === ch;
        return (
          <div key={`${r}${ch}`} style={{position: 'absolute', left: x, top: y, width: kw - 10, height: 84, borderRadius: 12, background: on ? U.accent : '#262D3B',
            color: on ? U.outInk : U.text, fontFamily: UI, fontWeight: 500, fontSize: 32, display: 'flex', alignItems: 'center', justifyContent: 'center',
            transform: on ? 'scale(1.12) translateY(-10px)' : undefined}}>{ch}</div>
        );
      }))}
      <div style={{position: 'absolute', left: kw * 1.5 + 5, top: 24 + 3 * 96, width: kw * 6 - 10, height: 80, borderRadius: 12, background: '#262D3B', color: U.faint,
        fontFamily: UI, fontSize: 24, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>spasi</div>
      <div style={{position: 'absolute', left: kw * 8 + 5 - kw * 0.5 + kw * 0.1, top: 24 + 3 * 96, width: kw * 1.2 - 10, height: 80, borderRadius: 12, background: hot === '?' ? U.accent : '#262D3B',
        color: hot === '?' ? U.outInk : U.text, fontFamily: UI, fontWeight: 600, fontSize: 34, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>?</div>
    </div>
  );
};
