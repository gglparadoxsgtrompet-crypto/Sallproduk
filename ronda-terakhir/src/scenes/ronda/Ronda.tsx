// "Ronda Terakhir · Bagian 1" — a horror short told as wayang kulit: the story is played as leather puppets against
// a kelir lit by the blencong; the camera starts behind the audience, then lives on the screen. Every time below
// comes from the script clock (timing.ts), so the film follows the recording.

import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Vector2 } from "three";
import { Stage3D } from "../../core/film/Stage3D.tsx";
import { shotAt } from "../../core/camera/director.ts";
import { CameraRig, Post } from "../../core/render/Post.tsx";
import { keys, sample } from "../../core/motion/track.ts";
import { clamp, ease, mix, remap } from "../../core/motion/easing.ts";
import { FONT } from "../../core/type/fonts.ts";
import { cameraWhooshes, useSoundPlan, type SoundCue, type SoundPlan } from "../../core/sound/plan.ts";
import { Solid } from "../../core/qa/scene-qa.tsx";
import { BLACKOUT, CUTS, END_CARD, KNOCK4, KNOCK_LAGI, S, SECONDS, STRIKES2, T } from "./timing.ts";
import { CANE, DARTO, LEATHER, MBAH, Puppet, SENTER, STICK, dir, mixArm, reach, wrist, type Arm, type Pose } from "./Puppet.tsx";
import {
  Audience, Bamboo, Beam, CRICKET, Cricket, Footprint, Frame, GAPURA_X, GUNUNGAN, Gapura, Ghost, Ground, Halo, KENTONGAN, LAMP, MBAH_X, MbahHouse,
  Mist, PosRonda, Ring, Screen, StreetLamp, YudiHouse, type ScreenState,
} from "./Sets.tsx";

const D = Math.PI / 180;
const [C1, C2, C3, C4, C5] = CUTS;
const DX = 1.57; // where Darto stands at the pos ronda (facing the kentongan, his back to the gang)

// ---------------- camera ----------------
// [t, targetX, targetY, targetZ, azimuth°, elevation°, distance, fov°]
export const RIG = keys(
  [0, 0.25, 2.3, 0, 0, 1, 21, 28],
  [T.rule, 0.25, 2.0, 0, -1, 1.5, 13, 28],
  [T.giliran, 0.9, 1.45, 0, -4, 2, 9.5, 28],
  [C1 - 0.01, 0.95, 1.4, 0, -6, 2, 9.0, 28, "hold"],
  [C1, -14, 1.5, 0, 8, 3, 7.5, 28],
  [C2 - 0.01, -14, 1.45, 0, 4, 3, 6.6, 28, "hold"],
  [C2, -7.5, 1.45, 0, -6, 2, 9.0, 28],
  [T.mbahBicara - 0.4, -7.7, 1.6, 0, -3, 2, 6.8, 28],
  [T.tertawa - 0.3, -7.45, 1.5, 0, 2, 2, 7.6, 28],
  [C3 - 0.01, -7.0, 1.45, 0, 5, 2, 8.6, 28, "hold"],
  [C3, -1.25, 2.2, 0, 6, 3, 10.5, 28],
  [T.padam + 0.4, -1.0, 2.0, 0, 4, 3, 10, 28],
  [T.gelap, -0.3, 1.75, 0, 1, 3, 9.6, 28],
  [T.senter + 0.1, 0.95, 1.5, 0, -3, 2, 8.6, 28],
  [T.kabut - 0.2, 1.2, 1.55, 0, -3, 2, 8.8, 28],
  [T.kabut + 2.0, 5.6, 2.0, 0, -4, 2, 10.5, 28],
  [T.jangkrik, 5.95, 1.3, 0, -3, 3, 8, 28],
  [T.berhenti, 6.2, 0.6, 0, -2, 5, 4.8, 28],
  [C4 - 0.01, 6.22, 0.5, 0, -1, 5, 4.4, 28, "hold"],
  [C4, 1.2, 1.45, 0, -6, 2, 7.6, 28],
  [T.ujung - 0.1, 1.3, 1.5, 0, -4, 2, 7.6, 28, "hold"],
  [T.membalas + 0.5, 9.8, 1.6, 0, -2, 2, 9.5, 28],
  [C5 - 0.01, 10.4, 1.5, 0, -1, 2, 9.0, 28, "hold"],
  [C5, DX + 0.05, 1.75, 0, 5, 1, 5.2, 28],
  [T.lagi - 0.2, DX + 0.05, 1.8, 0, 3, 1, 4.5, 28],
  [T.lagi + 1.0, 1.25, 1.45, 0, -4, 2, 8.0, 28],
  [T.empat, 1.25, 1.45, 0, -2, 2, 7.0, 28],
  [T.dekat, 1.9, 1.55, 0, 4, 2, 8.2, 28],
  [T.belakang, 2.3, 1.85, 0, 6, 2, 9.0, 28],
  [T.menoleh + 0.6, 2.2, 1.6, 0, 3, 2, 8.2, 28],
  [T.kosong, 2.6, 1.7, 0, 0, 2, 9.8, 28],
  [T.tanah, 2.4, 1.2, 0, 0, 4, 8.5, 28],
  [T.sandal, 2.5, 0.45, 0, 2, 8, 6.6, 28],
  [T.menghadap, 2.02, 0.2, 0, 3, 10, 5.6, 28, "hold"],
  [SECONDS, 2.02, 0.18, 0, 3, 10, 5.5, 28],
);

// ---------------- Pak Darto ----------------
const walkBob = (t: number, moving: number) => ({ y: moving * 0.035 * Math.abs(Math.sin(t * 6.2)), lean: moving * 2.2 * Math.sin(t * 6.2) });
const swing = (t: number, moving: number, ph = 0) => moving * 14 * Math.sin(t * 6.2 + ph);

const REST_F: Arm = { sh: 12, el: 22 };
const REST_B: Arm = { sh: -10, el: 12 };
const SENTER_AT: [number, number] = [0.34, 1.1];
const STICK_ROT = -110 * D; // stick held across the fist, pointing forward
/** the stick's tip for a front-arm pose (puppet space) */
const stickTip = (a: Arm) => wrist(DARTO, true, a).add(dir(a.sh + a.el + 70).multiplyScalar(0.3));
/** front-arm pose whose stick tip lands on p (two fixed-point passes over the IK) */
const tipTo = (p: [number, number]): Arm => {
  let w: [number, number] = [p[0] - 0.28, p[1] + 0.05];
  let a = reach(DARTO, true, w);
  for (let i = 0; i < 3; i++) {
    const tip = stickTip(a);
    w = [w[0] + (p[0] - tip.x) * 0.9, w[1] + (p[1] - tip.y) * 0.9];
    a = reach(DARTO, true, w);
  }
  return a;
};
const K_LOCAL: [number, number] = [DX - KENTONGAN.x - 0.11, KENTONGAN.y + 0.02]; // the kentongan's near face, in Darto's space
const HIT = tipTo(K_LOCAL);
const RAISED = tipTo([K_LOCAL[0] - 0.12, K_LOCAL[1] + 0.55]);
const READY = tipTo([K_LOCAL[0] - 0.05, K_LOCAL[1] - 0.25]);
const ALL_HITS = [...T.tokDarto, ...STRIKES2];
const strikeArm = (t: number): Arm | null => {
  const last = ALL_HITS[ALL_HITS.length - 1];
  for (const h of ALL_HITS) {
    // the fourth strike ("empat") is a slow, heavy windup
    const up = h === last ? 0.75 : 0.28, down = h === last ? 0.16 : 0.1;
    const d = t - h;
    if (d < -up || d > 0.26) continue;
    if (d < -down) return mixArm(READY, RAISED, ease.inOut(remap(d, -up, -down)));
    if (d < 0) return mixArm(RAISED, HIT, ease.in(remap(d, -down, 0)));
    return mixArm(HIT, READY, ease.inOut(remap(d, 0, 0.26)));
  }
  return null;
};
const kentonganSwing = (t: number) =>
  ALL_HITS.reduce((s, h, i) => (t > h ? s + (i === ALL_HITS.length - 1 ? 0.2 : 0.11) * Math.exp(-(t - h) * 2.6) * Math.sin((t - h) * 13) : s), 0);

/** flip on the screen: face goes −1 → +1 through 0 (the shadow narrows to a line, as when a dalang turns a puppet) */
/** 0 → 1 → 0 with eased edges (no part starts or stops in one frame) */
const env = (t: number, a: number, b: number, c = Infinity, d = Infinity) => ease.inOut(remap(t, a, b)) * (1 - ease.inOut(remap(t, c, d)));
const flip = (t: number, at: number, from: number, to: number, dur = 0.36) => mix(from, to, ease.inOut(remap(t, at, at + dur)));

type DartoState = { pose: Pose; senter: number; stick: boolean; beamTremble: number };
const darto = (t: number): DartoState => {
  // opening: he walks in from the right to the pos ronda
  if (t < C2) {
    const k = remap(t, T.giliran - 0.35, T.giliran + 1.85);
    const moving = ease.inOut(remap(k, 0, 0.12)) * (1 - ease.inOut(remap(k, 0.8, 1)));
    const b = walkBob(t, moving);
    return {
      pose: { x: mix(4.4, DX, ease.inOut(k)), y: b.y, face: -1, lean: b.lean, front: { sh: REST_F.sh + swing(t, moving), el: REST_F.el }, back: { sh: REST_B.sh - swing(t, moving), el: REST_B.el } },
      senter: 0, stick: true, beamTremble: 0,
    };
  }
  // evening, at Mbah Karto's door: he walks in from the right, Mbah holds his hand, he laughs and leaves
  if (t < C3) {
    const stopAt = T.menahan - 0.1;
    const kIn = remap(t, C2 - 0.4, stopAt);
    const leaveAt = T.tertawa + 1.55;
    const out = remap(t, leaveAt, C3 + 0.9);
    const moving = (1 - ease.inOut(remap(kIn, 0.75, 1))) + ease.inOut(remap(out, 0, 0.12)) * (1 - ease.inOut(remap(out, 0.85, 1)));
    const b = walkBob(t, moving);
    const x = t < leaveAt ? mix(-5.3, -7.0, ease.inOut(kIn)) : mix(-7.0, -5.4, ease.inOut(out));
    const face = flip(t, T.tertawa + 1.2, -1, 1);
    const offer = env(t, T.menahan - 0.25, T.menahan + 0.2, T.menahan + 1.3, T.menahan + 1.7);
    const laugh = t > T.tertawa && t < T.tertawa + 1.3 ? Math.abs(Math.sin((t - T.tertawa) * 9)) * (1 - remap(t, T.tertawa + 0.9, T.tertawa + 1.3)) : 0;
    const front = mixArm({ sh: REST_F.sh + swing(t, moving) + laugh * 8, el: REST_F.el }, reach(DARTO, true, [0.46, 1.2]), offer);
    return {
      pose: { x, y: b.y + laugh * 0.05, face, lean: b.lean - laugh * 5, front, back: { sh: REST_B.sh - swing(t, moving), el: REST_B.el } },
      senter: 0, stick: true, beamTremble: 0,
    };
  }
  // night at the pos ronda
  const call = env(t, T.panggil - 0.2, T.panggil + 0.3, T.hening + 0.4, T.hening + 0.95);
  const toMouth = reach(DARTO, true, [DARTO.mouth[0] + 0.1, DARTO.mouth[1] - 0.02]);
  let front = strikeArm(t) ?? READY;
  front = mixArm(front, toMouth, call);
  const face = flip(t, T.menoleh + 0.05, -1, 1, 0.42);
  const frozen = t > T.stop && t < T.lagi ? 1 : 0;
  const tremble = (t > T.belakang - 0.3 ? 1 : 0) + frozen * 0.4;
  const back = reach(DARTO, false, [SENTER_AT[0] + 0.004 * tremble * Math.sin(t * 37), SENTER_AT[1] + 0.004 * tremble * Math.sin(t * 29)]);
  const senter = t < T.senter + 0.25 ? 0 : 1;
  const gem = t > T.gemetar - 0.1 ? 1 : 0.3 * (t > T.belakang ? 1 : 0);
  return { pose: { x: DX, y: 0, face, lean: frozen * 0.6 * Math.sin(t * 2.1), front, back }, senter, stick: true, beamTremble: gem };
};

// ---------------- Mbah Karto ----------------
const MBX = MBAH_X + 0.6;
const mbah = (t: number, d: DartoState): Pose => {
  const rest: Arm = { sh: 18, el: 30 };
  // the grab: his hand closes on Darto's wrist
  const wF = wrist(DARTO, true, d.pose.front);
  const target: [number, number] = [d.pose.x + d.pose.face * wF.x - MBX, d.pose.y! + wF.y - 0.02];
  const grab = env(t, T.menahan + 0.0, T.menahan + 0.4, T.menahan + 1.1, T.menahan + 1.45);
  const warn = env(t, T.mbahBicara - 0.4, T.mbahBicara + 0.1, T.tertawa - 0.2, T.tertawa + 0.35);
  const shake = warn * Math.sin((t - T.jangan) * 9) * 3 * env(t, T.jangan - 0.1, T.jangan + 0.15, T.jangan + 0.5, T.jangan + 0.8);
  let front = mixArm(rest, reach(MBAH, true, target), grab);
  const up = reach(MBAH, true, [0.5, 1.72]);
  front = mixArm(front, { sh: up.sh + shake, el: up.el }, warn);
  return { x: MBX, y: 0, face: 1, lean: warn * 2, front, back: { sh: 22, el: -6 } };
};

// ---------------- footprints: they come out of the dark and stop at his toes ----------------
const PRINTS = (() => {
  const out: { x: number; y: number; t: number; left: boolean }[] = [];
  const n = 7, t0 = T.tanah + 0.35, t1 = T.jejak + 0.9;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    out.push({ x: mix(4.6, 2.5, u), y: i % 2 ? -0.34 : -0.2, t: mix(t0, t1, u), left: i % 2 === 0 });
  }
  out.push({ x: 2.2, y: -0.19, t: T.menghadap + 0.02, left: true }, { x: 2.21, y: -0.36, t: T.menghadap + 0.2, left: false });
  return out;
})();

// ---------------- the screen light ----------------
const screenAt = (t: number, camX: number): ScreenState => {
  const night = t >= C3;
  const padamK = remap(t, T.padam + 0.05, T.padam + 0.55);
  const lampFlick = (1 - ease.inOut(padamK)) * (0.6 + 0.4 * Math.cos(padamK * Math.PI * 5));
  const lampOn = night ? lampFlick : 0;
  let dim = night ? mix(0.82, 0.46, ease.inOut(padamK)) : 1.0;
  if (t > T.empat) dim *= 0.92;
  const out = remap(t, BLACKOUT, BLACKOUT + 0.6);
  dim *= 1 - ease.inOut(out);
  const red = night ? 0.32 * ease.out(remap(t, T.empat, T.empat + 0.8)) + 0.12 * remap(t, T.tanah, T.menghadap) : 0;
  let flash = 0, fx = KENTONGAN.x;
  for (const h of ALL_HITS) if (t > h) flash += (h === T.empat + 0.04 ? 1.1 : 0.35) * Math.exp(-(t - h) * 7);
  for (const h of KNOCK4) if (t > h) { flash += 0.25 * Math.exp(-(t - h) * 7); fx = KENTONGAN.x; }
  const fog = night ? 0.85 * remap(t, T.kabut - 0.4, T.kabut + 2.2) * (1 - 0.55 * remap(t, C4, C4 + 2)) : 0;
  return {
    t,
    lampX: clamp(camX, -15, 8.5),
    lampY: 2.4,
    dim,
    fog,
    red,
    spot: [LAMP.bulb[0], LAMP.bulb[1] - 0.25, 1.5, 0.75 * lampOn],
    flash: [fx, KENTONGAN.y, 0.9, flash],
  };
};

// ---------------- sound ----------------
const KNOCK = "single hollow knock on a wooden kentongan slit drum, dry, quiet village at night";
const SOUND: SoundPlan = {
  duration: SECONDS,
  place: "luar",
  music: [{ t: 0, mood: "misteri" }, { t: T.memukul - 0.2, mood: "tegang" }, { t: T.tanah, mood: "misteri" }],
  cues: [
    ...cameraWhooshes(RIG, SECONDS, { g: -8 }),
    { t: T.rule + 0.35, kind: "whoosh", g: -6, dur: 0.8 },
    { t: T.menahan + 0.3, kind: "thump", g: -12 },
    ...[0, 0.55, 1.1].map((d): SoundCue => ({ t: T.jam + d, kind: "tick", g: -8 })),
    { t: T.padam + 0.05, kind: "click", g: -4, f: 700 },
    { t: T.padam + 0.5, kind: "thump", g: -8 },
    { t: T.senter + 0.25, kind: "click", g: -5, f: 1900 },
    { t: T.kabut, kind: "whoosh", dur: 2.2, g: -12 },
    ...T.tokDarto.map((t): SoundCue => ({ t, kind: "impact-soft", g: -1, pan: -0.15, prompt: KNOCK })),
    ...T.tokBalas.map((t): SoundCue => ({ t, kind: "impact-soft", g: -10, pan: 0.85, prompt: KNOCK })),
    ...KNOCK_LAGI.map((t): SoundCue => ({ t, kind: "impact-soft", g: -6, pan: 0.6, prompt: KNOCK })),
    { t: T.lalu, kind: "riser", dur: T.empat - T.lalu, g: -6 },
    ...STRIKES2.slice(0, 3).map((t): SoundCue => ({ t, kind: "impact-soft", g: 1, pan: -0.15, prompt: KNOCK })),
    { t: STRIKES2[3], kind: "impact-hard", g: -2, pan: -0.15, prompt: KNOCK },
    { t: STRIKES2[3] + 0.02, kind: "boom", g: -8 },
    { t: KNOCK4[0] - 1.4, kind: "riser", dur: 1.4, g: -9 },
    ...KNOCK4.map((t): SoundCue => ({ t, kind: "impact-soft", g: -1, pan: 0.25, prompt: KNOCK })),
    { t: T.menoleh + 0.25, kind: "whoosh-fast", g: -7 },
    ...PRINTS.slice(0, -2).map((p): SoundCue => ({ t: p.t, kind: "thump", g: -16, pan: 0.3 })),
    { t: T.menghadap + 0.02, kind: "boom", g: -4 },
    { t: BLACKOUT + 0.1, kind: "whoosh", g: -10, dur: 0.6 },
    { t: END_CARD + 0.2, kind: "impact-soft", g: -8 },
  ],
};

// ---------------- overlay ----------------
const CAPS = S.caps(4, 24);
const KEY = /^(tiga|kali|empat|padam|gelap|kosong|telanjang|jejak|membalas|dekat|belakang|kabut)/i;
const CREAM = "#f6e8cf", AMBER = "#ffb15a";

const Overlay: React.FC<{ t: number }> = ({ t }) => {
  const title = remap(t, 0.25, 0.9) * (1 - remap(t, T.rule - 0.4, T.rule + 0.2));
  const cap = CAPS.find((c) => t >= c.a - 0.05 && t < c.b + 0.15);
  const endK = remap(t, END_CARD, END_CARD + 0.7);
  const capFade = 1 - remap(t, BLACKOUT + 0.1, BLACKOUT + 0.4);
  return (
    <div style={{ position: "absolute", inset: 0, fontFamily: FONT }}>
      {title > 0 ? (
        <div style={{ position: "absolute", top: 210, left: 0, right: 0, textAlign: "center", opacity: ease.type(title), color: CREAM, textShadow: "0 4px 18px rgba(0,0,0,0.85)" }}>
          <div style={{ fontSize: 30, fontWeight: 600, letterSpacing: "0.5em", paddingLeft: "0.5em", color: AMBER }}>CERITA WAYANG</div>
          <div style={{ fontSize: 104, fontWeight: 300, letterSpacing: "0.04em", marginTop: 14, lineHeight: 1 }}>Ronda Terakhir</div>
          <div style={{ fontSize: 30, fontWeight: 500, letterSpacing: "0.32em", paddingLeft: "0.32em", marginTop: 22, opacity: 0.85 }}>BAGIAN 1</div>
        </div>
      ) : null}
      {cap && capFade > 0 ? (
        <div style={{ position: "absolute", top: 1450, left: 70, right: 70, textAlign: "center", opacity: capFade }}>
          <span style={{ fontSize: 60, fontWeight: 600, lineHeight: 1.45, color: CREAM, background: "rgba(14,7,3,0.62)", padding: "6px 22px", borderRadius: 18, boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone", textShadow: "0 2px 8px rgba(0,0,0,0.8)" }}>
            {cap.text.split(" ").map((w, i, arr) => {
              const startI = CAPS_INDEX.get(cap)! + i;
              const on = t >= S.times[startI] - 0.03;
              const key = KEY.test(w);
              return (
                <span key={i} style={{ color: key && on ? AMBER : CREAM, opacity: on ? 1 : 0.42 }}>
                  {w}
                  {i < arr.length - 1 ? " " : ""}
                </span>
              );
            })}
          </span>
        </div>
      ) : null}
      {t > BLACKOUT + 0.3 ? <div style={{ position: "absolute", inset: 0, background: "#000", opacity: remap(t, BLACKOUT + 0.3, END_CARD) }} /> : null}
      {endK > 0 ? (
        <div style={{ position: "absolute", top: 760, left: 0, right: 0, textAlign: "center", color: CREAM, opacity: ease.type(endK) }}>
          <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: "0.55em", paddingLeft: "0.55em", color: AMBER }}>BERSAMBUNG</div>
          <div style={{ fontSize: 74, fontWeight: 300, marginTop: 30 }}>Bagian 2</div>
          <div style={{ fontSize: 96, fontWeight: 500, marginTop: 6 }}>Pos Kosong</div>
        </div>
      ) : null}
    </div>
  );
};
// first script-word index of every caption chunk
const CAPS_INDEX = (() => {
  const m = new Map<(typeof CAPS)[number], number>();
  let i = 0;
  for (const c of CAPS) {
    m.set(c, i);
    i += c.text.split(" ").length;
  }
  return m;
})();

// ---------------- the film ----------------
export const Ronda: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  useSoundPlan(SOUND);
  const t = frame / fps;
  const shot = shotAt(RIG, t, { aperture: 0.0012, maxBlur: t < T.giliran ? 0.006 : 0, exposure: 1 });
  const camX = sample(RIG, t)[0];
  const scr = screenAt(t, camX);
  const d = darto(t);
  const m = mbah(t, d);

  // the gunungan opens the play: planted in the centre, then lifted away by the dalang
  const gk = ease.inOut(remap(t, T.rule - 0.25, T.rule + 0.95));
  const gSway = (1 - gk) * 2.5 * Math.sin(t * 2.4) + gk * 28;
  const gun = { x: mix(0.35, -3.6, gk), y: mix(0, 2.2, gk), o: 1 - remap(t, T.rule + 0.6, T.rule + 0.95) };

  // the torch beam (from the lamp in his back hand)
  const wB = wrist(DARTO, false, d.pose.back);
  const sx = d.pose.x + d.pose.face * (wB.x + 0.1), sy = wB.y + 0.02;
  const bAng = -18 + d.beamTremble * 2.2 * Math.sin(t * 31) + d.beamTremble * 1.3 * Math.sin(t * 17);
  const beamDir = new Vector2(Math.sign(d.pose.face || 1) * Math.cos(bAng * D), Math.sin(bAng * D));
  const beamO = d.senter * Math.abs(d.pose.face) * (1 - ease.inOut(remap(t, BLACKOUT - 0.1, BLACKOUT + 0.45))) * (0.95 + 0.05 * Math.sin(t * 13));

  // sound rings
  const rings: React.ReactNode[] = [];
  const ring = (key: string, x: number, y: number, at: number, size: number, color?: string, gain = 1) =>
    rings.push(<Ring key={key} x={x} y={y} age={t - at} size={size} color={color} gain={gain} />);
  ALL_HITS.forEach((h, i) => ring(`h${i}`, KENTONGAN.x, KENTONGAN.y, h, i === ALL_HITS.length - 1 ? 2.4 : 1.4));
  T.tokBalas.forEach((h, i) => ring(`b${i}`, GAPURA_X, 1.0, h, 1.3, "#d8c4b0", 0.9));
  KNOCK_LAGI.forEach((h, i) => ring(`l${i}`, 5.4, 1.35, h, 1.3, "#d9b9a0", 0.8));
  KNOCK4.forEach((h, i) => ring(`k${i}`, DX + 1.0 + (3 - i) * 0.12, 1.45, h, 1.6, "#ffcfb0", 1));
  if (t > T.panggil && t < T.hening + 1) [0, 0.45, 0.9].forEach((dd, i) => ring(`c${i}`, DX - 0.4, 1.78, T.panggil + 0.2 + dd, 0.8, "#e8d8c0", 0.55));

  // the shadow behind him
  const gIn = remap(t, T.belakang - 0.35, T.belakang + 1.0);
  const gOut = remap(t, T.menoleh + 0.08, T.menoleh + 0.32);
  const ghostO = 0.82 * ease.inOut(gIn) * (1 - gOut);
  const ghostS = mix(1.45, 1.05, ease.out(gIn));

  // light leaking through the footprints: the screen colour at the ground
  const pk = Math.min(1, scr.dim / 0.42);
  const printColor = `rgb(${Math.round(235 * pk)},${Math.round(125 * pk * (1 - scr.red * 0.4))},${Math.round(55 * pk)})`;

  const wide = t < T.giliran + 0.5;
  return (
    <Stage3D background="#050302" overlay={() => <Overlay t={t} />}>
      <color attach="background" args={["#030201"]} />
      <Screen s={scr} />
      <Frame />
      {wide ? <Audience /> : null}
      <Ground />

      {/* village */}
      <YudiHouse t={t} shiver={1} />
      <MbahHouse />
      <StreetLamp />
      <PosRonda swing={kentonganSwing(t)} clockMin={mix(0, 4, remap(t, T.jam - 0.1, T.jam + 1.4))} />
      <Bamboo t={t} />
      <Cricket t={t} sing={1 - remap(t, T.berhenti + 0.1, T.berhenti + 0.35)} />
      <Gapura />

      {/* the gunungan */}
      {gun.o > 0 ? (
        <Solid id="gunungan" kind="prop" position={[gun.x, gun.y, 0.13]} rotation={[0, 0, gSway * D]}>
          <mesh geometry={GUNUNGAN} material={LEATHER} scale={[1.25, 1.25, 1]} />
          <mesh position={[0, -0.5, -0.01]} material={LEATHER}>
            <boxGeometry args={[0.03, 1.0, 0.008]} />
          </mesh>
        </Solid>
      ) : null}

      {/* the puppets */}
      <Puppet
        id="darto"
        rig={DARTO}
        pose={d.pose}
        z={0.075}
        touch={["mbah"]}
        frontHold={d.stick ? <mesh geometry={STICK} material={LEATHER} rotation={[0, 0, STICK_ROT]} position={[0.02, 0, 0.004]} /> : null}
        backHold={<mesh geometry={SENTER} material={LEATHER} rotation={[0, 0, -100 * D]} position={[0.02, 0.0, 0.004]} />}
      />
      <Puppet id="mbah" rig={MBAH} pose={m} z={0.055} touch={["darto"]} backHold={<mesh geometry={CANE} material={LEATHER} position={[0, -1.0, 0.004]} rotation={[0, 0, 0]} />} />

      {/* light */}
      <Halo x={LAMP.bulb[0]} y={LAMP.bulb[1] - 0.1} o={scr.spot[3] * 0.9} size={0.9} />
      <Beam x={sx} y={sy} ang={Math.atan2(beamDir.y, beamDir.x)} o={beamO} len={3.4} />
      {rings}
      <Mist x={CRICKET.x - 0.6} y={1.2} w={9} h={3.2} o={0.55 * scr.fog * scr.dim} t={t} />
      <Mist x={DX + 1} y={0.9} w={8} h={2.4} o={0.3 * scr.fog * scr.dim * remap(t, C4, C4 + 1)} t={t + 40} z={0.17} />
      <Ghost x={DX + 1.05} o={ghostO} s={ghostS} />
      {PRINTS.map((p, i) => (
        <Footprint key={i} x={p.x} y={p.y} dirX={-1} left={p.left} o={ease.out(remap(t, p.t, p.t + 0.22)) * (1 - remap(t, BLACKOUT, BLACKOUT + 0.5))} color={printColor} />
      ))}

      <CameraRig shot={shot} near={0.3} far={200} />
      <Post shot={shot} frame={frame} ao={false} />
    </Stage3D>
  );
};
