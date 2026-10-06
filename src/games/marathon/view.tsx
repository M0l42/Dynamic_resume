import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, Matrix4, MeshStandardMaterial, type BufferGeometry, type Group, type InstancedMesh, type Mesh } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bodies } from "../../core/bodies";
import { useGame } from "../../core/store";
import { playEvents } from "../../core/sfx";
import { MARATHON_CHECKPOINTS, MARATHON_START, ringPoint } from "../../world/worldPlan";
import type { Toy } from "../../world/worldPlan";
import { SONIC_LAP, init, sonicLap, step, type Race } from "./logic";

function painted(g: BufferGeometry, color: string): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  const c = new Color(color);
  if (out.getAttribute("uv")) out.deleteAttribute("uv");
  out.setAttribute("color", new Float32BufferAttribute(Array.from({ length: out.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(), 3));
  return out;
}
// Sonic, low-poly: a blue ball with swept-back quills, a peach muzzle, red shoes.
const sonicGeometry = mergeGeometries([
  painted(new IcosahedronGeometry(0.45, 1).translate(0, 0.95, 0), "#1F5FE0"),
  ...[-0.5, 0, 0.5].map((a) => painted(new ConeGeometry(0.16, 0.6, 5).rotateX(-Math.PI / 2 - 0.5).translate(Math.sin(a) * 0.25, 1.05 + Math.cos(a) * 0.1, -0.4), "#1F5FE0")),
  painted(new IcosahedronGeometry(0.2, 0).scale(1.2, 0.8, 1).translate(0, 0.85, 0.33), "#F2C9A0"),
  ...[-0.15, 0.15].map((x) => painted(new IcosahedronGeometry(0.15, 0).scale(1, 0.7, 1.6).translate(x, 0.15, 0.08), "#E5392F")),
]);
const vertexMaterial = new MeshStandardMaterial({ vertexColors: true, flatShading: true });
const flagMaterial = new MeshStandardMaterial({ color: "#FFFFFF", flatShading: true });
const WAITING = new Color("#F2D32C");
const PASSED = new Color("#4CC46A");
const poleMaterial = new MeshStandardMaterial({ color: "#E8E6E0", flatShading: true });

function bestTime(): number | null {
  try {
    const v = Number(localStorage.getItem("marathon-best"));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/**
 * The marathon (M5; rules in ./logic): the start pad by spawn (E), eight checkpoint flags
 * round the ring road (yellow, green once passed), and Sonic running the lap as a ghost.
 */
export function MarathonToy({ toy }: { toy: Toy }) {
  const race = useRef<Race>(init());
  const pressed = useRef(false);
  const shown = useRef("");
  const best = useRef(bestTime());
  const sonic = useRef<Mesh>(null);
  const flagMesh = useRef<InstancedMesh>(null);
  const flagsGroup = useRef<Group>(null);
  const poles = useMemo(() => mergeGeometries(MARATHON_CHECKPOINTS.map((cp) => new CylinderGeometry(0.06, 0.06, 3.2, 6).translate(cp[0], 1.6, cp[2]))), []);
  const cps = useMemo(() => MARATHON_CHECKPOINTS.map((p): [number, number] => [p[0], p[2]]), []);

  const flips = useGame((s) => s.toys[toy.id]);
  // Only a real change of the toy's switch is a press (StrictMode re-runs effects on mount).
  const seen = useRef(flips);
  useEffect(() => {
    if (seen.current !== flips) pressed.current = true;
    seen.current = flips;
  }, [flips]);
  useEffect(() => () => useGame.getState().setMarathon(null), []);

  useFrame((_, delta) => {
    const r = race.current;
    const game = useGame.getState();
    const p = bodies.walker?.currPos ?? bodies.car?.currPos;
    const events = step(
      r,
      Math.min(delta, 1 / 20),
      { you: p ? [p.x, p.z] : [0, 0], driving: game.mode.kind === "drive", start: pressed.current && game.mode.kind === "walk", away: game.mode.kind === "climb" },
      cps,
    );
    pressed.current = false;
    playEvents(events, { go: "go", checkpoint: "checkpoint", finish: r.time !== null && r.time < SONIC_LAP ? "win" : "lose", dq: "lose" });
    let improved = false;
    if (events.includes("finish") && r.time !== null && (best.current === null || r.time < best.current)) {
      best.current = r.time;
      improved = true;
      try {
        localStorage.setItem("marathon-best", r.time.toFixed(2));
      } catch {
        // Non-persistent is fine.
      }
    }
    const hud = { phase: r.phase, t: Math.floor(r.t * 10) / 10, next: r.next, total: cps.length, time: r.time, best: best.current, improved };
    const key = JSON.stringify({ ...hud, improved: undefined });
    if (key !== shown.current || improved) {
      shown.current = key;
      game.setMarathon(r.phase === "idle" ? null : hud);
    }
    bodies.toyStates[toy.id] = { phase: ["idle", "countdown", "running", "done", "dq"].indexOf(r.phase), next: r.next };

    // Sonic runs the ring (clockwise, from the start line), a little inside the middle.
    if (sonic.current) {
      const lap = sonicLap(r);
      sonic.current.visible = r.phase === "running" || r.phase === "countdown" || r.phase === "done";
      const theta = lap * Math.PI * 2;
      const [x, , z] = ringPoint(theta, 78);
      const [nx, , nz] = ringPoint(theta + 0.01, 78);
      sonic.current.position.set(x, Math.abs(Math.sin(r.t * 14)) * 0.15, z);
      sonic.current.rotation.set(0, Math.atan2(nx - x, nz - z), 0);
    }
    // The checkpoint flags only stand while a race is on.
    if (flagsGroup.current) flagsGroup.current.visible = r.phase === "countdown" || r.phase === "running";
    const fm = flagMesh.current;
    if (fm) {
      MARATHON_CHECKPOINTS.forEach((cp, i) => {
        fm.setMatrixAt(i, new Matrix4().makeTranslation(cp[0] + 0.45, 2.9, cp[2]));
        fm.setColorAt(i, r.phase !== "idle" && i < r.next ? PASSED : WAITING);
      });
      fm.instanceMatrix.needsUpdate = true;
      if (fm.instanceColor) fm.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group name="marathon">
      {/* The start pad, and a flag on a pole at each checkpoint (the last one is the finish line). */}
      <mesh position={[MARATHON_START[0], 0.08, MARATHON_START[2]]} receiveShadow>
        <cylinderGeometry args={[1.1, 1.2, 0.16, 16]} />
        <meshStandardMaterial color="#2B303A" flatShading />
      </mesh>
      {/* All poles one mesh, all flags one instanced mesh (spawn's draw-call budget). */}
      <group ref={flagsGroup} visible={false}>
        <mesh geometry={poles} material={poleMaterial} />
        <instancedMesh ref={flagMesh} args={[undefined, flagMaterial, MARATHON_CHECKPOINTS.length]}>
          <boxGeometry args={[0.9, 0.55, 0.04]} />
        </instancedMesh>
      </group>
      <mesh ref={sonic} geometry={sonicGeometry} material={vertexMaterial} visible={false} castShadow />
    </group>
  );
}
