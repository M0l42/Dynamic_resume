import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute, MeshStandardMaterial, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bodies } from "../../core/bodies";
import { useGame } from "../../core/store";
import { playEvents } from "../../core/sfx";
import { NearOnly } from "../../world/NearOnly";
import { PARKOUR_BOXES, parkourFrame, parkourPoint, type Toy } from "../../world/worldPlan";
import { COURSE, LENGTH, init, step, type Run } from "./logic";

function painted(g: BufferGeometry, color: string): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  const c = new Color(color);
  for (const a of ["uv", "normal"]) if (out.getAttribute(a)) out.deleteAttribute(a);
  out.setAttribute("color", new Float32BufferAttribute(Array.from({ length: out.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(), 3));
  return out;
}
const COLORS = { crate: "#B07A45", beam: "#9AA3AD", finish: "#4CC46A" } as const;
const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true });

function bestTime(): number | null {
  try {
    const v = Number(localStorage.getItem("parkour-best"));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** The parkour course (M5; rules in ./logic): its pieces as one mesh, a start pad, and the clock. */
export function ParkourToy({ toy }: { toy: Toy }) {
  const run = useRef<Run>(init());
  const pressed = useRef(false);
  const best = useRef(bestTime());
  const shown = useRef("");
  const geometry = useMemo(() => {
    const g = mergeGeometries([
      ...PARKOUR_BOXES.map((b, i) => painted(new BoxGeometry(...b.size).rotateY(b.yaw).translate(...b.center), COLORS[COURSE[i]!.kind])),
      painted(new CylinderGeometry(1.1, 1.2, 0.16, 16).translate(toy.button[0], 0.08, toy.button[2]), "#2B303A"),
    ]);
    g.computeVertexNormals();
    return g;
  }, [toy.button]);

  const flips = useGame((s) => s.toys[toy.id]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else pressed.current = true;
  }, [flips]);
  useEffect(() => () => useGame.getState().setParkour(null), []);

  useFrame((_, delta) => {
    const r = run.current;
    const game = useGame.getState();
    const p = bodies.walker?.currPos;
    const [s, side] = p ? parkourFrame(p.x, p.z) : [0, 0];
    const events = step(r, Math.min(delta, 1 / 20), {
      s,
      side,
      y: p?.y ?? 0,
      start: pressed.current,
      away: game.mode.kind !== "walk" || !p || Math.abs(side) > 6 || s < -6 || s > LENGTH + 6,
    });
    pressed.current = false;
    playEvents(events, { go: "go", finish: "win", fell: "fail" });
    let improved = false;
    if (events.includes("finish") && r.time !== null && (best.current === null || r.time < best.current)) {
      best.current = r.time;
      improved = true;
      try {
        localStorage.setItem("parkour-best", r.time.toFixed(2));
      } catch {
        // Non-persistent is fine.
      }
    }
    const hud = { phase: r.phase, t: Math.floor(r.t * 10) / 10, time: r.time, best: best.current, improved };
    const key = JSON.stringify(hud);
    if (key !== shown.current) {
      shown.current = key;
      game.setParkour(r.phase === "idle" ? null : hud);
    }
    bodies.toyStates[toy.id] = { phase: ["idle", "running", "done", "fell"].indexOf(r.phase) };
  });

  return (
    <NearOnly at={parkourPoint(LENGTH / 2)} radius={45}>
      <mesh geometry={geometry} material={material} castShadow receiveShadow />
    </NearOnly>
  );
}
