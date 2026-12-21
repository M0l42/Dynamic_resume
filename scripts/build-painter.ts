/**
 * Mira, the street painter: the Smash fight's opponent (Docs/designs/fight-system.md), our own
 * character built in code on the same skeleton as the avatar (Quaternius' Universal Animation
 * Library, CC0), so every avatar clip plays on her too.
 *
 *   public/models/painter.glb   her body (colors baked into the vertices) and her wall brush,
 *                               skinned to the right hand
 *
 * The look: a dark bob under a coral bandana, a cream tee with rolled sleeves, mustard
 * dungarees, teal sneakers, a paint can strapped to her back (her paint tank) and a wide wall
 * brush dipped in teal paint.
 *
 * Run: npm run painter (only when this file or scripts/lowpoly.ts changes; the output is committed).
 */
import { readFileSync } from "node:fs";
import type { Skin } from "@gltf-transform/core";
import { dedup, meshopt, prune } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { OUT, Part, add, io, lerp, readSkeleton, type V } from "./lowpoly";

/** Her palette; the slot index is the part's region. */
const COLORS = {
  skin: "#C98E64",
  hair: "#2A1C18",
  bandana: "#F0604D",
  tee: "#F3EBDD",
  dungarees: "#E2A72E",
  seams: "#A9771B",
  shoes: "#1F8F85",
  soles: "#F4F2EC",
  dark: "#18161A",
  can: "#B9BEC6",
  paint: "#17C3B2",
  wood: "#B07A45",
  metal: "#8A9098",
} as const;
type Slot = keyof typeof COLORS;
const SLOTS = Object.keys(COLORS) as Slot[];
const R = Object.fromEntries(SLOTS.map((k, i) => [k, i])) as Record<Slot, number>;

const doc = await readSkeleton();
const root = doc.getRoot();
const buffer = root.listBuffers()[0]!;
const skin: Skin = root.listSkins()[0]!;
const scene = root.listScenes()[0]!;
for (const n of root.listNodes()) n.setMesh(null);
root.listMeshes().forEach((m) => m.dispose());
root.listMaterials().forEach((m) => m.dispose());
root.listTextures().forEach((t) => t.dispose());

const jointIndex = new Map(skin.listJoints().map((j, i) => [j.getName(), i]));
const at = (name: string): V => {
  const j = skin.listJoints().find((x) => x.getName() === name);
  if (!j) throw new Error(`no joint ${name}`);
  return j.getWorldTranslation() as V;
};

const parts: Part[] = [];
const on = (joint: string) => {
  const p = new Part(jointIndex.get(joint)!);
  parts.push(p);
  return p;
};
const spineY = (["pelvis", "spine_01", "spine_02", "spine_03", "neck_01"] as const).map((n) => [n, at(n)[1]] as const);
/** Skinned by height across the spine, so the torso curves when it bends. */
const byHeight = (y: number): number[] => {
  if (y <= spineY[0]![1]) return [jointIndex.get("pelvis")!, 1];
  for (let k = 1; k < spineY.length; k++) {
    const [lo, hi] = [spineY[k - 1]!, spineY[k]!];
    if (y <= hi[1]) {
      const t = (y - lo[1]) / (hi[1] - lo[1]);
      return [jointIndex.get(lo[0])!, 1 - t, jointIndex.get(hi[0])!, t];
    }
  }
  return [jointIndex.get("neck_01")!, 1];
};
const soft = (joint: string) => {
  const p = on(joint);
  p.smooth = byHeight;
  return p;
};

const pelvis = at("pelvis");

// Torso: dungarees (hips, bib) over a tee; straps over the shoulders.
on("pelvis").box([0, pelvis[1] - 0.02, pelvis[2] + 0.03], [0.175, 0.1, 0.12], R.dungarees);
soft("pelvis").tube([0, 0.84, 0], [0, 1.08, 0], [0.18, 0.12], [0.155, 0.11], 8, R.dungarees, 3);
soft("spine_01").tube([0, 1.06, 0], [0, 1.48, -0.025], [0.152, 0.108], [0.175, 0.11], 8, R.tee, 5);
soft("spine_02").box([0, 1.2, 0.1], [0.11, 0.12, 0.02], R.dungarees); // the bib
soft("spine_02").box([0, 1.22, 0.122], [0.04, 0.03, 0.006], R.seams); // its pocket
for (const x of [0.085, -0.085]) {
  soft("spine_03").box([x, 1.38, 0.09], [0.022, 0.1, 0.02], R.dungarees); // straps, front
  soft("spine_03").box([x, 1.36, -0.12], [0.022, 0.12, 0.02], R.dungarees); // and back
  soft("spine_02").box([x, 1.3, 0.115], [0.018, 0.018, 0.01], R.metal); // buckles
}
soft("neck_01").tube([0, 1.47, -0.03], [0, 1.53, -0.035], [0.09, 0.075], [0.065, 0.06], 8, R.tee, 2);
on("neck_01").tube([0, 1.51, -0.04], [0, 1.64, -0.025], [0.043, 0.043], [0.043, 0.043], 6, R.skin);

// The paint can on her back: her paint tank, with a teal drip down its side.
{
  const back = on("spine_02");
  back.tube([0, 1.06, -0.2], [0, 1.34, -0.2], [0.095, 0.085], [0.095, 0.085], 10, R.can);
  back.tube([0, 1.335, -0.2], [0, 1.355, -0.2], [0.08, 0.07], [0.08, 0.07], 10, R.paint); // paint at the brim
  back.box([0.06, 1.22, -0.122], [0.014, 0.09, 0.008], R.paint);
  back.box([0, 1.2, -0.112], [0.1, 0.018, 0.012], R.dark); // the harness strap
}

// Head: faceted, with ears, a nose, dark eyes and a small smile.
const HEAD: V = [0, 1.71, -0.005];
const head = on("Head");
head.ellipsoid(HEAD, [0.13, 0.15, 0.135], 10, 7, R.skin);
for (const s of [1, -1]) head.ellipsoid([s * 0.132, 1.695, -0.005], [0.022, 0.036, 0.027], 5, 3, R.skin);
head.box([0, 1.695, 0.137], [0.016, 0.022, 0.018], R.skin);
for (const s of [1, -1]) head.box([s * 0.053, 1.73, 0.122], [0.018, 0.03, 0.02], R.dark);
head.box([0, 1.645, 0.128], [0.03, 0.006, 0.01], R.dark);
// A dark bob: a cap, the sides down to the jaw, a straight fringe; the bandana knotted over it.
head.ellipsoid(add(HEAD, [0, 0.015, -0.006]), [0.142, 0.158, 0.148], 10, 4, R.hair, [20, 90]);
head.ellipsoid(add(HEAD, [0, 0.0, -0.01]), [0.15, 0.165, 0.152], 10, 4, R.hair, [-35, 25], [70, 290]);
head.box([0, 1.79, 0.115], [0.11, 0.028, 0.03], R.hair);
head.ellipsoid(add(HEAD, [0, 0.055, -0.006]), [0.152, 0.07, 0.158], 10, 2, R.bandana, [-20, 35]);
head.ellipsoid([0.02, 1.79, -0.165], [0.04, 0.03, 0.03], 5, 3, R.bandana); // the knot
head.box([0.06, 1.74, -0.19], [0.02, 0.06, 0.01], R.bandana); // its tails
head.box([-0.02, 1.73, -0.19], [0.02, 0.07, 0.01], R.bandana);

for (const [side, sign] of [["l", 1], ["r", -1]] as const) {
  const up = at(`upperarm_${side}`);
  const low = at(`lowerarm_${side}`);
  const hand = at(`hand_${side}`);
  const cuff = lerp(up, low, 0.45);
  on(`upperarm_${side}`).ellipsoid(up, [0.062, 0.062, 0.062], 7, 4, R.tee);
  on(`upperarm_${side}`).tube(up, cuff, [0.058, 0.058], [0.056, 0.056], 6, R.tee);
  on(`upperarm_${side}`).tube(lerp(up, low, 0.38), cuff, [0.062, 0.062], [0.062, 0.062], 6, R.tee); // rolled sleeve
  on(`upperarm_${side}`).tube(cuff, low, [0.048, 0.048], [0.044, 0.044], 6, R.skin);
  on(`lowerarm_${side}`).ellipsoid(low, [0.046, 0.046, 0.046], 6, 3, R.skin);
  on(`lowerarm_${side}`).tube(low, add(hand, [sign * 0.02, 0, 0]), [0.044, 0.044], [0.038, 0.038], 6, R.skin);
  on(`hand_${side}`).ellipsoid(add(hand, [sign * 0.062, -0.005, 0]), [0.062, 0.036, 0.045], 6, 4, R.skin);

  const thigh = at(`thigh_${side}`);
  const calf = at(`calf_${side}`);
  const foot = at(`foot_${side}`);
  on(`thigh_${side}`).tube(thigh, calf, [0.085, 0.085], [0.064, 0.064], 7, R.dungarees);
  on(`calf_${side}`).ellipsoid(calf, [0.065, 0.065, 0.065], 7, 4, R.dungarees);
  on(`calf_${side}`).tube(calf, add(foot, [0, 0.09, 0]), [0.062, 0.062], [0.056, 0.056], 7, R.dungarees);
  on(`calf_${side}`).tube(add(foot, [0, 0.14, 0]), add(foot, [0, 0.09, 0]), [0.064, 0.064], [0.064, 0.064], 7, R.seams); // turned-up hem
  on(`calf_${side}`).tube(add(foot, [0, 0.09, 0]), add(foot, [0, 0.04, 0]), [0.045, 0.045], [0.045, 0.045], 6, R.skin); // ankle
  on(`foot_${side}`).ellipsoid([foot[0], 0.062, 0.035], [0.062, 0.055, 0.13], 8, 4, R.shoes, [-10, 90]);
  on(`foot_${side}`).ellipsoid([foot[0], 0.03, 0.035], [0.066, 0.03, 0.136], 8, 2, R.soles, [-90, 10]);
}

// The wall brush, in the right fist: the handle runs through it, ahead (+Z), the bristles at the end.
const brush = new Part(jointIndex.get("hand_r")!);
{
  const grip = add(at("hand_r"), [-0.065, -0.005, 0]);
  brush.tube(add(grip, [0, 0, -0.12]), add(grip, [0, 0, 0.5]), [0.02, 0.02], [0.022, 0.022], 6, R.wood);
  brush.box(add(grip, [0, 0, 0.53]), [0.1, 0.03, 0.035], R.metal); // ferrule
  brush.box(add(grip, [0, 0, 0.62]), [0.11, 0.035, 0.06], R.wood); // bristles (dry, near the ferrule)
  brush.box(add(grip, [0, 0, 0.7]), [0.112, 0.036, 0.03], R.paint); // dipped in paint
}

/** A skinned primitive with its colors baked in (each vertex its part's slot). */
function primitive(name: string, ps: Part[]) {
  const positions = ps.flatMap((p) => p.positions);
  const joints = ps.flatMap((p) => p.joints);
  const blends = ps.flatMap((p) => p.blends);
  const regions = ps.flatMap((p) => p.regions);
  const count = positions.length / 3;
  const weights = new Float32Array(count * 4);
  const jointIds = new Uint16Array(count * 4);
  const colors = new Float32Array(count * 3);
  const linear = SLOTS.map((k) => {
    const hex = COLORS[k];
    // glTF vertex colors are linear.
    return [1, 3, 5].map((i) => ((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))(parseInt(hex.slice(i, i + 2), 16) / 255));
  });
  for (let i = 0; i < count; i++) {
    const blend = blends[i];
    if (blend) {
      for (let k = 0; k < blend.length / 2 && k < 4; k++) {
        jointIds[i * 4 + k] = blend[k * 2]!;
        weights[i * 4 + k] = blend[k * 2 + 1]!;
      }
    } else {
      weights[i * 4] = 1;
      jointIds[i * 4] = joints[i]!;
    }
    colors.set(linear[regions[i]!]!, i * 3);
  }
  const acc = (data: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>, type: "VEC3" | "VEC4") => doc.createAccessor().setArray(data).setType(type).setBuffer(buffer);
  return doc
    .createPrimitive()
    .setAttribute("POSITION", acc(new Float32Array(positions), "VEC3"))
    .setAttribute("JOINTS_0", acc(jointIds, "VEC4"))
    .setAttribute("WEIGHTS_0", acc(weights, "VEC4"))
    .setAttribute("COLOR_0", acc(colors, "VEC3"))
    .setMaterial(doc.createMaterial(name).setRoughnessFactor(0.85).setMetallicFactor(0));
}
for (const [name, ps] of [["PainterBody", parts], ["PainterBrush", [brush]]] as [string, Part[]][]) {
  const mesh = doc.createMesh(name).addPrimitive(primitive(name, ps));
  scene.addChild(doc.createNode(name).setMesh(mesh).setSkin(skin));
}

await doc.transform(dedup({ keepUniqueNames: true }), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(`${OUT}/painter.glb`, doc);
console.log("painter.glb", Math.round(readFileSync(`${OUT}/painter.glb`).length / 1024), "kB");
