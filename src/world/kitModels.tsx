import { useLayoutEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { BufferGeometry, Float32BufferAttribute, Matrix4, Mesh as ThreeMesh, type BufferAttribute, type InstancedMesh, type Mesh, type Object3D } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { COMPOSITES, modelOffset, partAngle, scaleOf, type KitName, type ModelRef } from "./kits";

/** URL of a packed kit (scripts/assets.ts), under the site's base path. */
export const kitUrl = (kit: KitName) => `${import.meta.env.BASE_URL}models/${kit}.glb`;

/**
 * A model (or one of its parts) cloned from a packed kit: geometry and texture stay
 * shared, shadows on. Meshopt-decoded locally; Draco stays off (its decoder is a CDN fetch).
 * `drop`: child names to leave out (e.g. a car's wheels, drawn by the physics wheels).
 */
export function useKitObject(kit: KitName, name: string, drop: RegExp | null = null): Object3D | null {
  const gltf = useGLTF(kitUrl(kit), false, true);
  return useMemo(() => {
    const source = gltf.scene.getObjectByName(name);
    if (!source) return null;
    const clone = source.clone(true);
    if (drop) {
      const doomed: Object3D[] = [];
      clone.traverse((o) => o !== clone && drop.test(o.name) && doomed.push(o));
      for (const o of doomed) o.removeFromParent();
    }
    clone.traverse((o) => {
      if ((o as Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return clone;
  }, [gltf, name, drop]);
}

/** A building-sized kit model (or composite), scaled to meters, centered on its footprint, door to the road. */
export function KitModel({ model, height, front }: { model: ModelRef; height: number; front: 1 | -1 }) {
  const [ox, oy, oz] = modelOffset(model);
  return (
    <group rotation-y={front > 0 ? 0 : Math.PI}>
      <group position={[ox, -height / 2 + oy, oz]} scale={scaleOf(model)}>
        {COMPOSITES[model.name] ? <KitComposite name={model.name} /> : <KitPiece model={model} />}
      </group>
    </group>
  );
}

function KitPiece({ model }: { model: ModelRef }) {
  const object = useKitObject(model.kit, model.name);
  return object ? <primitive object={object} /> : null;
}

/**
 * A float copy of a geometry. The kits are meshopt-quantized: positions are normalized
 * 16-bit integers in -1..1, expanded by the node's scale. Baking a transform straight into
 * those would clip everything outside -1..1, so composites bake into plain floats.
 */
function floatCopy(source: BufferGeometry): BufferGeometry {
  const g = new BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes)) {
    const a = attr as BufferAttribute;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
    g.setAttribute(name, new Float32BufferAttribute(out, a.itemSize));
  }
  return g;
}

/**
 * A building assembled from a modular kit's pieces (kits.ts COMPOSITES), merged into ONE
 * mesh: the pieces share the kit's palette material, so the whole building is a single
 * draw call however many pieces it has.
 */
function KitComposite({ name }: { name: string }) {
  const { kit, parts } = COMPOSITES[name]!;
  const gltf = useGLTF(kitUrl(kit), false, true);
  const mesh = useMemo(() => {
    const geometries: BufferGeometry[] = [];
    let material: Mesh["material"] | null = null;
    const place = new Matrix4();
    for (const part of parts) {
      const source = gltf.scene.getObjectByName(part.name);
      if (!source) continue;
      source.updateMatrixWorld(true);
      const rootInverse = new Matrix4().copy(source.matrixWorld).invert();
      place.makeRotationY(partAngle(part.turn)).setPosition(...part.cell);
      source.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        material ??= m.material;
        const local = new Matrix4().multiplyMatrices(rootInverse, m.matrixWorld);
        const g = floatCopy(m.geometry.index ? m.geometry.toNonIndexed() : m.geometry);
        geometries.push(g.applyMatrix4(new Matrix4().multiplyMatrices(place, local)));
      });
    }
    const merged = geometries.length ? mergeGeometries(geometries) : null;
    if (!merged || !material) return null;
    const out = new ThreeMesh(merged, material);
    out.castShadow = true;
    out.receiveShadow = true;
    return out;
  }, [gltf, parts]);
  return mesh ? <primitive object={mesh} /> : null;
}

/**
 * Many copies of one kit model, instanced: one draw call per mesh (material) in the model,
 * however many copies (trees, rocks: 12A). `transforms` are world matrices, one per copy.
 */
export function KitInstances({ kit, name, transforms }: { kit: KitName; name: string; transforms: Matrix4[] }) {
  const object = useKitObject(kit, name);
  const parts = useMemo(() => {
    if (!object) return [];
    object.updateMatrixWorld(true);
    const rootInverse = new Matrix4().copy(object.matrixWorld).invert();
    const meshes: { mesh: Mesh; local: Matrix4 }[] = [];
    object.traverse((o) => {
      if ((o as Mesh).isMesh) meshes.push({ mesh: o as Mesh, local: new Matrix4().multiplyMatrices(rootInverse, o.matrixWorld) });
    });
    return meshes;
  }, [object]);
  return (
    <>
      {parts.map(({ mesh, local }, i) => (
        <InstancedPart key={i} mesh={mesh} local={local} transforms={transforms} />
      ))}
    </>
  );
}

function InstancedPart({ mesh, local, transforms }: { mesh: Mesh; local: Matrix4; transforms: Matrix4[] }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const instanced = ref.current;
    if (!instanced) return;
    const m = new Matrix4();
    transforms.forEach((t, i) => instanced.setMatrixAt(i, m.multiplyMatrices(t, local)));
    instanced.instanceMatrix.needsUpdate = true;
    instanced.computeBoundingSphere();
  }, [transforms, local]);
  return <instancedMesh ref={ref} args={[mesh.geometry, mesh.material, transforms.length]} castShadow receiveShadow />;
}
