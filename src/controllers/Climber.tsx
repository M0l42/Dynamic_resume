import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Matrix4, Quaternion, Vector3 } from "three";
import { Avatar } from "../world/Avatar";
import type { AvatarPose } from "../world/avatarPose";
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

const spot = new Vector3();
const HOLD_OUT = 0.12; // holds sit on the rock
const BODY_OUT = 0.3; // the climber hangs just off it
const FOOT_OUT = 0.08; // and its feet smear on it
/**
 * The climber is drawn this much larger than the walker: the routes space their holds for a taller
 * climber (a hand a body-length above the other), further than the walker's arms reach.
 */
const CLIMB_SCALE = 1.45;
/** The avatar's measurements (world m at the walker's size, times CLIMB_SCALE): arm reach from the shoulder, shoulder over pelvis, pelvis over soles. */
const ARM = 0.4;
const TORSO = 0.365;
const PELVIS = 0.68;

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

  // The avatar on the wall: hands on the holds, feet smearing below, the body along the face. Eased, so a
  // grab reaches for its hold instead of snapping to it.
  const pose = useMemo<AvatarPose>(
    () => ({
      origin: new Vector3(),
      quaternion: new Quaternion(),
      pelvis: new Vector3(),
      hands: { left: new Vector3(), right: new Vector3() },
      feet: { left: new Vector3(), right: new Vector3() },
      poles: { handLeft: new Vector3(), handRight: new Vector3(), footLeft: new Vector3(), footRight: new Vector3() },
      scale: CLIMB_SCALE,
    }),
    [],
  );
  const eased = useRef<{ ready: boolean; handL: Vector3; handR: Vector3; shoulder: Vector3 }>({ ready: false, handL: new Vector3(), handR: new Vector3(), shoulder: new Vector3() });
  useEffect(() => {
    bodies.pose = pose;
    return () => {
      if (bodies.pose === pose) bodies.pose = null;
    };
  }, [pose]);
  useFrame((_, delta) => {
    const s = stateRef.current;
    const a = route.holds[s.left]!;
    const b = route.holds[s.right]!;
    // Whichever hold is on the left of the route is the left hand's (a traverse can swap them).
    const [hl, hr] = a.x <= b.x ? [a, b] : [b, a];
    const e = eased.current;
    const k = e.ready ? 1 - Math.exp(-Math.min(delta, 0.1) * 14) : 1;
    e.ready = true;
    const size = CLIMB_SCALE;
    const shoulderY = Math.max(hl.y, hr.y) - ARM * size * 0.8;
    e.handL.lerp(spot.set(...pitch.surface.point(hl.x, hl.y, HOLD_OUT)), k);
    e.handR.lerp(spot.set(...pitch.surface.point(hr.x, hr.y, HOLD_OUT)), k);
    e.shoulder.lerp(spot.set(...pitch.surface.point((hl.x + hr.x) / 2, shoulderY, BODY_OUT)), k);
    const f = pitch.surface.frame((hl.x + hr.x) / 2, shoulderY);
    const up = new Vector3(...f.up);
    const right = new Vector3(...f.right);
    const out = new Vector3(...f.out);
    pose.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right.clone().negate(), up, out.clone().negate()));
    pose.pelvis!.copy(e.shoulder).addScaledVector(up, -TORSO * size);
    pose.origin.copy(pose.pelvis!).addScaledVector(up, -PELVIS * size);
    pose.hands!.left!.copy(e.handL);
    pose.hands!.right!.copy(e.handR);
    // Feet: on the rock below the hips, one a little higher (a smear and a step).
    const px = (hl.x + hr.x) / 2;
    const hipsY = shoulderY - TORSO * size;
    pose.feet!.left!.set(...pitch.surface.point(px - 0.2 * size, hipsY - 0.5 * size, FOOT_OUT));
    pose.feet!.right!.set(...pitch.surface.point(px + 0.2 * size, hipsY - 0.72 * size, FOOT_OUT));
    // Elbows out and down; knees out from the wall.
    pose.poles!.handLeft!.copy(out).multiplyScalar(0.6).addScaledVector(right, -0.5).setY(-0.8);
    pose.poles!.handRight!.copy(out).multiplyScalar(0.6).addScaledVector(right, 0.5).setY(-0.8);
    pose.poles!.footLeft!.copy(out).addScaledVector(right, -0.4);
    pose.poles!.footRight!.copy(out).addScaledVector(right, 0.4);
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
