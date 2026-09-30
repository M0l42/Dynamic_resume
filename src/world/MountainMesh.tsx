import { useLayoutEffect, useMemo, useRef } from "react";
import { ConvexHullCollider, CuboidCollider, CylinderCollider, TrimeshCollider } from "@react-three/rapier";
import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3, type InstancedMesh } from "three";
import { pitchOf } from "../core/modeMachine";
import { useGame } from "../core/store";
import { PALETTE } from "./Environment";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { SHELF_ROCKS, SHELF_TREES, SUMMIT_PEAK, SUMMIT_Y, WALL, buildMountainMesh } from "./mountain";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PITCHES } from "./pitches";

/**
 * The mountain: one continuous rock mass (see mountain.ts). The renderer and the collider
 * use the very same triangles, so what you see is exactly what blocks you.
 */

const MESH = buildMountainMesh();

const PEAK_POINTS = new Float32Array(SUMMIT_PEAK.vertices.flat());

const ROCK_WARM = new Color("#7A6A62");
const ROCK_COOL = new Color("#5B6272");
const ROCK_DARK = new Color("#454B58");
const GRASS = new Color("#7E9A68");
const SNOW = new Color("#EEF1F4");

/** Cheap deterministic noise, so the rock's color bands don't look ruled. */
const hash = (x: number, y: number) => {
  const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return h - Math.floor(h);
};

/**
 * Colors each triangle (flat, low-poly look): grass on the flat shelf, rock that shifts
 * between warm and cool bands with height, darker under overhangs, lighter on slabs, and
 * snow that creeps down the gullies above ~36 m.
 */
function paintedGeometry(): BufferGeometry {
  const indexed = new BufferGeometry();
  indexed.setAttribute("position", new BufferAttribute(MESH.positions, 3));
  indexed.setIndex(new BufferAttribute(MESH.indices, 1));
  const g = indexed.toNonIndexed();
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const n = new Vector3();
  const color = new Color();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    const y = (a.y + b.y + c.y) / 3;
    const noise = hash(Math.round(a.x + c.x), Math.round(y * 2));
    if (y < 3.2 && n.y > 0.5) {
      color.copy(ROCK_WARM).offsetHSL(0, -0.05, 0.12 + (noise - 0.5) * 0.08); // scree
      if (noise > 0.7) color.lerp(GRASS, 0.5);
    } else if (n.y > 0.9 && y < SUMMIT_Y - 1) {
      color.copy(GRASS).offsetHSL(0, 0, (noise - 0.5) * 0.06); // shelf and ground
    } else if (y > 36 + noise * 5 - Math.max(0, n.y) * 6) {
      color.copy(SNOW).offsetHSL(0, 0, -noise * 0.05);
    } else {
      const band = 0.5 + 0.5 * Math.sin(y * 0.45 + noise * 1.5);
      color.copy(ROCK_COOL).lerp(ROCK_WARM, band * 0.8);
      if (n.y < -0.1) color.lerp(ROCK_DARK, 0.6); // under the dévers
      else if (n.y > 0.35) color.offsetHSL(0, 0, 0.06); // slabs catch the light
      color.offsetHSL(0, 0, (noise - 0.5) * 0.05);
    }
    for (let k = 0; k < 3; k++) colors.set([color.r, color.g, color.b], (i + k) * 3);
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** The crooked summit horn: rock below, snow from mid-height (faces colored like the mountain). */
function peakGeometryBuild() {
  const g = new ConvexGeometry(SUMMIT_PEAK.vertices.map((v) => new Vector3(...v)));
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const color = new Color();
  for (let i = 0; i < pos.count; i += 3) {
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const noise = hash(Math.round(pos.getX(i)), Math.round(y));
    if (y > SUMMIT_PEAK.base[0]![1] + 3 + noise * 4) color.copy(SNOW).offsetHSL(0, 0, -noise * 0.06);
    else color.copy(ROCK_COOL).lerp(ROCK_WARM, noise * 0.7);
    for (let k = 0; k < 3; k++) colors.set([color.r, color.g, color.b], (i + k) * 3);
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  return g;
}

/** Spurs and pinnacles on the shelf, merged into one mesh (one draw call), rock-colored. */
function shelfRocksGeometry() {
  const parts = SHELF_ROCKS.map((r) => new ConvexGeometry(r.vertices.map((v) => new Vector3(...v))));
  const g = mergeGeometries(parts)!;
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const color = new Color();
  for (let i = 0; i < pos.count; i += 3) {
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const noise = hash(Math.round(pos.getX(i) * 2), Math.round(pos.getZ(i) * 2));
    color.copy(ROCK_COOL).lerp(ROCK_WARM, 0.35 + noise * 0.5).offsetHSL(0, 0, (y - 8) * 0.008);
    for (let k = 0; k < 3; k++) colors.set([color.r, color.g, color.b], (i + k) * 3);
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  return g;
}

/** Collision for the whole mountain (part of the always-loaded core layer, 2A). */
export function MountainColliders() {
  return (
    <>
      <TrimeshCollider args={[MESH.positions, MESH.indices]} />
      <CuboidCollider args={[WALL.size[0] / 2, WALL.size[1] / 2, WALL.size[2] / 2]} position={WALL.center} />
      <ConvexHullCollider args={[PEAK_POINTS]} />
      {SHELF_TREES.map((t, i) => (
        <CylinderCollider key={`tree-${i}`} args={[t.size * 0.9, t.size * 0.22]} position={[t.position[0], t.position[1] + t.size * 0.9, t.position[2]]} />
      ))}
      {SHELF_ROCKS.map((r, i) => (
        <ConvexHullCollider key={i} args={[new Float32Array(r.vertices.flat())]} />
      ))}
    </>
  );
}

/**
 * Holds on routes you're not climbing, so the line up the rock is visible from below
 * (the bloc park's in their circuit colors).
 * One instanced draw call (12A); the route being climbed is drawn by the Climber instead.
 */
function StaticHolds({ except }: { except: string | null }) {
  const ref = useRef<InstancedMesh>(null);
  const total = useMemo(() => PITCHES.reduce((n, p) => n + p.route.holds.length, 0), []);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    const top = new Color(PALETTE.hobby);
    const hold = new Color(PALETTE.career);
    let i = 0;
    for (const p of PITCHES) {
      // The bloc park's problems wear their circuit color, jugs bigger (world/blocPark).
      const circuit = p.grade ? new Color(p.grade.color) : null;
      const jugs = new Set(p.jugs ?? []);
      p.route.holds.forEach((h, j) => {
        const [x, y, z] = p.surface.point(h.x, h.y, 0.12);
        const size = jugs.has(j) ? 1.7 : 1;
        const scale = p.id === except ? 0 : size; // hidden holds collapse instead of changing the count
        mesh.setMatrixAt(i, m.makeScale(scale, scale, scale).setPosition(x, y, z));
        mesh.setColorAt(i, circuit ?? (j === p.route.top ? top : hold));
        i++;
      });
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [except]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, total]}>
      <sphereGeometry args={[0.15, 6, 4]} />
      <meshStandardMaterial flatShading />
    </instancedMesh>
  );
}

export function MountainMesh() {
  const geometry = useMemo(paintedGeometry, []);
  const peakGeometry = useMemo(peakGeometryBuild, []);
  const rocksGeometry = useMemo(shelfRocksGeometry, []);
  const climbing = useGame((s) => pitchOf(s.mode));
  return (
    <group name="mountain">
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors flatShading />
      </mesh>
      <mesh geometry={rocksGeometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors flatShading />
      </mesh>
      <mesh geometry={peakGeometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors flatShading />
      </mesh>
      {/* Flag on the peak: the finale (D9) will live up here. */}
      <group position={[SUMMIT_PEAK.apex[0], SUMMIT_PEAK.apex[1] - 0.6, SUMMIT_PEAK.apex[2]]}>
        <mesh position={[0, 2.5, 0]}>
          <boxGeometry args={[0.2, 5, 0.2]} />
          <meshStandardMaterial color="#6B5344" />
        </mesh>
        <mesh position={[1.2, 4.2, 0]}>
          <boxGeometry args={[2.2, 1.3, 0.08]} />
          <meshStandardMaterial color={PALETTE.hobby} emissive={PALETTE.hobby} emissiveIntensity={0.3} />
        </mesh>
      </group>
      {/* The bouldering wall: an artificial panel bolted onto the cliff band. */}
      <mesh position={WALL.center} castShadow receiveShadow>
        <boxGeometry args={WALL.size} />
        <meshStandardMaterial color="#8C7B6B" flatShading />
      </mesh>
      <StaticHolds except={climbing} />
    </group>
  );
}
