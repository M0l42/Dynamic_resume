import { describe, expect, it } from "vitest";
import { BLINK_COST, LOST, RECHARGE, STONES, THRESHOLDS, init, step, type Gauntlet, type Input } from "./logic";

const DT = 1 / 60;
const run = (g: Gauntlet, seconds: number, input: (g: Gauntlet, t: number) => Input) => {
  const events: string[] = [];
  for (let t = 0; t < seconds; t += DT) events.push(...step(g, DT, input(g, t)));
  return events;
};

describe("gauntlet", () => {
  it("lights a stone at each of the project's thresholds as you concentrate", () => {
    const g = init(3);
    const lit: number[] = [];
    run(g, 2, () => ({ focus: true, blink: false }));
    for (let t = 0; t < 10 && !g.charged; t += DT) {
      const before = g.stones;
      step(g, DT, { focus: true, blink: false });
      if (g.stones > before) lit.push(g.attention);
      // Keep what's lit: blink whenever focus is about to be lost.
      if (g.attention < LOST + 5 && g.stones > g.locked) step(g, 0, { focus: true, blink: true });
    }
    expect(g.charged).toBe(true);
    expect(g.stones).toBe(STONES);
    lit.forEach((a, i) => expect(a).toBeGreaterThanOrEqual(THRESHOLDS[i]!));
  });

  it("loses the unlocked stones when focus drops, keeps the locked ones", () => {
    const g = init(5);
    Object.assign(g, { attention: 45, stones: 2, locked: 0 });
    step(g, 0, { focus: false, blink: true }); // lock both
    expect(g.locked).toBe(2);
    expect(g.attention).toBeCloseTo(45 - BLINK_COST, 0);
    Object.assign(g, { attention: 55, stones: 3 });
    run(g, 3, () => ({ focus: false, blink: false })); // let go: attention falls
    expect(g.attention).toBeLessThan(LOST);
    expect(g.stones).toBe(2);
  });

  it("snaps once charged, then needs to recharge before it can charge again", () => {
    const g = init(7);
    Object.assign(g, { attention: 80, stones: STONES, charged: true });
    expect(step(g, DT, { focus: false, blink: true })).toEqual(["snap"]);
    expect(g.stones).toBe(0);
    expect(g.charged).toBe(false);
    // Concentrating does nothing while it recharges.
    run(g, RECHARGE - 1, () => ({ focus: true, blink: false }));
    expect(g.stones).toBe(0);
    run(g, 12, () => ({ focus: true, blink: false }));
    expect(g.stones).toBeGreaterThan(0);
  });

  it("is noisy like the headset: the same focus doesn't give the same attention twice", () => {
    const [a, b] = [init(1), init(2)];
    run(a, 1.5, () => ({ focus: true, blink: false }));
    run(b, 1.5, () => ({ focus: true, blink: false }));
    expect(a.attention).not.toBeCloseTo(b.attention, 3);
  });
});
