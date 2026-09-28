import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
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
import { WALL, WALL_ROUTE } from "../world/layout";

const [wallX] = WALL.center;
const toWorld = (x: number, y: number, dz = 0): [number, number, number] => [wallX + x, y, WALL.faceZ + dz];

/** Live climb timer for the HUD prompt; null when not climbing. */
export const climbClock = { startedAt: 0, finishedAt: null as number | null };

/**
 * Climb mode: the walker is unmounted and a climber hangs on the route holds.
 * Rules live in games/climb/logic.ts (9A); this component only renders and routes input.
 */
export function Climber() {
  const [state, setState] = useState<ClimbState>(() => initClimb(WALL_ROUTE, performance.now()));
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    climbClock.startedAt = state.startedAt;
    climbClock.finishedAt = state.finishedAt;
    if (state.finishedAt !== null) {
      // Short beat on the top hold, then stand up on the ledge.
      const t = setTimeout(() => useGame.getState().dispatch({ type: "FINISH_CLIMB" }), 600);
      return () => clearTimeout(t);
    }
  }, [state]);

  useEffect(() => {
    const tryGrab = (index: number | null) => {
      if (index === null) return;
      setState((s) => grab(WALL_ROUTE, s, index, performance.now()));
    };
    bodies.climb = { move: (dir) => tryGrab(pickInDirection(WALL_ROUTE, stateRef.current, dir)) };
    return () => {
      bodies.climb = null;
    };
  }, []);

  const center = bodyCenter(WALL_ROUTE, state);
  useFrame(() => {
    bodies.focus.set(...toWorld(center.x, center.y, 0.5));
  });

  const reachable = new Set(reachableHolds(WALL_ROUTE, state));
  return (
    <group>
      {WALL_ROUTE.holds.map((h, i) => {
        const held = i === state.left || i === state.right;
        const canGrab = reachable.has(i);
        const isTop = i === WALL_ROUTE.top;
        return (
          <mesh
            key={i}
            position={toWorld(h.x, h.y, 0.12)}
            name={`hold-${i}`}
            onClick={(e) => {
              e.stopPropagation();
              if (canGrab) setState((s) => grab(WALL_ROUTE, s, i, performance.now()));
            }}
          >
            <sphereGeometry args={[canGrab ? 0.2 : 0.15, 8, 6]} />
            <meshStandardMaterial
              color={held ? "#2B303A" : isTop ? "#D6453D" : canGrab ? "#FFF4D6" : "#8FA876"}
              emissive={canGrab ? "#F2B880" : "#000000"}
              emissiveIntensity={canGrab ? 0.6 : 0}
              flatShading
            />
          </mesh>
        );
      })}
      <mesh position={toWorld(center.x, center.y - 0.6, 0.45)} castShadow>
        <capsuleGeometry args={[0.3, 0.7, 4, 8]} />
        <meshStandardMaterial color="#C8743A" flatShading />
      </mesh>
    </group>
  );
}

export function climbSeconds(now: number): number {
  return elapsedSeconds({ left: 0, right: 0, ...climbClock }, now);
}
