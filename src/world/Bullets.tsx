import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type InstancedMesh } from "three";

/** The pistols' bullet, as in the barrier fight: a small glowing ball. */
export const bulletMaterial = new MeshStandardMaterial({ color: "#FFE9A0", emissive: new Color("#FFC940"), emissiveIntensity: 1.4 });
export const BULLET_RADIUS = 0.09;
/** Shots leave about where the pistols are held (m above the feet). */
export const BULLET_Y = 1.05;

const hidden = new Matrix4().makeScale(0, 0, 0);
const m = new Matrix4();
const at = new Vector3();
const q = new Quaternion();
const one = new Vector3(1, 1, 1);

/**
 * Up to `max` bullets in flight, drawn as one instanced mesh. `each` is called every frame
 * with a setter: call it once per bullet with its world position.
 */
export function Bullets({ max = 32, each }: { max?: number; each: (put: (x: number, y: number, z: number) => void) => void }) {
  const mesh = useRef<InstancedMesh>(null);
  useFrame(() => {
    const im = mesh.current;
    if (!im) return;
    let n = 0;
    each((x, y, z) => {
      if (n < max) im.setMatrixAt(n++, m.compose(at.set(x, y, z), q.identity(), one));
    });
    for (let i = n; i < max; i++) im.setMatrixAt(i, hidden);
    im.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, bulletMaterial, max]} frustumCulled={false}>
      <sphereGeometry args={[BULLET_RADIUS, 6, 4]} />
    </instancedMesh>
  );
}
