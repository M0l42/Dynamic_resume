/**
 * The avatar pipeline: our own low-poly character, built in code on Quaternius' Universal
 * Animation Library skeleton (CC0, art/quaternius), so the library's clips play on it.
 *
 *   public/models/avatar.glb         the body (one flat-shaded mesh) and five hairstyles, all skinned to the skeleton
 *   public/models/avatar-anims-*.glb the animation clips the game plays (UAL1 + UAL2)
 *   public/models/avatar-fight-*.glb  the fight clips (loaded only near a fight)
 *
 * Every part (a faceted head, tapered-prism limbs, mitten hands, a hoodie with a hood and ribbed
 * trim, shoes) is rigidly bound to one bone, like the blocky characters of the world's own
 * kits. The body is one mesh: each vertex carries a region (skin, top, trim, trousers,
 * shoes, dark details, and arm regions that turn from skin to sleeve) and the game paints the regions from the chosen look (core/look.ts), so one
 * draw call covers it all. Hairstyles are separate meshes the game shows one at a time.
 *
 * Run: npm run avatar (only when art/quaternius or this file changes; the outputs are committed).
 */
import { existsSync, readFileSync } from "node:fs";
import { Document, NodeIO, type Skin } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, resample } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";

const SRC = "art/quaternius";
const OUT = "public/models";

/** Clips the game plays (names as in the source rig). */
const CLIPS_1 = [
  "Idle_Loop", "Idle_Talking_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop",
  "Jump_Start", "Jump_Loop", "Jump_Land", "Roll", "Push_Loop", "Interact", "PickUp_Table",
  "Crouch_Idle_Loop", "Crouch_Fwd_Loop", "Sitting_Enter", "Sitting_Idle_Loop", "Sitting_Exit",
  "Pistol_Idle_Loop", "Pistol_Aim_Neutral", "Pistol_Shoot", "Pistol_Reload", "Dance_Loop", "Death01",
];
/** Fight clips (Docs/designs/fight-system.md): their own files, loaded only when a fight is near. */
const FIGHT_1 = [
  "Punch_Jab", "Punch_Cross", "Sword_Attack", "Sword_Idle", "Hit_Chest", "Hit_Head", "Spell_Simple_Shoot",
];
const FIGHT_2 = [
  "Melee_Hook", "Melee_Hook_Rec", "Sword_Regular_A", "Sword_Regular_A_Rec", "Sword_Regular_B", "Sword_Regular_B_Rec",
  "Sword_Regular_C", "Sword_Regular_Combo", "Sword_Heavy_Combo", "Sword_Dash", "Sword_Block", "Idle_Shield_Loop",
  "Idle_Shield_Break", "Hit_Knockback", "OverhandThrow",
];
const CLIPS_2 = [
  "Walk_Carry_Loop", "ClimbUp_1m", "Slide_Start", "Slide_Loop", "Slide_Exit", "NinjaJump_Idle_Loop",
  "NinjaJump_Start", "NinjaJump_Land", "Idle_FoldArms_Loop", "Yes",
];

/**
 * Which color slot a vertex belongs to; the game's paintBody (world/Avatar.tsx) knows the same
 * order. `arm`, `wrist` and `sleeveHem` are painted differently for short and long sleeves.
 */
const REGION = { skin: 0, top: 1, trim: 2, trousers: 3, shoes: 4, dark: 5, arm: 6, wrist: 7, sleeveHem: 8 } as const;
type Region = (typeof REGION)[keyof typeof REGION];

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

/** The skeleton, from the pack's character file: its mesh and textures are dropped, the rig stays. */
async function readSkeleton(): Promise<Document> {
  const path = `${SRC}/Superhero_Male_FullBody.gltf`;
  const json = JSON.parse(readFileSync(path, "utf8"));
  const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  json.images = (json.images ?? []).map((im: object) => ({ ...im, uri: pixel }));
  for (const m of json.materials ?? []) {
    delete m.normalTexture;
    delete m.pbrMetallicRoughness?.metallicRoughnessTexture;
  }
  const uri = json.buffers[0].uri as string;
  const file = `${SRC}/${uri}`;
  if (!existsSync(file)) throw new Error(`missing ${file}`);
  return io.readJSON({ json, resources: { [uri]: Uint8Array.from(readFileSync(file)) } });
}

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

// ---- a tiny low-poly modeler -------------------------------------------------------------------
type V = [number, number, number];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V): V => mul(a, 1 / (Math.hypot(...a) || 1));
const lerp = (a: V, b: V, t: number): V => add(mul(a, 1 - t), mul(b, t));

class Part {
  positions: number[] = [];
  joints: number[] = [];
  regions: number[] = [];
  /** Per vertex: joint, weight, joint, weight (a smooth blend by height), or null for a rigid vertex. */
  blends: (number[] | null)[] = [];
  /** When set, the part is skinned by height across several bones, so a bending spine bends it. */
  smooth: ((y: number) => number[]) | null = null;
  /** The solid being built: triangles are flipped to face away from its center. */
  private tris: [V, V, V][] = [];
  constructor(private joint: number) {}
  /** Closes the current solid: orients its triangles outward from `center`, then emits them. */
  private emit(center: V, region: Region) {
    for (const [a, b, c] of this.tris) {
      const n = cross(sub(b, a), sub(c, a));
      const out = sub(mul(add(add(a, b), c), 1 / 3), center);
      const tri: [V, V, V] = dot(n, out) < 0 ? [a, c, b] : [a, b, c];
      for (const p of tri) {
        this.positions.push(...p);
        this.joints.push(this.joint);
        this.regions.push(region);
        this.blends.push(this.smooth ? this.smooth(p[1]) : null);
      }
    }
    this.tris = [];
  }
  /** A tapered prism from `a` to `b` with elliptical ends (radius across, radius deep). */
  tube(a: V, b: V, ra: [number, number], rb: [number, number], sides: number, region: Region, rings = 1) {
    const axis = norm(sub(b, a));
    const u = norm(cross(axis, Math.abs(axis[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
    const v = cross(axis, u);
    const at = (k: number) => lerp(a, b, k / rings);
    const radius = (k: number): [number, number] => [ra[0] + ((rb[0] - ra[0]) * k) / rings, ra[1] + ((rb[1] - ra[1]) * k) / rings];
    const ring = (k: number, i: number): V => {
      const t = ((i % sides) / sides) * Math.PI * 2;
      const r = radius(k);
      return add(at(k), add(mul(u, Math.cos(t) * r[0]), mul(v, Math.sin(t) * r[1])));
    };
    for (let k = 0; k < rings; k++) {
      for (let i = 0; i < sides; i++) this.tris.push([ring(k, i), ring(k, i + 1), ring(k + 1, i + 1)], [ring(k, i), ring(k + 1, i + 1), ring(k + 1, i)]);
    }
    for (let i = 0; i < sides; i++) this.tris.push([a, ring(0, i), ring(0, i + 1)], [b, ring(rings, i), ring(rings, i + 1)]);
    this.emit(lerp(a, b, 0.5), region);
  }
  /** A faceted ellipsoid; `lat` limits it to a band of latitudes and `arc` to a span of longitudes (0° = toward +Z), in degrees. */
  ellipsoid(c: V, r: V, segs: number, rings: number, region: Region, lat: [number, number] = [-90, 90], arc: [number, number] = [0, 360]) {
    const point = (i: number, j: number): V => {
      const phi = ((lat[0] + ((lat[1] - lat[0]) * j) / rings) * Math.PI) / 180;
      const t = ((arc[0] + ((arc[1] - arc[0]) * i) / segs) * Math.PI) / 180;
      return [c[0] + Math.cos(phi) * Math.sin(t) * r[0], c[1] + Math.sin(phi) * r[1], c[2] + Math.cos(phi) * Math.cos(t) * r[2]];
    };
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < segs; i++) {
        this.tris.push([point(i, j), point(i + 1, j), point(i + 1, j + 1)], [point(i, j), point(i + 1, j + 1), point(i, j + 1)]);
      }
    }
    this.emit(c, region);
  }
  box(c: V, h: V, region: Region) {
    const corner = (sx: number, sy: number, sz: number): V => [c[0] + sx * h[0], c[1] + sy * h[1], c[2] + sz * h[2]];
    const faces: [number, number, number][][] = [
      [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]],
      [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
      [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
    ];
    for (const f of faces) {
      const [a, b, cc, d] = f.map((p) => corner(...p)) as [V, V, V, V];
      this.tris.push([a, b, cc], [a, cc, d]);
    }
    this.emit(c, region);
  }
}

// ---- the body ---------------------------------------------------------------------------------
const parts: Part[] = [];
/** The left forearm and hand are their own mesh, so the game can swap them for the gauntlet. */
const leftArm: Part[] = [];
const part = (joint: string, into: Part[]) => {
  const p = new Part(jointIndex.get(joint)!);
  into.push(p);
  return p;
};
const on = (joint: string) => part(joint, parts);
const onLeft = (joint: string) => part(joint, leftArm);

const pelvis = at("pelvis");

// Torso: a top (belly, chest, shoulders, ribbed hem, collar and placket) over a trousers' waist.
on("pelvis").box([0, pelvis[1] - 0.02, pelvis[2] + 0.04], [0.17, 0.09, 0.115], REGION.trousers);
/**
 * The torso is skinned by height across the pelvis, the three spine bones and the neck, so when the spine
 * bends (a lean, a tuck) the body curves instead of folding like a block.
 */
const spineY = [["pelvis", at("pelvis")[1]], ["spine_01", at("spine_01")[1]], ["spine_02", at("spine_02")[1]], ["spine_03", at("spine_03")[1]], ["neck_01", at("neck_01")[1]]] as const;
const byHeight = (y: number): number[] => {
  if (y <= spineY[0][1]) return [jointIndex.get(spineY[0][0])!, 1];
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
soft("spine_01").tube([0, 0.86, 0], [0, 1.5, -0.025], [0.18, 0.12], [0.195, 0.12], 8, REGION.top, 7);
soft("pelvis").tube([0, 0.82, 0], [0, 0.9, 0], [0.185, 0.125], [0.18, 0.121], 8, REGION.trim, 2);
soft("spine_03").box([0, 1.4, 0.123], [0.014, 0.065, 0.012], REGION.trim); // the polo's placket
soft("neck_01").tube([0, 1.49, -0.035], [0, 1.55, -0.035], [0.1, 0.085], [0.07, 0.065], 8, REGION.trim, 2);
on("neck_01").tube([0, 1.52, -0.04], [0, 1.64, -0.025], [0.045, 0.045], [0.045, 0.045], 6, REGION.skin);

// Head: big and faceted, with ears, a nose and two dark eyes.
const head = on("Head");
head.ellipsoid([0, 1.715, -0.005], [0.14, 0.16, 0.145], 10, 7, REGION.skin);
head.ellipsoid([0.142, 1.7, -0.005], [0.025, 0.04, 0.03], 5, 3, REGION.skin);
head.ellipsoid([-0.142, 1.7, -0.005], [0.025, 0.04, 0.03], 5, 3, REGION.skin);
head.box([0, 1.7, 0.145], [0.018, 0.026, 0.02], REGION.skin);
head.box([0.058, 1.74, 0.13], [0.02, 0.032, 0.02], REGION.dark);
head.box([-0.058, 1.74, 0.13], [0.02, 0.032, 0.02], REGION.dark);

for (const [side, sign] of [["l", 1], ["r", -1]] as const) {
  // Arms: a short sleeve with a hem, then (skin or sleeve) the rest of the arm, a wrist cuff and a mitten hand.
  const up = at(`upperarm_${side}`);
  const low = at(`lowerarm_${side}`);
  const hand = at(`hand_${side}`);
  const sleeveEnd = lerp(up, low, 0.55);
  on(`upperarm_${side}`).ellipsoid(up, [0.068, 0.068, 0.068], 7, 4, REGION.top);
  on(`upperarm_${side}`).tube(up, sleeveEnd, [0.064, 0.064], [0.06, 0.06], 6, REGION.top);
  on(`upperarm_${side}`).tube(lerp(up, low, 0.5), sleeveEnd, [0.066, 0.066], [0.066, 0.066], 6, REGION.sleeveHem);
  const lower = side === "l" ? onLeft : on;
  lower(`upperarm_${side}`).tube(sleeveEnd, low, [0.056, 0.056], [0.05, 0.05], 6, REGION.arm);
  lower(`lowerarm_${side}`).ellipsoid(low, [0.053, 0.053, 0.053], 6, 3, REGION.arm);
  lower(`lowerarm_${side}`).tube(low, lerp(low, hand, 0.8), [0.05, 0.05], [0.044, 0.044], 6, REGION.arm);
  lower(`lowerarm_${side}`).tube(lerp(low, hand, 0.78), add(hand, [sign * 0.02, 0, 0]), [0.049, 0.049], [0.047, 0.047], 6, REGION.wrist);
  lower(`hand_${side}`).ellipsoid(add(hand, [sign * 0.07, -0.005, 0]), [0.07, 0.04, 0.05], 6, 4, REGION.skin);
  if (side === "l") {
    // A smartwatch on the left wrist.
    onLeft("lowerarm_l").tube(lerp(low, hand, 0.62), lerp(low, hand, 0.8), [0.056, 0.056], [0.054, 0.054], 6, REGION.dark);
    onLeft("lowerarm_l").box(add(lerp(low, hand, 0.71), [0, 0.05, 0]), [0.03, 0.01, 0.03], REGION.dark);
  }

  // Legs: trousers, knee, shin, and a rounded shoe.
  const thigh = at(`thigh_${side}`);
  const calf = at(`calf_${side}`);
  const foot = at(`foot_${side}`);
  on(`thigh_${side}`).tube(thigh, calf, [0.088, 0.088], [0.066, 0.066], 7, REGION.trousers);
  on(`calf_${side}`).ellipsoid(calf, [0.068, 0.068, 0.068], 7, 4, REGION.trousers);
  on(`calf_${side}`).tube(calf, add(foot, [0, 0.04, 0]), [0.064, 0.064], [0.05, 0.05], 7, REGION.trousers);
  on(`foot_${side}`).ellipsoid([foot[0], 0.058, 0.035], [0.066, 0.06, 0.14], 8, 4, REGION.shoes);
}

/** A skinned primitive whose every vertex follows one bone (rigid parts). */
function primitiveOf(material: string, ps: Part[] | Part, regions: number[] | null = null) {
  const list = Array.isArray(ps) ? ps : [ps];
  const positions = list.flatMap((p) => p.positions);
  const joints = list.flatMap((p) => p.joints);
  const blends = list.flatMap((p) => p.blends);
  const count = positions.length / 3;
  const acc = (data: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>, type: "SCALAR" | "VEC3" | "VEC4") =>
    doc.createAccessor().setArray(data).setType(type).setBuffer(buffer);
  const weights = new Float32Array(count * 4);
  const jointIds = new Uint16Array(count * 4);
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
  }
  return doc
    .createPrimitive()
    .setAttribute("POSITION", acc(new Float32Array(positions), "VEC3"))
    .setAttribute("JOINTS_0", acc(jointIds, "VEC4"))
    .setAttribute("WEIGHTS_0", acc(weights, "VEC4"))
    // The vertex colors start white; the game paints them (the body by region, the rest by material tint).
    .setAttribute("COLOR_0", acc(new Float32Array(count * 3).fill(1), "VEC3"))
    .setAttribute("_REGION", acc(new Float32Array(regions ?? list.flatMap((p) => p.regions)), "SCALAR"))
    .setMaterial(doc.createMaterial(material).setRoughnessFactor(0.85).setMetallicFactor(0).setDoubleSided(material !== "body"));
}
/** A skinned mesh node from primitives (one material each). */
const meshNode = (name: string, prims: ReturnType<typeof primitiveOf>[]) => {
  const mesh = doc.createMesh(name);
  prims.forEach((p) => mesh.addPrimitive(p));
  scene.addChild(doc.createNode(name).setMesh(mesh).setSkin(skin));
};
/** A skinned mesh node whose vertices are all in one `region` (or the parts' own). */
const skinned = (name: string, ps: Part[] | Part, regions: number[] | null = null) => meshNode(name, [primitiveOf(name, ps, regions)]);

skinned("body", parts);
skinned("ArmLeft", leftArm);

// ---- the gauntlet: the white robotic arm that replaces the left forearm and hand --------------
// Same bones as the arm it replaces, so it bends with it. The hand matches the one on its pedestal
// (palm, four fingers, thumb); the five stones sit on its back, each its own material the game lights.
{
  const low = at("lowerarm_l");
  const hand = at("hand_l");
  const arm = new Part(jointIndex.get("lowerarm_l")!);
  const palm = new Part(jointIndex.get("hand_l")!);
  arm.tube(sub(low, [0.02, 0, 0]), add(hand, [0.015, 0, 0]), [0.078, 0.078], [0.066, 0.066], 6, REGION.skin); // the forearm
  arm.tube(lerp(low, hand, 0.35), lerp(low, hand, 0.5), [0.085, 0.085], [0.085, 0.085], 6, REGION.skin); // a collar around it
  palm.box(add(hand, [0.07, 0, 0]), [0.06, 0.02, 0.07], REGION.skin);
  [-0.0495, -0.0165, 0.0165, 0.0495].forEach((z, i) => {
    const len = i === 0 || i === 3 ? 0.085 : 0.105;
    palm.box(add(hand, [0.13 + len / 2, 0, z]), [len / 2, 0.014, 0.0155], REGION.skin); // fingers
  });
  palm.box(add(hand, [0.09, -0.018, 0.09]), [0.045, 0.014, 0.017], REGION.skin); // the thumb
  const stones = [-0.05, -0.025, 0, 0.025, 0.05].map((z, i) => {
    const stone = new Part(jointIndex.get("hand_l")!);
    stone.box(add(hand, [0.085, 0.03, z]), [0.012, 0.01, 0.012], REGION.skin);
    return primitiveOf(`stone${i}`, stone);
  });
  skinned("Gauntlet", [arm, palm]);
  meshNode("GauntletStones", stones);
}

// ---- extras (separate meshes: the game shows what the look asks for) -----------------------------
const HEAD_C: V = [0, 1.715, -0.005];
const R = REGION.skin; // these have their own tint; the region is unused
function extra(name: string, joint: string, build: (p: Part) => void) {
  const p = new Part(jointIndex.get(joint)!);
  build(p);
  skinned(name, p);
}
const cap = (p: Part, grow: number, from = 30) => p.ellipsoid(add(HEAD_C, [0, 0.012, -0.006]), [0.145 + grow, 0.16 + grow, 0.152 + grow], 10, 4, R, [from, 90]);
/** The back and sides of the hair, from the cap down toward the nape. */
const nape = (p: Part, grow: number, to = -42) => p.ellipsoid(add(HEAD_C, [0, 0.012, -0.006]), [0.145 + grow, 0.16 + grow, 0.152 + grow], 8, 3, R, [to, 32], [95, 265]);

extra("Hair_Short", "Head", (p) => {
  cap(p, 0.01);
  nape(p, 0.01);
  p.ellipsoid([0, 1.835, -0.012], [0.135, 0.06, 0.145], 10, 3, R, [0, 90]); // a little volume on top
  p.box([0.025, 1.797, 0.118], [0.1, 0.024, 0.03], R); // the fringe, swept to one side
  p.box([0.136, 1.725, 0.05], [0.012, 0.04, 0.03], R); // sideburns
  p.box([-0.136, 1.725, 0.05], [0.012, 0.04, 0.03], R);
});
extra("Hair_Buzzed", "Head", (p) => cap(p, 0.003, 25));
extra("Hair_Long", "Head", (p) => {
  cap(p, 0.012);
  nape(p, 0.012);
  p.tube([0, 1.78, -0.12], [0, 1.4, -0.14], [0.15, 0.05], [0.12, 0.04], 8, R); // down the back
  p.box([0.145, 1.62, -0.03], [0.02, 0.11, 0.1], R);
  p.box([-0.145, 1.62, -0.03], [0.02, 0.11, 0.1], R);
});
extra("Hair_Buns", "Head", (p) => {
  cap(p, 0.008);
  nape(p, 0.008);
  p.ellipsoid([0.1, 1.9, -0.02], [0.065, 0.065, 0.065], 7, 4, R);
  p.ellipsoid([-0.1, 1.9, -0.02], [0.065, 0.065, 0.065], 7, 4, R);
});
extra("Beard_Full", "Head", (p) => {
  p.ellipsoid([0, 1.665, 0.03], [0.128, 0.105, 0.125], 9, 4, R, [-90, 12], [-118, 118]); // around the jaw and up the cheeks
  p.box([0, 1.688, 0.152], [0.052, 0.012, 0.016], R); // the moustache
});
extra("Beard_Goatee", "Head", (p) => {
  p.ellipsoid([0, 1.63, 0.105], [0.05, 0.05, 0.045], 6, 3, R);
  p.box([0, 1.688, 0.152], [0.052, 0.012, 0.016], R);
});
extra("Glasses", "Head", (p) => {
  const f = 0.007; // frame thickness
  for (const x of [0.065, -0.065]) {
    const c = [x, 1.742, 0.152] as const;
    p.box([c[0], c[1] + 0.034, c[2]], [0.056, f, f], R);
    p.box([c[0], c[1] - 0.034, c[2]], [0.056, f, f], R);
    p.box([c[0] + 0.056, c[1], c[2]], [f, 0.034, f], R);
    p.box([c[0] - 0.056, c[1], c[2]], [f, 0.034, f], R);
    p.box([x * 2.18, 1.745, 0.075], [f, f, 0.078], R); // the arm back to the ear
  }
  p.box([0, 1.762, 0.152], [0.014, f, f], R); // the bridge
});
extra("Hood", "spine_03", (p) => p.ellipsoid([0, 1.5, -0.1], [0.12, 0.085, 0.07], 8, 4, R, [-30, 90])); // bunched behind the neck

await doc.transform(dedup({ keepUniqueNames: true }), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(`${OUT}/avatar.glb`, doc);
console.log("avatar.glb", Math.round(readFileSync(`${OUT}/avatar.glb`).length / 1024), "kB");

// ---- animations -----------------------------------------------------------------------------
async function clips(file: string, keep: string[], out: string, level: "medium" | "high" = "medium") {
  const adoc = await io.read(`${SRC}/anims/${file}.glb`);
  const aroot = adoc.getRoot();
  for (const n of aroot.listNodes()) {
    n.setMesh(null);
    n.setSkin(null);
  }
  for (const a of aroot.listAnimations()) if (!keep.includes(a.getName())) a.dispose();
  // Bones only turn: keep translation for the root and pelvis, drop the rest (and all scales).
  for (const a of aroot.listAnimations()) {
    for (const c of a.listChannels()) {
      const path = c.getTargetPath();
      const bone = c.getTargetNode()?.getName() ?? "";
      if (path === "scale" || (path === "translation" && !/^(root|pelvis)$/.test(bone))) {
        const sampler = c.getSampler();
        c.dispose();
        if (sampler && !a.listChannels().some((o) => o.getSampler() === sampler)) sampler.dispose();
      }
    }
  }
  const missing = keep.filter((k) => !aroot.listAnimations().some((a) => a.getName() === k));
  if (missing.length) throw new Error(`${file}: no clip ${missing.join(", ")}`);
  await adoc.transform(resample({ tolerance: 5e-4 }), dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level }));
  await io.write(`${OUT}/${out}.glb`, adoc);
  console.log(out, aroot.listAnimations().length, "clips", Math.round(readFileSync(`${OUT}/${out}.glb`).length / 1024), "kB");
}
await clips("UAL1_Standard", CLIPS_1, "avatar-anims-1");
await clips("UAL2_Standard", CLIPS_2, "avatar-anims-2");
// "high": quantized keyframes (the fight clips were ~3 MB each at "medium").
await clips("UAL1_Standard", FIGHT_1, "avatar-fight-1", "high");
await clips("UAL2_Standard", FIGHT_2, "avatar-fight-2", "high");
