import { describe, expect, it } from "vitest";
import { COURSE, STAND, init, step, type Input } from "./logic";

const DT = 1 / 60;
const at = (s: number, top: number): Input => ({ s, side: 0, y: top + STAND, start: false, away: false });

describe("the parkour course", () => {
  it("is makeable with the walker's jump: rises ≤ 0.45 m, gaps ≤ 1.6 m", () => {
    for (let i = 1; i < COURSE.length; i++) {
      expect(COURSE[i]!.top - COURSE[i - 1]!.top).toBeLessThanOrEqual(0.45 + 1e-9);
      expect(COURSE[i]!.s0 - COURSE[i - 1]!.s1).toBeLessThanOrEqual(1.6);
    }
  });

  it("times a run from the start pad to the finish platform, across every piece", () => {
    const r = init();
    expect(step(r, DT, { ...at(-1, 0), start: true })).toEqual(["go"]);
    for (const p of COURSE.slice(0, -1)) for (let k = 0; k < 30; k++) expect(step(r, DT, at((p.s0 + p.s1) / 2, p.top))).toEqual([]);
    const f = COURSE.at(-1)!;
    expect(step(r, DT, at(f.s0 + 0.5, f.top))).toEqual(["finish"]);
    expect(r.time).toBeCloseTo(DT * (30 * (COURSE.length - 1) + 1), 5);
  });

  it("touching the ground past the first crate is a fall; the start pad isn't", () => {
    const r = init();
    step(r, DT, { ...at(-1, 0), start: true });
    expect(step(r, DT, at(0.5, 0))).toEqual([]);
    expect(step(r, DT, at(6, 0))).toEqual(["fell"]);
    expect(r.phase).toBe("fell");
  });
});
