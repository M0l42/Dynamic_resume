import { useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { bodies } from "../core/bodies";

/**
 * Draws its children only while the camera's focus is within `radius` of `at` (on the
 * ground plane). For small, hidden set pieces (the secrets' toys): they cost draw calls
 * wherever they're in view, but nobody sees them from across the valley.
 */
export function NearOnly({ at, radius = 70, children }: { at: [number, number, number]; radius?: number; children: ReactNode }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    const g = group.current;
    if (g) g.visible = Math.hypot(bodies.focus.x - at[0], bodies.focus.z - at[2]) < radius;
  });
  return <group ref={group}>{children}</group>;
}
