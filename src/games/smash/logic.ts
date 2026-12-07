/**
 * The Smash fight (M5, Nathan's hobby: he mains Inkling, the purple girl): you against
 * her on the mountain shelf's arena. Smash rules, not health bars: hits raise the damage %,
 * and the higher it is the farther a hit launches you. Off the cliff edge and down, you
 * lose a stock; three stocks each.
 *
 * - You: the shared fight moves (games/fight): tap F for the jab-cross-hook combo, hold it
 *   to charge the haymaker (the smash attack), Q rolls (her hits pass through), right click
 *   or V shields (her hits cost guard instead of %).
 * - Her: keeps her distance and sprays ink shots; up close she winds up a roller dash (read
 *   the windup: roll through it or shield it); knocked off, she jumps back toward the stage once.
 *
 * Your body is the real walker (physics), so the rules hand the view your knockback to
 * apply; hers is simulated here. Pure (9A): no three.js, no React.
 */

import { FISTS } from "../fight/kits";
import { chargeScale, fighter, inReach, receive, step as stepFighter, striking, type Fighter, type Move } from "../fight/fighter";

export type Vec3 = [number, number, number];
export type Ground = "floor" | "wall" | "drop";
export type Env = { ground: (x: number, z: number) => Ground; floorY: number; respawn: Vec3 };
export type FoeState = "idle" | "move" | "shoot" | "windup" | "dash" | "hitstun" | "ko";
export type Foe = {
  p: Vec3;
  v: Vec3;
  pct: number;
  stocks: number;
  state: FoeState;
  /** Seconds in the current state. */
  t: number;
  /** Unit vector she faces (x, z). */
  facing: [number, number];
  /** She can jump back once while off the stage. */
  recovery: boolean;
  invulnerable: number;
  shotIn: number;
  dashIn: number;
  /** Side she strafes to (+1/-1). */
  strafe: number;
  /** This dash already met you (it hit, or you shielded or rolled through it). */
  dashSpent: boolean;
};
export type Ink = { p: Vec3; v: Vec3; ttl: number; passed?: boolean };
export type Splat = { x: number; z: number; age: number };
export type Phase = "intro" | "fight" | "won" | "lost" | "gave-up";
export type Fight = {
  phase: Phase;
  t: number;
  you: { pct: number; stocks: number; invulnerable: number };
  foe: Foe;
  ink: Ink[];
  splats: Splat[];
  /** Your moves (games/fight): attacks, rolls, shield, flinches. */
  me: Fighter;
  /** A launch for the view to apply to your body (consumed each frame). */
  launch: Vec3 | null;
  seed: number;
};
export type Input = {
  you: Vec3;
  facing: [number, number];
  /** F / click held. */
  attack: boolean;
  /** Shield held (right click, V). */
  block?: boolean;
  /** Roll pressed this frame (Q), toward `dir` (world x, z; none: back). */
  dodge?: boolean;
  dir?: [number, number];
  /** You've fallen past the edge (the view knows your body). */
  fell: boolean;
  away: boolean;
};
export type Event = "go" | "jab" | "smash" | "hit" | "hurt" | "dodge" | "shielded" | "shield-break" | "foe-ko" | "you-ko" | "won" | "lost" | "gave-up";

export const STOCKS = 3;
export const INTRO = 3;
export const GRAVITY = 20;
const FOE_SPEED = 4.2;
const FOE_KEEP = 6; // the distance she likes
const INK_SPEED = 16;
const INK_DAMAGE = 2;
const DASH = { windup: 0.45, time: 0.28, speed: 13, damage: 9, base: 5, growth: 0.07, reach: 1.3 } as const;
/** Her hits, as fight moves (so your roll and shield answer them like any hit). */
const DASH_HIT: Move = { id: "roller", clip: "", startup: 0, active: 0, recovery: 0, reach: DASH.reach, arc: Math.PI, damage: DASH.damage, knockback: DASH.base, hitstun: 0.5, heavy: true };
const INK_HIT: Move = { id: "ink", clip: "", startup: 0, active: 0, recovery: 0, reach: 0.6, arc: Math.PI, damage: INK_DAMAGE, knockback: 1.5, hitstun: 0.2 };
/** How much a launch grows with %: Smash's rule (knockback × (1 + % × LAUNCH_GROWTH)). */
export const LAUNCH_GROWTH = 0.016;
export const smashLaunch = (knockback: number, pct: number) => knockback * (1 + pct * LAUNCH_GROWTH);
const HITSTUN = 0.35;
const KO_BELOW = 6; // meters under the shelf
const RESPAWN = 1.2;
/** She can only jump back once she's drifting outward slower than this (m/s). */
const RECOVER_BELOW = 5;

const rand = (f: Fight) => (f.seed = (f.seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

export function start(foeAt: Vec3, seed = 3): Fight {
  return {
    phase: "intro",
    t: 0,
    you: { pct: 0, stocks: STOCKS, invulnerable: 0 },
    foe: { p: [...foeAt], v: [0, 0, 0], pct: 0, stocks: STOCKS, state: "idle", t: 0, facing: [0, 1], recovery: true, invulnerable: 0, shotIn: 1.2, dashIn: 2.5, strafe: 1, dashSpent: false },
    ink: [],
    splats: [],
    me: fighter(FISTS),
    launch: null,
    seed,
  };
}

/** Knockback speed for a hit at `pct` (after the hit's damage): Smash's grows with damage. */
export const knockback = (base: number, growth: number, pct: number, scale = 1) => (base + pct * growth) * scale;

/** Launches the foe: along `dir`, rising, into hitstun. */
function launchFoe(foe: Foe, dir: [number, number], speed: number) {
  foe.v = [dir[0] * speed, 4 + speed * 0.45, dir[1] * speed];
  foe.state = "hitstun";
  foe.t = 0;
}

export function step(f: Fight, dt: number, input: Input, env: Env): Event[] {
  const events: Event[] = [];
  f.launch = null;
  for (const s of f.splats) s.age += dt;
  if (f.phase === "won" || f.phase === "lost" || f.phase === "gave-up") return events;
  if (input.away) {
    f.phase = "gave-up";
    return ["gave-up"];
  }
  f.t += dt;
  if (f.phase === "intro") {
    if (f.t >= INTRO) {
      Object.assign(f, { phase: "fight", t: 0 });
      events.push("go");
    }
    return events;
  }
  const foe = f.foe;
  f.you.invulnerable = Math.max(0, f.you.invulnerable - dt);
  foe.invulnerable = Math.max(0, foe.invulnerable - dt);

  // --- You: the shared fight moves. Your body is the walker; the view applies `motion`.
  const me = f.me;
  me.pos = [input.you[0], input.you[2]];
  me.facing = input.facing;
  for (const e of stepFighter(me, dt, { attack: input.attack, block: Boolean(input.block), dodge: Boolean(input.dodge), dir: input.dir ?? [0, 0] })) {
    if (e === "swing") events.push(me.state.kind === "attack" && me.state.move === FISTS.heavy ? "smash" : "jab");
    else if (e === "dodge") events.push("dodge");
    else if (e === "guard-break") events.push("shield-break");
  }
  const strike = striking(me);
  if (strike && foe.state !== "ko" && foe.invulnerable === 0 && inReach(me, strike.move, [foe.p[0], foe.p[2]]) && Math.abs(foe.p[1] - input.you[1]) < 1.6) {
    if (me.state.kind === "attack") me.state.hit = true;
    const scale = chargeScale(strike.move, strike.charge);
    foe.pct += strike.move.damage * scale;
    const [dx, dz] = [foe.p[0] - input.you[0], foe.p[2] - input.you[2]];
    const d = Math.hypot(dx, dz);
    const dir: [number, number] = d < 1e-6 ? input.facing : [dx / d, dz / d];
    launchFoe(foe, dir, smashLaunch(strike.move.knockback * scale, foe.pct));
    foe.recovery = true;
    events.push("hit");
  }

  // --- Her.
  foe.t += dt;
  const toYou: [number, number] = [input.you[0] - foe.p[0], input.you[2] - foe.p[2]];
  const dist = Math.hypot(...toYou) || 1;
  const dirYou: [number, number] = [toYou[0] / dist, toYou[1] / dist];
  const grounded = foe.p[1] <= env.floorY + 1e-3 && env.ground(foe.p[0], foe.p[2]) === "floor";

  if (foe.state === "ko") {
    if (foe.t >= RESPAWN) Object.assign(foe, { state: "idle", t: 0, p: [...env.respawn], v: [0, 0, 0], pct: 0, invulnerable: 1.5, recovery: true });
  } else if (foe.state === "hitstun" || !grounded) {
    // Flying (or falling): gravity, a little air drag; she tries one jump back when she can.
    foe.v[1] -= GRAVITY * dt;
    foe.v[0] *= 1 - 0.6 * dt;
    foe.v[2] *= 1 - 0.6 * dt;
    if (foe.state === "hitstun" && foe.t > HITSTUN) foe.state = "move";
    const offStage = env.ground(foe.p[0], foe.p[2]) === "drop";
    const [mx, mz] = [env.respawn[0] - foe.p[0], env.respawn[2] - foe.p[2]];
    const md = Math.hypot(mx, mz) || 1;
    // Still flying outward fast (a hard hit): too late to recover.
    const outward = -(foe.v[0] * mx + foe.v[2] * mz) / md;
    if (foe.state !== "hitstun" && offStage && foe.recovery && foe.p[1] > env.floorY - 3 && outward < RECOVER_BELOW) {
      // Recovery: a jump back toward the middle.
      foe.v = [(mx / md) * 7, 9, (mz / md) * 7];
      foe.recovery = false;
    }
  } else {
    foe.v = [0, 0, 0];
    foe.facing = dirYou;
    foe.shotIn -= dt;
    foe.dashIn -= dt;
    if (foe.state === "windup") {
      if (foe.t >= DASH.windup) Object.assign(foe, { state: "dash", t: 0 });
    } else if (foe.state === "dash") {
      foe.v = [foe.facing[0] * DASH.speed, 0, foe.facing[1] * DASH.speed];
      if (dist < DASH.reach && f.you.invulnerable === 0 && !foe.dashSpent) {
        const r = receive(me, [foe.p[0], foe.p[2]], DASH_HIT);
        if (r.result === "hit") {
          f.you.pct += DASH.damage;
          const k = knockback(DASH.base, DASH.growth, f.you.pct);
          f.launch = [foe.facing[0] * k, 4 + k * 0.4, foe.facing[1] * k];
          f.you.invulnerable = 0.8;
          events.push("hurt");
          Object.assign(foe, { state: "move", t: 0, dashIn: 2.5 + rand(f) * 2 });
        } else if (r.result === "blocked") {
          // Shielded: she bounces off, open for a moment (punish her).
          f.launch = [foe.facing[0] * 2, 0.5, foe.facing[1] * 2];
          events.push(me.state.kind === "broken" ? "shield-break" : "shielded");
          launchFoe(foe, [-foe.facing[0], -foe.facing[1]], 2.5);
          foe.t = -0.25; // a longer stagger than a hit's
        }
        // Rolled through: the dash carries on past you.
        foe.dashSpent = true;
      } else if (foe.t >= DASH.time) Object.assign(foe, { state: "move", t: 0, dashIn: 2 + rand(f) * 2 });
    } else {
      // Close: wind up the roller dash. Mid range: ink shots. Otherwise, keep her distance, strafing.
      if (dist < 3.2 && foe.dashIn <= 0) Object.assign(foe, { state: "windup", t: 0, dashSpent: false });
      else {
        if (dist < 11 && foe.shotIn <= 0) {
          const spread = (rand(f) - 0.5) * 0.15;
          const [c, s] = [Math.cos(spread), Math.sin(spread)];
          const d: [number, number] = [dirYou[0] * c - dirYou[1] * s, dirYou[0] * s + dirYou[1] * c];
          f.ink.push({ p: [foe.p[0] + d[0] * 0.5, foe.p[1] + 1, foe.p[2] + d[1] * 0.5], v: [d[0] * INK_SPEED, 2.5, d[1] * INK_SPEED], ttl: 1.2 });
          foe.shotIn = foe.state === "shoot" ? 0.35 : 1 + rand(f) * 0.8;
          foe.state = foe.state === "shoot" && rand(f) < 0.5 ? "move" : "shoot";
        }
        const toward = dist > FOE_KEEP + 1 ? 1 : dist < FOE_KEEP - 1.5 ? -1 : 0;
        if (rand(f) < dt * 0.4) foe.strafe = -foe.strafe;
        const side: [number, number] = [-dirYou[1] * foe.strafe, dirYou[0] * foe.strafe];
        const mv: [number, number] = [dirYou[0] * toward + side[0] * 0.6, dirYou[1] * toward + side[1] * 0.6];
        const n = Math.hypot(...mv) || 1;
        foe.v = [(mv[0] / n) * FOE_SPEED, 0, (mv[1] / n) * FOE_SPEED];
      }
    }
    // She won't walk off the edge (or into the mountain) on her own.
    const next: Vec3 = [foe.p[0] + foe.v[0] * dt * 3, foe.p[1], foe.p[2] + foe.v[2] * dt * 3];
    if (foe.state !== "dash" && env.ground(next[0], next[2]) !== "floor") foe.v = [0, 0, 0];
  }
  if (foe.state !== "ko") {
    const np: Vec3 = [foe.p[0] + foe.v[0] * dt, foe.p[1] + foe.v[1] * dt, foe.p[2] + foe.v[2] * dt];
    const g = env.ground(np[0], np[2]);
    if (g === "wall" && np[1] <= env.floorY + 3) {
      // The mountain (or the arena's sides): she bounces off.
      foe.v = [-foe.v[0] * 0.4, foe.v[1], -foe.v[2] * 0.4];
    } else {
      foe.p = np;
      if (g === "floor" && foe.p[1] < env.floorY && foe.p[1] > env.floorY - 1.5) {
        foe.p[1] = env.floorY;
        foe.v[1] = 0;
        if (foe.state === "hitstun") foe.v = [foe.v[0] * 0.3, 0, foe.v[2] * 0.3];
      }
    }
    if (foe.p[1] < env.floorY - KO_BELOW) {
      foe.stocks -= 1;
      Object.assign(foe, { state: "ko", t: 0, v: [0, 0, 0] });
      events.push("foe-ko");
    }
  }

  // --- Her ink.
  for (const ink of f.ink) {
    ink.ttl -= dt;
    ink.v[1] -= GRAVITY * 0.35 * dt;
    ink.p = [ink.p[0] + ink.v[0] * dt, ink.p[1] + ink.v[1] * dt, ink.p[2] + ink.v[2] * dt];
    if (flat(ink.p, input.you) < 0.6 && Math.abs(ink.p[1] - (input.you[1] + 0.3)) < 1 && f.you.invulnerable === 0 && !ink.passed) {
      const r = receive(me, [ink.p[0] - ink.v[0], ink.p[2] - ink.v[2]], INK_HIT);
      if (r.result === "dodged") ink.passed = true; // rolled through: it flies on
      else {
        if (r.result === "hit") {
          f.you.pct += INK_DAMAGE;
          const d = Math.hypot(ink.v[0], ink.v[2]) || 1;
          f.launch = [(ink.v[0] / d) * 1.5, 0.5, (ink.v[2] / d) * 1.5];
          events.push("hurt");
        } else events.push("shielded");
        ink.ttl = 0;
      }
    } else if (ink.p[1] <= env.floorY && env.ground(ink.p[0], ink.p[2]) === "floor") {
      f.splats.push({ x: ink.p[0], z: ink.p[2], age: 0 });
      if (f.splats.length > 60) f.splats.shift();
      ink.ttl = 0;
    }
  }
  f.ink = f.ink.filter((i) => i.ttl > 0 && i.p[1] > env.floorY - 10);

  // --- You fell off.
  if (input.fell) {
    f.you.stocks -= 1;
    f.you.pct = 0;
    f.you.invulnerable = 2;
    events.push("you-ko");
  }

  if (foe.stocks <= 0) {
    f.phase = "won";
    events.push("won");
  } else if (f.you.stocks <= 0) {
    f.phase = "lost";
    events.push("lost");
  }
  return events;
}
