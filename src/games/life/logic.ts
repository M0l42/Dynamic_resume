/**
 * Conway's Game of Life (port of M0l42/react_game_of_life), pure (9A): no three.js, no
 * React. The grid wraps around (a torus), so gliders keep flying instead of dying at the
 * edge. When the board dies out or settles into a short loop, it reseeds itself so the
 * floor never goes still for long.
 */

export type Life = {
  size: number;
  cells: Uint8Array; // 1 = alive, row-major
  generation: number;
  /** Recent board hashes, newest last: how staleness is detected. */
  history: number[];
  /** How many generations the board has been caught in a short loop. */
  looping: number;
  /** Seed for the next reseed (deterministic). */
  seed: number;
};

/** Live cells of the opening pattern: a pulsar in the middle, four gliders heading for it. */
export function openingPattern(size = 24): [number, number][] {
  const cells: [number, number][] = [];
  const o = Math.floor((size - 13) / 2);
  for (const r of [0, 5, 7, 12]) for (const col of [2, 3, 4, 8, 9, 10]) cells.push([o + col, o + r], [o + r, o + col]);
  const glider: [number, number][] = [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]];
  for (const [mx, my] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    for (const [x, y] of glider) cells.push([mx > 0 ? 1 + x : size - 2 - x, my > 0 ? 1 + y : size - 2 - y]);
  }
  return cells;
}

export function init(size: number, pattern: [number, number][] = openingPattern(size), seed = 1): Life {
  const cells = new Uint8Array(size * size);
  for (const [x, y] of pattern) cells[wrap(y, size) * size + wrap(x, size)] = 1;
  return { size, cells, generation: 0, history: [hash(cells)], looping: 0, seed };
}

const wrap = (v: number, n: number) => ((v % n) + n) % n;

export const alive = (life: Life, x: number, y: number) => life.cells[wrap(y, life.size) * life.size + wrap(x, life.size)] === 1;

export function population(life: Life): number {
  let n = 0;
  for (const c of life.cells) n += c;
  return n;
}

function hash(cells: Uint8Array): number {
  let h = 2166136261;
  for (let i = 0; i < cells.length; i++) if (cells[i]) h = Math.imul(h ^ i, 16777619);
  return h >>> 0;
}

/** Loops this short count as "settled" (still lifes, blinkers, pulsars...). */
const SHORT_LOOP = 15;
/** Generations spent in a short loop (or dead) before reseeding. */
export const RESEED_AFTER = 60;

/** One generation (B3/S23), then a reseed if the board has gone stale. */
export function step(life: Life): Life {
  const { size } = life;
  const next = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && alive(life, x + dx, y + dy)) n++;
      const i = y * size + x;
      next[i] = n === 3 || (n === 2 && life.cells[i]) ? 1 : 0;
    }
  }
  const h = hash(next);
  const inLoop = life.history.slice(-SHORT_LOOP).includes(h);
  const looping = inLoop ? life.looping + 1 : 0;
  const stepped: Life = { ...life, cells: next, generation: life.generation + 1, history: [...life.history.slice(-SHORT_LOOP), h], looping };
  return looping >= RESEED_AFTER ? reseed(stepped) : stepped;
}

/** A fresh random soup in the middle plus a glider (deterministic from the seed). */
export function reseed(life: Life): Life {
  let s = life.seed * 9301 + 49297;
  const random = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const { size } = life;
  const pattern: [number, number][] = [];
  const lo = Math.floor(size * 0.25);
  const hi = Math.ceil(size * 0.75);
  for (let y = lo; y < hi; y++) for (let x = lo; x < hi; x++) if (random() < 0.38) pattern.push([x, y]);
  for (const [x, y] of [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]] as const) pattern.push([x + 1, y + 1]);
  const next = init(size, pattern, life.seed + 1);
  return { ...next, generation: life.generation };
}

/** The gauntlet's snap: half the live cells vanish, picked at random (deterministic from the seed). */
export function halve(life: Life): Life {
  const living = [...life.cells.keys()].filter((i) => life.cells[i]);
  let s = life.seed * 7919 + life.generation;
  for (let i = living.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [living[i], living[j]] = [living[j]!, living[i]!];
  }
  const cells = new Uint8Array(life.cells);
  for (const i of living.slice(0, Math.floor(living.length / 2))) cells[i] = 0;
  return { ...life, cells, history: [], looping: 0 };
}

/**
 * A weapon on the floor (games/armed): `on` paints live cells (the brush: a glider, heading
 * where you swing, `dir` its sign on each axis), off clears a 3x3 around (x, y).
 */
export function strikeCells(life: Life, x: number, y: number, on: boolean, dir: [number, number] = [1, 1]): Life {
  const cells = life.cells.slice();
  const set = (cx: number, cy: number, v: 0 | 1) => void (cells[wrap(cy, life.size) * life.size + wrap(cx, life.size)] = v);
  if (on) {
    const sx = dir[0] < 0 ? -1 : 1;
    const sy = dir[1] < 0 ? -1 : 1;
    for (const [gx, gy] of [[0, -1], [1, 0], [-1, 1], [0, 1], [1, 1]] as const) set(x + gx * sx, y + gy * sy, 1);
  } else {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) set(x + dx, y + dy, 0);
  }
  return { ...life, cells, looping: 0 };
}
