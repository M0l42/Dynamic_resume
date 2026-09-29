import { Vector3 } from "three";
import { parsePitchAnchor, type Anchor } from "../core/modeMachine";
import { bodies } from "../core/bodies";
import type { ResumePoint } from "../core/resumePoint";
import { SPAWN } from "../world/layout";
import { pitchById } from "../world/pitches";

const tmp = new Vector3();

/**
 * Yaw (0 = facing -Z) the walker should face after arriving at an anchor.
 * Pure: safe to call during render (a suspended render may run it more than once).
 */
export function resolveWalkerYaw(anchor: Anchor | null, current: number, resume: ResumePoint | null): number {
  if (!anchor && resume) return resume.yaw;
  if (anchor === "car.exitSide") {
    // Keep the car's bearing so the camera doesn't swing when you step out.
    const fwd = bodies.car?.bodyZAxis;
    return fwd ? Math.atan2(-fwd.x, -fwd.z) : current;
  }
  // Every pitch faces south: at its base you face the rock, at its top you face the next
  // pitch up (both north, heading 0).
  if (parsePitchAnchor(anchor)) return 0;
  return current;
}

/**
 * World position for the body about to mount (D19). Pure: safe to call during render.
 * With no anchor (first mount of the session), a saved resume point wins over spawn.
 */
export function resolveWalkerSpawn(anchor: Anchor | null, resume: ResumePoint | null): [number, number, number] {
  if (anchor === null) return resume?.position ?? SPAWN;
  if (anchor === "car.exitSide") {
    const car = bodies.car;
    if (!car) return SPAWN;
    // Step out on the car's left side, 2.5 m from its center, slightly above ground.
    tmp.copy(car.currPos).addScaledVector(car.bodyXAxis, 2.5);
    return [tmp.x, tmp.y + 0.8, tmp.z];
  }
  const pitchAnchor = parsePitchAnchor(anchor);
  const pitch = pitchAnchor && pitchById.get(pitchAnchor.pitch);
  if (pitch && pitchAnchor) return pitchAnchor.end === "base" ? pitch.base : pitch.top;
  return SPAWN; // car.seat, or an unknown pitch
}
