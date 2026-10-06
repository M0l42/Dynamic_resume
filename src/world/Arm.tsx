import { useEffect, useMemo } from "react";
import { CylinderGeometry, MeshStandardMaterial, Quaternion, Vector3, type Object3D } from "three";
import { bodies } from "../core/bodies";

/** The avatar's sleeve color (world/Avatar): arms read as part of the body. */
export const AVATAR_COLOR = "#C8743A";
export const armMaterial = new MeshStandardMaterial({ color: AVATAR_COLOR, flatShading: true });
/** The avatar faces its local +Z; arms and props are laid out with -Z ahead: a half turn apart. */
const HALF_TURN = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);

/**
 * Puts a held prop's frame (arms, pistols, the gauntlet) exactly on the walker's body: its
 * real position and rotation, not the heading. The body only turns toward the heading over
 * time (and a tab switch can knock it round), so following the heading made the arms
 * swing round while the body didn't.
 */
export function followBody(o: Object3D): boolean {
  const w = bodies.walker;
  if (!w) return false;
  o.position.copy(w.currPos);
  o.quaternion.copy(w.currQuat).multiply(HALF_TURN);
  return true;
}

/** Shoulders and the pistols' grips (the avatar's frame: capsule center, -Z ahead). Shared so arms meet the grips. */
type Point = [number, number, number];
export const SHOULDERS: [Point, Point] = [[-0.33, 0.3, 0], [0.33, 0.3, 0]];
export const GRIPS: [Point, Point] = [[-0.45, -0.05, -0.2], [0.45, -0.05, -0.2]];

/** While mounted, something else draws this side's arm, so the avatar hides its own. */
export function useHeldArm(side: "left" | "right") {
  useEffect(() => {
    bodies.armsHeld[side]++;
    return () => {
      bodies.armsHeld[side]--;
    };
  }, [side]);
}

/**
 * An arm from a shoulder to a hand (the avatar's local frame: center of the capsule, -Z
 * ahead), for props the player holds, like the barrier fight's pistols.
 */
export function Arm({ from, to }: { from: [number, number, number]; to: [number, number, number] }) {
  useHeldArm(from[0] < 0 ? "left" : "right");
  const { geometry, position, quaternion } = useMemo(() => {
    const a = new Vector3(...from);
    const b = new Vector3(...to);
    const dir = b.clone().sub(a);
    const length = dir.length();
    return {
      geometry: new CylinderGeometry(0.07, 0.06, length, 6),
      position: a.clone().add(b).multiplyScalar(0.5),
      quaternion: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()),
    };
  }, [from, to]);
  return <mesh geometry={geometry} material={armMaterial} position={position} quaternion={quaternion} castShadow />;
}
