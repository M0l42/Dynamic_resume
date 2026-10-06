import { useEffect } from "react";
import { Quaternion, Vector3, type Object3D } from "three";
import { bodies } from "../core/bodies";

/** The avatar faces its local +Z; props are laid out with -Z ahead: a half turn apart. */
const HALF_TURN = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);

/**
 * Puts a held prop's frame (pistols, the gauntlet, the tray) exactly on the walker's body: its
 * real position and rotation, not the heading. The body only turns toward the heading over
 * time (and a tab switch can knock it round), so following the heading made props
 * swing round while the body didn't.
 */
export function followBody(o: Object3D): boolean {
  const w = bodies.walker;
  if (!w) return false;
  o.position.copy(w.currPos);
  o.quaternion.copy(w.currQuat).multiply(HALF_TURN);
  return true;
}

/** The world position of the avatar's hand or shoulder bone; false while the avatar isn't there. */
export function jointPosition(joint: "hand" | "shoulder", side: "left" | "right", out: Vector3): boolean {
  const bone = bodies.rig?.[joint][side];
  if (!bone) return false;
  bone.updateWorldMatrix(true, false);
  out.setFromMatrixPosition(bone.matrixWorld);
  return true;
}

const grip = new Vector3();
const shift = new Vector3();

/**
 * Holds a prop in the avatar's hand: the prop's frame follows the body (-Z ahead) and its
 * origin sits at the hand plus `offset` (in that frame). With no avatar it stays on the body.
 */
export function holdInHand(o: Object3D, side: "left" | "right", offset: [number, number, number] = [0, 0, 0]): boolean {
  if (!followBody(o)) return false;
  if (jointPosition("hand", side, grip)) o.position.copy(grip).add(shift.set(...offset).applyQuaternion(o.quaternion));
  return true;
}

/** While mounted, points a side's arm along `dir` (props' frame, -Z ahead); null leaves it alone. */
export function useArmAim(side: "left" | "right", dir: [number, number, number] | null) {
  useEffect(() => {
    if (!dir) return;
    bodies.armAim[side] = new Vector3(...dir).normalize();
    return () => {
      bodies.armAim[side] = null;
    };
  }, [side, dir]);
}
