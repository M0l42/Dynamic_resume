/**
 * Training dummies (Docs/designs/fight-system.md, step 3): straw dummies on posts beside the
 * Smash arena, to try your weapons on. An HP bar each (no Smash % outside the Smash fight):
 * melee hits land through the fight core's reach and arc, pistol shots along your aim. A
 * dummy knocked down stands back up, full, after a moment. Pure (9A): no three.js, no React.
 */

import { inReach, type Fighter, type Move } from "../fight/fighter";

export type Vec2 = [number, number];
export type Dummy = { at: Vec2; hp: number; /** Seconds since its last hit (it wobbles). */ hitAgo: number; /** Seconds left lying down (0: standing). */ down: number };

export const DUMMY = { hp: 30, down: 3, radius: 0.35 } as const;
/** A pistol shot: damage, range (m) and how far off your aim (radians) it still finds a dummy. */
export const SHOT = { damage: 2, range: 22, cone: 0.12 } as const;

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

function damage(d: Dummy, amount: number): "hit" | "down" {
  d.hp = Math.max(0, d.hp - amount);
  d.hitAgo = 0;
  if (d.hp > 0) return "hit";
  d.down = DUMMY.down;
  return "down";
}

/** A swing landing now (the fight core's `striking`): every standing dummy in its reach and arc takes it. */
export function swingAt(ds: Dummy[], f: Fighter, move: Move, scale = 1): ("hit" | "down")[] {
  const out: ("hit" | "down")[] = [];
  for (const d of ds) if (d.down === 0 && inReach(f, move, d.at, DUMMY.radius)) out.push(damage(d, move.damage * scale));
  return out;
}

/** A pistol shot from `from` along `dir` (unit): the nearest standing dummy within the cone takes it; returns its index or -1. */
export function shootAt(ds: Dummy[], from: Vec2, dir: Vec2): { index: number; result: "hit" | "down" | null } {
  let best = -1;
  let bestDist = Infinity;
  ds.forEach((d, i) => {
    if (d.down > 0) return;
    const dx = d.at[0] - from[0];
    const dz = d.at[1] - from[1];
    const dist = Math.hypot(dx, dz);
    if (dist > SHOT.range || dist < 1e-6) return;
    const off = Math.acos(Math.max(-1, Math.min(1, (dx * dir[0] + dz * dir[1]) / dist)));
    // Wider for a close dummy: its body covers more of your view.
    if (off <= SHOT.cone + Math.atan(DUMMY.radius / dist) && dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  });
  return { index: best, result: best >= 0 ? damage(ds[best]!, SHOT.damage) : null };
}
