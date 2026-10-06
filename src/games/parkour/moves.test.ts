import { describe, expect, it } from "vitest";
import { THIN, chooseMove, hipsHeight, mantleAt, mantleDuration, standRise, vaultFeet, vaultLength, type Obstacle } from "./moves";

const wall = (over: Partial<Obstacle> = {}): Obstacle => ({ face: 0.6, top: 1, depth: 0.4, clear: true, landing: 0, ...over });
const run = { grounded: true, forward: true, jump: false, speed: 5 };

describe("choosing a move", () => {
  it("vaults a low thin obstacle at a run, climbs a platform on a jump, ignores what's too small or too far", () => {
    expect(chooseMove(wall(), run)).toBe("vault");
    expect(chooseMove(wall({ top: 2 }), { ...run, jump: true })).toBe("mantle");
    expect(chooseMove(wall({ top: 0.3 }), run)).toBeNull();
    expect(chooseMove(wall({ face: 2 }), run)).toBeNull();
    expect(chooseMove(null, run)).toBeNull();
  });
  it("needs to be running at it, on the ground, with room above", () => {
    expect(chooseMove(wall(), { ...run, grounded: false })).toBeNull();
    expect(chooseMove(wall(), { ...run, forward: false })).toBeNull();
    expect(chooseMove(wall({ clear: false }), run)).toBeNull();
  });
  it("doesn't climb a thin obstacle on the way up to vaulting speed", () => {
    expect(chooseMove(wall({ top: 0.95 }), { ...run, speed: 2 })).toBeNull();
  });
  it("vaults a standing start only with a jump press", () => {
    expect(chooseMove(wall(), { ...run, speed: 0.5 })).toBeNull();
    expect(chooseMove(wall(), { ...run, speed: 0.5, jump: true })).toBe("vault");
  });
  it("climbs onto a deep platform by itself when it's waist-high, but needs a jump for a high one", () => {
    expect(chooseMove(wall({ top: 0.9, depth: THIN + 1 }), run)).toBe("mantle");
    expect(chooseMove(wall({ top: 1.8, depth: THIN + 1 }), run)).toBeNull();
    expect(chooseMove(wall({ top: 1.8, depth: THIN + 1 }), { ...run, jump: true })).toBe("mantle");
    expect(chooseMove(wall({ top: 2.6, depth: THIN + 1 }), { ...run, jump: true })).toBeNull();
  });
});

describe("a vault", () => {
  it("keeps the feet above the top for as long as the capsule overlaps the obstacle", () => {
    for (const o of [wall(), wall({ top: 0.6, depth: 1.2 }), wall({ top: 1.1, face: 0.9, depth: 0.2, landing: -0.3 })]) {
      const length = vaultLength(o);
      for (let s = 0; s <= length; s += 0.02) {
        const overlapping = s + 0.3 > o.face && s - 0.3 < o.face + o.depth;
        if (overlapping) expect(vaultFeet(o, s)).toBeGreaterThanOrEqual(o.top + 0.05);
      }
    }
  });
  it("starts on the ground and ends on the landing", () => {
    const o = wall({ landing: -0.4 });
    expect(vaultFeet(o, 0)).toBeCloseTo(0, 5);
    expect(vaultFeet(o, vaultLength(o))).toBeCloseTo(-0.4, 5);
  });
});

describe("a ledge climb", () => {
  it("starts where it started and ends standing on top, past the edge", () => {
    for (const top of [0.9, 1.5, 2.2]) {
      const start = mantleAt(top, 0.7, 0);
      expect(start.along).toBeCloseTo(-0.7, 5);
      expect(start.rise).toBeCloseTo(0, 5);
      const end = mantleAt(top, 0.7, mantleDuration(top));
      expect(end.rise).toBeCloseTo(standRise(top), 5);
      expect(end.along).toBeGreaterThan(0);
      expect(end.beat).toBe("stand");
    }
  });
  it("only moves over the edge once the hips are above it, and never goes backwards", () => {
    for (const top of [0.9, 1.5, 2.2]) {
      let last = mantleAt(top, 0.7, 0);
      for (let t = 0.01; t <= mantleDuration(top); t += 0.01) {
        const at = mantleAt(top, 0.7, t);
        expect(at.rise).toBeGreaterThanOrEqual(last.rise - 1e-9);
        expect(at.along).toBeGreaterThanOrEqual(last.along - 1e-9);
        if (at.along > 0) expect(hipsHeight(at.rise)).toBeGreaterThan(top);
        last = at;
      }
    }
  });
});
