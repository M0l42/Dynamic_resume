import { describe, expect, it } from "vitest";
import { grab, initClimb, pickInDirection, reachableHolds } from "../games/climb/logic";
import { WALL_ROUTE } from "./layout";

describe("WALL_ROUTE", () => {
  it("can be topped by a keyboard player pressing only Up (no dead ends)", () => {
    let s = initClimb(WALL_ROUTE, 0);
    for (let step = 1; step <= WALL_ROUTE.holds.length && s.finishedAt === null; step++) {
      const pick = pickInDirection(WALL_ROUTE, s, { x: 0, y: 1 });
      expect(pick, `stuck after ${step - 1} moves`).not.toBeNull();
      s = grab(WALL_ROUTE, s, pick!, step);
    }
    expect(s.finishedAt).not.toBeNull();
  });

  it("never leaves a climber with nothing to grab (tap players can always move)", () => {
    // Explore every reachable hand position; each must offer at least one hold.
    const key = (l: number, r: number) => `${Math.min(l, r)}-${Math.max(l, r)}`;
    const seen = new Set<string>();
    const queue = [initClimb(WALL_ROUTE, 0)];
    while (queue.length) {
      const s = queue.pop()!;
      if (seen.has(key(s.left, s.right)) || s.finishedAt !== null) continue;
      seen.add(key(s.left, s.right));
      const options = reachableHolds(WALL_ROUTE, s);
      expect(options.length, `no holds from hands ${key(s.left, s.right)}`).toBeGreaterThan(0);
      for (const i of options) queue.push(grab(WALL_ROUTE, s, i, 1));
    }
  });
});
