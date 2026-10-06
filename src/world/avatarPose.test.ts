import { describe, expect, it } from "vitest";
import { initialPose, stepPose } from "./avatarPose";

const settle = (forward: number, vy = 0, seconds = 1) => {
  const s = initialPose();
  let pose = stepPose(s, { forward, vy }, 0, 0);
  for (let t = 0; t < seconds * 60; t++) pose = stepPose(s, { forward, vy }, 1 / 60, t / 60);
  return { s, pose };
};

describe("avatar pose", () => {
  it("stands with the limbs still", () => {
    const { pose } = settle(0);
    expect(pose.legL).toBeCloseTo(0);
    expect(pose.armL).toBeCloseTo(0);
    expect(pose.lean).toBeCloseTo(0);
  });

  it("swings the legs against each other while walking", () => {
    const s = initialPose();
    let max = 0;
    for (let t = 0; t < 120; t++) {
      const p = stepPose(s, { forward: 5.5, vy: 0 }, 1 / 60, t / 60);
      expect(p.legL).toBeCloseTo(-p.legR, 5);
      expect(p.armL).toBeCloseTo(-p.armR, 5);
      max = Math.max(max, Math.abs(p.legL));
    }
    expect(max).toBeGreaterThan(0.4);
  });

  it("leans further into a run than a walk", () => {
    expect(settle(9).pose.lean).toBeGreaterThan(settle(5.5).pose.lean);
  });

  it("runs the stride backwards when backing up", () => {
    const fwd = initialPose();
    const back = initialPose();
    for (let t = 0; t < 20; t++) {
      stepPose(fwd, { forward: 5, vy: 0 }, 1 / 60, 0);
      stepPose(back, { forward: -5, vy: 0 }, 1 / 60, 0);
    }
    expect(fwd.phase).toBeGreaterThan(0);
    expect(back.phase).toBeLessThan(0);
  });

  it("throws the arms up in the air and drops the stride", () => {
    const { s, pose } = settle(5, 4);
    expect(s.air).toBeGreaterThan(0.9);
    expect(pose.armL).toBeLessThan(-1.5);
    expect(pose.bob).toBeCloseTo(0);
  });
});
