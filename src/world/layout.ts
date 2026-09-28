import type { Route } from "../games/climb/logic";

/**
 * M0 graybox layout. Positions in meters; the camera looks toward -Z.
 *
 *            wall (-18z)  ledge behind it
 *                 ▲
 *   road ◀── car ─┼── spawn (0,0,0)
 *   (-x)          │
 */

export const SPAWN: [number, number, number] = [0, 1.5, 0];

export const CAR_PARK = { position: [-8, 1.2, 0] as [number, number, number], yaw: -Math.PI / 2 };

export const WALL = {
  center: [0, 4, -18] as [number, number, number],
  size: [6, 8, 1] as [number, number, number],
  /** z of the climbable face (front, facing +z). */
  faceZ: -17.5,
  base: [0, 1.5, -15] as [number, number, number],
  top: [0, 9.2, -20.5] as [number, number, number],
  ledge: { center: [0, 7.75, -20.5] as [number, number, number], size: [6, 0.5, 4] as [number, number, number] },
};

/** Wall-plane route: x is relative to the wall center, y is height above ground. */
export const WALL_ROUTE: Route = {
  holds: [
    { x: -0.4, y: 1.2 },
    { x: 0.4, y: 1.2 },
    { x: -0.9, y: 2.5 },
    { x: 0.8, y: 2.8 },
    { x: -0.3, y: 4.0 },
    { x: 1.1, y: 4.4 },
    { x: -1.0, y: 5.4 },
    { x: 0.5, y: 6.0 },
    { x: -0.2, y: 7.4 },
  ],
  start: [0, 1],
  top: 8,
  reach: 1.9,
};

/** Soft world boundary for free driving (D20): beyond this radius the car is reset to the road. */
export const WORLD_RADIUS = 90;
export const NEAR_CAR = 3.2;
export const NEAR_WALL = 2.5;
