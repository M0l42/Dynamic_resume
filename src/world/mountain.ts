import { addScaled, cross, dot, flatSurface, makeRoute, norm, sub, type ClimbSurface, type Frame, type Pitch } from "./climbing";
import { VALLEY_CENTER } from "./valley";
import type { Prop, Vec3 } from "./worldPlan";

/**
 * The mountain: one continuous rock mass, defined by a single surface function that
 * drives the visual mesh, the collider, where the holds sit and how the climber leans.
 * Pure (no three.js), so the shape and the routes are unit-tested.
 *
 *                      ____ summit (flat, y 44): the finale (D9)
 *                    /      \      steep slab (~50°)
 *                   |        |     near-vertical band
 *                  (          )    overhang band (dévers)
 *                 /            \   slab (~55°, the "easy" part)
 *                |              |  vertical
 *    ___________ |______________|____   shelf (y 8): the fighting mini-game arena
 *   | cliff band  (the bouldering wall is bolted onto its south side)    |
 *   '-------------------------------------------------------------------'  ground
 *
 * The climb from the shelf spirals around the upper body: up, traverse right, up the
 * slab, traverse right, through the overhang, traverse left, up, traverse right, final
 * slab. Traverse holds sit below the climber's center, so spamming Up gets stuck.
 * Every face is steeper than the walker's 45° limit, so climbing is the only way up.
 */

/** Angle convention (as the ring road): θ = 0 faces south (+Z, toward spawn). */
const onCircle = (c: Vec3, theta: number, r: number, y: number): Vec3 => [c[0] - r * Math.sin(theta), y, c[2] + r * Math.cos(theta)];

// --- Shape -------------------------------------------------------------------------------

export const SHELF_Y = 8;
export const SUMMIT_Y = 44;
/** The upper body sits a little north, so the shelf is widest on the south (the arena). */
export const UPPER_CENTER: Vec3 = [VALLEY_CENTER[0], 0, VALLEY_CENTER[2] - 4];
/**
 * The upper body's axis leans north-west as it rises, so the summit sits off-center: the
 * west faces get steeper (they lean out), the east faces more slabby. Real peaks are
 * never turned on a lathe.
 */
const AXIS_LEAN: [number, number] = [-7, -3]; // meters of drift (x, z) from the shelf to the summit
export function axisAt(y: number): Vec3 {
  const t = Math.min(1, Math.max(0, (y - SHELF_Y) / (SUMMIT_Y - SHELF_Y)));
  // The drift speeds up with height: the lower faces (where the route starts) stay put,
  // the top hooks over.
  return [UPPER_CENTER[0] + AXIS_LEAN[0] * t ** 1.4, 0, UPPER_CENTER[2] + AXIS_LEAN[1] * t * t];
}

/** Signed angle difference, wrapped to (-π, π]. */
const angleTo = (theta: number, target: number) => Math.atan2(Math.sin(theta - target), Math.cos(theta - target));
const bump = (d: number, width: number) => Math.exp(-((d / width) ** 2));

/** Cliff band (ground → shelf): near-vertical, with gentle bulges. */
export function baseRadius(theta: number, y: number): number {
  const t = y / SHELF_Y;
  // Buttresses and gullies, so the cliff reads as rock rather than a drum.
  // One side of the cliff band bulges out more (north-east), another is cut back (south-
  // west), and the north-west buttress runs on down to the ground as a spur.
  const lobes = 0.05 * bump(angleTo(theta, -2.4), 0.6) - 0.035 * bump(angleTo(theta, 1.1), 0.4) + 0.12 * bump(angleTo(theta, 2.45), 0.42);
  return (41 - 1.5 * t) * (1 + lobes + 0.045 * Math.sin(4 * theta + 0.5) + 0.025 * Math.sin(9 * theta + 1.7) + 0.012 * Math.sin(17 * theta + 0.3 * y));
}

/** Upper-body radius by height: the faces a climber meets on the way up. */
const PROFILE: [number, number][] = [
  [8, 27], // foot of the upper body, on the shelf
  [14, 26.2], // near-vertical
  [22, 20.5], // slab, ~55°: the "easy" part
  [27, 22], // overhang band (dévers)
  [35, 19.5], // steep, near-vertical
  [44, 14.5], // final slab, ~55°, to the summit
];

export function profileRadius(y: number): number {
  return interpolate(PROFILE, y);
}

/**
 * The north face has its own profile: one big, steep wall straight up to the summit,
 * none of the south face's bands (slab, dévers...). Blended in around the north, so the
 * mountain shows a different outline from every side. The route side keeps PROFILE.
 */
const NORTH_PROFILE: [number, number][] = [
  [8, 32], // the shelf narrows to a ledge: the north wall runs nearly ground to summit
  [20, 29.5],
  [30, 25.5],
  [44, 17],
];
const NORTH = Math.PI; // θ of the north face
function northWeight(theta: number): number {
  return bump(angleTo(theta, NORTH), 0.9);
}
function interpolate(p: [number, number][], y: number): number {
  if (y <= p[0]![0]) return p[0]![1];
  for (let i = 1; i < p.length; i++) {
    const [y1, r1] = p[i]!;
    const [y0, r0] = p[i - 1]!;
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return p[p.length - 1]![1];
}

/** Ridges and bulges so it reads as a mountain, not a turned cylinder. */
export function upperRadius(theta: number, y: number): number {
  // The ridges twist only slowly with height: a fast twist would tilt every face (a
  // "vertical" band leaned back ~18°), so the shape's steepness comes from PROFILE.
  // Finer ribs (11θ) give the faces vertical ridges and gullies, like weathered rock.
  const t = (y - SHELF_Y) / (SUMMIT_Y - SHELF_Y);
  // A big buttress down the north-west flank (fading toward the top), and the upper
  // north-east swelling out, which stretches the summit that way. The swell only grows
  // with height: a bump that fell away above would leave a walkable ledge.
  const buttress = 0.26 * bump(angleTo(theta, 2.35), 0.3) * (1 - 0.35 * t) * (0.7 + 0.3 * Math.min(1, t * 4));
  const up = Math.min(1, Math.max(0, (y - 20) / 16));
  const shoulder = 0.13 * bump(angleTo(theta, -2.2), 0.5) * up * up * (3 - 2 * up);
  const w = northWeight(theta);
  const profile = profileRadius(y) * (1 - w) + interpolate(NORTH_PROFILE, y) * w;
  return (
    profile *
    (1 +
      buttress +
      shoulder +
      0.05 * Math.sin(3 * theta + 1.1) +
      0.03 * Math.sin(5 * theta + 0.07 * y + 0.7) +
      0.018 * Math.sin(11 * theta + 0.12 * y + 2))
  );
}

/** A point on the rock surface at angle θ and height y. */
export function surfacePoint(theta: number, y: number): Vec3 {
  return y <= SHELF_Y ? onCircle(VALLEY_CENTER, theta, baseRadius(theta, y), y) : onCircle(axisAt(y), theta, upperRadius(theta, y), y);
}

/**
 * Scree at the cliff's foot, 0..1 around the mountain: a walkable slope (~30°) that makes
 * the base read as a mountain's foot rather than a drum. None in front of the bouldering
 * wall (θ ≈ 0), which stands on flat ground.
 */
const APRON_WIDTH = 5;
const APRON_HEIGHT = 2.8;
export function apron(theta: number): number {
  const off = Math.abs(Math.atan2(Math.sin(theta), Math.cos(theta)));
  const t = Math.min(1, Math.max(0, (off - 0.14) / 0.25));
  return t * t * (3 - 2 * t) * (0.65 + 0.35 * Math.sin(3 * theta + 2.2));
}

// --- Mesh (shared by the renderer and the collider) ------------------------------------

export const MESH_SEGMENTS = 64;

/**
 * Rings from the ground to the summit, stitched into triangles: cliff band, the flat
 * shelf (base top ring → upper bottom ring), the upper body, and a fan over the summit.
 * Triangles wind so normals face out of the rock.
 */
export function buildMountainMesh(segments = MESH_SEGMENTS): { positions: Float32Array; indices: Uint32Array } {
  const rings: Vec3[][] = [];
  const ring = (fn: (theta: number) => Vec3) => rings.push(Array.from({ length: segments }, (_, j) => fn((j / segments) * Math.PI * 2)));
  // Scree apron: sinks just under the ground, climbs to the cliff's foot.
  ring((th) => onCircle(VALLEY_CENTER, th, baseRadius(th, 0) + APRON_WIDTH * apron(th), -0.3));
  ring((th) => {
    const y = APRON_HEIGHT * apron(th);
    return onCircle(VALLEY_CENTER, th, baseRadius(th, y), y);
  });
  for (const y of [SHELF_Y / 2, SHELF_Y]) ring((th) => onCircle(VALLEY_CENTER, th, baseRadius(th, y), y));
  for (let y = SHELF_Y; y <= SUMMIT_Y + 1e-9; y += 1) ring((th) => onCircle(axisAt(y), th, upperRadius(th, y), y));

  const positions: number[] = rings.flat(2);
  const summit = positions.length / 3;
  const peak = axisAt(SUMMIT_Y);
  positions.push(peak[0], SUMMIT_Y, peak[2]);

  const indices: number[] = [];
  const at = (i: number, j: number) => i * segments + (j % segments);
  for (let i = 0; i + 1 < rings.length; i++) {
    for (let j = 0; j < segments; j++) {
      const a = at(i, j);
      const b = at(i, j + 1);
      const c = at(i + 1, j);
      const d = at(i + 1, j + 1);
      indices.push(a, c, b, b, c, d);
    }
  }
  const top = rings.length - 1;
  for (let j = 0; j < segments; j++) indices.push(at(top, j), summit, at(top, j + 1));
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

// --- Climbing surfaces -----------------------------------------------------------------

/**
 * The mountain's upper body as a climbing surface. x is meters to the climber's right
 * (east from the south face, so θ decreases), measured at the smooth profile radius;
 * y is world height. Frames come from the surface's own derivatives, so a climber
 * leans back on slabs and hangs out under overhangs.
 */
function mountainSurface(theta0: number): ClimbSurface {
  const thetaAt = (x: number, y: number) => theta0 - x / profileRadius(y);
  const frame = (x: number, y: number): Frame => {
    const th = thetaAt(x, y);
    const h = 0.01;
    const dTheta = sub(surfacePoint(th + h, y), surfacePoint(th - h, y));
    const dY = sub(surfacePoint(th, y + h), surfacePoint(th, y - h));
    const p = surfacePoint(th, y);
    const axis = axisAt(y);
    const radial: Vec3 = norm([p[0] - axis[0], 0, p[2] - axis[2]]);
    let out = norm(cross(dY, dTheta));
    if (dot(out, radial) < 0) out = [-out[0], -out[1], -out[2]];
    return { up: norm(dY), right: norm([-dTheta[0], -dTheta[1], -dTheta[2]]), out };
  };
  return {
    point: (x, y, offset = 0) => addScaled(surfacePoint(thetaAt(x, y), y), frame(x, y).out, offset),
    frame,
  };
}

// --- Pitches -----------------------------------------------------------------------------

/** The bouldering wall: an artificial panel bolted onto the cliff band's south side. */
const bandFront = Math.max(...[-0.08, -0.04, 0, 0.04, 0.08].flatMap((th) => [0, 4, 8].map((y) => baseRadius(th, y) * Math.cos(th))));
export const WALL = {
  // Deep enough to reach back into the cliff, so its top is flush with the shelf.
  center: [0, SHELF_Y / 2, VALLEY_CENTER[2] + bandFront - 1.4] as Vec3,
  size: [6, SHELF_Y, 4] as Vec3,
  faceZ: VALLEY_CENTER[2] + bandFront + 0.6,
};

export const WALL_ROUTE = makeRoute(-1.3, 1.2, [
  { kind: "up", height: 2.8 },
  { kind: "traverse", dx: 2.4 },
  { kind: "up", height: 3.8 },
]);

export const MOUNTAIN_ROUTE = makeRoute(0, SHELF_Y + 1, [
  { kind: "up", height: 4.5 },
  { kind: "traverse", dx: 9 },
  { kind: "up", height: 8 },
  { kind: "traverse", dx: 11 },
  { kind: "up", height: 6 },
  { kind: "traverse", dx: -5 },
  { kind: "up", height: 7.5 },
  { kind: "traverse", dx: 9 },
  { kind: "upTo", y: SUMMIT_Y - 0.2 },
]);

const mountainClimb = mountainSurface(0);
const topHold = MOUNTAIN_ROUTE.holds[MOUNTAIN_ROUTE.top]!;
const topEdge = mountainClimb.point(topHold.x, SUMMIT_Y);
/** On the summit, a few meters in from where the route tops out. */
const summitLanding: Vec3 = (() => {
  const top = axisAt(SUMMIT_Y);
  const inward = norm([top[0] - topEdge[0], 0, top[2] - topEdge[2]]);
  return [topEdge[0] + inward[0] * 4, SUMMIT_Y + 1.5, topEdge[2] + inward[2] * 4];
})();

/**
 * The true peak: a crooked, snowy horn standing on the far side of the summit from where
 * the route tops out, leaning away over its own face. The summit you land on becomes a
 * shoulder beside it, so the top reads as a mountain, not a table with a cone on it.
 * A convex hull: the same points make the mesh and the collider. Too steep to walk.
 */
export const SUMMIT_PEAK = (() => {
  const top = axisAt(SUMMIT_Y);
  const a = norm([top[0] - topEdge[0], 0, top[2] - topEdge[2]]); // away from the landing
  const p: Vec3 = [-a[2], 0, a[0]];
  const at = (along: number, side: number, y: number): Vec3 => [top[0] + a[0] * along + p[0] * side, y, top[2] + a[2] * along + p[2] * side];
  const ring = (n: number, center: number, sideShift: number, radius: number, wobble: number, y: number, phase: number) =>
    Array.from({ length: n }, (_, k) => {
      const angle = phase + (k / n) * Math.PI * 2;
      const r = radius * (1 + wobble * Math.sin(3 * k + 1));
      return at(center + Math.cos(angle) * r, sideShift + Math.sin(angle) * r, y);
    });
  const base = ring(7, 4, 0, 7, 0.12, SUMMIT_Y - 0.4, 0.3);
  const mid = ring(5, 6.5, 1, 4, 0.2, SUMMIT_Y + 7, 0.9);
  const apex = at(9, 1.5, SUMMIT_Y + 16);
  return { base, mid, apex, vertices: [...base, ...mid, apex] };
})();

/**
 * How wide the shelf is at the foot of the upper body, at angle θ (meters from the foot
 * to the cliff edge, measured outward). Wide on the south (the arena), a ledge north.
 */
export function shelfWidth(theta: number): number {
  const foot = surfacePoint(theta, SHELF_Y + 1e-6);
  const phi = Math.atan2(-(foot[0] - VALLEY_CENTER[0]), foot[2] - VALLEY_CENTER[2]);
  return baseRadius(phi, SHELF_Y) - Math.hypot(foot[0] - VALLEY_CENTER[0], foot[2] - VALLEY_CENTER[2]);
}

/** The arena (future fighting mini-game) and the route's start: kept clear of shelf rocks. */
export const ARENA_SECTOR = { center: 0, halfWidth: 0.75 } as const;

/**
 * Where the bloc park's boulders stand on the shelf (degrees round the mountain, N1 to N7):
 * east of the arena N1–N5, west of it N6–N7, each in a gap between the shelf's rocks. The
 * shelf's trees keep clear of them (world/blocPark builds the boulders).
 */
export const BLOC_THETAS_DEG = [302, 279, 256, 237, 203, 83, 116] as const;
const nearBloc = (theta: number, margin: number) =>
  BLOC_THETAS_DEG.some((d) => Math.abs(Math.atan2(Math.sin(theta - (d * Math.PI) / 180), Math.cos(theta - (d * Math.PI) / 180))) < margin);

/**
 * Rock rising from the shelf, so it isn't a flat ring around a column: spurs running out
 * from the mountain's foot like roots (high against the face, dropping toward the edge),
 * and free-standing pinnacles. Convex hulls: the same points make each mesh and collider.
 */
export type ShelfRock = { kind: "spur" | "pinnacle"; theta: number; vertices: Vec3[] };
export const SHELF_ROCKS: ShelfRock[] = (() => {
  const specs: { kind: ShelfRock["kind"]; theta: number; height: number }[] = [
    { kind: "spur", theta: 1.15, height: 8 },
    { kind: "spur", theta: -2.5, height: 9 },
    { kind: "spur", theta: -1.6, height: 6 },
    { kind: "spur", theta: 3.3, height: 5.5 },
    { kind: "pinnacle", theta: 0.95, height: 7 },
    { kind: "pinnacle", theta: 1.75, height: 9 },
    { kind: "pinnacle", theta: -1.25, height: 6 },
    { kind: "pinnacle", theta: -2.0, height: 8 },
  ];
  const rocks: ShelfRock[] = [];
  for (const { kind, theta, height } of specs) {
    const width = shelfWidth(theta);
    if (width < 5) continue; // too narrow here: keep the ledge walkable
    const foot = surfacePoint(theta, SHELF_Y + 1e-6); // the upper body's foot (at SHELF_Y exactly, it's the cliff's edge)
    const axis = axisAt(SHELF_Y);
    const o = norm([foot[0] - axis[0], 0, foot[2] - axis[2]]); // outward, across the shelf
    const t: Vec3 = [-o[2], 0, o[0]]; // along the foot
    const at = (out: number, side: number, y: number): Vec3 => [foot[0] + o[0] * out + t[0] * side, y, foot[2] + o[2] * out + t[2] * side];
    const base = SHELF_Y - 0.3; // sunk a little into the shelf
    if (kind === "spur") {
      const reach = width * 0.7;
      rocks.push({
        kind,
        theta,
        vertices: [
          // Buried in the face, full height...
          at(-1.5, -2.2, base), at(-1.5, 2.4, base), at(-1.2, -1.2, SHELF_Y + height), at(-1.2, 1.1, SHELF_Y + height * 0.9),
          // ...a shoulder partway out...
          at(reach * 0.45, -1.9, base), at(reach * 0.45, 1.8, base), at(reach * 0.45, -0.4, SHELF_Y + height * 0.55),
          // ...and a low nose toward the edge.
          at(reach, -1, base), at(reach, 0.9, base), at(reach, 0, SHELF_Y + 1.2),
        ],
      });
    } else {
      const c = width * 0.5;
      const ring = (n: number, r: number, y: number, shift: number, phase: number) =>
        Array.from({ length: n }, (_, k) => {
          const a = phase + (k / n) * Math.PI * 2;
          return at(c + Math.cos(a) * r + shift, Math.sin(a) * r, y);
        });
      rocks.push({
        kind,
        theta,
        vertices: [...ring(6, 1.7, base, 0, 0.4), ...ring(5, 1.05, SHELF_Y + height * 0.55, 0.3, 1), at(c + 0.5, 0.2, SHELF_Y + height)],
      });
    }
  }
  return rocks;
})();

/**
 * A few trees on the shelf, in small clusters where it's wide: a mountain's lower terraces
 * aren't bare. Clear of the arena, the rocks and the route's start.
 */
export const SHELF_TREES: Prop[] = (() => {
  const trees: Prop[] = [];
  const rockCenters = SHELF_ROCKS.map((r) => {
    const n = r.vertices.length;
    return [r.vertices.reduce((a, v) => a + v[0], 0) / n, r.vertices.reduce((a, v) => a + v[2], 0) / n] as const;
  });
  const routeFoot = mountainClimb.point(0, SHELF_Y + 1, 0);
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let theta = 0; theta < Math.PI * 2; theta += 0.11) {
    const fromArena = Math.abs(Math.atan2(Math.sin(theta - ARENA_SECTOR.center), Math.cos(theta - ARENA_SECTOR.center)));
    if (fromArena < ARENA_SECTOR.halfWidth + 0.1 || random() < 0.55) continue; // clusters, not a hedge
    if (nearBloc(theta, 0.16)) continue; // the bloc park's boulders
    const width = shelfWidth(theta);
    if (width < 6) continue;
    const foot = surfacePoint(theta, SHELF_Y + 1e-6);
    const axis = axisAt(SHELF_Y);
    const o = norm([foot[0] - axis[0], 0, foot[2] - axis[2]]);
    const out = width * (0.35 + random() * 0.3);
    const at: Vec3 = [foot[0] + o[0] * out, SHELF_Y, foot[2] + o[2] * out];
    const size = 1 + random() * 0.8;
    const clear =
      rockCenters.every(([x, z]) => Math.hypot(at[0] - x, at[2] - z) > 5) &&
      trees.every((t) => Math.hypot(at[0] - t.position[0], at[2] - t.position[2]) > t.size + size + 1) &&
      Math.hypot(at[0] - routeFoot[0], at[2] - routeFoot[2]) > 8;
    if (clear) trees.push({ kind: "tree", position: at, size, yaw: random() * Math.PI * 2 });
  }
  return trees;
})();

const routeStart = mountainClimb.point(0, SHELF_Y + 1, 0);
const startOut = mountainClimb.frame(0, SHELF_Y + 1).out;

/** The mountain's pitches; every pitch in the world (with the boulders) is in pitches.ts. */
export const MOUNTAIN_PITCHES: Pitch[] = [
  {
    id: "wall",
    label: { en: "Bouldering wall", fr: "Mur de bloc" },
    route: WALL_ROUTE,
    surface: flatSurface([WALL.center[0], 0, WALL.faceZ], [1, 0, 0], [0, 1, 0], [0, 0, 1]),
    base: [0, 1.5, WALL.faceZ + 2.8],
    top: [0, SHELF_Y + 1.2, WALL.faceZ - 7],
  },
  {
    id: "mountain",
    label: { en: "The mountain", fr: "La montagne" },
    route: MOUNTAIN_ROUTE,
    surface: mountainClimb,
    base: [routeStart[0] + startOut[0] * 2.8, SHELF_Y + 1.5, routeStart[2] + startOut[2] * 2.8],
    top: summitLanding,
  },
];

