import { describe, expect, it } from "vitest";
import { DURATION, MAX_SPEED, init, step } from "./treadmill";

const DT = 1 / 60;
const idle = { press: false, start: false, away: false };
/** A runner tapping `perSecond` times a second for the whole run. */
function run(perSecond: number) {
  const r = init();
  step(r, DT, { ...idle, start: true });
  let n = 0;
  for (let t = 0; r.phase === "running" && t < 60; t += DT, n++) step(r, DT, { ...idle, press: Math.floor(t * perSecond) > Math.floor((t - DT) * perSecond) });
  return r;
}

describe("the treadmill", () => {
  it("waits for E, then runs for 30 s and stops", () => {
    const r = init();
    expect(step(r, DT, idle)).toEqual([]);
    expect(step(r, DT, { ...idle, start: true })).toEqual(["start"]);
    expect(r.phase).toBe("running");
    expect(run(5).phase).toBe("done");
    expect(run(5).t).toBeGreaterThanOrEqual(DURATION);
  });

  it("faster tapping runs farther, and never past the top speed", () => {
    const [none, slow, fast, mash] = [0, 2, 5, 20].map((n) => run(n).dist);
    expect(none).toBe(0);
    expect(slow).toBeGreaterThan(30);
    expect(fast).toBeGreaterThan(slow! * 1.5);
    expect(mash).toBeLessThanOrEqual(MAX_SPEED * DURATION);
  });

  it("stops when you walk away", () => {
    const r = init();
    step(r, DT, { ...idle, start: true });
    expect(step(r, DT, { ...idle, away: true })).toEqual(["gave-up"]);
    expect(r.phase).toBe("idle");
  });
});
