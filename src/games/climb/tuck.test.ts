import { describe, expect, it } from "vitest";
import { tuckBody, type TuckInput } from "./tuck";

const base: TuckInput = { feet: { y: 0, o: 0.05 }, hands: { y: 2.3, o: 0.1 }, torso: 0.53, legMax: 1.16, legBent: 0.8, arms: 0.75, shoulderOut: 0.12 };
const dist = (a: { y: number; o: number }, b: { y: number; o: number }) => Math.hypot(a.y - b.y, a.o - b.o);

describe("hanging from the wall", () => {
  it("keeps the arms straight under the hands, the torso its length, and the legs reaching the feet", () => {
    const t = tuckBody(base)!;
    expect(t).not.toBeNull();
    expect(t.shoulders.y).toBeCloseTo(base.hands.y - base.arms, 6);
    expect(dist(t.hips, t.shoulders)).toBeCloseTo(base.torso, 4);
    expect(dist(t.hips, base.feet)).toBeLessThanOrEqual(base.legMax);
  });
  it("swings the hips out from the wall the nearer the feet are to the hands", () => {
    const far = tuckBody({ ...base, feet: { y: 0.1, o: 0.05 }, hands: { y: 2.4, o: 0.1 } })!;
    const near = tuckBody({ ...base, feet: { y: 0.9, o: 0.05 }, hands: { y: 2.4, o: 0.1 } })!;
    expect(near.hips.o).toBeGreaterThan(far.hips.o + 0.15);
  });
  it("leans in at the top (hips out, shoulders by the wall) when the feet are close", () => {
    const t = tuckBody({ ...base, feet: { y: 0.8, o: 0.05 } })!;
    expect(t.lean).toBeGreaterThan(0.2);
    expect(t.hips.o).toBeGreaterThan(t.shoulders.o);
  });
  it("hangs close to the wall with the feet far below", () => {
    const t = tuckBody({ ...base, feet: { y: 0.3, o: 0.05 }, hands: { y: 2.5, o: 0.1 } })!;
    expect(t.hips.o).toBeLessThan(0.45);
  });
  it("has the hips above the feet and the shoulders above the hips", () => {
    for (const feetY of [0, 0.4, 0.8]) {
      const t = tuckBody({ ...base, feet: { y: feetY, o: 0.05 } })!;
      expect(t.hips.y).toBeGreaterThan(feetY);
      expect(t.shoulders.y).toBeGreaterThan(t.hips.y);
    }
  });
  it("copes with a wall that overhangs (the feet further out than the hands)", () => {
    const t = tuckBody({ ...base, feet: { y: 0, o: 0.9 }, hands: { y: 2.2, o: 0.1 } })!;
    expect(t).not.toBeNull();
    expect(t.hips.o).toBeGreaterThan(0.1);
  });
  it("never folds the body over its hips: the lean stays within its cap, the legs fall short instead", () => {
    // Feet right up by the hands and far out: only a flat torso would reach them.
    const t = tuckBody({ ...base, feet: { y: 1.5, o: 1.2 }, hands: { y: 2.2, o: 0.1 } });
    if (t) expect(t.lean).toBeLessThanOrEqual(0.75 + 1e-9);
  });
  it("gives up (null) when the feet are out of any reach", () => {
    expect(tuckBody({ ...base, feet: { y: -5, o: 0 } })).toBeNull();
  });
});
