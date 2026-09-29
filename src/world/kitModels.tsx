import { useLayoutEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { Matrix4, type InstancedMesh, type Mesh, type Object3D } from "three";
import { KIT_SCALE, modelOffset, type KitName, type ModelRef } from "./kits";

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

/** A building-sized kit model, scaled to meters, centered on its footprint, door to the road. */
export function KitModel({ model, height, front }: { model: ModelRef; height: number; front: 1 | -1 }) {
  const object = useKitObject(model.kit, model.name);
  const [ox, oy, oz] = modelOffset(model);
  if (!object) return null;
  return (
    <group rotation-y={front > 0 ? 0 : Math.PI}>
      <group position={[ox, -height / 2 + oy, oz]} scale={KIT_SCALE}>
        <primitive object={object} />
      </group>
    </group>
  );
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
