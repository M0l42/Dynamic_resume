import { describe, expect, it } from "vitest";
import { CLIMB_DIRECTIONS, grab, initClimb, pickInDirection, reachableStates, solveDirections } from "../games/climb/logic";
import { hang, move } from "../games/climb/grip";
import { BLOC_PARK, BLOC_PARK_CENTER, BLOC_PARK_RADIUS, GRADES } from "./blocPark";
import { BOULDERS, BOULDER_PITCHES, boulderRadius } from "./boulders";
import type { Pitch } from "./climbing";
import { PLAN } from "./plan";
import { MOUNTAIN } from "./worldPlan";

const pitches = BOULDER_PITCHES.filter((p) => p.grade);
const flat = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!);

/** Climbs a problem's solution at `perMove` seconds a move (resting on jugs if `rests`): "sent" or "fell". */
function attempt(p: Pitch, perMove: number, rests: boolean): "sent" | "fell" {
  const r = p.route;
  const c = p.grade!.grip;
  const jugs = new Set(p.jugs ?? []);
  let s = initClimb(r, 0);
  let grip = 1;
  for (const d of solveDirections(r, s)!) {
    const onJug = jugs.has(s.left) || jugs.has(s.right);
    if (rests && onJug) while (grip < 0.95) grip = hang(grip, 0.1, c, true);
    grip = move(hang(grip, perMove, c, onJug), c);
    if (grip <= 0) return "fell";
    s = grab(r, s, pickInDirection(r, s, CLIMB_DIRECTIONS[d])!, 0);
  }
  return "sent";
}

describe("the bloc park (M5)", () => {
  it("grades seven boulders N1 to N7, each with its own hold color, and Nathan's story on each", () => {
    expect(GRADES.map((g) => g.name)).toEqual(["N1", "N2", "N3", "N4", "N5", "N6", "N7"]);
    expect(new Set(GRADES.map((g) => g.color)).size).toBe(7);
    expect(GRADES[4]!.nathan.en).toMatch(/first N5/);
    expect(GRADES.slice(5).every((g) => /project/.test(g.nathan.en))).toBe(true);
  });

  it("climbs in order: a grade's moves are its moves, no shortcuts, never a trap", () => {
    let last = 0;
    for (const p of pitches) {
      const path = solveDirections(p.route, initClimb(p.route, 0))!;
      expect(path.length, p.id).toBe(p.route.holds.length - 2);
      expect(path.length, `${p.id} is longer than the grade below`).toBeGreaterThan(last);
      last = path.length;
      for (const s of reachableStates(p.route)) expect(solveDirections(p.route, s)).not.toBeNull();
    }
  });

  it("needs sideways moves from N2 up: spamming Up gets you stuck", () => {
    for (const p of pitches.slice(1)) {
      let s = initClimb(p.route, 0);
      for (let i = 0; i < p.route.holds.length; i++) {
        const k = pickInDirection(p.route, s, CLIMB_DIRECTIONS.up);
        if (k === null) break;
        s = grab(p.route, s, k, 1);
      }
      expect(s.finishedAt, p.id).toBeNull();
    }
  });

  it("pumps harder by grade: a slow climber tops N4, a steady one N5 (Nathan's grade), only a quick one N6–N7", () => {
    const results = (perMove: number, rests: boolean) => pitches.map((p) => attempt(p, perMove, rests));
    expect(results(0.9, false)).toEqual(["sent", "sent", "sent", "sent", "fell", "fell", "fell"]);
    expect(results(0.6, false)).toEqual(["sent", "sent", "sent", "sent", "sent", "fell", "fell"]);
    expect(results(0.35, true)).toEqual(Array(7).fill("sent"));
  });

  it("stands west of the trail, clear of it, the mountain, the practice boulders and each other", () => {
    for (const b of BLOC_PARK) {
      expect(Math.abs(b.center[0])).toBeGreaterThan(PLAN.trail.width / 2 + 6);
      expect(flat(b.center, MOUNTAIN.center)).toBeGreaterThan(MOUNTAIN.radius + 3);
      expect(flat(b.center, BLOC_PARK_CENTER)).toBeCloseTo(BLOC_PARK_RADIUS, 5);
      for (const o of PLAN.exhibits) expect(flat(b.center, o.position), o.id).toBeGreaterThan(5);
      for (const c of BOULDERS) if (c !== b) expect(flat(b.center, c.center), c.id).toBeGreaterThan(boulderRadius(b) + boulderRadius(c));
    }
  });
});
