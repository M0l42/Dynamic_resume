import { Matrix4, Quaternion, Vector3 } from "three";
import type { Hold } from "../games/climb/logic";
import { tuckBody } from "../games/climb/tuck";
import type { ClimbSurface } from "../world/climbing";
import type { AvatarPose } from "../world/avatarPose";

/**
 * The avatar's pose on the rock (used by controllers/Climber): hands on the two holds it has, the
 * feet on whichever of the route's other holds is nearest where they'd hang (a hold is a hold:
 * hands and feet use the same ones), else the ground, else pushed flat against the wall, and a body
 * that hangs from all that the way a climber does. The hands come first: the shoulders are put where both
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
/** Longer legs too, for the same reason (the holds are a long step apart). */
const LEG_STRETCH = 1.25;
const LEG = 0.64 * LEG_STRETCH;
/** The body hangs this far (horizontally) off the rock at the shoulders, before reaching for holds. */
const CLEARANCE = 0.3;
/** How much of the torso's tilt the hips take (the spine bends the rest). */
const HIPS_FOLLOW = 0.4;
/** The shoulders hang this far (world m) out from under the hands: straight arms, a little off vertical. */
const SHOULDER_OUT = 0.15;
/** How far the head and hips must stay outside the rock. */
const HEAD_GAP = 0.05;
const HIPS_GAP = 0;
/** How far in front of a hold a foot rests on it, how far it smears off the rock, and how far it stands from the rock on the ground. */
const HOLD_FOOT_OUT = 0.1;
const SMEAR_OUT = 0.04;
const GROUND_OUT = 0.35;
/** A foot with no hold pushes against the wall this far (world m) below the hands: the left a little higher than the right. */
const SMEAR_BELOW = { left: 1.4, right: 1.65 } as const;
/** A hold further than this from where a foot would hang is not used: the foot is pushed against the wall instead. */
const HOLD_MAX = 0.55;
/** Feet further apart than this across the wall (world m) is a split: the one that is further from where it would hang is pushed against the wall instead. */
const FEET_APART = 1.0;
/** Tilts to try, from upright to lying along the face. */
const TILTS = [0.15, 0.35, 0.55, 0.75];

const UP = new Vector3(0, 1, 0);
const a = new Vector3();
const b = new Vector3();
const c = new Vector3();

/** The height of whatever is solid straight below a point (the ground, a ledge, the foot of a slab), or null. */
export type GroundAt = (x: number, y: number, z: number) => number | null;

/** How far a level ray from (x, y, z) along (dx, dz) travels before it meets rock, or null: the rock as it really is (the collider is the very mesh you see). */
export type RockRay = (x: number, y: number, z: number, dx: number, dz: number, max: number) => number | null;

export type ClimbPose = {
  pose: AvatarPose;
  update: (delta: number, holdA: Hold, holdB: Hold, surface: ClimbSurface, floor: number, rockRay: RockRay, holds: readonly Vector3[], heldA: number, heldB: number) => void;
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
  const hipsE = new Vector3();
  const handA = new Vector3();
  const handB = new Vector3();
  const foot = { left: new Vector3(), right: new Vector3() };
  /** The hold each foot is on (an index into the route's holds; -1: the ground; -3: none). */
  const onHold = { left: -3, right: -3 };
  let ready = false;
  let ground = -Infinity;
  const ANKLE = 0.062 * CLIMB_SCALE;
  const size = CLIMB_SCALE;

  function update(delta: number, holdA: Hold, holdB: Hold, surface: ClimbSurface, floor: number, rockRay: RockRay, holds: readonly Vector3[], heldA: number, heldB: number) {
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
    const first = !ready;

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
    const frame = surface.frame(cx, shoulderY);
    const faceUp = new Vector3(...frame.up);
    const faceOut = new Vector3(...frame.out);
    // How the wall leans: positive over the climber's head (an overhang), negative away from it (a slab). Radians from vertical.
    const lean = Math.atan2(faceUp.dot(outH), faceUp.y);
    /** How far a point is outside the rock (a level ray in from outside meets it): negative: inside it. Far from any: large. */
    const gap = (p: Vector3) => {
      const d = rockRay(p.x + outH.x * 3, p.y, p.z + outH.z * 3, -outH.x, -outH.z, 6);
      return d === null ? 10 : d - 3;
    };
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
    // Where each foot would like to be, from this first estimate of the body: on a hold in reach and near enough, else the
    // ground, else (decided below, once the body has moved) flat on the wall or hanging.
    const pelvis0 = b.copy(S).addScaledVector(up, -TORSO * size).clone();
    const forward0 = outH.clone().negate().addScaledVector(up, -outH.clone().negate().dot(up)).normalize();
    const left1 = new Vector3().crossVectors(up, forward0);
    const reachable = (hip: Vector3, p: Vector3, pelvisY: number) => hip.distanceTo(p) <= LEG * size * 0.95 && p.y <= pelvisY - 0.2 * size;
    const groundSpot = (side: 1 | -1) => new Vector3(...surface.point(cx, ground, 0)).addScaledVector(outH, GROUND_OUT).addScaledVector(left0, side * 0.2 * size);
    const taken = new Set<number>([heldA, heldB]);
    const choice = { left: -3, right: -3 };
    for (const [side, sign] of [["left", 1], ["right", -1]] as const) {
      const hip = new Vector3().copy(pelvis0).addScaledVector(left1, sign * 0.1 * size);
      const ideal = new Vector3().copy(pelvis0).addScaledVector(up, -0.7 * size).addScaledVector(left1, sign * 0.2 * size).addScaledVector(forward0, 0.1 * size);
      let best = -3;
      let bestScore = Infinity;
      for (let i = 0; i < holds.length; i++) {
        if (taken.has(i) || !reachable(hip, holds[i]!, pelvis0.y)) continue;
        // Keeping the hold it's already on: a little bonus, so a foot doesn't hop between two near ones.
        const score = holds[i]!.distanceTo(ideal) - (i === onHold[side] ? 0.25 * size : 0);
        if (score < bestScore) {
          best = i;
          bestScore = score;
        }
      }
      if (bestScore > HOLD_MAX * size) best = -3;
      if (best === -3 && Number.isFinite(ground) && reachable(hip, groundSpot(sign), pelvis0.y)) best = -1;
      choice[side] = best;
      onHold[side] = best;
      if (best >= 0) taken.add(best);
    }
    // No splits: two feet on holds that are further apart than a stride, the one further from its natural place lets go (it pushes on the wall).
    if (choice.left >= 0 && choice.right >= 0) {
      const apart = holds[choice.left]!.distanceTo(holds[choice.right]!);
      if (apart > FEET_APART * size) {
        const worse = holds[choice.left]!.distanceTo(pelvis0) > holds[choice.right]!.distanceTo(pelvis0) ? "left" : "right";
        choice[worse] = -3;
        onHold[worse] = -3;
      }
    }
    const towardLeft = Math.sign(a.set(...frame.right).dot(left0)) || 1;
    /** A spot on the wall (by the surface's maths) moved onto the rock as it really is, and out a hair: where a flat foot rests. */
    const onTheRock = (spot: Vector3) => {
      const d = rockRay(spot.x + outH.x * 2, spot.y, spot.z + outH.z * 2, -outH.x, -outH.z, 4);
      return d === null ? spot.addScaledVector(outH, SMEAR_OUT) : new Vector3(spot.x + outH.x * (2 - d + SMEAR_OUT), spot.y, spot.z + outH.z * (2 - d + SMEAR_OUT));
    };
    /** A spot moved out of the rock if it is in it (a hold that sits sunk in a facet): onto the rock's surface and out a hair. */
    const outsideRock = (spot: Vector3) => {
      const d = rockRay(spot.x + outH.x * 2, spot.y, spot.z + outH.z * 2, -outH.x, -outH.z, 4);
      if (d === null || 2 - d < 0) return spot; // no rock in the way, or it is behind the spot already
      return new Vector3(spot.x + outH.x * (2 - d + SMEAR_OUT), spot.y, spot.z + outH.z * (2 - d + SMEAR_OUT));
    };
    /** Where a foot is: on its hold, on the ground, or pushed against the wall below the hands. */
    const spotOf = (side: "left" | "right", sign: 1 | -1) => {
      if (choice[side] === -1) return groundSpot(sign);
      if (choice[side] >= 0) return outsideRock(new Vector3().copy(holds[choice[side]]!).addScaledVector(outH, HOLD_FOOT_OUT));
      return onTheRock(new Vector3(...surface.point(cx + towardLeft * sign * 0.2 * size, Math.max(handsY - SMEAR_BELOW[side], ground), 0)));
    };

    // The tuck: with a foot (or two) on holds, the hips sit out from the wall, knees bent, arms straight; the closer the
    // feet are to the hands, the further out. Worked out in the vertical plane through the climber.
    const O = new Vector3(...surface.point(cx, handsY, 0));
    // The plane's axes: on a vertical or overhanging face, world up and the horizontal out from the wall (the body hangs).
    // On a slab (the rock recedes upward) the wall's own frame: along the face and out of it, because straight down from a
    // hand is inside the rock there; the body is placed against the face, not against gravity.
    const slab = Math.min(1, Math.max(0, -lean / 0.35));
    const axisUp = new Vector3().copy(UP).lerp(faceUp, slab).normalize();
    const axisOut = new Vector3().copy(outH).lerp(faceOut, slab);
    axisOut.addScaledVector(axisUp, -axisOut.dot(axisUp)).normalize();
    const plane = (p: Vector3) => {
      const d = p.clone().sub(O);
      return { y: d.dot(axisUp), o: d.dot(axisOut) };
    };
    const unplane = (y: number, o: number) => new Vector3().copy(O).addScaledVector(axisUp, y).addScaledVector(axisOut, o);
    let shoulderGoal = S.clone();
    let hipsGoal = pelvis0.clone();
    let upGoal = up.clone();
    let tucked = false;
    {
      const spots = (["left", "right"] as const).map((side) => spotOf(side, side === "left" ? 1 : -1));
      const meanFoot = spots.reduce((m, p) => m.add(p), new Vector3()).multiplyScalar(1 / spots.length);
      const sole = plane(meanFoot);
      const palms = plane(a.copy(handLeft).add(handRight).multiplyScalar(0.5));
      const half = handLeft.distanceTo(handRight) / 2;
      const lateral = Math.abs(half - joint);
      const reachToPalm = ARM * size * 0.95;
      const tuck = tuckBody({
        feet: { y: sole.y + ANKLE, o: sole.o },
        hands: palms,
        torso: TORSO * size,
        legMax: LEG * size * 0.97,
        legBent: lean > 0.15 ? 0.92 : lean < -0.15 ? 0.88 : 0.8,
        arms: Math.sqrt(Math.max(0.04, reachToPalm * reachToPalm - lateral * lateral)),
        shoulderOut: SHOULDER_OUT,
      });
      if (tuck) {
        tucked = true;
        shoulderGoal = unplane(tuck.shoulders.y, tuck.shoulders.o);
        hipsGoal = unplane(tuck.hips.y, tuck.hips.o);
        // Never into the rock: if it recedes under the hips (a slab) or bulges over the head, the whole body comes out.
        const deficit = Math.max(HIPS_GAP - gap(hipsGoal), HEAD_GAP - gap(b.copy(shoulderGoal).addScaledVector(shoulderGoal.clone().sub(hipsGoal).normalize(), 0.3 * size)), 0);
        if (deficit > 0) {
          const push = Math.min(deficit, 0.5);
          shoulderGoal.addScaledVector(outH, push);
          hipsGoal.addScaledVector(outH, push);
        }
        // Both hands first, whatever the tuck says: if either arm is out of reach, the body (shoulders and hips together) moves.
        for (let i = 0; i < 4; i++) {
          for (const [hand, sign] of [[handLeft, 1], [handRight, -1]] as const) {
            const j = a.copy(shoulderGoal).addScaledVector(left0, sign * joint);
            const d = b.copy(j).sub(hand);
            const len = d.length();
            if (len > R) {
              const fix = d.multiplyScalar(-(len - R) / len);
              shoulderGoal.add(fix);
              hipsGoal.add(fix);
            }
          }
        }
        // The head and hips still in the rock after that (a bulge hangs over a hold): rock beats reach, in part: the body
        // comes out most of the way and the arms may fall a little short of a hold.
        const still = Math.max(HIPS_GAP - gap(hipsGoal), HEAD_GAP - gap(b.copy(shoulderGoal).addScaledVector(shoulderGoal.clone().sub(hipsGoal).normalize(), 0.3 * size)), 0);
        if (still > 0) {
          const push = Math.min(still * 0.8, 0.4);
          shoulderGoal.addScaledVector(outH, push);
          hipsGoal.addScaledVector(outH, push);
        }
        upGoal = shoulderGoal.clone().sub(hipsGoal).normalize();
      }
    }
    shoulder.lerp(shoulderGoal, first ? 1 : k);
    hipsE.lerp(hipsGoal, first ? 1 : k);
    ready = true;
    const bodyUp = shoulder.clone().sub(hipsE);
    if (bodyUp.lengthSq() > 1e-6) up.copy(bodyUp.normalize());
    else up.copy(upGoal);

    // The body's frame is the hips' (and legs'): they tilt only part of the way with the torso; the spine (it curves, see
    // the avatar's smooth torso) takes the rest, from the hips to the chest.
    const torsoUp = up.clone();
    const rootUp = torsoUp.clone().lerp(UP, 1 - HIPS_FOLLOW).normalize();
    const forward = outH.clone().negate();
    forward.addScaledVector(rootUp, -forward.dot(rootUp)).normalize();
    const left = new Vector3().crossVectors(rootUp, forward);
    pose.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(left, rootUp, forward));
    // Positive: the chest leans toward the wall (forward) from the hips.
    pose.lean = Math.atan2(torsoUp.dot(forward), torsoUp.dot(rootUp));
    const pelvis = pose.pelvis!.copy(hipsE);
    pose.origin.copy(pelvis).addScaledVector(rootUp, -PELVIS * size);
    up.copy(rootUp);
    hands.left.copy(handLeft);
    hands.right.copy(handRight);

    // The feet: on what they chose (a hold, the ground, or the wall below the hands). Only if the tuck couldn't be worked out
    // (out of every reach) are they placed from the body instead: flat on the wall under the hips, or hanging a little behind.
    const targets = {} as Record<"left" | "right", Vector3>;
    for (const [side, sign] of [["left", 1], ["right", -1]] as const) {
      const hip = new Vector3().copy(pelvis).addScaledVector(left, sign * 0.1 * size);
      targets[side] = (() => {
        if (tucked || choice[side] !== -3) return spotOf(side, sign);
        const ideal = new Vector3().copy(pelvis).addScaledVector(up, -0.7 * size).addScaledVector(left, sign * 0.2 * size);
        const spot = onTheRock(new Vector3(...surface.point(cx + towardLeft * sign * 0.2 * size, Math.max(ideal.y, ground), 0)));
        return reachable(hip, spot, pelvis.y) ? spot : new Vector3().copy(hip).addScaledVector(up, -LEG * size * 0.9).addScaledVector(forward, -0.08 * size);
      })();
    }
    // Never crossed: the left foot stays on the left of the right one (the legs crossed over in an impossible X otherwise).
    if (targets.left.clone().sub(targets.right).dot(left) < 0.05 * size) {
      const swap = targets.left;
      targets.left = targets.right;
      targets.right = swap;
    }
    for (const side of ["left", "right"] as const) {
      foot[side].lerp(targets[side], first ? 1 : Math.min(1, k * 1.4));
      feet[side].copy(foot[side]);
    }

    // Knees bend toward the wall (a knee bends forward; with the hips out it is clear of the rock). Where that knee would
    // be in the rock (a slab recedes under the hips), it bends out of the rock instead.
    const kneeOut = (side: "left" | "right", sign: 1 | -1) => {
      const mid = new Vector3().addVectors(pelvis, foot[side]).multiplyScalar(0.5);
      const toward = new Vector3().addScaledVector(left, sign * 0.7).addScaledVector(faceOut, -0.35).normalize();
      return gap(mid.addScaledVector(toward, 0.22 * size)) >= 0.02 ? -0.35 : 0.9;
    };
    // Elbows out and back; knees out to the sides and a little toward the wall (a knee bends forward; the hips are out, so it is clear of the rock).
    poles.handLeft.set(0, 0, 0).addScaledVector(left, 0.5).addScaledVector(forward, -0.6).addScaledVector(UP, -0.8);
    poles.handRight.set(0, 0, 0).addScaledVector(left, -0.5).addScaledVector(forward, -0.6).addScaledVector(UP, -0.8);
    poles.footLeft.set(0, 0, 0).addScaledVector(faceOut, kneeOut("left", 1)).addScaledVector(left, 0.7).addScaledVector(UP, 0.1);
    poles.footRight.set(0, 0, 0).addScaledVector(faceOut, kneeOut("right", -1)).addScaledVector(left, -0.7).addScaledVector(UP, 0.1);
  }

  return { pose, update };
}
