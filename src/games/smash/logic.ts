/**
 * The Smash fight (M5, Nathan's Smash hobby): you against Mira, a street painter with a wall
 * brush and a paint can on her back, on the mountain shelf's arena. Smash rules, not health
 * bars: hits raise the damage %, and the higher it is the farther a hit launches you. Off the
 * cliff edge and down, you lose a stock; three stocks each.
 *
 * - You: the shared fight moves (games/fight): tap F for the jab-cross-hook combo, hold it
 *   to charge the haymaker (the smash attack), Q rolls (any direction: hits pass through),
 *   right click or V shields (hits cost guard instead of %).
 * - Her: the same fight core with her brush (games/fight/kits BRUSH): swipe combos, rolls,
 *   shield, punishes when you whiff. At range she flicks paint shots and winds up a dash.
 *   Everything paint costs paint from her can: when it runs low she crouches to refill
 *   (open to a punish), so she can't spam.
 *
 * Your body is the real walker (physics), so the rules hand the view your knockback to
 * apply; hers is simulated here. Pure (9A): no three.js, no React.
 */

import { BRUSH, FISTS } from "../fight/kits";
import { clipOf, dodgeTurn, fighter, inReach, receive, motion, step as stepFighter, striking, type Fighter, type Kit, type Move, type Vec2 } from "../fight/fighter";

export type Vec3 = [number, number, number];
export type Ground = "floor" | "wall" | "drop";
export type Env = { ground: (x: number, z: number) => Ground; floorY: number; respawn: Vec3 };
/**
 * Her state: `melee` hands her to the fight core (a swing, a roll, a shield, a flinch on her
 * guard); the rest are her own (moving, paint shots, the dash, refilling, flying, KO).
 */
export type FoeState = "idle" | "move" | "shoot" | "windup" | "dash" | "refill" | "melee" | "hitstun" | "ko";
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
  /** Her last hit sent her flying (a tumble), rather than sliding back on her feet (a flinch). */
  launched: boolean;
  /** She can jump back once while off the stage. */
  recovery: boolean;
  invulnerable: number;
  shotIn: number;
  /** Shots left in the current burst. */
  burst: number;
  dashIn: number;
  /** Side she strafes to (+1/-1). */
  strafe: number;
  /** This dash already met you (it hit, or you shielded or rolled through it). */
  dashSpent: boolean;
  /** Paint in her can, 0..1. */
  tank: number;
  /** Her moves on the fight core (brush). */
  fighter: Fighter;
  /** How long she's seen your attack coming (she reacts after REACT). */
  threat: number;
  /** Taps left in her combo, the shield she's holding (s), a roll she wants this frame. */
  combo: number;
  shieldFor: number;
  rollDir: Vec2 | null;
  /** Thinks again after this (s): she doesn't change her mind every frame. */
  thinkIn: number;
  /** Her AI (off: she only strafes, as a punching bag for tests). */
  brain: boolean;
};
export type Ink = { p: Vec3; v: Vec3; ttl: number; passed?: boolean };
export type Splat = { x: number; z: number; age: number };
export type Phase = "intro" | "fight" | "won" | "lost" | "gave-up";
export type Fight = {
  phase: Phase;
  t: number;
  you: { pct: number; stocks: number; invulnerable: number };
  foe: Foe;
  /** Her paint shots in the air. */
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
export type Event =
  | "go" | "jab" | "smash" | "hit" | "hurt" | "dodge" | "shielded" | "shield-break"
  | "foe-swing" | "foe-roll" | "foe-shield" | "foe-refill" | "foe-ko" | "you-ko" | "won" | "lost" | "gave-up";

export const STOCKS = 3;
export const INTRO = 3;
export const GRAVITY = 20;
const FOE_SPEED = 4.2;
const FOE_KEEP = 6; // the distance she likes
const INK_SPEED = 16;
/** Her sprayer's nozzle, from her feet (m): where the shots leave. */
const MUZZLE = { ahead: 0.75, up: 1.35 } as const;
const INK_DAMAGE = 2;
const INK_GRAVITY = GRAVITY * 0.35;
export const DASH = { windup: 0.45, time: 0.28, speed: 13, damage: 9, base: 5, growth: 0.07, reach: 1.3 } as const;
/**
 * Her paint can (0..1). A shot, a swipe and the dash each cost paint; nothing paint happens
 * without enough. It trickles back on its own; below `low` (and with room) she crouches to
 * refill, fast but open, until `full`.
 */
export const TANK = { shot: 0.07, swing: 0.03, dash: 0.3, trickle: 0.02, refill: 0.5, low: 0.22, full: 0.95 } as const;
/** A burst of paint shots, then a pause (s). */
export const BURST = { shots: 3, gap: 0.22, pause: [1.4, 2.4] as const };
/** How long she takes to react to your attack coming (s): a human's reaction, not a read of your mind. */
export const REACT = 0.18;
/** Her hits, as fight moves (so your roll and shield answer them like any hit). */
const DASH_HIT: Move = { id: "dash", clip: "", startup: 0, active: 0, recovery: 0, reach: DASH.reach, arc: Math.PI, damage: DASH.damage, knockback: DASH.base, hitstun: 0.5, heavy: true };
const INK_HIT: Move = { id: "paint", clip: "", startup: 0, active: 0, recovery: 0, reach: 0.6, arc: Math.PI, damage: INK_DAMAGE, knockback: 1.5, hitstun: 0.2 };
/** How much a launch grows with %: Smash's rule (knockback × (1 + % × LAUNCH_GROWTH)). */
export const LAUNCH_GROWTH = 0.016;
export const smashLaunch = (knockback: number, pct: number) => knockback * (1 + pct * LAUNCH_GROWTH);
const HITSTUN = 0.35;
/** A hit slower than this (m/s) only slides her back, on her feet; from here up it sends her flying. */
export const LAUNCH_FROM = 5;
/** How fast she slows down skidding on the ground (1/s). */
const SKID = 5;
/** Thrown back: the part of the knockback clip before she's flat on her back, played over `time` s, then held while she's in the air. */
const TUMBLE = { time: 0.3, until: 0.24 } as const;
const tumble = (t: number) => TUMBLE.until * Math.min(1, Math.max(0, t) / TUMBLE.time);
const KO_BELOW = 6; // meters under the shelf
const RESPAWN = 1.2;
/** She can only jump back once she's drifting outward slower than this (m/s). */
const RECOVER_BELOW = 5;

const rand = (f: Fight) => (f.seed = (f.seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

function newFoe(at: Vec3): Foe {
  return {
    p: [...at], v: [0, 0, 0], pct: 0, stocks: STOCKS, state: "idle", t: 0, facing: [0, 1], launched: false, recovery: true, invulnerable: 0,
    shotIn: 1.2, burst: 0, dashIn: 2.5, strafe: 1, dashSpent: false, tank: 1, fighter: fighter(BRUSH, [at[0], at[2]]),
    threat: 0, combo: 0, shieldFor: 0, rollDir: null, thinkIn: 0, brain: true,
  };
}

/** `kit`: your moves, from the weapon you hold (games/fight/arsenal.ts); fists by default. */
export function start(foeAt: Vec3, seed = 3, kit: Kit = FISTS): Fight {
  // Scrambled: nearby seeds (1, 2, 3...) would otherwise start her random draws alike.
  const mixed = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 1) % 2147483648;
  return { phase: "intro", t: 0, you: { pct: 0, stocks: STOCKS, invulnerable: 0 }, foe: newFoe(foeAt), ink: [], splats: [], me: fighter(kit), launch: null, seed: mixed };
}

/** Knockback speed for a hit at `pct` (after the hit's damage): Smash's grows with damage. */
export const knockback = (base: number, growth: number, pct: number, scale = 1) => (base + pct * growth) * scale;

/** Knocks the foe back along `dir`, turned to face the hit: a slide if it's light, a launch if it's hard (or she's in the air). */
function launchFoe(foe: Foe, dir: [number, number], speed: number) {
  foe.launched = speed >= LAUNCH_FROM || foe.v[1] !== 0;
  foe.v = [dir[0] * speed, foe.launched ? 3 + speed * 0.45 : 0, dir[1] * speed];
  foe.facing = [-dir[0], -dir[1]];
  foe.state = "hitstun";
  foe.t = 0;
  foe.combo = 0;
  foe.shieldFor = 0;
}

/** Your attack is coming her way: winding up, charging, or in its hit window, close enough to land. */
export function threatened(me: Fighter, dist: number): boolean {
  const s = me.state;
  if (s.kind === "charge") return dist < 3.5;
  if (s.kind !== "attack") return false;
  const m = me.kit.moves[s.move]!;
  return s.t < m.startup + m.active && dist < m.reach + 1.4;
}
/** You're open: a whiffed swing's recovery, a flinch, a broken shield. */
export function punishable(me: Fighter): boolean {
  const s = me.state;
  if (s.kind === "stun" || s.kind === "broken") return true;
  if (s.kind !== "attack" || s.hit) return false;
  const m = me.kit.moves[s.move]!;
  return s.t >= m.startup + m.active && s.t < m.startup + m.active + m.recovery - 0.05;
}

export type Decision = "roll-away" | "roll-side" | "shield" | "attack" | "dash" | "shoot" | "refill" | "keep";
/**
 * Her choice when she's free to act (on her feet, not mid-move). `roll` is a random draw
 * (0..1). Reacting to your attacks first, then punishing, then her paint game by range.
 */
export function decide(foe: Foe, me: Fighter, dist: number, roll: number): Decision {
  if (threatened(me, dist)) {
    if (foe.threat < REACT) return "keep";
    return roll < 0.35 ? "roll-away" : roll < 0.6 ? "roll-side" : roll < 0.88 ? "shield" : "attack";
  }
  const canSwing = foe.tank >= TANK.swing;
  if (punishable(me) && dist < BRUSH.moves.swipe!.reach + 0.6 && canSwing) return "attack";
  if (dist < 1.9) return canSwing && roll < 0.65 ? "attack" : "roll-away";
  if (foe.tank < TANK.low && dist > 4.5) return "refill";
  if (dist < 3.6 && foe.dashIn <= 0 && foe.tank >= TANK.dash) return "dash";
  if (dist < 11 && foe.shotIn <= 0 && foe.tank >= TANK.shot) return "shoot";
  return "keep";
}

/** One paint shot at you, lobbed to arrive at your chest: costs paint, plants her for the burst. */
function shoot(f: Fight, foe: Foe, you: Vec3, env: Env) {
  const spread = (rand(f) - 0.5) * 0.15;
  const dx = you[0] - foe.p[0];
  const dz = you[2] - foe.p[2];
  const dist = Math.hypot(dx, dz) || 1;
  const [c, s] = [Math.cos(spread), Math.sin(spread)];
  const d: [number, number] = [(dx * c - dz * s) / dist, (dx * s + dz * c) / dist];
  const from: Vec3 = [foe.p[0] + d[0] * MUZZLE.ahead, foe.p[1] + MUZZLE.up, foe.p[2] + d[1] * MUZZLE.ahead];
  const time = Math.max(0.05, (dist - MUZZLE.ahead) / INK_SPEED);
  const vy = (you[1] + 0.4 - from[1] + 0.5 * INK_GRAVITY * time * time) / time;
  f.ink.push({ p: from, v: [d[0] * INK_SPEED, vy, d[1] * INK_SPEED], ttl: 1.2 });
  foe.tank = Math.max(0, foe.tank - TANK.shot);
  foe.burst--;
  Object.assign(foe, { state: "shoot", t: 0 });
  void env;
}

/** A free spot to roll toward: the wanted direction, else the other way round, else none. */
function rollToward(foe: Foe, want: Vec2, env: Env): Vec2 | null {
  const options: Vec2[] = [want, [-want[1], want[0]], [want[1], -want[0]], [-want[0], -want[1]]];
  for (const d of options) if (env.ground(foe.p[0] + d[0] * 3.5, foe.p[2] + d[1] * 3.5) === "floor") return d;
  return null;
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
  const hf = foe.fighter;
  f.you.invulnerable = Math.max(0, f.you.invulnerable - dt);
  foe.invulnerable = Math.max(0, foe.invulnerable - dt);

  // --- You: the shared fight moves. Your body is the walker; the view applies `motion`.
  const me = f.me;
  me.pos = [input.you[0], input.you[2]];
  me.facing = input.facing;
  for (const e of stepFighter(me, dt, { attack: input.attack, block: Boolean(input.block), dodge: Boolean(input.dodge), dir: input.dir ?? [0, 0] })) {
    if (e === "swing") events.push(me.state.kind === "attack" && me.state.move === me.kit.heavy ? "smash" : "jab");
    else if (e === "dodge") events.push("dodge");
    else if (e === "guard-break") events.push("shield-break");
  }
  hf.pos = [foe.p[0], foe.p[2]];
  const strike = striking(me);
  if (strike && foe.state !== "ko" && foe.invulnerable === 0 && inReach(me, strike.move, hf.pos) && Math.abs(foe.p[1] - input.you[1]) < 1.6) {
    // Through her fight core: her roll dodges it, her shield takes it on guard.
    const r = receive(hf, me.pos, strike.move, strike.charge);
    if (r.result !== "dodged" && me.state.kind === "attack") me.state.hit = true;
    if (r.result === "hit") {
      foe.pct += r.damage;
      launchFoe(foe, r.dir, smashLaunch(r.knockback, foe.pct));
      foe.recovery = true;
      events.push("hit");
    } else if (r.result === "blocked") {
      // Shielded: pushed back a step (a broken shield leaves her reeling, in `melee`).
      foe.p = [foe.p[0] + r.dir[0] * 0.35, foe.p[1], foe.p[2] + r.dir[1] * 0.35];
      events.push(hf.state.kind === "broken" ? "shield-break" : "foe-shield");
      if (hf.state.kind === "broken") Object.assign(foe, { state: "melee", t: 0, combo: 0, shieldFor: 0 });
    }
  }

  // --- Her.
  foe.t += dt;
  const toYou: [number, number] = [input.you[0] - foe.p[0], input.you[2] - foe.p[2]];
  const dist = Math.hypot(...toYou) || 1;
  const dirYou: [number, number] = [toYou[0] / dist, toYou[1] / dist];
  const grounded = foe.p[1] <= env.floorY + 1e-3 && env.ground(foe.p[0], foe.p[2]) === "floor";
  foe.threat = threatened(me, dist) ? foe.threat + dt : 0;
  // Her paint trickles back unless she's spending it.
  if (foe.state !== "shoot" && foe.state !== "dash" && foe.state !== "windup" && foe.state !== "refill") foe.tank = Math.min(1, foe.tank + TANK.trickle * dt);

  // Her fight core, driven by her intents: taps for the combo, a held shield, a roll press.
  if (foe.state !== "ko") {
    const tap = foe.combo > 0 && !hf.wasHeld && (hf.state.kind === "idle" ? foe.state === "melee" : hf.state.kind === "attack" && !hf.state.queued && hf.state.t > 0.06);
    if (tap) foe.combo--;
    const dodge = foe.rollDir !== null;
    const coreEvents = stepFighter(hf, dt, { attack: tap, block: foe.shieldFor > 0, dodge, dir: foe.rollDir ?? [0, 0] });
    foe.rollDir = null;
    foe.shieldFor = Math.max(0, foe.shieldFor - dt);
    for (const e of coreEvents) {
      if (e === "swing") {
        foe.tank = Math.max(0, foe.tank - TANK.swing);
        events.push("foe-swing");
        // The brush flicks paint on the floor ahead.
        if (grounded) f.splats.push({ x: foe.p[0] + foe.facing[0] * 1.3, z: foe.p[2] + foe.facing[1] * 1.3, age: 0 });
        if (foe.tank < TANK.swing) foe.combo = 0;
      } else if (e === "dodge") events.push("foe-roll");
      else if (e === "guard-break") events.push("shield-break");
    }
  }
  // Her brush landing on you.
  const hers = striking(hf);
  if (hers && hf.state.kind === "attack" && f.you.invulnerable === 0 && inReach(hf, hers.move, me.pos) && Math.abs(foe.p[1] - input.you[1]) < 1.6) {
    const r = receive(me, hf.pos, hers.move, hers.charge);
    if (r.result !== "dodged") hf.state.hit = true;
    if (r.result === "hit") {
      f.you.pct += r.damage;
      const k = smashLaunch(r.knockback, f.you.pct);
      f.launch = [r.dir[0] * k, 2 + k * 0.35, r.dir[1] * k];
      f.you.invulnerable = 0.25;
      events.push("hurt");
    } else if (r.result === "blocked") {
      f.launch = [r.dir[0] * 1.5, 0.3, r.dir[1] * 1.5];
      events.push(me.state.kind === "broken" ? "shield-break" : "shielded");
    }
  }

  if (foe.state === "ko") {
    if (foe.t >= RESPAWN) {
      const fresh = newFoe(env.respawn);
      Object.assign(foe, { ...fresh, stocks: foe.stocks, brain: foe.brain, invulnerable: 1.5, tank: Math.max(foe.tank, 0.6) });
    }
  } else if (foe.state === "hitstun" || !grounded) {
    // Flying (or falling): gravity, a little air drag; she tries one jump back when she can.
    foe.v[1] -= GRAVITY * dt;
    foe.v[0] *= 1 - 0.6 * dt;
    foe.v[2] *= 1 - 0.6 * dt;
    if (foe.state === "hitstun" && foe.t > HITSTUN) Object.assign(foe, { state: "move", t: 0 });
    if (foe.state !== "hitstun" && foe.state !== "move") Object.assign(foe, { state: "move", t: 0, combo: 0 });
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
    if (hf.state.kind !== "dodge") foe.facing = dirYou;
    hf.facing = foe.facing;
    foe.shotIn -= dt;
    foe.dashIn -= dt;
    foe.thinkIn -= dt;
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
    } else if (foe.state === "refill") {
      // Crouched, filling the can: fast, but she's a sitting target. Full, or you close in with paint to spare: up.
      foe.tank = Math.min(1, foe.tank + TANK.refill * dt);
      if (foe.tank >= TANK.full || (dist < 2.2 && foe.tank > 0.5)) Object.assign(foe, { state: "move", t: 0, thinkIn: 0 });
    } else if (foe.state === "melee") {
      // The fight core moves her (a roll, stepping into a swing); back to her game once it's done.
      const m = motion(hf);
      if (m) foe.v = [m[0], 0, m[1]];
      if (hf.state.kind === "idle" && foe.combo === 0 && foe.shieldFor === 0 && !hf.wasHeld && foe.t > 0.05) Object.assign(foe, { state: "move", t: 0, thinkIn: 0.15 + rand(f) * 0.2 });
    } else if (foe.state === "shoot" && foe.threat < REACT) {
      // A burst: planted, a shot every BURST.gap while there's paint (your attack coming breaks it off).
      if (foe.t >= BURST.gap) {
        if (foe.burst > 0 && foe.tank >= TANK.shot) shoot(f, foe, input.you, env);
        else Object.assign(foe, { state: "move", t: 0 });
      }
    } else {
      const d = foe.brain && (foe.thinkIn <= 0 || foe.threat >= REACT) ? decide(foe, me, dist, rand(f)) : "keep";
      if (d !== "keep") foe.thinkIn = 0.1;
      if (d === "roll-away" || d === "roll-side") {
        const side: Vec2 = rand(f) < 0.5 ? [-dirYou[1], dirYou[0]] : [dirYou[1], -dirYou[0]];
        foe.rollDir = rollToward(foe, d === "roll-away" ? [-dirYou[0], -dirYou[1]] : side, env);
        if (foe.rollDir) Object.assign(foe, { state: "melee", t: 0, threat: 0 });
      } else if (d === "shield") Object.assign(foe, { state: "melee", t: 0, shieldFor: 0.45 + rand(f) * 0.3, threat: 0 });
      else if (d === "attack") Object.assign(foe, { state: "melee", t: 0, combo: 1 + Math.floor(rand(f) * 3) });
      else if (d === "dash") {
        foe.tank -= TANK.dash;
        Object.assign(foe, { state: "windup", t: 0, dashSpent: false });
      } else if (d === "refill") {
        Object.assign(foe, { state: "refill", t: 0 });
        events.push("foe-refill");
      } else if (d === "shoot") {
        foe.burst = BURST.shots;
        foe.shotIn = BURST.pause[0] + rand(f) * (BURST.pause[1] - BURST.pause[0]);
        shoot(f, foe, input.you, env);
      } else {
        if (foe.state === "shoot") foe.state = "move";
        const toward = dist > FOE_KEEP + 1 ? 1 : dist < FOE_KEEP - 1.5 ? -1 : 0;
        if (rand(f) < dt * 0.4) foe.strafe = -foe.strafe;
        const side: [number, number] = [-dirYou[1] * foe.strafe, dirYou[0] * foe.strafe];
        const mv: [number, number] = [dirYou[0] * toward + side[0] * 0.6, dirYou[1] * toward + side[1] * 0.6];
        const n = Math.hypot(...mv) || 1;
        foe.v = [(mv[0] / n) * FOE_SPEED, 0, (mv[1] / n) * FOE_SPEED];
        if (foe.state === "idle") foe.state = "move";
      }
    }
    // She won't walk (or roll) off the edge, or into the mountain, on her own.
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
        if (foe.state === "hitstun") {
          const k = Math.exp(-SKID * dt);
          foe.v = [foe.v[0] * k, 0, foe.v[2] * k];
        }
      }
    }
    if (foe.p[1] < env.floorY - KO_BELOW) {
      foe.stocks -= 1;
      Object.assign(foe, { state: "ko", t: 0, v: [0, 0, 0] });
      events.push("foe-ko");
    }
  }

  // --- Her paint shots.
  for (const ink of f.ink) {
    ink.ttl -= dt;
    ink.v[1] -= INK_GRAVITY * dt;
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
      ink.ttl = 0;
    }
  }
  while (f.splats.length > 60) f.splats.shift();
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

/**
 * Which clip shows her, and how far through it (or looping), and how far her body turns from
 * her facing (a roll to the side). The avatar's clips: she's built on the same skeleton.
 */
export function foeClip(foe: Foe): { clip: string; progress?: number; turn?: number } {
  const hf = foe.fighter;
  switch (foe.state) {
    case "hitstun":
      return foe.launched
        ? { clip: "Hit_Knockback", progress: tumble(foe.t) }
        : { clip: hf.flinches % 2 ? "Hit_Chest" : "Hit_Head", progress: Math.min(1, Math.max(0, foe.t) / HITSTUN) };
    case "windup":
      return { clip: "Sword_Dash", progress: 0.35 * Math.min(1, foe.t / DASH.windup) };
    case "dash":
      return { clip: "Sword_Dash", progress: 0.35 + 0.35 * Math.min(1, foe.t / DASH.time) };
    case "refill":
      return { clip: "Crouch_Idle_Loop" };
    case "shoot":
      return { clip: "Pistol_Shoot", progress: Math.min(1, foe.t / BURST.gap) };
    case "melee": {
      const c = clipOf(hf);
      if (!c) return { clip: "Sword_Idle" };
      return "loop" in c ? { clip: c.clip } : { clip: c.clip, progress: c.progress, turn: dodgeTurn(hf) ?? undefined };
    }
    case "move":
      // Still in the air: still thrown back, until she lands or jumps back; legs not running.
      if (foe.v[1] !== 0) return foe.launched && foe.recovery ? { clip: "Hit_Knockback", progress: TUMBLE.until } : { clip: "Jump_Loop" };
      return { clip: Math.hypot(foe.v[0], foe.v[2]) > 0.5 ? "Jog_Fwd_Loop" : "Sword_Idle" };
    default:
      return { clip: "Sword_Idle" };
  }
}
