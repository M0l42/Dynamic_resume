import { describe, expect, it } from "vitest";
import { BASKET, PATH, init, leds, step, type Machine } from "./logic";

const DT = 1 / 60;
function runUntil(m: Machine, done: (m: Machine) => boolean, seconds = 30, press = false) {
  const events: string[] = [];
  for (let t = 0; t < seconds && !done(m); t += DT) events.push(...step(m, DT, press && t === 0));
  return events;
}

describe("shredder & laser cutter", () => {
  it("waits with the green LED on until you feed it a sheet", () => {
    const m = init();
    runUntil(m, () => false, 2);
    expect(m.phase).toBe("idle");
    expect(leds(m)).toEqual({ green: true, blue: false, red: false });
    expect(step(m, DT, true)).toEqual(["fed"]);
    expect(m.phase).toBe("homing");
  });

  it("homes X then Y into the limit switches, like homeMotors()", () => {
    const m = init();
    step(m, DT, true);
    const start = [...m.head];
    step(m, DT);
    expect(m.head[0]).toBeLessThan(start[0]!); // X moves first
    expect(m.head[1]).toBe(start[1]); // Y waits its turn
    runUntil(m, (s) => s.phase === "cutting");
    expect(m.head).toEqual([0, 0]);
  });

  it("burns a cross with the laser only on the cutting moves: four quarters", () => {
    const m = init();
    step(m, DT, true);
    runUntil(m, (s) => s.phase === "cutting");
    const burning = new Set<number>();
    runUntil(m, (s) => {
      if (s.laserOn) burning.add(s.move);
      return s.phase !== "cutting";
    });
    expect([...burning].sort()).toEqual(PATH.flatMap((p, i) => (p.laser ? [i] : [])));
    expect(m.cuts).toEqual([1, 1]);
    expect(m.head).toEqual([0, 0]); // back home
  });

  it("shreds with the blue LED on, then fills the basket until the red LED says it's full", () => {
    const m = init();
    for (let sheet = 1; sheet <= BASKET; sheet++) {
      step(m, DT, true);
      runUntil(m, (s) => s.phase === "shredding");
      expect(leds(m).blue).toBe(true);
      runUntil(m, (s) => s.phase !== "shredding");
      expect(m.sheets).toBe(sheet);
    }
    expect(m.phase).toBe("full");
    expect(leds(m)).toEqual({ green: false, blue: false, red: true });
    // Full, it stays full on its own: only E (emptying the basket) brings it back.
    runUntil(m, () => false, 3);
    expect(m.phase).toBe("full");
    expect(m.sheets).toBe(BASKET);
  });

  it("empties the basket on E when full", () => {
    const m = init();
    Object.assign(m, { phase: "full", sheets: BASKET });
    expect(step(m, DT, true)).toEqual(["emptied"]);
    expect(m.phase).toBe("idle");
    expect(m.sheets).toBe(0);
  });
});
