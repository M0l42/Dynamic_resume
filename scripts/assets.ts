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

/** `skip`: source models left out of the kit until the world needs them (each costs download size). */
type Kit = { name: string; source: string; skip?: RegExp };
const KITS: Kit[] = [{ name: "city-commercial", source: "art/kenney/city-kit-commercial", skip: /^low-detail-/ }];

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
