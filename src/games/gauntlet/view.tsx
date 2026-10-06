import { playEvents } from "../../core/sfx";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BoxGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Group,
  type InstancedMesh,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bodies } from "../../core/bodies";
import { KEYS, TOUCH, buttonDown, isDown, pressCount } from "../../core/input";
import { useGame, type GauntletHud } from "../../core/store";
import { NearOnly } from "../../world/NearOnly";
import { followBody, jointPosition } from "../../world/Arm";
import type { Toy } from "../../world/worldPlan";
import { STONE_COLORS, init, step, type Gauntlet } from "./logic";

const WHITE = "#EDE6DA"; // the printed hand's off-white

// The hand in one merged piece (forearm, palm, four fingers, thumb), fingers up, wrist at y = 0.
const handGeometry = (() => {
  const box = (w: number, h: number, d: number, x: number, y: number, z = 0, rz = 0) =>
    new BoxGeometry(w, h, d).applyMatrix4(new Matrix4().makeRotationZ(rz)).translate(x, y, z);
  return mergeGeometries([
    box(0.24, 0.62, 0.2, 0, 0.31),
    box(0.3, 0.3, 0.12, 0, 0.77),
    ...[-0.105, -0.035, 0.035, 0.105].map((x, i) => box(0.055, i === 0 || i === 3 ? 0.24 : 0.29, 0.07, x, 1.05 + (i === 0 || i === 3 ? -0.02 : 0))),
    box(0.06, 0.2, 0.07, 0.19, 0.8, 0, -0.7),
  ]);
})();
const handMaterial = new MeshStandardMaterial({ color: WHITE, roughness: 0.55, flatShading: true });

/** Paints a geometry one color (vertex colors), so parts of different colors merge into one mesh. */
function painted(geometry: BufferGeometry, color: string): BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const c = new Color(color);
  g.setAttribute("color", new Float32BufferAttribute(Array.from({ length: g.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
}
// The base in one mesh: a stone plinth, the wooden board from the photos, the headset beside the hand.
const pedestalGeometry = mergeGeometries([
  painted(new BoxGeometry(1.3, 0.8, 0.9).translate(0, 0.4, 0), "#8E8A84"),
  painted(new BoxGeometry(1.1, 0.1, 0.7).translate(0, 0.85, 0), "#B08A5A"),
  painted(new TorusGeometry(0.16, 0.025, 6, 16, Math.PI).rotateZ(Math.PI / 2).translate(0.35, 1.0, 0.05), "#D9D9DE"),
]);
const pedestalMaterial = new MeshStandardMaterial({ vertexColors: true, flatShading: true });
// Its five stones, lit, in one unlit mesh (they glow).
const stoneAt = (i: number) => [-0.1 + i * 0.05, 0.8, 0.07] as const;
const restingStonesGeometry = mergeGeometries(STONE_COLORS.map((c, i) => painted(new BoxGeometry(0.038, 0.038, 0.03).translate(...stoneAt(i)), c)));
const restingStonesMaterial = new MeshBasicMaterial({ vertexColors: true });
const dustMaterial = new MeshStandardMaterial({ color: "#B9A58A", emissive: new Color("#F0C060"), emissiveIntensity: 0.4 });
const DUST_BITS = 90;
/** The worn arm's swing forward from hanging straight down (radians). */
/**
 * The worn arm's poses (hanging straight down is identity): resting forward a little and
 * out to the side (clear of the body, so the chase camera sees it), charged up to 45°
 * ahead, or reaching the left pistol's grip with its palm.
 */
/** The glove's palm sits this far along its model (0.77 of its length); it's scaled so the palm lands on the avatar's hand. */
const PALM = 0.77;
/** Shooting: the arm out ahead, a touch to the left (props' frame, -Z ahead), where the left pistol is. */
const AIM_FIGHT = new Vector3(-0.16, 0, -1).normalize();
const DOWN = new Vector3(0, -1, 0);
const POSE = {
  rest: new Quaternion().setFromEuler(new Euler(0.45, 0, -0.45)),
  charged: new Quaternion().setFromEuler(new Euler(Math.PI / 4, 0, -0.45)),
  grip: new Quaternion().setFromUnitVectors(DOWN, AIM_FIGHT),
};
const DUST_TIME = 1.4;

/** The hand with its five stones on the back; `lit` stones glow, all pulse when charged. */
function Hand({ stones }: { stones: MeshStandardMaterial[] }) {
  return (
    <group>
      <mesh geometry={handGeometry} material={handMaterial} castShadow />
      {stones.map((material, i) => (
        <mesh key={i} material={material} position={stoneAt(i)}>
          <boxGeometry args={[0.038, 0.038, 0.03]} />
        </mesh>
      ))}
    </group>
  );
}

const stoneMaterials = () => STONE_COLORS.map((c) => new MeshStandardMaterial({ color: c, emissive: new Color(c), emissiveIntensity: 0.05 }));

/** Lights `lit` stones; `pulse` (0..1) makes them all breathe once charged. */
function lightStones(materials: MeshStandardMaterial[], lit: number, pulse = 0) {
  materials.forEach((m, i) => (m.emissiveIntensity = i < lit ? 1.4 + pulse * 1.2 : 0.05));
}

/**
 * The gauntlet (a secret, beside the "mind-controlled arm" crystal): Nathan's robotic hand
 * on its wooden base, with the headset. E puts it on (and takes it off). Worn: hold C to
 * concentrate, tap B to blink; five stones lit, B snaps: half of everything alive in the
 * valley (barriers, the snake, the life grid) turns to dust. Rules: ./logic.ts.
 */
export function GauntletToy({ toy }: { toy: Toy }) {
  const worn = useGame((s) => Boolean(s.toys[toy.id]));
  // Three draw calls in all while it waits on its base (it stands near a busy town).
  return (
    <>
      <NearOnly at={toy.button}>
        <group position={toy.button}>
          <mesh geometry={pedestalGeometry} material={pedestalMaterial} castShadow receiveShadow />
          {!worn && (
            <group position={[-0.15, 0.9, 0]} scale={1.25}>
              <mesh geometry={handGeometry} material={handMaterial} castShadow />
              <mesh geometry={restingStonesGeometry} material={restingStonesMaterial} />
            </group>
          )}
        </group>
      </NearOnly>
      {worn && <WornGauntlet toy={toy} />}
    </>
  );
}

function hudOf(g: Gauntlet): GauntletHud {
  return { attention: Math.round(g.attention), stones: g.stones, locked: g.locked, charged: g.charged, recharge: Math.ceil(g.recharge) };
}

function WornGauntlet({ toy }: { toy: Toy }) {
  const state = useRef<Gauntlet>(init((Math.floor(performance.now()) % 9973) + 1));
  const glove = useRef<Group>(null);
  const shoulder = useRef<Group>(null);
  const palm = useRef<Group>(null);
  const dust = useRef<InstancedMesh>(null);
  const burst = useRef<{ at: Vector3; t: number } | null>(null);
  const blinkWasDown = useRef(false);
  const blinks = useRef(pressCount(...KEYS.blink));
  const shown = useRef("");
  const snaps = useRef(0);
  const materials = useMemo(stoneMaterials, []);
  const scratch = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), v: new Vector3(), s: new Vector3(), hidden: new Matrix4().makeScale(0, 0, 0) }), []);

  useEffect(
    () => () => {
      useGame.getState().setGauntlet(null);
      bodies.armAim.left = null;
      delete bodies.toyStates[toy.id];
      materials.forEach((m) => m.dispose());
    },
    [toy.id, materials],
  );

  useFrame(({ clock }, delta) => {
    const game = useGame.getState();
    const g = state.current;
    const p = bodies.walker?.currPos;
    const walking = game.mode.kind === "walk";
    // A blink: a B press (counted, so a tap shorter than a frame still counts) or a touch tap.
    const count = pressCount(...KEYS.blink);
    const touchDown = buttonDown(TOUCH.blink);
    const blink = walking && (count > blinks.current || (touchDown && !blinkWasDown.current));
    blinks.current = count;
    blinkWasDown.current = touchDown;
    const events = step(g, Math.min(delta, 1 / 20), { focus: walking && (isDown(...KEYS.focus) || buttonDown(TOUCH.focus)), blink });

    playEvents(events, { stone: "checkpoint", lost: "fail", charged: "go", snap: "ko" });
    if (events.includes("snap")) {
      // Half of everything alive in the valley.
      let taken = 0;
      for (const target of bodies.snapTargets) taken += target();
      snaps.current += 1;
      game.addSnap();
      if (p) burst.current = { at: new Vector3(p.x, p.y, p.z), t: 0 };
      bodies.toyStates[`${toy.id}:snap`] = { taken };
    }

    const hud = hudOf(g);
    const key = JSON.stringify(hud);
    if (key !== shown.current) {
      shown.current = key;
      game.setGauntlet(hud);
    }
    bodies.toyStates[toy.id] = { ...hud, charged: g.charged ? 1 : 0, snaps: snaps.current };

    // The glove, on your left hand, fingers forward, stones glowing (breathing once charged).
    lightStones(materials, g.stones, g.charged ? (Math.sin(clock.elapsedTime * 6) + 1) / 2 : 0);
    // The glove is on the avatar's left hand: anchored at its shoulder, sized so the palm meets the hand.
    if (glove.current) {
      glove.current.visible = walking && followBody(glove.current);
      if (jointPosition("shoulder", "left", scratch.v)) {
        glove.current.position.copy(scratch.v);
        if (palm.current && jointPosition("hand", "left", scratch.s)) palm.current.scale.setScalar(scratch.s.distanceTo(scratch.v) / PALM);
      }
    }
    // The arm: in a fight it holds the left pistol; otherwise it rests out to the side, and
    // comes up to 45° ahead once charged, no higher.
    if (shoulder.current) {
      const fighting = game.fight !== null && game.fight.result === null;
      const target = fighting ? POSE.grip : g.charged ? POSE.charged : POSE.rest;
      shoulder.current.quaternion.slerp(target, Math.min(1, delta * 8));
      // The avatar's own arm follows it.
      (bodies.armAim.left ??= new Vector3()).copy(DOWN).applyQuaternion(shoulder.current.quaternion);
    }

    // The snap's dust: a ring of grains blown outward from you, fading.
    const mesh = dust.current;
    if (mesh) {
      const b = burst.current;
      const { m, q, v, s, hidden } = scratch;
      if (b) b.t += delta;
      for (let i = 0; i < DUST_BITS; i++) {
        if (!b || b.t > DUST_TIME) {
          mesh.setMatrixAt(i, hidden);
          continue;
        }
        const a = (i / DUST_BITS) * Math.PI * 2 * 3.7;
        const r = 0.6 + b.t * (5 + (i % 7));
        const k = 1 - b.t / DUST_TIME;
        v.set(b.at.x + Math.cos(a) * r, b.at.y - 0.4 + (i % 5) * 0.35 + b.t * 1.2, b.at.z + Math.sin(a) * r);
        mesh.setMatrixAt(i, m.compose(v, q, s.setScalar(0.12 * k)));
      }
      if (b && b.t > DUST_TIME) burst.current = null;
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <group ref={glove}>
        {/* The gauntlet is your left arm: its forearm hinges at the shoulder (stones toward the camera). */}
        <group ref={shoulder} quaternion={POSE.rest}>
          <group ref={palm} rotation={[Math.PI, Math.PI, 0]}>
            <Hand stones={materials} />
          </group>
        </group>
      </group>
      <instancedMesh ref={dust} args={[undefined, dustMaterial, DUST_BITS]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
    </>
  );
}
