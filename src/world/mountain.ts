import { addScaled, cross, dot, flatSurface, makeRoute, norm, sub, type ClimbSurface, type Frame, type Pitch } from "./climbing";
import { VALLEY_CENTER, type Vec3 } from "./worldPlan";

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

/** Cliff band (ground → shelf): near-vertical, with gentle bulges. */
export function baseRadius(theta: number, y: number): number {
  const t = y / SHELF_Y;
  // Buttresses and gullies, so the cliff reads as rock rather than a drum.
  return (41 - 1.5 * t) * (1 + 0.045 * Math.sin(4 * theta + 0.5) + 0.025 * Math.sin(9 * theta + 1.7) + 0.012 * Math.sin(17 * theta + 0.3 * y));
}

/** Upper-body radius by height: the faces a climber meets on the way up. */
const PROFILE: [number, number][] = [
  [8, 27], // foot of the upper body, on the shelf
  [14, 26.2], // near-vertical
  [22, 20.5], // slab, ~55°: the "easy" part
  [27, 22], // overhang band (dévers)
  [35, 19.5], // steep, near-vertical
  [44, 13.5], // final slab, ~55°, to the summit
];

export function profileRadius(y: number): number {
  const p = PROFILE;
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
  return (
    profileRadius(y) *
    (1 + 0.05 * Math.sin(3 * theta + 1.1) + 0.03 * Math.sin(5 * theta + 0.07 * y + 0.7) + 0.018 * Math.sin(11 * theta + 0.12 * y + 2))
  );
}

/** A point on the rock surface at angle θ and height y. */
export function surfacePoint(theta: number, y: number): Vec3 {
  return y <= SHELF_Y ? onCircle(VALLEY_CENTER, theta, baseRadius(theta, y), y) : onCircle(UPPER_CENTER, theta, upperRadius(theta, y), y);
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
  for (let y = SHELF_Y; y <= SUMMIT_Y + 1e-9; y += 1) ring((th) => onCircle(UPPER_CENTER, th, upperRadius(th, y), y));

  const positions: number[] = rings.flat(2);
  const summit = positions.length / 3;
  positions.push(UPPER_CENTER[0], SUMMIT_Y, UPPER_CENTER[2]);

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
    const radial: Vec3 = norm([p[0] - UPPER_CENTER[0], 0, p[2] - UPPER_CENTER[2]]);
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
  const inward = norm([UPPER_CENTER[0] - topEdge[0], 0, UPPER_CENTER[2] - topEdge[2]]);
  return [topEdge[0] + inward[0] * 4, SUMMIT_Y + 1.5, topEdge[2] + inward[2] * 4];
})();

/**
 * The true peak: a snowy crag on the far side of the summit from where the route tops
 * out, so the mountain ends in a point instead of a table. Too steep to walk (~60°).
 */
export const SUMMIT_CRAG = (() => {
  const away = norm([topEdge[0] - UPPER_CENTER[0], 0, topEdge[2] - UPPER_CENTER[2]]);
  return { center: [UPPER_CENTER[0] - away[0] * 5, SUMMIT_Y, UPPER_CENTER[2] - away[2] * 5] as Vec3, radius: 6, height: 11 };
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

