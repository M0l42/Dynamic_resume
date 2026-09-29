import { describe, expect, it } from "vitest";
import {
  CLIMB_DIRECTIONS,
  bodyCenter,
  elapsedSeconds,
  grab,
  initClimb,
  pickInDirection,
  reachableHolds,
  reachableStates,
  solveDirections,
  type Route,
} from "./logic";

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

  it("moves the lower hand going up, and a clearly trailing hand on a traverse", () => {
    // Hold 2 (0,4): hands level at y=2, so the farther one (right, at (1,2)) moves.
    const s = grab(route, initClimb(route, 0), 2, 100);
    expect(s).toMatchObject({ left: 0, right: 2 });
    // Hold 3 (2,4): the left hand (0,2) is both lower and far behind, so it moves.
    const s2 = grab(route, s, 3, 200);
    expect(s2).toMatchObject({ left: 3, right: 2 });
  });

  it("lets a traverse progress: the trailing hand leapfrogs instead of staying behind", () => {
    // Level traverse to the right: with "lower hand moves", the hand left behind never
    // moved and the climber got stranded after two holds.
    const traverse: Route = {
      holds: [0, 1, 2, 3, 4, 5].map((x) => ({ x, y: 0 })),
      start: [0, 1],
      top: 5,
      reach: 1.9,
    };
    let s = initClimb(traverse, 0);
    for (let i = 0; i < 6 && s.finishedAt === null; i++) {
      const pick = pickInDirection(traverse, s, CLIMB_DIRECTIONS.right);
      expect(pick).not.toBeNull();
      s = grab(traverse, s, pick!, i);
    }
    expect(s.finishedAt).not.toBeNull();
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

describe("solveDirections / reachableStates", () => {
  // A route that needs sideways moves: a level traverse right, then the top hold up at the end.
  const zigzag: Route = {
    holds: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
      { x: 4, y: 0 },
      { x: 4.4, y: 1.2 },
    ],
    start: [0, 1],
    top: 5,
    reach: 1.9,
  };

  it("finds a keyboard sequence to the top, and Up alone can't do it", () => {
    const path = solveDirections(zigzag, initClimb(zigzag, 0));
    expect(path).not.toBeNull();
    expect(path).toContain("right");
    expect(pickInDirection(zigzag, initClimb(zigzag, 0), CLIMB_DIRECTIONS.up)).toBeNull();
  });

  it("returns null when the top is unreachable", () => {
    const cut: Route = { ...zigzag, holds: zigzag.holds.map((h, i) => (i === 5 ? { x: 9, y: 9 } : h)) };
    expect(solveDirections(cut, initClimb(cut, 0))).toBeNull();
  });

  it("lists every state a keyboard player can reach", () => {
    const states = reachableStates(zigzag);
    expect(states.length).toBeGreaterThan(1);
    expect(states[0]).toMatchObject({ left: 0, right: 1 });
  });
});
