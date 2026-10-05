import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute, MeshStandardMaterial, type BufferGeometry, type Group } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bodies } from "../../core/bodies";
import { KEYS, pressCount } from "../../core/input";
import { useGame } from "../../core/store";
import { playEvents } from "../../core/sfx";
import { NearOnly } from "../../world/NearOnly";
import type { Toy } from "../../world/worldPlan";
import { LIFT, init, step, weight, zone, type Set } from "./logic";

function painted(g: BufferGeometry, color: string): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  const c = new Color(color);
  for (const a of ["uv", "normal"]) if (out.getAttribute(a)) out.deleteAttribute(a);
  out.setAttribute("color", new Float32BufferAttribute(Array.from({ length: out.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(), 3));
  return out;
}
const merged = (parts: BufferGeometry[]) => {
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
};
const STEEL = "#9AA3AD";
// A rubber mat, a flat bench and the rack's two uprights (all one mesh).
const frame = merged([
  painted(new BoxGeometry(4, 0.04, 3).translate(0, 0.02, 0), "#2B2F36"),
  painted(new BoxGeometry(0.45, 0.12, 1.5).translate(0, 0.5, 0.2), "#1D1F24"),
  ...[-0.15, 0.55].map((z) => painted(new BoxGeometry(0.08, 0.45, 0.08).translate(0, 0.22, z), STEEL)),
  ...[-0.6, 0.6].map((x) => painted(new BoxGeometry(0.08, 1.25, 0.08).translate(x, 0.62, -0.45), STEEL)),
]);
const bar = merged([
  painted(new CylinderGeometry(0.025, 0.025, 2, 8).rotateZ(Math.PI / 2), STEEL),
  ...[-0.82, 0.82].map((x) => painted(new CylinderGeometry(0.22, 0.22, 0.08, 14).rotateZ(Math.PI / 2).translate(x, 0, 0), "#C8372D")),
]);
const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true });
const RACKED = 1.2;
const LOCKED = 1.1;

function bestKg(): number | null {
  try {
    const v = Number(localStorage.getItem("gym-best"));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** The gym (M5; rules in ./logic): a bench under the open sky; E starts a set, F lifts on the beat. */
export function GymToy({ toy }: { toy: Toy }) {
  const set = useRef<Set>(init());
  const pressed = useRef(false);
  const seen = useRef(pressCount(...KEYS.fire));
  const best = useRef(bestKg());
  const shown = useRef("");
  const barRef = useRef<Group>(null);

  const flips = useGame((s) => s.toys[toy.id]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else pressed.current = true;
  }, [flips]);
  useEffect(() => () => useGame.getState().setGym(null), []);

  useFrame((_, delta) => {
    const s = set.current;
    const game = useGame.getState();
    const p = bodies.walker?.currPos;
    const presses = pressCount(...KEYS.fire);
    const events = step(s, Math.min(delta, 1 / 20), {
      press: presses > seen.current,
      start: pressed.current,
      away: game.mode.kind !== "walk" || !p || Math.hypot(p.x - toy.button[0], p.z - toy.button[2]) > 4,
    });
    seen.current = presses;
    playEvents(events, { rep: "rep", fail: "fail", done: "lose" });
    pressed.current = false;
    let improved = false;
    if (events.includes("done") && s.reps > 0 && (best.current === null || weight(s) - 5 > best.current)) {
      best.current = weight(s) - 5;
      improved = true;
      try {
        localStorage.setItem("gym-best", String(best.current));
      } catch {
        // Non-persistent is fine.
      }
    }
    const hud = { phase: s.phase, reps: s.reps, fails: s.fails, cursor: Math.round(s.cursor * 100) / 100, zone: zone(s.reps), kg: weight(s), best: best.current, improved };
    const key = JSON.stringify(hud);
    if (key !== shown.current) {
      shown.current = key;
      game.setGym(s.phase === "idle" ? null : hud);
    }
    bodies.toyStates[toy.id] = { phase: ["idle", "lifting", "done"].indexOf(s.phase), reps: s.reps, fails: s.fails };
    // The bar: racked, then down to the chest and pressed up again on every rep (a fail sags it).
    if (barRef.current) {
      const k = s.lift / LIFT;
      const y = s.phase !== "lifting" ? RACKED : LOCKED - Math.sin(k * Math.PI) * 0.4;
      barRef.current.position.y = y;
    }
  });

  return (
    <NearOnly at={toy.button} radius={12}>
      <group position={toy.button}>
        <mesh geometry={frame} material={material} receiveShadow castShadow />
        <group ref={barRef} position={[0, RACKED, -0.45]}>
          <mesh geometry={bar} material={material} castShadow />
        </group>
      </group>
    </NearOnly>
  );
}
