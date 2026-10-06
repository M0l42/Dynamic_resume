import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MeshStandardMaterial, type Mesh, type Object3D } from "three";
import { bodies } from "../core/bodies";
import { useGame } from "../core/store";

/**
 * A walk-in hall's shell (the gym, the burger joint): step inside (on foot) and its roof
 * lifts away and its walls turn see-through, so the camera, which stays outside, can see you.
 * Give the refs to the roof and wall meshes, and the material to the walls.
 */
export function useHallShell(center: [number, number, number] | undefined, yaw: number, width: number, depth: number) {
  const wallMesh = useRef<Mesh>(null);
  const roofMesh = useRef<Object3D>(null);
  const was = useRef(false);
  const wallMaterial = useMemo(() => new MeshStandardMaterial({ vertexColors: true, flatShading: true }), []);
  useFrame(() => {
    if (!center || useGame.getState().mode.kind !== "walk") return;
    const p = bodies.walker?.currPos;
    if (!p) return;
    const [dx, dz] = [p.x - center[0], p.z - center[2]];
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const [x, z] = [dx * c - dz * s, dx * s + dz * c];
    const inside = Math.abs(x) < width / 2 && z > -depth / 2 - 0.5 && z < depth / 2;
    if (inside === was.current) return;
    was.current = inside;
    if (roofMesh.current) roofMesh.current.visible = !inside;
    wallMaterial.transparent = inside;
    wallMaterial.opacity = inside ? 0.3 : 1;
    wallMaterial.depthWrite = !inside;
    wallMaterial.needsUpdate = true;
    if (wallMesh.current) wallMesh.current.castShadow = !inside;
  });
  return { wallMesh, roofMesh, wallMaterial };
}
