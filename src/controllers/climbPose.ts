import { Matrix4, Quaternion, Vector3 } from "three";
import type { Hold } from "../games/climb/logic";
import type { ClimbSurface } from "../world/climbing";
import type { AvatarPose } from "../world/avatarPose";

/**
 * The avatar's pose on the rock (used by controllers/Climber): hands on the two holds it has, the
 * feet on the foothold chips (or the ground) where the legs reach them, and a body that hangs
 * from all that the way a climber does. The hands come first: the shoulders are put where both
 * arms reach their holds. The body then stays upright and only tilts with the face as far as it
 * must to keep its head and hips out of the rock. Eased, so a grab reaches.
 */

/** Holds sit on the rock. */
export const HOLD_OUT = 0.12;
/**
 * The climber is drawn this much larger than the walker: the routes space their holds for a taller
 * climber (a hand a body-length above the other), further than the walker's arms reach.
 */
export const CLIMB_SCALE = 1.45;
/** The avatar's measurements (world m at the walker's size, times CLIMB_SCALE): the arm's reach from a shoulder joint to the palm, a joint's distance from the body's middle, shoulders over the pelvis, pelvis over the soles, leg length. */
/** The climber's arms are drawn this much longer: a person's arm span is about their height, and the routes' holds are spaced for that (up to ~2 m apart). */
const ARM_STRETCH = 1.4;
const ARM = 0.4 * ARM_STRETCH;
const SHOULDER_HALF = 0.152;
const TORSO = 0.365;
const PELVIS = 0.68;
/** Longer legs too, for the same reason (the chips are a long step apart). */
const LEG_STRETCH = 1.25;
const LEG = 0.64 * LEG_STRETCH;
/** The body hangs this far (horizontally) off the rock at the shoulders, before reaching for holds. */
const CLEARANCE = 0.3;
/** How far the head and hips must stay outside the rock. */
const HEAD_GAP = 0.05;
const HIPS_GAP = 0;
/** How far the feet stand off the rock on a chip, and from it on the ground. */
const FOOT_OUT = 0.08;
const GROUND_OUT = 0.35;
/** Tilts to try, from upright to lying along the face. */
const TILTS = [0.15, 0.35, 0.55, 0.75];

const UP = new Vector3(0, 1, 0);
const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const rock = new Vector3();

/** The height of whatever is solid straight below a point (the ground, a ledge, the foot of a slab), or null. */
export type GroundAt = (x: number, y: number, z: number) => number | null;

export type ClimbPose = {
  pose: AvatarPose;
  update: (delta: number, holdA: Hold, holdB: Hold, surface: ClimbSurface, floor: number, chips: readonly Vector3[]) => void;
};

export function climbPose(): ClimbPose {
  const pose: AvatarPose = {
    origin: new Vector3(),
    quaternion: new Quaternion(),
    pelvis: new Vector3(),
    hands: { left: new Vector3(), right: new Vector3() },
    feet: { left: new Vector3(), right: new Vector3() },
    poles: { handLeft: new Vector3(), handRight: new Vector3(), footLeft: new Vector3(), footRight: new Vector3() },
    scale: CLIMB_SCALE,
    armLength: ARM_STRETCH,
    legLength: LEG_STRETCH,
  };
  const hands = pose.hands as { left: Vector3; right: Vector3 };
  const feet = pose.feet as { left: Vector3; right: Vector3 };
  const poles = pose.poles as { handLeft: Vector3; handRight: Vector3; footLeft: Vector3; footRight: Vector3 };
  // What eases: the hands, the shoulders' point, the feet and the ground.
  const shoulder = new Vector3();
  const handA = new Vector3();
  const handB = new Vector3();
  const foot = { left: new Vector3(), right: new Vector3() };
  /** The chip each foot is on (an index into `chips`; -1: the ground; -2: none, hanging). */
  const onChip = { left: -2, right: -2 };
  let ready = false;
  let ground = -Infinity;
  const size = CLIMB_SCALE;

  function update(delta: number, holdA: Hold, holdB: Hold, surface: ClimbSurface, floor: number, chips: readonly Vector3[]) {
    const k = ready ? 1 - Math.exp(-Math.min(delta, 0.1) * 14) : 1;
    const cx = (holdA.x + holdB.x) / 2;
    const handsY = Math.max(holdA.y, holdB.y);

    // The face's own outward direction, flattened: "away from the rock", level.
    const outOf = (y: number) => {
      const o = new Vector3(...surface.frame(cx, y).out);
      o.y = 0;
      return o.lengthSq() < 1e-6 ? o.set(0, 0, 1) : o.normalize();
    };
    const outH = outOf(handsY);

    // The ground the route starts from: the one floor there is (rock ledges below a climber high on the mountain are not one).
    ground = floor;
    ready = true;

    // Hands: on the holds.
    handA.lerp(c.set(...surface.point(holdA.x, holdA.y, HOLD_OUT)), k);
    handB.lerp(c.set(...surface.point(holdB.x, holdB.y, HOLD_OUT)), k);

    // The shoulders: an arm under the higher hand and off the rock, never so low the feet would be under the ground...
    const shoulderY = Math.max(handsY - ARM * size * 0.8, ground + (TORSO + PELVIS) * size);
    const base = new Vector3(...surface.point(cx, shoulderY, 0));
    const left0 = new Vector3().crossVectors(UP, outH.clone().negate()).normalize(); // facing the rock: the body's left
    const S = base.clone().addScaledVector(outH, CLEARANCE);
    // ...then wherever both arms reach their holds: the hands come first, so a hold that's far makes the body come to it.
    const aIsLeft = a.copy(handA).sub(S).dot(left0) >= b.copy(handB).sub(S).dot(left0);
    const handLeft = aIsLeft ? handA : handB;
    const handRight = aIsLeft ? handB : handA;
    const R = ARM * size * 0.97;
    const joint = SHOULDER_HALF * size;
    for (let i = 0; i < 4; i++) {
      for (const [hand, sign] of [[handLeft, 1], [handRight, -1]] as const) {
        const j = a.copy(S).addScaledVector(left0, sign * joint);
        const d = b.copy(j).sub(hand);
        const len = d.length();
        if (len > R) S.addScaledVector(d, -(len - R) / len);
      }
    }
    // The body's tilt: upright, leaning into the face only as far as the hips need to stay out of the rock (a slab recedes
    // under you: lean into it). An overhang is the other way: the rock juts over the head, so the body hangs clear of it
    // instead (never tilted along the roof, which would lay it flat).
    const faceUp = new Vector3(...surface.frame(cx, shoulderY).up);
    /** How far a point is outside the rock (horizontally, at its own height); negative: inside it. */
    const gap = (p: Vector3) => p.clone().sub(rock.set(...surface.point(cx, p.y, 0))).dot(outH);
    const up = new Vector3();
    let chosen = TILTS[TILTS.length - 1]!;
    for (const tilt of TILTS) {
      up.copy(UP).lerp(faceUp, tilt).normalize();
      if (gap(b.copy(S).addScaledVector(up, -TORSO * size)) >= HIPS_GAP) {
        chosen = tilt;
        break;
      }
    }
    up.copy(UP).lerp(faceUp, chosen).normalize();
    // The head: if the rock bulges over it, come out (the hands, being first, may pull the shoulders back in).
    const headDeficit = HEAD_GAP - gap(b.copy(S).addScaledVector(up, 0.3 * size));
    if (headDeficit > 0) {
      S.addScaledVector(outH, Math.min(headDeficit, 0.4));
      for (let i = 0; i < 3; i++) {
        for (const [hand, sign] of [[handLeft, 1], [handRight, -1]] as const) {
          const j = a.copy(S).addScaledVector(left0, sign * joint);
          const d = b.copy(j).sub(hand);
          const len = d.length();
          if (len > R) S.addScaledVector(d, -(len - R) / len);
        }
      }
    }
    shoulder.lerp(S, k);

    const forward = outH.clone().negate();
    forward.addScaledVector(up, -forward.dot(up)).normalize();
    const left = new Vector3().crossVectors(up, forward);
    pose.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(left, up, forward));
    const pelvis = pose.pelvis!.copy(shoulder).addScaledVector(up, -TORSO * size);
    pose.origin.copy(pelvis).addScaledVector(up, -PELVIS * size);
    hands.left.copy(handLeft);
    hands.right.copy(handRight);

    // Feet: each on the chip it's on while that's still in reach, else the best one in reach (ground included), else hanging.
    const reachable = (hip: Vector3, p: Vector3) => hip.distanceTo(p) <= LEG * size * 0.95 && p.y <= pelvis.y - 0.2 * size;
    const groundSpot = (side: 1 | -1) => new Vector3(...surface.point(cx, ground, 0)).addScaledVector(outH, GROUND_OUT).addScaledVector(left, side * 0.2 * size);
    const taken = new Set<number>();
    for (const [side, sign] of [["left", 1], ["right", -1]] as const) {
      const hip = new Vector3().copy(pelvis).addScaledVector(left, sign * 0.1 * size);
      const ideal = new Vector3().copy(pelvis).addScaledVector(up, -0.8 * size).addScaledVector(left, sign * 0.2 * size).addScaledVector(forward, 0.1 * size);
      const spotOf = (i: number) => (i === -1 ? groundSpot(sign) : chips[i]!);
      const usable = (i: number) => (i === -1 ? Number.isFinite(ground) && reachable(hip, groundSpot(sign)) : i >= 0 && !taken.has(i) && reachable(hip, chips[i]!));
      const score = (i: number) => spotOf(i).distanceTo(ideal) - (i === onChip[side] ? 0.25 * size : 0);
      let best = -2;
      let bestScore = Infinity;
      for (let i = -1; i < chips.length; i++) {
        if (!usable(i)) continue;
        const s = score(i);
        if (s < bestScore) {
          best = i;
          bestScore = s;
        }
      }
      onChip[side] = best;
      if (best >= 0) taken.add(best);
      const target =
        best === -2
          ? // Nothing in reach: the leg hangs under the hip, a little behind.
            new Vector3().copy(hip).addScaledVector(up, -LEG * size * 0.9).addScaledVector(forward, -0.08 * size)
          : best === -1
            ? groundSpot(sign)
            : new Vector3().copy(chips[best]!).addScaledVector(outH, FOOT_OUT);
      foot[side].lerp(target, ready ? Math.min(1, k * 1.4) : 1);
      feet[side].copy(foot[side]);
    }

    // Elbows out and back; knees out to the sides and away from the rock (a frog stance), never into it.
    poles.handLeft.set(0, 0, 0).addScaledVector(left, 0.5).addScaledVector(forward, -0.6).addScaledVector(UP, -0.8);
    poles.handRight.set(0, 0, 0).addScaledVector(left, -0.5).addScaledVector(forward, -0.6).addScaledVector(UP, -0.8);
    poles.footLeft.set(0, 0, 0).addScaledVector(forward, -0.3).addScaledVector(left, 0.8).addScaledVector(UP, 0.2);
    poles.footRight.set(0, 0, 0).addScaledVector(forward, -0.3).addScaledVector(left, -0.8).addScaledVector(UP, 0.2);
  }

  return { pose, update };
}
