import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, BufferGeometry, Color, Line, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, LineBasicMaterial, MeshBasicMaterial, MeshStandardMaterial, Vector3, type Group, type Mesh } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bodies } from "../../core/bodies";
import { useArsenal } from "../../core/arsenal";
import { KEYS, TOUCH, buttonDown, isDown, pressCount } from "../../core/input";
import { playEvents } from "../../core/sfx";
import { useGame } from "../../core/store";
import { shelfPoint } from "../../world/arena";
import { kitOf } from "../fight/arsenal";
import { chargeScale, clipOf, dodgeTurn, fighter, motion, moveScale, step as stepFighter, striking, type Fighter } from "../fight/fighter";
import { DUMMY, dummies, shootAt, swingAt, tick, type Dummy } from "./logic";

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
const tracerMaterial = new LineBasicMaterial({ color: "#FFE08A" });

/**
 * Training dummies (rules in ./logic): beside the Smash arena, to try whatever you hold
 * (games/fight/arsenal.ts). Near them, F swings your weapon on the fight core (tap for the
 * combo, hold for the heavy; Q rolls, V blocks), or shoots with the pistols. HP bars; a dummy
 * knocked down gets back up. `paused` while the Smash fight is on.
 */
export function TrainingYard({ paused }: { paused: boolean }) {
  const ds = useRef<Dummy[]>(dummies(SPOTS.map((s): [number, number] => [s[0], s[2]])));
  const me = useRef<Fighter>(fighter(kitOf(useArsenal.getState().equipped)));
  const groups = useRef<(Group | null)[]>([]);
  const fills = useRef<(Mesh | null)[]>([]);
  const bars = useRef<(Group | null)[]>([]);
  const tracerLine = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(new Float32Array(6), 3));
    const l = new Line(g, tracerMaterial);
    l.visible = false;
    l.frustumCulled = false;
    return l;
  }, []);
  const tracer = useRef<Line>(tracerLine);
  const tracerLeft = useRef(0);
  const shots = useRef(0);
  const seenTaps = useRef(pressCount(...KEYS.fire));
  const seenDodges = useRef(pressCount(...KEYS.dodge));
  const ownsFight = useRef(false);
  const target = useMemo(() => new Vector3(), []);
  const tracerPoints = useMemo(() => new Float32Array(6), []);

  useEffect(
    () => () => {
      if (ownsFight.current) bodies.fight = null;
      delete bodies.toyStates["training-yard"];
    },
    [],
  );

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 1 / 20);
    const list = ds.current;
    const events: string[] = [...tick(list, dt)];
    const game = useGame.getState();
    const p = bodies.walker?.currPos;
    const equipped = useArsenal.getState().equipped;
    const near = Boolean(!paused && game.mode.kind === "walk" && game.carrying === null && p && Math.hypot(p.x - YARD_MIDDLE[0], p.z - YARD_MIDDLE[2]) < YARD_RADIUS);
    const taps = pressCount(...KEYS.fire);
    const dodges = pressCount(...KEYS.dodge);
    const yaw = bodies.walkYaw;
    const facing: [number, number] = [-Math.sin(yaw), -Math.cos(yaw)];

    // Your moves follow what you hold.
    const kit = kitOf(equipped);
    if (me.current.kit !== kit && me.current.state.kind === "idle") me.current = fighter(kit);
    const f = me.current;
    if (near && p && equipped === "pistols") {
      // Pistols: each press is a shot along where you face.
      if (taps > seenTaps.current) {
        const shot = shootAt(list, [p.x, p.z], facing);
        events.push(shot.result ?? "shoot");
        shots.current++;
        const end = shot.index >= 0 ? list[shot.index]!.at : ([p.x + facing[0] * 15, p.z + facing[1] * 15] as [number, number]);
        tracerPoints.set([p.x + facing[0] * 0.5, p.y + 0.4, p.z + facing[1] * 0.5, end[0], p.y + 0.5, end[1]]);
        tracerLeft.current = 0.08;
      }
    } else if (near && p) {
      const ax = (isDown(...KEYS.right) ? 1 : 0) - (isDown(...KEYS.left) ? 1 : 0);
      const az = (isDown(...KEYS.forward) ? 1 : 0) - (isDown(...KEYS.backward) ? 1 : 0);
      f.pos = [p.x, p.z];
      f.facing = facing;
      events.push(
        ...stepFighter(f, dt, {
          attack: isDown(...KEYS.fire) || buttonDown(TOUCH.fire) || taps > seenTaps.current,
          block: isDown(...KEYS.block) || buttonDown(TOUCH.block),
          dodge: dodges > seenDodges.current || buttonDown(TOUCH.dodge),
          dir: [facing[0] * az - facing[1] * ax, facing[1] * az + facing[0] * ax],
        }),
      );
      const strike = striking(f);
      if (strike && f.state.kind === "attack") {
        const hits = swingAt(list, f, strike.move, chargeScale(strike.move, strike.charge));
        if (hits.length) f.state.hit = true;
        events.push(...hits);
      }
    }
    seenTaps.current = taps;
    seenDodges.current = dodges;

    // While your moves play (a swing, a roll, a block): your body follows them, facing ahead.
    if (near && p && equipped !== "pistols" && f.state.kind !== "idle") {
      target.set(p.x + facing[0] * 3, p.y, p.z + facing[1] * 3);
      const c = clipOf(f);
      bodies.fight = {
        target,
        forced: f.state.kind === "stun" || f.state.kind === "broken" ? null : motion(f),
        moveScale: moveScale(f),
        clip: c ? ("loop" in c ? { clip: c.clip } : { clip: c.clip, progress: c.progress }) : null,
        turn: dodgeTurn(f) ?? 0,
      };
      ownsFight.current = true;
    } else if (ownsFight.current) {
      bodies.fight = null;
      ownsFight.current = false;
    }
    if (!near && f.state.kind !== "idle") me.current = fighter(kit);
    playEvents(events, { swing: "swing", dodge: "swing", hit: "hit", down: "ko", shoot: "swing", up: "go" });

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
    const tr = tracer.current;
    if (tr) {
      tracerLeft.current = Math.max(0, tracerLeft.current - dt);
      tr.visible = tracerLeft.current > 0;
      const attr = tr.geometry.getAttribute("position");
      (attr.array as Float32Array).set(tracerPoints);
      attr.needsUpdate = true;
    }
    bodies.toyStates["training-yard"] = { near: near ? 1 : 0, hp0: list[0]!.hp, hp1: list[1]!.hp, hp2: list[2]!.hp, down: list.filter((d) => d.down > 0).length, shots: shots.current, pistols: equipped === "pistols" ? 1 : 0 };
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
      <primitive object={tracerLine} />
    </group>
  );
}
