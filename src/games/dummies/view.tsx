import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CylinderCollider, RigidBody } from "@react-three/rapier";
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, MeshBasicMaterial, MeshStandardMaterial, type Group, type Mesh } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bodies, type HitTarget } from "../../core/bodies";
import { useArsenal } from "../../core/arsenal";
import { playEvents } from "../../core/sfx";
import { shelfPoint } from "../../world/arena";
import { DUMMY, damage, dummies, spotsOf, tick, type Dummy } from "./logic";

/** Beside the Smash arena's pad, toward the east end of the shelf. */
const SPOTS = [shelfPoint(-0.56, 0.3), shelfPoint(-0.62, 0.55), shelfPoint(-0.56, 0.8)];
export const YARD_MIDDLE = shelfPoint(-0.59, 0.55);
/** Your swings and shots count for the dummies within this far of the yard's middle (m). */
const YARD_RADIUS = 7;

function painted(g: BufferGeometry, color: string): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  const c = new Color(color);
  for (const a of ["uv", "normal"]) if (out.getAttribute(a)) out.deleteAttribute(a);
  out.setAttribute("color", new Float32BufferAttribute(Array.from({ length: out.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(), 3));
  return out;
}
/** A straw training dummy on a post: origin at the post's foot, its target facing +Z. ~1.7 m tall. */
const dummyGeometry = (() => {
  const g = mergeGeometries([
    painted(new CylinderGeometry(0.06, 0.07, 1.0, 6).translate(0, 0.5, 0), "#7A5232"), // post
    painted(new CylinderGeometry(0.4, 0.4, 0.08, 8).translate(0, 0.04, 0), "#5E4027"), // base
    painted(new CylinderGeometry(0.24, 0.28, 0.62, 8).translate(0, 1.15, 0), "#D9C18A"), // sack body
    painted(new BoxGeometry(0.9, 0.1, 0.1).translate(0, 1.32, 0), "#7A5232"), // cross-arm
    painted(new IcosahedronGeometry(0.17, 0).translate(0, 1.6, 0), "#E3CF95"), // straw head
    painted(new CylinderGeometry(0.15, 0.15, 0.02, 12).rotateX(Math.PI / 2).translate(0, 1.18, 0.27), "#D6453D"), // target
    painted(new CylinderGeometry(0.07, 0.07, 0.025, 10).rotateX(Math.PI / 2).translate(0, 1.18, 0.28), "#F4F1EA"),
  ])!;
  g.computeVertexNormals();
  return g;
})();
const dummyMaterial = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
const barBack = new MeshBasicMaterial({ color: "#1B1B20", transparent: true, opacity: 0.7, depthWrite: false });
const barFill = new MeshBasicMaterial({ color: "#5BD16A" });

/**
 * Training dummies (rules in ./logic): beside the Smash arena, to try whatever you hold
 * (games/fight/arsenal.ts). Your swings and shots come from games/armed, which finds them
 * through `bodies.targets`. HP bars; a dummy knocked down gets back up. Solid (colliders).
 * `paused` while the Smash fight is on.
 */
export function TrainingYard({ paused }: { paused: boolean }) {
  const ds = useRef<Dummy[]>(dummies(SPOTS.map((s): [number, number] => [s[0], s[2]])));
  const groups = useRef<(Group | null)[]>([]);
  const fills = useRef<(Mesh | null)[]>([]);
  const bars = useRef<(Group | null)[]>([]);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  // Your weapons (games/armed) find the standing dummies.
  useEffect(() => {
    let index: number[] = [];
    const target: HitTarget = {
      spots: () => {
        if (pausedRef.current) return (index = []);
        const out = spotsOf(ds.current);
        index = out.index;
        return out.spots;
      },
      hit: (i, hit) => {
        const d = ds.current[index[i] ?? -1];
        return d && d.down === 0 ? damage(d, hit.damage) : null;
      },
    };
    bodies.targets.add(target);
    return () => {
      bodies.targets.delete(target);
      delete bodies.toyStates["training-yard"];
    };
  }, []);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 1 / 20);
    const list = ds.current;
    const events: string[] = [...tick(list, dt)];
    const p = bodies.walker?.currPos;
    const near = Boolean(!paused && p && Math.hypot(p.x - YARD_MIDDLE[0], p.z - YARD_MIDDLE[2]) < YARD_RADIUS);
    playEvents(events, { up: "go" });

    // The dummies: wobbling when hit, lying down when knocked out; HP bars facing you.
    list.forEach((d, i) => {
      const g = groups.current[i];
      if (g) g.rotation.x = d.down > 0 ? -Math.PI / 2 + 0.05 : d.hitAgo < 0.6 ? Math.sin(d.hitAgo * 22) * 0.25 * (1 - d.hitAgo / 0.6) : 0;
      const fill = fills.current[i];
      if (fill) {
        const k = Math.max(0.001, d.hp / DUMMY.hp);
        fill.scale.x = k;
        fill.position.x = -(1 - k) * 0.35;
      }
      const bar = bars.current[i];
      if (bar) {
        bar.visible = d.down === 0;
        bar.quaternion.copy(camera.quaternion);
      }
    });
    bodies.toyStates["training-yard"] = { near: near ? 1 : 0, hp0: list[0]!.hp, hp1: list[1]!.hp, hp2: list[2]!.hp, down: list.filter((d) => d.down > 0).length, pistols: useArsenal.getState().equipped === "pistols" ? 1 : 0 };
  });

  return (
    <group name="training-yard">
      {SPOTS.map((s, i) => (
        <group key={i} position={s} rotation-y={Math.atan2(YARD_MIDDLE[0] - s[0], YARD_MIDDLE[2] - s[2]) + Math.PI}>
          <group ref={(g) => void (groups.current[i] = g)}>
            <mesh geometry={dummyGeometry} material={dummyMaterial} castShadow />
          </group>
          <group ref={(g) => void (bars.current[i] = g)} position={[0, 2.05, 0]}>
            <mesh material={barBack}>
              <planeGeometry args={[0.74, 0.1]} />
            </mesh>
            <mesh ref={(m) => void (fills.current[i] = m)} material={barFill} position={[0, 0, 0.001]}>
              <planeGeometry args={[0.7, 0.07]} />
            </mesh>
          </group>
        </group>
      ))}
      {/* Solid: you can't walk (or lunge) through a dummy. */}
      <RigidBody type="fixed" colliders={false}>
        {SPOTS.map((s, i) => (
          <CylinderCollider key={i} args={[0.85, DUMMY.radius]} position={[s[0], s[1] + 0.85, s[2]]} />
        ))}
      </RigidBody>
    </group>
  );
}
