import { describe, expect, it } from "vitest";
import { RESEED_AFTER, alive, halve, init, openingPattern, population, step } from "./logic";

const run = (life: ReturnType<typeof init>, n: number) => {
  let l = life;
  for (let i = 0; i < n; i++) l = step(l);
  return l;
};

describe("Game of Life (rules)", () => {
  it("keeps a block still and flips a blinker", () => {
    const block = run(init(8, [[2, 2], [3, 2], [2, 3], [3, 3]]), 5);
    expect(population(block)).toBe(4);
    expect(alive(block, 2, 2) && alive(block, 3, 3)).toBe(true);
    const blinker = init(8, [[3, 2], [3, 3], [3, 4]]);
    const once = step(blinker);
    expect([alive(once, 2, 3), alive(once, 3, 3), alive(once, 4, 3)]).toEqual([true, true, true]);
    expect(alive(once, 3, 2)).toBe(false);
    expect(alive(step(once), 3, 2)).toBe(true);
  });

  it("moves a glider one cell diagonally every four generations, wrapping around the edge", () => {
    const glider: [number, number][] = [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]];
    const later = run(init(10, glider), 4);
    for (const [x, y] of glider) expect(alive(later, x + 1, y + 1)).toBe(true);
    const far = run(init(10, glider), 40); // 10 steps diagonally on a 10-wide torus: back home
    for (const [x, y] of glider) expect(alive(far, x, y)).toBe(true);
  });

  it("opens with a pulsar and four gliders, all inside the grid", () => {
    const cells = openingPattern(24);
    expect(new Set(cells.map(([x, y]) => `${x},${y}`)).size).toBe(48 + 20);
    for (const [x, y] of cells) expect(x >= 0 && x < 24 && y >= 0 && y < 24).toBe(true);
  });

  it("never goes still for long: a dead or settled board reseeds itself", () => {
    const dead = run(init(16, []), RESEED_AFTER + 1);
    expect(population(dead)).toBeGreaterThan(0);
    const block = run(init(16, [[2, 2], [3, 2], [2, 3], [3, 3]]), RESEED_AFTER + 1);
    expect(population(block)).not.toBe(4);
    // A busy board isn't touched.
    const busy = run(init(24), 20);
    expect(busy.looping).toBeLessThan(RESEED_AFTER);
  });
});

describe("the gauntlet's snap", () => {
  it("takes exactly half the live cells", () => {
    const life = init(24);
    const before = population(life);
    expect(population(halve(life))).toBe(before - Math.floor(before / 2));
  });
});

describe("a weapon on the floor", () => {
  it("the brush paints a glider, anything else clears a 3x3", async () => {
    const { strikeCells, population, init, alive } = await import("./logic");
    const empty = init(24, []);
    const painted = strikeCells(empty, 10, 10, true);
    expect(population(painted)).toBe(5);
    const full = init(24, Array.from({ length: 24 * 24 }, (_, i): [number, number] => [i % 24, Math.floor(i / 24)]));
    const cleared = strikeCells(full, 5, 5, false);
    expect(population(cleared)).toBe(24 * 24 - 9);
    expect(alive(cleared, 5, 5)).toBe(false);
    expect(alive(cleared, 7, 5)).toBe(true);
  });
});
