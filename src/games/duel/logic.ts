/**
 * The rift's duel (Docs/designs/fight-system.md, step 4): last long enough dodging the
 * skillshots and Kairo steps in, a time-bending duelist (our own character). An HP bar each,
 * no Smash rules. His kit, all about time:
 *
 *   - the hourblade on the fight core (cuts, a finisher, rolls and a block when you swing);
 *   - a gear-ring he throws that flies out and comes back to him, hitting on the way out and back;
 *   - a dash-strike after a short windup, a line through where you were;
 *   - a slowing field: a ring drops where you stand and, a beat later, time inside it crawls;
 *     if he steps (or blinks) into it while you're still inside, it bursts and stuns you. It's
 *     his only stun: his blade, ring and dash only make you flinch;
 *   - a blink: gone, and a few meters to your side (to dodge a swing, or to close in);
 *   - one rewind when he's low: back to where he stood 3 s ago, some HP with him.
 *
 * Your R still rewinds you (back 3 s, some HP, a cooldown). Beat him and his blade is yours.
 * Ground plane (x, z), meters and seconds. Pure (9A): no three.js, no React.
 */

import { BLADE } from "../fight/kits";
import { PISTOL } from "../fight/targets";
import {
  clipOf,
  fighter,
  inReach,
  invulnerable,
  motion,
  receive,
  step as stepFighter,
  striking,
  type Fighter,
  type Intent,
  type Kit,
  type Move,
} from "../fight/fighter";

export type Vec2 = [number, number];
export type Phase = "intro" | "fight" | "won" | "lost" | "gave-up";
/** The gear-ring in flight: out along `dir` for RING.range, then back to his hand. */
export type Ring = { pos: Vec2; dir: Vec2; t: number; back: boolean; hitOut: boolean; hitBack: boolean };
/** The slowing field: dropped at `at`, live once `delay` runs out, for `left` seconds. */
export type Field = { at: Vec2; delay: number; left: number };
/** One of your pistol shots in flight (with the pistols in hand). */
export type Shot = { pos: Vec2; dir: Vec2; left: number; passed: boolean };
export type Action =
  | { kind: "none" }
  | { kind: "throw"; t: number }
  | { kind: "windup"; t: number; dir: Vec2 }
  | { kind: "dash"; t: number; dir: Vec2; hit: boolean }
  | { kind: "blink"; t: number; to: Vec2 }
  | { kind: "rewind"; t: number; to: Vec2 };
export type Foe = {
  f: Fighter;
  hp: number;
  action: Action;
  ring: Ring | null;
  field: Field | null;
  /** Seconds until each trick is ready again. */
  cd: { throw: number; dash: number; field: number; blink: number };
  rewound: boolean;
  /** His recent positions for the rewind, newest last: [time, x, z]. */
  trail: [number, number, number][];
  /** How long you've been winding up a swing in his reach (he reacts after REACT). */
  threat: number;
  /** Seconds left holding his block up. */
  blockFor: number;
  thinkIn: number;
  /** His blade hits on you in a row; a full chain earns you a breather. */
  chain: number;
  /** When his blade last hit you (duel clock); the chain resets after `CHAIN.reset` s. */
  lastHitAt: number;
  /** Seconds he backs off after a full chain (no swings), so a combo doesn't lock you. */
  breather: number;
  strafe: 1 | -1;
  /** His AI on (tests turn it off and drive him by hand). */
  brain: boolean;
};
export type Duel = {
  phase: Phase;
  t: number;
  /** Seconds into the fight (for the trails). */
  clock: number;
  me: Fighter;
  youHp: number;
  foe: Foe;
  /** Your recent positions for your R, newest last. */
  trail: [number, number, number][];
  rewindIn: number;
  /** You hold the pistols: F shoots instead of swinging. */
  ranged: boolean;
  shots: Shot[];
  /** Seconds until your next shot. */
  shotIn: number;
  /** Where your R (or a hit's push) sends you this frame, for the view. */
  moveYou: Vec2 | null;
  /** You're inside his live field this frame: your moves crawl. */
  slowed: boolean;
  seed: number;
};
export type Input = { you: Vec2; facing: Vec2; attack: boolean; block: boolean; dodge: boolean; dir: Vec2; rewind: boolean; away: boolean };
export type Options = { seed?: number; ranged?: boolean };
export type Event =
  | "go" | "swing" | "dodge" | "hit" | "hurt" | "blocked" | "guard-break"
  | "throw" | "windup" | "dash" | "field" | "burst" | "stunned" | "blink" | "foe-rewind" | "rewind" | "shoot"
  | "won" | "lost" | "gave-up";

export const YOU_HP = 100;
export const FOE_HP = 140;
export const INTRO = 2.5;
/** His walking pace (m/s), and the distance he likes when nothing's ready. */
export const FOE_SPEED = 4.4;
const FOE_KEEP = 3.2;
const FOE_RADIUS = 0.45;
const YOU_RADIUS = 0.45;
export const RING = { speed: 15, range: 9, radius: 0.75, damage: 8, cooldown: 3.6, windup: 0.35 } as const;
export const DASH = { windup: 0.42, time: 0.3, speed: 17, radius: 1.0, damage: 12, cooldown: 5.5, range: [3.5, 9] as const } as const;
export const FIELD = { delay: 0.8, time: 4, radius: 3, slow: 0.45, cooldown: 10, range: 9, stun: 1.1 } as const;
/** His hits (blade, ring, dash) only make you flinch this long (s): his field is the stun. */
export const FLINCH = 0.15;
/** Your pistol shots in the duel: speed (m/s, the barrier fight's), damage each, how far he must be off the line to be missed (m). */
export const SHOT = { speed: 32, damage: 3, radius: 0.2 } as const;
export const BLINK = { time: 0.22, distance: 4.5, cooldown: 5 } as const;
export const REWIND = { back: 3, heal: 0.3, time: 0.6, below: 0.35 } as const;
/** Your R in the duel: back REWIND.back seconds, this much HP back, then a cooldown. */
export const YOUR_REWIND = { heal: 15, cooldown: 12 } as const;
/** How long he takes to react to your swing (s). */
export const REACT = 0.16;
/** His hourblade's damage against you is scaled by this (your HP is the bigger pool). */
const HIS_MELEE = 1.4;
/** Up close, the pause before his next cut (s): base + up to this much more. */
export const SWING_GAP = [0.45, 0.35] as const;
/** After `count` blade hits in a row (or his finisher) he backs off for `breather` s; the count resets after `reset` s. */
export const CHAIN = { count: 3, reset: 1.2, breather: 0.9 } as const;

const rand = (d: Duel) => (d.seed = (d.seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const norm = (v: Vec2): Vec2 => {
  const n = Math.hypot(v[0], v[1]);
  return n < 1e-6 ? [0, 0] : [v[0] / n, v[1] / n];
};
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function start(foeAt: Vec2, youAt: Vec2, kit: Kit, { seed = 7, ranged = false }: Options = {}): Duel {
  const facing = norm([youAt[0] - foeAt[0], youAt[1] - foeAt[1]]);
  return {
    phase: "intro",
    t: 0,
    clock: 0,
    me: fighter(kit, youAt),
    youHp: YOU_HP,
    foe: {
      f: fighter(BLADE, foeAt, facing[0] === 0 && facing[1] === 0 ? [0, 1] : facing),
      hp: FOE_HP,
      action: { kind: "none" },
      ring: null,
      field: null,
      cd: { throw: 1.2, dash: 2.5, field: 4, blink: 0 },
      rewound: false,
      trail: [],
      threat: 0,
      blockFor: 0,
      thinkIn: 0,
      chain: 0,
      lastHitAt: -99,
      breather: 0,
      strafe: 1,
      brain: true,
    },
    trail: [],
    rewindIn: 0,
    ranged,
    shots: [],
    shotIn: 0,
    moveYou: null,
    slowed: false,
    seed,
  };
}

/** Your swing is coming and he's in its reach: he should do something about it. */
function threatened(me: Fighter, foe: Fighter): boolean {
  const s = me.state;
  if (s.kind !== "attack" && s.kind !== "charge") return false;
  const m = me.kit.moves[s.move]!;
  if (s.kind === "attack" && s.t > m.startup + m.active) return false;
  return inReach(me, m, foe.pos, FOE_RADIUS + 0.6);
}

/** The weapon in your hands changed (keys 1-4 mid-duel): the pistols shoot at once, a new kit takes over once you're idle. */
export function equip(d: Duel, kit: Kit, ranged: boolean) {
  d.ranged = ranged;
  if (d.me.kit !== kit && d.me.state.kind === "idle") d.me.kit = kit;
}

/** You're shooting with him on your line (within the pistols' range): he wants off it. */
function underFire(d: Duel): boolean {
  if (!d.ranged) return false;
  const s = d.shots[d.shots.length - 1];
  if (!s) return false;
  const dx = d.foe.f.pos[0] - d.me.pos[0];
  const dz = d.foe.f.pos[1] - d.me.pos[1];
  const along = dx * d.me.facing[0] + dz * d.me.facing[1];
  const off = Math.abs(dx * d.me.facing[1] - dz * d.me.facing[0]);
  return along > 0 && along < PISTOL.range && off < FOE_RADIUS + 0.6;
}

/** Where the trail was `back` seconds ago (its oldest point if it's shorter). */
function trailAt(trail: [number, number, number][], now: number, back: number): Vec2 | null {
  const p = trail.find((q) => q[0] >= now - back) ?? trail[0];
  return p ? [p[1], p[2]] : null;
}

/** You take `damage` (unless a roll's i-frames or a block from the front saves you, for melee). */
function hurtYou(d: Duel, damage: number, events: Event[]) {
  if (damage <= 0) return;
  d.youHp = Math.max(0, d.youHp - damage);
  events.push("hurt");
}

/** A hit of his not from the blade (the ring, the dash): a roll dodges it, a block in front halves it. */
function trick(d: Duel, from: Vec2, move: Move, events: Event[]): boolean {
  const r = receive(d.me, from, move);
  if (r.result === "dodged") return false;
  if (r.result === "blocked") {
    hurtYou(d, Math.round(move.damage * 0.3), events);
    events.push("blocked");
    return true;
  }
  hurtYou(d, move.damage, events);
  flinch(d.me);
  return true;
}

/** His hits don't stun you: a short flinch at most (his field is the stun). */
function flinch(me: Fighter) {
  if (me.state.kind === "stun") me.state.dur = Math.min(me.state.dur, FLINCH);
}
const RING_HIT: Move = { id: "ring", clip: "", startup: 0, active: 0, recovery: 0, reach: 0, arc: Math.PI, damage: RING.damage, knockback: 1.5, hitstun: 0.3 };
const SHOT_HIT: Move = { id: "shot", clip: "", startup: 0, active: 0, recovery: 0, reach: 0, arc: Math.PI, damage: SHOT.damage, knockback: 0.4, hitstun: 0.12 };
const DASH_HIT: Move = { id: "dash", clip: "", startup: 0, active: 0, recovery: 0, reach: 0, arc: Math.PI, damage: DASH.damage, knockback: 4, hitstun: 0.55, heavy: true };

export function step(d: Duel, dt: number, input: Input): Event[] {
  const events: Event[] = [];
  d.moveYou = null;
  d.slowed = false;
  if (d.phase === "won" || d.phase === "lost" || d.phase === "gave-up") {
    d.t += dt;
    return events;
  }
  if (input.away) {
    d.phase = "gave-up";
    d.t = 0;
    return ["gave-up"];
  }
  d.t += dt;
  const foe = d.foe;
  const hf = foe.f;
  const me = d.me;
  me.pos = [...input.you];
  me.facing = input.facing;
  const toYou = norm([me.pos[0] - hf.pos[0], me.pos[1] - hf.pos[1]]);
  if (toYou[0] !== 0 || toYou[1] !== 0) hf.facing = toYou;
  if (d.phase === "intro") {
    if (d.t >= INTRO) {
      d.phase = "fight";
      d.t = 0;
      events.push("go");
    }
    return events;
  }
  d.clock += dt;

  // --- His field: you're slowed inside it once it's live.
  if (foe.field) {
    const fd = foe.field;
    if (fd.delay > 0) fd.delay -= dt;
    else fd.left -= dt;
    if (fd.left <= 0) foe.field = null;
    else if (fd.delay <= 0) {
      const youIn = dist(fd.at, me.pos) < FIELD.radius;
      if (youIn) d.slowed = true;
      // He's inside it once it's live: it bursts, and stuns you if you're still in it.
      if (dist(fd.at, hf.pos) < FIELD.radius && !vanished(foe)) {
        foe.field = null;
        d.slowed = false;
        events.push("burst");
        if (youIn && !invulnerable(me)) {
          me.state = { kind: "stun", t: 0, dur: FIELD.stun, heavy: false, flinch: me.flinches };
          events.push("stunned");
        }
      }
    }
  }
  const yourDt = d.slowed ? dt * FIELD.slow : dt;

  // --- You: the shared fight moves (slowed in his field), your R.
  const shooting = d.ranged && input.attack;
  for (const e of stepFighter(me, yourDt, { attack: input.attack && !d.ranged, block: input.block, dodge: input.dodge, dir: input.dir } satisfies Intent)) {
    if (e === "swing" || e === "dodge" || e === "guard-break") events.push(e);
  }
  d.trail.push([d.clock, me.pos[0], me.pos[1]]);
  while (d.trail.length > 2 && d.trail[0]![0] < d.clock - REWIND.back - 0.5) d.trail.shift();
  d.rewindIn = Math.max(0, d.rewindIn - dt);
  if (input.rewind && d.rewindIn === 0) {
    d.moveYou = trailAt(d.trail, d.clock, REWIND.back);
    d.youHp = Math.min(YOU_HP, d.youHp + YOUR_REWIND.heal);
    d.rewindIn = YOUR_REWIND.cooldown;
    d.trail = [];
    events.push("rewind");
  }
  // Your pistols: shots fly along where you face (not while you roll, block or reel).
  d.shotIn = Math.max(0, d.shotIn - yourDt);
  if (shooting && d.shotIn === 0 && (me.state.kind === "idle")) {
    d.shotIn = PISTOL.every;
    d.shots.push({ pos: [me.pos[0] + me.facing[0] * 0.6, me.pos[1] + me.facing[1] * 0.6], dir: [...me.facing], left: PISTOL.range, passed: false });
    events.push("shoot");
  }
  for (const s of d.shots) {
    const stepLen = Math.min(s.left, SHOT.speed * dt);
    s.pos = [s.pos[0] + s.dir[0] * stepLen, s.pos[1] + s.dir[1] * stepLen];
    s.left -= stepLen;
    if (!s.passed && !vanished(foe) && dist(s.pos, hf.pos) < FOE_RADIUS + SHOT.radius) {
      const r = receive(hf, me.pos, SHOT_HIT);
      if (r.result === "dodged") s.passed = true; // a roll lets it by: it flies on
      else s.left = 0;
      if (r.result === "blocked") events.push("blocked");
      else if (r.result === "hit") {
        foe.hp = Math.max(0, foe.hp - SHOT.damage);
        events.push("hit");
      }
    }
  }
  d.shots = d.shots.filter((s) => s.left > 0);
  const mine = striking(me);
  if (mine && me.state.kind === "attack" && foe.action.kind !== "blink" && foe.action.kind !== "rewind" && inReach(me, mine.move, hf.pos, FOE_RADIUS)) {
    me.state.hit = true;
    const r = receive(hf, me.pos, mine.move, mine.charge);
    if (r.result === "hit") {
      foe.hp = Math.max(0, foe.hp - r.damage);
      // A hit breaks off whatever trick he was doing.
      if (foe.action.kind === "throw" || foe.action.kind === "windup" || foe.action.kind === "dash") foe.action = { kind: "none" };
      events.push("hit");
    } else if (r.result === "blocked") events.push("blocked");
  }
  if (foe.hp <= 0) {
    if (!foe.rewound) rewindFoe(d, events);
    else {
      d.phase = "won";
      d.t = 0;
      events.push("won");
      return events;
    }
  }

  // --- Him.
  foe.cd.throw = Math.max(0, foe.cd.throw - dt);
  foe.cd.dash = Math.max(0, foe.cd.dash - dt);
  foe.cd.field = Math.max(0, foe.cd.field - dt);
  foe.cd.blink = Math.max(0, foe.cd.blink - dt);
  foe.thinkIn -= dt;
  foe.breather = Math.max(0, foe.breather - dt);
  if (d.clock - foe.lastHitAt > CHAIN.reset) foe.chain = 0;
  foe.trail.push([d.clock, hf.pos[0], hf.pos[1]]);
  while (foe.trail.length > 2 && foe.trail[0]![0] < d.clock - REWIND.back - 0.5) foe.trail.shift();
  foe.threat = threatened(me, hf) || underFire(d) ? foe.threat + dt : 0;
  const gap = dist(hf.pos, me.pos);
  const busy = hf.state.kind !== "idle";
  foe.blockFor = Math.max(0, foe.blockFor - dt);
  let intent: Intent = { attack: false, block: foe.blockFor > 0, dodge: false, dir: [0, 0] };
  let walk: Vec2 = [0, 0];

  const a = foe.action;
  switch (a.kind) {
    case "throw":
      a.t += dt;
      if (a.t >= RING.windup) {
        foe.ring = { pos: [...hf.pos], dir: [...toYou], t: 0, back: false, hitOut: false, hitBack: false };
        foe.action = { kind: "none" };
        foe.cd.throw = RING.cooldown;
        events.push("throw");
      }
      break;
    case "windup":
      a.t += dt;
      if (a.t >= DASH.windup) {
        foe.action = { kind: "dash", t: 0, dir: a.dir, hit: false };
        events.push("dash");
      }
      break;
    case "dash": {
      a.t += dt;
      hf.pos = [hf.pos[0] + a.dir[0] * DASH.speed * dt, hf.pos[1] + a.dir[1] * DASH.speed * dt];
      if (!a.hit && dist(hf.pos, me.pos) < DASH.radius + YOU_RADIUS) {
        a.hit = true;
        if (trick(d, hf.pos, DASH_HIT, events)) d.moveYou = [me.pos[0] + a.dir[0] * 1.5, me.pos[1] + a.dir[1] * 1.5];
      }
      if (a.t >= DASH.time) {
        foe.action = { kind: "none" };
        foe.cd.dash = DASH.cooldown;
      }
      break;
    }
    case "blink":
      a.t += dt;
      if (a.t >= BLINK.time) {
        hf.pos = a.to;
        foe.action = { kind: "none" };
      }
      break;
    case "rewind":
      a.t += dt;
      if (a.t >= REWIND.time) {
        hf.pos = a.to;
        hf.state = { kind: "idle" };
        foe.action = { kind: "none" };
      }
      break;
    case "none": {
      if (!foe.brain || (busy && hf.state.kind !== "block")) break;
      const roll = rand(d);
      if (foe.threat >= REACT) {
        // Your swing is coming: blink away, roll aside or block.
        foe.threat = -1;
        if (foe.cd.blink === 0 && roll < 0.4) blink(d, events);
        else if (roll < 0.75) intent = { attack: false, block: false, dodge: true, dir: rand(d) < 0.5 ? [-toYou[1], toYou[0]] : [toYou[1], -toYou[0]] };
        else {
          foe.blockFor = 0.5;
          intent = { attack: false, block: true, dodge: false, dir: [0, 0] };
        }
        break;
      }
      // His field is live and you're in it: into it, to burst it on you.
      const fd = foe.field;
      if (fd && fd.delay <= 0 && dist(fd.at, me.pos) < FIELD.radius) {
        if (foe.cd.blink === 0) {
          foe.action = { kind: "blink", t: 0, to: [...fd.at] };
          foe.cd.blink = BLINK.cooldown;
          hf.state = { kind: "idle" };
          events.push("blink");
        } else {
          const to = norm([fd.at[0] - hf.pos[0], fd.at[1] - hf.pos[1]]);
          walk = [to[0] * FOE_SPEED * 1.3, to[1] * FOE_SPEED * 1.3];
        }
        break;
      }
      if (foe.breather > 0) {
        walk = keepDistance(foe, toYou, Math.min(gap, FOE_KEEP - 1.5));
        break;
      }
      if (foe.blockFor > 0) {
        walk = [0, 0];
        break;
      }
      if (foe.thinkIn > 0) {
        // Up close he holds his ground while he thinks (a window to roll or swing), rather than cutting on cooldown.
        walk = gap < BLADE.moves.cut!.reach + 0.3 ? [0, 0] : keepDistance(foe, toYou, gap);
        break;
      }
      const close = gap < BLADE.moves.cut!.reach + 0.2;
      foe.thinkIn = close ? SWING_GAP[0] + rand(d) * SWING_GAP[1] : 0.25 + rand(d) * 0.3;
      if (close) intent = { attack: true, block: false, dodge: false, dir: [0, 0] };
      else if (foe.cd.field === 0 && gap < FIELD.range && roll < 0.35) {
        foe.field = { at: [...me.pos], delay: FIELD.delay, left: FIELD.time };
        foe.cd.field = FIELD.cooldown;
        events.push("field");
      } else if (foe.cd.dash === 0 && gap > DASH.range[0] && gap < DASH.range[1] && roll < 0.7) {
        foe.action = { kind: "windup", t: 0, dir: [...toYou] };
        events.push("windup");
      } else if (foe.cd.throw === 0 && !foe.ring && gap > 3) foe.action = { kind: "throw", t: 0 };
      else if (foe.cd.blink === 0 && gap > 6 && roll < 0.5) blink(d, events);
      else walk = keepDistance(foe, toYou, gap);
      break;
    }
  }
  // His blade on the fight core: a held attack only for a tap (he doesn't charge).
  const his_ = [...stepFighter(hf, dt, intent), ...(intent.attack ? stepFighter(hf, 0, { attack: false, block: false, dodge: false, dir: [0, 0] }) : [])];
  for (const e of his_) if (e === "swing" || e === "dodge") events.push(e);
  const forced = motion(hf);
  const v = forced ?? walk;
  if (foe.action.kind === "none") hf.pos = [hf.pos[0] + v[0] * dt, hf.pos[1] + v[1] * dt];
  // Never inside you.
  const g = dist(hf.pos, me.pos);
  if (g < FOE_RADIUS + YOU_RADIUS && g > 1e-6) {
    const k = (FOE_RADIUS + YOU_RADIUS) / g;
    hf.pos = [me.pos[0] + (hf.pos[0] - me.pos[0]) * k, me.pos[1] + (hf.pos[1] - me.pos[1]) * k];
  }
  const his = striking(hf);
  if (his && hf.state.kind === "attack" && inReach(hf, his.move, me.pos, YOU_RADIUS)) {
    hf.state.hit = true;
    const r = receive(me, hf.pos, his.move, his.charge);
    if (r.result === "hit") {
      hurtYou(d, Math.round(r.damage * HIS_MELEE), events);
      flinch(me);
      foe.chain++;
      foe.lastHitAt = d.clock;
      if (foe.chain >= CHAIN.count || his.move.id === "finisher") {
        foe.chain = 0;
        foe.breather = CHAIN.breather;
      }
    } else if (r.result === "blocked") events.push("blocked");
  }

  // --- The ring: out, then back to his hand; it hits you once each way.
  const ring = foe.ring;
  if (ring) {
    ring.t += dt;
    if (!ring.back) {
      ring.pos = [ring.pos[0] + ring.dir[0] * RING.speed * dt, ring.pos[1] + ring.dir[1] * RING.speed * dt];
      if (ring.t * RING.speed >= RING.range) ring.back = true;
    } else {
      const home = norm([hf.pos[0] - ring.pos[0], hf.pos[1] - ring.pos[1]]);
      ring.pos = [ring.pos[0] + home[0] * RING.speed * dt, ring.pos[1] + home[1] * RING.speed * dt];
      if (dist(ring.pos, hf.pos) < 0.6) foe.ring = null;
    }
    // Once per pass: a roll through it lets it by, anything else takes it (a block, half).
    if (foe.ring && dist(ring.pos, me.pos) < RING.radius + YOU_RADIUS && !(ring.back ? ring.hitBack : ring.hitOut)) {
      if (!invulnerable(me)) trick(d, ring.pos, RING_HIT, events);
      if (ring.back) ring.hitBack = true;
      else ring.hitOut = true;
    }
  }

  if (d.youHp <= 0) {
    d.phase = "lost";
    d.t = 0;
    events.push("lost");
  }
  return events;
}

/** Circle at his favourite distance, closing in when you're far. */
function keepDistance(foe: Foe, toYou: Vec2, gap: number): Vec2 {
  const side: Vec2 = [-toYou[1] * foe.strafe, toYou[0] * foe.strafe];
  const inward = gap > FOE_KEEP + 1 ? 1 : gap < FOE_KEEP - 1 ? -0.6 : 0;
  const v = norm([toYou[0] * inward + side[0] * 0.6, toYou[1] * inward + side[1] * 0.6]);
  return [v[0] * FOE_SPEED, v[1] * FOE_SPEED];
}

/** Gone, and back a few meters to your side (or behind you when he's far). */
function blink(d: Duel, events: Event[]) {
  const foe = d.foe;
  const me = d.me.pos;
  const toYou = norm([me[0] - foe.f.pos[0], me[1] - foe.f.pos[1]]);
  const side = rand(d) < 0.5 ? 1 : -1;
  foe.strafe = side as 1 | -1;
  const far = dist(foe.f.pos, me) > 6;
  const to: Vec2 = far
    ? [me[0] - toYou[0] * 2.4 + -toYou[1] * side * 1.2, me[1] - toYou[1] * 2.4 + toYou[0] * side * 1.2]
    : [foe.f.pos[0] + -toYou[1] * side * BLINK.distance, foe.f.pos[1] + toYou[0] * side * BLINK.distance];
  foe.action = { kind: "blink", t: 0, to };
  foe.cd.blink = BLINK.cooldown;
  foe.f.state = { kind: "idle" };
  events.push("blink");
}

/** Knocked down for the first time: back to where he stood 3 s ago, with some HP. Once. */
function rewindFoe(d: Duel, events: Event[]) {
  const foe = d.foe;
  foe.rewound = true;
  foe.hp = Math.round(FOE_HP * REWIND.heal);
  foe.action = { kind: "rewind", t: 0, to: trailAt(foe.trail, d.clock, REWIND.back) ?? [...foe.f.pos] };
  foe.ring = null;
  events.push("foe-rewind");
}

/** Which clip shows him now (scrubbed when a progress is given). */
export function foeClip(foe: Foe): { clip: string; progress?: number } {
  const a = foe.action;
  if (a.kind === "throw") return { clip: "OverhandThrow", progress: Math.min(1, (a.t / RING.windup) * 0.55) };
  if (a.kind === "windup") return { clip: "Sword_Dash", progress: Math.min(1, a.t / DASH.windup) * 0.3 };
  if (a.kind === "dash") return { clip: "Sword_Dash", progress: 0.3 + Math.min(1, a.t / DASH.time) * 0.5 };
  if (a.kind === "blink" || a.kind === "rewind") return { clip: "Sword_Idle" };
  const c = foe.f.state.kind === "idle" ? null : clipOfState(foe.f);
  return c ?? { clip: "Sword_Idle" };
}
function clipOfState(f: Fighter): { clip: string; progress?: number } | null {
  const c = clipOf(f);
  if (!c) return null;
  return "loop" in c ? { clip: c.clip } : { clip: c.clip, progress: c.progress };
}

/** He's gone mid-blink or mid-rewind (the view fades him). */
export const vanished = (foe: Foe) => foe.action.kind === "blink" || foe.action.kind === "rewind";
