import { describe, expect, it } from "vitest";
import { initClimb, solveDirections } from "../games/climb/logic";
import { makeRoute } from "./climbing";

describe("routes with a long traverse", () => {
  const route = makeRoute(0, 1, [{ kind: "up", height: 2 }, { kind: "traverse", dx: 9 }, { kind: "up", height: 3 }]);
  const plain = makeRoute(0, 1, [{ kind: "up", height: 2 }, { kind: "traverse", dx: 2.4 }, { kind: "up", height: 3 }]);

  it("gets a second, lower line of ordinary holds under the traverse", () => {
    const traverseY = Math.max(...route.holds.slice(0, route.top + 1).filter((h) => h.x > 1).map((h) => h.y));
    const lower = route.holds.slice(route.top + 1);
    expect(lower.length).toBeGreaterThanOrEqual(3);
    for (const h of lower) expect(h.y).toBeLessThan(traverseY - 1.2);
  });
  it("keeps the route's own holds, start and top where they were (the extras come after)", () => {
    const without = makeRoute(0, 1, [{ kind: "up", height: 2 }, { kind: "traverse", dx: 2.4 }, { kind: "up", height: 3 }]);
    expect(route.start).toEqual([0, 1]);
    expect(route.top).toBeLessThan(route.holds.length - 1);
    expect(route.holds[route.top]!.y).toBeGreaterThan(route.holds[0]!.y + 4);
    expect(without.holds.length - 1).toBe(without.top);
  });
  it("leaves short traverses alone", () => {
    expect(plain.holds.length - 1).toBe(plain.top);
  });
  it("is still solvable to the top", () => {
    const path = solveDirections(route, initClimb(route, 0));
    expect(path).not.toBeNull();
  });
});
