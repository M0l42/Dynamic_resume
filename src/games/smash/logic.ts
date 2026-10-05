/**
 * The Smash fight (M5, Nathan's hobby: he mains Inkling, the purple girl): you against
 * her on the mountain shelf's arena. Smash rules, not health bars: hits raise the damage %,
 * and the higher it is the farther a hit launches you. Off the cliff edge and down, you
 * lose a stock; three stocks each.
 *
 * - You: F (or a click) jabs; hold it to charge a smash attack (more damage, far more knockback).
 * - Her: keeps her distance and sprays ink shots; up close she winds up a roller dash (read
 *   the windup and step back); knocked off, she jumps back toward the stage once.
 *
 * Your body is the real walker (physics), so the rules hand the view your knockback to
 * apply; hers is simulated here. Pure (9A): no three.js, no React.
 */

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
};
export type Ink = { p: Vec3; v: Vec3; ttl: number };
export type Splat = { x: number; z: number; age: number };
export type Phase = "intro" | "fight" | "won" | "lost" | "gave-up";
export type Fight = {
  phase: Phase;
  t: number;
  you: { pct: number; stocks: number; invulnerable: number };
  foe: Foe;
  ink: Ink[];
  splats: Splat[];
  /** Your attack: charging (held), then the swing (a short active window). */
  attack: { kind: "jab" | "smash"; t: number; charge: number; hit: boolean } | null;
  holding: number;
  /** A launch for the view to apply to your body (consumed each frame). */
  launch: Vec3 | null;
  seed: number;
};
export type Input = {
  you: Vec3;
  facing: [number, number];
  /** F / click held. */
  attack: boolean;
  /** You've fallen past the edge (the view knows your body). */
  fell: boolean;
  away: boolean;
};
export type Event = "go" | "jab" | "smash" | "hit" | "hurt" | "foe-ko" | "you-ko" | "won" | "lost" | "gave-up";

export const STOCKS = 3;
export const INTRO = 3;
export const GRAVITY = 20;
const FOE_SPEED = 4.2;
const FOE_KEEP = 6; // the distance she likes
const INK_SPEED = 16;
const INK_DAMAGE = 2;
const DASH = { windup: 0.45, time: 0.28, speed: 13, damage: 9, base: 5, growth: 0.07, reach: 1.3 } as const;
/** Your moves: reach and cone in front of you, damage, knockback (base + growth × %). */
export const JAB = { reach: 1.8, cone: 0.6, damage: 3, base: 2.5, growth: 0.03, active: [0.05, 0.15] as const, time: 0.25 };
export const SMASH = { reach: 2.1, cone: 0.7, damage: 12, maxDamage: 20, base: 6, growth: 0.1, active: [0.08, 0.2] as const, time: 0.45, charge: 1 };
/** Hold longer than this and a jab becomes a smash charge. */
export const HOLD = 0.3;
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
    foe: { p: [...foeAt], v: [0, 0, 0], pct: 0, stocks: STOCKS, state: "idle", t: 0, facing: [0, 1], recovery: true, invulnerable: 0, shotIn: 1.2, dashIn: 2.5, strafe: 1 },
    ink: [],
    splats: [],
    attack: null,
    holding: 0,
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

  // --- You: tap to jab, hold to charge a smash, release to swing.
  if (!f.attack) {
    if (input.attack) {
      f.holding += dt;
    } else if (f.holding > 0) {
      const smash = f.holding >= HOLD;
      f.attack = { kind: smash ? "smash" : "jab", t: 0, charge: smash ? Math.min(1, (f.holding - HOLD) / SMASH.charge) : 0, hit: false };
      events.push(smash ? "smash" : "jab");
      f.holding = 0;
    }
  } else {
    f.attack.t += dt;
    const m = f.attack.kind === "smash" ? SMASH : JAB;
    const [a0, a1] = m.active;
    if (!f.attack.hit && f.attack.t >= a0 && f.attack.t <= a1 && foe.state !== "ko" && foe.invulnerable === 0) {
      const [dx, dz] = [foe.p[0] - input.you[0], foe.p[2] - input.you[2]];
      const d = Math.hypot(dx, dz);
      const inFront = d < 1e-6 || (dx * input.facing[0] + dz * input.facing[1]) / d > Math.cos(m.cone);
      if (d < m.reach && inFront && Math.abs(foe.p[1] - input.you[1]) < 1.6) {
        f.attack.hit = true;
        const damage = f.attack.kind === "smash" ? SMASH.damage + (SMASH.maxDamage - SMASH.damage) * f.attack.charge : JAB.damage;
        foe.pct += damage;
        const dir: [number, number] = d < 1e-6 ? input.facing : [dx / d, dz / d];
        launchFoe(foe, dir, knockback(m.base, m.growth, foe.pct, f.attack.kind === "smash" ? 1 + f.attack.charge * 0.5 : 1));
        foe.recovery = true;
        events.push("hit");
      }
    }
    if (f.attack.t >= m.time) f.attack = null;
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
      if (dist < DASH.reach && f.you.invulnerable === 0) {
        f.you.pct += DASH.damage;
        const k = knockback(DASH.base, DASH.growth, f.you.pct);
        f.launch = [foe.facing[0] * k, 4 + k * 0.4, foe.facing[1] * k];
        f.you.invulnerable = 0.8;
        events.push("hurt");
        Object.assign(foe, { state: "move", t: 0, dashIn: 2.5 + rand(f) * 2 });
      } else if (foe.t >= DASH.time) Object.assign(foe, { state: "move", t: 0, dashIn: 2 + rand(f) * 2 });
    } else {
      // Close: wind up the roller dash. Mid range: ink shots. Otherwise, keep her distance, strafing.
      if (dist < 3.2 && foe.dashIn <= 0) Object.assign(foe, { state: "windup", t: 0 });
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
    if (flat(ink.p, input.you) < 0.6 && Math.abs(ink.p[1] - (input.you[1] + 0.3)) < 1 && f.you.invulnerable === 0) {
      f.you.pct += INK_DAMAGE;
      const d = Math.hypot(ink.v[0], ink.v[2]) || 1;
      f.launch = [(ink.v[0] / d) * 1.5, 0.5, (ink.v[2] / d) * 1.5];
      ink.ttl = 0;
      events.push("hurt");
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
