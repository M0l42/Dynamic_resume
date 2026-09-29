import type { Hill, Vec3 } from "./worldPlan";

/**
 * Hills are spheres sunk into the ground so only a gentle cap shows. At 25% of the
 * radius the steepest slope (at the rim) is acos(0.75) ≈ 41°: under the walker's 45°
 * limit, so hills stay walkable while the mountain doesn't.
 */
export const HILL_EXPOSED = 0.25;

export function hillCenter(h: Hill): Vec3 {
  return [h.center[0], -h.radius * (1 - (h.exposed ?? HILL_EXPOSED)), h.center[2]];
}
