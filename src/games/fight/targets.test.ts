import { describe, expect, it } from "vitest";
import { fighter } from "./fighter";
import { BRUSH, FISTS } from "./kits";
import { meleeHits, shotHit, strikePoint } from "./targets";

describe("what your weapons find out in the world", () => {
  it("a swing takes every spot in its reach and arc, none behind you", () => {
    const f = fighter(BRUSH, [0, 0], [0, 1]);
    const spots = [
      { at: [0, 1.5] as [number, number], radius: 0.3 },
      { at: [0.8, 1.2] as [number, number], radius: 0.3 },
      { at: [0, -1.2] as [number, number], radius: 0.3 },
      { at: [0, 5] as [number, number], radius: 0.3 },
    ];
    expect(meleeHits(f, BRUSH.moves.swipe!, spots)).toEqual([0, 1]);
  });
  it("a shot finds the nearest spot along your aim, -1 when nothing's there", () => {
    const spots = [
      { at: [0, 10] as [number, number], radius: 0.4 },
      { at: [0.2, 4] as [number, number], radius: 0.4 },
      { at: [6, 6] as [number, number], radius: 0.4 },
    ];
    expect(shotHit([0, 0], [0, 1], spots)).toBe(1);
    expect(shotHit([0, 0], [0, -1], spots)).toBe(-1);
    expect(shotHit([0, 0], [0, 1], [{ at: [0, 40], radius: 0.4 }])).toBe(-1);
  });
  it("a swing lands on the ground ahead of you, at its reach", () => {
    const f = fighter(FISTS, [2, 3], [1, 0]);
    const [x, z] = strikePoint(f, FISTS.moves.jab!);
    expect(x).toBeGreaterThan(2.9);
    expect(z).toBe(3);
  });
});
