/**
 * The Snake that plays itself (port of M0l42/Snake_pyglet's AI), pure (9A): no three.js,
 * no React. The valley is a grid of cells; the snake walks the shortest path (Dijkstra,
 * which on a uniform grid is a breadth-first search) to the NEAREST apple by path length,
 * around obstacles and its own body. Several apples are out at once (Nathan's call), each
 * eaten one replaced; visitors can drop extra ones (capped, the oldest goes first).
 */

export type Grid = { cols: number; rows: number; blocked: Uint8Array };
export type Apple = { cell: number; dropped: boolean };
export type Snake = {
  /** Cells, head first. */
  body: number[];
  /** Length it's growing to (eating adds GROW). */
  target: number;
  /** Planned cells ahead of the head (next first). */
  path: number[];
  apples: Apple[];
  eaten: number;
  seed: number;
};

export const APPLES = 16;
export const DROPPED_MAX = 20;
export const GROW = 3;
export const MAX_LENGTH = 40;
const START_LENGTH = 4;

export const cellOf = (grid: Grid, col: number, row: number) => row * grid.cols + col;
export const colRow = (grid: Grid, cell: number): [number, number] => [cell % grid.cols, Math.floor(cell / grid.cols)];

function neighbors(grid: Grid, cell: number): number[] {
  const [c, r] = colRow(grid, cell);
  const out: number[] = [];
  if (c > 0) out.push(cell - 1);
  if (c < grid.cols - 1) out.push(cell + 1);
  if (r > 0) out.push(cell - grid.cols);
  if (r < grid.rows - 1) out.push(cell + grid.cols);
  return out;
}

/**
 * Shortest path from `from` to the nearest cell in `goals` (Dijkstra on a uniform grid,
 * i.e. breadth-first), not stepping on blocked cells or `avoid`. The path excludes `from`;
 * null when no goal is reachable.
 */
export function nearestPath(grid: Grid, from: number, goals: ReadonlySet<number>, avoid: ReadonlySet<number>): number[] | null {
  const prev = new Int32Array(grid.cols * grid.rows).fill(-1);
  const queue = [from];
  prev[from] = from;
  for (let q = 0; q < queue.length; q++) {
    const cell = queue[q]!;
    if (cell !== from && goals.has(cell)) {
      const path: number[] = [];
      for (let c = cell; c !== from; c = prev[c]!) path.push(c);
      return path.reverse();
    }
    for (const n of neighbors(grid, cell)) {
      if (prev[n] !== -1 || grid.blocked[n] || avoid.has(n)) continue;
      prev[n] = cell;
      queue.push(n);
    }
  }
  return null;
}

function random(seed: number): [number, number] {
  const next = (seed * 1103515245 + 12345) % 2147483648;
  return [next / 2147483648, next];
}

/** A free cell for a new apple: not blocked, not on the snake, not on another apple. */
function freeCell(grid: Grid, snake: Pick<Snake, "body" | "apples">, seed: number): [number, number] {
  const taken = new Set([...snake.body, ...snake.apples.map((a) => a.cell)]);
  let s = seed;
  for (let tries = 0; tries < 2000; tries++) {
    const [r, next] = random(s);
    s = next;
    const cell = Math.floor(r * grid.cols * grid.rows);
    if (!grid.blocked[cell] && !taken.has(cell)) return [cell, s];
  }
  return [-1, s];
}

export function init(grid: Grid, start: number, seed = 7): Snake {
  let snake: Snake = { body: [start], target: START_LENGTH, path: [], apples: [], eaten: 0, seed };
  for (let i = 0; i < APPLES; i++) snake = spawnApple(grid, snake);
  return snake;
}

function spawnApple(grid: Grid, snake: Snake): Snake {
  const [cell, seed] = freeCell(grid, snake, snake.seed);
  return cell < 0 ? { ...snake, seed } : { ...snake, seed, apples: [...snake.apples, { cell, dropped: false }] };
}

/** A visitor drops an apple (on a free cell). The oldest dropped one goes past the cap. */
export function dropApple(grid: Grid, snake: Snake, cell: number): Snake {
  if (cell < 0 || grid.blocked[cell] || snake.apples.some((a) => a.cell === cell)) return snake;
  let apples = [...snake.apples, { cell, dropped: true }];
  const dropped = apples.filter((a) => a.dropped);
  if (dropped.length > DROPPED_MAX) apples = apples.filter((a) => a !== dropped[0]);
  // Replan: the new apple may be closer than the one it was heading for.
  return { ...snake, apples, path: [] };
}

/** One move: follow the plan (replanning when needed), eat, grow. */
export function step(grid: Grid, snake: Snake): Snake {
  const head = snake.body[0]!;
  // The tail moves out of the way this turn (unless growing), so it isn't an obstacle.
  const growing = snake.body.length < snake.target;
  const occupied = new Set(growing ? snake.body : snake.body.slice(0, -1));
  let path = snake.path;
  if (!path.length || occupied.has(path[0]!) || grid.blocked[path[0]!]) {
    path = nearestPath(grid, head, new Set(snake.apples.map((a) => a.cell)), occupied) ?? [];
  }
  let next = path[0];
  if (next === undefined) {
    // Boxed in for now: take any free step and try again next move.
    next = neighbors(grid, head).find((n) => !grid.blocked[n] && !occupied.has(n));
    if (next === undefined) return { ...snake, path: [] };
  } else {
    path = path.slice(1);
  }
  const body = [next, ...snake.body].slice(0, Math.min(snake.target, MAX_LENGTH));
  const eatenApple = snake.apples.find((a) => a.cell === next);
  let out: Snake = { ...snake, body, path };
  if (eatenApple) {
    out = { ...out, apples: snake.apples.filter((a) => a !== eatenApple), eaten: snake.eaten + 1, target: Math.min(snake.target + GROW, MAX_LENGTH), path: [] };
    if (!eatenApple.dropped) out = spawnApple(grid, out);
  }
  return out;
}

/** The gauntlet's snap: the snake loses half its body (never below its starting length). */
export function halve(snake: Snake): Snake {
  const length = Math.max(Math.min(START_LENGTH, snake.body.length), Math.ceil(snake.body.length / 2));
  return { ...snake, body: snake.body.slice(0, length), target: length };
}

/**
 * A weapon hit on segment `index` (0: the head): the body is cut there, the tail falls away
 * (never below its starting length). A hit on the head just makes it replan its way.
 */
export function cut(snake: Snake, index: number): Snake {
  const length = Math.max(Math.min(START_LENGTH, snake.body.length), index);
  if (index <= 0 || length >= snake.body.length) return { ...snake, path: [] };
  return { ...snake, body: snake.body.slice(0, length), target: length, path: [] };
}
