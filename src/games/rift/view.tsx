import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3, type InstancedMesh, type Mesh } from "three";
import { bodies } from "../../core/bodies";
import { KEYS, pressCount } from "../../core/input";
import { useGame } from "../../core/store";
import { playEvents } from "../../core/sfx";
import { NearOnly } from "../../world/NearOnly";
import { RIFT_CENTER, type Toy } from "../../world/worldPlan";
import { RADIUS, ghostAt, init, shotAt, step, type Run } from "./logic";

const MAX_SHOTS = 40;
// Morgana's binding, Ezreal's arrow, Lux's binding.
const SHOT_COLORS = ["#9B4DFF", "#F2D32C", "#BFE6FF"].map((c) => new Color(c));
const shotMaterial = new MeshStandardMaterial({ color: "#FFFFFF", emissive: new Color("#FFFFFF"), emissiveIntensity: 0.6 });
const warnMaterial = new MeshBasicMaterial({ color: "#E5392F", transparent: true, opacity: 0.35, depthWrite: false });
const ghostMaterial = new MeshStandardMaterial({ color: "#2FD6C4", emissive: new Color("#2FD6C4"), emissiveIntensity: 0.6, transparent: true, opacity: 0.4, depthWrite: false });
const RINGMAT = new MeshStandardMaterial({ color: "#3B6BD8", emissive: new Color("#3B6BD8"), emissiveIntensity: 0.3 });

function best(): number | null {
  try {
    const v = Number(localStorage.getItem("rift-best"));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/**
 * Dodge the skillshots (M5, LoL; rules in ./logic): the rift west of the trail. E on its
 * pad starts it; R is Ekko's Chronobreak (his ghost shows where it takes you).
 */
export function RiftToy({ toy }: { toy: Toy }) {
  const run = useRef<Run>(init((Math.floor(performance.now()) % 997) + 1));
  const pressed = useRef(false);
  const seenR = useRef(pressCount(...KEYS.reset));
  const shown = useRef("");
  const record = useRef(best());
  const shots = useRef<InstancedMesh>(null);
  const warns = useRef<InstancedMesh>(null);
  const ghost = useRef<Mesh>(null);
  const k = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), v: new Vector3(), s: new Vector3(), hidden: new Matrix4().makeScale(0, 0, 0), up: new Vector3(0, 1, 0) }), []);
  const center: [number, number] = [RIFT_CENTER[0], RIFT_CENTER[2]];

  const flips = useGame((s) => s.toys[toy.id]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else pressed.current = true;
  }, [flips]);
  useEffect(() => () => useGame.getState().setRift(null), []);

  useFrame((_, delta) => {
    const r = run.current;
    const game = useGame.getState();
    const w = bodies.walker;
    const p = w?.currPos;
    const presses = pressCount(...KEYS.reset);
    const events = step(
      r,
      Math.min(delta, 1 / 20),
      {
        you: p ? [p.x, p.z] : center,
        start: pressed.current,
        rewind: presses > seenR.current,
        away: game.mode.kind !== "walk" || !p || Math.hypot(p.x - center[0], p.z - center[1]) > RADIUS + 8,
      },
      center,
    );
    seenR.current = presses;
    playEvents(events, { go: "go", hit: "hurt", rewind: "rewind", over: "lose" });
    pressed.current = false;
    if (r.rewindTo && w) w.body.setTranslation({ x: r.rewindTo[0], y: (p?.y ?? 1) + 0.2, z: r.rewindTo[1] }, true);
    let improved = false;
    if (events.includes("over") && (record.current === null || r.t > record.current)) {
      record.current = r.t;
      improved = true;
      try {
        localStorage.setItem("rift-best", r.t.toFixed(1));
      } catch {
        // Non-persistent is fine.
      }
    }
    const hud = { phase: r.phase, t: Math.floor(r.t * 10) / 10, hp: r.hp, rewindIn: Math.ceil(r.rewindIn), best: record.current, improved };
    const key = JSON.stringify(hud);
    if (key !== shown.current) {
      shown.current = key;
      game.setRift(r.phase === "idle" ? null : hud);
    }
    bodies.toyStates[toy.id] = { phase: ["idle", "countdown", "running", "over"].indexOf(r.phase), hp: r.hp, rewindIn: r.rewindIn };

    // Skillshots in flight, their warning lines, Ekko's ghost.
    const { m, q, v, s, hidden, up } = k;
    const sm = shots.current;
    const wm = warns.current;
    for (let i = 0; i < MAX_SHOTS; i++) {
      const shot = r.phase === "running" ? r.shots[i] : undefined;
      const yaw = shot ? Math.atan2(shot.dir[0], shot.dir[1]) : 0;
      q.setFromAxisAngle(up, yaw);
      if (sm) {
        if (shot && shot.warn <= 0) {
          const [x, z] = shotAt(shot);
          sm.setMatrixAt(i, m.compose(v.set(x, 1, z), q, s.set(1, 1, 1)));
          sm.setColorAt(i, SHOT_COLORS[shot.kind]!);
        } else sm.setMatrixAt(i, hidden);
      }
      if (wm) {
        if (shot && shot.warn > 0) {
          const len = RADIUS * 2.2;
          wm.setMatrixAt(i, m.compose(v.set(shot.from[0] + shot.dir[0] * len / 2, 0.04, shot.from[1] + shot.dir[1] * len / 2), q, s.set(1, 1, len)));
        } else wm.setMatrixAt(i, hidden);
      }
    }
    if (sm) {
      sm.instanceMatrix.needsUpdate = true;
      if (sm.instanceColor) sm.instanceColor.needsUpdate = true;
    }
    if (wm) wm.instanceMatrix.needsUpdate = true;
    if (ghost.current) {
      const g = r.phase === "running" && r.rewindIn === 0 ? ghostAt(r) : null;
      ghost.current.visible = g !== null;
      if (g) ghost.current.position.set(g[0], (p?.y ?? 1), g[1]);
    }
  });

  return (
    <NearOnly at={RIFT_CENTER} radius={20}>
      <mesh position={[RIFT_CENTER[0], 0.03, RIFT_CENTER[2]]} rotation-x={-Math.PI / 2} material={RINGMAT}>
        <ringGeometry args={[RADIUS - 0.25, RADIUS, 48]} />
      </mesh>
      <mesh position={[RIFT_CENTER[0], 0.08, RIFT_CENTER[2]]} receiveShadow>
        <cylinderGeometry args={[1.1, 1.2, 0.16, 16]} />
        <meshStandardMaterial color="#2B303A" flatShading />
      </mesh>
      <instancedMesh ref={shots} args={[undefined, shotMaterial, MAX_SHOTS]} frustumCulled={false}>
        <capsuleGeometry args={[0.28, 0.9, 3, 6]} />
      </instancedMesh>
      <instancedMesh ref={warns} args={[undefined, warnMaterial, MAX_SHOTS]} frustumCulled={false}>
        <boxGeometry args={[0.9, 0.02, 1]} />
      </instancedMesh>
      <mesh ref={ghost} material={ghostMaterial} visible={false}>
        <capsuleGeometry args={[0.3, 0.7, 4, 8]} />
      </mesh>
    </NearOnly>
  );
}
