import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, Color, Float32BufferAttribute, MeshStandardMaterial, type BufferGeometry, type Group } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bodies } from "../core/bodies";
import { AVATAR_COLOR } from "./Arm";
import { initialPose, stepPose } from "./avatarPose";

/**
 * The player's low-poly body, rigged by hand: a hip pivot with two legs, an upper body
 * (torso, head, two arms hinged at the shoulders). Each rigid part is one merged
 * vertex-colored mesh, so the whole avatar is six draw calls. The frame matches the old
 * capsule (center at the origin, feet at -0.65, front toward local +Z), so the held props
 * in Arm.tsx still line up. The look is constants here; the animation is world/avatarPose.ts.
 */
const SKIN = "#E0AC82";
const HAIR = "#2A1D16";
const TROUSERS = "#2B303A";
const SHOES = "#E8E4DC";
const EYES = "#1B1B20";

/** Pivots, in the avatar's frame. */
const HIP_Y = -0.08;
const LEG_X = 0.12;
const SHOULDER = { x: 0.33, y: 0.3 };
const NECK_Y = 0.36;

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string): BufferGeometry => {
  const g = new BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
  const c = new Color(color);
  const n = g.getAttribute("position").count;
  g.setAttribute("color", new Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
};
const merge = (parts: BufferGeometry[]) => mergeGeometries(parts)!;

// Built once at module load, shared by every avatar (there is one).
const headGeometry = merge([
  box(0.3, 0.3, 0.28, 0, 0.15, 0, SKIN),
  box(0.32, 0.09, 0.3, 0, 0.31, -0.005, HAIR), // the cap of hair
  box(0.32, 0.2, 0.08, 0, 0.19, -0.12, HAIR), // down the back of the head
  box(0.04, 0.05, 0.02, -0.07, 0.17, 0.141, EYES),
  box(0.04, 0.05, 0.02, 0.07, 0.17, 0.141, EYES),
]);
// The torso spans the hip pivot to the neck (0.44 tall), in the upper body's frame.
const torsoGeometry = merge([box(0.46, 0.44, 0.26, 0, 0.22, 0, AVATAR_COLOR)]);
// Arms hang from the shoulder pivot: a sleeve, then the hand.
const armGeometry = merge([box(0.12, 0.3, 0.13, 0, -0.15, 0, AVATAR_COLOR), box(0.1, 0.12, 0.1, 0, -0.36, 0, SKIN)]);
// Legs hang from the hip pivot: trousers, then a shoe pushed a little forward.
const legGeometry = merge([box(0.17, 0.42, 0.18, 0, -0.21, 0, TROUSERS), box(0.18, 0.15, 0.27, 0, -0.495, 0.04, SHOES)]);
const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true });

export function Avatar() {
  const root = useRef<Group>(null);
  const upper = useRef<Group>(null);
  const torso = useRef<Group>(null);
  const head = useRef<Group>(null);
  const legL = useRef<Group>(null);
  const legR = useRef<Group>(null);
  const armL = useRef<Group>(null);
  const armR = useRef<Group>(null);
  const state = useMemo(initialPose, []);

  useFrame(({ clock }, delta) => {
    const w = bodies.walker;
    if (!w || !root.current) return;
    const v = w.body.linvel();
    const yaw = bodies.walkYaw;
    // Speed along the heading, so backing up (the body doesn't turn) reads as backing up.
    const forward = v.x * -Math.sin(yaw) + v.z * -Math.cos(yaw);
    const pose = stepPose(state, { forward, vy: v.y }, Math.min(delta, 0.1), clock.elapsedTime);
    root.current.position.y = pose.bob;
    legL.current!.rotation.x = pose.legL;
    legR.current!.rotation.x = pose.legR;
    armL.current!.rotation.x = pose.armL;
    armR.current!.rotation.x = pose.armR;
    armL.current!.visible = bodies.armsHeld.left === 0;
    armR.current!.visible = bodies.armsHeld.right === 0;
    upper.current!.rotation.x = pose.lean;
    torso.current!.scale.set(1 + pose.breath, 1 + pose.breath, 1 + pose.breath);
    head.current!.rotation.x = pose.head;
  });

  return (
    <group ref={root}>
      <group ref={legL} position={[-LEG_X, HIP_Y, 0]}>
        <mesh geometry={legGeometry} material={material} castShadow />
      </group>
      <group ref={legR} position={[LEG_X, HIP_Y, 0]}>
        <mesh geometry={legGeometry} material={material} castShadow />
      </group>
      <group ref={upper} position={[0, HIP_Y, 0]}>
        <group ref={torso}>
          <mesh geometry={torsoGeometry} material={material} castShadow />
        </group>
        <group ref={head} position={[0, NECK_Y - HIP_Y, 0]}>
          <mesh geometry={headGeometry} material={material} castShadow />
        </group>
        <group ref={armL} position={[-SHOULDER.x, SHOULDER.y - HIP_Y, 0]}>
          <mesh geometry={armGeometry} material={material} castShadow />
        </group>
        <group ref={armR} position={[SHOULDER.x, SHOULDER.y - HIP_Y, 0]}>
          <mesh geometry={armGeometry} material={material} castShadow />
        </group>
      </group>
    </group>
  );
}
