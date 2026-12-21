import { describe, expect, it } from "vitest";
import { APPLES, DROPPED_MAX, cellOf, dropApple, halve, init, nearestPath, step, type Grid } from "./logic";

const open = (cols: number, rows: number, walls: [number, number][] = []): Grid => {
  const blocked = new Uint8Array(cols * rows);
  for (const [c, r] of walls) blocked[r * cols + c] = 1;
  return { cols, rows, blocked };
};

describe("the self-playing snake (rules)", () => {
  it("finds the shortest way around a wall to the nearest goal", () => {
    // A wall across column 5, open only at the bottom row.
    const grid = open(10, 10, Array.from({ length: 9 }, (_, r) => [5, r] as [number, number]));
    const path = nearestPath(grid, cellOf(grid, 0, 0), new Set([cellOf(grid, 9, 0)]), new Set())!;
    expect(path.at(-1)).toBe(cellOf(grid, 9, 0));
    expect(path).toContain(cellOf(grid, 5, 9)); // through the gap
    expect(path.length).toBe(9 + 9 + 9); // down, across, up: the shortest route
    for (const c of path) expect(grid.blocked[c]).toBe(0);
  });

  it("goes for the nearest apple by path, not as the crow flies", () => {
    const grid = open(10, 10, Array.from({ length: 9 }, (_, r) => [5, r] as [number, number]));
    const start = cellOf(grid, 4, 0);
    const behindWall = cellOf(grid, 6, 0); // 2 cells away as the crow flies, 20 by path
    const sameSide = cellOf(grid, 0, 6); // farther as the crow flies, closer by path
    const path = nearestPath(grid, start, new Set([behindWall, sameSide]), new Set())!;
    expect(path.at(-1)).toBe(sameSide);
  });

  it("keeps several apples out, eats them, grows, and never hits a wall or itself", () => {
    const grid = open(30, 30, Array.from({ length: 20 }, (_, i) => [15, i + 5] as [number, number]));
    let snake = init(grid, cellOf(grid, 2, 2));
    expect(snake.apples.length).toBe(APPLES);
    for (let i = 0; i < 800; i++) {
      snake = step(grid, snake);
      expect(grid.blocked[snake.body[0]!]).toBe(0);
      expect(new Set(snake.body).size).toBe(snake.body.length); // no self-crossing
    }
    expect(snake.eaten).toBeGreaterThan(5);
    expect(snake.body.length).toBeGreaterThan(8);
    expect(snake.apples.filter((a) => !a.dropped).length).toBe(APPLES); // each eaten one replaced
  });

  it("goes for an apple a visitor drops, and caps dropped apples (oldest first)", () => {
    const grid = open(40, 40);
    let snake = init(grid, cellOf(grid, 20, 20), 3);
    // Clear the map so only the dropped apple is on it.
    snake = { ...snake, apples: [] };
    const drop = cellOf(grid, 25, 20);
    snake = dropApple(grid, snake, drop);
    for (let i = 0; i < 5; i++) snake = step(grid, snake);
    expect(snake.eaten).toBe(1);
    expect(snake.apples.length).toBe(0); // dropped apples don't respawn
    for (let i = 0; i < DROPPED_MAX + 5; i++) snake = dropApple(grid, snake, cellOf(grid, i, 0));
    expect(snake.apples.filter((a) => a.dropped).length).toBe(DROPPED_MAX);
    expect(snake.apples.some((a) => a.cell === cellOf(grid, 0, 0))).toBe(false); // the oldest went
  });
});

describe("the gauntlet's snap", () => {
  it("halves the snake, but never below its starting length", () => {
    const cells = Array.from({ length: 20 }, (_, i) => i);
    const s = halve({ body: cells, target: 20, path: [], apples: [], eaten: 5, seed: 1 });
    expect(s.body).toEqual(cells.slice(0, 10));
    expect(s.target).toBe(10);
    expect(halve({ ...s, body: [1, 2, 3, 4, 5], target: 5 }).body).toHaveLength(4);
  });
});

describe("a weapon on the snake", () => {
  it("cuts it at the segment hit, never below its starting length; the head only replans", async () => {
    const { cut } = await import("./logic");
    const s = { body: Array.from({ length: 12 }, (_, i) => i), target: 12, path: [3], apples: [], eaten: 0, seed: 1 };
    expect(cut(s, 8).body).toHaveLength(8);
    expect(cut(s, 8).target).toBe(8);
    expect(cut(s, 2).body).toHaveLength(4);
    expect(cut(s, 0).body).toHaveLength(12);
    expect(cut(s, 0).path).toEqual([]);
  });
});
