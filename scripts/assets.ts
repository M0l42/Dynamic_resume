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
import { Document, NodeIO } from "@gltf-transform/core";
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
};
const KITS: Kit[] = [
  { name: "city-commercial", source: "art/kenney/city-kit-commercial", skip: /^low-detail-/ },
  // Marseille's houses: terracotta roofs instead of the kit's green.
  { name: "city-suburban", source: "art/kenney/city-kit-suburban", recolorTexture: [{ rect: [0, 128, 64, 128], to: "#C9704A" }] },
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

type Bounds = { size: [number, number, number]; min: [number, number, number] };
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
