import { Matrix4, Quaternion, Vector3 } from "three";
import type { Hold } from "../games/climb/logic";
import type { ClimbSurface } from "../world/climbing";
import type { AvatarPose } from "../world/avatarPose";

/**
 * The avatar's pose on the rock (used by controllers/Climber): hands on the two holds it
 * has, the body hanging from them the way a climber does (upright under gravity, only a little
 * tilted with the face, never lying along a slab), clear of the rock and the ground, the feet on
 * the rock where they can reach it and dangling where they can't. Eased, so a grab reaches.
 */

/** Holds sit on the rock; feet smear on it. */
export const HOLD_OUT = 0.12;
const FOOT_OUT = 0.08;
/**
 * The climber is drawn this much larger than the walker: the routes space their holds for a taller
 * climber (a hand a body-length above the other), further than the walker's arms reach.
 */
export const CLIMB_SCALE = 1.45;
/** The avatar's measurements (world m at the walker's size, times CLIMB_SCALE): arm reach from the shoulder, shoulders over the pelvis, pelvis over the soles, leg length. */
const ARM = 0.4;
const TORSO = 0.365;
const PELVIS = 0.68;
const LEG = 0.64;
/** How much of the face's tilt the body takes (0: always upright). */
const TILT = 0.5;
/** The body's back stays at least this far (horizontally) from the rock. */
const CLEARANCE = 0.3;

const UP = new Vector3(0, 1, 0);
const spot = new Vector3();
const a = new Vector3();
const b = new Vector3();

/** The height of whatever is solid straight below a point (the ground, a ledge, the foot of a slab), or null. */
export type GroundAt = (x: number, y: number, z: number) => number | null;

export function climbPose(): { pose: AvatarPose; update: (delta: number, holdA: Hold, holdB: Hold, surface: ClimbSurface, groundAt: GroundAt) => void; reset: () => void } {
  const pose: AvatarPose = {
    origin: new Vector3(),
    quaternion: new Quaternion(),
    pelvis: new Vector3(),
    hands: { left: new Vector3(), right: new Vector3() },
    feet: { left: new Vector3(), right: new Vector3() },
    poles: { handLeft: new Vector3(), handRight: new Vector3(), footLeft: new Vector3(), footRight: new Vector3() },
    scale: CLIMB_SCALE,
  };
  const hands = pose.hands as { left: Vector3; right: Vector3 };
  const feet = pose.feet as { left: Vector3; right: Vector3 };
  const poles = pose.poles as { handLeft: Vector3; handRight: Vector3; footLeft: Vector3; footRight: Vector3 };
  // What eases: the shoulders' point and each hand's (the rest follows from them).
  const shoulder = new Vector3();
  const handA = new Vector3();
  const handB = new Vector3();
  let ready = false;
  let ground = -Infinity;
  const size = CLIMB_SCALE;

  function update(delta: number, holdA: Hold, holdB: Hold, surface: ClimbSurface, groundAt: GroundAt) {
    const k = ready ? 1 - Math.exp(-Math.min(delta, 0.1) * 14) : 1;
    const cx = (holdA.x + holdB.x) / 2;
    // What's solid under the climber: a point just off the rock at the hands' height, looking straight down.
    const handsY = Math.max(holdA.y, holdB.y);
    const lookOut = new Vector3(...surface.frame(cx, handsY).out);
    lookOut.y = 0;
    if (lookOut.lengthSq() < 1e-6) lookOut.set(0, 0, 1);
    const probe = new Vector3(...surface.point(cx, handsY, 0)).addScaledVector(lookOut.normalize(), 0.5);
    const found = groundAt(probe.x, probe.y, probe.z);
    ground = found === null ? -Infinity : ready && Number.isFinite(ground) ? ground + (found - ground) * k : found;
    const groundY = ground;
    ready = true;
    // The shoulders hang an arm under the higher hand, but never so low the feet would be under the ground.
    const shoulderY = Math.max(Math.max(holdA.y, holdB.y) - ARM * size * 0.8, groundY + (TORSO + PELVIS) * size);

    const frame = surface.frame(cx, shoulderY);
    const face = new Vector3(...frame.out);
    const outH = new Vector3(face.x, 0, face.z);
    if (outH.lengthSq() < 1e-6) outH.set(0, 0, 1);
    outH.normalize();
    // Upright, tilted part of the way with the face (so a slab is climbed leaning into it); facing the rock.
    const up = new Vector3(...frame.up).lerp(UP, 1 - TILT).normalize();
    const forward = outH.clone().negate();
    forward.addScaledVector(up, -forward.dot(up)).normalize();
    const left = new Vector3().crossVectors(up, forward);
    pose.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(left, up, forward));

    // Keep the head, shoulders and pelvis clear of the rock: wherever it bulges out toward any of them
    // (an overhang above, the slab's foot below) the whole body hangs further out.
    const base = new Vector3(...surface.point(cx, shoulderY, 0));
    let shift = 0;
    for (const along of [0.3 * size, 0, -TORSO * size]) {
      const p = a.copy(base).addScaledVector(up, along);
      const rock = b.set(...surface.point(cx, p.y, 0));
      shift = Math.max(shift, CLEARANCE - p.sub(rock).dot(outH));
    }
    base.addScaledVector(outH, Math.max(CLEARANCE * 0, shift));
    shoulder.lerp(base, k);

    const pelvis = pose.pelvis!.copy(shoulder).addScaledVector(up, -TORSO * size);
    pose.origin.copy(pelvis).addScaledVector(up, -PELVIS * size);

    // Which hold is the left hand's: the one on the body's left.
    handA.lerp(spot.set(...surface.point(holdA.x, holdA.y, HOLD_OUT)), k);
    handB.lerp(spot.set(...surface.point(holdB.x, holdB.y, HOLD_OUT)), k);
    const aIsLeft = a.copy(handA).sub(shoulder).dot(left) >= b.copy(handB).sub(shoulder).dot(left);
    hands.left.copy(aIsLeft ? handA : handB);
    hands.right.copy(aIsLeft ? handB : handA);

    // Feet: on the rock, one a step higher, where the legs reach it and it's above the ground; else hanging.
    const towardLeft = Math.sign(a.set(...frame.right).dot(left)) || 1;
    for (const [side, sign, drop] of [["left", 1, 0.55], ["right", -1, 0.8]] as const) {
      const target = feet[side];
      const wanted = a.set(...surface.point(cx + towardLeft * sign * 0.2 * size, pelvis.y - drop * size, FOOT_OUT));
      wanted.y = Math.max(wanted.y, groundY);
      const hip = b.copy(pelvis).addScaledVector(left, sign * 0.1 * size);
      if (hip.distanceTo(wanted) > LEG * size * 0.95) {
        // Out of reach (an overhang): let the leg hang, a little behind the body.
        target.copy(hip).addScaledVector(up, -LEG * size * 0.9).addScaledVector(forward, -0.08 * size);
        target.y = Math.max(target.y, groundY);
      } else target.copy(wanted);
    }

    // Elbows out and back; knees toward the rock and a little out.
    poles.handLeft.set(0, 0, 0).addScaledVector(left, 0.5).addScaledVector(forward, -0.6).addScaledVector(UP, -0.8);
    poles.handRight.set(0, 0, 0).addScaledVector(left, -0.5).addScaledVector(forward, -0.6).addScaledVector(UP, -0.8);
    poles.footLeft.set(0, 0, 0).addScaledVector(forward, 0.8).addScaledVector(left, 0.3);
    poles.footRight.set(0, 0, 0).addScaledVector(forward, 0.8).addScaledVector(left, -0.3);
  }

  return { pose, update, reset: () => (ready = false) };
}
