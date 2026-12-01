import type { BuildingStyle, Localized, Resume } from "../content/schema";
import { DECOR, DECOR_ORDER, type Decor, type DecorKind } from "./corners";
import { COURSE as PARKOUR_COURSE } from "../games/parkour/logic";
import { BOULDERS, boulderRadius } from "./boulders";
import { VALLEY_CENTER } from "./valley";
import { FIGHT_PAD, shelfPoint } from "./arena";
import { gateWidth } from "./fitText";
import { BIN_STAND, COUNTER_TILL_Z, RESTAURANT_SIZE, SEATS, TILLS, restaurantLocalBoxes, restaurantToWorld } from "./restaurant";
import { GYM_SIZE, GYM_STATIONS, gymLocalBoxes, gymToWorld, type GymStationKind } from "./gym";
import { modelSize, townModel, workshopModel, type ModelRef, type TownLook } from "./kits";

/**
 * World plan: turns resume.json into a ring valley around the mountain. Pure (no
 * three.js), so the layout rules are unit-tested: every entry gets exactly one exhibit,
 * towns follow the timeline, nothing overlaps, everything is reachable. Adding a job to
 * resume.json adds a building.
 *
 *                         N (θ = 180°)
 *                  Cenareo City (last, tallest)
 *              .-'     ___/▲\___     '-.
 *     Marseille       (  mountain )       (θ = 270° / -90°)
 *  (θ = 90°)  |        (   ▲    )        workshop ⚙ ⚙ ⚙
 *       Campus         \__wall__/
 *              '-.        |trail      .-'
 *                  car ── spawn ──
 *                         S (θ = 0°), world origin
 *
 * The loop road circles the mountain and passes through the spawn plaza. Career towns
 * run clockwise from spawn in date order (a timeline you can drive), the workshop takes
 * the east arc, and the trail goes straight up to the climbing wall. Angles: θ = 0 at
 * spawn (south), increasing westward/clockwise seen from above.
 */

export type Vec3 = [number, number, number];
/** Oriented box: yaw rotates the box about +Y (its local +Z points along (sin yaw, cos yaw)). */
/** walkable: a footprint that reserves space (trees, hills keep off) but doesn't block movement. */
export type Box = { center: Vec3; size: Vec3; yaw: number; walkable?: boolean };
export type DoohStyle = "totem" | "built-in" | "window";
export type ProjectDisplay = "building" | "snake" | "life" | "book" | "shredder";
/**
 * Footprints of the set pieces that replace a building: the snake statue, the Game of
 * Life grid set in the ground (walkable), the open-book sculpture. The games come in M3.
 */
/**
 * Something you can switch on (M3): the snake statue, the life grid, a building whose
 * footage plays on every screen. Its button's spot is in the building's local frame
 * (x across, z toward the road when front = 1). The snake statue's button sits beside its
 * pedestal; the life grid's just past its front corner; a footage button out front, by
 * the corner away from the building's totem.
 */
export type ToyKind = "snake" | "life" | "video" | "barrier" | "gauntlet" | "shredder" | "smash" | "marathon" | "rift" | "order" | "seat" | "bin" | "gym" | "parkour";
export function toyButtonLocal(kind: ToyKind, size: Vec3, front: 1 | -1): [number, number] {
  if (kind === "life") return [size[0] / 2 + 0.9, front * (size[2] / 2 - 1.2)];
  if (kind === "video") return [-(size[0] / 2 - 0.8), front * (size[2] / 2 + 1.3)];
  if (kind === "shredder") return [0, front * (size[2] / 2 + 1.1)]; // stand at its front
  return [size[0] / 2 + 0.6, front * (size[2] / 2 - 0.5)];
}
/**
 * `building`: the set piece or building it belongs to (none for a secret's barrier, whose
 * `button` is where the barrier stands dormant, see games/barrier).
 */
export type Toy = { id: string; display: ToyKind; button: Vec3; building?: Building; video?: string[]; /** A till of the burger joint: whose side it is (an index into the vote). */ till?: { side: number } };
/** A toy's button post: solid, like the signs (kept out of the layout colliders). The barrier moves: not solid. */
export function toyButtonCollider(t: Toy): Box | null {
  if (!t.building) return null;
  return { center: [t.button[0], 0.55, t.button[2]], size: [0.36, 1.1, 0.36], yaw: t.building.box.yaw };
}
/** Trees keep this far from a secret's barrier: it needs room to come at you. */
export const BARRIER_ARENA = 9;

/** The shredder & laser cutter's footprint: [width, height, depth] (meters). */
export const SHREDDER_SIZE: Vec3 = [4.4, 1.8, 3.2];
export function footprintOf(display: ProjectDisplay, style?: BuildingStyle): Vec3 {
  if (display === "snake") return [4, 5.5, 4];
  if (display === "life") return [12, 0.2, 12];
  if (display === "book") return [8, 4, 6];
  // The shredder & laser cutter: its Tinkercad box, scaled up to a machine you walk round.
  if (display === "shredder") return SHREDDER_SIZE;
  return style === "chapel" ? [7, 6, 9] : [7, 5, 7];
}
export type Footpath = { from: [number, number]; to: [number, number] };
export const FOOTPATH_WIDTH = 2;
/** Distance from a point to a footpath segment, on the ground plane. */
export function distToFootpath(at: Vec3, f: Footpath): number {
  const [ax, az] = f.from;
  const [bx, bz] = f.to;
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((at[0] - ax) * dx + (at[2] - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(at[0] - (ax + dx * t), at[2] - (az + dz * t));
}
/** Built-in first, so the town doesn't open on a totem; one building in three gets one. */
const DOOH_CYCLE: DoohStyle[] = ["built-in", "totem", "window"];
const WORKSHOP_DOOH: (DoohStyle | undefined)[] = ["window", undefined, "totem", "built-in"];
/**
 * Bigger DOOH set pieces, one of each: a ring of screens wrapped around a pillar (like
 * the ones made for Celio's stores), and a giant roadside billboard.
 * (Synchronized video walls of 3-5 portrait screens are built into the towers.)
 */
export type Installation = { kind: "ring" | "billboard"; center: Vec3; yaw: number };
export const BILLBOARD = { width: 12, height: 5, clearance: 5.5, legSpread: 9 } as const;
export const RING_SCREEN = { radius: 1.4, bottom: 2.4, height: 1.1, column: 0.35, top: 4.3 } as const;
/** What blocks movement for an installation: the billboard's two legs, the ring's pillar. */
export function installationColliders(i: Installation): Box[] {
  if (i.kind === "ring") return [{ center: [i.center[0], RING_SCREEN.top / 2, i.center[2]], size: [0.8, RING_SCREEN.top, 0.8], yaw: 0 }];
  const [c, s] = [Math.cos(i.yaw), Math.sin(i.yaw)];
  const legHeight = BILLBOARD.clearance + BILLBOARD.height;
  return [-1, 1].map((k) => {
    const x = (k * BILLBOARD.legSpread) / 2;
    return { center: [i.center[0] + x * c, legHeight / 2, i.center[2] - x * s], size: [0.6, legHeight, 0.6], yaw: i.yaw };
  });
}
/** Rotates a local offset (x, z) by a yaw about Y and adds it to `center` (three.js convention). */
function offsetBy(center: Vec3, yaw: number, x: number, z: number, y: number): Vec3 {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return [center[0] + x * c + z * s, y, center[2] - x * s + z * c];
}

/** A building's freestanding totem, as a world-space box (it blocks movement like the standalone ones). */
function buildingTotemBox(b: Box, front: 1 | -1): Box {
  const [x, z] = buildingTotemLocal(b.size, front);
  return { center: offsetBy(b.center, b.yaw, x, z, TOTEM_SIZE[1] / 2), size: TOTEM_SIZE, yaw: b.yaw };
}

/** Where a building's freestanding totem stands, in building-local x/z: by the road, off one corner. */
export function buildingTotemLocal(size: Vec3, front: 1 | -1): [number, number] {
  return [size[0] / 2 - 1, front * (size[2] / 2 + 2.2)];
}

// --- Solid dressing: signs and gates block the player and the car, like buildings do --
export const SIGN_BOARD = { width: 3.4, bottom: 1.4 } as const;
export const signBoardHeight = (e: ExhibitSpot) => (e.role ? 1.5 : 0.9);
/** An exhibit sign as a solid slab: post to board top, as wide as the board. */
export function signCollider(e: ExhibitSpot): Box {
  const h = SIGN_BOARD.bottom + signBoardHeight(e);
  return { center: [e.position[0], e.position[1] + h / 2, e.position[2]], size: [SIGN_BOARD.width, h, 0.25], yaw: e.facing };
}
/** A town gate's two posts (you can walk between them, under the board). */
export function gatePostColliders(t: Town): Box[] {
  const half = gateWidth(t.name) / 2 - 0.3;
  return [-half, half].map((x) => ({ center: offsetBy(t.gate.position, t.gate.yaw, x, 0, 1.6), size: [0.25, 3.2, 0.25], yaw: t.gate.yaw }));
}
/** The plaza signpost, pointing down each road. */
export const SIGNPOST_POSITION: Vec3 = [4, 0, -8];

/** A freestanding DOOH totem: footprint and height, screens on both faces (local ±Z). */
export const TOTEM_SIZE: Vec3 = [1.1, 2.6, 0.6];
export type Zone = "career" | "workshop" | "hobby";
export type ExhibitKind = "career" | "study" | "place" | "project" | "hobby" | "secret";

export type ExhibitSpot = {
  id: string;
  zone: Zone;
  kind: ExhibitKind;
  /** Where the sign stands (ground level). Walk within `radius` to get the "Read" prompt. */
  position: Vec3;
  /** Where a visitor stands to read it (on the road, in front of the sign). */
  approach: Vec3;
  /** Yaw the sign faces (toward the road). */
  facing: number;
  radius: number;
  title: string | Localized;
  /** Job title or degree, shown under the name (M1 feedback: dates alone weren't enough). */
  role?: Localized;
  dates?: { start: string; end: string | null };
};

export type Building = {
  exhibitId: string;
  box: Box;
  zone: Zone;
  tall: boolean;
  /**
   * Cenareo City's DOOH screens (the product is a digital-signage player), varied so the
   * town isn't a row of identical totems: a freestanding totem by the road, portrait
   * screens built into the facade, or screens in the shop window.
   */
  dooh?: DoohStyle;
  style: BuildingStyle;
  /** What stands there: a building (default), or a set piece (snake statue, life grid, book). */
  display: ProjectDisplay;
  /** Which local Z face looks at the road (+1 or -1), for doors, awnings, windows. */
  front: 1 | -1;
  /** Final-art model (M2); the box is sized to it. Without one, the blockout box is drawn. */
  model?: ModelRef;
  /** Footage for the "play on every screen" button (M3), best format first. */
  video?: string[];
  /** A website's full-page capture: the building's own screens show the site (M3). */
  screenshot?: string;
};

/** Decor: trees, rocks and trail boulders. Positions are ground level; all block movement. */
export type Prop = { kind: "tree" | "rock" | "boulder"; position: Vec3; size: number; yaw: number };

export type Town = {
  id: string;
  name: string;
  /** Angle of the town's center on the ring (radians). */
  theta: number;
  /** Gate sign, facing travelers arriving from spawn. */
  gate: { position: Vec3; yaw: number };
  buildings: Building[];
};

/** Rolling hill: a buried sphere cap (collider + mesh share it). */
/** exposed: how much of the sphere shows above ground (fraction of its radius, default HILL_EXPOSED). */
export type Hill = { center: Vec3; radius: number; exposed?: number };

export type WorldPlan = {
  /** Set dressing (corners.ts): the Philippine and Teesside corners. */
  decor: Decor[];
  plazaRadius: number;
  /** The loop road circling the mountain. */
  ring: { center: Vec3; radius: number; width: number };
  /** Straight footpath from the plaza to the climbing wall. */
  trail: { from: [number, number]; to: [number, number]; width: number };
  towns: Town[];
  workshop: Building[];
  exhibits: ExhibitSpot[];
  hills: Hill[];
  /** The ring of big, steep hills closing the world: a horizon that stops walkers and cars alike. */
  rim: Hill[];
  props: Prop[];
  /** True when the career was too long to fit its places; the main buildings still show. */
  placesDropped: boolean;
  mountain: { center: Vec3; radius: number; height: number };
  /** Dirt paths from the road to back-row buildings (course projects, off-road side projects). */
  footpaths: Footpath[];
  /** Freestanding DOOH totems around the world (DOOH was a big part of the career). */
  totems: Box[];
  /** Set pieces you can switch on with a button (M3 games: the snake, the life grid). */
  toys: Toy[];
  /** The gym building, outside the road behind the workshop (null if the layout left no room). */
  gym: Gym | null;
  /** The walk-in burger joint by the road before Cenareo City (null without a side job that has a vote). */
  restaurant: Restaurant | null;
  installations: Installation[];
  /** Boxes that block movement (buildings, totems). */
  colliders: Box[];
  /** Car resets past this distance from the valley center (D20). */
  worldRadius: number;
};

/** The walk-in gym (gym.ts has its layout): where it stands, and its stations (each toy id is a station's). */
export type Gym = {
  center: Vec3;
  /** Local +Z points away from the road; its door is in the -Z face. */
  yaw: number;
  size: Vec3;
  /** A spur of road from the ring road's edge to the door (GYM_ROAD_WIDTH wide). */
  road: Footpath;
  stations: { id: string; kind: GymStationKind; /** The bench or tower, in the world. */ at: Vec3; yaw: number }[];
};

/** The walk-in burger joint (restaurant.ts has its layout): where it stands, and its tills. */
export type Restaurant = {
  id: string;
  center: Vec3;
  /** Local +Z points away from the road; its door is in the -Z face. */
  yaw: number;
  size: Vec3;
  /** The burgers up for the vote (a meal each on the menu). */
  choices: { index: number; name: string }[];
  /** Each till: whose side (an index into `choices`), where it stands on the counter, where its tray appears. */
  tills: { id: string; side: number; at: Vec3; tray: Vec3 }[];
};

/** The road spur to the gym's door. */
export const GYM_ROAD_WIDTH = 5;

export const PLAZA_RADIUS = 12;
export { VALLEY_CENTER };
export const RING = { radius: 80, width: 8 };
/** Footprint of the mountain (its base tier); the tiers themselves are in mountain.ts. */
export const MOUNTAIN = { center: VALLEY_CENTER, radius: 43, height: 44 };
/** Car resets beyond this distance from the valley center. */
export const WORLD_RADIUS = RING.radius + 60;
/**
 * The world's edge: a ring of steep hills (too steep to walk or drive up) around the
 * valley. Between WORLD_RADIUS and the rim is open meadow, room to step back and take in
 * the whole mountain. The car only resets if it somehow ends up past BOUNDARY_RADIUS.
 */
export const RIM = { radius: 250, hillRadius: 40, exposed: 0.5, count: 36 } as const;
export const BOUNDARY_RADIUS = RIM.radius + 60;
const TRAIL = { width: 4, from: [0, -PLAZA_RADIUS] as [number, number], to: [0, -36] as [number, number] };

const DEG = Math.PI / 180;
/** Career arc: clockwise from just past the car park to the north-east (leaves room for the workshop). */
const CAREER_ARC = { start: 26 * DEG, end: 228 * DEG };
/** Workshop arc: counter-clockwise from spawn along the east side. */
const WORKSHOP_START = -24 * DEG;
const BUILDING_SPACING = 15; // m along the ring, between a job's main building and the next
const PLACE_SPACING = 12; // m between a job's places
/**
 * Whether a place can be dropped when the career runs long: a job's places can (they
 * decorate achievements /resume lists). Course projects can't (they're the only place
 * those projects appear), and they stand in the back row, so they cost no road length.
 */
const droppable = (kind?: ExhibitKind) => kind !== "project";
/** Road meters a back-row building needs: the town stretches so its back row fits behind it. */
const BACK_ROW_SPACING = 9;
const backRowCount = (places: { kind?: ExhibitKind }[]) => places.filter((p) => !droppable(p.kind)).length;
const TOWN_GAP = { min: 30, max: 70 }; // m between towns
/** The latest town aims for the far (north) side, so rounding the mountain reveals it. */
const CAREER_TARGET_END = 165 * (Math.PI / 180);
const PROJECT_SPACING = 15;
const SIGN_RADIUS = 3;
const SIGN_OFFSET = 1.3; // sign distance past the road edge
/**
 * How far a sign stands in front of its building's face. Awnings reach out ~2.1 m at sign
 * height (shop, café): closer than this and they hide the top of the board.
 */
export const SIGN_CLEARANCE = 3.5;
/** Road edge to a roadside building's face: the sign at SIGN_OFFSET keeps SIGN_CLEARANCE. */
const BUILDING_SETBACK = SIGN_OFFSET + SIGN_CLEARANCE;

/** Point on a circle around the valley center: θ = 0 is south (the spawn plaza). */
export function ringPoint(theta: number, radius = RING.radius): Vec3 {
  return [VALLEY_CENTER[0] - radius * Math.sin(theta), 0, VALLEY_CENTER[2] + radius * Math.cos(theta)];
}

/** Unit tangent pointing clockwise (increasing θ), in world x/z. */
export function ringTangent(theta: number): [number, number] {
  return [-Math.cos(theta), -Math.sin(theta)];
}

/** Yaw whose local +Z points along the world x/z direction (dx, dz). */
export const yawOf = (dx: number, dz: number) => Math.atan2(dx, dz);

/** Yaw of a box whose local +Z points radially outward at θ. */
const radialYaw = (theta: number) => -theta;

const earliest = (dates: string[]) => dates.reduce((a, b) => (b < a ? b : a));

/**
 * Places a building beside the ring at θ on one side (+1 outside, -1 inside), plus its
 * sign at the road edge facing the road, and the reading spot on the road in front of it.
 */
function besideRing(theta: number, side: 1 | -1, size: Vec3) {
  // front: outside buildings face the road with their local -Z (toward the center), inside ones with +Z.
  const roadHalf = RING.width / 2;
  const buildingR = RING.radius + side * (roadHalf + BUILDING_SETBACK + size[2] / 2);
  const [bx, , bz] = ringPoint(theta, buildingR);
  const box: Box = { center: [bx, size[1] / 2, bz], size, yaw: radialYaw(theta) };
  const signR = RING.radius + side * (roadHalf + SIGN_OFFSET);
  const approachR = RING.radius + side * (roadHalf - 1);
  // The sign's front faces the road: radially inward for outside signs, outward for inside ones.
  const facing = side > 0 ? Math.PI - theta : -theta;
  const front: 1 | -1 = side > 0 ? -1 : 1;
  return { box, sign: ringPoint(theta, signR), approach: ringPoint(theta, approachR), facing, front };
}

/**
 * A back-row spot on the outside of the ring: far enough behind the roadside row that even
 * its biggest buildings clear it, facing the road, reached by a footpath from the road.
 */
const BACK_ROW_OFFSET = 21; // m from the road edge to the back row's front face
function behindRing(theta: number, size: Vec3) {
  const roadEdge = RING.radius + RING.width / 2;
  const frontFace = roadEdge + BACK_ROW_OFFSET;
  const [bx, , bz] = ringPoint(theta, frontFace + size[2] / 2);
  const box: Box = { center: [bx, size[1] / 2, bz], size, yaw: radialYaw(theta) };
  const sign = ringPoint(theta, frontFace - SIGN_CLEARANCE);
  const approach = ringPoint(theta, frontFace - SIGN_CLEARANCE - 2.5);
  const road = ringPoint(theta, roadEdge);
  const footpath: Footpath = { from: [road[0], road[2]], to: [approach[0], approach[2]] };
  return { box, sign, approach, facing: Math.PI - theta, front: -1 as const, footpath };
}

/** Deterministic PRNG (mulberry32): the same resume always produces the same world. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const localize = (a: string, b: Localized): Localized => ({ en: `${a} · ${b.en}`, fr: `${a} · ${b.fr}` });

export function worldPlan(resume: Resume): WorldPlan {
  const exhibits: ExhibitSpot[] = [];
  const colliders: Box[] = [];
  const footpaths: Footpath[] = [];
  const pendingBackRow: {
    theta: number;
    into: Building[];
    zone: "career" | "workshop";
    id: string;
    style: BuildingStyle;
    title: string | Localized;
    role?: Localized;
    display: ProjectDisplay;
    model?: ModelRef;
    video?: string[];
    screenshot?: string;
  }[] = [];

  /**
   * Finds the back-row spot nearest `theta` whose building clears every other building,
   * whose sign clears every other sign, and whose footpath doesn't run through anything.
   */
  const backRowSpot = (theta: number, size: Vec3) => {
    const radius = Math.hypot(size[0], size[2]) / 2;
    for (let k = 0; k < 120; k++) {
      for (const sign of k === 0 ? [1] : [1, -1]) {
        const spot = behindRing(theta + (sign * k * 1.5) / RING.radius, size);
        const boxClear = colliders.every((b) => flatDist(spot.box.center, b.center) > boxRadius(b) + radius + 1.5);
        const signClear = exhibits.every((e) => flatDist(spot.sign, e.position) > e.radius + SIGN_RADIUS);
        const pathClear = colliders.every((b) => distToFootpath(b.center, spot.footpath) > boxRadius(b) + FOOTPATH_WIDTH / 2 + 0.5);
        if (boxClear && signClear && pathClear) return spot;
      }
    }
    throw new Error(`no back-row spot near θ=${theta}`);
  };

  // --- Career arc: towns in timeline order, clockwise from spawn ----------------------
  // Each job/study is a main building; a job's places (facets of it) follow it along the road.
  type PlaceEntry = { id: string; kind?: ExhibitKind; style: BuildingStyle; title: Localized; subtitle: Localized };
  type Entry = {
    id: string;
    kind: "career" | "study";
    start: string;
    end: string | null;
    title: string;
    role: Localized;
    places: PlaceEntry[];
  };
  const entriesByTown = new Map<string, Entry[]>();
  const add = (townId: string, e: Entry) => entriesByTown.set(townId, [...(entriesByTown.get(townId) ?? []), e]);
  for (const c of resume.career) {
    const places = (c.places ?? []).map((p) => ({ id: p.id, style: p.style, title: p.label, subtitle: localize(c.org, c.role) }));
    add(c.townId, { id: c.id, kind: "career", start: c.start, end: c.end, title: c.org, role: c.role, places });
  }
  for (const st of resume.studies) {
    // Course projects stand next to their course, in its town (not in the workshop).
    // Projects grouped in a theme share one building (the theme's, where its first project
    // would stand); the others keep a building each.
    const places: PlaceEntry[] = [];
    for (const p of resume.projects.filter((p) => p.course === st.id)) {
      const theme = p.theme ? resume.themes?.find((th) => th.id === p.theme) : undefined;
      if (theme && places.some((pl) => pl.id === theme.id)) continue;
      const { id, style, title } = theme ?? { id: p.id, style: p.style ?? "lab", title: p.title };
      places.push({ id, kind: "project", style, title, subtitle: localize(st.school, st.degree) });
    }
    add(st.townId, { id: st.id, kind: "study", start: st.start, end: st.end, title: st.school, role: st.degree, places });
  }

  const orderedTowns = resume.towns
    .filter((t) => entriesByTown.has(t.id))
    .map((t) => ({ town: t, entries: [...entriesByTown.get(t.id)!].sort((a, b) => (a.start < b.start ? -1 : 1)) }))
    .sort((a, b) => (earliest(a.entries.map((e) => e.start)) < earliest(b.entries.map((e) => e.start)) ? -1 : 1));

  // Spread towns along the arc so the timeline fills the valley: gaps stretch (up to
  // TOWN_GAP.max) until the latest town reaches the far side; with a long history they
  // shrink to the minimum. If even that doesn't fit, places are dropped (they decorate
  // achievements /resume already lists), then everything is squeezed.
  const lengthOf = (withPlaces: boolean) =>
    orderedTowns.reduce(
      (m, t) =>
        m +
        (t.entries.length - 1) * BUILDING_SPACING +
        (withPlaces ? t.entries.reduce((n, e) => n + e.places.filter((p) => droppable(p.kind)).length * PLACE_SPACING, 0) : 0) +
        t.entries.reduce((n, e) => n + backRowCount(e.places) * BACK_ROW_SPACING, 0),
      0,
    );
  const gaps = Math.max(orderedTowns.length - 1, 1);
  const available = (CAREER_ARC.end - CAREER_ARC.start) * RING.radius;
  const placesDropped = lengthOf(true) + (orderedTowns.length - 1) * TOWN_GAP.min > available;
  const inTowns = lengthOf(!placesDropped);
  const target = (CAREER_TARGET_END - CAREER_ARC.start) * RING.radius;
  const townGap = Math.min(TOWN_GAP.max, Math.max(TOWN_GAP.min, (target - inTowns) / gaps));
  const needed = inTowns + (orderedTowns.length - 1) * townGap;
  const squeeze = needed > available ? available / needed : 1;
  const step = (meters: number) => (meters * squeeze) / RING.radius;

  let theta = CAREER_ARC.start;
  let sideToggle = 0;
  const townStarts: number[] = [];
  const towns: Town[] = orderedTowns.map(({ town, entries }, townIndex) => {
    const isLast = townIndex === orderedTowns.length - 1;
    // Each town wears one look (kits.ts): the DOOH city, a campus, or suburban streets.
    const look: TownLook = isLast ? "cenareo" : entries.every((e) => e.kind === "study") ? "campus" : "suburban";
    const nextModel = (style: BuildingStyle) => townModel(look, style, (modelUses[style] = (modelUses[style] ?? -1) + 1));
    const first = theta;
    townStarts.push(first);
    const entryTheta = new Map<string, number>();
    const buildings: Building[] = [];
    const modelUses: Partial<Record<BuildingStyle, number>> = {};
    const place = (
      id: string,
      kind: ExhibitKind,
      style: BuildingStyle,
      size: Vec3,
      title: string | Localized,
      role: Localized,
      dates?: { start: string; end: string | null },
    ) => {
      const side: 1 | -1 = sideToggle++ % 2 === 0 ? 1 : -1; // alternate sides of the road
      // Cenareo City is at final art (M2): a kit model, and the footprint is its real size.
      // Final art: a kit model, and the footprint is its real size (`size` is the blockout fallback).
      const model = nextModel(style);
      const placed = besideRing(theta, side, model ? modelSize(model) : size);
      colliders.push(placed.box);
      exhibits.push({
        id,
        zone: "career",
        kind,
        position: placed.sign,
        approach: placed.approach,
        facing: placed.facing,
        radius: SIGN_RADIUS,
        title,
        role,
        dates,
      });
      const dooh = isLast ? DOOH_CYCLE[buildings.length % DOOH_CYCLE.length] : undefined;
      if (dooh === "totem") colliders.push(buildingTotemBox(placed.box, placed.front));
      buildings.push({ exhibitId: id, box: placed.box, zone: "career", tall: isLast, dooh, style, display: "building", front: placed.front, ...(model ? { model } : {}) });
    };

    entries.forEach((entry, i) => {
      if (i > 0) theta += step(BUILDING_SPACING);
      const style: BuildingStyle = entry.kind === "study" ? "school" : isLast ? "tower" : "office";
      const size: Vec3 = isLast ? [10, 14, 10] : [8, 7, 8];
      place(entry.id, entry.kind, style, size, entry.title, entry.role, { start: entry.start, end: entry.end });
      for (const p of entry.places) {
        if (!droppable(p.kind)) continue; // course projects: back row, below
        if (placesDropped) continue;
        theta += step(PLACE_SPACING);
        const placeSize: Vec3 = p.style === "tower" ? [7, 11, 7] : isLast ? [7, 6, 7] : [6, 5, 6];
        place(p.id, p.kind ?? "place", p.style, placeSize, p.title, p.subtitle);
      }
      // Stretch the road past this entry so its back row (course projects) fits behind it.
      const back = backRowCount(entry.places);
      if (back > 0) {
        entryTheta.set(entry.id, theta);
        theta += step(back * BACK_ROW_SPACING);
      }
    });

    // Back row: course projects stand behind the road, near their course, like a campus
    // quad. Placed once every roadside building exists (below), so no path gets built on.
    for (const entry of entries) {
      entry.places
        .filter((pl) => !droppable(pl.kind))
        .forEach((p, j) => {
          const theta = entryTheta.get(entry.id)! + step((j + 0.5) * BACK_ROW_SPACING);
          pendingBackRow.push({ theta, into: buildings, zone: "career", id: p.id, style: p.style, title: p.title, role: p.subtitle, display: "building", model: nextModel(p.style) });
        });
    }

    const gateTheta = first - 6 / RING.radius;
    const [tx, tz] = ringTangent(gateTheta);
    const result: Town = {
      id: town.id,
      name: town.name,
      theta: (first + theta) / 2,
      // Outside edge of the road, facing back toward spawn (against the direction of travel).
      // Long names get a wider board; it grows away from the road, never onto it.
      gate: { position: ringPoint(gateTheta, RING.radius + RING.width / 2 + 1.5 + (gateWidth(town.name) - 3.8) / 2), yaw: yawOf(-tx, -tz) },
      buildings,
    };
    theta += step(townGap);
    return result;
  });

  // --- Side jobs (not on the resume): a stop by the road, in the gap before their town ---
  // (the burger joint, just before Cenareo City: office districts have their lunch spots).
  const tillSpots: Toy[] = [];
  let restaurant: Restaurant | null = null;
  for (const job of resume.sideJobs ?? []) {
    const k = towns.findIndex((t) => t.buildings.some((b) => b.exhibitId === job.before));
    if (k < 0) continue;
    const walkIn = Boolean(job.vote);
    const model: ModelRef = { kit: "city-commercial", name: "building-c" };
    const placed = besideRing(townStarts[k]! - step(townGap) / 2, 1, walkIn ? RESTAURANT_SIZE : modelSize(model));
    exhibits.push({ id: job.id, zone: "career", kind: "place", position: placed.sign, approach: placed.approach, facing: placed.facing, radius: SIGN_RADIUS, title: job.title, role: job.subtitle });
    if (walkIn) {
      // A walk-in restaurant (restaurant.ts): its walls, counter and tables are solid; a till each side of the counter.
      const { center, yaw } = placed.box;
      for (const [x, y, z, w, h, d] of restaurantLocalBoxes()) {
        const at = restaurantToWorld(center, yaw, x, z);
        colliders.push({ center: [at[0], y, at[2]], size: [w, h, d], yaw });
      }
      restaurant = {
        id: job.id,
        center,
        yaw,
        size: RESTAURANT_SIZE,
        choices: (job.vote ?? []).map((name, index) => ({ index, name })),
        tills: TILLS.map((t) => ({ id: t.id, side: t.side, tray: restaurantToWorld(center, yaw, t.tray[0], t.tray[1]), at: restaurantToWorld(center, yaw, t.x, COUNTER_TILL_Z) })),
      };
      for (const seat of SEATS) tillSpots.push({ id: seat.id, display: "seat", button: restaurantToWorld(center, yaw, seat.stand[0], seat.stand[1]) });
      tillSpots.push({ id: BIN_STAND.id, display: "bin", button: restaurantToWorld(center, yaw, BIN_STAND.at[0], BIN_STAND.at[1]) });
      for (const t of TILLS) tillSpots.push({ id: t.id, display: "order", button: restaurantToWorld(center, yaw, t.stand[0], t.stand[1]), till: { side: t.side } });
      continue;
    }
    colliders.push(placed.box);
    // Drawn with the town before the gap (it's on that stretch of road).
    towns[Math.max(0, k - 1)]!.buildings.push({ exhibitId: job.id, box: placed.box, zone: "career", tall: false, style: "cafe", display: "building", front: placed.front, model });
  }

  // --- Workshop: east arc, counter-clockwise from spawn -------------------------------
  const workshopProjects = resume.projects.filter((p) => !p.course);
  const workshop: Building[] = workshopProjects
    .filter((p) => !p.offRoad)
    .map((p, i) => {
      const t = WORKSHOP_START - (i * PROJECT_SPACING) / RING.radius;
      const side: 1 | -1 = i % 2 === 0 ? -1 : 1; // inside first (toward the mountain)
      const display = p.display ?? "building";
      const model = display === "building" ? workshopModel(p.style ?? "lab", i) : null;
      const placed = besideRing(t, side, model ? modelSize(model) : footprintOf(display, p.style));
      if (display === "life") placed.box.walkable = true;
      colliders.push(placed.box);
      exhibits.push({
        id: p.id,
        zone: "workshop",
        kind: "project",
        position: placed.sign,
        approach: placed.approach,
        facing: placed.facing,
        radius: SIGN_RADIUS,
        title: p.title,
      });
      // Screens here too (most buildings, not all): the DOOH years spill into the workshop.
      // A website's building always has a screen to show its site on: a totem if nothing else.
      const cycled = p.style === "chapel" || display !== "building" ? undefined : WORKSHOP_DOOH[i % WORKSHOP_DOOH.length];
      const dooh = cycled ?? (p.screenshot && display === "building" ? ("totem" as const) : undefined);
      if (dooh === "totem") colliders.push(buildingTotemBox(placed.box, placed.front));
      return {
        exhibitId: p.id,
        box: placed.box,
        zone: "workshop" as const,
        tall: false,
        dooh,
        style: p.style ?? "lab",
        display,
        front: placed.front,
        ...(model ? { model } : {}),
        ...(p.video ? { video: p.video } : {}),
        ...(p.screenshot ? { screenshot: p.screenshot } : {}),
      };
    });
  // Off-road side projects: tucked in a back row behind the workshop, down a footpath.
  workshopProjects
    .filter((p) => p.offRoad)
    .forEach((p, i) => {
      const theta = WORKSHOP_START - ((i * 2 + 1) * PROJECT_SPACING) / RING.radius;
      const display = p.display ?? "building";
      const model = display === "building" ? workshopModel(p.style ?? "lab", i + 5) : null;
      pendingBackRow.push({ theta, into: workshop, zone: "workshop", id: p.id, style: p.style ?? "lab", title: p.title, display, ...(model ? { model } : {}), ...(p.video ? { video: p.video } : {}), ...(p.screenshot ? { screenshot: p.screenshot } : {}) });
    });

  // --- Back rows, now that every roadside building stands ---------------------------
  for (const b of pendingBackRow) {
    const spot = backRowSpot(b.theta, b.model ? modelSize(b.model) : b.display === "building" ? [6, 5, 6] : footprintOf(b.display));
    if (b.display === "life") spot.box.walkable = true;
    colliders.push(spot.box);
    footpaths.push(spot.footpath);
    exhibits.push({ id: b.id, zone: b.zone, kind: "project", position: spot.sign, approach: spot.approach, facing: spot.facing, radius: SIGN_RADIUS, title: b.title, role: b.role });
    b.into.push({
      exhibitId: b.id,
      box: spot.box,
      zone: b.zone,
      tall: false,
      style: b.style,
      display: b.display,
      front: spot.front,
      ...(b.model ? { model: b.model } : {}),
      ...(b.video ? { video: b.video } : {}),
      ...(b.screenshot ? { screenshot: b.screenshot } : {}),
    });
  }

  // --- The gym: a walk-in hall outside the road behind the workshop, door to the road ---
  const gym = placeGym(colliders, exhibits, footpaths);
  if (gym) {
    for (const [x, y, z, w, h, d] of gymLocalBoxes()) {
      const at = gymToWorld(gym.center, gym.yaw, x, z);
      colliders.push({ center: [at[0], y, at[2]], size: [w, h, d], yaw: gym.yaw });
    }
  }

  // --- Toys: set pieces and footage with a button (M3) --------------------------------
  const toys: Toy[] = workshop.flatMap((b) => {
    const kind: ToyKind | null =
      b.display === "snake" || b.display === "life" || b.display === "shredder" ? b.display : b.video ? "video" : null;
    if (!kind) return [];
    const [x, z] = toyButtonLocal(kind, b.box.size, b.front);
    return [{ id: b.exhibitId, display: kind, button: offsetBy(b.box.center, b.box.yaw, x, z, 0), building: b, ...(b.video ? { video: b.video } : {}) }];
  });

  // --- The marathon: its start pad by spawn, on the ring road's outer edge ------------
  toys.push({ id: "marathon", display: "marathon", button: MARATHON_START });
  toys.push(...tillSpots);
  // --- Dodge the skillshots (LoL): the rift in the meadow west of the trail -------------
  toys.push({ id: "rift", display: "rift", button: RIFT_CENTER });
  // --- The gym's stations (its building is placed below): one toy each, where you stand -----
  if (gym) toys.push(...gym.stations.map((st) => ({ id: st.id, display: "gym" as const, button: gymToWorld(gym.center, gym.yaw, ...(GYM_STATIONS.find((g) => g.id === st.id)!.stand)) })));
  // --- The parkour course: behind the mountain, its pieces solid --------------------
  toys.push({ id: "parkour", display: "parkour", button: parkourPoint(-1.5) });
  colliders.push(...PARKOUR_BOXES);

  // --- The Smash fight: its pad on the mountain shelf's arena ---------------------------
  toys.push({ id: "smash-fight", display: "smash", button: FIGHT_PAD });

  // --- Hobbies: signs along the trail toward the mountain ------------------------------
  const trailHalf = TRAIL.width / 2;
  // Each sign on whichever side of the trail is roomier: clear of the practice boulders and
  // the trail's totem (alternating when it's even).
  const trailObstacles: [number, number][] = [...BOULDERS.map((b): [number, number] => [b.center[0], b.center[2]]), TRAIL_TOTEM];
  resume.hobbies.filter((h) => (h.at ?? "trail") === "arena").forEach((h, i) => {
    // Up on the shelf's arena, beside its game (the Smash fight): east of the fight pad.
    const position = shelfPoint(-0.5 - i * 0.12, 0.62);
    const approach = shelfPoint(-0.42 - i * 0.12, 0.62);
    exhibits.push({
      id: h.id,
      zone: "hobby",
      kind: "hobby",
      position,
      approach,
      facing: yawOf(approach[0] - position[0], approach[2] - position[2]),
      radius: SIGN_RADIUS,
      title: h.name,
    });
  });
  resume.hobbies.filter((h) => (h.at ?? "trail") === "trail").forEach((h, i) => {
    const z = TRAIL.to[1] + 6 + i * 8;
    const room = (side: number) => Math.min(...trailObstacles.map(([x, oz]) => Math.hypot(side * (trailHalf + 1.2) - x, z - oz)));
    const side = room(1) >= room(-1) ? 1 : -1;
    exhibits.push({
      id: h.id,
      zone: "hobby",
      kind: "hobby",
      position: [side * (trailHalf + 1.2), 0, z],
      approach: [side * (trailHalf - 0.5), 0, z], // on the trail, on the sign's side
      facing: side > 0 ? -Math.PI / 2 : Math.PI / 2,
      radius: SIGN_RADIUS,
      title: h.name,
    });
  });

  // --- DOOH totems beyond Cenareo City: the plaza, the trail, the workshop, the towns' gates --
  const totemAt = (at: Vec3, yaw: number): Box => ({ center: [at[0], TOTEM_SIZE[1] / 2, at[2]], size: TOTEM_SIZE, yaw });
  const totems: Box[] = [
    totemAt([-7, 0, -6], yawOf(7, 6)), // plaza, screen toward spawn
    totemAt([TRAIL_TOTEM[0], 0, TRAIL_TOTEM[1]], Math.PI / 2), // trail entrance, screen toward the trail
    ...towns.slice(0, -1).map((t) => {
      // Just before the gate, on the road's outside edge, facing oncoming travelers.
      const theta = Math.atan2(-(t.gate.position[0] - VALLEY_CENTER[0]), t.gate.position[2] - VALLEY_CENTER[2]) - 4 / RING.radius;
      return totemAt(ringPoint(theta, RING.radius + RING.width / 2 + 1.5), t.gate.yaw);
    }),
    (() => {
      // Workshop entrance: between spawn and the first project, facing spawn.
      const theta = WORKSHOP_START + 8 / RING.radius;
      const [tx, tz] = ringTangent(theta);
      return totemAt(ringPoint(theta, RING.radius + RING.width / 2 + 1.5), yawOf(tx, tz));
    })(),
  ];
  colliders.push(...totems);

  // --- DOOH installations in Cenareo City: a ring screen, and a billboard at the gate --
  const cenareo = towns.at(-1)!;
  const gateTheta = Math.atan2(-(cenareo.gate.position[0] - VALLEY_CENTER[0]), cenareo.gate.position[2] - VALLEY_CENTER[2]);
  /** Nearest clear spot to `theta` at ring distance `r` (searching both ways along the ring). */
  const findSpot = (theta: number, r: number, clearance: number): Vec3 => {
    const clear = (at: Vec3) =>
      !onPath(at, clearance + 0.5) &&
      footpaths.every((f) => distToFootpath(at, f) > clearance + FOOTPATH_WIDTH) &&
      colliders.every((b) => flatDist(at, b.center) > boxRadius(b) + clearance + 1) &&
      exhibits.every((e) => flatDist(at, e.position) > e.radius + clearance + 1);
    for (let k = 0; k < 240; k++) {
      for (const sign of [1, -1]) {
        const at = ringPoint(theta + (sign * k * 0.5 * DEG), r);
        if (clear(at)) return at;
      }
    }
    return ringPoint(theta, r); // unreachable with the real layout (a test guards it)
  };
  const billboardAt = findSpot(gateTheta - 14 / RING.radius, RING.radius + RING.width / 2 + 7, BILLBOARD.width / 2);
  const ringAt = findSpot(cenareo.theta, RING.radius - RING.width / 2 - 3.5, RING_SCREEN.radius + 0.5);
  const installations: Installation[] = [
    // Broadside to the road, a little turned toward travelers arriving from spawn.
    { kind: "billboard", center: billboardAt, yaw: radialYaw(gateTheta) - 0.5 },
    { kind: "ring", center: ringAt, yaw: 0 },
  ];
  colliders.push(...installations.flatMap(installationColliders));

  // --- Hills: in the gaps between towns and outside the ring, clear of everything -----
  const hills: Hill[] = [];
  const candidates: { theta: number; r: number; radius: number }[] = [];
  for (let deg = 0; deg < 360; deg += 12) {
    candidates.push({ theta: deg * DEG, r: RING.radius + 44, radius: 14 }); // outer rim
    candidates.push({ theta: (deg + 6) * DEG, r: RING.radius + 27, radius: 8 }); // behind the towns
    candidates.push({ theta: (deg + 6) * DEG, r: RING.radius - 22, radius: 7 }); // inner slopes
  }
  for (const c of candidates) {
    const hill: Hill = { center: ringPoint(c.theta, c.r), radius: c.radius };
    if (hillIsClear(hill, colliders, exhibits) && footpaths.every((f) => distToFootpath(hill.center, f) > hill.radius + 2) && (!gym || distToFootpath(hill.center, gym.road) > hill.radius + GYM_ROAD_WIDTH)) hills.push(hill);
  }

  // --- Secrets: hidden off-road, behind their town or on the far side ---------------
  const blockers = () => [
    ...colliders.map((b) => ({ at: b.center, r: boxRadius(b) })),
    ...hills.map((h) => ({ at: h.center, r: h.radius })),
    ...exhibits.map((e) => ({ at: e.position, r: e.radius })),
    // Footpaths, sampled every 2 m.
    ...footpaths.flatMap((f) => {
      const n = Math.ceil(Math.hypot(f.to[0] - f.from[0], f.to[1] - f.from[1]) / 2);
      return Array.from({ length: n + 1 }, (_, k) => ({
        at: [f.from[0] + ((f.to[0] - f.from[0]) * k) / n, 0, f.from[1] + ((f.to[1] - f.from[1]) * k) / n] as Vec3,
        r: FOOTPATH_WIDTH / 2,
      }));
    }),
    // The billboard's panel is overhead: keep trees from growing through it.
    ...installations.map((i) => ({ at: i.center, r: i.kind === "billboard" ? BILLBOARD.width / 2 : RING_SCREEN.radius })),
    ...toys.filter((t) => t.display === "barrier").map((t) => ({ at: t.button, r: BARRIER_ARENA })),
    ...toys.filter((t) => t.display === "gauntlet").map((t) => ({ at: t.button, r: 2.5 })),
    { at: RIFT_CENTER, r: 12 }, // the rift: open ground to dodge on
    ...(gym ? [{ at: gym.center, r: Math.hypot(GYM_SIZE[0], GYM_SIZE[2]) / 2 + 3 }, ...gymRoadSamples(gym).map((at) => ({ at, r: GYM_ROAD_WIDTH / 2 }))] : []),
    ...Array.from({ length: 9 }, (_, k) => ({ at: parkourPoint(-2 + k * 3), r: 2.5 })),
  ];
  for (const secret of resume.secrets ?? []) {
    const town = towns.find((t) => t.id === secret.near);
    const baseTheta = town ? town.theta : FAR_SIDE_THETA;
    let spot: Vec3 | null = null;
    // Search outward from behind the town for the first clear, hidden spot.
    search: for (const r of [RING.radius + 30, RING.radius + 36, RING.radius - 26, RING.radius + 24]) {
      for (let k = 0; k < 24; k++) {
        const t = baseTheta + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 3 * DEG;
        const candidate = ringPoint(t, r);
        if (isHidden(candidate) && blockers().every((b) => flatDist(candidate, b.at) > b.r + 5)) {
          spot = candidate;
          break search;
        }
      }
    }
    if (!spot) continue; // no room: the secret simply isn't placed (tests catch this)
    // Readers walk up from the road side.
    const toRoad = RING.radius - flatDist(spot, VALLEY_CENTER) > 0 ? 1 : -1;
    const [cx, , cz] = VALLEY_CENTER;
    const d = flatDist(spot, VALLEY_CENTER);
    const ux = (spot[0] - cx) / d;
    const uz = (spot[2] - cz) / d;
    const approach: Vec3 = [spot[0] + toRoad * ux * 2, 0, spot[2] + toRoad * uz * 2];
    exhibits.push({
      id: secret.id,
      zone: "hobby",
      kind: "secret",
      position: spot,
      approach,
      facing: yawOf(approach[0] - spot[0], approach[2] - spot[2]),
      radius: SIGN_RADIUS,
      title: secret.title,
    });
    // A secret with a game stands beside it: the high school 3D game's barrier (dormant),
    // or the mind-controlled hand on its base (the gauntlet you put on).
    if (secret.game) {
      const away = secret.game === "barrier" ? 5 : 3;
      const home = [away, -away]
        .map((side): Vec3 => [spot[0] - uz * side, 0, spot[2] + ux * side])
        .find((at) => isHidden(at) && blockers().every((b) => b.at === spot || flatDist(at, b.at) > b.r + 2));
      if (home) toys.push({ id: `${secret.id}-${secret.game}`, display: secret.game, button: home });
    }
  }

  // --- Decor: trees across the valley, rocks at the mountain's foot, trail boulders -----
  const props: Prop[] = [];
  const random = rng(20100913);
  const clear = (at: Vec3, r: number, margin = 2) =>
    !onPath(at, r + margin) &&
    footpaths.every((f) => distToFootpath(at, f) > r + margin + FOOTPATH_WIDTH / 2) &&
    blockers().every((b) => flatDist(at, b.at) > b.r + r + margin) &&
    props.every((p) => flatDist(at, p.position) > p.size + r + 1.5);
  // --- Set dressing: the Philippine corner by the CaZa buildings, the Teesside corner in the gap between the workshop and the career path (corners.ts) ---
  const decor: Decor[] = [];
  const anchors: Record<"philippines" | "takeaway", Vec3[]> = {
    philippines: exhibits.filter((e) => /^(caza-de-pinoy|caza-events|wedding-invitation)$/.test(e.id)).map((e) => e.position),
    takeaway: exhibits.filter((e) => e.id === "burger-joint").map((e) => e.position),
  };
  // Teesside: outside the road, in the empty stretch where the workshop's last building (CaZa de Pinoy)
  // meets the career's first (the architecture studio). Each piece has its own slot (ring angle, meters
  // past the road edge) along the stretch, and they all face the road. (The parmo takeaway stands apart, by the burger joint.)
  const TEESSIDE_SLOTS: Partial<Record<DecorKind, [number, number]>> = {
    fingerpost: [231, 5], phonebox: [236, 4], terrace: [244, 8], mannequin: [252, 3],
  };
  const roadEdge = RING.radius + RING.width / 2;
  DECOR_ORDER.forEach((kind, n) => {
    const spec = DECOR[kind];
    const slot = TEESSIDE_SLOTS[kind];
    const list = spec.corner === "teesside" ? [] : anchors[spec.corner];
    const anchor = slot ? ringPoint(slot[0] * DEG, roadEdge + slot[1]) : list[n % list.length];
    if (!anchor) return;
    search: for (let d = slot ? 0 : 4; d <= 34; d += 2) {
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2 + n;
        const at: Vec3 = [anchor[0] + Math.cos(a) * d, 0, anchor[2] + Math.sin(a) * d];
        if (flatDist(at, VALLEY_CENTER) > WORLD_RADIUS - 10 || !clear(at, spec.clearance, 1) || decor.some((o) => flatDist(o.position, at) < DECOR[o.kind].clearance + spec.clearance + 1)) continue;
        // Facing the road (or its building): yaw turns local +Z toward the anchor, or toward the mountain's center (the road) for a slot.
        const yaw = slot ? Math.atan2(VALLEY_CENTER[0] - at[0], VALLEY_CENTER[2] - at[2]) : Math.atan2(anchor[0] - at[0], anchor[2] - at[2]);
        decor.push({ kind, corner: spec.corner, position: at, yaw });
        for (const [x, y, z, w, h, dd] of spec.solid) {
          const c = Math.cos(yaw), s = Math.sin(yaw);
          colliders.push({ center: [at[0] + x * c + z * s, y, at[2] - x * s + z * c], size: [w, h, dd], yaw });
        }
        break search;
      }
    }
  });
  // Practice boulders beside the trail first (climbable, see boulders.ts), so trees keep clear of them.
  for (const b of BOULDERS) props.push({ kind: "boulder", position: b.center, size: boulderRadius(b), yaw: b.yaw });
  for (let i = 0; i < 700 && props.filter((p) => p.kind === "tree").length < 110; i++) {
    const t = random() * Math.PI * 2;
    const r = MOUNTAIN.radius + 6 + random() * (WORLD_RADIUS - MOUNTAIN.radius - 16);
    const at = ringPoint(t, r);
    const size = 1.2 + random() * 1.3;
    if (clear(at, size)) props.push({ kind: "tree", position: at, size, yaw: random() * Math.PI * 2 });
  }
  for (let i = 0; i < 200 && props.filter((p) => p.kind === "rock").length < 18; i++) {
    const at = ringPoint(random() * Math.PI * 2, MOUNTAIN.radius + 2 + random() * 6);
    const size = 1 + random() * 1.8;
    if (clear(at, size, 1)) props.push({ kind: "rock", position: at, size, yaw: random() * Math.PI * 2 });
  }
  // A few trees out in the meadow between the valley and the rim.
  for (let i = 0; i < 400 && props.filter((p) => p.kind === "tree").length < 145; i++) {
    const at = ringPoint(random() * Math.PI * 2, WORLD_RADIUS + 5 + random() * (RIM.radius - RIM.hillRadius - WORLD_RADIUS - 15));
    const size = 1.3 + random() * 1.4;
    if (clear(at, size, 4)) props.push({ kind: "tree", position: at, size, yaw: random() * Math.PI * 2 });
  }

  // The rim: overlapping steep hills all the way round, a little irregular.
  const rim: Hill[] = Array.from({ length: RIM.count }, (_, i) => {
    const wobble = Math.sin(i * 2.7) * 0.5 + Math.sin(i * 1.3 + 1) * 0.5;
    return {
      center: ringPoint((i / RIM.count) * Math.PI * 2, RIM.radius + wobble * 8),
      radius: RIM.hillRadius * (1 + 0.15 * Math.sin(i * 3.1 + 0.4)),
      exposed: RIM.exposed + 0.08 * Math.sin(i * 1.9),
    };
  });

  return {
    plazaRadius: PLAZA_RADIUS,
    ring: { center: VALLEY_CENTER, radius: RING.radius, width: RING.width },
    trail: TRAIL,
    towns,
    workshop,
    exhibits,
    hills,
    rim,
    props,
    placesDropped,
    footpaths,
    totems,
    toys,
    gym,
    restaurant,
    installations,
    mountain: MOUNTAIN,
    colliders,
    decor,
    worldRadius: WORLD_RADIUS,
  };
}

/** The marathon: its start pad (just past spawn, off the road), and its 8 checkpoints round the ring (the last: the finish). */
export const MARATHON_START: Vec3 = ringPoint(0.04, RING.radius + RING.width / 2 + 2.5);
export const MARATHON_CHECKPOINTS: Vec3[] = Array.from({ length: 8 }, (_, k) => ringPoint(((k + 1) / 8) * Math.PI * 2 - 0.0001, RING.radius + RING.width / 2 + 1));

/** Dodge the skillshots: the rift's middle (its start pad), in the meadow west of the trail. */
export const RIFT_CENTER: Vec3 = [-21, 0, -24];

/** The parkour course: a straight line behind the mountain (games/parkour's `s` runs along it). */
export const PARKOUR_FROM: Vec3 = ringPoint((147 * Math.PI) / 180, 53);
const PARKOUR_END = ringPoint((167 * Math.PI) / 180, 53);
const PARKOUR_LEN = Math.hypot(PARKOUR_END[0] - PARKOUR_FROM[0], PARKOUR_END[2] - PARKOUR_FROM[2]);
/** Unit vectors: along the course, and across it (to its left). */
export const PARKOUR_DIR: [number, number] = [(PARKOUR_END[0] - PARKOUR_FROM[0]) / PARKOUR_LEN, (PARKOUR_END[2] - PARKOUR_FROM[2]) / PARKOUR_LEN];
export const parkourPoint = (s: number, side = 0): Vec3 => [PARKOUR_FROM[0] + PARKOUR_DIR[0] * s - PARKOUR_DIR[1] * side, 0, PARKOUR_FROM[2] + PARKOUR_DIR[1] * s + PARKOUR_DIR[0] * side];
/** A world point on the course's frame: [s, side]. */
export const parkourFrame = (x: number, z: number): [number, number] => {
  const [dx, dz] = [x - PARKOUR_FROM[0], z - PARKOUR_FROM[2]];
  return [dx * PARKOUR_DIR[0] + dz * PARKOUR_DIR[1], -dx * PARKOUR_DIR[1] + dz * PARKOUR_DIR[0]];
};
export const PARKOUR_BOXES: Box[] = PARKOUR_COURSE.map((p) => {
  const c = parkourPoint((p.s0 + p.s1) / 2);
  return { center: [c[0], p.top / 2, c[2]], size: [p.width, p.top, p.s1 - p.s0], yaw: Math.atan2(PARKOUR_DIR[0], PARKOUR_DIR[1]) };
});

/** Points along the gym's road spur (every 2 m), for keeping trees and decor off it. */
function gymRoadSamples(gym: Gym): Vec3[] {
  const [a, b] = [gym.road.from, gym.road.to];
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
  return Array.from({ length: n + 1 }, (_, k): Vec3 => [a[0] + ((b[0] - a[0]) * k) / n, 0, a[1] + ((b[1] - a[1]) * k) / n]);
}

/**
 * The gym's spot: behind the workshop, past its back row, the first clear stretch of the arc
 * (searching along the workshop's way, then a little farther from the road).
 */
function placeGym(colliders: Box[], exhibits: ExhibitSpot[], footpaths: Footpath[]): Gym | null {
  const [w, h, d] = GYM_SIZE;
  const radius = Math.hypot(w, d) / 2;
  const roadEdge = RING.radius + RING.width / 2;
  for (const offset of [26, 30, 34]) {
    for (let deg = 0; deg < 110; deg += 1) {
      const theta = WORKSHOP_START - deg * DEG;
      const center = ringPoint(theta, roadEdge + offset + d / 2);
      const road: Footpath = { from: [ringPoint(theta, roadEdge - 0.5)[0], ringPoint(theta, roadEdge - 0.5)[2]], to: [ringPoint(theta, roadEdge + offset)[0], ringPoint(theta, roadEdge + offset)[2]] };
      const spur = Array.from({ length: Math.ceil((offset + 0.5) / 2) + 1 }, (_, k): Vec3 => ringPoint(theta, roadEdge - 0.5 + Math.min(offset + 0.5, k * 2)));
      const clear =
        spur.every((at) => colliders.every((b) => flatDist(at, b.center) > boxRadius(b) + GYM_ROAD_WIDTH / 2 + 1) && exhibits.every((e) => flatDist(at, e.position) > GYM_ROAD_WIDTH / 2 + 2) && footpaths.every((f) => distToFootpath(at, f) > FOOTPATH_WIDTH / 2 + GYM_ROAD_WIDTH / 2 + 1)) &&
        flatDist(center, VALLEY_CENTER) + radius < WORLD_RADIUS - 4 &&
        colliders.every((b) => flatDist(center, b.center) > boxRadius(b) + radius + 3) &&
        exhibits.every((e) => flatDist(center, e.position) > e.radius + radius) &&
        footpaths.every((f) => distToFootpath(center, f) > radius + FOOTPATH_WIDTH);
      if (!clear) continue;
      const yaw = radialYaw(theta);
      return {
        center: [center[0], h / 2, center[2]],
        yaw,
        size: [w, h, d],
        road,
        stations: GYM_STATIONS.map((st) => {
          const at = gymToWorld(center, yaw, st.at[0], st.at[1]);
          // Benches lie with their rack to the back wall: turned half a round from the building's frame.
          return { id: st.id, kind: st.kind, at, yaw: st.kind === "bench" ? yaw + Math.PI : yaw };
        }),
      };
    }
  }
  return null;
}

/** The totem at the trail's entrance (x, z). */
const TRAIL_TOTEM: [number, number] = [-3.8, -16];

/** Where the far-side secret hides: the empty north-east back of the valley. */
const FAR_SIDE_THETA = 220 * DEG;

/** True when a point is on (or right next to) the road, the trail or the plaza. */
function onPath(at: Vec3, margin: number): boolean {
  const fromCenter = flatDist(at, VALLEY_CENTER);
  if (Math.abs(fromCenter - RING.radius) < RING.width / 2 + margin) return true;
  if (flatDist(at, [0, 0, 0]) < PLAZA_RADIUS + margin) return true;
  if (Math.abs(at[0]) < TRAIL.width / 2 + margin && at[2] < 0 && at[2] > TRAIL.to[1] - 6) return true;
  // The bouldering wall's approach, at the foot of the mountain.
  if (Math.abs(at[0]) < 7 + margin && at[2] < TRAIL.to[1] + 2 && at[2] > TRAIL.to[1] - 10) return true;
  return fromCenter < MOUNTAIN.radius + 1; // on the mountain itself
}

/** A secret must be off every path, well away from the road so it takes exploring to find. */
export const SECRET_ROAD_CLEARANCE = 14;
function isHidden(at: Vec3): boolean {
  if (onPath(at, SECRET_ROAD_CLEARANCE)) return false;
  return flatDist(at, VALLEY_CENTER) < WORLD_RADIUS - 8;
}

/** Bounding-circle radius of a box on the ground plane. */
export const boxRadius = (b: Box) => Math.hypot(b.size[0], b.size[2]) / 2;
const flatDist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** Hills must stay off the road, the trail, the plaza, the mountain, buildings, signs and boulders. */
function hillIsClear(hill: Hill, boxes: Box[], signs: ExhibitSpot[]): boolean {
  const fromCenter = flatDist(hill.center, VALLEY_CENTER);
  const roadMargin = RING.width / 2 + 6;
  if (Math.abs(fromCenter - RING.radius) < hill.radius + roadMargin) return false;
  if (fromCenter < MOUNTAIN.radius + hill.radius + 4) return false;
  if (flatDist(hill.center, [0, 0, 0]) < PLAZA_RADIUS + hill.radius + 6) return false;
  if (Math.abs(hill.center[0]) < hill.radius + 6 && hill.center[2] < 0 && hill.center[2] > TRAIL.to[1] - 10) return false;
  if (boxes.some((b) => flatDist(hill.center, b.center) < hill.radius + boxRadius(b) + 4)) return false;
  if (signs.some((s) => flatDist(hill.center, s.position) < hill.radius + s.radius + 3)) return false;
  if (BOULDERS.some((b) => flatDist(hill.center, b.center) < hill.radius + boulderRadius(b) + 2)) return false;
  return fromCenter + hill.radius < WORLD_RADIUS - 5;
}

export function exhibitIds(plan: WorldPlan): string[] {
  return plan.exhibits.map((e) => e.id);
}
