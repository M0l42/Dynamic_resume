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
 * Cenareo City's models per building style, used in turn. Only models narrow enough for
 * the road spacing (≤ ~10 m wide once scaled) are listed. Every model's door faces +Z.
 */
const CENAREO: Partial<Record<BuildingStyle, string[]>> = {
  tower: ["building-skyscraper-a", "building-skyscraper-e", "building-skyscraper-c"],
  office: ["building-l", "building-i", "building-g"],
  cafe: ["building-c"],
  lab: ["building-f"],
  garage: ["building-d"],
  shop: ["building-b"],
};

export function cenareoModel(style: BuildingStyle, index: number): ModelRef | null {
  const list = CENAREO[style];
  return list ? { kit: "city-commercial", name: list[index % list.length]! } : null;
}

function bounds(ref: ModelRef) {
  const b = (models[ref.kit] as Record<string, { size: number[]; min: number[] }>)[ref.name];
  if (!b) throw new Error(`model ${ref.kit}/${ref.name} is not in models.json (run npm run assets)`);
  return b;
}

/** The model's footprint in meters: [width, height, depth]. */
export function modelSize(ref: ModelRef): Vec3 {
  const { size } = bounds(ref);
  return [size[0]! * KIT_SCALE, size[1]! * KIT_SCALE, size[2]! * KIT_SCALE];
}

/** Offset (meters, model space) that puts the model's bounds centered on x/z, feet at y = 0. */
export function modelOffset(ref: ModelRef): Vec3 {
  const { size, min } = bounds(ref);
  return [-(min[0]! + size[0]! / 2) * KIT_SCALE, -min[1]! * KIT_SCALE, -(min[2]! + size[2]! / 2) * KIT_SCALE];
}
