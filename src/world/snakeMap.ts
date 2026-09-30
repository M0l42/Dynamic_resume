import type { Grid } from "../games/snake/logic";
import { boulderRadius, BOULDERS } from "./boulders";
import { VALLEY_CENTER, WORLD_RADIUS, type Box, type WorldPlan } from "./worldPlan";

/**
 * The valley as the snake sees it (M3): a grid of 2 m cells over the populated valley,
 * with everything solid blocked: the mountain (and its scree), buildings, totems, signs,
 * trees, rocks, boulders, hills. Pure, from the world plan, so it's tested without a scene.
 */
export const SNAKE_CELL = 2;
const RADIUS = WORLD_RADIUS - 6;
const MOUNTAIN_CLEAR = 50; // the mountain's foot plus its scree apron

export type SnakeMap = { grid: Grid; origin: [number, number] };

function inBox(x: number, z: number, b: Box, margin: number): boolean {
  const [c, s] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  const dx = x - b.center[0];
  const dz = z - b.center[2];
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= b.size[0] / 2 + margin && Math.abs(lz) <= b.size[2] / 2 + margin;
}

export function snakeMap(plan: WorldPlan): SnakeMap {
  const cols = Math.ceil((RADIUS * 2) / SNAKE_CELL);
  const origin: [number, number] = [VALLEY_CENTER[0] - RADIUS, VALLEY_CENTER[2] - RADIUS];
  const circles: [number, number, number][] = [
    ...plan.props.filter((p) => p.kind !== "boulder").map((p) => [p.position[0], p.position[2], p.kind === "tree" ? 1.2 : p.size * 0.8] as [number, number, number]),
    ...BOULDERS.map((b) => [b.center[0], b.center[2], boulderRadius(b)] as [number, number, number]),
    ...plan.hills.map((h) => [h.center[0], h.center[2], h.radius * 0.7] as [number, number, number]),
    ...plan.exhibits.map((e) => [e.position[0], e.position[2], 1.4] as [number, number, number]),
  ];
  const boxes = plan.colliders.filter((b) => !b.walkable);
  const blocked = new Uint8Array(cols * cols);
  for (let r = 0; r < cols; r++) {
    for (let c = 0; c < cols; c++) {
      const x = origin[0] + (c + 0.5) * SNAKE_CELL;
      const z = origin[1] + (r + 0.5) * SNAKE_CELL;
      const fromCenter = Math.hypot(x - VALLEY_CENTER[0], z - VALLEY_CENTER[2]);
      const solid =
        fromCenter > RADIUS ||
        fromCenter < MOUNTAIN_CLEAR ||
        boxes.some((b) => inBox(x, z, b, 0.8)) ||
        circles.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + 0.8);
      if (solid) blocked[r * cols + c] = 1;
    }
  }
  return { grid: { cols, rows: cols, blocked }, origin };
}

const built = new WeakMap<WorldPlan, SnakeMap>();
/** The plan's map, built on first use (a few tens of ms), then kept: the snake and the barriers share it. */
export function valleyMap(plan: WorldPlan): SnakeMap {
  let map = built.get(plan);
  if (!map) built.set(plan, (map = snakeMap(plan)));
  return map;
}

/** The cell under a world point (-1 off the map). */
export function cellAt(map: SnakeMap, x: number, z: number): number {
  const c = Math.floor((x - map.origin[0]) / SNAKE_CELL);
  const r = Math.floor((z - map.origin[1]) / SNAKE_CELL);
  return c < 0 || r < 0 || c >= map.grid.cols || r >= map.grid.rows ? -1 : r * map.grid.cols + c;
}

/** A cell's center in the world. */
export function cellCenter(map: SnakeMap, cell: number): [number, number] {
  const c = cell % map.grid.cols;
  const r = Math.floor(cell / map.grid.cols);
  return [map.origin[0] + (c + 0.5) * SNAKE_CELL, map.origin[1] + (r + 0.5) * SNAKE_CELL];
}

/** The free cell nearest a world point (the snake leaves its statue from there). */
export function nearestFreeCell(map: SnakeMap, x: number, z: number): number {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < map.grid.blocked.length; i++) {
    if (map.grid.blocked[i]) continue;
    const [cx, cz] = cellCenter(map, i);
    const d = Math.hypot(cx - x, cz - z);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}
