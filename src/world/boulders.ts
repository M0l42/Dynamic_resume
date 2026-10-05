import { BLOC_PARK, type Grade } from "./blocPark";
import { flatSurface, makeRoute, norm, type Pitch, type RouteSegment, type Vec3 } from "./climbing";
import type { Route } from "../games/climb/logic";

/**
 * Practice boulders beside the trail: short problems to warm up on before the wall.
 * Each one is a convex low-poly block with one flat climbing face (a slab or an
 * overhang), holds on that face, and a flat top you stand on after topping out.
 * The same vertices drive the mesh and the convex-hull collider. Pure (no three.js).
 */

export type Boulder = {
  id: string;
  label: Pitch["label"];
  /** Footprint center, on the ground. */
  center: Vec3;
  /** Rotation about Y; the climbing face looks along local +Z. */
  yaw: number;
  /** Face angle from vertical: + leans back (slab), - leans out (overhang). */
  lean: number;
  width: number;
  depth: number;
  height: number;
  /** Route segments, starting at the face's bottom middle. */
  startX: number;
  segments: RouteSegment[];
  /** The bloc park's boulders are graded (N1–N7): colored holds, grip, jugs. */
  grade?: Grade;
  /** A hand-laid problem (the bloc park's); otherwise the route is built from `segments`. */
  route?: Route;
};

const DEG = Math.PI / 180;

const PRACTICE: Boulder[] = [
  {
    id: "boulder-slab",
    label: { en: "Practice boulder: slab", fr: "Bloc d'échauffement : dalle" },
    center: [-7.6, 0, -26],
    yaw: Math.PI / 2, // faces east, toward the trail
    lean: 22 * DEG,
    width: 4.4,
    depth: 4.2,
    height: 3.2,
    startX: -0.9,
    segments: [
      { kind: "up", height: 0.9 },
      { kind: "traverse", dx: 1.8 },
      { kind: "upTo", y: 2.95 },
    ],
  },
  {
    id: "boulder-overhang",
    label: { en: "Practice boulder: overhang", fr: "Bloc d'échauffement : dévers" },
    center: [7.4, 0, -17],
    yaw: -Math.PI / 2, // faces west, toward the trail
    lean: -14 * DEG,
    width: 4.4,
    depth: 3.6,
    height: 3,
    startX: 1.1,
    segments: [
      { kind: "up", height: 0.9 },
      { kind: "traverse", dx: -2.4 },
      { kind: "upTo", y: 2.75 },
    ],
  },
];

/** Every boulder: the two practice ones by the trail, and the bloc park's seven. */
export const BOULDERS: Boulder[] = [...PRACTICE, ...BLOC_PARK];

/** Local (unrotated, footprint-centered) point → world. */
function toWorld(b: Boulder, [x, y, z]: Vec3): Vec3 {
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  return [b.center[0] + x * c + z * s, b.center[1] + y, b.center[2] - x * s + z * c];
}

/** Where the face is, in local z, at height y. */
const faceZ = (b: Boulder, y: number) => b.depth / 2 - y * Math.tan(b.lean);
/** How deep the flat top is: from the face's top edge back to the rear top edge. */
const backTopZ = (b: Boulder) => -b.depth / 2 + 0.7;

/** Hull vertices in world space: the flat face, a flat top, a sloped back and bulging sides. */
export function boulderVertices(b: Boulder): Vec3[] {
  const w = b.width / 2;
  const h = b.height;
  const sink = -0.3; // buried a little, so it sits in the ground
  const local: Vec3[] = [
    // the climbing face (coplanar)
    [-w, sink, faceZ(b, sink)],
    [w, sink, faceZ(b, sink)],
    [-(w - 0.3), h, faceZ(b, h)],
    [w - 0.3, h, faceZ(b, h)],
    // flat top, rear edge
    [-(w - 0.6), h, backTopZ(b)],
    [w - 0.7, h, backTopZ(b)],
    // back and sides: irregular, so it reads as rock
    [-w * 0.9, sink, -b.depth / 2],
    [w * 0.85, sink, -b.depth / 2 - 0.2],
    [-(w + 0.25), h * 0.45, 0.1],
    [w + 0.35, h * 0.55, -0.3],
    [0.2, h * 0.5, -b.depth / 2 - 0.35],
  ];
  return local.map((p) => toWorld(b, p));
}

function boulderPitch(b: Boulder): Pitch {
  const out = norm(toWorld({ ...b, center: [0, 0, 0] }, [0, Math.sin(b.lean), Math.cos(b.lean)]));
  const up = norm(toWorld({ ...b, center: [0, 0, 0] }, [0, Math.cos(b.lean), -Math.sin(b.lean)]));
  const right = norm(toWorld({ ...b, center: [0, 0, 0] }, [1, 0, 0]));
  const faceBottom = toWorld(b, [0, 0, faceZ(b, 0)]);
  // Routes count height from the ground the boulder stands on (the shelf's are 8 m up).
  const base = b.route ?? makeRoute(b.startX, 0.9, b.segments);
  const route = b.center[1] === 0 ? base : { ...base, holds: base.holds.map((h) => ({ x: h.x, y: h.y + b.center[1] })) };
  // Jugs: every `jugEvery`-th hold after the start (never the top one), to rest on.
  const every = b.grade?.jugEvery ?? 0;
  const jugs = every > 0 ? route.holds.flatMap((_, i) => (i >= 2 && i !== route.top && (i - 1) % every === 0 ? [i] : [])) : [];
  return {
    id: b.id,
    label: b.label,
    ...(b.grade ? { grade: b.grade, jugs } : {}),
    route,
    surface: flatSurface(faceBottom, right, up, out),
    base: toWorld(b, [0, 1.5, faceZ(b, 0) + 2.2]),
    // Topping out a graded problem, you jump off, like in a gym: down its side, landing at
    // its foot (along the shelf, clear of the overhangs). Practice boulders you stand on.
    top: b.grade
      ? toWorld(b, [b.width / 2 + 1.2, b.height + 0.3, 0.4])
      : toWorld(b, [0, b.height + 1.2, (faceZ(b, b.height) + backTopZ(b)) / 2]),
  };
}

export const BOULDER_PITCHES: Pitch[] = BOULDERS.map(boulderPitch);
/** Bounding radius on the ground (for keeping trees and hills clear). */
export const boulderRadius = (b: Boulder) => Math.hypot(b.width, b.depth) / 2 + 0.5;
