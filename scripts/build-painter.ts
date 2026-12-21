/**
 * Mira, the street painter: the Smash fight's opponent (Docs/designs/fight-system.md), our own
 * character built in code on the same skeleton as the avatar (Quaternius' Universal Animation
 * Library, CC0), so every avatar clip plays on her too.
 *
 *   public/models/painter.glb   her body (colors baked into the vertices) and her wall brush,
 *                               and paint sprayer, both skinned to the right hand (one shown at a time)
 *
 * The look: a choppy dark undercut swept to one side, a messy topknot with a paintbrush stuck
 * through it, a mustard work jacket hanging off her left shoulder, purple dungarees with one strap
 * undone and uneven cuffs, a respirator at her neck, spray cans and a rag on her belt, a dented
 * paint tank with a hose, and a wide wall brush dipped in purple paint (the purple is a nod to
 * Nathan's main in Smash; the design is our own).
 *
 * Run: npm run painter (only when this file or scripts/lowpoly.ts changes; the output is committed).
 */
import { readFileSync } from "node:fs";
import type { Skin } from "@gltf-transform/core";
import { dedup, meshopt, prune } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { OUT, Part, add, io, lerp, readSkeleton, wallBrush, type V } from "./lowpoly";

/** Her palette; the slot index is the part's region. */
const COLORS = {
  skin: "#C98E64",
  hair: "#2A1C18",
  cropped: "#4A342B",
  violet: "#B45CF0",
  jacket: "#D9A02E",
  lining: "#A87418",
  teal: "#2FA79B",
  tee: "#F3EBDD",
  dungarees: "#5B3A8C",
  seams: "#3E2663",
  shoes: "#C9A2F2",
  soles: "#F4F2EC",
  dark: "#18161A",
  can: "#B9BEC6",
  paint: "#9B4DE0",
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

// Torso: dungarees (hips, bib) over a tee; one strap done up, the other hanging.
on("pelvis").box([0, pelvis[1] - 0.02, pelvis[2] + 0.03], [0.175, 0.1, 0.12], R.dungarees);
soft("pelvis").tube([0, 0.84, 0], [0, 1.08, 0], [0.18, 0.12], [0.155, 0.11], 8, R.dungarees, 3);
soft("spine_01").tube([0, 1.06, 0], [0, 1.48, -0.025], [0.152, 0.108], [0.175, 0.11], 8, R.tee, 5);
soft("spine_02").box([0, 1.2, 0.1], [0.11, 0.12, 0.02], R.dungarees); // the bib
soft("spine_02").box([0, 1.22, 0.122], [0.04, 0.03, 0.006], R.seams); // its pocket
soft("spine_03").box([-0.085, 1.38, 0.09], [0.022, 0.1, 0.02], R.dungarees); // the strap done up
soft("spine_02").box([-0.085, 1.3, 0.115], [0.018, 0.018, 0.01], R.metal);
soft("spine_01").tube([0.09, 1.3, 0.125], [0.13, 1.09, 0.15], [0.022, 0.008], [0.022, 0.008], 4, R.dungarees, 3); // the loose one
soft("spine_01").box([0.132, 1.08, 0.15], [0.02, 0.02, 0.01], R.metal);
soft("neck_01").tube([0, 1.47, -0.03], [0, 1.53, -0.035], [0.09, 0.075], [0.065, 0.06], 8, R.tee, 2);
on("neck_01").tube([0, 1.51, -0.04], [0, 1.64, -0.025], [0.043, 0.043], [0.043, 0.043], 6, R.skin);

// The work jacket, open at the front: up on her right shoulder, slid down off the left one.
const JACKET: V = [0, 1.22, -0.015];
soft("spine_02").ellipsoid(JACKET, [0.24, 0.4, 0.165], 8, 6, R.jacket, [-32, 48], [180, 322]);
soft("spine_02").ellipsoid(JACKET, [0.24, 0.4, 0.165], 8, 5, R.jacket, [-32, 24], [38, 180]);
soft("spine_02").ellipsoid(JACKET, [0.25, 0.4, 0.175], 8, 1, R.lining, [19, 27], [38, 180]); // its collar, slipped
soft("spine_02").ellipsoid(JACKET, [0.247, 0.4, 0.172], 16, 1, R.lining, [-33, -27], [38, 322]); // the hem
soft("spine_02").ellipsoid([-0.175, 1.17, 0.085], [0.034, 0.045, 0.03], 6, 3, R.paint); // splatters
soft("spine_02").ellipsoid([-0.2, 1.29, 0.055], [0.02, 0.022, 0.025], 5, 3, R.teal);
soft("spine_02").ellipsoid([0.19, 1.2, 0.07], [0.028, 0.034, 0.03], 6, 3, R.teal);

// Her belt: two spray cans on one hip, a rag on the other.
on("pelvis").tube([0, 1.0, 0], [0, 1.035, 0], [0.185, 0.135], [0.183, 0.133], 10, R.dark);
on("pelvis").box([0, 1.017, 0.137], [0.028, 0.022, 0.008], R.metal);
for (const [x, z, color] of [[-0.19, 0.055, R.teal], [-0.215, -0.02, R.jacket]] as const) {
  on("pelvis").tube([x, 0.9, z], [x, 1.02, z], [0.032, 0.032], [0.032, 0.032], 8, color);
  on("pelvis").tube([x, 1.02, z], [x, 1.045, z], [0.026, 0.026], [0.014, 0.014], 8, R.metal);
  on("pelvis").box([x, 1.053, z], [0.01, 0.01, 0.01], R.soles);
}
on("pelvis").tube([0.185, 1.02, 0.05], [0.2, 0.83, 0.055], [0.025, 0.014], [0.05, 0.014], 4, R.violet);

// The paint tank on her back: big, dented and patched, with drips and a hose round to her hip.
{
  const back = on("spine_02");
  back.tube([0, 1.0, -0.275], [0, 1.4, -0.275], [0.125, 0.105], [0.125, 0.105], 10, R.can);
  for (const y of [1.03, 1.36]) back.tube([0, y - 0.012, -0.275], [0, y + 0.012, -0.275], [0.133, 0.113], [0.133, 0.113], 10, R.metal);
  back.tube([0, 1.395, -0.275], [0, 1.415, -0.275], [0.108, 0.09], [0.108, 0.09], 10, R.paint); // paint at the brim
  back.box([0.05, 1.27, -0.378], [0.018, 0.11, 0.008], R.paint); // drips
  back.box([0.015, 1.32, -0.382], [0.014, 0.06, 0.008], R.paint);
  back.ellipsoid([-0.06, 1.16, -0.365], [0.038, 0.045, 0.012], 6, 3, R.metal); // the dent
  back.box([0.05, 1.09, -0.375], [0.03, 0.025, 0.008], R.teal); // the patch
  const hose: V[] = [[-0.1, 1.07, -0.3], [-0.2, 1.0, -0.27], [-0.255, 1.02, -0.17], [-0.25, 1.1, -0.08]];
  for (let k = 1; k < hose.length; k++) back.tube(hose[k - 1]!, hose[k]!, [0.016, 0.016], [0.016, 0.016], 6, R.dark);
}

// The respirator, pulled down round her neck.
{
  const mask = on("neck_01");
  mask.tube([0, 1.525, -0.03], [0, 1.545, -0.03], [0.085, 0.085], [0.085, 0.085], 8, R.dark);
  mask.ellipsoid([0, 1.515, 0.075], [0.055, 0.045, 0.045], 7, 4, R.dark);
  for (const s of [1, -1]) {
    mask.tube([s * 0.04, 1.505, 0.09], [s * 0.082, 1.495, 0.115], [0.03, 0.03], [0.03, 0.03], 8, R.metal);
    mask.tube([s * 0.082, 1.495, 0.115], [s * 0.09, 1.493, 0.12], [0.024, 0.024], [0.024, 0.024], 8, R.teal);
  }
}

// Head: faceted, with ears, a nose, dark eyes, thick angled brows, a crooked grin, a cheek smear.
const HEAD: V = [0, 1.71, -0.005];
const head = on("Head");
head.ellipsoid(HEAD, [0.13, 0.15, 0.135], 10, 7, R.skin);
for (const s of [1, -1]) head.ellipsoid([s * 0.132, 1.695, -0.005], [0.022, 0.036, 0.027], 5, 3, R.skin);
head.box([0, 1.695, 0.137], [0.016, 0.022, 0.018], R.skin);
for (const s of [1, -1]) {
  head.box([s * 0.05, 1.722, 0.118], [0.013, 0.019, 0.014], R.dark);
  head.tube([s * 0.022, 1.762, 0.137], [s * 0.088, 1.782, 0.112], [0.013, 0.013], [0.009, 0.009], 4, R.hair);
}
head.tube([-0.035, 1.642, 0.112], [0.012, 1.638, 0.118], [0.007, 0.007], [0.008, 0.008], 4, R.dark);
head.tube([0.012, 1.638, 0.118], [0.05, 1.66, 0.115], [0.008, 0.008], [0.006, 0.006], 4, R.dark);
head.tube([-0.052, 1.678, 0.12], [-0.092, 1.668, 0.094], [0.013, 0.012], [0.008, 0.01], 5, R.paint);

// The undercut: cropped close all round, long and choppy on top, swept over to her left.
head.ellipsoid(add(HEAD, [0, 0.008, -0.008]), [0.136, 0.154, 0.143], 12, 4, R.cropped, [-25, 45], [75, 285]);
head.ellipsoid(add(HEAD, [0.008, 0.02, -0.008]), [0.148, 0.16, 0.152], 10, 4, R.hair, [32, 90]);
const locks: [V, V, number, number][] = [
  [[-0.05, 1.835, 0.075], [0.07, 1.8, 0.135], 0.05, 0.03],
  [[0.02, 1.835, 0.06], [0.125, 1.765, 0.095], 0.066, 0.036],
  [[0.05, 1.83, 0.01], [0.15, 1.725, 0.035], 0.076, 0.046],
  [[0.045, 1.82, -0.05], [0.14, 1.7, -0.06], 0.08, 0.05],
];
// Broad flat wedges, cut blunt: a heavy choppy sweep rather than separate strands.
for (const [a, b, wide, end] of locks) head.tube(a, b, [wide, wide * 0.7], [end, end * 0.6], 4, R.hair);
// The topknot: a lumpy bun with stray ends, a violet tie, and a paintbrush stuck through it.
head.tube([-0.01, 1.85, -0.05], [-0.015, 1.89, -0.06], [0.04, 0.04], [0.036, 0.036], 7, R.violet);
head.ellipsoid([-0.015, 1.925, -0.065], [0.068, 0.055, 0.064], 7, 5, R.hair);
for (const end of [[-0.085, 1.975, -0.09], [0.03, 2.0, -0.1], [-0.02, 1.965, -0.15]] as V[])
  head.tube([-0.015, 1.93, -0.065], end, [0.03, 0.03], [0.006, 0.006], 4, R.hair);
{
  const [a, b]: [V, V] = [[0.1, 1.865, -0.04], [-0.16, 1.99, -0.09]];
  head.tube(a, b, [0.009, 0.009], [0.012, 0.012], 6, R.wood);
  head.tube(b, lerp(a, b, 1.13), [0.016, 0.016], [0.018, 0.018], 6, R.metal);
  head.tube(lerp(a, b, 1.13), lerp(a, b, 1.33), [0.02, 0.014], [0.007, 0.005], 6, R.teal);
}

for (const [side, sign] of [["l", 1], ["r", -1]] as const) {
  const up = at(`upperarm_${side}`);
  const low = at(`lowerarm_${side}`);
  const hand = at(`hand_${side}`);
  const cuff = lerp(up, low, 0.45);
  on(`upperarm_${side}`).ellipsoid(up, [0.062, 0.062, 0.062], 7, 4, R.tee);
  on(`upperarm_${side}`).tube(up, cuff, [0.058, 0.058], [0.056, 0.056], 6, R.tee);
  on(`upperarm_${side}`).tube(lerp(up, low, 0.38), cuff, [0.062, 0.062], [0.062, 0.062], 6, R.tee); // rolled sleeve
  on(`upperarm_${side}`).tube(cuff, low, [0.048, 0.048], [0.044, 0.044], 6, R.skin);
  // The jacket's sleeves: on from the shoulder (right), slid to the elbow and bunched up (left).
  if (side === "r") {
    on("upperarm_r").ellipsoid(up, [0.082, 0.08, 0.082], 7, 4, R.jacket);
    on("upperarm_r").tube(up, low, [0.077, 0.077], [0.068, 0.068], 7, R.jacket);
    on("lowerarm_r").ellipsoid(low, [0.068, 0.068, 0.068], 7, 4, R.jacket);
    on("lowerarm_r").tube(low, lerp(low, hand, 0.35), [0.068, 0.068], [0.068, 0.068], 7, R.jacket);
    on("lowerarm_r").tube(lerp(low, hand, 0.27), lerp(low, hand, 0.45), [0.077, 0.077], [0.077, 0.077], 7, R.lining); // rolled cuff
  } else {
    on("upperarm_l").tube(lerp(up, low, 0.5), lerp(up, low, 0.68), [0.09, 0.09], [0.08, 0.08], 7, R.lining);
    on("upperarm_l").tube(lerp(up, low, 0.62), low, [0.086, 0.086], [0.076, 0.076], 7, R.jacket);
    on("lowerarm_l").ellipsoid(low, [0.076, 0.076, 0.076], 7, 4, R.jacket);
    on("lowerarm_l").tube(low, lerp(low, hand, 0.82), [0.076, 0.076], [0.062, 0.062], 7, R.jacket);
    on("lowerarm_l").tube(lerp(low, hand, 0.76), lerp(low, hand, 0.9), [0.068, 0.068], [0.066, 0.066], 7, R.lining);
  }
  on(`lowerarm_${side}`).ellipsoid(low, [0.046, 0.046, 0.046], 6, 3, R.skin);
  on(`lowerarm_${side}`).tube(low, add(hand, [sign * 0.02, 0, 0]), [0.044, 0.044], [0.038, 0.038], 6, R.skin);
  on(`hand_${side}`).ellipsoid(add(hand, [sign * 0.062, -0.005, 0]), [0.062, 0.036, 0.045], 6, 4, R.skin);

  const thigh = at(`thigh_${side}`);
  const calf = at(`calf_${side}`);
  const foot = at(`foot_${side}`);
  on(`thigh_${side}`).tube(thigh, calf, [0.085, 0.085], [0.064, 0.064], 7, R.dungarees);
  on(`calf_${side}`).ellipsoid(calf, [0.065, 0.065, 0.065], 7, 4, R.dungarees);
  const hem = side === "l" ? 0.07 : 0.19; // one cuff rolled well up, the other left long
  on(`calf_${side}`).tube(calf, add(foot, [0, hem, 0]), [0.062, 0.062], [0.058, 0.058], 7, R.dungarees);
  on(`calf_${side}`).tube(add(foot, [0, hem + 0.055, 0]), add(foot, [0, hem, 0]), [0.068, 0.068], [0.07, 0.07], 7, R.seams); // turned-up hem
  on(`calf_${side}`).tube(add(foot, [0, hem, 0]), add(foot, [0, 0.02, 0]), [0.047, 0.047], [0.043, 0.043], 6, R.skin); // shin and ankle
  if (side === "l") on("thigh_l").box(add(lerp(thigh, calf, 0.8), [0, 0, 0.064]), [0.036, 0.042, 0.01], R.teal); // knee patch
  else on("thigh_r").ellipsoid(add(lerp(thigh, calf, 0.45), [0, 0, 0.066]), [0.03, 0.05, 0.016], 6, 3, R.jacket); // a splash
  on(`foot_${side}`).ellipsoid([foot[0], 0.062, 0.035], [0.062, 0.055, 0.13], 8, 4, R.shoes, [-10, 90]);
  on(`foot_${side}`).ellipsoid([foot[0], 0.03, 0.035], [0.066, 0.03, 0.136], 8, 2, R.soles, [-90, 10]);
}

// The wall brush, in the right fist: the handle runs through it, ahead (+Z), the bristles at the end.
const brush = new Part(jointIndex.get("hand_r")!);
wallBrush(add(at("hand_r"), [-0.065, -0.005, 0]), (piece) => [brush, R[piece]]);

// Her paint sprayer, a workshop spray gun, drawn when she shoots (the brush is hidden then). In the
// bind pose the arm points along -X with the thumb toward +Z, so the nozzle is -X and up is +Z.
const sprayer = new Part(jointIndex.get("hand_r")!);
{
  const g = (x: number, up: number, side = 0): V => add(at("hand_r"), [-0.075 - x, -0.005 + side, up]);
  sprayer.tube(g(0, -0.09), g(0.01, 0.06), [0.022, 0.03], [0.022, 0.03], 6, R.dark); // grip
  sprayer.tube(g(-0.07, 0.085), g(0.16, 0.085), [0.036, 0.036], [0.032, 0.032], 8, R.jacket); // body
  sprayer.tube(g(0.16, 0.085), g(0.27, 0.085), [0.022, 0.022], [0.018, 0.018], 8, R.metal); // barrel
  sprayer.tube(g(0.27, 0.085), g(0.31, 0.085), [0.034, 0.034], [0.046, 0.046], 8, R.teal); // fan nozzle
  sprayer.tube(g(0.055, 0.115), g(0.055, 0.15), [0.022, 0.022], [0.05, 0.05], 8, R.metal); // the cup's neck
  sprayer.tube(g(0.055, 0.15), g(0.055, 0.27), [0.06, 0.06], [0.06, 0.06], 8, R.paint); // the cup, full of paint
  sprayer.tube(g(0.055, 0.27), g(0.055, 0.285), [0.064, 0.064], [0.05, 0.05], 8, R.dark); // its lid
  sprayer.box(g(0.06, 0.02), [0.008, 0.01, 0.035], R.metal); // trigger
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
for (const [name, ps] of [["PainterBody", parts], ["PainterBrush", [brush]], ["PainterSprayer", [sprayer]]] as [string, Part[]][]) {
  const mesh = doc.createMesh(name).addPrimitive(primitive(name, ps));
  scene.addChild(doc.createNode(name).setMesh(mesh).setSkin(skin));
}

await doc.transform(dedup({ keepUniqueNames: true }), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(`${OUT}/painter.glb`, doc);
console.log("painter.glb", Math.round(readFileSync(`${OUT}/painter.glb`).length / 1024), "kB");
