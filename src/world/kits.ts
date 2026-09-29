import type { BuildingStyle } from "../content/schema";
import models from "./models.json";

/**
 * Final-art kits (M2, D22): CC0 Kenney models packed by scripts/assets.ts. The manifest
 * (models.json) holds each model's bounds in kit units, so the pure world plan can size
 * footprints to the real art. Pure: no three.js here.
 */

export type KitName = keyof typeof models;
export type ModelRef = { kit: KitName; name: string };
type Vec3 = [number, number, number];

/** Kit units → meters: a Kenney office (~0.9 × 1.3 units) becomes ~6 m wide, ~9 m tall. */
export const KIT_SCALE = 7;

/**
 * Each town wears one look, picked from what it holds (not its name, so new content just
 * works): the latest career town is the DOOH city, a town with only studies is a campus,
 * the older career towns are suburban streets (terracotta roofs).
 */
export type TownLook = "cenareo" | "campus" | "suburban";

// Models narrow enough for the road spacing (≤ ~10 m wide once scaled). Doors face +Z.
const HOUSES = ["building-type-a", "building-type-c", "building-type-h", "building-type-e", "building-type-p", "building-type-j", "building-type-s", "building-type-o"];
const LOOKS: Record<TownLook, { kit: KitName; byStyle: Partial<Record<BuildingStyle, string[]>>; fallback: string[] }> = {
  cenareo: {
    kit: "city-commercial",
    byStyle: {
      tower: ["building-skyscraper-a", "building-skyscraper-e", "building-skyscraper-c"],
      office: ["building-l", "building-i", "building-g"],
      cafe: ["building-c"],
      lab: ["building-f"],
      garage: ["building-d"],
      shop: ["building-b"],
    },
    fallback: ["building-h", "building-a"],
  },
  campus: {
    kit: "city-commercial",
    byStyle: { school: ["building-h", "building-a"] },
    fallback: ["building-c", "building-b", "building-d", "building-f"],
  },
  suburban: { kit: "city-suburban", byStyle: {}, fallback: HOUSES },
};

/** A town building's model: the look's pick for its style, used in turn. */
export function townModel(look: TownLook, style: BuildingStyle, index: number): ModelRef {
  const { kit, byStyle, fallback } = LOOKS[look];
  const list = byStyle[style] ?? fallback;
  return { kit, name: list[index % list.length]! };
}

/** Kept for Cenareo City's callers: its look's model. */
export const cenareoModel = (style: BuildingStyle, index: number): ModelRef => townModel("cenareo", style, index);

/**
 * Buildings assembled from a modular kit's pieces (Fantasy Town: walls sit on a cell's +X
 * edge, roofs span the cell). `turn` is quarter turns about Y: 0 → +X side, 1 → -Z,
 * 2 → -X, 3 → +Z (the road side). Cells are in kit units, `scale` makes them meters.
 */
export type CompositePart = { name: string; cell: Vec3; turn: 0 | 1 | 2 | 3 };
const W = (name: string, x: number, y: number, z: number, turn: 0 | 1 | 2 | 3): CompositePart => ({ name, cell: [x, y, z], turn });

/**
 * The wedding site's chapel: a bell tower at the front (arched door, round windows up top,
 * a pointed spire) and a three-cell nave behind it (round windows, a cross on the back).
 */
export const COMPOSITES: Record<string, { kit: KitName; scale: number; parts: CompositePart[] }> = {
  chapel: {
    kit: "fantasy-town",
    scale: 4,
    parts: [
      // Tower (front cell, z = +1): two floors and a spire.
      W("wall-doorway-round", 0, 0, 1, 3),
      W("wall", 0, 0, 1, 0),
      W("wall", 0, 0, 1, 2),
      W("wall-window-round", 0, 1, 1, 3),
      W("wall-window-round", 0, 1, 1, 0),
      W("wall-window-round", 0, 1, 1, 2),
      W("wall-window-round", 0, 1, 1, 1),
      W("roof-high-point", 0, 2, 1, 0),
      // Nave (z = 0, -1, -2): windows along the sides, a cross on the back wall.
      W("wall-window-round", 0, 0, 0, 0),
      W("wall-window-round", 0, 0, 0, 2),
      W("wall", 0, 0, -1, 0),
      W("wall", 0, 0, -1, 2),
      W("wall-window-round", 0, 0, -2, 0),
      W("wall-window-round", 0, 0, -2, 2),
      W("wall-detail-cross", 0, 0, -2, 1),
      W("roof-high-gable", 0, 1, 0, 1),
      W("roof-high-gable", 0, 1, -1, 1),
      W("roof-high-gable-end", 0, 1, -2, 0),
    ],
  },
};

/** A part's rotation, as three.js applies rotation-y: +X goes to (cos θ, 0, -sin θ). */
export const partAngle = (turn: CompositePart["turn"]) => (turn * Math.PI) / 2;

/**
 * Workshop projects: houses (these were built at home), a proper shopfront for the shop,
 * and the wedding site's chapel, assembled from the Fantasy Town kit (COMPOSITES).
 */
export function workshopModel(style: BuildingStyle, index: number): ModelRef | null {
  if (style === "chapel") return { kit: "fantasy-town", name: "chapel" };
  if (style === "shop") return { kit: "city-commercial", name: "building-b" };
  return { kit: "city-suburban", name: HOUSES[(index * 3 + 1) % HOUSES.length]! };
}

function pieceBounds(kit: KitName, name: string) {
  const b = (
    models[kit] as Record<
      string,
      { size: number[]; min: number[]; front?: number; screen?: { face: ScreenFace; y0: number; y1: number; u0: number; u1: number; inset: number } }
    >
  )[name];
  if (!b) throw new Error(`model ${kit}/${name} is not in models.json (run npm run assets)`);
  return b;
}

/** A composite's bounds: every part's box, turned and moved into its cell. */
function compositeBounds(kit: KitName, parts: CompositePart[]) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const part of parts) {
    const b = pieceBounds(kit, part.name);
    const a = partAngle(part.turn);
    const [c, sn] = [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
    for (const dx of [0, 1]) {
      for (const dz of [0, 1]) {
        const x = b.min[0]! + dx * b.size[0]!;
        const z = b.min[2]! + dz * b.size[2]!;
        const corner = [part.cell[0] + x * c + z * sn, 0, part.cell[2] - x * sn + z * c];
        for (const i of [0, 2]) {
          min[i] = Math.min(min[i]!, corner[i]!);
          max[i] = Math.max(max[i]!, corner[i]!);
        }
      }
    }
    min[1] = Math.min(min[1]!, part.cell[1] + b.min[1]!);
    max[1] = Math.max(max[1]!, part.cell[1] + b.min[1]! + b.size[1]!);
  }
  return { min, size: [0, 1, 2].map((i) => max[i]! - min[i]!) };
}

function bounds(ref: ModelRef) {
  const composite = COMPOSITES[ref.name];
  return composite && composite.kit === ref.kit ? compositeBounds(composite.kit, composite.parts) : pieceBounds(ref.kit, ref.name);
}

/** How big one kit unit is for this model: composites carry their own scale. */
export const scaleOf = (ref: ModelRef) => COMPOSITES[ref.name]?.scale ?? KIT_SCALE;

/** The model's footprint in meters: [width, height, depth]. */
export function modelSize(ref: ModelRef, scale = scaleOf(ref)): Vec3 {
  const { size } = bounds(ref);
  return [size[0]! * scale, size[1]! * scale, size[2]! * scale];
}

/** Offset (meters, model space) that puts the model's bounds centered on x/z, feet at y = 0. */
export function modelOffset(ref: ModelRef, scale = scaleOf(ref)): Vec3 {
  const { size, min } = bounds(ref);
  return [-(min[0]! + size[0]! / 2) * scale, -min[1]! * scale, -(min[2]! + size[2]! / 2) * scale];
}

/**
 * How far (meters) the model's real front wall sits behind its footprint's face: ledges,
 * sills and eaves set the bounding box, the pipeline measured the wall (models.json
 * `front`). Screens mount on the wall, not in mid-air. 0 when unmeasured.
 */
export function modelWallInset(ref: ModelRef): number {
  if (COMPOSITES[ref.name]) return 0;
  const b = pieceBounds(ref.kit, ref.name);
  return b.front === undefined ? 0 : Math.max(0, (b.min[2]! + b.size[2]! - b.front) * scaleOf(ref));
}

/** Doors top out around here: the facade screen stays above them. */
const DOOR_TOP = 2.4;

export type ScreenFace = "front" | "right" | "left";

/**
 * Where the big facade screen goes on a kit model (meters): the largest rectangle of plain
 * wall (no windows, trims, eaves or porch roofs across it) the pipeline found, on the front
 * or, when the front has none, a side. Kept above the doors. `center` runs along the face
 * (model X on the front, model Z on a side), from the footprint's center; `inset` is how
 * far that wall sits behind the footprint's side. Null: no plain wall, no facade screen.
 */
export function modelScreenBand(
  ref: ModelRef,
): { face: ScreenFace; bottom: number; top: number; center: number; width: number; inset: number } | null {
  if (COMPOSITES[ref.name]) return null;
  const b = pieceBounds(ref.kit, ref.name);
  if (!b.screen) return null;
  const k = scaleOf(ref);
  const bottom = Math.max((b.screen.y0 - b.min[1]!) * k, DOOR_TOP);
  const top = (b.screen.y1 - b.min[1]!) * k;
  if (top - bottom < 0.9) return null;
  const axis = b.screen.face === "front" ? 0 : 2;
  const mid = b.min[axis]! + b.size[axis]! / 2;
  return {
    face: b.screen.face,
    bottom,
    top,
    center: ((b.screen.u0 + b.screen.u1) / 2 - mid) * k,
    width: (b.screen.u1 - b.screen.u0) * k,
    inset: b.screen.inset * k,
  };
}
