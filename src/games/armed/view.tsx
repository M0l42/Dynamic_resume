import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { bodies, type Hit, type HitTarget } from "../../core/bodies";
import { useArsenal } from "../../core/arsenal";
import { KEYS, TOUCH, buttonDown, isDown, pressCount } from "../../core/input";
import { playEvents } from "../../core/sfx";
import { fightDt, impact } from "../../core/impact";
import { useGame } from "../../core/store";
import { Pistols } from "../../world/Pistols";
import { Bullets } from "../../world/Bullets";
import { isMelee, kitOf, type Weapon } from "../fight/arsenal";
import { chargeScale, clipOf, dodgeTurn, fighter, invulnerable, motion, moveScale, step as stepFighter, striking, type Fighter } from "../fight/fighter";
import { PISTOL, meleeHits, shotDistance, strikePoint } from "../fight/targets";

/** How long the arms stay up after a shot (s). */
export const AIM_HOLD = 1.6;
/** A shot's speed (m/s): the barrier fight's bullets. It hits what it was fired at when it gets there. */
const SHOT_SPEED = 32;
/** Bullets fly at about hand height: this far above the walker's body center (m). */
const SHOT_Y = 0.35;
type Flight = { x: number; z: number; dx: number; dz: number; left: number; arrive: (() => void) | null };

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
  /** What landed shots did since the last frame (their sounds play with this frame's). */
  const shotEvents = useRef<string[]>([]);
  const groundStruck = useRef<unknown>(null);
  const ownsFight = useRef(false);
  const state = useRef<"free" | "barrier" | "busy">("busy");
  const target = useMemo(() => new Vector3(), []);
  const flights = useRef<Flight[]>([]);
  const flightY = useRef(0);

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
    // A weapon in hand: its clips may be wanted any moment, so they load now.
    if (weapon !== "fists") useGame.getState().wantFightClips();
    if (me.current.kit !== kit && me.current.state.kind === "idle") me.current = fighter(kit);
    const f = me.current;

    if (mode === "busy" || !p) {
      if (f.state.kind !== "idle") me.current = fighter(kit);
      release();
      flights.current = [];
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
      const length = hitTarget ? hitTarget.d : PISTOL.range;
      // The bullet flies; what it was fired at takes the hit when it gets there.
      const arrive = hitTarget
        ? () => {
            const r = hitTarget.t.hit(hitTarget.i, { kind: "shot", weapon, damage: PISTOL.damage, knockback: 0.5, heavy: false, from, dir: facing });
            if (r) shotEvents.current.push(r);
          }
        : null;
      flights.current.push({ x: p.x + facing[0] * 0.6, z: p.z + facing[1] * 0.6, dx: facing[0], dz: facing[1], left: Math.max(0, length - 0.6), arrive });
    }
    flightY.current = p.y + SHOT_Y;
    for (const fl of flights.current) {
      const go = Math.min(fl.left, SHOT_SPEED * dt);
      fl.x += fl.dx * go;
      fl.z += fl.dz * go;
      fl.left -= go;
      if (fl.left <= 0) fl.arrive?.();
    }
    flights.current = flights.current.filter((fl) => fl.left > 0);
    const landedByShot = shotEvents.current.length > 0;
    events.push(...shotEvents.current.splice(0));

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
      if (!events.includes("shoot") && !landedByShot) impact(events, "target");
    }
    bodies.toyStates.armed = { free: mode === "free" ? 1 : 0, shots: shots.current, state: ["idle", "charge", "attack", "dodge", "block", "stun", "broken"].indexOf(f.state.kind), targets: bodies.targets.size };
  });

  function release() {
    if (!ownsFight.current) return;
    bodies.fight = null;
    ownsFight.current = false;
  }

  // Arms up after a shot here, or in a fight that shoots on its own (the rift's duel).
  const aiming = () => (state.current === "free" && shotAgo.current < AIM_HOLD) || performance.now() - bodies.shotAt < AIM_HOLD * 1000;
  const gauntletOn = useGame((s) => s.gauntlet !== null);
  const fightOn = useGame((s) => Boolean(s.fight && !s.fight.result));
  const free = useGame((s) => s.mode.kind === "walk" && s.carrying === null && !(s.smash && (s.smash.phase === "intro" || s.smash.phase === "fight")));
  return (
    <>
      <Bullets each={(put) => flights.current.forEach((fl) => put(fl.x, flightY.current, fl.z))} />
      {/* The pistols in your hands anywhere (the barrier fight draws its own). */}
      {equipped === "pistols" && free && !fightOn && <Pistols aiming={aiming} leftArm={!gauntletOn} />}
    </>
  );
}
