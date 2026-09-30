import { Suspense, useEffect, useMemo, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { prefersReducedMotion } from "../core/input";
import {
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  SRGBColorSpace,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  TextureLoader,
  Vector3,
  type BufferGeometry,
  type ShaderMaterial,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { BuildingStyle } from "../content/schema";
import { PALETTE } from "./Environment";
import { addGroupCoords, addPanelCoords, addScreenCoords, pageScreenMaterial, screenMaterial, setScreenAtlas } from "./screenMaterial";
import { ATLAS_SIZE, drawAtlas, slideDecks } from "../render/slides";
import { useGame } from "../core/store";
import { bodies } from "../core/bodies";
import { resume as RESUME } from "./plan";
import { KitModel } from "./kitModels";
import { modelScreenBand, modelWallInset } from "./kits";
import { shredderLayout } from "../games/shredder/layout";
import {
  BILLBOARD,
  RING_SCREEN,
  buildingTotemLocal,
  toyButtonLocal,
  type Box,
  type Building,
  type DoohStyle,
  type Installation,
  type ToyKind,
} from "./worldPlan";

/**
 * Blockout buildings: a box plus a few props that say what the place is at a glance
 * (awning = shop, tables = café, dome = lab…), always on the road-facing side (`front`).
 * Cenareo City buildings also carry DOOH screens (facade + totem).
 *
 * Every building is merged into at most two meshes (solid parts with vertex colors, and
 * glowing screens), so a detailed building costs 1–2 draw calls instead of one per part
 * (draw-call budget, 12A: a single town used to cost ~100). Final art replaces these (M2+).
 */

type Vec3 = [number, number, number];
/**
 * screen: a DOOH screen (screenMaterial). "panel" plays on its own, with its own timing;
 * "sync" is one panel of a display that plays as one (video wall, ring, billboard).
 * glow: lit but not a screen (the life grid's cells).
 */
type Part = {
  geometry: BufferGeometry;
  at: Vec3;
  rotation?: Vec3;
  color: string;
  glow?: boolean;
  screen?: "panel" | "sync";
  /** A screen's visible side along its local Z: -1 when it faces back (its image is flipped to read right). */
  face?: 1 | -1;
};

const WALL = { career: "#D9CBB4", workshop: "#CFC3B2", hobby: PALETTE.rock } as const;
const TRIM = "#6B5344";
const GLASS = "#3B4656";
const SLATE = "#2B303A";

const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);

/** A tower's video wall: 3-5 portrait screens side by side, synced to play as one display. */
function videoWallParts(w: number, h: number, d: number, f: 1 | -1, inset = 0): Part[] {
  const out = (m: number) => f * (d / 2 - inset) + f * m;
  const count = w >= 9 ? 5 : 3;
  const span = w * 0.78;
  const gap = 0.12;
  const sw = (span - gap * (count - 1)) / count;
  const sh = Math.min(h * 0.42, sw * 2.2);
  const y = h * 0.12;
  return [
    { geometry: box(span + 0.3, sh + 0.3, 0.1), at: [0, y, out(0.05)], color: SLATE },
    ...Array.from({ length: count }, (_, k): Part => ({
      geometry: box(sw, sh, 0.04),
      at: [-span / 2 + sw / 2 + k * (sw + gap), y, out(0.12)],
      color: PALETTE.career,
      screen: "sync",
      face: f,
    })),
  ];
}

/** Style-specific parts, in building-local space: floor at -h/2, road-facing wall at z = f·d/2. */
function styleParts(style: BuildingStyle, w: number, h: number, d: number, f: 1 | -1, accent: string): Part[] {
  const floor = -h / 2;
  const face = (f * d) / 2;
  const out = (m: number) => face + f * m; // m meters out from the front wall
  const door: Part = { geometry: box(1.3, 2.2, 0.08), at: [0, floor + 1.1, out(0.04)], color: TRIM };
  switch (style) {
    case "office": {
      const rows = Math.floor((h - 2) / 1.8);
      return [
        door,
        ...Array.from({ length: rows }, (_, r): Part => ({
          geometry: box(w * 0.8, 0.8, 0.06),
          at: [0, floor + 3 + r * 1.8, out(0.04)],
          color: GLASS,
        })),
      ];
    }
    case "shop":
      return [
        { geometry: box(w * 0.75, 1.8, 0.06), at: [0, floor + 1.6, out(0.04)], color: GLASS },
        { geometry: box(w * 0.9, 0.12, 1.8), at: [0, floor + 3, out(0.8)], rotation: [f * 0.35, 0, 0], color: accent },
      ];
    case "cafe":
      return [
        door,
        { geometry: box(w * 0.95, 0.12, 2.2), at: [0, floor + 2.8, out(1)], rotation: [f * 0.3, 0, 0], color: PALETTE.hobby },
        ...[-1.8, 1.8].flatMap((x): Part[] => [
          { geometry: box(0.12, 0.9, 0.12), at: [x, floor + 0.45, out(2.4)], color: TRIM },
          { geometry: new CylinderGeometry(0.55, 0.55, 0.08, 10), at: [x, floor + 0.92, out(2.4)], color: PALETTE.career },
        ]),
      ];
    case "lab":
      return [
        door,
        {
          geometry: new SphereGeometry(Math.min(w, d) * 0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
          at: [w * 0.15, h / 2, 0],
          color: PALETTE.snow,
        },
        { geometry: box(0.08, 2.4, 0.08), at: [-w * 0.3, h / 2 + 1.2, 0], color: TRIM },
      ];
    case "garage":
      return [
        { geometry: box(w * 0.7, 3, 0.08), at: [0, floor + 1.5, out(0.04)], color: "#8A8F99" },
        ...[0.6, 1.2, 1.8, 2.4].map((y): Part => ({ geometry: box(w * 0.7, 0.05, 0.04), at: [0, floor + y, out(0.09)], color: TRIM })),
      ];
    case "school":
      return [
        door,
        { geometry: new CylinderGeometry(0.7, 0.7, 0.08, 16), at: [0, h / 2 - 1, out(0.06)], rotation: [Math.PI / 2, 0, 0], color: PALETTE.snow },
        { geometry: box(0.08, 3, 0.08), at: [w / 2 - 0.5, h / 2 + 1.5, out(-0.5)], color: TRIM },
        { geometry: box(0.9, 0.55, 0.04), at: [w / 2 - 0.05, h / 2 + 2.6, out(-0.5)], color: accent },
      ];
    case "tower":
      return [door, ...videoWallParts(w, h, d, f)];
    case "chapel":
      return [
        door,
        { geometry: new ConeGeometry(Math.max(w, d) * 0.72, 2.6, 4), at: [0, h / 2 + 1.3, 0], rotation: [0, Math.PI / 4, 0], color: PALETTE.hobby },
        // Bell tower: rises from the walls through the roof (it used to float above the slope).
        { geometry: box(1.2, 4.4, 1.2), at: [0, h / 2 + 2.2, out(-1)], color: WALL.career },
        { geometry: new ConeGeometry(0.95, 1.3, 4), at: [0, h / 2 + 5.05, out(-1)], rotation: [0, Math.PI / 4, 0], color: PALETTE.hobby },
      ];
  }
}

/**
 * A freestanding, double-sided DOOH totem (the real product is a digital-signage player):
 * plinth, slate body, a lit portrait screen on each face. Local origin at its foot.
 */
function totemParts(at: Vec3, yaw = 0): Part[] {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const local = (x: number, y: number, z: number): Vec3 => [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c];
  const r: Vec3 = [0, yaw, 0];
  return [
    { geometry: box(1.1, 0.3, 0.6), at: local(0, 0.15, 0), rotation: r, color: SLATE },
    { geometry: box(0.9, 2.3, 0.35), at: local(0, 1.45, 0), rotation: r, color: SLATE },
    { geometry: box(0.75, 1.9, 0.04), at: local(0, 1.55, 0.19), rotation: r, color: PALETTE.career, screen: "panel", face: 1 },
    { geometry: box(0.75, 1.9, 0.04), at: local(0, 1.55, -0.19), rotation: r, color: PALETTE.career, screen: "panel", face: -1 },
  ];
}

/**
 * Cenareo City's screens, varied per building (worldPlan's DoohStyle) so the town isn't
 * a row of identical totems: a facade screen plus a freestanding totem by the road;
 * portrait screens built into the facade either side of the door; or screens behind the
 * shop window. Lit placeholders until M2.
 */
/**
 * `inset`: how far the real front wall sits behind the footprint's face (kit models:
 * ledges and sills stick out, see kits.ts modelWallInset). Screens mount on the wall.
 */
/**
 * `band`: where the facade screen goes on a kit model (measured flat wall, above the
 * doors; null = this model has none). Without a model, the blockout default.
 */
type FacadeBand = ReturnType<typeof modelScreenBand> | undefined;

function doohParts(dooh: DoohStyle, style: BuildingStyle, w: number, h: number, d: number, f: 1 | -1, inset = 0, band?: FacadeBand): Part[] {
  const floor = -h / 2;
  const face = f * (d / 2 - inset);
  const out = (m: number) => face + f * m;
  // The big facade screen, in a slate bezel fixed to the wall (a "cadre", like real DOOH).
  const facadeW = w * 0.6;
  const facadeScreen = (): Part[] => {
    if (band === null) return [];
    // Shop-window screens already dress a kit building's front: no big one on top (Nathan).
    if (band && dooh === "window") return [];
    const height = band ? Math.min(1.6, band.top - band.bottom - 0.3) : 1.6;
    const width = band ? Math.min(facadeW, band.width - 0.4) : facadeW;
    const y = band ? floor + (band.bottom + band.top) / 2 : floor + Math.min(h - 1.2, 4.2);
    if (!band || band.face === "front") {
      // The band's center is in the model's own frame; the model is turned half-way round when f = -1.
      const x = band ? band.center * f : 0;
      const z = (m: number) => (band ? f * (d / 2 - band.inset) + f * m : out(m));
      return [
        { geometry: box(width + 0.3, height + 0.3, 0.14), at: [x, y, z(0.07)], color: SLATE },
        { geometry: box(width, height, 0.04), at: [x, y, z(0.16)], color: PALETTE.career, screen: "panel", face: f },
      ];
    }
    // On a side wall: its outward normal is ±X in the model, which the half turn flips with f.
    const n = (band.face === "right" ? 1 : -1) * f;
    const x = (m: number) => n * (w / 2 - band.inset) + n * m;
    const z = band.center * f;
    const turn: Vec3 = [0, (n * Math.PI) / 2, 0];
    return [
      { geometry: box(width + 0.3, height + 0.3, 0.14), at: [x(0.07), y, z], rotation: turn, color: SLATE },
      { geometry: box(width, height, 0.04), at: [x(0.16), y, z], rotation: turn, color: PALETTE.career, screen: "panel", face: 1 },
    ];
  };
  const facade: Part[] = style === "tower" ? [] : facadeScreen(); // towers carry a video wall instead

  switch (dooh) {
    case "totem":
      const [tx, tz] = buildingTotemLocal([w, h, d], f);
      return [...facade, ...totemParts([tx, floor, tz])];
    case "built-in":
      // Flush in the wall, framed in slate: the "integrated" totem.
      return [-1.45, 1.45].flatMap((x): Part[] => [
        { geometry: box(1.05, 2.5, 0.12), at: [x, floor + 1.35, out(0.06)], color: SLATE },
        { geometry: box(0.8, 2.1, 0.04), at: [x, floor + 1.4, out(0.13)], color: PALETTE.career, screen: "panel", face: f },
      ]);
    case "window":
      return [
        ...facade,
        ...[-w * 0.3, w * 0.3].flatMap((x): Part[] => [
          { geometry: box(1.7, 1.15, 0.08), at: [x, floor + 1.45, out(0.08)], color: SLATE },
          { geometry: box(1.45, 0.9, 0.04), at: [x, floor + 1.45, out(0.13)], color: PALETTE.career, screen: "panel", face: f },
        ]),
      ];
  }
}

// --- Set pieces that stand in for a building (the interactive games come in M3) --------

/** A geometry pre-transformed by a matrix, as a part at the origin (for nested frames). */
const baked = (geometry: BufferGeometry, matrix: Matrix4, color: string, glow = false): Part => ({
  geometry: (geometry.index ? geometry.toNonIndexed() : geometry).applyMatrix4(matrix),
  at: [0, 0, 0],
  color,
  glow,
});

/** The Snake project: a blocky snake coiled on a pedestal, its head toward the road, a pixel apple at its feet. */
function snakeStatueParts(h: number, f: 1 | -1): Part[] {
  const floor = -h / 2;
  const c = 0.5; // one grid cell
  const plinth = 2.2; // tall enough that the coils clear the sign in front
  const y0 = floor + plinth + c / 2;
  const cell = (x: number, y: number, z: number, i: number): Part => ({
    geometry: box(c * 0.94, c * 0.94, c * 0.94),
    at: [x * c, y, z * c],
    color: i % 2 ? "#5FA845" : "#4E8F3A",
  });
  const ring = (n: number) => {
    const k = (n - 1) / 2;
    const cells: [number, number][] = [];
    for (let x = -k; x < k; x++) cells.push([x, -k]);
    for (let z = -k; z < k; z++) cells.push([k, z]);
    for (let x = k; x > -k; x--) cells.push([x, k]);
    for (let z = k; z > -k; z--) cells.push([-k, z]);
    return cells;
  };
  const head = y0 + 3 * c + 0.1;
  return [
    { geometry: box(3, plinth, 3), at: [0, floor + plinth / 2, 0], color: "#8A8F99" },
    ...ring(5).map(([x, z], i) => cell(x, y0, z, i)),
    ...ring(3).map(([x, z], i) => cell(x, y0 + c, z, i + 1)),
    ...[2, 3].map((k, i) => cell(0, y0 + k * c, 0, i)),
    // Head, eyes, tongue: facing the road.
    { geometry: box(0.72, 0.6, 0.8), at: [0, head, f * 0.1], color: "#3E7A2E" },
    ...[-0.2, 0.2].flatMap((x): Part[] => [
      { geometry: box(0.16, 0.16, 0.06), at: [x, head + 0.1, f * 0.52], color: "#FFFFFF" },
      { geometry: box(0.08, 0.08, 0.04), at: [x, head + 0.08, f * 0.56], color: SLATE },
    ]),
    { geometry: box(0.08, 0.04, 0.4), at: [0, head - 0.15, f * 0.7], color: PALETTE.hobby },
    // A pixel apple on the ground in front: what the snake is after.
    { geometry: box(0.5, 0.5, 0.5), at: [1.2, floor + 0.25, f * 1.75], color: PALETTE.hobby },
    { geometry: box(0.08, 0.22, 0.08), at: [1.2, floor + 0.6, f * 1.75], color: TRIM },
    { geometry: box(0.22, 0.06, 0.14), at: [1.33, floor + 0.64, f * 1.75], color: "#5FA845" },
  ];
}

/** The Game of Life: a grid set in the ground, walkable. Its live cells are games/life/view.tsx. */
function lifeGridParts(w: number, h: number, d: number, f: 1 | -1): Part[] {
  const floor = -h / 2;
  const n = 24;
  const cell = w / n;
  const lines = Array.from({ length: n + 1 }, (_, i) => -w / 2 + i * cell).flatMap((v): Part[] => [
    { geometry: box(0.03, 0.02, w), at: [v, floor + 0.07, 0], color: "#4A5160" },
    { geometry: box(w, 0.02, 0.03), at: [0, floor + 0.07, v], color: "#4A5160" },
  ]);
  return [
    { geometry: box(w + 0.4, 0.06, w + 0.4), at: [0, floor + 0.03, 0], color: SLATE },
    ...lines,
    ...buttonParts("life", w, h, d, f),
  ];
}

/** A toy's push button (M3): a slate post with a big red cap, where toyButtonLocal puts it. */
function buttonParts(display: ToyKind, w: number, h: number, d: number, f: 1 | -1): Part[] {
  const [x, z] = toyButtonLocal(display, [w, h, d], f);
  const floor = -h / 2;
  return [
    { geometry: box(0.36, 1.0, 0.36), at: [x, floor + 0.5, z], color: SLATE },
    { geometry: new CylinderGeometry(0.2, 0.22, 0.12, 12), at: [x, floor + 1.06, z], color: PALETTE.hobby },
  ];
}

/**
 * The shredder & laser cutter's box (Nathan's Tinkercad design, scaled up): black, a brown
 * band round the top, the shredder's slot on the left, the laser bay with its rails on the
 * right, the basket drawer in front. The moving parts (rollers, gantry, laser, paper, LEDs)
 * are games/shredder/view; they share SHREDDER_LAYOUT.
 */
function shredderParts(w: number, h: number, d: number, f: 1 | -1): Part[] {
  const floor = -h / 2;
  const L = shredderLayout(w, d);
  return [
    { geometry: box(w, L.top - 0.2, d), at: [0, floor + (L.top - 0.2) / 2, 0], color: "#1E2026" },
    // The brown band: a frame round the rim (the laser bay sits sunken inside it).
    ...[-1, 1].map((k): Part => ({ geometry: box(w + 0.06, 0.22, 0.1), at: [0, floor + L.top - 0.11, k * (d / 2 - 0.02)], color: "#8A5A34" })),
    ...[-1, 1].map((k): Part => ({ geometry: box(0.1, 0.22, d + 0.06), at: [k * (w / 2 - 0.02), floor + L.top - 0.11, 0], color: "#8A5A34" })),
    // Shredder deck and its slot (the rollers sit in it).
    { geometry: box(w / 2 - 0.1, 0.05, d - 0.2), at: [-w / 4, floor + L.top - 0.02, 0], color: "#1E2026" },
    { geometry: box(0.5, 0.02, L.bayDepth), at: [L.slotX, floor + L.top + 0.01, 0], color: "#08080A" },
    // Laser bay: a sunken floor, two rails for the gantry, a divider from the shredder.
    { geometry: box(L.bayWidth + 0.2, 0.04, L.bayDepth + 0.2), at: [L.bayX, floor + L.bed - 0.03, 0], color: "#2A2D33" },
    ...[-1, 1].map((k): Part => ({ geometry: box(L.bayWidth + 0.2, 0.06, 0.08), at: [L.bayX, floor + L.bed + 0.05, k * (L.bayDepth / 2 + 0.06)], color: "#9AA0A8" })),
    { geometry: box(0.08, 0.3, d), at: [0.02, floor + L.top - 0.05, 0], color: "#101114" },
    // The basket drawer, under the shredder: its seam and handle.
    { geometry: box(w / 2 - 0.3, 0.02, 0.01), at: [-w / 4, floor + 1.15, f * (d / 2 + 0.006)], color: "#2E3038" },
    { geometry: box(0.8, 0.08, 0.08), at: [-w / 4, floor + 0.85, f * (d / 2 + 0.05)], color: "#A0A0A8" },
  ];
}

/** The book being written: a big open book on a lectern, tilted toward the road, a ribbon hanging out. */
function bookParts(h: number, f: 1 | -1): Part[] {
  const floor = -h / 2;
  const tilt = new Matrix4().makeTranslation(0, floor + 2, 0).multiply(new Matrix4().makeRotationX(f * 0.45));
  const at = (x: number, y: number, z: number, rz = 0) =>
    tilt.clone().multiply(new Matrix4().makeTranslation(x, y, z)).multiply(new Matrix4().makeRotationZ(rz));
  const pages = [-1, 1].flatMap((side): Part[] => {
    const rz = side * 0.12; // outer edges lift, the gutter dips
    const page = at(side * 1.8, 0, 0, rz);
    const lines = Array.from({ length: 12 }, (_, row): Part => {
      const len = row % 4 === 3 ? 1.5 : 2.7;
      const lx = -1.35 + len / 2 + (side < 0 ? 0 : 0.05);
      return baked(box(len, 0.02, 0.07), page.clone().multiply(new Matrix4().makeTranslation(lx, 0.24, -2 + row * 0.36)), "#3B3A44");
    });
    return [baked(box(3.5, 0.45, 4.9), page.clone(), "#F4EBD8"), ...lines];
  });
  return [
    { geometry: box(3.4, 1.4, 2.6), at: [0, floor + 0.7, 0], color: TRIM },
    baked(box(7.5, 0.18, 5.2), at(0, -0.3, 0), PALETTE.hobby), // cover
    ...pages,
    // Ribbon bookmark: along the gutter, then hanging off the front edge.
    baked(box(0.18, 0.03, 1.8), at(0.1, 0.3, f * 1.6), "#B23A30"),
    baked(box(0.18, 1.1, 0.03), at(0.1, -0.25, f * 2.52), "#B23A30"),
  ];
}

/** Bakes transforms and a flat color into each part, then merges them into one geometry. */
function merge(parts: Part[]): BufferGeometry | null {
  if (parts.length === 0) return null;
  const m = new Matrix4();
  const q = new Quaternion();
  const one = new Vector3(1, 1, 1);
  const baked = parts.map((p) => {
    const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry;
    g.applyMatrix4(m.compose(new Vector3(...p.at), q.setFromEuler(new Euler(...(p.rotation ?? [0, 0, 0]))), one));
    const c = new Color(p.color);
    const colors = new Float32Array(g.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([c.r, c.g, c.b], i);
    g.setAttribute("color", new BufferAttribute(colors, 3));
    return g;
  });
  return mergeGeometries(baked);
}

/**
 * All the screens of one object merged into a single mesh on the shared screen material:
 * each "panel" keeps its own face coordinates and timing (phase), and the "sync" panels
 * are laid out together as one display ("flat" or wrapped around a "ring").
 */
function mergeScreens(parts: Part[], phaseSeed: number, syncMode: "flat" | "ring" = "flat"): BufferGeometry | null {
  const m = new Matrix4();
  const q = new Quaternion();
  const one = new Vector3(1, 1, 1);
  const place = (p: Part, g: BufferGeometry) =>
    g.applyMatrix4(m.compose(new Vector3(...p.at), q.setFromEuler(new Euler(...(p.rotation ?? [0, 0, 0]))), one));
  const flat = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g.clone());
  const panels = parts
    .filter((p) => p.screen === "panel")
    .map((p, i) => place(p, addPanelCoords(flat(p.geometry), phaseSeed + i * 2.3, p.face ?? 1)));
  const syncParts = parts.filter((p) => p.screen === "sync");
  let group: BufferGeometry[] = [];
  if (syncParts.length && syncMode === "ring") {
    group = [addScreenCoords(mergeGeometries(syncParts.map((p) => place(p, flat(p.geometry)))), "ring")];
  } else if (syncParts.length) {
    // One display across all the panels; each panel reads its side's way round.
    const placed = syncParts.map((p) => ({ g: place(p, flat(p.geometry)), face: p.face ?? 1 }));
    group = addGroupCoords(placed);
  }
  const all = [...panels, ...group];
  return all.length ? mergeGeometries(all) : null;
}

/** A stable phase from an id, so neighboring screens change slides at different moments. */
const phaseOf = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) * 0.37;

// Shared materials: one of each for every building in the world.
const solidMaterial = new MeshStandardMaterial({ vertexColors: true, flatShading: true });
const glowMaterial = new MeshStandardMaterial({
  vertexColors: true,
  emissive: new Color(PALETTE.career),
  emissiveIntensity: 0.8,
});

export function BuildingMesh({ b }: { b: Building }) {
  const [w, h, d] = b.box.size;
  const [solid, glow, screens] = useMemo(() => {
    const accent = b.zone === "workshop" ? PALETTE.workshop : PALETTE.career;
    const setPiece =
      b.display === "snake" ? [...snakeStatueParts(h, b.front), ...buttonParts("snake", w, h, d, b.front)] : b.display === "life" ? lifeGridParts(w, h, d, b.front) : b.display === "book" ? bookParts(h, b.front) : b.display === "shredder" ? shredderParts(w, h, d, b.front) : null;
    // A final-art model brings its own walls, doors and windows: only the screens go on top.
    const modelScreens = b.model
      ? [
          ...(b.style === "tower" ? videoWallParts(w, h, d, b.front, modelWallInset(b.model)) : []),
          ...(b.dooh ? doohParts(b.dooh, b.style, w, h, d, b.front, modelWallInset(b.model), modelScreenBand(b.model)) : []),
          ...(b.video ? buttonParts("video", w, h, d, b.front) : []),
        ]
      : null;
    const parts: Part[] = setPiece ?? modelScreens ?? [
      { geometry: box(w, h, d), at: [0, 0, 0], color: WALL[b.zone] },
      ...(b.zone === "workshop" && b.style !== "chapel"
        ? [{ geometry: box(w + 0.6, 0.6, d + 0.6), at: [0, h / 2 + 0.3, 0] as Vec3, color: PALETTE.workshop }]
        : []),
      ...styleParts(b.style, w, h, d, b.front, accent),
      ...(b.dooh ? doohParts(b.dooh, b.style, w, h, d, b.front) : []),
      ...(b.video ? buttonParts("video", w, h, d, b.front) : []),
    ];
    return [
      merge(parts.filter((p) => !p.glow && !p.screen)),
      merge(parts.filter((p) => p.glow)),
      mergeScreens(parts, phaseOf(b.exhibitId)),
    ];
  }, [b, w, h, d]);
  const site = useSiteMaterial(b.screenshot);
  return (
    <group position={b.box.center} rotation-y={b.box.yaw}>
      {b.model && (
        <Suspense fallback={null}>
          <KitModel model={b.model} height={h} front={b.front} />
        </Suspense>
      )}
      {solid && <mesh geometry={solid} material={solidMaterial} castShadow receiveShadow />}
      {glow && <mesh geometry={glow} material={glowMaterial} />}
      {screens && <mesh geometry={screens} material={site ?? screenMaterial} />}
    </group>
  );
}

/**
 * A website project's screens show the site itself (M3): its full-page capture, once
 * loaded. Until then (or without one), the slides.
 */
function useSiteMaterial(screenshot: string | undefined): ShaderMaterial | null {
  const [material, setMaterial] = useState<ShaderMaterial | null>(null);
  useEffect(() => {
    if (!screenshot) return;
    let made: ShaderMaterial | null = null;
    const texture = new TextureLoader().load(import.meta.env.BASE_URL + screenshot, (t) => {
      const { width, height } = t.image as { width: number; height: number };
      made = pageScreenMaterial(t, width / height);
      setMaterial(made);
    });
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return () => {
      texture.dispose();
      made?.dispose();
      setMaterial(null);
    };
  }, [screenshot]);
  return material;
}

/** Every freestanding totem outside Cenareo City, merged: two draw calls for all of them. */
export function Totems({ totems }: { totems: Box[] }) {
  const [solid, screens] = useMemo(() => {
    const parts = totems.flatMap((t) => totemParts([t.center[0], 0, t.center[2]], t.yaw));
    return [merge(parts.filter((p) => !p.screen)), mergeScreens(parts, 3.1)];
  }, [totems]);
  return (
    <group name="totems">
      {solid && <mesh geometry={solid} material={solidMaterial} castShadow receiveShadow />}
      {screens && <mesh geometry={screens} material={screenMaterial} />}
    </group>
  );
}

/** The Celio-style ring: screens wrapped around a pillar, above head height. Local origin at its foot. */
function ringParts(): Part[] {
  const n = 16;
  const step = (Math.PI * 2) / n;
  const { radius, bottom, height, column, top } = RING_SCREEN;
  const panelWidth = 2 * radius * Math.tan(step / 2) * 0.95;
  return [
    { geometry: new CylinderGeometry(column, column * 1.3, top, 10), at: [0, top / 2, 0], color: SLATE },
    { geometry: new CylinderGeometry(radius + 0.1, radius + 0.1, 0.14, n), at: [0, bottom - 0.08, 0], color: SLATE },
    { geometry: new CylinderGeometry(radius + 0.1, radius + 0.1, 0.14, n), at: [0, bottom + height + 0.08, 0], color: SLATE },
    ...Array.from({ length: n }, (_, k): Part => {
      const phi = (k + 0.5) * step;
      return {
        geometry: box(panelWidth, height, 0.05),
        at: [Math.sin(phi) * radius, bottom + height / 2, Math.cos(phi) * radius],
        rotation: [0, phi, 0],
        color: PALETTE.career,
        screen: "sync",
      };
    }),
  ];
}

/** The giant billboard: two legs, a slate frame, the same synced image on both faces. */
function billboardParts(): Part[] {
  const { width, height, clearance, legSpread } = BILLBOARD;
  const mid = clearance + height / 2;
  return [
    ...[-1, 1].map((k): Part => ({ geometry: box(0.5, mid, 0.5), at: [(k * legSpread) / 2, mid / 2, 0], color: SLATE })),
    { geometry: box(width + 0.5, height + 0.5, 0.45), at: [0, mid, 0], color: SLATE },
    ...[-1, 1].map((k): Part => ({ geometry: box(width, height, 0.04), at: [0, mid, k * 0.25], color: PALETTE.career, screen: "sync", face: k < 0 ? -1 : 1 })),
  ];
}

export function Installations({ installations }: { installations: Installation[] }) {
  const built = useMemo(
    () =>
      installations.map((i) => {
        const parts = i.kind === "ring" ? ringParts() : billboardParts();
        return { i, solid: merge(parts.filter((p) => !p.screen)), screens: mergeScreens(parts, 0, i.kind === "ring" ? "ring" : "flat")! };
      }),
    [installations],
  );
  return (
    <group name="installations">
      {built.map(({ i, solid, screens }) => (
        <group key={i.kind} position={i.center} rotation-y={i.yaw}>
          {solid && <mesh geometry={solid} material={solidMaterial} castShadow receiveShadow />}
          <mesh geometry={screens} material={screenMaterial} />
        </group>
      ))}
    </group>
  );
}

/**
 * Drives every screen: one clock for all (frozen for reduced motion), and the slide atlas,
 * drawn once the web fonts are ready and redrawn when the language changes.
 */
export function ScreenClock() {
  const reduced = useMemo(prefersReducedMotion, []);
  const lang = useGame((s) => s.lang);
  useEffect(() => {
    let cancelled = false;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = ATLAS_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    document.fonts.ready.then(() => {
      if (cancelled) return;
      drawAtlas(ctx, slideDecks(RESUME, lang));
      texture.needsUpdate = true;
      setScreenAtlas(texture);
      bodies.screenAtlas = canvas;
    });
    return () => {
      cancelled = true;
      texture.dispose();
    };
  }, [lang]);
  useFrame(({ clock }) => {
    screenMaterial.uniforms.uTime!.value = reduced ? 1.5 : clock.elapsedTime;
  });
  return null;
}
