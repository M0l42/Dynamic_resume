import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type InstancedMesh, type Mesh } from "three";
import { bodies } from "../../core/bodies";
import { KEYS, TOUCH, buttonDown, isDown, pressCount } from "../../core/input";
import { useGame } from "../../core/store";
import { useArsenal } from "../../core/arsenal";
import { kitOf } from "../fight/arsenal";
import { playEvents } from "../../core/sfx";
import { fightDt, flashOf, impact } from "../../core/impact";
import { ARENA_LEASH, ARENA_MIDDLE, FIGHT_PAD, groundAt } from "../../world/arena";
import { SHELF_Y } from "../../world/mountain";
import { NearOnly } from "../../world/NearOnly";
import type { Toy } from "../../world/worldPlan";
import { foeClip, start, step, type Env, type Fight } from "./logic";
import { clipOf, dodgeTurn, moveScale, motion } from "../fight/fighter";
import { Painter, type PainterPose } from "./Painter";
import { TrainingYard } from "../dummies/view";

/** Her paint (the brush, the can, the shots and the splats). */
export const PAINT = "#9B4DE0";
const FOE_HOME: [number, number, number] = [ARENA_MIDDLE[0], SHELF_Y, ARENA_MIDDLE[2]];
const ENV: Env = { ground: groundAt, floorY: SHELF_Y, respawn: FOE_HOME };
const MAX_INK = 24;
const MAX_SPLATS = 60;

const inkMaterial = new MeshStandardMaterial({ color: PAINT, emissive: new Color(PAINT), emissiveIntensity: 0.35, roughness: 0.35 });
const chargeMaterial = new MeshStandardMaterial({ color: "#FF9A3A", emissive: new Color("#FF9A3A"), emissiveIntensity: 1.2, transparent: true, opacity: 0.8, depthWrite: false });
const padMaterial = new MeshStandardMaterial({ color: "#2B303A", flatShading: true });

/**
 * The Smash fight (M5, Nathan's Smash hobby; rules in ./logic): on the mountain shelf's
 * arena, Mira the street painter waits by the fight pad. E there starts a 3-stock fight:
 * F attacks, hold F to charge a smash, Q rolls, V shields; knock her off the cliff edge.
 * Drawn only near the shelf.
 */
export function SmashToy({ toy }: { toy: Toy }) {
  const on = useGame((s) => Boolean(s.toys[toy.id]));
  return (
    <NearOnly at={ARENA_MIDDLE} radius={40}>
      <WantFightClips />
      <TrainingYard paused={on} />
      <mesh material={padMaterial} position={[toy.button[0], toy.button[1] + 0.08, toy.button[2]]} receiveShadow>
        <cylinderGeometry args={[1.1, 1.2, 0.16, 16]} />
      </mesh>
      {on ? (
        <LiveFight toy={toy} />
      ) : (
        // Waiting in the middle of the arena, facing the pad, brush ready.
        <Suspense fallback={null}>
          <Painter pose={waiting} />
        </Suspense>
      )}
    </NearOnly>
  );
}

const WAITING: PainterPose = { at: FOE_HOME, heading: Math.atan2(FIGHT_PAD[0] - FOE_HOME[0], FIGHT_PAD[2] - FOE_HOME[2]), clip: "Sword_Idle", visible: true };
const waiting = () => WAITING;

/** Mounted near the arena: the avatar starts loading its fight clips before the fight. */
function WantFightClips() {
  useEffect(() => useGame.getState().wantFightClips(), []);
  return null;
}

function LiveFight({ toy }: { toy: Toy }) {
  const [initial] = useState(() => start(FOE_HOME, (Math.floor(performance.now()) % 997) + 1, kitOf(useArsenal.getState().equipped)));
  const fight = useRef<Fight>(initial);
  const shown = useRef("");
  const seenTaps = useRef(pressCount(...KEYS.fire));
  const seenDodges = useRef(pressCount(...KEYS.dodge));
  const lockTarget = useMemo(() => new Vector3(), []);
  /** Seconds spent outside the arena's leash: walking away gives up, a roll or a knock past the line doesn't. */
  const outside = useRef(0);
  const herPose = useMemo<PainterPose>(() => ({ at: [...FOE_HOME], heading: 0, clip: "Sword_Idle", visible: true }), []);
  const charge = useRef<Mesh>(null);
  const ink = useRef<InstancedMesh>(null);
  const splats = useRef<InstancedMesh>(null);
  const scratch = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), v: new Vector3(), s: new Vector3(), hidden: new Matrix4().makeScale(0, 0, 0) }), []);

  useEffect(
    () => () => {
      useGame.getState().setSmash(null);
      delete bodies.toyStates[toy.id];
      bodies.fight = null;
    },
    [toy.id],
  );

  useFrame(({ clock }, delta) => {
    const f = fight.current;
    const game = useGame.getState();
    const w = bodies.walker;
    const p = w?.currPos;
    const walking = game.mode.kind === "walk" && p;
    const yaw = bodies.walkYaw;
    const facing: [number, number] = [-Math.sin(yaw), -Math.cos(yaw)];
    const fell = Boolean(p && p.y < SHELF_Y - 4);
    const taps = pressCount(...KEYS.fire);
    const dodges = pressCount(...KEYS.dodge);
    // Your keys, as a world direction (for the roll): W/S along the facing, A/D across it.
    const ax = (isDown(...KEYS.right) ? 1 : 0) - (isDown(...KEYS.left) ? 1 : 0);
    const az = (isDown(...KEYS.forward) ? 1 : 0) - (isDown(...KEYS.backward) ? 1 : 0);
    const dir: [number, number] = [facing[0] * az - facing[1] * ax, facing[1] * az + facing[0] * ax];
    const beyond = Boolean(p) && !fell && Math.hypot(p!.x - ARENA_MIDDLE[0], p!.z - ARENA_MIDDLE[2]) > ARENA_LEASH;
    outside.current = beyond ? outside.current + delta : 0;
    const events = step(
      f,
      fightDt(Math.min(delta, 1 / 20)),
      {
        you: p ? [p.x, p.y - 0.65, p.z] : [0, 0, 0],
        facing,
        // Held, or tapped since last frame (a tap can start and end between two frames).
        attack: Boolean(walking) && (isDown(...KEYS.fire) || buttonDown(TOUCH.fire) || taps > seenTaps.current),
        block: Boolean(walking) && (isDown(...KEYS.block) || buttonDown(TOUCH.block)),
        dodge: Boolean(walking) && (dodges > seenDodges.current || buttonDown(TOUCH.dodge)),
        dir,
        fell,
        away: !walking || outside.current > 1.5,
      },
      ENV,
    );
    seenTaps.current = taps;
    seenDodges.current = dodges;
    playEvents(events, { go: "go", jab: "swing", smash: "swing", hit: "hit", hurt: "hurt", dodge: "roll", shielded: "block", "shield-break": "hurt", "foe-ko": "ko", "you-ko": "ko", won: "win", lost: "lose" });
    impact(events, "mira");
    // Locked on to her while the fight is on: the walker, the camera and your moves' clips.
    if (f.phase === "intro" || f.phase === "fight") {
      const st = f.me.state.kind;
      lockTarget.set(f.foe.p[0], f.foe.p[1], f.foe.p[2]);
      bodies.fight = {
        target: lockTarget,
        // A flinch or a launch: your body flies as hit (no forced stop).
        forced: st === "stun" || st === "broken" ? null : motion(f.me),
        moveScale: f.phase === "intro" ? 1 : moveScale(f.me),
        clip: (() => {
          const c = clipOf(f.me);
          return c ? ("loop" in c ? { clip: c.clip } : { clip: c.clip, progress: c.progress }) : null;
        })(),
        turn: dodgeTurn(f.me) ?? 0,
      };
    } else bodies.fight = null;
    // Knocked flying: your real body takes the launch.
    if (f.launch && w) w.body.setLinvel({ x: f.launch[0], y: f.launch[1], z: f.launch[2] }, true);
    // Fell off: back on the pad (your stock's gone).
    if (events.includes("you-ko") && w) {
      w.body.setTranslation({ x: FIGHT_PAD[0], y: FIGHT_PAD[1] + 1.5, z: FIGHT_PAD[2] }, true);
      w.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
    const paint = Math.round(f.foe.tank * 20) / 20;
    const hud = { phase: f.phase, countdown: Math.max(0, Math.ceil(3 - f.t)), you: { pct: Math.round(f.you.pct), stocks: f.you.stocks }, foe: { pct: Math.round(f.foe.pct), stocks: f.foe.stocks, paint, refilling: f.foe.state === "refill" } };
    const key = JSON.stringify(hud);
    if (key !== shown.current) {
      shown.current = key;
      game.setSmash(hud);
    }
    bodies.toyStates[toy.id] = {
      phase: ["intro", "fight", "won", "lost", "gave-up"].indexOf(f.phase),
      youPct: f.you.pct,
      youStocks: f.you.stocks,
      foePct: f.foe.pct,
      foeStocks: f.foe.stocks,
      fx: f.foe.p[0],
      fy: f.foe.p[1],
      fz: f.foe.p[2],
      /** Your fight state: 0 idle, 1 charge, 2 attack, 3 dodge, 4 block, 5 stun, 6 broken. */
      me: ["idle", "charge", "attack", "dodge", "block", "stun", "broken"].indexOf(f.me.state.kind),
      guard: f.me.guard,
      /** Her paint (0..1) and state: 0 idle, 1 move, 2 shoot, 3 windup, 4 dash, 5 refill, 6 melee, 7 hitstun, 8 ko. */
      paint: f.foe.tank,
      foe: ["idle", "move", "shoot", "windup", "dash", "refill", "melee", "hitstun", "ko"].indexOf(f.foe.state),
    };
    // Beating her: her brush joins your arsenal.
    if (events.includes("won")) useArsenal.getState().unlock("brush");
    if (f.phase === "won" || f.phase === "lost" || f.phase === "gave-up") {
      // "GAME!" stays up a moment (the HUD), then back to waiting.
      if (f.t > 3 || f.phase === "gave-up") game.setToy(toy.id, false);
      f.t += delta;
    }

    // Her pose for the Painter: where she is, facing you, the clip her state names (blinking while invulnerable).
    const fo = f.foe;
    const c = foeClip(fo);
    herPose.at = [fo.p[0], fo.p[1], fo.p[2]];
    herPose.heading = Math.atan2(fo.facing[0], fo.facing[1]);
    herPose.clip = c.clip;
    herPose.progress = c.progress;
    herPose.turn = c.turn;
    herPose.tool = fo.state === "shoot" ? "sprayer" : "brush";
    herPose.flash = flashOf("mira");
    herPose.visible = fo.state !== "ko" && !(fo.invulnerable > 0 && Math.floor(clock.elapsedTime * 12) % 2 === 0);
    // A smash charging glows at your feet.
    if (charge.current && p) {
      const st = f.me.state;
      charge.current.visible = st.kind === "charge";
      charge.current.position.set(p.x, p.y - 0.62, p.z);
      charge.current.scale.setScalar(0.6 + (st.kind === "charge" ? Math.min(1, st.t) : 0) * 0.9);
    }
    // Her ink in the air, and its splats on the shelf.
    const { m, q, v, s, hidden } = scratch;
    const im = ink.current;
    if (im) {
      for (let i = 0; i < MAX_INK; i++) {
        const b = f.ink[i];
        im.setMatrixAt(i, b ? m.compose(v.set(...b.p), q.identity(), s.setScalar(1)) : hidden);
      }
      im.instanceMatrix.needsUpdate = true;
    }
    const sm = splats.current;
    if (sm) {
      for (let i = 0; i < MAX_SPLATS; i++) {
        const sp = f.splats[i];
        const size = sp ? (0.45 + ((i * 37) % 10) / 25) * Math.max(0, 1 - Math.max(0, sp.age - 25) / 5) : 0;
        sm.setMatrixAt(i, sp && size > 0 ? m.compose(v.set(sp.x, SHELF_Y + 0.02, sp.z), q.identity(), s.set(size, 1, size)) : hidden);
      }
      sm.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="smash-fight">
      <Suspense fallback={null}>
        <Painter pose={() => herPose} />
      </Suspense>
      <mesh ref={charge} material={chargeMaterial} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.45, 0.6, 24]} />
      </mesh>
      <instancedMesh ref={ink} args={[undefined, inkMaterial, MAX_INK]} frustumCulled={false}>
        <sphereGeometry args={[0.12, 8, 6]} />
      </instancedMesh>
      <instancedMesh ref={splats} args={[undefined, inkMaterial, MAX_SPLATS]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 0.02, 12]} />
      </instancedMesh>
    </group>
  );
}

