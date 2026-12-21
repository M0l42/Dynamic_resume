import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type Group, type InstancedMesh } from "three";
import { bodies, type HitTarget } from "../../core/bodies";
import { useGame } from "../../core/store";
import { PALETTE } from "../../world/Environment";
import { PLAN } from "../../world/plan";
import { cellAt, cellCenter, nearestFreeCell, valleyMap } from "../../world/snakeMap";
import type { Toy } from "../../world/worldPlan";
import { APPLES, DROPPED_MAX, MAX_LENGTH, cut, dropApple, halve, init, step, type Snake } from "./logic";

/** Moves per second: a brisk run (12 m/s on the 2 m grid). */
const MOVES_PER_SECOND = 6;
const Y = 0.75;

const snakeValley = () => valleyMap(PLAN);

const bodyMaterial = new MeshStandardMaterial({ color: "#5FA845", flatShading: true });
const headMaterial = new MeshStandardMaterial({ color: "#3E7A2E", flatShading: true });
const appleMaterial = new MeshStandardMaterial({ color: PALETTE.hobby, emissive: new Color(PALETTE.hobby), emissiveIntensity: 0.35, flatShading: true });
const beaconMaterial = new MeshStandardMaterial({
  color: "#FFB27A",
  emissive: new Color("#FF9A5A"),
  emissiveIntensity: 0.8,
  transparent: true,
  opacity: 0.28,
  depthWrite: false,
});

/**
 * The snake that plays itself (M3), let loose from its statue by the button: it roams the
 * valley, pathing (Dijkstra) to the nearest apple, growing as it eats. While it's out, E
 * drops apples at your feet and it comes for them. Rules: ./logic.ts; map: world/snakeMap.
 */
export function SnakeToy({ toy }: { toy: Toy }) {
  const on = useGame((s) => Boolean(s.toys[toy.id]));
  return on ? <LiveSnake toy={toy} /> : null;
}

function LiveSnake({ toy }: { toy: Toy }) {
  const map = useMemo(snakeValley, []);
  const state = useRef<Snake>(init(map.grid, nearestFreeCell(map, toy.button[0], toy.button[2]), Math.floor(performance.now()) % 100000));
  const previous = useRef<number[]>(state.current.body);
  const clock = useRef(0);
  const segments = useRef<InstancedMesh>(null);
  const apples = useRef<InstancedMesh>(null);
  const beacons = useRef<InstancedMesh>(null);
  const head = useRef<Group>(null);

  // While the snake is out, E drops an apple where you stand (InputRouter calls this).
  useEffect(() => {
    bodies.snake = {
      drop: (x: number, z: number) => {
        state.current = dropApple(map.grid, state.current, cellAt(map, x, z));
        drawApples();
      },
    };
    // The gauntlet's snap takes half its body.
    const snapped = () => {
      const before = state.current.body.length;
      state.current = halve(state.current);
      previous.current = state.current.body;
      return before - state.current.body.length;
    };
    bodies.snapTargets.add(snapped);
    // Your weapons (games/armed): a hit on a segment cuts the snake there.
    const target: HitTarget = {
      spots: () => state.current.body.map((c) => ({ at: cellCenter(map, c), radius: 0.8 })),
      hit: (i) => {
        const before = state.current.body.length;
        state.current = cut(state.current, i);
        previous.current = previous.current.slice(0, state.current.body.length);
        return state.current.body.length < before ? "cut" : "hit";
      },
    };
    bodies.targets.add(target);
    return () => {
      bodies.snake = null;
      bodies.snapTargets.delete(snapped);
      bodies.targets.delete(target);
      delete bodies.toyStates[toy.id];
    };
  });

  const m = useMemo(() => new Matrix4(), []);
  const q = useMemo(() => new Quaternion(), []);
  const hidden = useMemo(() => new Matrix4().makeScale(0, 0, 0), []);
  const drawApples = () => {
    const a = apples.current;
    const b = beacons.current;
    if (!a || !b) return;
    for (let i = 0; i < APPLES + DROPPED_MAX; i++) {
      const apple = state.current.apples[i];
      if (!apple) {
        a.setMatrixAt(i, hidden);
        b.setMatrixAt(i, hidden);
        continue;
      }
      const [x, z] = cellCenter(map, apple.cell);
      a.setMatrixAt(i, m.compose(new Vector3(x, 0.55, z), q.identity(), new Vector3(1, 1, 1)));
      b.setMatrixAt(i, m.compose(new Vector3(x, 5, z), q.identity(), new Vector3(1, 1, 1)));
    }
    a.instanceMatrix.needsUpdate = true;
    b.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(drawApples);

  const at = new Vector3();
  const from = new Vector3();
  useFrame((_, delta) => {
    clock.current += delta;
    const tick = 1 / MOVES_PER_SECOND;
    let moved = false;
    while (clock.current >= tick) {
      clock.current -= tick;
      previous.current = state.current.body;
      state.current = step(map.grid, state.current);
      moved = true;
    }
    if (moved) {
      drawApples();
      const [hx, hz] = cellCenter(map, state.current.body[0]!);
      const body = state.current.body;
      const [mx, mz] = cellCenter(map, body[Math.floor(body.length / 2)]!);
      bodies.toyStates[toy.id] = { length: body.length, eaten: state.current.eaten, apples: state.current.apples.length, headX: hx, headZ: hz, midX: mx, midZ: mz };
    }
    // Glide: each segment slides from where it was to where it is over one tick.
    const k = clock.current / tick;
    const mesh = segments.current;
    if (!mesh) return;
    const body = state.current.body;
    for (let i = 0; i < MAX_LENGTH; i++) {
      if (i >= body.length) {
        mesh.setMatrixAt(i, hidden);
        continue;
      }
      const [x1, z1] = cellCenter(map, body[i]!);
      const [x0, z0] = cellCenter(map, previous.current[i] ?? body[i]!);
      at.set(x0 + (x1 - x0) * k, Y, z0 + (z1 - z0) * k);
      const s = i === 0 ? 0 : 1 - (i / body.length) * 0.35; // tapers toward the tail
      mesh.setMatrixAt(i, m.compose(at, q.identity(), new Vector3(s, s, s)));
      if (i === 0 && head.current) {
        from.set(x0, Y, z0);
        head.current.position.copy(at);
        if (x1 !== x0 || z1 !== z0) head.current.rotation.y = Math.atan2(x1 - x0, z1 - z0);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group name={`snake-${toy.id}`}>
      <instancedMesh ref={segments} args={[undefined, bodyMaterial, MAX_LENGTH]} frustumCulled={false} castShadow>
        <boxGeometry args={[1.5, 1.2, 1.5]} />
      </instancedMesh>
      <group ref={head}>
        <mesh material={headMaterial} castShadow>
          <boxGeometry args={[1.7, 1.4, 1.8]} />
        </mesh>
        {[-0.45, 0.45].map((x) => (
          <mesh key={x} position={[x, 0.3, 0.91]}>
            <boxGeometry args={[0.35, 0.35, 0.05]} />
            <meshStandardMaterial color="#FFFFFF" />
          </mesh>
        ))}
        <mesh position={[0, -0.25, 1.1]}>
          <boxGeometry args={[0.12, 0.06, 0.5]} />
          <meshStandardMaterial color={PALETTE.hobby} />
        </mesh>
      </group>
      <instancedMesh ref={apples} args={[undefined, appleMaterial, APPLES + DROPPED_MAX]} frustumCulled={false} castShadow>
        <boxGeometry args={[0.9, 0.9, 0.9]} />
      </instancedMesh>
      <instancedMesh ref={beacons} args={[undefined, beaconMaterial, APPLES + DROPPED_MAX]} frustumCulled={false}>
        <cylinderGeometry args={[0.18, 0.18, 9, 6]} />
      </instancedMesh>
    </group>
  );
}
