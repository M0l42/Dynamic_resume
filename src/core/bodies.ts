import { Vector3 } from "three";
import type { EcctrlHandle } from "ecctrl";
import type { EcctrlVehicleHandle } from "ecctrl/vehicle";

/**
 * Per-frame shared state that must NOT go through React (it changes every frame).
 * Controllers write here; the camera, proximity checks and the test hook read it.
 */
export const bodies = {
  /** Where the camera looks: the walker, the car, or the climber, depending on mode. */
  focus: new Vector3(),
  /** Center of the area the sun's shadow map covers (follows focus; E2E checks it). */
  shadowCenter: new Vector3(),
  /**
   * Walking heading (yaw, radians; 0 = facing -Z, into the screen at spawn). A/D turn it,
   * W/S move along it, and the camera sits behind it, like the car (tank controls).
   * Kept across walker remounts so stepping out of the car keeps your bearing.
   */
  walkYaw: 0,
  walker: null as EcctrlHandle | null,
  car: null as EcctrlVehicleHandle | null,
  /** Set by the climber while mounted: moves toward a direction (keyboard) or grabs a hold (tap). */
  climb: null as null | { move: (dir: { x: number; y: number }) => void },
  /** Draw calls of the previous frame (E2E budget check). */
  drawCalls: 0,
  /** Set to ask the car to re-park itself on its next frame (R key, guard rails). */
  carResetRequested: false,
};
