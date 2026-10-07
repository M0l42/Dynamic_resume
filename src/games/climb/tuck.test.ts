import { describe, expect, it } from "vitest";
import { tuckBody, type TuckInput } from "./tuck";

const base: TuckInput = { feet: { y: 0, o: 0.05 }, hands: { y: 1.9, o: 0.1 }, torso: 0.53, legMax: 1.16, legBent: 0.8, arms: 0.7, preferredLean: 0.1 };
const dist = (a: { y: number; o: number }, b: { y: number; o: number }) => Math.hypot(a.y - b.y, a.o - b.o);

describe("tucking", () => {
  it("keeps the legs and the arms to their lengths and the torso its own", () => {
    const t = tuckBody(base)!;
    expect(t).not.toBeNull();
    expect(dist(t.hips, base.feet)).toBeLessThanOrEqual(base.legMax);
    expect(dist(t.shoulders, base.hands)).toBeCloseTo(base.arms, 4);
    expect(dist(t.hips, t.shoulders)).toBeCloseTo(base.torso, 4);
  });
  it("sits further out from the wall the closer the feet are to the hands", () => {
    const far = tuckBody({ ...base, hands: { y: 2.3, o: 0.1 } })!;
    const near = tuckBody({ ...base, hands: { y: 1.4, o: 0.1 } })!;
    expect(near.hips.o).toBeGreaterThan(far.hips.o);
    expect(near.hips.o).toBeGreaterThan(0.3);
  });
  it("sits back: leaning away, the shoulders end up further from the wall than the hips", () => {
    const t = tuckBody({ ...base, hands: { y: 1.7, o: 0.1 }, preferredLean: -0.4 })!;
    expect(t.lean).toBeLessThan(0);
    expect(t.shoulders.o).toBeGreaterThan(t.hips.o + 0.1);
  });
  it("has the hips above the feet and the shoulders above the hips", () => {
    for (const handsY of [1.3, 1.6, 1.9, 2.2]) {
      const t = tuckBody({ ...base, hands: { y: handsY, o: 0.1 } })!;
      expect(t.hips.y).toBeGreaterThan(base.feet.y);
      expect(t.shoulders.y).toBeGreaterThan(t.hips.y);
    }
  });
  it("copes with a wall leaning back (the hands further in than the feet) by tucking out and leaning in", () => {
    const slab = tuckBody({ ...base, hands: { y: 1.8, o: -0.7 } })!;
    expect(slab).not.toBeNull();
    expect(slab.hips.o).toBeGreaterThan(-0.2);
  });
  it("gives up (null) when the hands are out of any reach", () => {
    expect(tuckBody({ ...base, hands: { y: 4, o: 0 } })).toBeNull();
  });
});
