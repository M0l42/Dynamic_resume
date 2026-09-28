import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Ecctrl, type EcctrlHandle } from "ecctrl";
import { Vector3 } from "three";
import { bodies } from "../core/bodies";
import { KEYS, TOUCH, isDown, joystick } from "../core/input";
import { useGame } from "../core/store";
import { resolveWalkerSpawn, resolveWalkerYaw } from "./anchors";

/** Turn speed for A/D (rad/s); running turns a little faster so it doesn't feel sluggish. */
const TURN_SPEED = 2.4;
const RUN_TURN_SPEED = 3.0;
const heading = new Vector3();

/**
 * Walking controller with tank controls (like the car): A/D turn the heading, W/S move
 * along it, and the camera follows behind. ecctrl's lockForward + useCustomForward make the
 * character face our heading instead of its movement direction, so walking backwards
 * doesn't spin the character around.
 * Mounted only in walk mode (and paused, not unmounted, during an exhibit).
 */
export function Walker({ active }: { active: boolean }) {
  const ref = useRef<EcctrlHandle>(null);
  // Resolve spawn + bearing once per mount: the anchor belongs to the transition that mounted us.
  const position = useMemo(() => {
    const anchor = useGame.getState().takeAnchor();
    bodies.walkYaw = resolveWalkerYaw(anchor, bodies.walkYaw);
    return resolveWalkerSpawn(anchor);
  }, []);

  useFrame((_, delta) => {
    const handle = ref.current;
    if (!handle) return;
    bodies.walker = handle;
    bodies.focus.copy(handle.currPos);

    if (!active) {
      handle.setMovement({});
      return;
    }
    const stick = joystick(TOUCH.move);
    const run = isDown(...KEYS.run);
    const turn = (isDown(...KEYS.left) ? 1 : 0) - (isDown(...KEYS.right) ? 1 : 0) - stick.x;
    bodies.walkYaw += turn * (run ? RUN_TURN_SPEED : TURN_SPEED) * delta;
    heading.set(-Math.sin(bodies.walkYaw), 0, -Math.cos(bodies.walkYaw));
    handle.setForwardDir(heading);

    const forward = isDown(...KEYS.forward) || stick.y > 0.25;
    const backward = isDown(...KEYS.backward) || stick.y < -0.25;
    handle.setMovement({ forward, backward, run, jump: isDown(...KEYS.jump) });
    if (forward || backward || turn !== 0) useGame.getState().markMoved();
  });

  return (
    <Ecctrl
      ref={ref}
      position={position}
      // The model faces its local +Z; heading 0 is -Z, hence the half turn.
      rotation={[0, bodies.walkYaw + Math.PI, 0]}
      lockForward
      useCustomForward
      maxWalkVel={3.2}
      maxRunVel={6.5}
      name="walker"
    >
      {/* Graybox avatar until the low-poly likeness (D15) exists. The dark visor marks "front". */}
      <mesh castShadow>
        <capsuleGeometry args={[0.3, 0.7, 4, 8]} />
        <meshStandardMaterial color="#C8743A" flatShading />
      </mesh>
      <mesh position={[0, 0.25, 0.28]} castShadow>
        <boxGeometry args={[0.3, 0.12, 0.08]} />
        <meshStandardMaterial color="#2B303A" />
      </mesh>
    </Ecctrl>
  );
}
