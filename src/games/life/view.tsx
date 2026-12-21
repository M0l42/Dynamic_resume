import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type InstancedMesh } from "three";
import { bodies, type HitTarget } from "../../core/bodies";
import { useGame } from "../../core/store";
import { PALETTE } from "../../world/Environment";
import type { Toy } from "../../world/worldPlan";
import { halve, init, population, step, strikeCells, type Life } from "./logic";

/** Cells across the grid, and generations per second while it runs. */
export const LIFE_SIZE = 24;
const GENERATIONS_PER_SECOND = 6;

const cellMaterial = new MeshStandardMaterial({ color: PALETTE.workshop, emissive: new Color(PALETTE.workshop), emissiveIntensity: 0.6, flatShading: true });

/**
 * The Game of Life floor (M3): the grid set piece's live cells, one instanced mesh. Off,
 * it shows where it stopped (the opening pattern at first); its button (E) runs it at a
 * few generations a second. The rules are ./logic.ts.
 */
export function LifeFloor({ toy }: { toy: Toy }) {
  const running = useGame((s) => Boolean(s.toys[toy.id]));
  const ref = useRef<InstancedMesh>(null);
  const life = useRef<Life>(init(LIFE_SIZE));
  const clock = useRef(0);
  const { center, size, yaw } = toy.building!.box;
  const [w, h] = [size[0], size[1]];
  const cell = w / LIFE_SIZE;

  // Every cell's place is fixed; alive or dead only changes its scale.
  const slots = useMemo(() => {
    const m = new Matrix4();
    const q = new Quaternion();
    return Array.from({ length: LIFE_SIZE * LIFE_SIZE }, (_, i) => {
      const x = i % LIFE_SIZE;
      const y = Math.floor(i / LIFE_SIZE);
      return m.compose(new Vector3(-w / 2 + (x + 0.5) * cell, -h / 2 + 0.1, -w / 2 + (y + 0.5) * cell), q, new Vector3(1, 1, 1)).clone();
    });
  }, [w, h, cell]);

  const paint = () => {
    const mesh = ref.current;
    if (!mesh) return;
    const hidden = new Matrix4().makeScale(0, 0, 0);
    life.current.cells.forEach((c, i) => mesh.setMatrixAt(i, c ? slots[i]! : hidden));
    mesh.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(paint, [slots]);

  // The gauntlet's snap takes half the live cells.
  useEffect(() => {
    const target = () => {
      const before = population(life.current);
      life.current = halve(life.current);
      paint();
      return before - population(life.current);
    };
    bodies.snapTargets.add(target);
    // Your weapons (games/armed): a swing on the floor paints cells (the brush) or clears them.
    const struck: HitTarget = {
      spots: () => [],
      hit: () => null,
      ground: (point, hit) => {
        const dx = point[0] - center[0];
        const dz = point[1] - center[2];
        const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
        // Into the grid's frame (its group is turned by `yaw` about Y).
        const lx = c * dx - s * dz;
        const lz = s * dx + c * dz;
        const x = Math.floor((lx + w / 2) / cell);
        const y = Math.floor((lz + w / 2) / cell);
        if (x < 0 || y < 0 || x >= LIFE_SIZE || y >= LIFE_SIZE) return null;
        const brush = hit.weapon === "brush";
        const fx = c * hit.dir[0] - s * hit.dir[1];
        const fz = s * hit.dir[0] + c * hit.dir[1];
        life.current = strikeCells(life.current, x, y, brush, [fx, fz]);
        paint();
        bodies.toyStates[toy.id] = { ...bodies.toyStates[toy.id], population: population(life.current) };
        return brush ? "paint" : "hit";
      },
    };
    bodies.targets.add(struck);
    return () => {
      bodies.snapTargets.delete(target);
      bodies.targets.delete(struck);
    };
  });

  useFrame((_, delta) => {
    if (!running) return;
    clock.current += delta;
    if (clock.current < 1 / GENERATIONS_PER_SECOND) return;
    clock.current = 0;
    life.current = step(life.current);
    bodies.toyStates[toy.id] = { generation: life.current.generation, population: population(life.current) };
    paint();
  });

  return (
    <group name="life-floor" position={center} rotation-y={yaw}>
      <instancedMesh ref={ref} args={[undefined, cellMaterial, LIFE_SIZE * LIFE_SIZE]} frustumCulled={false}>
        <boxGeometry args={[cell * 0.84, 0.1, cell * 0.84]} />
      </instancedMesh>
    </group>
  );
}
