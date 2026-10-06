import { describe, expect, it } from "vitest";
import { Locomotion, SPRINT_FROM } from "./avatarMotion";

const run = (loco: Locomotion, seconds: number, move: Parameters<Locomotion["update"]>[1]) => {
  let play = loco.update(0, move);
  for (let t = 0; t < seconds * 60; t++) play = loco.update(1 / 60, move);
  return play;
};

describe("avatar motion", () => {
  it("stands idle", () => {
    expect(run(new Locomotion(), 1, { forward: 0, vy: 0 }).clip).toBe("Idle_Loop");
  });

  it("jogs, then sprints past the threshold", () => {
    expect(run(new Locomotion(), 1, { forward: 5.5, vy: 0 }).clip).toBe("Jog_Fwd_Loop");
    expect(run(new Locomotion(), 1, { forward: SPRINT_FROM + 1, vy: 0 }).clip).toBe("Sprint_Loop");
  });

  it("plays the stride backwards when backing up, and faster the faster you go", () => {
    expect(run(new Locomotion(), 1, { forward: -5, vy: 0 }).timeScale).toBeLessThan(0);
    const slow = run(new Locomotion(), 1, { forward: 2, vy: 0 }).timeScale;
    const quick = run(new Locomotion(), 1, { forward: 5, vy: 0 }).timeScale;
    expect(quick).toBeGreaterThan(slow);
  });

  it("walks with the tray held out, and stands holding it still", () => {
    expect(run(new Locomotion(), 1, { forward: 4, vy: 0, carrying: true }).clip).toBe("Walk_Carry_Loop");
    const standing = run(new Locomotion(), 1, { forward: 0, vy: 0, carrying: true });
    expect(standing).toMatchObject({ clip: "Walk_Carry_Loop", timeScale: 0 });
  });

  it("takes off, loops in the air, and lands", () => {
    const loco = new Locomotion();
    expect(loco.update(1 / 60, { forward: 0, vy: 5 }).clip).toBe("Jump_Start");
    expect(run(loco, 0.5, { forward: 0, vy: 3 }).clip).toBe("Jump_Loop");
    expect(loco.update(1 / 60, { forward: 0, vy: 0 }).clip).toBe("Jump_Land");
    expect(run(loco, 1, { forward: 0, vy: 0 }).clip).toBe("Idle_Loop");
  });

  it("goes straight to the air loop when stepping off a ledge", () => {
    expect(new Locomotion().update(1 / 60, { forward: 3, vy: -4 }).clip).toBe("Jump_Loop");
  });
});
