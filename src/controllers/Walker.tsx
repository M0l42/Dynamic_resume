import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Ecctrl, type EcctrlHandle } from "ecctrl";
import { useRapier } from "@react-three/rapier";
import { Vector3 } from "three";
import { bodies } from "../core/bodies";
import { KEYS, TOUCH, isDown, joystick, pressCount } from "../core/input";
import { useGame } from "../core/store";
import { Avatar } from "../world/Avatar";
import { Parkour } from "./parkour";
import { resolveWalkerSpawn, resolveWalkerYaw } from "./anchors";

/** Turn speed for A/D (rad/s); running turns a little faster so it doesn't feel sluggish. */
const TURN_SPEED = 2.6;
const RUN_TURN_SPEED = 3.2;
/** m/s. Tuned up after playtesting: 3.2 felt like wading through a world this size. */
const WALK_SPEED = 5.5;
const RUN_SPEED = 9;
/**
 * During the marathon, run speed is a stride rhythm: each Shift tap adds a burst that decays,
 * so holding Shift is plain running (slower than Sonic) and only keeping up the taps
 * (about 4 a second) reaches SPRINT_SPEED. Quantized to a few steps so ecctrl re-renders rarely.
 */
const SPRINT_SPEED = 11;
const TAP_BOOST = 0.2;
const BOOST_DECAY = 0.8;
const BOOST_STEPS = 6;
/**
 * ecctrl's setMovement() only overwrites the keys it's given, so "stop" must be spelled
 * out in full. setMovement({}) left `forward` held and the character kept walking while
 * a panel was open.
 */
const IDLE = { forward: false, backward: false, leftward: false, rightward: false, run: false, jump: false, joystick: { x: 0, y: 0 } };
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
  const racing = useGame((s) => s.marathon?.phase === "running");
  // Vaults, ledge climbs and wall jumps, anywhere (see ./parkour).
  const { world, rapier } = useRapier();
  const parkour = useMemo(() => new Parkour(world, rapier), [world, rapier]);
  const jumpsSeen = useRef(pressCount(...KEYS.jump));
  /** This walker's own physics handle, so unmounting can take back what it registered. */
  const mine = useRef<EcctrlHandle | null>(null);
  const boost = useRef(0);
  const [runVel, setRunVel] = useState(RUN_SPEED);
  useEffect(() => {
    if (!racing) {
      boost.current = 0;
      setRunVel(RUN_SPEED);
      return;
    }
    const tap = (e: KeyboardEvent) => {
      if (!e.repeat && (KEYS.run as readonly string[]).includes(e.code)) boost.current = Math.min(1, boost.current + TAP_BOOST);
    };
    window.addEventListener("keydown", tap);
    return () => window.removeEventListener("keydown", tap);
  }, [racing]);
  // Resolve spawn + bearing without consuming anything: if the world is still loading
  // (e.g. sign fonts), React suspends and re-runs this render, and a consumed anchor or
  // resume point would be gone the second time (the walker would reappear at spawn).
  const [spawn] = useState(() => {
    const anchor = useGame.getState().pendingAnchor;
    const resume = anchor ? null : bodies.pendingResume;
    return {
      resume,
      position: resolveWalkerSpawn(anchor, resume),
      yaw: resolveWalkerYaw(anchor, bodies.walkYaw, resume),
    };
  });

  // Once unmounted its physics body is gone: anything still holding the handle (the avatar, a frame
  // before the next walker registers) would call into a freed body and crash the physics engine.
  useEffect(
    () => () => {
      if (bodies.walker === mine.current) bodies.walker = null;
      parkour.release(null);
    },
    [parkour],
  );

  // Consume once actually mounted.
  useEffect(() => {
    useGame.getState().takeAnchor();
    bodies.walkYaw = spawn.yaw;
    if (spawn.resume) {
      bodies.pendingResume = null;
      if (spawn.resume.exhibit) useGame.getState().dispatch({ type: "OPEN_EXHIBIT", id: spawn.resume.exhibit });
    }
  }, [spawn]);

  useFrame((_, delta) => {
    const handle = ref.current;
    if (!handle) return;
    bodies.walker = mine.current = handle;
    // A pose can hold the avatar somewhere else (a lift, a hang): the camera looks there, and the body stays put.
    const pose = bodies.pose;
    bodies.focus.copy(pose?.focus ?? handle.currPos);

    // The marathon's 3-2-1: stand on the line until "go".
    const onTheLine = useGame.getState().marathon?.phase === "countdown";
    if (!active || onTheLine || pose?.lock) {
      if (parkour.busy) parkour.release(handle);
      // Reading a panel: stand still. Idle input alone isn't enough on devices with long
      // frame hitches (the controller's springs integrate a huge step and the body creeps),
      // so horizontal velocity is held at zero; gravity still applies.
      handle.setMovement(IDLE);
      const v = handle.body.linvel();
      if (v.x !== 0 || v.z !== 0) handle.body.setLinvel({ x: 0, y: v.y, z: 0 }, true);
      return;
    }
    // In a fight: locked on the opponent. Facing them, W/S toward/away, A/D strafe round them;
    // a roll or a lunge moves the body itself, and attacking or a hit stops you walking.
    const fight = bodies.fight;
    if (fight) {
      if (parkour.busy) parkour.release(handle);
      const at = handle.currPos;
      const dx = fight.target.x - at.x;
      const dz = fight.target.z - at.z;
      if (Math.hypot(dx, dz) > 0.3) bodies.walkYaw = Math.atan2(-dx, -dz);
      heading.set(-Math.sin(bodies.walkYaw), 0, -Math.cos(bodies.walkYaw));
      handle.setForwardDir(heading);
      const v = handle.body.linvel();
      if (fight.forced) {
        handle.setMovement(IDLE);
        handle.body.setLinvel({ x: fight.forced[0], y: v.y, z: fight.forced[1] }, true);
        return;
      }
      // Attacking or stunned: no walking (a launch keeps flying: the velocity is left alone).
      if (fight.moveScale <= 0) {
        handle.setMovement(IDLE);
        return;
      }
      const s = joystick(TOUCH.move);
      const fwd = isDown(...KEYS.forward) || s.y > 0.25;
      const back = isDown(...KEYS.backward) || s.y < -0.25;
      const left = isDown(...KEYS.left) || s.x < -0.25;
      const right = isDown(...KEYS.right) || s.x > 0.25;
      handle.setMovement({ ...IDLE, forward: fwd, backward: back, leftward: left, rightward: right, jump: isDown(...KEYS.jump) });
      if (fight.moveScale < 1) {
        // Blocking or charging: a slow shuffle.
        const max = WALK_SPEED * fight.moveScale;
        const h = Math.hypot(v.x, v.z);
        if (h > max) handle.body.setLinvel({ x: (v.x / h) * max, y: v.y, z: (v.z / h) * max }, true);
      }
      if (fwd || back || left || right) useGame.getState().markMoved();
      return;
    }
    const stick = joystick(TOUCH.move);
    // Touch has no run button: in the marathon, pushing the stick forward holds a middling stride.
    const touchRace = stick.y > 0.25 && useGame.getState().marathon?.phase === "running";
    // In the race the tap rhythm sets the speed, so ecctrl stays in run (tapping releases Shift between taps).
    const run = isDown(...KEYS.run) || touchRace || racing;
    if (racing) {
      if (touchRace) boost.current = Math.max(boost.current, 0.4);
      boost.current = Math.max(0, boost.current - BOOST_DECAY * delta);
      const v = RUN_SPEED + (SPRINT_SPEED - RUN_SPEED) * (Math.round(boost.current * BOOST_STEPS) / BOOST_STEPS);
      if (v !== runVel) setRunVel(v);
    }
    const turn = (isDown(...KEYS.left) ? 1 : 0) - (isDown(...KEYS.right) ? 1 : 0) - stick.x;
    bodies.walkYaw += turn * (run ? RUN_TURN_SPEED : TURN_SPEED) * delta;
    heading.set(-Math.sin(bodies.walkYaw), 0, -Math.cos(bodies.walkYaw));
    handle.setForwardDir(heading);

    const forward = isDown(...KEYS.forward) || stick.y > 0.25;
    const backward = isDown(...KEYS.backward) || stick.y < -0.25;
    const jump = isDown(...KEYS.jump);
    // A move (a vault, a ledge climb, a wall kick) takes the body over until it's done.
    const jumps = pressCount(...KEYS.jump);
    const jumpPressed = jumps > jumpsSeen.current;
    jumpsSeen.current = jumps;
    if (parkour.update(handle, delta, { forward, jumpPressed, yaw: bodies.walkYaw })) {
      handle.setMovement(IDLE);
      return;
    }
    handle.setMovement({ ...IDLE, forward, backward, run, jump });
    if (forward || backward || turn !== 0) useGame.getState().markMoved();
  });

  return (
    <Ecctrl
      ref={ref}
      position={spawn.position}
      // The model faces its local +Z; heading 0 is -Z, hence the half turn.
      rotation={[0, spawn.yaw + Math.PI, 0]}
      lockForward
      useCustomForward
      // 45°: the mountain's faces (slabs included, ~55°) need the climbing mechanic.
      slopeMaxAngle={Math.PI / 4}
      maxWalkVel={WALK_SPEED}
      maxRunVel={runVel}
      name="walker"
      // The float spring: ecctrl's default damping (6) leaves the body bouncing about 5 cm for
      // good; 20 settles it. Much more (35) overshoots the integrator and launches it.
      dampingC={20}
    >
      <Suspense fallback={null}>
        <Avatar />
      </Suspense>
    </Ecctrl>
  );
}
