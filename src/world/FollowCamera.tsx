import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { bodies } from "../core/bodies";
import { feel } from "../core/impact";
import { prefersReducedMotion } from "../core/input";
import { movementOf, pitchOf } from "../core/modeMachine";
import { useGame } from "../core/store";
import { pitchById } from "./pitches";

const desired = new Vector3();
const lookAt = new Vector3();
const smoothedLook = new Vector3();
const forward = new Vector3();

/** Chase-camera distances (m). Walking sits closer and a bit lower than driving. */
export const WALK = { back: 7, up: 3.6, lookAhead: 2, lookY: 1, side: 0 };
/** The climbing camera: how far out from the rock and to the side it sits (m, at full distance); test hooks move it for profile views. */
export const CLIMB_VIEW = { out: 9, right: 6 };
const DRIVE = { back: 9, up: 4, lookAhead: 0, lookY: 1, side: 0 };

/**
 * Chase camera behind the walker's heading or the car's nose (both use tank controls,
 * so "forward" is always into the screen), and face-on while climbing.
 * Reduced motion snaps instead of easing (D12).
 */
export function FollowCamera() {
  const reduced = prefersReducedMotion();
  useFrame(({ camera }, delta) => {
    const mode = useGame.getState().mode;
    const movement = movementOf(mode);
    const target = bodies.focus;
    const pitch = pitchById.get(pitchOf(mode) ?? "");

    if (movement === "climb" && pitch) {
      // Three-quarter view from below and to the side: face-on, an overhang is just a dark
      // wall; from the side you see the rock leaning out over the climber.
      const { out, right } = pitch.surface.frame(bodies.climbAt.x, bodies.climbAt.y);
      const [ox, , oz] = out;
      const len = Math.hypot(ox, oz) || 1;
      const [rx, , rz] = right;
      // Short problems (the practice boulders) get a closer camera, so trees don't get in
      // between; and it never dips under the ground at the start of a climb.
      const dist = pitch.top[1] - pitch.base[1] < 5 ? 0.6 : 1;
      desired.set(
        target.x + (ox / len) * CLIMB_VIEW.out * dist + rx * CLIMB_VIEW.right * dist,
        Math.max(target.y - 1.5, 1.6),
        target.z + (oz / len) * CLIMB_VIEW.out * dist + rz * CLIMB_VIEW.right * dist,
      );
      lookAt.set(target.x, target.y + 1.2, target.z);
    } else {
      const rig = movement === "drive" ? DRIVE : WALK;
      if (movement === "drive" && bodies.car) forward.copy(bodies.car.bodyZAxis).setY(0).normalize();
      else forward.set(-Math.sin(bodies.walkYaw), 0, -Math.cos(bodies.walkYaw));
      desired.copy(target).addScaledVector(forward, -rig.back);
      // A sideways offset (test cameras: a profile view); the chase camera has none.
      if (rig.side) desired.x += forward.z * rig.side, desired.z -= forward.x * rig.side;
      desired.y += rig.up;
      lookAt.copy(target).addScaledVector(forward, rig.lookAhead);
      lookAt.y += rig.lookY ?? 1;
      // Locked on in a fight (the walker faces the opponent): frame both, the camera a little
      // higher and further back so the opponent stays in view as they close in.
      const fight = movement === "walk" ? bodies.fight : null;
      if (fight) {
        desired.addScaledVector(forward, -1.5);
        desired.y += 0.8;
        lookAt.copy(target).lerp(fight.target, 0.4);
        lookAt.y = target.y + 1;
      }
    }

    const k = reduced ? 1 : 1 - Math.exp(-delta * 5);
    camera.position.lerp(desired, k);
    smoothedLook.lerp(lookAt, k);
    // A hit's shake (core/impact.ts): a jolt of the camera that dies away.
    if (feel.shake > 0.002) {
      const s = feel.shake;
      camera.position.x += (Math.random() - 0.5) * 2 * s;
      camera.position.y += (Math.random() - 0.5) * 2 * s;
      camera.position.z += (Math.random() - 0.5) * 2 * s;
      feel.shake *= Math.exp(-delta * 14);
    } else feel.shake = 0;
    camera.lookAt(smoothedLook);
  });
  return null;
}
