/**
 * Kairo, the time-bending duelist: the rift's duel (Docs/designs/fight-system.md, step 4), our own
 * character built in code on the same skeleton as the avatar (Quaternius' Universal Animation
 * Library, CC0), so every avatar clip plays on him too.
 *
 *   public/models/duelist.glb   his body (colors baked into the vertices) and his hourblade,
 *                               skinned to the right hand
 *
 * The look: a long navy greatcoat with an amber lining and brass buttons, a high collar, a brass
 * clock-face pauldron on the left shoulder, an hourglass in a brass frame strapped to his back,
 * a pocket-watch chain at the belt, charcoal trousers and brown boots; dark hair cut short at
 * the sides, tied back in a short tail. His hourblade: a gear for a guard, an amber edge.
 *
 * Run: npm run duelist (only when this file or scripts/lowpoly.ts changes; the output is committed).
 */
import { readFileSync } from "node:fs";
import type { Skin } from "@gltf-transform/core";
import { dedup, meshopt, prune } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { OUT, Part, add, hourblade, io, lerp, readSkeleton, type V } from "./lowpoly";

/** His palette; the slot index is the part's region. */
const COLORS = {
  skin: "#8A5A3C",
  hair: "#17130F",
  coat: "#22304F",
  coatDark: "#18223A",
  lining: "#E0A030",
  brass: "#C9A24A",
  shirt: "#E8E0D0",
  trousers: "#2E2B30",
  boots: "#5A3A24",
  soles: "#2A1D14",
  dark: "#141216",
  glass: "#BFDCE8",
  sand: "#F2B33D",
  grip: "#3A2A22",
  steel: "#C8CDD3",
  amber: "#FFB23A",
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

// Torso: a shirt under the greatcoat, buttoned to a high collar.
on("pelvis").box([0, pelvis[1] - 0.02, pelvis[2] + 0.02], [0.18, 0.1, 0.125], R.trousers);
soft("pelvis").tube([0, 0.84, 0], [0, 1.08, 0], [0.185, 0.125], [0.165, 0.115], 8, R.coat, 3);
soft("spine_01").tube([0, 1.06, 0], [0, 1.5, -0.02], [0.165, 0.115], [0.2, 0.125], 8, R.coat, 5);
soft("spine_02").box([0, 1.33, 0.118], [0.04, 0.15, 0.012], R.shirt); // the shirt at the opening
for (const y of [1.12, 1.2, 1.28, 1.36]) soft("spine_02").box([0.06, y, 0.128], [0.012, 0.012, 0.008], R.brass); // buttons
soft("spine_02").box([0.03, 1.24, 0.126], [0.006, 0.2, 0.006], R.lining); // the lining at the edge
// The collar, standing up round his neck, amber inside.
soft("neck_01").tube([0, 1.47, -0.03], [0, 1.6, -0.035], [0.105, 0.09], [0.1, 0.085], 8, R.coat, 2);
soft("neck_01").tube([0, 1.5, -0.03], [0, 1.598, -0.034], [0.096, 0.081], [0.092, 0.077], 8, R.lining, 1);
on("neck_01").tube([0, 1.51, -0.04], [0, 1.64, -0.025], [0.045, 0.045], [0.045, 0.045], 6, R.skin);

// The greatcoat's skirts: front panels each side of the opening and a long back with a split,
// down to the knees (on the hips, so they swing with them).
for (const s of [1, -1]) {
  on("pelvis").box([s * 0.12, 0.78, 0.1], [0.075, 0.2, 0.018], R.coat);
  on("pelvis").box([s * 0.05, 0.78, 0.116], [0.006, 0.2, 0.006], R.lining);
  on("pelvis").box([s * 0.19, 0.76, -0.01], [0.018, 0.22, 0.1], R.coat);
  on("pelvis").box([s * 0.09, 0.74, -0.135], [0.085, 0.25, 0.018], R.coatDark);
}
// The belt, its buckle, and a pocket watch's chain looping to the pocket.
on("pelvis").tube([0, 1.0, 0], [0, 1.04, 0], [0.19, 0.135], [0.188, 0.133], 10, R.dark);
on("pelvis").box([0, 1.02, 0.138], [0.03, 0.022, 0.008], R.brass);
const chain: V[] = [[0.05, 1.0, 0.14], [0.1, 0.96, 0.145], [0.15, 0.985, 0.12]];
for (let k = 1; k < chain.length; k++) on("pelvis").tube(chain[k - 1]!, chain[k]!, [0.006, 0.006], [0.006, 0.006], 4, R.brass);
on("pelvis").tube([0.155, 0.95, 0.12], [0.155, 0.965, 0.13], [0.03, 0.03], [0.03, 0.03], 8, R.brass); // the watch

// The hourglass on his back, in a brass frame, sand running through.
{
  const back = on("spine_02");
  const c: V = [0, 1.22, -0.26];
  back.tube(add(c, [0, -0.2, 0]), add(c, [0, -0.17, 0]), [0.1, 0.1], [0.1, 0.1], 8, R.brass);
  back.tube(add(c, [0, 0.17, 0]), add(c, [0, 0.2, 0]), [0.1, 0.1], [0.1, 0.1], 8, R.brass);
  back.tube(add(c, [0, -0.17, 0]), add(c, [0, 0, 0]), [0.085, 0.085], [0.015, 0.015], 8, R.glass);
  back.tube(add(c, [0, 0, 0]), add(c, [0, 0.17, 0]), [0.015, 0.015], [0.085, 0.085], 8, R.glass);
  back.tube(add(c, [0, -0.17, 0]), add(c, [0, -0.1, 0]), [0.07, 0.07], [0.04, 0.04], 8, R.sand); // the sand below
  back.tube(add(c, [0, 0.06, 0]), add(c, [0, 0.12, 0]), [0.03, 0.03], [0.055, 0.055], 8, R.sand); // ...and what's left above
  for (const [x, z] of [[0.085, 0.05], [-0.085, 0.05], [0.085, -0.05], [-0.085, -0.05]] as const)
    back.tube(add(c, [x, -0.18, z]), add(c, [x, 0.18, z]), [0.008, 0.008], [0.008, 0.008], 4, R.brass);
  // Its straps over the shoulders.
  for (const s of [1, -1]) back.tube([s * 0.09, 1.45, -0.12], [s * 0.1, 1.05, 0.125], [0.016, 0.006], [0.016, 0.006], 4, R.dark);
}

// Head: faceted, with ears, a nose, eyes, level brows, a short beard line along the jaw.
const HEAD: V = [0, 1.72, -0.005];
const head = on("Head");
head.ellipsoid(HEAD, [0.13, 0.155, 0.138], 10, 7, R.skin);
for (const s of [1, -1]) head.ellipsoid([s * 0.133, 1.705, -0.005], [0.022, 0.036, 0.027], 5, 3, R.skin);
head.box([0, 1.705, 0.14], [0.017, 0.024, 0.02], R.skin);
for (const s of [1, -1]) {
  head.box([s * 0.05, 1.732, 0.12], [0.014, 0.014, 0.014], R.dark);
  head.tube([s * 0.02, 1.765, 0.138], [s * 0.088, 1.768, 0.115], [0.011, 0.011], [0.009, 0.009], 4, R.hair);
}
head.tube([-0.03, 1.655, 0.118], [0.03, 1.655, 0.118], [0.006, 0.006], [0.006, 0.006], 4, R.dark); // mouth
head.ellipsoid(add(HEAD, [0, -0.045, 0.01]), [0.133, 0.115, 0.14], 10, 3, R.hair, [-60, -25], [60, 300]); // beard along the jaw
// Hair: short at the sides, longer on top, swept back and tied in a short tail.
head.ellipsoid(add(HEAD, [0, 0.01, -0.01]), [0.137, 0.158, 0.146], 12, 4, R.hair, [-10, 90], [70, 290]);
head.ellipsoid(add(HEAD, [0, 0.03, 0]), [0.142, 0.15, 0.15], 10, 3, R.hair, [35, 90]);
head.tube([0, 1.78, -0.14], [0, 1.68, -0.2], [0.035, 0.03], [0.02, 0.015], 6, R.hair);
head.tube([0, 1.77, -0.145], [0, 1.755, -0.16], [0.04, 0.035], [0.04, 0.035], 6, R.brass); // its brass ring

for (const [side, sign] of [["l", 1], ["r", -1]] as const) {
  const up = at(`upperarm_${side}`);
  const low = at(`lowerarm_${side}`);
  const hand = at(`hand_${side}`);
  // The coat's sleeves, turned back in amber at the cuff.
  on(`upperarm_${side}`).ellipsoid(up, [0.085, 0.082, 0.085], 7, 4, R.coat);
  on(`upperarm_${side}`).tube(up, low, [0.078, 0.078], [0.068, 0.068], 7, R.coat);
  on(`lowerarm_${side}`).ellipsoid(low, [0.068, 0.068, 0.068], 7, 4, R.coat);
  on(`lowerarm_${side}`).tube(low, lerp(low, hand, 0.8), [0.066, 0.066], [0.06, 0.06], 7, R.coat);
  on(`lowerarm_${side}`).tube(lerp(low, hand, 0.68), lerp(low, hand, 0.86), [0.072, 0.072], [0.07, 0.07], 7, R.lining);
  on(`lowerarm_${side}`).tube(lerp(low, hand, 0.8), add(hand, [sign * 0.02, 0, 0]), [0.042, 0.042], [0.038, 0.038], 6, R.dark); // gloved wrist
  on(`hand_${side}`).ellipsoid(add(hand, [sign * 0.062, -0.005, 0]), [0.064, 0.037, 0.046], 6, 4, R.dark);

  const thigh = at(`thigh_${side}`);
  const calf = at(`calf_${side}`);
  const foot = at(`foot_${side}`);
  on(`thigh_${side}`).tube(thigh, calf, [0.085, 0.085], [0.064, 0.064], 7, R.trousers);
  on(`calf_${side}`).ellipsoid(calf, [0.064, 0.064, 0.064], 7, 4, R.trousers);
  on(`calf_${side}`).tube(calf, add(foot, [0, 0.24, 0]), [0.06, 0.06], [0.056, 0.056], 7, R.trousers);
  on(`calf_${side}`).tube(add(foot, [0, 0.27, 0]), add(foot, [0, 0.02, 0]), [0.066, 0.066], [0.06, 0.06], 7, R.boots); // boot shafts
  on(`calf_${side}`).tube(add(foot, [0, 0.27, 0]), add(foot, [0, 0.24, 0]), [0.07, 0.07], [0.069, 0.069], 7, R.soles); // their tops
  on(`foot_${side}`).ellipsoid([foot[0], 0.06, 0.035], [0.064, 0.056, 0.135], 8, 4, R.boots, [-10, 90]);
  on(`foot_${side}`).ellipsoid([foot[0], 0.028, 0.035], [0.067, 0.03, 0.14], 8, 2, R.soles, [-90, 10]);
}

// The clock-face pauldron on his left shoulder: a brass rim, a pale face, dark hour marks and hands.
{
  const up = at("upperarm_l");
  const p = on("upperarm_l");
  const c = add(up, [0.03, 0.07, 0]);
  p.ellipsoid(c, [0.115, 0.05, 0.115], 10, 3, R.brass, [0, 90]);
  p.ellipsoid(add(c, [0, 0.008, 0]), [0.095, 0.045, 0.095], 10, 2, R.shirt, [40, 90]);
  for (let k = 0; k < 12; k++) {
    const t = (k / 12) * Math.PI * 2;
    p.box(add(c, [Math.cos(t) * 0.07, 0.045, Math.sin(t) * 0.07]), [0.007, 0.006, 0.007], R.dark);
  }
  p.box(add(c, [0.02, 0.054, 0]), [0.03, 0.004, 0.005], R.dark);
  p.box(add(c, [0, 0.054, -0.025]), [0.005, 0.004, 0.035], R.dark);
}

// The hourblade, in the right fist.
const blade = new Part(jointIndex.get("hand_r")!);
hourblade(add(at("hand_r"), [-0.065, -0.005, 0]), (piece) => [blade, R[piece]]);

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
for (const [name, ps] of [["DuelistBody", parts], ["DuelistBlade", [blade]]] as [string, Part[]][]) {
  const mesh = doc.createMesh(name).addPrimitive(primitive(name, ps));
  scene.addChild(doc.createNode(name).setMesh(mesh).setSkin(skin));
}

await doc.transform(dedup({ keepUniqueNames: true }), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(`${OUT}/duelist.glb`, doc);
console.log("duelist.glb", Math.round(readFileSync(`${OUT}/duelist.glb`).length / 1024), "kB");
