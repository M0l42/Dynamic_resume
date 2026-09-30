import { Suspense, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Float32BufferAttribute, Matrix4, Quaternion, Vector3, type BufferGeometry, type Group, type InstancedMesh } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { BOULDERS, boulderVertices } from "./boulders";
import { SHELF_TREES } from "./mountain";
import { PALETTE } from "./Environment";
import { PLAN } from "./plan";
import { KitInstances } from "./kitModels";
import { modelSize } from "./kits";
import type { Prop } from "./worldPlan";

/**
 * Decor: trees and rocks drawn with instancing (one draw call per mesh kind instead of
 * one per prop, which keeps the ~150 draw-call budget, 12A). Final art comes from the
 * nature kit; the code-built cones and blobs below remain as the loading fallback.
 * Collisions for props live in CoreColliders.
 */

function useInstances(props: Prop[], build: (p: Prop, m: Matrix4) => void) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    props.forEach((p, i) => {
      build(p, m);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [props, build]);
  return ref;
}

const q = new Quaternion();
const up = new Vector3(0, 1, 0);
const compose = (m: Matrix4, p: Prop, y: number, sx: number, sy: number) =>
  m.compose(new Vector3(p.position[0], p.position[1] + y, p.position[2]), q.setFromAxisAngle(up, p.yaw), new Vector3(sx, sy, sx));

function Trees({ trees }: { trees: Prop[] }) {
  const trunks = useInstances(trees, (p, m) => compose(m, p, p.size * 0.9, p.size * 0.35, p.size * 1.8));
  const crowns = useInstances(trees, (p, m) => compose(m, p, p.size * 2.9, p.size, p.size * 1.6));
  // Slight per-tree color variation so the forest doesn't read as copy-paste.
  const tints = useMemo(() => {
    const base = new Color(PALETTE.terrain);
    return trees.map((_, i) => base.clone().offsetHSL(((i * 37) % 11) / 300 - 0.015, 0.03, ((i * 53) % 9) / 150 - 0.03));
  }, [trees]);
  useLayoutEffect(() => {
    const mesh = crowns.current;
    if (!mesh) return;
    tints.forEach((c, i) => mesh.setColorAt(i, c));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [crowns, tints]);
  return (
    <>
      <instancedMesh ref={trunks} args={[undefined, undefined, trees.length]} castShadow>
        <cylinderGeometry args={[0.35, 0.5, 1, 6]} />
        <meshStandardMaterial color="#6B5344" flatShading />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, trees.length]} castShadow receiveShadow>
        <coneGeometry args={[1.6, 2.4, 7]} />
        <meshStandardMaterial color="#6E8F5E" flatShading />
      </instancedMesh>
    </>
  );
}

function Rocks({ rocks }: { rocks: Prop[] }) {
  const ref = useInstances(rocks, (p, m) => compose(m, p, p.size * 0.35, p.size, p.size * 0.7));
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, rocks.length]} castShadow receiveShadow>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color={PALETTE.rock} flatShading />
    </instancedMesh>
  );
}

// --- Final art (M2): Kenney nature-kit trees and stones, recolored to the world palette ---

/** Tree species, used in turn; `height` is the model's height in kit units (models.json). */
const TREE_KINDS = ["tree_pineRoundB", "tree_pineTallA", "tree_default", "tree_oak"] as const;
const STONE_KINDS = ["stone_largeA", "stone_tallA", "stone_largeC"] as const;

/** One world matrix per prop: at its spot, turned, scaled so the model reads at `size`. */
function propMatrices(props: Prop[], kind: string, fit: (p: Prop, size: [number, number, number]) => number): Matrix4[] {
  const [sx, sy, sz] = modelSize({ kit: "nature", name: kind }, 1);
  return props.map((p) =>
    new Matrix4().compose(
      new Vector3(p.position[0], p.position[1], p.position[2]),
      new Quaternion().setFromAxisAngle(up, p.yaw),
      new Vector3(1, 1, 1).multiplyScalar(fit(p, [sx, sy, sz])),
    ),
  );
}

/** Trees at their old silhouette (≈ 3.7 × size tall), so colliders and spacing still fit. */
function KitTrees({ trees }: { trees: Prop[] }) {
  const groups = useMemo(
    () =>
      TREE_KINDS.map((kind, k) => {
        const mine = trees.filter((_, i) => (i * 7 + 3) % TREE_KINDS.length === k);
        return { kind, transforms: propMatrices(mine, kind, (p, [, h]) => (p.size * 3.7) / h) };
      }),
    [trees],
  );
  return (
    <>
      {groups.map((g) => g.transforms.length > 0 && <KitInstances key={g.kind} kit="nature" name={g.kind} transforms={g.transforms} />)}
    </>
  );
}

/** Rocks about as wide as their old footprint (size × 1.6), half sunk into the ground. */
function KitRocks({ rocks }: { rocks: Prop[] }) {
  const groups = useMemo(
    () =>
      STONE_KINDS.map((kind, k) => {
        const mine = rocks.filter((_, i) => (i * 5 + 1) % STONE_KINDS.length === k);
        return { kind, transforms: propMatrices(mine, kind, (p, [w, , d]) => (p.size * 1.6) / Math.max(w, d)) };
      }),
    [rocks],
  );
  return (
    <>
      {groups.map((g) => g.transforms.length > 0 && <KitInstances key={g.kind} kit="nature" name={g.kind} transforms={g.transforms} />)}
    </>
  );
}


/** Paints a geometry one color (vertex colors), so everything merges into one mesh. */
function painted(g: BufferGeometry, color: Color): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute("uv");
  out.setAttribute("color", new Float32BufferAttribute(Array.from({ length: out.getAttribute("position").count }, () => [color.r, color.g, color.b]).flat(), 3));
  return out;
}

/**
 * Every boulder (the two practice ones, the bloc park's seven) in one mesh: two draw calls
 * with its shadow, whatever the count. Spawn and Marseille look this way (draw-call budget,
 * 12A). Their holds are the mountain's StaticHolds (one instanced mesh for every route).
 */
function BoulderField() {
  const geometry = useMemo(
    () => mergeGeometries(BOULDERS.map((b) => painted(new ConvexGeometry(boulderVertices(b).map((v) => new Vector3(...v))), new Color(b.grade ? "#8A7C74" : "#7A6A62")))),
    [],
  );
  return (
    <mesh name="boulders" geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors flatShading />
    </mesh>
  );
}

/** A secret: a slowly spinning crystal on a stone base, glowing faintly (D14: playful world). */
function SecretMarker({ position }: { position: [number, number, number] }) {
  const crystal = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = crystal.current;
    if (!g) return;
    g.rotation.y = clock.elapsedTime * 0.8;
    g.position.y = 1.5 + Math.sin(clock.elapsedTime * 1.6) * 0.12;
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.7, 0.9, 0.6, 7]} />
        <meshStandardMaterial color={PALETTE.rock} flatShading />
      </mesh>
      <group ref={crystal}>
        <mesh castShadow>
          <octahedronGeometry args={[0.45, 0]} />
          <meshStandardMaterial color="#B48BE0" emissive="#B48BE0" emissiveIntensity={0.7} flatShading />
        </mesh>
      </group>
    </group>
  );
}

export function Decor() {
  const trees = useMemo(() => [...PLAN.props.filter((p) => p.kind === "tree"), ...SHELF_TREES], []);
  const rocks = useMemo(() => PLAN.props.filter((p) => p.kind === "rock"), []);
  const secrets = useMemo(() => PLAN.exhibits.filter((e) => e.kind === "secret"), []);
  return (
    <>
      {/* The code-built trees and rocks stand in while the nature kit loads. */}
      <Suspense fallback={<><Trees trees={trees} /><Rocks rocks={rocks} /></>}>
        <KitTrees trees={trees} />
        <KitRocks rocks={rocks} />
      </Suspense>
      <BoulderField />
      {secrets.map((s) => (
        <SecretMarker key={s.id} position={s.position} />
      ))}
    </>
  );
}
