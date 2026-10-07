import type { Localized } from "../content/schema";
import type { Grade } from "./blocPark";
import type { Hold, Route } from "../games/climb/logic";

/**
 * What every climbable thing shares (the mountain, the bouldering wall, the practice
 * boulders): a surface that maps a route's 2D holds onto rock, route building, and the
 * Pitch record the mode machine, camera and climber work from. Pure (no three.js).
 */

export type Vec3 = [number, number, number];

export type Frame = { up: Vec3; right: Vec3; out: Vec3 };
/** Maps a route's 2D coordinates (x = sideways, y = world height) onto rock. */
export type ClimbSurface = {
  point(x: number, y: number, offset?: number): Vec3;
  frame(x: number, y: number): Frame;
};

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const addScaled = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/**
 * A flat climbing face (the bouldering wall, a boulder's face). `up` runs along the face
 * and may lean (a slab or an overhang); y stays world height, so routes read the same
 * on every surface.
 */
export function flatSurface(origin: Vec3, right: Vec3, up: Vec3, out: Vec3): ClimbSurface {
  return {
    point: (x, y, offset = 0) => addScaled(addScaled(addScaled(origin, right, x), up, (y - origin[1]) / up[1]), out, offset),
    frame: () => ({ up, right, out }),
  };
}

export type RouteSegment =
  | { kind: "up"; height: number }
  /** Climb up to an absolute height (e.g. the summit edge), whatever traverses came before. */
  | { kind: "upTo"; y: number }
  | { kind: "traverse"; dx: number };

const STEP_UP = 0.95;
const STEP_ACROSS = 1;
/** Traverse holds sit this far below the upper hand: under the body's center, so Up can't take them. */
const TRAVERSE_DROP = 0.6;
/**
 * A long traverse is one level line of holds, with nothing for the feet. Under any traverse at least this long
 * (m) goes a second line of ordinary holds, every other step, this far below it (a hand can use them too).
 */
const LONG_TRAVERSE = 4;
const FOOT_LINE_DROP = 1.3;

/**
 * Builds a route from segments: straight-up stretches zigzag hand over hand; traverses
 * run sideways just below the climber's center, so they need ← or →. Long traverses also get a
 * lower line of holds for the feet (after the route's own holds, so its indices and top are unchanged).
 */
export function makeRoute(startX: number, startY: number, segments: RouteSegment[], reach = 1.9): Route {
  const holds: Hold[] = [
    { x: startX - 0.4, y: startY },
    { x: startX + 0.4, y: startY },
  ];
  const lower: Hold[] = [];
  let x = startX;
  let y = startY;
  for (const seg of segments) {
    if (seg.kind === "up" || seg.kind === "upTo") {
      const height = seg.kind === "up" ? seg.height : seg.y - y;
      const steps = Math.max(1, Math.round(height / STEP_UP));
      for (let k = 1; k <= steps; k++) {
        holds.push({ x: x + (k % 2 === 1 ? -0.45 : 0.45), y: y + (k * height) / steps });
      }
      y += height;
    } else {
      const dir = Math.sign(seg.dx);
      const steps = Math.max(1, Math.round(Math.abs(seg.dx) / STEP_ACROSS));
      const ty = y - TRAVERSE_DROP;
      for (let k = 1; k <= steps; k++) {
        // Tiny wobble so it doesn't look ruled, always staying below the start height.
        holds.push({ x: x + (dir * k * Math.abs(seg.dx)) / steps, y: ty - (k % 2) * 0.08 });
        // A long line also gets one under the gap after every second hold.
        if (Math.abs(seg.dx) >= LONG_TRAVERSE && k % 2 === 1 && k < steps) lower.push({ x: x + (dir * (k + 0.5) * Math.abs(seg.dx)) / steps, y: ty - FOOT_LINE_DROP });
      }
      x += seg.dx;
      y = ty;
    }
  }
  const top = holds.length - 1;
  holds.push(...lower);
  return { holds, start: [0, 1], top, reach };
}

export type Pitch = {
  id: string;
  label: Localized;
  route: Route;
  surface: ClimbSurface;
  /** Where the walker stands to start (and lands on BACK). */
  base: Vec3;
  /** Where the walker stands after topping out. */
  top: Vec3;
  /** Graded (the bloc park): the grade (grip, hold color), and which holds are jugs. */
  grade?: Grade;
  jugs?: number[];
};

