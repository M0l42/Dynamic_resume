import { usePressOnFlip } from "../usePressOnFlip";
import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3, type InstancedMesh, type Mesh } from "three";
import { bodies } from "../../core/bodies";
import { KEYS, TOUCH, buttonDown, isDown, pressCount } from "../../core/input";
import { useArsenal } from "../../core/arsenal";
import type { DuelHud } from "../../core/store";
import { Character, type CharacterPose } from "../../world/Character";
import { kitOf } from "../fight/arsenal";
import { clipOf, dodgeTurn, motion, moveScale } from "../fight/fighter";
import { DASH, FIELD, FOE_HP, YOU_HP, equip, foeClip, start as startDuel, step as stepDuel, vanished, type Duel } from "../duel/logic";
import { useGame } from "../../core/store";
import { playEvents } from "../../core/sfx";
import { fightDt, flashOf, impact } from "../../core/impact";
import { NearOnly } from "../../world/NearOnly";
import { Bullets } from "../../world/Bullets";
import { RIFT_CENTER, type Toy } from "../../world/worldPlan";
import { DUEL_AT, RADIUS, endDuel, ghostAt, init, shotAt, step, type Run } from "./logic";

const DUELIST = `${import.meta.env.BASE_URL}models/duelist.glb`;
const DUELIST_TOOLS = ["DuelistBlade"];
const ringMaterial = new MeshStandardMaterial({ color: "#C9A24A", emissive: new Color("#FFB23A"), emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.4 });
const fieldMaterial = new MeshBasicMaterial({ color: "#FFB23A", transparent: true, opacity: 0.18, depthWrite: false });
const dashMaterial = new MeshBasicMaterial({ color: "#FFB23A", transparent: true, opacity: 0.4, depthWrite: false });

const MAX_SHOTS = 40;
// Morgana's binding, Ezreal's arrow, Lux's binding.
const SHOT_COLORS = ["#9B4DFF", "#F2D32C", "#BFE6FF"].map((c) => new Color(c));
const shotMaterial = new MeshStandardMaterial({ color: "#FFFFFF", emissive: new Color("#FFFFFF"), emissiveIntensity: 0.6 });
const warnMaterial = new MeshBasicMaterial({ color: "#E5392F", transparent: true, opacity: 0.35, depthWrite: false });
const ghostMaterial = new MeshStandardMaterial({ color: "#2FD6C4", emissive: new Color("#2FD6C4"), emissiveIntensity: 0.6, transparent: true, opacity: 0.4, depthWrite: false });
const RINGMAT = new MeshStandardMaterial({ color: "#3B6BD8", emissive: new Color("#3B6BD8"), emissiveIntensity: 0.3 });

function best(): number | null {
  try {
    const v = Number(localStorage.getItem("rift-best"));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/**
 * Dodge the skillshots (M5, LoL; rules in ./logic): the rift west of the trail. E on its
 * pad starts it; R is Ekko's Chronobreak (his ghost shows where it takes you). Last long
 * enough and Kairo, watching from the edge, steps in for a duel (games/duel).
 */
export function RiftToy({ toy }: { toy: Toy }) {
  const run = useRef<Run>(init((Math.floor(performance.now()) % 997) + 1));
  const pressed = useRef(false);
  const seenR = useRef(pressCount(...KEYS.reset));
  const shown = useRef("");
  const record = useRef(best());
  const shots = useRef<InstancedMesh>(null);
  const warns = useRef<InstancedMesh>(null);
  const ghost = useRef<Mesh>(null);
  const duel = useRef<Duel | null>(null);
  const calm = useRef(false);
  const seenTaps = useRef(pressCount(...KEYS.fire));
  const seenDodges = useRef(pressCount(...KEYS.dodge));
  const lockTarget = useMemo(() => new Vector3(), []);
  const ring = useRef<Mesh>(null);
  const field = useRef<Mesh>(null);
  const dashLine = useRef<Mesh>(null);
  /** Kairo: watching from the rift's edge, or in the duel. */
  const kairo = useMemo<CharacterPose>(() => ({ at: [RIFT_CENTER[0], RIFT_CENTER[1], RIFT_CENTER[2] - RADIUS + 1.5], heading: 0, clip: "Sword_Idle", visible: true }), []);
  const k = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), v: new Vector3(), s: new Vector3(), hidden: new Matrix4().makeScale(0, 0, 0), up: new Vector3(0, 1, 0) }), []);
  const center: [number, number] = [RIFT_CENTER[0], RIFT_CENTER[2]];

  const flips = useGame((s) => s.toys[toy.id]);
  usePressOnFlip(flips, pressed);
  useEffect(() => {
    bodies.riftSkip = (c) => {
      calm.current = c;
      const r = run.current;
      if (r.phase === "running") Object.assign(r, { t: DUEL_AT, invulnerable: 1 });
    };
    return () => {
      bodies.riftSkip = null;
    };
  }, []);
  useEffect(
    () => () => {
      useGame.getState().setRift(null);
      if (duel.current) bodies.fight = null;
    },
    [],
  );

  useFrame((_, delta) => {
    const r = run.current;
    const game = useGame.getState();
    const w = bodies.walker;
    const p = w?.currPos;
    const presses = pressCount(...KEYS.reset);
    const events = step(
      r,
      Math.min(delta, 1 / 20),
      {
        you: p ? [p.x, p.z] : center,
        start: pressed.current,
        rewind: presses > seenR.current,
        away: game.mode.kind !== "walk" || !p || Math.hypot(p.x - center[0], p.z - center[1]) > RADIUS + 8,
      },
      center,
    );
    const rewindPressed = presses > seenR.current;
    seenR.current = presses;
    playEvents(events, { go: "go", hit: "hurt", rewind: "rewind", over: "lose", duel: "beep" });
    const taps = pressCount(...KEYS.fire);
    const dodges = pressCount(...KEYS.dodge);
    // The fight clips load while you dodge (they're big): Kairo's duel needs them ready.
    if (r.phase !== "idle") game.wantFightClips();

    // The duel: Kairo steps in from where he watched.
    if (events.includes("duel") && p) {
      const held = useArsenal.getState().equipped;
      duel.current = startDuel([kairo.at[0], kairo.at[2]], [p.x, p.z], kitOf(held), { seed: (Math.floor(performance.now()) % 997) + 1, ranged: held === "pistols" });
      duel.current.foe.brain = !calm.current;
    }
    const d = r.phase === "duel" ? duel.current : null;
    let duelHud: DuelHud | undefined;
    if (d && w && p) {
      // Switch weapons mid-duel (keys 1-4): your moves follow.
      const held = useArsenal.getState().equipped;
      equip(d, kitOf(held), held === "pistols");
      const yaw = bodies.walkYaw;
      const facing: [number, number] = [-Math.sin(yaw), -Math.cos(yaw)];
      const ax = (isDown(...KEYS.right) ? 1 : 0) - (isDown(...KEYS.left) ? 1 : 0);
      const az = (isDown(...KEYS.forward) ? 1 : 0) - (isDown(...KEYS.backward) ? 1 : 0);
      const walking = game.mode.kind === "walk";
      const ev = stepDuel(d, fightDt(Math.min(delta, 1 / 20)), {
        you: [p.x, p.z],
        facing,
        attack: walking && (isDown(...KEYS.fire) || buttonDown(TOUCH.fire) || taps > seenTaps.current),
        block: walking && (isDown(...KEYS.block) || buttonDown(TOUCH.block)),
        dodge: walking && (dodges > seenDodges.current || buttonDown(TOUCH.dodge)),
        dir: [facing[0] * az - facing[1] * ax, facing[1] * az + facing[0] * ax],
        rewind: rewindPressed,
        away: !walking || Math.hypot(p.x - center[0], p.z - center[1]) > RADIUS + 8,
      });
      if (ev.includes("shoot")) bodies.shotAt = performance.now();
      playEvents(ev, { shoot: "click", burst: "heavy", stunned: "hurt", go: "go", swing: "swing", dodge: "roll", hit: "hit", hurt: "hurt", blocked: "block", "guard-break": "hurt", throw: "swing", windup: "beep", dash: "heavy", field: "ink", blink: "rewind", "foe-rewind": "rewind", rewind: "rewind", won: "win", lost: "lose" });
      impact(ev, "kairo");
      if (d.moveYou) w.body.setTranslation({ x: d.moveYou[0], y: p.y + 0.1, z: d.moveYou[1] }, true);
      if (d.phase === "intro" || d.phase === "fight") {
        const st = d.me.state.kind;
        lockTarget.set(d.foe.f.pos[0], p.y, d.foe.f.pos[1]);
        const c = clipOf(d.me);
        const slow = d.slowed ? FIELD.slow : 1;
        const forced = st === "stun" || st === "broken" ? null : motion(d.me);
        bodies.fight = {
          target: lockTarget,
          forced: forced ? [forced[0] * slow, forced[1] * slow] : null,
          moveScale: (d.phase === "intro" ? 1 : moveScale(d.me)) * slow,
          clip: c ? ("loop" in c ? { clip: c.clip } : { clip: c.clip, progress: c.progress }) : null,
          turn: dodgeTurn(d.me) ?? 0,
        };
      } else bodies.fight = null;
      if (ev.includes("won")) useArsenal.getState().unlock("blade");
      if (d.phase === "gave-up" || ((d.phase === "won" || d.phase === "lost") && d.t > 3)) {
        endDuel(r, d.phase === "won" ? true : d.phase === "lost" ? false : null);
        duel.current = null;
        bodies.fight = null;
      }
      duelHud = { phase: d.phase, you: d.youHp, youMax: YOU_HP, foe: d.foe.hp, foeMax: FOE_HP, rewindIn: Math.ceil(d.rewindIn), intro: d.phase === "intro" ? 1 : 0, slowed: d.slowed };
    } else if (duel.current && r.phase !== "duel") {
      duel.current = null;
      bodies.fight = null;
    }
    seenTaps.current = taps;
    seenDodges.current = dodges;
    pressed.current = false;
    if (r.rewindTo && w) w.body.setTranslation({ x: r.rewindTo[0], y: (p?.y ?? 1) + 0.2, z: r.rewindTo[1] }, true);
    let improved = false;
    if ((events.includes("over") || events.includes("duel")) && (record.current === null || r.t > record.current)) {
      record.current = r.t;
      improved = true;
      try {
        localStorage.setItem("rift-best", r.t.toFixed(1));
      } catch {
        // Non-persistent is fine.
      }
    }
    const hud = { phase: r.phase, t: Math.floor(r.t * 10) / 10, hp: r.hp, rewindIn: Math.ceil(r.rewindIn), best: record.current, improved, duel: duelHud, won: r.won };
    const key = JSON.stringify(hud);
    if (key !== shown.current) {
      shown.current = key;
      game.setRift(r.phase === "idle" ? null : hud);
    }
    const dd = duel.current;
    bodies.toyStates[toy.id] = {
      phase: ["idle", "countdown", "running", "over", "duel"].indexOf(r.phase),
      hp: r.hp,
      rewindIn: r.rewindIn,
      ...(dd ? { duel: ["intro", "fight", "won", "lost", "gave-up"].indexOf(dd.phase), youHp: dd.youHp, foeHp: dd.foe.hp, kx: dd.foe.f.pos[0], kz: dd.foe.f.pos[1] } : {}),
      won: r.won === null ? -1 : r.won ? 1 : 0,
    };

    // Kairo: watching from the edge, facing you; in the duel, where his rules put him.
    if (dd) {
      const c = foeClip(dd.foe);
      kairo.at = [dd.foe.f.pos[0], RIFT_CENTER[1], dd.foe.f.pos[1]];
      kairo.heading = Math.atan2(dd.foe.f.facing[0], dd.foe.f.facing[1]);
      kairo.clip = c.clip;
      kairo.progress = c.progress;
      kairo.turn = dodgeTurn(dd.foe.f) ?? 0;
      kairo.visible = dd.phase !== "won" || dd.t < 1.2;
      kairo.opacity = vanished(dd.foe) ? 0.15 : 1;
      kairo.flash = flashOf("kairo");
    } else {
      kairo.at = [RIFT_CENTER[0], RIFT_CENTER[1], RIFT_CENTER[2] - RADIUS + 1.5];
      kairo.heading = p ? Math.atan2(p.x - kairo.at[0], p.z - kairo.at[2]) : 0;
      kairo.clip = "Sword_Idle";
      kairo.progress = undefined;
      kairo.turn = 0;
      kairo.visible = true;
      kairo.opacity = 1;
      kairo.flash = 0;
    }
    // His ring, his field, his dash's line.
    if (ring.current) {
      const rg = dd?.foe.ring;
      ring.current.visible = Boolean(rg);
      if (rg) {
        ring.current.position.set(rg.pos[0], RIFT_CENTER[1] + 1.1, rg.pos[1]);
        ring.current.rotation.set(Math.PI / 2, 0, rg.t * 20);
      }
    }
    if (field.current) {
      const fd = dd?.foe.field;
      field.current.visible = Boolean(fd);
      if (fd) {
        field.current.position.set(fd.at[0], RIFT_CENTER[1] + 0.06, fd.at[1]);
        fieldMaterial.opacity = fd.delay > 0 ? 0.12 : 0.3;
      }
    }
    if (dashLine.current) {
      const a = dd?.foe.action;
      dashLine.current.visible = a?.kind === "windup";
      if (a?.kind === "windup" && dd) {
        const len = DASH.speed * DASH.time + 1;
        dashLine.current.position.set(dd.foe.f.pos[0] + a.dir[0] * len / 2, RIFT_CENTER[1] + 0.05, dd.foe.f.pos[1] + a.dir[1] * len / 2);
        dashLine.current.rotation.set(0, Math.atan2(a.dir[0], a.dir[1]), 0);
        dashLine.current.scale.set(1, 1, len);
      }
    }

    // Skillshots in flight, their warning lines, Ekko's ghost.
    const { m, q, v, s, hidden, up } = k;
    const sm = shots.current;
    const wm = warns.current;
    for (let i = 0; i < MAX_SHOTS; i++) {
      const shot = r.phase === "running" ? r.shots[i] : undefined;
      const yaw = shot ? Math.atan2(shot.dir[0], shot.dir[1]) : 0;
      q.setFromAxisAngle(up, yaw);
      if (sm) {
        if (shot && shot.warn <= 0) {
          const [x, z] = shotAt(shot);
          sm.setMatrixAt(i, m.compose(v.set(x, 1, z), q, s.set(1, 1, 1)));
          sm.setColorAt(i, SHOT_COLORS[shot.kind]!);
        } else sm.setMatrixAt(i, hidden);
      }
      if (wm) {
        if (shot && shot.warn > 0) {
          const len = RADIUS * 2.2;
          wm.setMatrixAt(i, m.compose(v.set(shot.from[0] + shot.dir[0] * len / 2, 0.04, shot.from[1] + shot.dir[1] * len / 2), q, s.set(1, 1, len)));
        } else wm.setMatrixAt(i, hidden);
      }
    }
    if (sm) {
      sm.instanceMatrix.needsUpdate = true;
      if (sm.instanceColor) sm.instanceColor.needsUpdate = true;
    }
    if (wm) wm.instanceMatrix.needsUpdate = true;
    if (ghost.current) {
      const g = r.phase === "running" && r.rewindIn === 0 ? ghostAt(r) : null;
      ghost.current.visible = g !== null;
      if (g) ghost.current.position.set(g[0], (p?.y ?? 1), g[1]);
    }
  });

  return (
    <NearOnly at={RIFT_CENTER} radius={20}>
      <mesh position={[RIFT_CENTER[0], 0.03, RIFT_CENTER[2]]} rotation-x={-Math.PI / 2} material={RINGMAT}>
        <ringGeometry args={[RADIUS - 0.25, RADIUS, 48]} />
      </mesh>
      <mesh position={[RIFT_CENTER[0], 0.08, RIFT_CENTER[2]]} receiveShadow>
        <cylinderGeometry args={[1.1, 1.2, 0.16, 16]} />
        <meshStandardMaterial color="#2B303A" flatShading />
      </mesh>
      <instancedMesh ref={shots} args={[undefined, shotMaterial, MAX_SHOTS]} frustumCulled={false}>
        <capsuleGeometry args={[0.28, 0.9, 3, 6]} />
      </instancedMesh>
      <instancedMesh ref={warns} args={[undefined, warnMaterial, MAX_SHOTS]} frustumCulled={false}>
        <boxGeometry args={[0.9, 0.02, 1]} />
      </instancedMesh>
      <mesh ref={ghost} material={ghostMaterial} visible={false}>
        <capsuleGeometry args={[0.3, 0.7, 4, 8]} />
      </mesh>
      {/* Your pistol shots in the duel (the pistols in hand). */}
      <Bullets
        each={(put) => {
          const y = (bodies.walker?.currPos.y ?? RIFT_CENTER[1] + 0.9) + 0.35;
          for (const sh of duel.current?.shots ?? []) put(sh.pos[0], y, sh.pos[1]);
        }}
      />
      <Suspense fallback={null}>
        <Character url={DUELIST} size={1.02} body="DuelistBody" tools={DUELIST_TOOLS} pose={() => kairo} />
      </Suspense>
      <mesh ref={ring} material={ringMaterial} visible={false}>
        <torusGeometry args={[0.45, 0.07, 6, 12]} />
      </mesh>
      <mesh ref={field} material={fieldMaterial} rotation-x={-Math.PI / 2} visible={false}>
        <circleGeometry args={[FIELD.radius, 32]} />
      </mesh>
      <mesh ref={dashLine} material={dashMaterial} visible={false}>
        <boxGeometry args={[1.4, 0.02, 1]} />
      </mesh>
    </NearOnly>
  );
}
