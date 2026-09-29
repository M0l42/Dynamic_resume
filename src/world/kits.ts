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
 * Workshop projects: houses (these were built at home), a proper shopfront for the shop.
 * The chapel keeps its code-built steeple (no kit has one).
 */
export function workshopModel(style: BuildingStyle, index: number): ModelRef | null {
  if (style === "chapel") return null;
  if (style === "shop") return { kit: "city-commercial", name: "building-b" };
  return { kit: "city-suburban", name: HOUSES[(index * 3 + 1) % HOUSES.length]! };
}

function bounds(ref: ModelRef) {
  const b = (models[ref.kit] as Record<string, { size: number[]; min: number[] }>)[ref.name];
  if (!b) throw new Error(`model ${ref.kit}/${ref.name} is not in models.json (run npm run assets)`);
  return b;
}

/** The model's footprint in meters: [width, height, depth]. */
export function modelSize(ref: ModelRef, scale = KIT_SCALE): Vec3 {
  const { size } = bounds(ref);
  return [size[0]! * scale, size[1]! * scale, size[2]! * scale];
}

/** Offset (meters, model space) that puts the model's bounds centered on x/z, feet at y = 0. */
export function modelOffset(ref: ModelRef, scale = KIT_SCALE): Vec3 {
  const { size, min } = bounds(ref);
  return [-(min[0]! + size[0]! / 2) * scale, -min[1]! * scale, -(min[2]! + size[2]! / 2) * scale];
}
