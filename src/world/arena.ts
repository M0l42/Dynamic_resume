import { ARENA_SECTOR, SHELF_Y, shelfWidth, surfacePoint } from "./mountain";
import { VALLEY_CENTER } from "./valley";
import type { Vec3 } from "./worldPlan";

/**
 * The shelf's arena (M5, Nathan's Smash hobby: the fight): its wide south sector, reserved
 * for it (mountain.ts ARENA_SECTOR). Up the bouldering wall, 8 m above the valley.
 * Points are laid out in the shelf's own terms (angle round the mountain, how far across
 * the shelf from the mountain's foot to the cliff edge), so none can end up over the drop.
 * Pure (no three.js).
 */

/** A point on the shelf: `theta` round the mountain (0 = south), `across` 0 (the foot) to 1 (the edge), `up` above the shelf. */
export function shelfPoint(theta: number, across: number, up = 0): Vec3 {
  const t = ARENA_SECTOR.center + theta;
  const foot = surfacePoint(t, SHELF_Y + 1e-6);
  const [dx, dz] = [foot[0] - VALLEY_CENTER[0], foot[2] - VALLEY_CENTER[2]];
  const r = Math.hypot(dx, dz);
  const k = (r + across * shelfWidth(t)) / r;
  return [VALLEY_CENTER[0] + dx * k, SHELF_Y + up, VALLEY_CENTER[2] + dz * k];
}

/**
 * What's at a ground point, for the fight: the shelf ("floor"), the mountain's face or the
 * arena's sides ("wall": you bounce back), or past the cliff edge ("drop": you fall).
 */
export function groundAt(x: number, z: number): "floor" | "wall" | "drop" {
  const [dx, dz] = [x - VALLEY_CENTER[0], z - VALLEY_CENTER[2]];
  const theta = Math.atan2(-dx, dz) - ARENA_SECTOR.center;
  const t = ARENA_SECTOR.center + Math.max(-ARENA_SECTOR.halfWidth, Math.min(ARENA_SECTOR.halfWidth, theta));
  const foot = surfacePoint(t, SHELF_Y + 1e-6);
  const inner = Math.hypot(foot[0] - VALLEY_CENTER[0], foot[2] - VALLEY_CENTER[2]);
  const r = Math.hypot(dx, dz);
  if (r > inner + shelfWidth(t) - 0.2) return "drop";
  if (r < inner + 0.4 || Math.abs(theta) > ARENA_SECTOR.halfWidth) return "wall";
  return "floor";
}

/** Whether a ground point is on the arena's shelf (ink splats only land there). */
export function onArena(x: number, z: number): boolean {
  const [dx, dz] = [x - VALLEY_CENTER[0], z - VALLEY_CENTER[2]];
  const theta = Math.atan2(-dx, dz) - ARENA_SECTOR.center;
  if (Math.abs(theta) > ARENA_SECTOR.halfWidth) return false;
  const foot = surfacePoint(ARENA_SECTOR.center + theta, SHELF_Y + 1e-6);
  const inner = Math.hypot(foot[0] - VALLEY_CENTER[0], foot[2] - VALLEY_CENTER[2]);
  const r = Math.hypot(dx, dz);
  return r > inner + 0.3 && r < inner + shelfWidth(ARENA_SECTOR.center + theta) - 0.3;
}

/** Where the Smash fight starts: east side of the arena, near where the wall tops out. */
export const FIGHT_PAD: Vec3 = shelfPoint(-0.3, 0.55);
/** The arena's middle, and how far you can stray before the run is called off. */
export const ARENA_MIDDLE: Vec3 = shelfPoint(0, 0.5);
export const ARENA_LEASH = 26;
