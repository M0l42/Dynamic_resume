import { playEvents } from "../../core/sfx";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, Color, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type Group, type InstancedMesh } from "three";
import { bodies } from "../../core/bodies";
import { KEYS, TOUCH, buttonDown, isDown } from "../../core/input";
import { useGame, type FightHud } from "../../core/store";
import { useArsenal } from "../../core/arsenal";
import { PLAN } from "../../world/plan";
import { SNAKE_CELL, valleyMap } from "../../world/snakeMap";
import { NearOnly } from "../../world/NearOnly";
import { holdInHand, useArmAim } from "../../world/Arm";
import type { Toy } from "../../world/worldPlan";
import { PLAYER_HP, SLAM_LANDS, SLAM_TIME, WAKE_UP, isFree, nextRound, snap, standing, start, step, type Fight } from "./logic";

// The high school game's colors: a blue post, a yellow head, a red arm.
const COLORS = ["#1F3FD6", "#F2D32C", "#D8262B"].map((c) => new Color(c));
const DUST = new Color("#8A7F74");
const MAX_BULLETS = 48;
const BULLET_Y = 1.05;
const BOSS_SCALE = 1.4;
/** Where your arms meet the pistols (the avatar's frame: capsule center, -Z ahead). */


// One shape for every barrier (meters at scale 1). The arm stands up from its hinge on the
// side of the yellow head, its foot around the head's middle, like the original game's.
const GEOMETRY = [
  new BoxGeometry(0.28, 1.8, 0.28).translate(0, 0.9, 0),
  new BoxGeometry(0.55, 0.36, 0.55).translate(0, 1.98, 0),
  new BoxGeometry(0.2, 1.6, 0.2).translate(0, 0.72, 0), // foot just below the hinge
];
const HINGE = new Vector3(-0.375, 1.98, 0);

const gunMaterial = new MeshStandardMaterial({ color: "#111214", roughness: 0.6, flatShading: true });
const bulletMaterial = new MeshStandardMaterial({ color: "#FFE9A0", emissive: new Color("#FFC940"), emissiveIntensity: 1.4 });
const dormantMaterials = COLORS.map((color) => new MeshStandardMaterial({ color, flatShading: true }));
// Fighting barriers are instanced: their colors (and hit flashes) are per instance.
const fightMaterials = COLORS.map(() => new MeshStandardMaterial({ color: "#FFFFFF", flatShading: true }));

/**
 * The barrier (a secret, next to the "first 3D game" crystal): still until you press E
 * beside it, then it wakes and hops after you, arm to the sky; you shoot it down. Win
 * and the next fight is a herd, doubling with each win. Rules: ./logic.ts; HUD: ui/FightHud.tsx.
 */
export function BarrierToy({ toy }: { toy: Toy }) {
  const on = useGame((s) => Boolean(s.toys[toy.id]));
  return (
    <>
      <PrewarmValley toy={toy} />
      {on ? (
        <LiveFight toy={toy} />
      ) : (
        <NearOnly at={toy.button}>
          <group position={toy.button} scale={BOSS_SCALE}>
            <mesh geometry={GEOMETRY[0]} material={dormantMaterials[0]} castShadow />
            <mesh geometry={GEOMETRY[1]} material={dormantMaterials[1]} castShadow />
            <mesh geometry={GEOMETRY[2]} material={dormantMaterials[2]} position={HINGE} castShadow />
          </group>
        </NearOnly>
      )}
    </>
  );
}

/**
 * The fight paths round the valley's obstacles (the snake's map, ~0.2 s to build): build it
 * in idle time as you come near, so pressing E doesn't stall a frame.
 */
function PrewarmValley({ toy }: { toy: Toy }) {
  const asked = useRef(false);
  useFrame(() => {
    const p = bodies.walker?.currPos;
    if (asked.current || !p || Math.hypot(p.x - toy.button[0], p.z - toy.button[2]) > 45) return;
    asked.current = true;
    const build = () => void valleyMap(PLAN);
    if (typeof requestIdleCallback === "function") requestIdleCallback(build, { timeout: 2000 });
    else setTimeout(build, 0);
  });
  return null;
}

/**
 * How far the arm tips forward from upright through a slam (t: 0..1), in radians: a small
 * tilt back (the warning), a fast drop to level onto you (it lands at SLAM_LANDS), then up again.
 */
function armDrop(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  const back = 0.35;
  const tilt = SLAM_LANDS * 0.45;
  if (t < tilt) return -back * Math.sin((t / tilt) * (Math.PI / 2));
  if (t < SLAM_LANDS) {
    const u = (t - tilt) / (SLAM_LANDS - tilt);
    return -back + (Math.PI / 2 + back) * u * u;
  }
  return (Math.PI / 2) * (1 - (t - SLAM_LANDS) / (1 - SLAM_LANDS));
}

function hudOf(f: Fight): FightHud {
  return {
    round: f.round,
    playerHp: f.playerHp,
    maxHp: PLAYER_HP,
    barriers: f.barriers.map((b) => Math.max(0, b.hp) / b.maxHp),
    result: f.result,
  };
}

/** Arm directions while shooting (props' frame, -Z ahead): out in front, a touch apart. */
const AIM_LEFT: [number, number, number] = [-0.16, 0.0, -1];
const AIM_RIGHT: [number, number, number] = [0.16, 0.0, -1];
/** The pistols were modeled for a bigger body: shrunk to sit in this avatar's hand. */
const GUN_SCALE = 0.55;
/** The pistol's origin sits this far (props' frame) from the palm, so its grip (0.1 below the origin, scaled) is in the hand. */
const GUN_IN_HAND: [number, number, number] = [0, 0.1 * GUN_SCALE, -0.05 * GUN_SCALE];

function LiveFight({ toy }: { toy: Toy }) {
  const gauntletOn = useGame((s) => s.gauntlet !== null);
  const [initial] = useState(() => {
    const p = bodies.walker?.currPos;
    const home: [number, number] = [toy.button[0], toy.button[2]];
    // The valley's obstacles (the snake's map): barriers path round them, never through.
    const valley = valleyMap(PLAN);
    const nav = { cols: valley.grid.cols, rows: valley.grid.rows, blocked: valley.grid.blocked, origin: valley.origin, cell: SNAKE_CELL };
    return start(nextRound(useGame.getState().fightWins), home, p ? [p.x, p.z] : home, nav);
  });
  const fight = useRef<Fight>(initial);
  const count = initial.barriers.length;
  const scale = initial.round <= 1 ? BOSS_SCALE : 1;
  const shown = useRef("");
  const parts = useRef<(InstancedMesh | null)[]>([]);
  const gunL = useRef<Group>(null);
  const gunR = useRef<Group>(null);
  // Both arms out ahead, each with its pistol (the gauntlet, when worn, is the left arm and aims itself).
  useArmAim("left", gauntletOn ? null : AIM_LEFT);
  useArmAim("right", AIM_RIGHT);
  const bullets = useRef<InstancedMesh>(null);
  /** Each barrier's heading, kept once it's down so it topples where it faced. */
  const yaws = useRef<number[]>([]).current;

  useLayoutEffect(() => {
    useGame.getState().setFight(hudOf(fight.current));
    // The gauntlet's snap: half of them turn to dust.
    const snapped = () => snap(fight.current);
    bodies.snapTargets.add(snapped);
    return () => {
      bodies.snapTargets.delete(snapped);
      delete bodies.toyStates[toy.id];
    };
  }, [toy.id]);

  const scratch = useMemo(
    () => ({
      base: new Matrix4(),
      part: new Matrix4(),
      turn: new Matrix4(),
      tip: new Matrix4(),
      hinge: new Matrix4().makeTranslation(HINGE.x, HINGE.y, HINGE.z),
      hidden: new Matrix4().makeScale(0, 0, 0),
      q: new Quaternion(),
      at: new Vector3(),
      one: new Vector3(1, 1, 1),
      color: new Color(),
      white: new Color("#FFFFFF"),
    }),
    [],
  );

  useFrame(({ clock }, delta) => {
    const game = useGame.getState();
    const f = fight.current;
    const p = bodies.walker?.currPos;
    const dt = Math.min(delta, 1 / 20);
    // Driving off, reading a panel or climbing ends it: the barrier gives up.
    if (game.mode.kind !== "walk" || !p) f.result ??= "gave-up";
    else {
      const yaw = bodies.walkYaw;
      const events = step(f, dt, {
        player: [p.x, p.z],
        facing: [-Math.sin(yaw), -Math.cos(yaw)],
        // You can't shoot while you concentrate on the gauntlet.
        fire: (isDown(...KEYS.fire) || buttonDown(TOUCH.fire)) && !isDown(...KEYS.focus) && !buttonDown(TOUCH.focus),
      });
      if (events.includes("won")) {
      game.winFight();
      useArsenal.getState().unlock("pistols");
    }
      playEvents(events, { hit: "hit", down: "ko", hurt: "hurt", won: "win", lost: "lose" });
    }

    const hud = hudOf(f);
    const key = JSON.stringify(hud);
    if (key !== shown.current) {
      shown.current = key;
      game.setFight(hud);
    }
    const up = standing(f);
    bodies.toyStates[toy.id] = {
      round: f.round,
      playerHp: f.playerHp,
      standing: up.length,
      hp: f.barriers.reduce((sum, b) => sum + Math.max(0, b.hp), 0),
      // Where the first one standing is (the e2e test kites it).
      bx: up[0]?.x ?? 0,
      bz: up[0]?.z ?? 0,
      // How many stand inside something solid (never, they path round).
      inside: up.filter((b) => !isFree(f.nav, b.x, b.z)).length,
    };
    if (f.result) {
      game.setToy(toy.id, false);
      return;
    }

    // Barriers: face you, hop along, flash when hit, slam the arm, topple when beaten.
    const { base, part, turn, tip, hinge, hidden, q, at, one, color, white } = scratch;
    f.barriers.forEach((b, i) => {
      const gone = b.down >= 1.8;
      if (b.down < 0 && p) yaws[i] = Math.atan2(p.x - b.x, p.z - b.z);
      const hop = b.down < 0 && f.age > WAKE_UP ? Math.abs(Math.sin(clock.elapsedTime * 12 + i)) * 0.3 : 0;
      // Beaten: it topples and sinks. Snapped: it greys, then crumbles away where it stands.
      const dust = b.dust ? Math.min(1, Math.max(0, b.down) / 1.4) : 0;
      const topple = b.down < 0 || b.dust ? 0 : Math.min(Math.PI / 2, b.down * 4);
      const sink = b.dust ? 0 : Math.max(0, b.down - 0.6) * 1.5;
      // Stand, turn to you, topple (once beaten), at its size.
      base.makeTranslation(b.x, hop - sink, b.z).multiply(turn.makeRotationY(yaws[i] ?? 0));
      if (topple) base.multiply(turn.makeRotationZ(topple));
      const size = scale * (1 - dust * dust);
      base.multiply(turn.makeScale(size, size * (1 - dust * 0.5), size));
      tip.makeRotationX(armDrop(b.slam / SLAM_TIME));
      for (let k = 0; k < 3; k++) {
        const mesh = parts.current[k];
        if (!mesh) continue;
        if (gone || dust >= 1) mesh.setMatrixAt(i, hidden);
        else if (k < 2) mesh.setMatrixAt(i, base);
        else mesh.setMatrixAt(i, part.copy(base).multiply(hinge).multiply(tip));
        // A hit flashes it brighter, in its own colors; the snap turns it to grey dust.
        if (b.dust) mesh.setColorAt(i, color.copy(COLORS[k]!).lerp(DUST, Math.min(1, dust * 3)));
        else mesh.setColorAt(i, b.hurt > 0 ? color.copy(COLORS[k]!).lerp(white, 0.45) : COLORS[k]!);
      }
    });
    for (const mesh of parts.current) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    // Your pistols, one in each hand, pointing where you face.
    if (gunL.current) holdInHand(gunL.current, "left", GUN_IN_HAND);
    if (gunR.current) holdInHand(gunR.current, "right", GUN_IN_HAND);

    const mesh = bullets.current;
    if (mesh) {
      for (let i = 0; i < MAX_BULLETS; i++) {
        const s = f.bullets[i];
        if (!s) mesh.setMatrixAt(i, hidden);
        else mesh.setMatrixAt(i, part.compose(at.set(s.x, BULLET_Y, s.z), q.identity(), one));
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="barrier-fight">
      {/* Three draw calls, however big the herd: post, head, arm. */}
      {GEOMETRY.map((geometry, k) => (
        <instancedMesh
          key={k}
          ref={(m) => void (parts.current[k] = m)}
          args={[geometry, fightMaterials[k], count]}
          frustumCulled={false}
          castShadow
        />
      ))}
      {[gunL, gunR].map((ref, i) => (
        <group key={i} ref={ref} scale={GUN_SCALE}>
          <mesh material={gunMaterial} position={[0, -0.1, 0.05]} rotation-x={-0.25} castShadow>
            <boxGeometry args={[0.1, 0.24, 0.13]} />
          </mesh>
          <mesh material={gunMaterial} position={[0, 0.04, -0.14]} castShadow>
            <boxGeometry args={[0.11, 0.12, 0.46]} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={bullets} args={[undefined, bulletMaterial, MAX_BULLETS]} frustumCulled={false}>
        <sphereGeometry args={[0.09, 6, 4]} />
      </instancedMesh>
    </group>
  );
}
