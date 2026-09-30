import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Matrix4, Quaternion, Vector3 } from "three";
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

const HOLD_OUT = 0.12; // holds sit on the rock
const BODY_OUT = 0.45; // the climber hangs just off it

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
  // The body follows the rock: capsule along the face's "up", chest toward the rock.
  // So it leans back on slabs and hangs out under the overhang.
  const bodyQuat = useMemo(() => {
    const { up, right, out } = pitch.surface.frame(center.x, center.y);
    const basis = new Matrix4().makeBasis(new Vector3(...right), new Vector3(...up), new Vector3(...out));
    return new Quaternion().setFromRotationMatrix(basis);
  }, [pitch, center.x, center.y]);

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
      <mesh position={pitch.surface.point(center.x, center.y - 0.5, BODY_OUT)} quaternion={bodyQuat} castShadow>
        <capsuleGeometry args={[0.3, 0.7, 4, 8]} />
        <meshStandardMaterial color="#C8743A" flatShading />
      </mesh>
    </group>
  );
}

export function climbSeconds(now: number): number {
  return elapsedSeconds({ left: 0, right: 0, ...climbClock }, now);
}
