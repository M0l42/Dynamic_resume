import { describe, expect, it } from "vitest";
import { bodyCenter, elapsedSeconds, grab, initClimb, pickInDirection, reachableHolds, type Route } from "./logic";

//   y
//   6 |        4(top)
//   4 |   2         3
//   2 |   0    1          5 (far right, out of reach)
//     +-------------------- x
const route: Route = {
  holds: [
    { x: 0, y: 2 },
    { x: 1, y: 2 },
    { x: 0, y: 4 },
    { x: 2, y: 4 },
    { x: 1, y: 6 },
    { x: 6, y: 2 },
  ],
  start: [0, 1],
  top: 4,
  reach: 2.5,
};

describe("climb logic", () => {
  it("starts on the two start holds, body at their midpoint", () => {
    const s = initClimb(route, 0);
    expect(s).toMatchObject({ left: 0, right: 1, finishedAt: null });
    expect(bodyCenter(route, s)).toEqual({ x: 0.5, y: 2 });
  });

  it("only offers holds within reach that are not already held", () => {
    const s = initClimb(route, 0);
    expect(reachableHolds(route, s)).toEqual([2, 3]);
  });

  it("moves the lower hand when grabbing", () => {
    const s = grab(route, initClimb(route, 0), 2, 100);
    // Both start holds are at y=2, so the left hand (tie → left) moves.
    expect(s).toMatchObject({ left: 2, right: 1 });
    const s2 = grab(route, s, 3, 200);
    expect(s2).toMatchObject({ left: 2, right: 3 });
  });

  it("ignores unreachable and already-held holds", () => {
    const s = initClimb(route, 0);
    expect(grab(route, s, 5, 1)).toBe(s);
    expect(grab(route, s, 0, 1)).toBe(s);
    expect(grab(route, s, 4, 1)).toBe(s); // top is too far from the start
  });

  it("finishes on the top hold and freezes the timer", () => {
    let s = initClimb(route, 1000);
    s = grab(route, s, 2, 2000);
    s = grab(route, s, 3, 3000);
    s = grab(route, s, 4, 4500);
    expect(s.finishedAt).toBe(4500);
    expect(elapsedSeconds(s, 99_999)).toBe(3.5);
    expect(reachableHolds(route, s)).toEqual([]);
  });

  it("picks holds by direction for keyboard play", () => {
    const s = initClimb(route, 0);
    expect(pickInDirection(route, s, { x: 0, y: 1 })).toBe(2); // up → the straight-up hold
    expect(pickInDirection(route, s, { x: 1, y: 1 })).toBe(3); // up-right
    expect(pickInDirection(route, s, { x: 0, y: -1 })).toBeNull(); // nothing below
    expect(pickInDirection(route, s, { x: 0, y: 0 })).toBeNull();
  });
});
