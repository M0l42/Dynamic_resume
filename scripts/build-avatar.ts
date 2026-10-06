/**
 * The avatar pipeline: Quaternius' Universal Base Characters (CC0, art/quaternius) plus
 * clothes made here, into two small files for the game.
 *
 *   public/models/avatar.glb         the male body, eyes, brows, six hairstyles (all bound to the
 *                                    one skeleton) and a hoodie, trousers and shoes
 *   public/models/avatar-anims-*.glb the animation clips the game plays (UAL1 + UAL2 rig)
 *   public/models/avatar/skin-*.jpg  the other skin tone, swapped in at runtime
 *
 * The clothes are "shells": the triangles of the body that a garment covers (picked by which
 * bone drives each vertex, and a height for the hems), copied and pushed out along their
 * normals. They share the body's vertices' bone weights, so they animate with it for free,
 * and they have no texture, only a color the game can change.
 *
 * Run: npm run avatar (only when art/quaternius or this file changes; the outputs are committed).
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { Accessor, Document, NodeIO, type Material, type Skin } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, resample } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

const SRC = "art/quaternius";
const OUT = "public/models";
const HAIRS = ["Hair_SimpleParted", "Hair_Buzzed", "Hair_Beard", "Hair_Long", "Hair_Buns"];

/** Clips the game plays (names as in the source rig). */
const CLIPS_1 = [
  "Idle_Loop", "Idle_Talking_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop",
  "Jump_Start", "Jump_Loop", "Jump_Land", "Roll", "Push_Loop", "Interact", "PickUp_Table",
  "Crouch_Idle_Loop", "Crouch_Fwd_Loop", "Sitting_Enter", "Sitting_Idle_Loop", "Sitting_Exit",
  "Pistol_Idle_Loop", "Pistol_Aim_Neutral", "Pistol_Shoot", "Pistol_Reload", "Dance_Loop", "Death01",
];
const CLIPS_2 = [
  "Walk_Carry_Loop", "ClimbUp_1m", "Slide_Start", "Slide_Loop", "Slide_Exit", "NinjaJump_Idle_Loop",
  "NinjaJump_Start", "NinjaJump_Land", "Idle_FoldArms_Loop", "Yes",
];

/** What each garment covers, by the bone driving the vertex (the skeleton's own names). */
const TORSO = /^(spine_0\d|clavicle_[lr]|upperarm_[lr]|lowerarm_[lr])$/;
const LEGS = /^(pelvis|thigh_[lr]|calf_[lr])$/;
const FEET = /^(foot_[lr]|ball_[lr]|ball_leaf_[lr])$/;
/** Hems and the garments' thickness, meters (the body is 1.81 tall). */
const HOODIE_HEM_Y = 0.78;
const ANKLE_Y = 0.1;
const THICKNESS = { hoodie: 0.03, trousers: 0.016, shoes: 0.016 };
/** Ribbed hem and cuffs read darker (vertex color, multiplied into the garment color). */
const RIB = 0.72;
const HEM_BAND = 0.05;

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

/** The pack's glTFs reference normal/roughness maps we don't ship: read them without. */
async function readGltf(path: string): Promise<Document> {
  const dir = path.slice(0, path.lastIndexOf("/"));
  const json = JSON.parse(readFileSync(path, "utf8"));
  const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  const used = new Set<number>();
  for (const m of json.materials ?? []) {
    delete m.normalTexture;
    delete m.pbrMetallicRoughness?.metallicRoughnessTexture;
    const t = m.pbrMetallicRoughness?.baseColorTexture?.index;
    if (t !== undefined) used.add(json.textures[t].source);
  }
  const resources: Record<string, Uint8Array<ArrayBuffer>> = {};
  json.images = (json.images ?? []).map((im: { uri: string }, i: number) => (used.has(i) ? im : { ...im, uri: pixel }));
  for (const uri of [...json.images.map((i: { uri: string }) => i.uri), ...json.buffers.map((b: { uri: string }) => b.uri)]) {
    if (uri.startsWith("data:")) continue;
    const file = [`${dir}/${uri}`, `${dir}/hair/${uri}`].find(existsSync);
    if (!file) throw new Error(`missing ${uri} for ${path}`);
    resources[uri] = Uint8Array.from(readFileSync(file));
  }
  return io.readJSON({ json, resources });
}

const small = async (file: string, size: number) => new Uint8Array(await sharp(file).resize(size, size, { fit: "inside" }).webp({ quality: 82 }).toBuffer());

// ---- the body ------------------------------------------------------------------------------
const doc = await readGltf(`${SRC}/Superhero_Male_FullBody.gltf`);
const root = doc.getRoot();
const buffer = root.listBuffers()[0]!;
const skin: Skin = root.listSkins()[0]!;
const jointNames = skin.listJoints().map((j) => j.getName());
const bodyMesh = root.listMeshes().find((m) => m.getName() === "Sphere.005_Retopology.004")!;
const scene = root.listScenes()[0]!;

// Textures: the skin (light, in the file; dark goes out beside it), eyes, hair.
for (const t of root.listTextures()) {
  const name = t.getURI() || t.getName();
  if (/Superhero_Male/.test(name) || /Ligh/.test(name)) {
    t.setImage(await small(`${SRC}/T_Superhero_Male_Light.png`, 1024)).setMimeType("image/webp");
  } else if (/Eye/.test(name)) t.setImage(await small(`${SRC}/T_Eye_Brown.png`, 256)).setMimeType("image/webp");
  else if (/Hair_1/.test(name)) t.setImage(await small(`${SRC}/hair/T_Hair_1_BaseColor.png`, 512)).setMimeType("image/webp");
}
mkdirSync(`${OUT}/avatar`, { recursive: true });
await sharp(`${SRC}/T_Superhero_Male_Light.png`).resize(1024, 1024).jpeg({ quality: 85 }).toFile(`${OUT}/avatar/skin-light.jpg`);
await sharp(`${SRC}/T_Superhero_Male_Dark.png`).resize(1024, 1024).jpeg({ quality: 85 }).toFile(`${OUT}/avatar/skin-dark.jpg`);

const matByName = (n: string) => root.listMaterials().find((m) => m.getName() === n)!;
matByName("MI_Superhero_Male").setName("skin");
matByName("MI_Hair_1").setName("hair");
matByName("MI_Eyes").setName("eyes");
for (const m of root.listMaterials()) m.setDoubleSided(false);
const hairMaterial = matByName("hair");
hairMaterial.setDoubleSided(true);
const hair2Texture = doc.createTexture("hair2").setImage(await small(`${SRC}/hair/T_Hair_2_BaseColor.png`, 512)).setMimeType("image/webp");

// ---- clothes ----------------------------------------------------------------------------------
const bodyPrim = bodyMesh.listPrimitives()[0]!;
const pos = bodyPrim.getAttribute("POSITION")!;
const nor = bodyPrim.getAttribute("NORMAL")!;
const joints = bodyPrim.getAttribute("JOINTS_0")!;
const weights = bodyPrim.getAttribute("WEIGHTS_0")!;
const index = bodyPrim.getIndices()!.getArray()!;

/** The bone with the most weight on a vertex. */
function dominant(v: number): string {
  const w = weights.getElement(v, [0, 0, 0, 0]);
  const j = joints.getElement(v, [0, 0, 0, 0]);
  let best = 0;
  for (let k = 1; k < 4; k++) if (w[k]! > w[best]!) best = k;
  return jointNames[j[best]!]!;
}

/** Taubin smoothing (shrink, then inflate) over a triangle mesh: evens out the bumps without shrinking it. */
function smooth(p: Float32Array, tris: number[], count: number, passes = 40) {
  const near: Set<number>[] = Array.from({ length: count }, () => new Set());
  for (let t = 0; t < tris.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      near[tris[t + k]!]!.add(tris[t + (k + 1) % 3]!);
      near[tris[t + k]!]!.add(tris[t + (k + 2) % 3]!);
    }
  }
  const next = new Float32Array(p.length);
  for (let pass = 0; pass < passes * 2; pass++) {
    const f = pass % 2 === 0 ? 0.5 : -0.53;
    for (let v = 0; v < count; v++) {
      const ns = near[v]!;
      for (let k = 0; k < 3; k++) {
        let mean = 0;
        for (const o of ns) mean += p[o * 3 + k]!;
        const here = p[v * 3 + k]!;
        next[v * 3 + k] = ns.size ? here + f * (mean / ns.size - here) : here;
      }
    }
    p.set(next);
  }
}

/** Smooth vertex normals from triangle areas. */
function normals(p: Float32Array, tris: number[]): Float32Array<ArrayBuffer> {
  const out = new Float32Array(p.length);
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t]! * 3, tris[t + 1]! * 3, tris[t + 2]! * 3];
    const e1 = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
    const e2 = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
    const x = e1[1]! * e2[2]! - e1[2]! * e2[1]!;
    const y = e1[2]! * e2[0]! - e1[0]! * e2[2]!;
    const z = e1[0]! * e2[1]! - e1[1]! * e2[0]!;
    for (const v of [a, b, c]) {
      out[v] = out[v]! + x;
      out[v + 1] = out[v + 1]! + y;
      out[v + 2] = out[v + 2]! + z;
    }
  }
  for (let v = 0; v < out.length; v += 3) {
    const l = Math.hypot(out[v]!, out[v + 1]!, out[v + 2]!) || 1;
    out[v] = out[v]! / l;
    out[v + 1] = out[v + 1]! / l;
    out[v + 2] = out[v + 2]! / l;
  }
  return out;
}

/** Copies the triangles `pick` accepts into a new primitive, pushed out along the normals. */
type Shell = { positions: Float32Array<ArrayBuffer>; normals: Float32Array<ArrayBuffer>; shade: Float32Array<ArrayBuffer>; joints: Uint16Array<ArrayBuffer>; weights: Float32Array<ArrayBuffer>; tris: number[]; region: number };
const REGIONS = ["hoodie", "trousers", "shoes"] as const;
const shells: Shell[] = [];
function shell(name: (typeof REGIONS)[number], pick: (bones: string[], y: number) => boolean, shade: (x: number, y: number) => number = () => 1) {
  const remap = new Map<number, number>();
  const kept: number[] = [];
  const tris: number[] = [];
  const p = [0, 0, 0];
  for (let t = 0; t < index.length; t += 3) {
    const vs = [index[t]!, index[t + 1]!, index[t + 2]!];
    const y = (pos.getElement(vs[0]!, p)[1]! + pos.getElement(vs[1]!, p)[1]! + pos.getElement(vs[2]!, p)[1]!) / 3;
    if (!pick(vs.map(dominant), y)) continue;
    for (const v of vs) {
      if (!remap.has(v)) {
        remap.set(v, kept.length);
        kept.push(v);
      }
      tris.push(remap.get(v)!);
    }
  }
  const out = (src: Accessor) => {
    const size = src.getElementSize();
    const data = new Float32Array(kept.length * size);
    kept.forEach((v, i) => data.set(src.getElement(v, new Array(size).fill(0)), i * size));
    return data;
  };
  const outJoints = () => {
    const data = new Uint16Array(kept.length * 4);
    kept.forEach((v, i) => data.set(joints.getElement(v, [0, 0, 0, 0]), i * 4));
    return data;
  };
  // Pushed out along the normals, then smoothed: cloth hangs loose, it doesn't trace the muscles.
  const n = [0, 0, 0];
  const positions = new Float32Array(kept.length * 3);
  kept.forEach((v, i) => {
    pos.getElement(v, p);
    nor.getElement(v, n);
    for (let k = 0; k < 3; k++) positions[i * 3 + k] = p[k]! + n[k]! * THICKNESS[name];
  });
  smooth(positions, tris, kept.length);
  const shades = new Float32Array(kept.length);
  kept.forEach((_, i) => (shades[i] = shade(positions[i * 3]!, positions[i * 3 + 1]!)));
  shells.push({ positions, normals: normals(positions, tris), shade: shades, joints: outJoints(), weights: out(weights), tris, region: REGIONS.indexOf(name) });
}
const hand = skin.listJoints().find((j) => j.getName() === "hand_l")!.getWorldTranslation();
/** Where the sleeve ends (the T-pose wrist, with a little cuff before it). */
const CUFF_X = Math.abs(hand[0]) - 0.08;
shell(
  "hoodie",
  (b, y) => b.every((n) => TORSO.test(n)) || (b.every((n) => n === "pelvis" || TORSO.test(n)) && y > HOODIE_HEM_Y),
  (x, y) => (Math.abs(x) > CUFF_X || (y < HOODIE_HEM_Y + HEM_BAND && Math.abs(x) < 0.4) ? RIB : 1),
);
shell("trousers", (b, y) => b.every((n) => LEGS.test(n)) && y > ANKLE_Y && !(b.every((n) => n === "pelvis") && y > HOODIE_HEM_Y + 0.2));
shell("shoes", (b, y) => b.every((n) => FEET.test(n) || (/^calf_[lr]$/.test(n) && y < ANKLE_Y)));

/**
 * One mesh for all the clothes (one draw call): the shade of each vertex (ribbed hems darker)
 * goes in COLOR_0, and which garment it belongs to in _REGION, so the game paints the vertex
 * colors from the chosen look (core/look.ts) instead of needing a material per garment.
 */
{
  const total = shells.reduce((n, sh) => n + sh.shade.length, 0);
  const cat = (pick: (sh: Shell) => Float32Array<ArrayBuffer>, size: number) => {
    const data = new Float32Array(total * size);
    let at = 0;
    for (const sh of shells) {
      data.set(pick(sh), at);
      at += pick(sh).length;
    }
    return data;
  };
  const acc = (data: Float32Array<ArrayBuffer>, type: "SCALAR" | "VEC3" | "VEC4") => doc.createAccessor().setArray(data).setType(type).setBuffer(buffer);
  const tris: number[] = [];
  let base = 0;
  for (const sh of shells) {
    for (const i of sh.tris) tris.push(i + base);
    base += sh.shade.length;
  }
  const region = new Float32Array(total);
  let at = 0;
  for (const sh of shells) {
    region.fill(sh.region, at, at + sh.shade.length);
    at += sh.shade.length;
  }
  const shade = cat((sh) => sh.shade, 1);
  const shade3 = new Float32Array(total * 3);
  shade.forEach((v, i) => shade3.fill(v, i * 3, i * 3 + 3));
  const prim = doc
    .createPrimitive()
    .setAttribute("POSITION", acc(cat((sh) => sh.positions, 3), "VEC3"))
    .setAttribute("NORMAL", acc(cat((sh) => sh.normals, 3), "VEC3"))
    .setAttribute("COLOR_0", acc(shade3, "VEC3"))
    .setAttribute("_REGION", acc(region, "SCALAR"))
    .setAttribute("JOINTS_0", doc.createAccessor().setArray(Uint16Array.from(shells.flatMap((sh) => [...sh.joints]))).setType("VEC4").setBuffer(buffer))
    .setAttribute("WEIGHTS_0", acc(cat((sh) => sh.weights, 4), "VEC4"))
    .setIndices(doc.createAccessor().setArray(new Uint32Array(tris)).setType("SCALAR").setBuffer(buffer))
    .setMaterial(doc.createMaterial("clothes").setRoughnessFactor(0.9).setMetallicFactor(0));
  scene.addChild(doc.createNode("clothes").setMesh(doc.createMesh("clothes").addPrimitive(prim)).setSkin(skin));
}

// ---- hair -----------------------------------------------------------------------------------
for (const name of HAIRS) {
  const hdoc = await readGltf(`${SRC}/hair/${name}.gltf`);
  const hroot = hdoc.getRoot();
  const hskin = hroot.listSkins()[0]!;
  const map = hskin.listJoints().map((j) => jointNames.indexOf(j.getName()));
  if (map.includes(-1)) throw new Error(`${name}: joint missing from the body skeleton`);
  const hmesh = hroot.listMeshes()[0]!;
  const mesh = doc.createMesh(name);
  const material: Material = hroot.listMaterials()[0]!.getName() === "MI_Hair_2" ? doc.createMaterial("hair").setBaseColorTexture(hair2Texture).setDoubleSided(true).setRoughnessFactor(0.8) : hairMaterial;
  for (const hp of hmesh.listPrimitives()) {
    const copy = (sem: string, f?: (e: number[]) => number[]) => {
      const a = hp.getAttribute(sem)!;
      const size = a.getElementSize();
      const data = new (a.getArray()!.constructor as new (n: number) => Float32Array<ArrayBuffer>)(a.getCount() * size);
      for (let i = 0; i < a.getCount(); i++) {
        const e = a.getElement(i, new Array(size).fill(0));
        data.set(f ? f(e) : e, i * size);
      }
      return doc.createAccessor().setArray(data).setType(a.getType()).setBuffer(buffer);
    };
    const prim = doc
      .createPrimitive()
      .setAttribute("POSITION", copy("POSITION"))
      .setAttribute("NORMAL", copy("NORMAL"))
      .setAttribute("TEXCOORD_0", copy("TEXCOORD_0"))
      .setAttribute("JOINTS_0", copy("JOINTS_0", (e) => e.map((j) => map[j]!)))
      .setAttribute("WEIGHTS_0", copy("WEIGHTS_0"))
      .setIndices(doc.createAccessor().setArray(new Uint16Array(hp.getIndices()!.getArray()!)).setType("SCALAR").setBuffer(buffer))
      .setMaterial(material);
    mesh.addPrimitive(prim);
  }
  scene.addChild(doc.createNode(name).setMesh(mesh).setSkin(skin));
}

await doc.transform(dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(`${OUT}/avatar.glb`, doc);
console.log("avatar.glb", Math.round(readFileSync(`${OUT}/avatar.glb`).length / 1024), "kB");

// ---- animations -----------------------------------------------------------------------------
async function clips(file: string, keep: string[], out: string) {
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
  await adoc.transform(resample({ tolerance: 5e-4 }), dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await io.write(`${OUT}/${out}.glb`, adoc);
  console.log(out, aroot.listAnimations().length, "clips", Math.round(readFileSync(`${OUT}/${out}.glb`).length / 1024), "kB");
}
await clips("UAL1_Standard", CLIPS_1, "avatar-anims-1");
await clips("UAL2_Standard", CLIPS_2, "avatar-anims-2");
