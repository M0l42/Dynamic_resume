import { Quaternion, Vector3, type Object3D } from "three";
import { solveTwoBone, type V3 } from "./ik";

/**
 * Everything that lets code pose the avatar after its animation has played: turning a bone so
 * its line to a child points somewhere, leaning the spine, and reaching a hand or foot to a
 * target (two-bone IK). Used for held props' aim (world/Avatar) and for poses (AvatarPose).
 */

/** One limb's bones (root of the chain, the middle joint, the tip). */
export type Limb = { upper: Object3D; lower: Object3D; tip: Object3D };

/** What an avatar pose asks for; see AvatarPose. Arms and legs are by side. */
export type Side = "left" | "right";

/** The mitten's centre sits this far beyond the wrist bone (world m, at the avatar's size): hands are aimed so the palm, not the wrist, lands on the target. */
export const HAND_REACH = 0.05;
/** The ankle bone sits this high above the sole (world m): foot targets are where the sole goes. */
export const ANKLE_HEIGHT = 0.062;

const a = new Vector3();
const b = new Vector3();
const current = new Vector3();
const wanted = new Vector3();
const turn = new Quaternion();
const worldQ = new Quaternion();
const parentQ = new Quaternion();
const axisQ = new Quaternion();

/**
 * What the animation left each bone as, before anything here changed it. A frozen clip's bones aren't
 * rewritten by the mixer (it only writes values that changed), so a change made here would stay and a
 * relative one (a spine lean) would pile up frame after frame. Everything here saves a bone's pose the first
 * time it touches it in a frame, and restoreBones() puts them back before the mixer runs the next one.
 */
const original = new Map<Object3D, { q: Quaternion; p: Vector3; s: Vector3 }>();
export function remember(bone: Object3D) {
  if (!original.has(bone)) original.set(bone, { q: bone.quaternion.clone(), p: bone.position.clone(), s: bone.scale.clone() });
}
export function restoreBones() {
  for (const [bone, o] of original) {
    bone.quaternion.copy(o.q);
    bone.position.copy(o.p);
    bone.scale.copy(o.s);
  }
  original.clear();
}

/** Sets a bone's world rotation (converted to its local one) and refreshes the chain below it. */
function setWorldQuaternion(bone: Object3D, q: Quaternion) {
  remember(bone);
  bone.parent!.getWorldQuaternion(parentQ);
  bone.quaternion.copy(parentQ.invert().multiply(q));
  bone.updateMatrixWorld(true);
}

/**
 * Turns `bone` so the line from it to `child` points `weight` of the way from where the
 * animation left it toward `aim` (world space), then refreshes the chain below it.
 */
export function steerBone(bone: Object3D, child: Object3D, aim: Vector3, weight: number) {
  bone.updateWorldMatrix(true, false);
  child.updateWorldMatrix(true, false);
  a.setFromMatrixPosition(bone.matrixWorld);
  b.setFromMatrixPosition(child.matrixWorld);
  current.subVectors(b, a).normalize();
  wanted.copy(current).lerp(aim, weight).normalize();
  turn.setFromUnitVectors(current, wanted);
  bone.getWorldQuaternion(worldQ).premultiply(turn);
  setWorldQuaternion(bone, worldQ);
}

/** Rotates a bone (and so everything below it) by `angle` about a world axis. */
export function rotateBone(bone: Object3D, axis: Vector3, angle: number) {
  bone.updateWorldMatrix(true, false);
  bone.getWorldQuaternion(worldQ).premultiply(axisQ.setFromAxisAngle(axis, angle));
  setWorldQuaternion(bone, worldQ);
}

const root = new Vector3();
const mid = new Vector3();
const tip = new Vector3();
const aim = new Vector3();

/**
 * Reaches a limb's tip toward `target` (world), its middle joint bending toward `pole` (a
 * world direction); `weight` blends from the animation's pose (0) to the full reach (1).
 */
export function reach(limb: Limb, target: Vector3, pole: Vector3, weight: number) {
  limb.upper.updateWorldMatrix(true, false);
  limb.lower.updateWorldMatrix(true, false);
  limb.tip.updateWorldMatrix(true, false);
  root.setFromMatrixPosition(limb.upper.matrixWorld);
  mid.setFromMatrixPosition(limb.lower.matrixWorld);
  tip.setFromMatrixPosition(limb.tip.matrixWorld);
  const l1 = root.distanceTo(mid);
  const l2 = mid.distanceTo(tip);
  const solved = solveTwoBone(root.toArray() as V3, l1, l2, target.toArray() as V3, pole.toArray() as V3);
  steerBone(limb.upper, limb.lower, aim.set(solved.mid[0] - root.x, solved.mid[1] - root.y, solved.mid[2] - root.z).normalize(), weight);
  // The middle joint is where the upper bone really ended up now; the lower bone points from there to the tip.
  limb.lower.updateWorldMatrix(true, false);
  mid.setFromMatrixPosition(limb.lower.matrixWorld);
  steerBone(limb.lower, limb.tip, aim.set(solved.tip[0] - mid.x, solved.tip[1] - mid.y, solved.tip[2] - mid.z).normalize(), weight);
}

/** Which local axis of `child` points along its parent bone's length: the direction from the parent to the child, in the parent's own frame. */
export function lengthAxis(child: Object3D): 0 | 1 | 2 {
  const p = child.position;
  const m = Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
  return Math.abs(p.x) === m ? 0 : Math.abs(p.y) === m ? 1 : 2;
}

/** Stretches a bone (and the part of the body bound to it) along its length by `factor`; the bones below it move out with it. */
export function stretchBone(bone: Object3D, axis: 0 | 1 | 2, factor: number, thicken = 0) {
  remember(bone);
  // A long limb that were only longer would be a rod: it thickens a little too (`thicken`: the share of the stretch).
  const across = 1 + (factor - 1) * thicken;
  bone.scale.set(across, across, across);
  bone.scale.setComponent(axis, factor);
  bone.updateMatrixWorld(true);
}
