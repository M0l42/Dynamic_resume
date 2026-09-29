/**
 * Asset pipeline (D22): art sources → optimized kits in public/models/, plus a manifest of
 * every model's bounds so the pure world plan can size footprints (colliders, signs,
 * screens) to the real art.
 *
 *   art/kenney/<kit>/*.glb  →  one merged GLB per kit (one shared texture, deduped,
 *   welded, meshopt-compressed)  →  public/models/<kit>.glb
 *                                →  src/world/models.json
 *
 * Each source model becomes a named root node in the kit ("building-a"...), so the game
 * fetches one file per kit and clones models by name.
 *
 * Deviation from D22's plan: no KTX2. Kenney kits share one tiny palette PNG (a few KB),
 * so a basis transcoder would cost more than it saves.
 *
 * Run: npm run assets (only when art/ changes; the outputs are committed).
 */
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Document, NodeIO, type Node, type Scene, type vec3 } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, getBounds, meshopt, mergeDocuments, prune, unpartition, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

/**
 * `skip`: source models left out of the kit until the world needs them (each costs download size).
 * `recolorTexture`: palette swatches (pixel rects in the kit's palette PNG) repainted to a
 *   color, keeping each pixel's shading. Kenney kits color everything from one palette.
 * `recolorMaterials`: flat material colors by name (kits without a palette texture).
 */
type Kit = {
  name: string;
  source: string;
  skip?: RegExp;
  recolorTexture?: { rect: [number, number, number, number]; to: string }[];
  recolorMaterials?: Record<string, string>;
  /** Buildings: measure each model's front wall (see frontWall), so screens sit on it. */
  measureFront?: boolean;
};
const KITS: Kit[] = [
  { name: "city-commercial", source: "art/kenney/city-kit-commercial", skip: /^low-detail-/, measureFront: true },
  // Marseille's houses: terracotta roofs instead of the kit's green.
  { name: "city-suburban", source: "art/kenney/city-kit-suburban", recolorTexture: [{ rect: [0, 128, 64, 128], to: "#C9704A" }], measureFront: true },
  { name: "car", source: "art/kenney/car-kit" },
  // Trees and rocks in the world palette (sage leaves, warm bark, slate stone), not the kit's teal.
  {
    name: "nature",
    source: "art/kenney/nature-kit",
    recolorMaterials: {
      leafsGreen: "#6F8F4E",
      leafsDark: "#4E6B3A",
      leafsFall: "#B98A3E",
      woodBark: "#7A5238",
      woodBarkDark: "#5E3F2C",
      stone: "#7C8391",
      dirt: "#8C6A4F",
      grass: "#7E9A68",
    },
  },
  // Modular pieces the wedding chapel is assembled from (kits.ts COMPOSITES): cream stone
  // instead of the kit's lavender, terracotta roofs like Marseille's instead of red/teal.
  {
    name: "fantasy-town",
    source: "art/kenney/fantasy-town-kit",
    recolorTexture: [
      { rect: [64, 256, 64, 128], to: "#E9DFCD" },
      { rect: [0, 384, 64, 128], to: "#C9704A" },
      { rect: [64, 384, 64, 128], to: "#B5623F" },
    ],
  },
];

/** "#RRGGBB" → linear 0..1 RGB (glTF base colors are linear). */
function linear(hex: string): [number, number, number] {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
}

/** Repaints palette rects to a color, keeping each pixel's shading relative to the rect's average. */
async function recolorPalette(png: Uint8Array, edits: NonNullable<Kit["recolorTexture"]>): Promise<Uint8Array> {
  const image = sharp(png).ensureAlpha();
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  for (const { rect, to } of edits) {
    const [x0, y0, w, h] = rect;
    const target = [1, 3, 5].map((i) => parseInt(to.slice(i, i + 2), 16));
    const lum = (i: number) => 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
    let sum = 0;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) sum += lum((y * info.width + x) * 4);
    const mean = sum / (w * h) || 1;
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const i = (y * info.width + x) * 4;
        const k = lum(i) / mean;
        for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, Math.min(255, Math.round(target[c]! * k)));
      }
    }
  }
  return new Uint8Array(await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer());
}

const roundFront = (m: ReturnType<typeof measureFront>) => ({
  front: round(m.front),
  ...(m.screen
    ? { screen: { y0: round(m.screen.y0), y1: round(m.screen.y1), x0: round(m.screen.x0), x1: round(m.screen.x1), z: round(m.screen.z) } }
    : {}),
});

/** Every node under a scene. */
function listNodes(scene: Scene): Node[] {
  const out: Node[] = [];
  scene.traverse((n) => out.push(n));
  return out;
}

/**
 * Where a building's front wall really is, and where a facade screen can go.
 *
 * The bounding box's front is set by whatever sticks out most (sills, ledges, porches,
 * eaves), so screens mounted there float. Rays are fired straight back (-Z) at the front:
 * - `front`: the median first-hit depth over the middle of the facade at 30-70% height,
 *   i.e. the wall (a few rays hit ledges, most hit wall or glass).
 * - `screen`: the largest rectangle of the facade, above the ground floor, that is plain
 *   wall (see the grid below), with its own wall depth. The big facade screen goes there,
 *   off-center if a porch roof or an eave takes one side.
 */
type ScreenBand = { y0: number; y1: number; x0: number; x1: number; z: number };
function measureFront(scene: Scene, min: vec3, max: vec3): { front: number; screen?: ScreenBand } {
  const tris: number[][] = [];
  for (const node of listNodes(scene)) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    const world = (v: number[]) => [0, 1, 2].map((r) => m[r]! * v[0]! + m[4 + r]! * v[1]! + m[8 + r]! * v[2]! + m[12 + r]!);
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      if (!pos) continue;
      const idx = prim.getIndices();
      const count = idx ? idx.getCount() : pos.getCount();
      const vertex = (i: number) => world(pos.getElement(idx ? idx.getScalar(i) : i, []));
      for (let i = 0; i + 2 < count; i += 3) tris.push([...vertex(i), ...vertex(i + 1), ...vertex(i + 2)]);
    }
  }
  const [w, h] = [max[0] - min[0], max[1] - min[1]];
  const firstHit = (x: number, y: number) => {
    let best = -Infinity;
    for (const t of tris) {
      const z = rayZ(x, y, t);
      if (z !== null && z > best) best = z;
    }
    return best;
  };
  const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
  const across = Array.from({ length: 9 }, (_, i) => min[0] + w * (0.2 + (0.6 * i) / 8));

  const wallHits: number[] = [];
  for (let iy = 0; iy < 5; iy++) for (const x of across) wallHits.push(firstHit(x, min[1] + h * (0.3 + (0.4 * iy) / 4)));
  const finite = wallHits.filter(Number.isFinite);
  const front = finite.length ? median(finite) : max[2];

  // A grid over the facade, above the ground floor: a cell is "wall" when its ray hits
  // within ±0.03 units (~0.2 m) of its row's wall. Window frames stick out ~0.14 m and
  // pass; eaves, porch roofs and roof slopes are much further off (or missed) and don't.
  const ROWS = 36;
  const COLS = 15;
  const xs = Array.from({ length: COLS }, (_, i) => min[0] + w * (0.08 + (0.84 * i) / (COLS - 1)));
  const grid = Array.from({ length: ROWS }, (_, r) => {
    const y = min[1] + h * (0.28 + (0.68 * r) / (ROWS - 1));
    const hits = xs.map((x) => firstHit(x, y));
    const finite = hits.filter(Number.isFinite);
    const z = finite.length ? median(finite) : -Infinity;
    return { y, z, wall: hits.map((hz) => Number.isFinite(hz) && Math.abs(hz - z) < 0.03) };
  });
  // Largest rectangle of wall cells (rows at a similar depth, one shared column run).
  let best: { y0: number; y1: number; x0: number; x1: number; z: number; area: number } | undefined;
  for (let i = 0; i < ROWS; i++) {
    for (let j = i; j < ROWS; j++) {
      if (Math.abs(grid[j]!.z - grid[i]!.z) > 0.03) break;
      const common = xs.map((_, c) => grid.slice(i, j + 1).every((row) => row.wall[c]));
      for (let c0 = 0; c0 < COLS; c0++) {
        if (!common[c0]) continue;
        let c1 = c0;
        while (c1 + 1 < COLS && common[c1 + 1]) c1++;
        const area = (grid[j]!.y - grid[i]!.y) * (xs[c1]! - xs[c0]!);
        if (c1 - c0 >= 4 && (!best || area > best.area)) {
          best = { y0: grid[i]!.y, y1: grid[j]!.y, x0: xs[c0]!, x1: xs[c1]!, z: median(grid.slice(i, j + 1).map((row) => row.z)), area };
        }
        c0 = c1;
      }
    }
  }
  return best && best.y1 - best.y0 > h * 0.1 ? { front, screen: { y0: best.y0, y1: best.y1, x0: best.x0, x1: best.x1, z: best.z } } : { front };
}

/** Where the vertical line (x, y) crosses a triangle, as its z (null if it misses). */
function rayZ(x: number, y: number, t: number[]): number | null {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = t as [number, number, number, number, number, number, number, number, number];
  const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (Math.abs(d) < 1e-12) return null;
  const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
  const l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
  const l3 = 1 - l1 - l2;
  if (l1 < 0 || l2 < 0 || l3 < 0) return null;
  return l1 * az + l2 * bz + l3 * cz;
}

/** `front`: where the front (+Z) wall really is at mid-height, for buildings (screens mount on it). */
type Bounds = {
  size: [number, number, number];
  min: [number, number, number];
  front?: number;
  /** Buildings: the largest clear rectangle of flat wall for the facade screen (kit units). */
  screen?: { y0: number; y1: number; x0: number; x1: number; z: number };
};
const round = (v: number) => Math.round(v * 1000) / 1000;

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const manifest: Record<string, Record<string, Bounds>> = {};

for (const kit of KITS) {
  const files = readdirSync(kit.source)
    .filter((f) => f.endsWith(".glb") && !kit.skip?.test(f))
    .sort();
  const target = new Document();
  const scene = target.createScene(kit.name);
  const bounds: Record<string, Bounds> = {};

  for (const file of files) {
    const name = file.replace(/\.glb$/, "");
    const source = await io.read(join(kit.source, file));
    const sourceScene = source.getRoot().getDefaultScene() ?? source.getRoot().listScenes()[0]!;
    const { min, max } = getBounds(sourceScene);
    bounds[name] = {
      size: [round(max[0] - min[0]), round(max[1] - min[1]), round(max[2] - min[2])],
      min: [round(min[0]), round(min[1]), round(min[2])],
      ...(kit.measureFront ? roundFront(measureFront(sourceScene, min, max)) : {}),
    };
    // Merge, then gather the model under one root node named after its file.
    const map = mergeDocuments(target, source);
    const root = target.createNode(name);
    for (const child of sourceScene.listChildren()) root.addChild(map.get(child) as typeof root);
    scene.addChild(root);
  }
  if (kit.recolorTexture) {
    for (const texture of target.getRoot().listTextures()) {
      const image = texture.getImage();
      if (image) texture.setImage(await recolorPalette(image, kit.recolorTexture));
    }
  }
  // Kenney's nature kit exports every material fully metallic: with no environment map
  // to reflect, metal renders near-black. Nothing in these kits is metal: make it all matte.
  for (const material of target.getRoot().listMaterials()) {
    if (!material.getMetallicRoughnessTexture()) material.setMetallicFactor(0).setRoughnessFactor(1);
  }
  if (kit.recolorMaterials) {
    for (const material of target.getRoot().listMaterials()) {
      const hex = kit.recolorMaterials[material.getName()];
      if (hex) material.setBaseColorFactor([...linear(hex), 1]);
    }
  }
  // Drop the scenes the merge brought along: only ours is kept.
  for (const s of target.getRoot().listScenes()) if (s !== scene) s.dispose();
  target.getRoot().setDefaultScene(scene);

  await target.transform(unpartition(), dedup(), weld(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  const out = `public/models/${kit.name}.glb`;
  await io.write(out, target);
  manifest[kit.name] = bounds;
  console.log(`${out}: ${files.length} models`);
}

writeFileSync("src/world/models.json", `${JSON.stringify(manifest, null, 1)}\n`);
console.log("src/world/models.json written");
