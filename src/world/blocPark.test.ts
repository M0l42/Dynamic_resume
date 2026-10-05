import { describe, expect, it } from "vitest";
import { CLIMB_DIRECTIONS, grab, initClimb, pickInDirection, reachableStates, solveDirections } from "../games/climb/logic";
import { hang, move } from "../games/climb/grip";
import { BLOC_PARK, GRADES } from "./blocPark";
import { BOULDERS, BOULDER_PITCHES, boulderRadius } from "./boulders";
import type { Pitch } from "./climbing";
import { ARENA_SECTOR, SHELF_ROCKS, SHELF_TREES, SHELF_Y, shelfWidth, surfacePoint } from "./mountain";
import { VALLEY_CENTER } from "./valley";
import { MOUNTAIN } from "./worldPlan";

/** On the shelf: between the upper mountain's foot and the cliff edge, at that angle. */
function onShelf(x: number, z: number): boolean {
  const theta = Math.atan2(-(x - VALLEY_CENTER[0]), z - VALLEY_CENTER[2]);
  const foot = surfacePoint(theta, SHELF_Y + 1e-6);
  const inner = Math.hypot(foot[0] - VALLEY_CENTER[0], foot[2] - VALLEY_CENTER[2]);
  const r = Math.hypot(x - VALLEY_CENTER[0], z - VALLEY_CENTER[2]);
  return r > inner + 0.5 && r < inner + shelfWidth(theta) - 0.2;
}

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
  it("grades seven boulders N1 to N7, each with its own hold color", () => {
    expect(GRADES.map((g) => g.name)).toEqual(["N1", "N2", "N3", "N4", "N5", "N6", "N7"]);
    expect(new Set(GRADES.map((g) => g.color)).size).toBe(7);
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

  it("stands round the mountain's shelf: off the arena, backed to the cliff edge, clear of its rocks, trees and each other", () => {
    for (const b of BLOC_PARK) {
      const p = pitches.find((q) => q.id === b.id)!;
      const [dx, dz] = [b.center[0] - MOUNTAIN.center[0], b.center[2] - MOUNTAIN.center[2]];
      const theta = Math.atan2(-dx, dz);
      expect(Math.abs(theta), `${b.id} is in the target arena`).toBeGreaterThan(ARENA_SECTOR.halfWidth + 0.1);
      expect(b.center[1]).toBe(SHELF_Y);
      // Its back, its start spot and its landing are all on the shelf.
      const back = [b.center[0] - Math.sin(b.yaw) * (b.depth / 2), 0, b.center[2] - Math.cos(b.yaw) * (b.depth / 2)];
      for (const [what, pt] of [["back", back], ["start", p.base], ["landing", p.top]] as const)
        expect(onShelf(pt[0]!, pt[2]!), `${b.id}: its ${what} is off the shelf`).toBe(true);
      for (const r of SHELF_ROCKS) {
        const n = r.vertices.length;
        const c = [r.vertices.reduce((a, v) => a + v[0], 0) / n, 0, r.vertices.reduce((a, v) => a + v[2], 0) / n];
        expect(flat(b.center, c), `${b.id} vs a shelf ${r.kind}`).toBeGreaterThan(boulderRadius(b) + 1.5);
      }
      for (const t of SHELF_TREES) expect(flat(b.center, t.position), `${b.id} vs a shelf tree`).toBeGreaterThan(boulderRadius(b) + t.size);
      for (const c of BOULDERS) if (c !== b) expect(flat(b.center, c.center), c.id).toBeGreaterThan(boulderRadius(b) + boulderRadius(c));
    }
  });

  it("puts its holds on the boulder, up on the shelf (not 8 m down inside the mountain)", () => {
    for (const p of pitches) {
      const b = BLOC_PARK.find((x) => x.id === p.id)!;
      for (const h of p.route.holds) {
        const [, y] = p.surface.point(h.x, h.y);
        expect(y, p.id).toBeGreaterThan(SHELF_Y);
        expect(y, p.id).toBeLessThan(SHELF_Y + b.height + 0.1);
      }
    }
  });

  it("jumps you off the top when you send one: you land at its foot, on the shelf", () => {
    for (const p of pitches) {
      expect(p.top[1], p.id).toBeLessThan(SHELF_Y + 7);
      expect(flat(p.top, p.base), p.id).toBeLessThan(7); // beside it, near where you started
    }
  });
});
