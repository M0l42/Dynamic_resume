import { Vector3 } from "three";
import type { Anchor } from "../core/modeMachine";
import { bodies } from "../core/bodies";
import { SPAWN, WALL } from "../world/layout";

const tmp = new Vector3();

/** Yaw (0 = facing -Z) that the walker should face after arriving at an anchor. */
export function resolveWalkerYaw(anchor: Anchor | null, current: number): number {
  switch (anchor) {
    case "car.exitSide": {
      // Keep the car's bearing so the camera doesn't swing when you step out.
      const fwd = bodies.car?.bodyZAxis;
      return fwd ? Math.atan2(-fwd.x, -fwd.z) : current;
    }
    case "wall.base":
    case "wall.top":
      return 0; // facing the wall / away from where you climbed up
    default:
      return current;
  }
}

/** Resolves an anchor name to a world position for the body about to mount (D19). */
export function resolveWalkerSpawn(anchor: Anchor | null): [number, number, number] {
  switch (anchor) {
    case "car.exitSide": {
      const car = bodies.car;
      if (!car) return SPAWN;
      // Step out on the car's left side, 2.5 m from its center, slightly above ground.
      tmp.copy(car.currPos).addScaledVector(car.bodyXAxis, 2.5);
      return [tmp.x, tmp.y + 0.8, tmp.z];
    }
    case "wall.base":
      return WALL.base;
    case "wall.top":
      return WALL.top;
    case "car.seat":
    case null:
      return SPAWN;
  }
}
