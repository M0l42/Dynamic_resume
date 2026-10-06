import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute, MeshStandardMaterial, type BufferGeometry, type Group } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bodies } from "../../core/bodies";
import { KEYS, isDown, pressCount } from "../../core/input";
import { useGame } from "../../core/store";
import { playEvents } from "../../core/sfx";
import { NearOnly } from "../../world/NearOnly";
import type { Toy, Vec3 } from "../../world/worldPlan";
import { PLAN } from "../../world/plan";
import { init as initRun, step as stepRun, timeLeft, type Run } from "./treadmill";
import { LIFT, PER_REP, init, step, weight, zone, type Set } from "./logic";
import { BENCH, PULLUP, SQUAT, stationPose } from "./pose";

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
// A flat bench and the rack's two uprights (all one mesh; the hall's floor is the mat).
const frame = merged([
  painted(new BoxGeometry(0.45, 0.12, 1.5).translate(0, 0.5, 0.2), "#1D1F24"),
  ...[-0.15, 0.55].map((z) => painted(new BoxGeometry(0.08, 0.45, 0.08).translate(0, 0.22, z), STEEL)),
  ...[-0.6, 0.6].map((x) => painted(new BoxGeometry(0.08, 1.25, 0.08).translate(x, 0.62, BENCH.barZ), STEEL)),
]);
const bar = merged([
  painted(new CylinderGeometry(0.025, 0.025, 2, 8).rotateZ(Math.PI / 2), STEEL),
  ...[-0.82, 0.82].map((x) => painted(new CylinderGeometry(0.22, 0.22, 0.08, 14).rotateZ(Math.PI / 2).translate(x, 0, 0), "#C8372D")),
]);
// A pull-up tower: two posts, the bar across the top, dip handles lower down, a foot plate each.
const tower = merged([
  ...[-0.5, 0.5].flatMap((x) => [
    painted(new BoxGeometry(0.2, 2.7, 0.2).translate(x, 1.35, 0), STEEL),
    painted(new BoxGeometry(0.2, 0.06, 1.1).translate(x, 0.03, 0.4), "#1D1F24"),
    painted(new BoxGeometry(0.05, 0.05, 0.7).translate(x * 1.5, 1.15, -0.25), "#1D1F24"),
  ]),
]);
const pullBar = painted(new CylinderGeometry(0.03, 0.03, 1.6, 8).rotateZ(Math.PI / 2), "#C8372D");
const BELT = 1.9;
const STRIPES = 6;
const stripe = new BoxGeometry(0.85, 0.01, 0.12);
const stripeMaterial = new MeshStandardMaterial({ color: "#5A6270", flatShading: true });
const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true });
const RACKED = BENCH.rackedBar;
const LOCKED = BENCH.lockedBar;

type Station = "bench" | "pullup" | "squat" | "treadmill";
type LiftStation = Exclude<Station, "treadmill">;

const BEST_KEY: Record<Station, string> = { bench: "gym-best", pullup: "gym-best-pullups", squat: "gym-best-squat", treadmill: "gym-best-treadmill" };
function bestScore(kind: Station): number | null {
  try {
    const v = Number(localStorage.getItem(BEST_KEY[kind]));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** A set's score: the heaviest bar lifted (bench), or the pull-ups done. */
const scoreOf = (kind: LiftStation, s: Set) => (kind === "pullup" ? s.reps : weight(s) - PER_REP);

/** One station of the gym hall (M6; the hall is world/GymBuilding): a lift on the beat (./logic) or a treadmill run (./treadmill). */
export function GymToy({ toy }: { toy: Toy }) {
  const station = PLAN.gym?.stations.find((st) => st.id === toy.id);
  if (!station) return null;
  return station.kind === "treadmill" ? <TreadmillStation toy={toy} yaw={station.yaw} at={station.at} /> : <LiftStation toy={toy} kind={station.kind} at={station.at} yaw={station.yaw} />;
}

function LiftStation({ toy, kind, at, yaw }: { toy: Toy; kind: LiftStation; at: Vec3; yaw: number }) {
  const set = useRef<Set>(init());
  const pressed = useRef(false);
  const seen = useRef(pressCount(...KEYS.fire));
  const best = useRef(bestScore(kind));
  const shown = useRef("");
  const barRef = useRef<Group>(null);
  const poseOf = useMemo(() => stationPose(kind, { at, yaw }), [kind, at, yaw]);
  const posing = useRef(false);

  const flips = useGame((s) => s.toys[toy.id]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else pressed.current = true;
  }, [flips]);
  useEffect(
    () => () => {
      useGame.getState().setGym(null);
      if (posing.current) bodies.pose = null;
    },
    [],
  );

  useFrame((_, delta) => {
    const s = set.current;
    const game = useGame.getState();
    const p = bodies.walker?.currPos;
    const presses = pressCount(...KEYS.fire);
    const events = step(s, Math.min(delta, 1 / 20), {
      press: presses > seen.current,
      start: pressed.current,
      // Walking away ends the set; so does a move key, since the avatar is held on the station.
      away: game.mode.kind !== "walk" || !p || Math.hypot(p.x - toy.button[0], p.z - toy.button[2]) > 4 || isDown(...KEYS.forward, ...KEYS.backward, ...KEYS.left, ...KEYS.right),
    });
    seen.current = presses;
    playEvents(events, { rep: "rep", fail: "fail", done: "lose" });
    pressed.current = false;
    let improved = false;
    if (events.includes("done") && s.reps > 0 && (best.current === null || scoreOf(kind, s) > best.current)) {
      best.current = scoreOf(kind, s);
      improved = true;
      try {
        localStorage.setItem(BEST_KEY[kind], String(best.current));
      } catch {
        // Non-persistent is fine.
      }
    }
    const hud = { station: kind, phase: s.phase, reps: s.reps, fails: s.fails, cursor: Math.round(s.cursor * 100) / 100, zone: zone(s.reps), kg: weight(s), best: best.current, improved };
    const key = JSON.stringify(hud);
    if (key !== shown.current) {
      shown.current = key;
      game.setGym(s.phase === "idle" ? null : hud);
    }
    bodies.toyStates[toy.id] = { phase: ["idle", "lifting", "done"].indexOf(s.phase), reps: s.reps, fails: s.fails };
    // The rep: down and back up over the lift (a fail goes the same way: it just doesn't count). The avatar
    // is on the station for as long as the set lasts; the bar follows its hands.
    const lifting = s.phase === "lifting";
    const rep = lifting ? Math.sin((s.lift / LIFT) * Math.PI) : 0;
    if (lifting) {
      bodies.pose = poseOf(rep, 0);
      posing.current = true;
    } else if (posing.current) {
      bodies.pose = null;
      posing.current = false;
    }
    if (barRef.current) {
      if (kind === "bench") barRef.current.position.y = lifting ? LOCKED - rep * BENCH.barDrop : RACKED;
      else if (kind === "squat") barRef.current.position.y = SQUAT.bar - (lifting ? rep * SQUAT.drop * 0.95 : 0);
      else barRef.current.position.y = PULLUP.bar;
    }
  });

  return (
    <NearOnly at={toy.button} radius={20}>
      <group position={at} rotation-y={yaw}>
        {kind === "squat" ? (
          <group ref={barRef} position={[0, SQUAT.bar, 0]}>
            <mesh geometry={bar} material={material} castShadow />
          </group>
        ) : kind === "bench" ? (
          <>
            <mesh geometry={frame} material={material} receiveShadow castShadow />
            <group ref={barRef} position={[0, RACKED, BENCH.barZ]}>
              <mesh geometry={bar} material={material} castShadow />
            </group>
          </>
        ) : (
          <>
            <mesh geometry={tower} material={material} receiveShadow castShadow />
            <group ref={barRef} position={[0, PULLUP.bar, 0]}>
              <mesh geometry={pullBar} material={material} castShadow />
            </group>
          </>
        )}
      </group>
    </NearOnly>
  );
}

/** A treadmill: E starts the 30 s run, tap F fast; the belt's stripes scroll at your speed. */
function TreadmillStation({ toy, at, yaw }: { toy: Toy; at: Vec3; yaw: number }) {
  const run = useRef<Run>(initRun());
  const pressed = useRef(false);
  const seen = useRef(pressCount(...KEYS.fire));
  const best = useRef(bestScore("treadmill"));
  const shown = useRef("");
  const stripes = useRef<Group>(null);
  const poseOf = useMemo(() => stationPose("treadmill", { at, yaw }), [at, yaw]);
  const posing = useRef(false);
  const flips = useGame((s) => s.toys[toy.id]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else pressed.current = true;
  }, [flips]);
  useEffect(
    () => () => {
      useGame.getState().setGym(null);
      if (posing.current) bodies.pose = null;
    },
    [],
  );

  useFrame((_, delta) => {
    const r = run.current;
    const game = useGame.getState();
    const p = bodies.walker?.currPos;
    const presses = pressCount(...KEYS.fire);
    const events = stepRun(r, Math.min(delta, 1 / 20), {
      press: presses > seen.current,
      start: pressed.current,
      away: game.mode.kind !== "walk" || !p || Math.hypot(p.x - toy.button[0], p.z - toy.button[2]) > 2.5 || isDown(...KEYS.forward, ...KEYS.backward, ...KEYS.left, ...KEYS.right),
    });
    seen.current = presses;
    playEvents(events, { start: "rep", done: "lose" });
    pressed.current = false;
    let improved = false;
    const metres = Math.round(r.dist);
    if (events.includes("done") && metres > 0 && (best.current === null || metres > best.current)) {
      best.current = metres;
      improved = true;
      try {
        localStorage.setItem(BEST_KEY.treadmill, String(metres));
      } catch {
        // Non-persistent is fine.
      }
    }
    const hud = { station: "treadmill" as const, run: { kmh: Math.round(r.speed * 3.6), m: metres, left: Math.ceil(timeLeft(r)) }, phase: r.phase === "running" ? ("lifting" as const) : r.phase, reps: 0, fails: 0, cursor: 0, zone: 0, kg: 0, best: best.current, improved };
    const key = JSON.stringify(hud);
    if (key !== shown.current) {
      shown.current = key;
      game.setGym(r.phase === "idle" ? null : hud);
    }
    bodies.toyStates[toy.id] = { phase: ["idle", "running", "done"].indexOf(r.phase), dist: metres };
    // You run in place on the belt, at its speed.
    if (r.phase === "running") {
      bodies.pose = poseOf(0, r.speed);
      posing.current = true;
    } else if (posing.current) {
      bodies.pose = null;
      posing.current = false;
    }
    // The belt: light stripes slide toward you and wrap round.
    stripes.current?.children.forEach((c, i) => {
      c.position.z = ((((i / STRIPES) * BELT - (r.dist % BELT)) % BELT) + BELT) % BELT - BELT / 2;
    });
  });

  return (
    <NearOnly at={toy.button} radius={20}>
      <group position={at} rotation-y={yaw}>
        <group ref={stripes} position={[0, 0.105, 0]}>
          {Array.from({ length: STRIPES }, (_, i) => (
            <mesh key={i} geometry={stripe} material={stripeMaterial} />
          ))}
        </group>
      </group>
    </NearOnly>
  );
}
