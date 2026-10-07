import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Avatar } from "../world/Avatar";
import { useRapier } from "@react-three/rapier";
import { Vector3 } from "three";
import { HOLD_OUT, climbPose, type GroundAt, type RockRay } from "./climbPose";
import { bodies } from "../core/bodies";
import { useGame } from "../core/store";
import {
  bodyCenter,
  elapsedSeconds,
  grab,
  initClimb,
  pickInDirection,
  reachableHolds,
  type ClimbState,
} from "../games/climb/logic";
import type { Pitch } from "../world/climbing";
import { hang, move } from "../games/climb/grip";

/** Live climb timer for the HUD prompt, and the grip on a graded problem (null: no grip meter). */
export const climbClock = { startedAt: 0, finishedAt: null as number | null, grip: null as number | null };

/** Your best time on a graded problem (this browser only); null if you haven't sent it. */
export function bestTime(pitchId: string): number | null {
  try {
    const v = Number(localStorage.getItem(`bloc-best:${pitchId}`));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}
function recordTime(pitchId: string, seconds: number): { best: number; improved: boolean } {
  const previous = bestTime(pitchId);
  const improved = previous === null || seconds < previous;
  try {
    if (improved) localStorage.setItem(`bloc-best:${pitchId}`, seconds.toFixed(2));
  } catch {
    // Non-persistent is fine.
  }
  return { best: improved ? seconds : previous!, improved };
}

const BODY_OUT = 0.3; // where the camera looks: just off the rock

/**
 * Climb mode: the walker is unmounted and a climber hangs on one pitch's route. Rules
 * live in games/climb/logic.ts (9A, pure 2D); this component maps them onto the pitch's
 * surface (the flat bouldering wall, or around the mountain) and routes input.
 */
export function Climber({ pitch }: { pitch: Pitch }) {
  const route = pitch.route;
  const [state, setState] = useState<ClimbState>(() => initClimb(route, performance.now()));
  // The live climb state, updated synchronously on every grab. React state only catches
  // up on the next render, so reading it would make two presses in one frame (a player
  // mashing Up, or a slow frame) grab from the same stale position and lose one.
  const stateRef = useRef(state);
  // A graded problem (the bloc park) pumps: hanging and moving drain your grip, jugs give it back.
  const grip = useRef(1);
  const fell = useRef(false);
  const cfg = pitch.grade?.grip;
  const jugs = useMemo(() => new Set(pitch.jugs ?? []), [pitch]);
  const apply = useRef((index: number | null) => {
    if (index === null) return;
    const next = grab(route, stateRef.current, index, performance.now());
    if (next === stateRef.current) return;
    if (cfg) grip.current = move(grip.current, cfg);
    stateRef.current = next;
    setState(next);
  }).current;

  useEffect(() => {
    climbClock.startedAt = state.startedAt;
    climbClock.finishedAt = state.finishedAt;
    if (state.finishedAt !== null && pitch.grade) {
      const seconds = (state.finishedAt - state.startedAt) / 1000;
      const { best, improved } = recordTime(pitch.id, seconds);
      useGame.getState().setClimbNote({ kind: "sent", grade: pitch.grade.name, seconds, best, improved });
    }
    if (state.finishedAt !== null) {
      // Short beat on the top hold, then stand up on the plateau.
      const t = setTimeout(() => useGame.getState().dispatch({ type: "FINISH_CLIMB" }), 600);
      return () => clearTimeout(t);
    }
  }, [state]);

  useEffect(() => {
    bodies.climb = {
      move: (dir) => apply(pickInDirection(route, stateRef.current, dir)),
      route,
      state: () => stateRef.current,
    };
    return () => {
      bodies.climb = null;
    };
  }, [apply, route]);

  const center = bodyCenter(route, state);
  useFrame((_, delta) => {
    if (cfg && stateRef.current.finishedAt === null && !fell.current) {
      const s = stateRef.current;
      grip.current = hang(grip.current, Math.min(delta, 0.1), cfg, jugs.has(s.left) || jugs.has(s.right));
      if (grip.current <= 0) {
        // Pumped out: off the wall, back to its foot.
        fell.current = true;
        useGame.getState().setClimbNote({ kind: "fell", grade: pitch.grade!.name });
        useGame.getState().dispatch({ type: "BACK" });
      }
    }
    climbClock.grip = cfg ? Math.max(0, grip.current) : null;
    bodies.focus.set(...pitch.surface.point(center.x, center.y, BODY_OUT));
    bodies.climbAt.x = center.x;
    bodies.climbAt.y = center.y;
  });

  // The avatar on the wall (./climbPose): hands on the holds, the body hanging from them.
  const climber = useMemo(climbPose, []);
  const { world, rapier } = useRapier();
  const groundAt = useMemo<GroundAt>(() => (x, y, z) => {
    const hit = world.castRay(new rapier.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), 60, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS);
    return hit ? y - hit.timeOfImpact : null;
  }, [world, rapier]);
  useEffect(() => {
    bodies.pose = climber.pose;
    return () => {
      if (bodies.pose === climber.pose) bodies.pose = null;
    };
  }, [climber]);
  // The rock as it really is: a level ray meets the very triangles you see (the mountain's collider is its mesh).
  const rockRay = useMemo<RockRay>(() => (x, y, z, dx, dz, max) => {
    const hit = world.castRay(new rapier.Ray({ x, y, z }, { x: dx, y: 0, z: dz }), max, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS);
    return hit ? hit.timeOfImpact : null;
  }, [world, rapier]);
  useEffect(() => {
    bodies.climbRock = rockRay;
    return () => {
      bodies.climbRock = null;
    };
  }, [rockRay]);
  // The ground the route starts from (one floor, measured once: ledges below a climber high on the mountain aren't one).
  const floor = useMemo(() => {
    const start = route.holds[route.start[0]]!;
    const probe = new Vector3(...pitch.surface.point(start.x, start.y, 0.5));
    return groundAt(probe.x, probe.y, probe.z) ?? -Infinity;
  }, [route, pitch, groundAt]);
  // Every hold's place on the rock: the feet use them too.
  const holdPoints = useMemo(() => route.holds.map((h) => new Vector3(...pitch.surface.point(h.x, h.y, HOLD_OUT))), [route, pitch]);
  useFrame((_, delta) => {
    const s = stateRef.current;
    climber.update(delta, route.holds[s.left]!, route.holds[s.right]!, pitch.surface, floor, rockRay, holdPoints, s.left, s.right);
  });

  const reachable = new Set(reachableHolds(route, state));
  return (
    <group>
      {route.holds.map((h, i) => {
        const held = i === state.left || i === state.right;
        const canGrab = reachable.has(i);
        const isTop = i === route.top;
        const jug = jugs.has(i);
        // Graded problems wear their circuit color (jugs bigger); others the usual palette.
        const color = held ? "#2B303A" : pitch.grade ? pitch.grade.color : isTop ? "#D6453D" : canGrab ? "#FFF4D6" : "#8FA876";
        return (
          <mesh
            key={i}
            position={pitch.surface.point(h.x, h.y, HOLD_OUT)}
            name={`hold-${i}`}
            onClick={(e) => {
              e.stopPropagation();
              if (canGrab) apply(i);
            }}
          >
            <sphereGeometry args={[jug ? 0.27 : canGrab ? 0.2 : 0.15, 8, 6]} />
            <meshStandardMaterial
              color={color}
              emissive={canGrab ? "#F2B880" : "#000000"}
              emissiveIntensity={canGrab ? 0.6 : 0}
              flatShading
            />
          </mesh>
        );
      })}
      <Avatar standalone />
    </group>
  );
}

export function climbSeconds(now: number): number {
  return elapsedSeconds({ left: 0, right: 0, ...climbClock }, now);
}
