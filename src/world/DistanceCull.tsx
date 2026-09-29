import { useRef, type ReactNode } from "react";
import type { ThreeElements } from "@react-three/fiber";
import { useFrame } from "@react-three/fiber";
import { Vector3, type Group } from "three";
import { bodies } from "../core/bodies";

const world = new Vector3();

/**
 * Hides its children beyond `radius` meters from the player (draw-call budget, 12A).
 * Used for sign boards and text, which are unreadable far away but cost a draw call
 * each. Cheap: one distance check per group per frame.
 */
export function DistanceCull({ radius, children, ...groupProps }: { radius: number; children: ReactNode } & ThreeElements["group"]) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    g.getWorldPosition(world);
    g.visible = Math.hypot(world.x - bodies.focus.x, world.z - bodies.focus.z) < radius;
  });
  return (
    <group ref={ref} {...groupProps}>
      {children}
    </group>
  );
}
