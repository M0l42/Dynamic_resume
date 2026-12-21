/**
 * Your weapons out in the world (Docs/designs/fight-system.md, step 3): what a swing or a
 * pistol shot finds. Toys put up "spots" (a point on the ground and a radius: a dummy, a
 * barrier, a snake segment); a swing takes every spot in its reach and arc, a shot the
 * nearest one along your aim. Pure (9A): no three.js, no React.
 */

import { inReach, type Fighter, type Move } from "./fighter";

export type Vec2 = [number, number];
export type Spot = { at: Vec2; radius: number };

/** The pistols anywhere: damage (a dummy's HP points), range (m), aim cone (radians), seconds between shots. */
export const PISTOL = { damage: 2, range: 22, cone: 0.12, every: 0.22 } as const;

/** Indices of the spots a swing landing now reaches. */
export function meleeHits(f: Fighter, move: Move, spots: readonly Spot[]): number[] {
  const out: number[] = [];
  spots.forEach((s, i) => {
    if (inReach(f, move, s.at, s.radius)) out.push(i);
  });
  return out;
}

/**
 * A shot from `from` along `dir` (unit): how far the nearest spot within the cone is, or
 * Infinity. Wider for a close spot (it covers more of your view).
 */
export function shotDistance(from: Vec2, dir: Vec2, s: Spot, range: number = PISTOL.range, cone: number = PISTOL.cone): number {
  const dx = s.at[0] - from[0];
  const dz = s.at[1] - from[1];
  const dist = Math.hypot(dx, dz);
  if (dist > range || dist < 1e-6) return Infinity;
  const off = Math.acos(Math.max(-1, Math.min(1, (dx * dir[0] + dz * dir[1]) / dist)));
  return off <= cone + Math.atan(s.radius / dist) ? dist : Infinity;
}

/** The nearest spot a shot finds: its index, or -1. */
export function shotHit(from: Vec2, dir: Vec2, spots: readonly Spot[], range: number = PISTOL.range, cone: number = PISTOL.cone): number {
  let best = -1;
  let bestDist = Infinity;
  spots.forEach((s, i) => {
    const d = shotDistance(from, dir, s, range, cone);
    if (d < bestDist) {
      best = i;
      bestDist = d;
    }
  });
  return best;
}

/** Where a swing lands on the ground: its reach ahead of you. */
export const strikePoint = (f: Fighter, move: Move): Vec2 => [f.pos[0] + f.facing[0] * move.reach * 0.8, f.pos[1] + f.facing[1] * move.reach * 0.8];
