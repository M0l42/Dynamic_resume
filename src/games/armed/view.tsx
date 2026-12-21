import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BufferGeometry, Float32BufferAttribute, Line, LineBasicMaterial, Vector3 } from "three";
import { bodies, type Hit, type HitTarget } from "../../core/bodies";
import { useArsenal } from "../../core/arsenal";
import { KEYS, TOUCH, buttonDown, isDown, pressCount } from "../../core/input";
import { playEvents } from "../../core/sfx";
import { fightDt, impact } from "../../core/impact";
import { useGame } from "../../core/store";
import { Pistols } from "../../world/Pistols";
import { isMelee, kitOf, type Weapon } from "../fight/arsenal";
import { chargeScale, clipOf, dodgeTurn, fighter, invulnerable, motion, moveScale, step as stepFighter, striking, type Fighter } from "../fight/fighter";
import { PISTOL, meleeHits, shotDistance, strikePoint } from "../fight/targets";

const tracerMaterial = new LineBasicMaterial({ color: "#FFE08A" });
/** How long the arms stay up after a shot (s). */
const AIM_HOLD = 1.6;

/** What else has your keys right now: a game that runs its own fight or its own use of F. */
function busy(): "free" | "barrier" | "busy" {
  const g = useGame.getState();
  if (g.mode.kind !== "walk" || g.carrying !== null || bodies.pose || !bodies.walker) return "busy";
  if (g.smash && (g.smash.phase === "intro" || g.smash.phase === "fight")) return "busy";
  if (g.rift && (g.rift.phase === "countdown" || g.rift.phase === "running" || g.rift.phase === "duel")) return "busy";
  if (g.gym && g.gym.phase === "lifting") return "busy";
  if (g.fight && !g.fight.result) return "barrier";
  return "free";
}

/**
 * Your weapons anywhere (Docs/designs/fight-system.md, step 3): walking free, F uses what you
 * hold (games/fight/arsenal.ts). Fists and the brush swing on the fight core (tap for the
 * combo, hold for the heavy), Q rolls, V blocks; the pistols shoot along where you face. What
 * they hit is whatever a toy put up in `bodies.targets` (the dummies, the barriers, the
 * snake, the life floor). In the barrier fight the pistols are its own; a melee weapon
 * swings at the barriers instead. Games with a fight of their own (Smash, the rift) have
 * the keys while they run.
 */
export function Armed() {
  const equipped = useArsenal((s) => s.equipped);
  const me = useRef<Fighter>(fighter(kitOf(equipped)));
  const seenTaps = useRef(pressCount(...KEYS.fire));
  const seenDodges = useRef(pressCount(...KEYS.dodge));
  const cooldown = useRef(0);
  const shotAgo = useRef(99);
  const shots = useRef(0);
  const groundStruck = useRef<unknown>(null);
  const ownsFight = useRef(false);
  const state = useRef<"free" | "barrier" | "busy">("busy");
  const target = useMemo(() => new Vector3(), []);
  const tracerPoints = useMemo(() => new Float32Array(6), []);
  const tracerLeft = useRef(0);
  const tracer = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(new Float32Array(6), 3));
    const l = new Line(g, tracerMaterial);
    l.visible = false;
    l.frustumCulled = false;
    return l;
  }, []);

  useEffect(
    () => () => {
      if (ownsFight.current) bodies.fight = null;
      bodies.dodging = false;
    },
    [],
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20);
    const mode = busy();
    state.current = mode;
    const weapon: Weapon = useArsenal.getState().equipped;
    const taps = pressCount(...KEYS.fire);
    const dodges = pressCount(...KEYS.dodge);
    const tapped = taps > seenTaps.current;
    const dodged = dodges > seenDodges.current;
    seenTaps.current = taps;
    seenDodges.current = dodges;
    cooldown.current = Math.max(0, cooldown.current - dt);
    shotAgo.current += dt;
    const events: string[] = [];
    const p = bodies.walker?.currPos;

    const kit = kitOf(weapon);
    if (me.current.kit !== kit && me.current.state.kind === "idle") me.current = fighter(kit);
    const f = me.current;

    if (mode === "busy" || !p) {
      if (f.state.kind !== "idle") me.current = fighter(kit);
      release();
      tracer.visible = false;
      bodies.dodging = false;
      return;
    }

    const yaw = bodies.walkYaw;
    const facing: [number, number] = [-Math.sin(yaw), -Math.cos(yaw)];
    const fireHeld = isDown(...KEYS.fire) || buttonDown(TOUCH.fire);
    // The pistols shoot (in the barrier fight, the fight's own pistols do: fists there mean pistols too).
    const shooting = weapon === "pistols" && mode === "free";
    const swinging = isMelee(weapon) || (weapon === "fists" && mode === "free");

    if (shooting && (tapped || (fireHeld && cooldown.current === 0)) && cooldown.current === 0) {
      cooldown.current = PISTOL.every;
      shotAgo.current = 0;
      shots.current++;
      events.push("shoot");
      const from: [number, number] = [p.x, p.z];
      let found: { t: HitTarget; i: number; d: number } | null = null;
      for (const t of bodies.targets) {
        t.spots().forEach((s, i) => {
          const d = shotDistance(from, facing, s);
          if (d < (found?.d ?? Infinity)) found = { t, i, d };
        });
      }
      const hitTarget = found as { t: HitTarget; i: number; d: number } | null;
      const length = hitTarget ? hitTarget.d : PISTOL.range * 0.7;
      if (hitTarget) {
        const r = hitTarget.t.hit(hitTarget.i, { kind: "shot", weapon, damage: PISTOL.damage, knockback: 0.5, heavy: false, from, dir: facing });
        if (r) events.push(r);
      }
      tracerPoints.set([p.x + facing[0] * 0.6, p.y + 0.4, p.z + facing[1] * 0.6, p.x + facing[0] * length, p.y + 0.45, p.z + facing[1] * length]);
      tracerLeft.current = 0.08;
    }

    // Your moves on the fight core: the roll and the block always, the swings with fists or a blade.
    const ax = (isDown(...KEYS.right) ? 1 : 0) - (isDown(...KEYS.left) ? 1 : 0);
    const az = (isDown(...KEYS.forward) ? 1 : 0) - (isDown(...KEYS.backward) ? 1 : 0);
    f.pos = [p.x, p.z];
    f.facing = facing;
    events.push(
      ...stepFighter(f, fightDt(dt), {
        attack: swinging && (fireHeld || tapped),
        block: swinging && (isDown(...KEYS.block) || buttonDown(TOUCH.block)),
        dodge: dodged || buttonDown(TOUCH.dodge),
        dir: [facing[0] * az - facing[1] * ax, facing[1] * az + facing[0] * ax],
      }),
    );
    bodies.dodging = invulnerable(f);
    const strike = striking(f);
    if (strike && f.state.kind === "attack") {
      const scale = chargeScale(strike.move, strike.charge);
      const hit: Hit = {
        kind: "melee",
        weapon,
        damage: strike.move.damage * scale,
        knockback: strike.move.knockback * scale,
        heavy: Boolean(strike.move.heavy),
        from: [p.x, p.z],
        dir: facing,
      };
      let landed = false;
      for (const t of bodies.targets) {
        for (const i of meleeHits(f, strike.move, t.spots())) {
          const r = t.hit(i, hit);
          if (r) {
            events.push(r);
            landed = true;
          }
        }
      }
      // The ground under the swing, once per swing (the life floor).
      if (groundStruck.current !== f.state) {
        groundStruck.current = f.state;
        const point = strikePoint(f, strike.move);
        for (const t of bodies.targets) {
          const r = t.ground?.(point, hit);
          if (r) events.push(r);
        }
      }
      if (landed) f.state.hit = true;
    }

    // While your moves play (a swing, a roll, a block): your body follows them, facing ahead.
    if (f.state.kind !== "idle") {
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
    } else release();

    if (events.length) {
      useGame.getState().wantFightClips();
      playEvents(events, { swing: "swing", dodge: "roll", hit: "hit", down: "ko", shoot: "click", paint: "ink", cut: "hit" });
      // Shots are too many for a hit-stop each: only what a swing lands.
      if (!events.includes("shoot")) impact(events, "target");
    }
    tracerLeft.current = Math.max(0, tracerLeft.current - dt);
    tracer.visible = tracerLeft.current > 0;
    const attr = tracer.geometry.getAttribute("position");
    (attr.array as Float32Array).set(tracerPoints);
    attr.needsUpdate = true;
    bodies.toyStates.armed = { free: mode === "free" ? 1 : 0, shots: shots.current, state: ["idle", "charge", "attack", "dodge", "block", "stun", "broken"].indexOf(f.state.kind), targets: bodies.targets.size };
  });

  function release() {
    if (!ownsFight.current) return;
    bodies.fight = null;
    ownsFight.current = false;
  }

  const aiming = () => state.current === "free" && shotAgo.current < AIM_HOLD;
  const gauntletOn = useGame((s) => s.gauntlet !== null);
  const fightOn = useGame((s) => Boolean(s.fight && !s.fight.result));
  const free = useGame((s) => s.mode.kind === "walk" && s.carrying === null && !(s.smash && (s.smash.phase === "intro" || s.smash.phase === "fight")));
  return (
    <>
      <primitive object={tracer} />
      {/* The pistols in your hands anywhere (the barrier fight draws its own). */}
      {equipped === "pistols" && free && !fightOn && <Pistols aiming={aiming} leftArm={!gauntletOn} />}
    </>
  );
}
