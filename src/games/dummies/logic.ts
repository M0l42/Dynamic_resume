/**
 * Training dummies (Docs/designs/fight-system.md, step 3): straw dummies on posts beside the
 * Smash arena, to try your weapons on. An HP bar each (no Smash % outside the Smash fight):
 * melee hits land through the fight core's reach and arc, pistol shots along your aim. A
 * dummy knocked down stands back up, full, after a moment. Pure (9A): no three.js, no React.
 */

import type { Fighter, Move } from "../fight/fighter";
import { PISTOL, meleeHits, shotHit, type Spot } from "../fight/targets";

export type Vec2 = [number, number];
export type Dummy = { at: Vec2; hp: number; /** Seconds since its last hit (it wobbles). */ hitAgo: number; /** Seconds left lying down (0: standing). */ down: number };

export const DUMMY = { hp: 30, down: 3, radius: 0.35 } as const;
/** A pistol shot: damage, range (m) and how far off your aim (radians) it still finds a dummy. */
export const SHOT = PISTOL;

export function dummies(spots: Vec2[]): Dummy[] {
  return spots.map((at) => ({ at: [...at], hp: DUMMY.hp, hitAgo: 99, down: 0 }));
}

export function tick(ds: Dummy[], dt: number): ("up")[] {
  const events: "up"[] = [];
  for (const d of ds) {
    d.hitAgo += dt;
    if (d.down > 0) {
      d.down = Math.max(0, d.down - dt);
      if (d.down === 0) {
        d.hp = DUMMY.hp;
        events.push("up");
      }
    }
  }
  return events;
}

/** A hit for `amount` HP: it wobbles, or goes down at 0 (and gets back up after a while). */
export function damage(d: Dummy, amount: number): "hit" | "down" {
  d.hp = Math.max(0, d.hp - amount);
  d.hitAgo = 0;
  if (d.hp > 0) return "hit";
  d.down = DUMMY.down;
  return "down";
}

/** The standing dummies as targets (games/fight/targets.ts); `index` maps back to the list. */
export function spotsOf(ds: Dummy[]): { spots: Spot[]; index: number[] } {
  const index: number[] = [];
  const spots: Spot[] = [];
  ds.forEach((d, i) => {
    if (d.down > 0) return;
    index.push(i);
    spots.push({ at: d.at, radius: DUMMY.radius });
  });
  return { spots, index };
}

/** A swing landing now (the fight core's `striking`): every standing dummy in its reach and arc takes it. */
export function swingAt(ds: Dummy[], f: Fighter, move: Move, scale = 1): ("hit" | "down")[] {
  const { spots, index } = spotsOf(ds);
  return meleeHits(f, move, spots).map((k) => damage(ds[index[k]!]!, move.damage * scale));
}

/** A pistol shot from `from` along `dir` (unit): the nearest standing dummy within the cone takes it; returns its index or -1. */
export function shootAt(ds: Dummy[], from: Vec2, dir: Vec2): { index: number; result: "hit" | "down" | null } {
  const { spots, index } = spotsOf(ds);
  const k = shotHit(from, dir, spots, SHOT.range, SHOT.cone);
  const i = k >= 0 ? index[k]! : -1;
  return { index: i, result: i >= 0 ? damage(ds[i]!, SHOT.damage) : null };
}
