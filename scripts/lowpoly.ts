/**
 * The low-poly modeler shared by the character builders (scripts/build-avatar.ts,
 * scripts/build-painter.ts): the skeleton reader and the `Part` mesh builder. Every part is
 * built in the skeleton's bind pose and bound to one bone (or blended by height).
 */
import { existsSync, readFileSync } from "node:fs";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptEncoder } from "meshoptimizer";

export const SRC = "art/quaternius";
export const OUT = "public/models";

await MeshoptEncoder.ready;
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

/** The skeleton, from the pack's character file: its mesh and textures are dropped, the rig stays. */
export async function readSkeleton(): Promise<Document> {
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

// ---- a tiny low-poly modeler -------------------------------------------------------------------
export type V = [number, number, number];
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V): V => mul(a, 1 / (Math.hypot(...a) || 1));
export const lerp = (a: V, b: V, t: number): V => add(mul(a, 1 - t), mul(b, t));

export class Part {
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
  private emit(center: V, region: number) {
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
  tube(a: V, b: V, ra: [number, number], rb: [number, number], sides: number, region: number, rings = 1) {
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
  ellipsoid(c: V, r: V, segs: number, rings: number, region: number, lat: [number, number] = [-90, 90], arc: [number, number] = [0, 360]) {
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
  box(c: V, h: V, region: number) {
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

/**
 * Mira's wall brush, held in a right fist at `grip` (bind pose): the handle runs through the fist
 * ahead (+Z), a metal ferrule, the bristles with their paint-dipped tips. `into` gives the part and
 * region each piece goes to (one part with regions, or a part per material).
 */
export function wallBrush(grip: V, into: (piece: "wood" | "metal" | "paint") => [Part, number]) {
  const [wood, w] = into("wood");
  const [metal, m] = into("metal");
  const [paint, p] = into("paint");
  wood.tube(add(grip, [0, 0, -0.12]), add(grip, [0, 0, 0.5]), [0.02, 0.02], [0.022, 0.022], 6, w);
  metal.box(add(grip, [0, 0, 0.53]), [0.1, 0.03, 0.035], m); // ferrule
  wood.box(add(grip, [0, 0, 0.62]), [0.11, 0.035, 0.06], w); // bristles (dry, near the ferrule)
  paint.box(add(grip, [0, 0, 0.7]), [0.112, 0.036, 0.03], p); // dipped in paint
}

/**
 * Kairo's hourblade, held like the brush (from the fist, ahead along +Z). Not a cutting edge:
 * a big, flat, blunt paddle you swing like a bat, a time-machine part more than a sword. A
 * wrapped grip with a gear for a pommel, a brass gear for a guard, a broad slate paddle that
 * widens toward a squared-off tip, a clock face set in near the base, and an amber channel
 * glowing down both faces.
 */
export function hourblade(grip: V, into: (piece: "grip" | "brass" | "steel" | "amber") => [Part, number]) {
  const [g, gi] = into("grip");
  const [b, bi] = into("brass");
  const [s, si] = into("steel");
  const [a, ai] = into("amber");
  g.tube(add(grip, [0, 0, -0.11]), add(grip, [0, 0, 0.11]), [0.021, 0.021], [0.023, 0.023], 6, gi);
  b.tube(add(grip, [0, 0, -0.14]), add(grip, [0, 0, -0.11]), [0.034, 0.034], [0.034, 0.034], 8, bi); // pommel gear
  // The guard: a flat gear, its teeth round the rim.
  b.tube(add(grip, [0, 0, 0.11]), add(grip, [0, 0, 0.14]), [0.08, 0.08], [0.08, 0.08], 10, bi);
  for (let k = 0; k < 8; k++) {
    const t = (k / 8) * Math.PI * 2;
    b.box(add(grip, [Math.cos(t) * 0.088, Math.sin(t) * 0.088, 0.125]), [0.013, 0.013, 0.013], bi);
  }
  // The paddle, flat in the plane of the arm (bind pose: the arm runs along X), thick like a bat
  // and bending a touch back (+X) toward the tip. A tube along Z is [radius along Y, radius along X].
  const z = [0.14, 0.32, 0.55, 0.78, 0.92];
  const half = [0.05, 0.075, 0.088, 0.094, 0.09]; // half-width
  const thick = 0.024;
  const bend = (k: number) => 0.03 * (z[k]! / 0.92) ** 2;
  const at = (k: number): V => add(grip, [bend(k), 0, z[k]!]);
  for (let k = 1; k < z.length; k++) s.tube(at(k - 1), at(k), [thick, half[k - 1]!], [thick, half[k]!], 6, si);
  // The squared-off tip: a short bevel.
  s.tube(at(z.length - 1), add(at(z.length - 1), [0, 0, 0.05]), [thick, half[z.length - 1]!], [thick * 0.7, half[z.length - 1]! * 0.75], 6, si);
  // The amber channel down both faces, and the clock face near the base (a brass rim, an amber dial, two hands).
  for (const y of [1, -1]) {
    for (let k = 2; k < z.length; k++) a.tube(add(at(k - 1), [0, y * thick * 0.95, 0]), add(at(k), [0, y * thick * 0.95, 0]), [0.004, 0.012], [0.004, 0.012], 4, ai);
    const face = add(at(1), [0, y * thick * 0.9, -0.02]);
    b.tube(add(face, [0, -y * 0.004, 0]), add(face, [0, y * 0.008, 0]), [0.05, 0.05], [0.05, 0.05], 10, bi);
    a.ellipsoid(add(face, [0, y * 0.009, 0]), [0.038, 0.004, 0.038], 8, 2, ai);
    b.box(add(face, [0, y * 0.014, 0.014]), [0.003, 0.002, 0.016], bi); // the hands: minute
    b.box(add(face, [0.01, y * 0.014, 0]), [0.012, 0.002, 0.003], bi); // and hour
  }
}
