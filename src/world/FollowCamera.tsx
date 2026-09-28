import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { bodies } from "../core/bodies";
import { prefersReducedMotion } from "../core/input";
import { movementOf } from "../core/modeMachine";
import { useGame } from "../core/store";
import { WALL } from "./layout";

const desired = new Vector3();
const lookAt = new Vector3();
const smoothedLook = new Vector3();
const forward = new Vector3();

/** Chase-camera distances (m). Walking sits closer and a bit lower than driving. */
const WALK = { back: 7, up: 3.6, lookAhead: 2 };
const DRIVE = { back: 9, up: 4, lookAhead: 0 };

/**
 * Chase camera behind the walker's heading or the car's nose (both use tank controls,
 * so "forward" is always into the screen), and face-on while climbing.
 * Reduced motion snaps instead of easing (D12).
 */
export function FollowCamera() {
  const reduced = prefersReducedMotion();
  useFrame(({ camera }, delta) => {
    const movement = movementOf(useGame.getState().mode);
    const target = bodies.focus;

    if (movement === "climb") {
      desired.set(target.x, target.y + 0.5, WALL.faceZ + 8);
      lookAt.set(target.x, target.y + 1, target.z);
    } else {
      const rig = movement === "drive" ? DRIVE : WALK;
      if (movement === "drive" && bodies.car) forward.copy(bodies.car.bodyZAxis).setY(0).normalize();
      else forward.set(-Math.sin(bodies.walkYaw), 0, -Math.cos(bodies.walkYaw));
      desired.copy(target).addScaledVector(forward, -rig.back);
      desired.y += rig.up;
      lookAt.copy(target).addScaledVector(forward, rig.lookAhead);
      lookAt.y += 1;
    }

    const k = reduced ? 1 : 1 - Math.exp(-delta * 5);
    camera.position.lerp(desired, k);
    smoothedLook.lerp(lookAt, k);
    camera.lookAt(smoothedLook);
  });
  return null;
}
