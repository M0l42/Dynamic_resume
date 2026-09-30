import { describe, expect, it } from "vitest";
import { CLIMB_DIRECTIONS, grab, initClimb, pickInDirection, reachableStates, solveDirections } from "../games/climb/logic";
import {
  SHELF_Y,
  SUMMIT_PEAK,
  SUMMIT_Y,
  axisAt,
  ARENA_SECTOR,
  SHELF_ROCKS,
  SHELF_TREES,
  shelfWidth,
  baseRadius,
  WALL,
  buildMountainMesh,
  profileRadius,
  surfacePoint,
  upperRadius,
} from "./mountain";
import { BOULDERS, boulderVertices } from "./boulders";
import { PITCHES } from "./pitches";
import { VALLEY_CENTER } from "./worldPlan";

describe.each(PITCHES.map((p) => [p.id, p] as const))("pitch %s", (_id, pitch) => {
  const route = pitch.route;

  // The bloc park's graded problems have their own rules (N1 is a plain climb straight up): blocPark.test.ts.
  it.skipIf(pitch.grade?.name === "N1")("can't be climbed by spamming Up: it needs sideways moves", () => {
    let s = initClimb(route, 0);
    for (let i = 0; i < route.holds.length; i++) {
      const pick = pickInDirection(route, s, CLIMB_DIRECTIONS.up);
      if (pick === null) break;
      s = grab(route, s, pick, i);
    }
    expect(s.finishedAt).toBeNull();
  });

  it.skipIf(pitch.grade?.name === "N1")("can be topped with the keyboard, using sideways moves", () => {
    const path = solveDirections(route, initClimb(route, 0));
    expect(path).not.toBeNull();
    expect(path!.some((d) => d === "left" || d === "right")).toBe(true);
  });

  it("never traps a keyboard player: from every reachable position the top is still reachable", () => {
    const states = reachableStates(route);
    for (const s of states) expect(solveDirections(route, s), `stuck at hands ${s.left}/${s.right}`).not.toBeNull();
  });

  it("puts every hold on the rock, facing out", () => {
    for (const h of route.holds) {
      const onRock = pitch.surface.point(h.x, h.y, 0);
      const hold = pitch.surface.point(h.x, h.y, 0.12);
      expect(Math.hypot(hold[0] - onRock[0], hold[1] - onRock[1], hold[2] - onRock[2])).toBeCloseTo(0.12, 5);
      expect(pitch.surface.frame(h.x, h.y).up[1]).toBeGreaterThan(0.3); // "up" really goes up
    }
  });

  it("starts from a walkable spot in front of the rock and tops out higher up", () => {
    expect(pitch.top[1]).toBeGreaterThan(pitch.base[1] + 1.5);
  });
});

describe("the mountain route", () => {
  const mountain = PITCHES.find((p) => p.id === "mountain")!;

  it("goes around the mountain, not straight up", () => {
    const xs = mountain.route.holds.map((h) => h.x);
    const aroundMeters = Math.max(...xs) - Math.min(...xs);
    expect(aroundMeters).toBeGreaterThan(15);
    // Some traverses go left, not only right.
    const path = solveDirections(mountain.route, initClimb(mountain.route, 0))!;
    expect(path).toContain("left");
  });

  it("starts on the shelf and ends at the summit", () => {
    const first = mountain.route.holds[0]!;
    const top = mountain.route.holds[mountain.route.top]!;
    expect(first.y).toBeGreaterThan(SHELF_Y);
    expect(top.y).toBeGreaterThan(SUMMIT_Y - 1);
    expect(top.y).toBeLessThanOrEqual(SUMMIT_Y);
  });

  it("meets different faces on the way: slabs lean back, the overhang leans out", () => {
    const leanAt = (y: number) => mountain.surface.frame(0, y).out[1]; // + = slab faces the sky, - = overhang faces the ground
    expect(leanAt(18)).toBeGreaterThan(0.4); // slab
    expect(leanAt(24.5)).toBeLessThan(-0.1); // dévers
    expect(Math.abs(leanAt(11))).toBeLessThan(0.2); // near-vertical
  });
});

describe("the mountain shape", () => {
  it("is steeper than walkable (45°) everywhere except the shelf and the summit", () => {
    for (let th = 0; th < Math.PI * 2; th += 0.1) {
      for (let y = SHELF_Y + 0.5; y < SUMMIT_Y - 0.5; y += 0.5) {
        const a = surfacePoint(th, y);
        const b = surfacePoint(th, y + 0.5);
        const horizontal = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const slopeDeg = (Math.atan2(0.5, horizontal) * 180) / Math.PI;
        expect(slopeDeg, `θ=${th.toFixed(1)} y=${y}`).toBeGreaterThan(45);
      }
    }
  });

  it("builds a closed, outward-facing mesh", () => {
    const { positions, indices } = buildMountainMesh(32);
    expect(indices.length % 3).toBe(0);
    let outward = 0;
    let checked = 0;
    const P = (n: number) => ({ x: positions[n * 3]!, y: positions[n * 3 + 1]!, z: positions[n * 3 + 2]! });
    for (let t = 0; t < indices.length; t += 3 * 7) {
      const a = P(indices[t]!);
      const b = P(indices[t + 1]!);
      const c = P(indices[t + 2]!);
      const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
      const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
      const n = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
      const axis = axisAt((a.y + b.y + c.y) / 3);
      const away = { x: (a.x + b.x + c.x) / 3 - axis[0], z: (a.z + b.z + c.z) / 3 - axis[2] };
      // Side faces point away from the axis; flat faces (shelf, summit) point up.
      const flat = Math.abs(n.y) > Math.hypot(n.x, n.z) * 3;
      const ok = flat ? n.y > 0 : n.x * away.x + n.z * away.z > 0;
      if (ok) outward++;
      checked++;
    }
    expect(outward / checked).toBeGreaterThan(0.98);
  });

  it("ends in a peak that leaves the summit landing clear", () => {
    const top = PITCHES.find((p) => p.id === "mountain")!.top;
    const { base, mid, apex } = SUMMIT_PEAK;
    // The landing stays clear of the horn's foot.
    for (const v of base) expect(Math.hypot(top[0] - v[0], top[2] - v[2])).toBeGreaterThan(3);
    // Every line up the horn (foot → shoulder → tip) is steeper than walkable.
    const steep = (lo: number[], hi: number[]) => Math.atan2(hi[1]! - lo[1]!, Math.hypot(hi[0]! - lo[0]!, hi[2]! - lo[2]!));
    for (const v of base) expect(steep(v, apex)).toBeGreaterThan(Math.PI / 4);
    for (const v of mid) expect(steep(v, apex)).toBeGreaterThan(Math.PI / 4);
    // It stands on the summit: its foot doesn't hang past the rim.
    const axis = axisAt(SUMMIT_Y);
    for (const v of base) {
      const th = Math.atan2(-(v[0] - axis[0]), v[2] - axis[2]);
      expect(Math.hypot(v[0] - axis[0], v[2] - axis[2])).toBeLessThan(upperRadius(th, SUMMIT_Y));
    }
    // It's off to one side: the summit is lopsided, not a centered cone.
    expect(Math.hypot(apex[0] - axis[0], apex[2] - axis[2])).toBeGreaterThan(6);
  });

  it("keeps a shelf all the way around: wide on the south (the arena), a ledge on the north", () => {
    for (let th = 0; th < Math.PI * 2; th += 0.05) expect(shelfWidth(th), `θ=${th.toFixed(2)}`).toBeGreaterThan(1.5);
    expect(shelfWidth(0)).toBeGreaterThan(10); // the arena side
    expect(shelfWidth(Math.PI)).toBeLessThan(shelfWidth(0) / 2); // the north wall
  });

  it("raises spurs and pinnacles from the shelf, clear of the arena, the route and the cliff edge", () => {
    const kinds = SHELF_ROCKS.map((r) => r.kind);
    expect(kinds.filter((k) => k === "spur").length).toBeGreaterThanOrEqual(2);
    expect(kinds.filter((k) => k === "pinnacle").length).toBeGreaterThanOrEqual(2);
    const mountain = PITCHES.find((p) => p.id === "mountain")!;
    const holds = mountain.route.holds.map((h) => mountain.surface.point(h.x, h.y, 0.12));
    for (const r of SHELF_ROCKS) {
      const wrapped = Math.atan2(Math.sin(r.theta - ARENA_SECTOR.center), Math.cos(r.theta - ARENA_SECTOR.center));
      expect(Math.abs(wrapped)).toBeGreaterThan(ARENA_SECTOR.halfWidth);
      const top = Math.max(...r.vertices.map((v) => v[1]));
      for (const v of r.vertices) {
        // Stands on the shelf: never hangs past the cliff band's edge.
        const phi = Math.atan2(-(v[0] - VALLEY_CENTER[0]), v[2] - VALLEY_CENTER[2]);
        expect(Math.hypot(v[0] - VALLEY_CENTER[0], v[2] - VALLEY_CENTER[2])).toBeLessThan(baseRadius(phi, SHELF_Y));
        // Doesn't bury or hide a hold.
        for (const h of holds) if (h[1] < top + 1) expect(Math.hypot(h[0] - v[0], h[2] - v[2])).toBeGreaterThan(2);
      }
      // Not in front of the mountain route's start.
      for (const v of r.vertices) expect(Math.hypot(v[0] - mountain.base[0], v[2] - mountain.base[2])).toBeGreaterThan(4);
    }
  });

  it("grows a few trees on the shelf, clear of the arena, the rocks and the bloc park", () => {
    expect(SHELF_TREES.length).toBeGreaterThanOrEqual(2); // sparse by design; the bloc park took two spots
    for (const t of SHELF_TREES) {
      expect(t.position[1]).toBe(SHELF_Y);
      const phi = Math.atan2(-(t.position[0] - VALLEY_CENTER[0]), t.position[2] - VALLEY_CENTER[2]);
      expect(Math.hypot(t.position[0] - VALLEY_CENTER[0], t.position[2] - VALLEY_CENTER[2])).toBeLessThan(baseRadius(phi, SHELF_Y) - 1);
      const upper = Math.atan2(-(t.position[0] - axisAt(SHELF_Y)[0]), t.position[2] - axisAt(SHELF_Y)[2]);
      expect(Math.abs(Math.atan2(Math.sin(upper), Math.cos(upper)))).toBeGreaterThan(ARENA_SECTOR.halfWidth);
      for (const r of SHELF_ROCKS) for (const v of r.vertices) expect(Math.hypot(t.position[0] - v[0], t.position[2] - v[2])).toBeGreaterThan(1);
    }
  });

  it("keeps the bouldering wall's top flush with the shelf", () => {
    expect(WALL.center[1] + WALL.size[1] / 2).toBeCloseTo(SHELF_Y, 5);
    expect(profileRadius(SHELF_Y)).toBeGreaterThan(upperRadius(0, SUMMIT_Y));
  });
});

describe("practice boulders", () => {
  // (Graded boulders jump you off the top instead: blocPark.test.ts.)
  it.each(BOULDERS.filter((b) => !b.grade).map((b) => [b.id, b] as const))("%s: holds sit inside its face, the landing on its top", (id, b) => {
    const pitch = PITCHES.find((p) => p.id === id)!;
    for (const h of pitch.route.holds) {
      expect(Math.abs(h.x)).toBeLessThan(b.width / 2 - 0.3);
      expect(h.y).toBeGreaterThan(0.5);
      expect(h.y).toBeLessThan(b.height);
    }
    // Landing: above the flat top, inside the hull's footprint.
    expect(pitch.top[1]).toBeGreaterThan(b.height);
    const hull = boulderVertices(b);
    const xs = hull.map((v) => v[0]);
    const zs = hull.map((v) => v[2]);
    expect(pitch.top[0]).toBeGreaterThan(Math.min(...xs));
    expect(pitch.top[0]).toBeLessThan(Math.max(...xs));
    expect(pitch.top[2]).toBeGreaterThan(Math.min(...zs));
    expect(pitch.top[2]).toBeLessThan(Math.max(...zs));
    // Base: in front of the face, off the rock.
    expect(Math.hypot(pitch.base[0] - b.center[0], pitch.base[2] - b.center[2])).toBeGreaterThan(b.depth / 2 + 1);
  });
});
