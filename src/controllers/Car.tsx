import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider } from "@react-three/rapier";
import { EcctrlVehicle, ShapeCastWheel, type EcctrlVehicleHandle } from "ecctrl/vehicle";
import { Box3, Quaternion, Vector3 } from "three";
import { bodies } from "../core/bodies";
import { KEYS, TOUCH, buttonDown, isDown, joystick } from "../core/input";
import { CAR_PARK } from "../world/layout";
import { useKitObject } from "../world/kitModels";
import { modelOffset, modelSize } from "../world/kits";
import { BOUNDARY_RADIUS, VALLEY_CENTER } from "../world/worldPlan";

const parkQuat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), CAR_PARK.yaw);
const FLIP_SECONDS = 1.5;
// ecctrl's setMovement() only overwrites the keys it's given; send complete input so a
// key held while stepping out (e.g. W) doesn't stay "pressed" and drive the parked car off.
const NO_INPUT = { forward: false, backward: false, steerLeft: false, steerRight: false, brake: false };
const PARKED = { ...NO_INPUT, brake: true };

// Mass properties: a 12 kg box whose center of mass sits below the chassis (like a real
// car's heavy floor and engine), which is what keeps it from rolling over in hard turns.
// Inertia is the solid-box formula for 1.8 × 0.7 × 3.6 m.
const MASS = 12;
const MASS_PROPS = {
  mass: MASS,
  centerOfMass: { x: 0, y: -0.45, z: 0 },
  principalAngularInertia: {
    x: (MASS / 12) * (0.7 ** 2 + 3.6 ** 2),
    y: (MASS / 12) * (1.8 ** 2 + 3.6 ** 2),
    z: (MASS / 12) * (1.8 ** 2 + 0.7 ** 2),
  },
  angularInertiaLocalFrame: { x: 0, y: 0, z: 0, w: 1 },
};

// Arcade anti-roll (safety net; the low center of mass does most of the work: 5° max tilt
// in hard turns vs. a full rollover with a centered mass). While mostly upright, a damped spring pulls it back level
// and bleeds off roll/pitch spin. Yaw (steering) is never touched. Rollovers are still
// possible past ~70°; that's where the flip guard takes over. Tune down to allow tumbling.
/** Longest frame the car's own force math will believe, s (physics steps at 1/60). */
const MAX_DELTA = 1 / 20;
const UPRIGHT = { stiffness: 8, damping: 3, maxTilt: 1.2 };
const worldUp = new Vector3(0, 1, 0);
const restoreAxis = new Vector3();
const tiltSpin = new Vector3();
const torque = new Vector3();
// Wheels sized to this car: 0.35 m radius, centered on the body's bottom edge, so the
// suspension cast always starts above the ground. Defaults (0.5 m) sank into the ground at
// rest and the body bottomed out. dampingC 30 ≈ ζ 0.65 for 12 kg on four 180 N/m springs
// (the default 16 bounced while parked).
const WHEEL = { rayShapeR: 0.35, wheelModelRadius: 0.35, rayLength: 0.45, springK: 300, dampingC: 40 } as const;

function PlainWheel() {
  return (
    <mesh rotation-z={Math.PI / 2} castShadow>
      <cylinderGeometry args={[WHEEL.rayShapeR, WHEEL.rayShapeR, 0.25, 10]} />
      <meshStandardMaterial color="#2B303A" flatShading />
    </mesh>
  );
}

// Final art (M2): the Kenney sports sedan (car kit), scaled so its length matches the
// 3.6 m collider. Physics is unchanged: the body is only drawn on top of it.
const CAR_MODEL = { kit: "car", name: "sedan-sports" } as const;
const CAR_SCALE = 3.6 / modelSize(CAR_MODEL, 1)[2];

/** The car body, without its wheels (the physics wheels draw those, so they spin and steer). */
function KitCarBody() {
  const body = useKitObject(CAR_MODEL.kit, CAR_MODEL.name, /^wheel-/);
  const [ox, , oz] = modelOffset(CAR_MODEL, CAR_SCALE);
  if (!body) return null;
  // The model's feet (y = 0) go on the ground: wheel centers at -0.35, radius 0.35.
  return <primitive object={body} position={[ox, -0.7, oz]} scale={CAR_SCALE} />;
}

/**
 * One of the model's own wheels, fitted to the physics wheel: measured, scaled so its
 * diameter is exactly the physics wheel's, and centered on it.
 */
function KitWheel({ side }: { side: "left" | "right" }) {
  const wheel = useKitObject(CAR_MODEL.kit, `wheel-front-${side}`);
  const fitted = useMemo(() => {
    if (!wheel) return null;
    wheel.position.set(0, 0, 0);
    wheel.scale.setScalar(1);
    wheel.updateMatrixWorld(true);
    const box = new Box3().setFromObject(wheel);
    const size = box.getSize(new Vector3());
    const k = (WHEEL.rayShapeR * 2) / Math.max(size.y, size.z, 1e-6);
    wheel.scale.setScalar(k);
    wheel.position.copy(box.getCenter(new Vector3())).multiplyScalar(-k);
    return wheel;
  }, [wheel]);
  return fitted ? <primitive object={fitted} /> : null;
}

function WheelMesh({ side }: { side: "left" | "right" }) {
  return (
    <Suspense fallback={<PlainWheel />}>
      <KitWheel side={side} />
    </Suspense>
  );
}

function PlainBody() {
  return (
    <>
      <mesh castShadow>
        <boxGeometry args={[1.8, 0.7, 3.6]} />
        <meshStandardMaterial color="#D6453D" flatShading />
      </mesh>
      <mesh position={[0, 0.55, -0.3]} castShadow>
        <boxGeometry args={[1.5, 0.45, 1.8]} />
        <meshStandardMaterial color="#FFF4D6" flatShading />
      </mesh>
    </>
  );
}

/**
 * Asks the car to re-park on its next frame (R key, guard rails). The car remounts its
 * wheels as part of the reset so no leftover wheel spin or suspension state from before
 * the teleport can kick it over when it lands.
 */
export function resetCar() {
  bodies.carResetRequested = true;
}

/** Teleports the body to its parking spot, upright and still. */
function parkBody() {
  const body = bodies.car?.body;
  if (!body) return;
  const [x, y, z] = CAR_PARK.position;
  body.setTranslation({ x, y: y + 0.5, z }, true);
  body.setRotation(parkQuat, true);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
}

/**
 * The car always exists (it's parked while you walk). Only in drive mode does it
 * receive input; otherwise it holds its brake. The walker is unmounted while
 * driving, so the player never has two bodies (D19).
 */
export function Car({ driving }: { driving: boolean }) {
  const ref = useRef<EcctrlVehicleHandle>(null);
  const flippedFor = useRef(0);
  // ecctrl 2.0.2 bug: the vehicle's gravity magnitude starts at 0 and is only set in the
  // vehicle's own frame, but wheel frames run first on frame one and divide by it
  // (0/0 → NaN inertia → the whole body goes NaN). Mount wheels once gravity is known.
  const [wheelsReady, setWheelsReady] = useState(false);
  // On slow first frames (shader compilation) the wheel-less body can drop to the ground
  // before the wheels mount; their casts would then start inside the ground and never
  // find it. Re-park the car the moment the wheels exist so they always start above it.
  useEffect(() => {
    if (wheelsReady) parkBody();
  }, [wheelsReady]);

  useFrame((_, frameDelta) => {
    const car = ref.current;
    if (!car) return;
    // A stalled frame (a background tab, a shader compile) must not become a huge torque below.
    const delta = Math.min(frameDelta, MAX_DELTA);
    bodies.car = car;
    if (bodies.carResetRequested) {
      bodies.carResetRequested = false;
      parkBody();
      setWheelsReady(false); // remount wheels with fresh state; they re-park on mount
      return;
    }
    if (!wheelsReady && car.gravityMag > 0) setWheelsReady(true);

    // Anti-roll (applies parked or driving): impulse = I · (k·tiltAxis − c·rollPitchSpin) · dt.
    const tilt = Math.acos(Math.min(1, car.bodyYAxis.dot(worldUp)));
    if (tilt < UPRIGHT.maxTilt) {
      restoreAxis.crossVectors(car.bodyYAxis, worldUp); // |axis| = sin(tilt), points to level
      tiltSpin.copy(car.currAngVel).addScaledVector(worldUp, -car.currAngVel.dot(worldUp));
      torque
        .copy(restoreAxis)
        .multiplyScalar(UPRIGHT.stiffness)
        .addScaledVector(tiltSpin, -UPRIGHT.damping)
        .multiplyScalar(MASS_PROPS.principalAngularInertia.z * delta);
      car.body.applyTorqueImpulse(torque, true);
    }

    if (!driving) {
      car.setMovement(PARKED);
      return;
    }
    bodies.focus.copy(car.currPos);

    const steer = joystick(TOUCH.steer).x;
    car.setMovement({
      ...NO_INPUT,
      forward: isDown(...KEYS.forward) || buttonDown(TOUCH.gas),
      backward: isDown(...KEYS.backward),
      steerLeft: isDown(...KEYS.left) || steer < -0.25,
      steerRight: isDown(...KEYS.right) || steer > 0.25,
      brake: isDown(...KEYS.jump) || buttonDown(TOUCH.brake),
    });

    // Guard rails: flipped for too long, fell out of the world, or somehow got past the rim hills.
    flippedFor.current = car.bodyYAxis.y < 0.3 ? flippedFor.current + delta : 0;
    const p = car.currPos;
    if (flippedFor.current > FLIP_SECONDS || p.y < -10 || Math.hypot(p.x - VALLEY_CENTER[0], p.z - VALLEY_CENTER[2]) > BOUNDARY_RADIUS) {
      flippedFor.current = 0;
      resetCar();
    }
  });

  return (
    <EcctrlVehicle ref={ref} position={CAR_PARK.position} rotation={[0, CAR_PARK.yaw, 0]} name="car">
      <CuboidCollider args={[0.9, 0.35, 1.8]} massProperties={MASS_PROPS} />
      <Suspense fallback={<PlainBody />}>
        <KitCarBody />
      </Suspense>
      {wheelsReady && (
        <>
          <ShapeCastWheel position={[0.85, -0.35, 1.25]} {...WHEEL} driveWheel steerWheel brakeWheel>
            <WheelMesh side="left" />
          </ShapeCastWheel>
          <ShapeCastWheel position={[-0.85, -0.35, 1.25]} {...WHEEL} driveWheel steerWheel brakeWheel>
            <WheelMesh side="right" />
          </ShapeCastWheel>
          <ShapeCastWheel position={[0.85, -0.35, -1.25]} {...WHEEL} driveWheel brakeWheel>
            <WheelMesh side="left" />
          </ShapeCastWheel>
          <ShapeCastWheel position={[-0.85, -0.35, -1.25]} {...WHEEL} driveWheel brakeWheel>
            <WheelMesh side="right" />
          </ShapeCastWheel>
        </>
      )}
    </EcctrlVehicle>
  );
}
