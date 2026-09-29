import { describe, expect, it } from "vitest";
import { lifePattern } from "./Buildings";

describe("the Game of Life grid's frozen pattern", () => {
  it("fits the grid, with no cell listed twice", () => {
    const cells = lifePattern(24);
    for (const [x, y] of cells) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(24);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(24);
    }
    expect(new Set(cells.map(([x, y]) => `${x},${y}`)).size).toBe(cells.length);
  });

  it("holds a pulsar (48 cells) and four gliders (5 each)", () => {
    expect(lifePattern(24)).toHaveLength(48 + 4 * 5);
  });
});
