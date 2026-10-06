import { useEffect } from "react";
import { Quaternion, Vector3, type Object3D } from "three";
import { bodies } from "../core/bodies";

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
 * Marks that a prop is drawn on the avatar's `from` shoulder side while mounted (held
 * pistols, the carried tray). The avatar's own arm is the real one and does the holding
 * (its clips), so this draws nothing; the prop's mesh stays where the hand is.
 */
export function Arm({ from }: { from: [number, number, number]; to?: [number, number, number] }) {
  useHeldArm(from[0] < 0 ? "left" : "right");
  return null;
}
