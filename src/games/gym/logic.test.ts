import { describe, expect, it } from "vitest";
import { BAR, FAILS, PER_REP, init, step, weight, zone } from "./logic";

const DT = 1 / 60;
const idle = { press: false, start: false, away: false };
/** A lifter who presses when the cursor is within `slack` of the middle (or mashes, if slack ≥ 1). */
function lift(slack: number, seconds = 60) {
  const s = init();
  step(s, DT, { ...idle, start: true });
  for (let t = 0; t < seconds && s.phase === "lifting"; t += DT) step(s, DT, { ...idle, press: Math.abs(s.cursor - 0.5) <= slack });
  return s;
}

describe("the gym", () => {
  it("good timing lifts reps, each adding 5 kg", () => {
    const s = lift(0.03, 10);
    expect(s.reps).toBeGreaterThan(5);
    expect(weight(s)).toBe(BAR + s.reps * PER_REP);
    expect(s.fails).toBe(0);
  });

  it("mashing fails out after three misses", () => {
    const s = lift(1);
    expect(s.phase).toBe("done");
    expect(s.fails).toBe(FAILS);
  });

  it("gets harder: the zone narrows, so a press a little off-centre stops counting", () => {
    expect(zone(0)).toBeGreaterThan(0.1);
    expect(zone(10)).toBeLessThan(0.1);
    // At 10 reps in, a press 0.1 off the middle is a failed rep.
    const s = init();
    step(s, DT, { ...idle, start: true });
    s.reps = 10;
    while (Math.abs(s.cursor - 0.6) > 0.01) step(s, DT, idle);
    expect(step(s, DT, { ...idle, press: true })).toEqual(["fail"]);
  });
});
