import React from 'react';
import {useFrame} from '../shared';
import {
  Bloom, Cam, Grain, inkAt, Layer, Mist, Motes, PLT, Pool, proj, Pt, scaleAt, Screen, Stage, Tone, Vignette, WallShadow,
} from './kit';
import {Bamboo, CapingWall, Floor, FloorSlats, Grass, Horizon, KampungRow, Palm, Randu, River, StiltHouse, Tampah, Window} from './props';

// PELITA sets — whole places as layered, camera-ready backdrops. World origin (0, 0) = frame centre at cam {0, 0, 1};
// the ground/floor line sits just above the caption band (portrait y ≈ 300–340, landscape y ≈ 230–260).
// Each set renders: Screen (the lit backdrop, glow centre projected from the set's light) → far layers → `back` →
// the cast (`children`, main plane p = 1, with wall shadows where the set has a wall) → `fg` (p ≈ 1.25) →
// Bloom → Vignette + caption band → Grain. Pass `cam` from camKeys(); everything else has defaults per format.

/** Ground/floor line in world y for the current format (keeps the floor just above the caption band). */
export const groundY = (wide: boolean) => (wide ? 200 : 320);

// ---------------------------------------------------------------------------------------------------------------------
/**
 * Exterior: a kampung by a river at night under a warm hazy sky glow. A stilt house (lit windows), palms, banana,
 * a far kampung whose lights can go out (`lightsOut` 0..1), far hills, river reflections, drifting mist.
 * `power` dims the sky (listrik padam: lower it). `house` false hides the house (use your own).
 */
export const KampungNight: React.FC<{
  t: number; cam: Cam; power?: number; lightsOut?: number; houseLit?: number; doorLit?: number; house?: boolean; houseX?: number; tone?: Tone;
  river?: boolean; mist?: number; children?: React.ReactNode; back?: React.ReactNode; fg?: React.ReactNode; skyAt?: Pt; seed?: number;
}> = ({t, cam, power = 1, lightsOut = 0, houseLit = 1, doorLit = 0, house = true, houseX, tone = 'amber', river = true, mist = 1, children, back, fg, skyAt, seed = 1}) => {
  const fr = useFrame();
  const g = groundY(fr.wide);
  const sky: Pt = skyAt ?? [fr.pick(40, 120), fr.pick(-260, -150)];
  const L = proj(cam, 0.3, fr.W, fr.H, sky);
  const hx = houseX ?? fr.pick(70, 260);
  const X = fr.wide ? 1500 : 1100;
  return (
    <>
      <Screen t={t} light={L} r={fr.pick(1250, 1150) * scaleAt(cam, 0.3)} power={power} tone={tone} seed={seed} flicker={0.35} />
      <Mist t={t} q={mist * power} bands={fr.wide ? [{y: 0.6, h: 0.12, a: 0.3, speed: 8}, {y: 0.7, h: 0.08, a: 0.22, speed: -5}] : undefined} />
      <Stage>
        <Layer cam={cam} p={0.3} color={inkAt(0.9, tone)}>
          <Horizon x0={-X * 1.4} x1={X * 1.4} y={g - 70} amp={fr.pick(50, 40)} seed={seed + 3} />
        </Layer>
        <Layer cam={cam} p={0.45} color={inkAt(0.72, tone)}>
          <KampungRow x0={-X * 1.2} x1={X * 1.2} y={g - 46} n={fr.wide ? 14 : 10} t={t} out={lightsOut} seed={seed + 5} scale={0.85} />
          <Palm x={-X * 0.75} y={g - 40} h={330} bend={30} t={t} seed={seed + 7} />
          <Palm x={X * 0.62} y={g - 40} h={300} bend={-26} t={t} seed={seed + 8} />
        </Layer>
        <Layer cam={cam} p={0.7} color={inkAt(0.42, tone)}>
          <Bamboo x={-X * 0.52} y={g - 14} h={520} t={t} n={5} seed={seed + 2} />
          <Randu x={X * 0.42} y={g - 12} h={620} t={t} seed={seed + 4} tiers={4} />
        </Layer>
        {river && (
          <Layer cam={cam} p={0.9}>
            <River x0={-X * 1.5} x1={X * 1.5} y={g - 12} h={fr.pick(70, 60)} t={t} lx={L[0] - fr.W / 2} q={power} seed={seed} />
          </Layer>
        )}
        {back}
        <Layer cam={cam} p={1}>
          {house && <StiltHouse x={hx} y={g + 2} t={t} lit={houseLit} doorLit={doorLit} s={fr.pick(0.86, 0.82)} />}
          <Bamboo x={hx - fr.pick(360, 420)} y={g + 6} h={430} n={5} t={t} seed={seed + 9} />
          <Grass x0={-X * 1.6} x1={X * 1.6} y={g + 4} seed={seed + 11} t={t} />
          {children}
        </Layer>
        <Layer cam={cam} p={1.25}>
          <Palm x={fr.pick(-470, -820)} y={g + 70} h={fr.pick(900, 760)} bend={fr.pick(120, 110)} t={t} seed={seed + 12} />
          {fg}
        </Layer>
      </Stage>
      <Vignette />
      <Grain t={t} />
    </>
  );
};

// ---------------------------------------------------------------------------------------------------------------------
/**
 * Interior of a wooden house lit by ONE lamp: the wall is the screen, the glow centred on the flame. `lamp` = world
 * point of the flame (the episode draws the Pelita/Candle itself in `children` so it can be animated). `cast(c)`
 * renders the people/props that throw shadows: drawn once as wall shadows (scaled k about the flame) and once in ink.
 * Wall dressing: a barred window, a tampah, a caping on a nail (toggle with `dress`). `power` dims the lamp (0 = dark room).
 */
export const Room: React.FC<{
  t: number; cam: Cam; lamp: Pt; power?: number; k?: number; kx?: number; flickerAmt?: number; still?: number; tone?: Tone; cast?: (c: string) => React.ReactNode;
  children?: React.ReactNode; back?: React.ReactNode; fg?: React.ReactNode; dress?: boolean; window?: 'moon' | 'dark' | 'warm'; floorY?: number; shadowOpacity?: number; uid?: string; motes?: boolean; r?: number;
}> = ({
  t, cam, lamp, power = 1, k = 2.1, kx, flickerAmt = 1, still = 0, tone = 'amber', cast, children, back, fg, dress = true, window = 'dark', floorY, shadowOpacity = 0.8, uid = 'room', motes = true, r,
}) => {
  const fr = useFrame();
  const fy = floorY ?? groundY(fr.wide) + 10;
  const L = proj(cam, 1, fr.W, fr.H, lamp);
  const fl = flickerAmt * (1 - still);
  const X = fr.wide ? 1500 : 1000;
  // wall shadows breathe with the flame: scale + a sideways swing amplified by the distance to the wall
  const f = Math.sin(t * 2 * Math.PI * 3.1 + 1) * fl * 0.6 + Math.sin(t * 2 * Math.PI * 1.7) * fl * 0.4;
  const kk = k * (1 + 0.018 * f);
  const lampS: Pt = [lamp[0] + f * 2.2, lamp[1]];
  return (
    <>
      <Screen t={t} light={[L[0], L[1] - 60 * scaleAt(cam, 1)]} r={(r ?? fr.pick(1150, 1050)) * scaleAt(cam, 1)} power={power} tone={tone} seed={3} flicker={fl} ambient={0.3} stretch={1.25} />
      <Stage>
        <Layer cam={cam} p={0.96} color={inkAt(0.12, tone)}>
          {dress && (
            <>
              <Window x={fr.pick(-400, -760)} y={fr.pick(-560, -430)} w={fr.pick(170, 210)} h={fr.pick(210, 240)} outside={window} t={t} />
              <Tampah x={fr.pick(340, 640)} y={fr.pick(-520, -300)} r={fr.pick(86, 90)} />
              <CapingWall x={fr.pick(150, 270)} y={fr.pick(-520, -400)} r={fr.pick(88, 96)} />
            </>
          )}
          {back}
        </Layer>
        <Layer cam={cam} p={1}>
          {cast && <WallShadow uid={uid} light={lampS} k={kk} kx={(kx ?? k * 0.72) * (kk / k)} clipY={fy - 2} opacity={shadowOpacity * Math.min(1, power + 0.1)}>{cast('currentColor')}</WallShadow>}
          <Floor x0={-X * 2} x1={X * 2} y={fy} />
          <Pool x={lamp[0]} y={fy + 26} rx={fr.pick(520, 640)} ry={70} q={0.55 * power} />
          {cast?.(PLT.ink)}
          {children}
          {motes && <Motes t={t} box={[lamp[0] - 500, lamp[1] - 700, lamp[0] + 500, lamp[1] + 40]} light={lamp} reach={520} n={22} still={still} />}
        </Layer>
        {fg && <Layer cam={cam} p={1.25}>{fg}</Layer>}
      </Stage>
      <Bloom at={L} r={fr.pick(300, 280) * scaleAt(cam, 1)} power={0.35 * power} />
      <Vignette />
      <Grain t={t} />
    </>
  );
};

// ---------------------------------------------------------------------------------------------------------------------
/**
 * Under the house (kolong): stilts, beams and floor planks overhead whose gaps leak the lamp light from inside
 * (`slat` 0..1, warm), the dark ground, and the night beyond between the posts. `children` walk between the posts.
 */
export const Kolong: React.FC<{t: number; cam: Cam; slat?: number; power?: number; tone?: Tone; children?: React.ReactNode; fg?: React.ReactNode; passX?: number}> = ({
  t, cam, slat = 1, power = 0.75, tone = 'dusk', children, fg, passX = -1e9,
}) => {
  const fr = useFrame();
  const g = groundY(fr.wide) - 10;
  const top = fr.pick(-330, -200);
  const X = fr.wide ? 1500 : 1000;
  const L = proj(cam, 0.4, fr.W, fr.H, [0, g - 120]);
  const posts = fr.wide ? [-900, -560, -210, 150, 500, 860] : [-620, -330, -40, 250, 540];
  return (
    <>
      <Screen t={t} light={L} r={fr.pick(900, 950) * scaleAt(cam, 0.4)} power={power} tone={tone} seed={6} flicker={0.4} ambient={0.25} stretch={1.6} />
      <Stage>
        <Layer cam={cam} p={0.4} color={inkAt(0.8, tone)}>
          <Horizon x0={-X * 1.2} x1={X * 1.2} y={g - 40} amp={30} seed={4} />
          <Palm x={-X * 0.3} y={g - 30} h={280} bend={20} t={t} seed={3} />
          <Palm x={X * 0.38} y={g - 30} h={240} bend={-20} t={t} seed={5} />
        </Layer>
        <Layer cam={cam} p={0.75} color={inkAt(0.35, tone)}>
          <Grass x0={-X * 1.3} x1={X * 1.3} y={g - 14} seed={9} t={t} tall={0.6} />
        </Layer>
        <Layer cam={cam} p={1}>
          {children}
          <Grass x0={-X * 1.6} x1={X * 1.6} y={g} seed={7} t={t} />
          {posts.map((px, i) => <rect key={i} x={px - 22} y={top} width={44} height={g - top + 8} fill={PLT.ink} />)}
          {posts.slice(0, -1).map((px, i) => (
            <path key={`b${i}`} d={`M ${px + 18} ${g - 20} L ${posts[i + 1] - 18} ${top + 120} L ${posts[i + 1] - 18} ${top + 140} L ${px + 18} ${g}`} fill={PLT.ink} opacity={i % 2 ? 1 : 0} />
          ))}
          <FloorSlats x={-X * 1.6} y={top - 300} w={X * 3.2} h={300} n={6} glow={slat} cool={false} t={t} passX={passX} />
          <rect x={-X * 1.6} y={top - 10} width={X * 3.2} height={40} fill={PLT.ink} />
        </Layer>
        {fg && <Layer cam={cam} p={1.3}>{fg}</Layer>}
      </Stage>
      <Vignette />
      <Grain t={t} />
    </>
  );
};

// ---------------------------------------------------------------------------------------------------------------------
/** Under randu trees on a dirt path at night (for a floating fire / a walker with a long shadow). `light` = world point. */
export const RanduPath: React.FC<{t: number; cam: Cam; light: Pt; power?: number; tone?: Tone; children?: React.ReactNode; back?: React.ReactNode; fg?: React.ReactNode; lit?: number}> = ({
  t, cam, light, power = 1, tone = 'amber', children, back, fg, lit = 1,
}) => {
  const fr = useFrame();
  const g = pathY(fr.wide);
  const X = fr.wide ? 1500 : 1000;
  const L = proj(cam, 0.85, fr.W, fr.H, light);
  return (
    <>
      <Screen t={t} light={L} r={fr.pick(1000, 900) * scaleAt(cam, 0.85)} power={power} tone={tone} seed={8} ambient={0.4} />
      <Mist t={t} q={0.8} bands={fr.wide ? undefined : [{y: 0.5, h: 0.1, a: 0.32, speed: 9}, {y: 0.58, h: 0.07, a: 0.26, speed: -6}]} />
      <Stage>
        <Layer cam={cam} p={0.35} color={inkAt(0.85, tone)}>
          <Horizon x0={-X * 1.3} x1={X * 1.3} y={g - 60} amp={36} seed={12} />
          <Randu x={-X * 0.62} y={g - 50} h={430} t={t} seed={21} tiers={4} />
          <Randu x={X * 0.82} y={g - 50} h={400} t={t} seed={23} tiers={4} />
        </Layer>
        <Layer cam={cam} p={0.62} color={inkAt(0.5, tone)}>
          {back}
          <Randu x={-X * 0.12} y={g - 24} h={fr.pick(640, 600)} t={t} seed={24} tiers={5} />
        </Layer>
        <Layer cam={cam} p={1}>
          {/* the path catches the light: a lit ground plane falling off with distance */}
          <rect x={-X * 2} y={g} width={X * 4} height={1400} fill="#120703" />
          <Pool x={light[0] * 0.8} y={g + 60} rx={fr.pick(700, 900)} ry={fr.pick(190, 150)} q={0.85 * lit * Math.min(1, power)} />
          <Grass x0={-X * 2} x1={X * 2} y={g + 4} depth={8} seed={15} t={t} tall={0.5} />
          <Randu x={fr.pick(-440, -780)} y={g + 260} h={fr.pick(1300, 1050)} t={t} seed={26} tiers={6} />
          <Randu x={fr.pick(470, 840)} y={g + 260} h={fr.pick(1180, 1000)} t={t} seed={27} tiers={6} />
          <Grass x0={-X * 2} x1={X * 2} y={g + 250} seed={14} t={t} />
          {children}
        </Layer>
        {fg && <Layer cam={cam} p={1.25}>{fg}</Layer>}
      </Stage>
      <Bloom at={L} r={fr.pick(260, 240) * scaleAt(cam, 0.85)} power={0.45 * power} />
      <Vignette />
      <Grain t={t} />
    </>
  );
};
/** Path (ground) line of RanduPath: higher than the room floor so the lit ground and long shadows sit above the captions. */
export const pathY = (wide: boolean) => (wide ? 120 : 110);

/**
 * Cut-away of a stilt house ("rumah panggung belah"): the lamp-lit room ABOVE the floor, the dark kolong BELOW it,
 * lamp light leaking down through the plank gaps as thin warm rays onto the ground. `children` = the room (stand on
 * y = floor top), `under` = what moves in the kolong (stands on the ground). Floor top y ≈ 0 world, ground = groundY.
 */
export const Section: React.FC<{t: number; cam: Cam; lamp: Pt; power?: number; children?: React.ReactNode; under?: React.ReactNode; gaps?: number[]; tone?: Tone}> = ({
  t, cam, lamp, power = 0.9, children, under, gaps, tone = 'amber',
}) => {
  const fr = useFrame();
  const g = groundY(fr.wide);
  const X = fr.wide ? 1500 : 1000;
  const fTop = 0, fBot = 46;
  const L = proj(cam, 1, fr.W, fr.H, lamp);
  const U = proj(cam, 0.5, fr.W, fr.H, [0, g - 40]);
  const gx = gaps ?? (fr.wide ? [-760, -520, -300, -90, 120, 330, 560, 800] : [-430, -260, -90, 80, 250, 420]);
  const posts = fr.wide ? [-860, -430, 0, 430, 860] : [-470, -160, 160, 470];
  const f = Math.sin(t * 2 * Math.PI * 2.3) * 0.08 + Math.sin(t * 2 * Math.PI * 5.1) * 0.05;
  return (
    <>
      <Screen t={t} light={L} r={fr.pick(720, 760) * scaleAt(cam, 1)} power={power} tone={tone} seed={9} ambient={0.18}
        second={{at: U, r: fr.pick(700, 900) * scaleAt(cam, 0.5), power: 0.42, tone: 'dusk'}} />
      <Stage>
        <Layer cam={cam} p={0.5} color={inkAt(0.75, tone)}>
          <Horizon x0={-X * 1.3} x1={X * 1.3} y={g - 30} amp={26} seed={6} />
          <Palm x={-X * 0.3} y={g - 20} h={190} bend={14} t={t} seed={8} />
          <Bamboo x={X * 0.35} y={g - 20} h={220} n={4} t={t} seed={9} />
        </Layer>
        <Layer cam={cam} p={1}>
          <rect x={-X * 2} y={fBot} width={X * 4} height={g - fBot} fill="#000" opacity={0.42} />
          {gx.map((x, i) => (
            <path key={i} d={`M ${x - 2.5} ${fBot} L ${x + 2.5} ${fBot} L ${x + 26 + (x - lamp[0]) * 0.18} ${g} L ${x - 26 + (x - lamp[0]) * 0.18} ${g} Z`} fill="url(#plt-beam)" opacity={(0.55 + f) * power} />
          ))}
          {under}
          {posts.map((px, i) => <rect key={i} x={px - 18} y={fBot} width={36} height={g - fBot + 6} fill={PLT.ink} />)}
          <Grass x0={-X * 2} x1={X * 2} y={g} seed={13} t={t} />
          <rect x={-X * 2} y={fTop} width={X * 4} height={fBot - fTop} fill={PLT.ink} />
          {gx.map((x, i) => <rect key={`s${i}`} x={x - 2.5} y={fTop} width={5} height={fBot - fTop} fill="#FFD48A" opacity={(0.75 + f) * power} />)}
          {children}
        </Layer>
      </Stage>
      <Bloom at={L} r={fr.pick(260, 240) * scaleAt(cam, 1)} power={0.3 * power} />
      <Vignette />
      <Grain t={t} />
    </>
  );
};

/** Close-up backdrop: just the lit screen + vignette + grain around `light` (screen px) for hands, faces, flames. */
export const CloseUp: React.FC<{t: number; light: Pt; r?: number; power?: number; tone?: Tone; flicker?: number; children?: React.ReactNode; bloom?: number; seed?: number}> = ({
  t, light, r, power = 1, tone = 'amber', flicker = 1, children, bloom = 0.35, seed = 2,
}) => {
  const fr = useFrame();
  return (
    <>
      <Screen t={t} light={light} r={r ?? fr.pick(950, 900)} power={power} tone={tone} flicker={flicker} seed={seed} ambient={0.3} />
      <Stage>{children}</Stage>
      <Bloom at={light} r={fr.pick(260, 240)} power={bloom * power} />
      <Vignette />
      <Grain t={t} />
    </>
  );
};
