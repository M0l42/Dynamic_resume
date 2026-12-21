/**
 * Dodge the skillshots (M5, Nathan's LoL hobby: mid laner, Ekko main). On a small rift,
 * skillshots come at you from all round, each shown first as a line on the ground; they
 * come faster and more often as you last. 3 HP. Ekko's R, Chronobreak: back to where you
 * were 3 s ago (his ghost marks it), healing 1 HP, then a cooldown. Your score is how
 * long you last. Last DUEL_AT seconds and the skillshots stop: Kairo steps in for a duel
 * (games/duel); the view runs it and ends the run with `endDuel`. Pure (9A).
 */

export type Vec2 = [number, number];
export type Shot = { from: Vec2; dir: Vec2; speed: number; warn: number; t: number; kind: number };
export type Phase = "idle" | "countdown" | "running" | "duel" | "over";
export type Run = {
  phase: Phase;
  t: number;
  hp: number;
  shots: Shot[];
  nextShot: number;
  /** Your recent positions (for Chronobreak), newest last: [time, x, z]. */
  trail: [number, number, number][];
  rewindIn: number;
  invulnerable: number;
  seed: number;
  /** Where Chronobreak sends you this frame (for the view to apply). */
  rewindTo: Vec2 | null;
  /** How the duel ended (null: no duel this run, or not over yet). */
  won: boolean | null;
};
export type Input = { you: Vec2; start: boolean; rewind: boolean; away: boolean };
export type Event = "go" | "hit" | "rewind" | "duel" | "over" | "gave-up";

export const HP = 3;
export const COUNTDOWN = 3;
export const RADIUS = 11; // the rift: shots come from this far out
export const WARN = 0.7; // seconds a skillshot's line shows before it fires
export const REWIND_BACK = 3;
export const REWIND_COOLDOWN = 12;
/** Last this long dodging and the duel begins. */
export const DUEL_AT = 20;
const HIT_RADIUS = 0.65;

const rand = (r: Run) => (r.seed = (r.seed * 1103515245 + 12345) % 2147483648) / 2147483648;
export const init = (seed = 5): Run => ({ phase: "idle", t: 0, hp: HP, shots: [], nextShot: 1, trail: [], rewindIn: 0, invulnerable: 0, seed, rewindTo: null, won: null });

/** Shots per second at time t: it ramps up. */
export const rate = (t: number) => 0.8 + t * 0.06;

export function step(r: Run, dt: number, input: Input, center: Vec2): Event[] {
  const events: Event[] = [];
  r.rewindTo = null;
  if (r.phase === "idle" || r.phase === "over") {
    if (input.start) Object.assign(r, { phase: "countdown", t: 0, hp: HP, shots: [], nextShot: 1, trail: [], rewindIn: 0, invulnerable: 0, won: null });
    return events;
  }
  // The duel runs on its own rules (games/duel); the view ends it.
  if (r.phase === "duel") return events;
  if (input.away) {
    Object.assign(r, { phase: "idle", shots: [] });
    return ["gave-up"];
  }
  r.t += dt;
  if (r.phase === "countdown") {
    if (r.t >= COUNTDOWN) {
      Object.assign(r, { phase: "running", t: 0 });
      events.push("go");
    }
    return events;
  }
  r.invulnerable = Math.max(0, r.invulnerable - dt);
  r.rewindIn = Math.max(0, r.rewindIn - dt);
  r.trail.push([r.t, input.you[0], input.you[1]]);
  while (r.trail.length > 2 && r.trail[0]![0] < r.t - REWIND_BACK - 0.5) r.trail.shift();

  // Chronobreak.
  if (input.rewind && r.rewindIn === 0) {
    const back = r.trail.find((p) => p[0] >= r.t - REWIND_BACK) ?? r.trail[0]!;
    r.rewindTo = [back[1], back[2]];
    r.hp = Math.min(HP, r.hp + 1);
    r.rewindIn = REWIND_COOLDOWN;
    r.invulnerable = 0.5;
    events.push("rewind");
  }

  // New skillshots: from a point on the rift's edge, aimed at you (a little off, sometimes).
  r.nextShot -= dt;
  if (r.nextShot <= 0) {
    const a = rand(r) * Math.PI * 2;
    const from: Vec2 = [center[0] + Math.cos(a) * RADIUS, center[1] + Math.sin(a) * RADIUS];
    const aim: Vec2 = [input.you[0] + (rand(r) - 0.5) * 2, input.you[1] + (rand(r) - 0.5) * 2];
    const d = Math.hypot(aim[0] - from[0], aim[1] - from[1]) || 1;
    r.shots.push({ from, dir: [(aim[0] - from[0]) / d, (aim[1] - from[1]) / d], speed: 14 + r.t * 0.25, warn: WARN, t: 0, kind: Math.floor(rand(r) * 3) });
    r.nextShot = 1 / rate(r.t);
  }

  for (const s of r.shots) {
    if (s.warn > 0) {
      s.warn -= dt;
      continue;
    }
    s.t += dt;
    const p = shotAt(s);
    if (r.invulnerable === 0 && Math.hypot(p[0] - input.you[0], p[1] - input.you[1]) < HIT_RADIUS) {
      r.hp -= 1;
      r.invulnerable = 0.6;
      s.t = 99; // spent
      events.push("hit");
    }
  }
  r.shots = r.shots.filter((s) => s.speed * s.t < RADIUS * 2.2);
  if (r.hp <= 0) {
    r.phase = "over";
    events.push("over");
  } else if (r.t >= DUEL_AT) {
    Object.assign(r, { phase: "duel", shots: [] });
    events.push("duel");
  }
  return events;
}

/** The duel's over (or given up): the run ends, its time is the dodging part. */
export function endDuel(r: Run, won: boolean | null) {
  Object.assign(r, { phase: "over", won, shots: [] });
}

export const shotAt = (s: Shot): Vec2 => [s.from[0] + s.dir[0] * s.speed * s.t, s.from[1] + s.dir[1] * s.speed * s.t];
/** Where Chronobreak would take you (Ekko's ghost). */
export const ghostAt = (r: Run): Vec2 | null => {
  const back = r.trail.find((p) => p[0] >= r.t - REWIND_BACK);
  return back ? [back[1], back[2]] : null;
};
