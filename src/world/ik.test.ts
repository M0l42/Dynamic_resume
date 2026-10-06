import { describe, expect, it } from "vitest";
import { solveTwoBone, type V3 } from "./ik";

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("two-bone IK", () => {
  const root: V3 = [0, 1, 0];

  it("keeps both bones their length and puts the tip on a reachable target", () => {
    const target: V3 = [0.3, 0.6, 0.2];
    const { mid, tip } = solveTwoBone(root, 0.5, 0.4, target, [0, 0, -1]);
    expect(dist(root, mid)).toBeCloseTo(0.5, 5);
    expect(dist(mid, tip)).toBeCloseTo(0.4, 5);
    expect(dist(tip, target)).toBeCloseTo(0, 5);
  });

  it("bends the middle joint toward the pole", () => {
    const toward = solveTwoBone(root, 0.5, 0.5, [0, 0.2, 0.4], [0, 0, 1]).mid;
    const away = solveTwoBone(root, 0.5, 0.5, [0, 0.2, 0.4], [0, 0, -1]).mid;
    expect(toward[2]).toBeGreaterThan(away[2]);
  });

  it("straightens toward a target out of reach, never past it", () => {
    const { mid, tip } = solveTwoBone(root, 0.4, 0.4, [3, 1, 0], [0, 1, 0]);
    expect(dist(root, tip)).toBeLessThan(0.8);
    expect(dist(root, tip)).toBeGreaterThan(0.79);
    expect(tip[0]).toBeGreaterThan(0.7);
    expect(Number.isFinite(mid[0] + mid[1] + mid[2])).toBe(true);
  });

  it("folds when the target is closer than the bones allow", () => {
    const { mid, tip } = solveTwoBone(root, 0.5, 0.3, [0, 1, 0.01], [1, 0, 0]);
    expect(dist(root, mid)).toBeCloseTo(0.5, 5);
    expect(dist(mid, tip)).toBeCloseTo(0.3, 5);
  });

  it("copes with a pole along the limb and a target on the root", () => {
    const along = solveTwoBone(root, 0.5, 0.5, [0, 0.4, 0], [0, -1, 0]);
    expect(dist(root, along.mid)).toBeCloseTo(0.5, 5);
    const onRoot = solveTwoBone(root, 0.5, 0.5, root, [0, 0, 1]);
    expect(Number.isFinite(onRoot.mid[0] + onRoot.mid[1] + onRoot.mid[2])).toBe(true);
  });
});
