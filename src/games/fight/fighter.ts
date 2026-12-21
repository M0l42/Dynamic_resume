/**
 * One fighter's moves, as a state machine (Docs/designs/fight-system.md). Shared by every
 * fight: the player and the opponents run the same rules, so a roll, a block or a combo
 * works the same for both. Pure (9A): no three.js, no React.
 *
 * - Tap attack: the kit's light attack; tap again during it to chain the combo.
 * - Hold attack: charge the heavy attack, release to swing (the longer, the harder).
 * - Dodge: a roll, invulnerable for most of it; also cancels a block or an attack's recovery.
 * - Block (held): hits from the front cost guard instead of health; an empty guard breaks.
 *
 * Positions belong to the caller (the player is a physics body, an opponent a simulation):
 * the fighter says what it's doing, how it's forced to move (`motion`) and which clip shows it.
 * What a hit does (HP, or Smash's % and launch) is the caller's rule too: `receive` returns
 * the damage and the push, and leaves the fighter stunned, blocking or untouched.
 */

export type Vec2 = [number, number];

export type Move = {
  id: string;
  /** The animation clip that shows it, scrubbed over the move (startup + active + recovery). */
  clip: string;
  /** Part of the clip the move plays, as fractions of it (default: all of it). */
  clipRange?: [number, number];
  /** Seconds: the windup, the window the hit can land in, then the recovery. */
  startup: number;
  active: number;
  recovery: number;
  /** Where it lands: up to `reach` m, within `arc` radians either side of the facing. */
  reach: number;
  arc: number;
  damage: number;
  /** Push on hit (m/s); Smash turns it into a launch that grows with %. */
  knockback: number;
  /** Seconds the target can't act. */
  hitstun: number;
  /** Knocks the target down (the big hit reaction) instead of a flinch. */
  heavy?: boolean;
  /** Forward speed (m/s) during the startup and the active window: steps into the hit. */
  lunge?: number;
  /** The combo's next move, if attack is tapped again before this one's recovery ends. */
  next?: string;
  /** A charged move (the heavy): held up to `max` s; damage and knockback grow up to ×`scale`. */
  charge?: { max: number; scale: number };
};

export type Kit = {
  name: string;
  light: string;
  heavy: string;
  moves: Record<string, Move>;
  /** Clip while blocking, and the idle stance in a fight. */
  blockClip: string;
};

export type State =
  | { kind: "idle" }
  | { kind: "charge"; move: string; t: number }
  | { kind: "attack"; move: string; t: number; charge: number; hit: boolean; queued: boolean }
  | { kind: "dodge"; t: number; dir: Vec2 }
  | { kind: "block"; t: number }
  | { kind: "stun"; t: number; dur: number; heavy: boolean; flinch: number }
  | { kind: "broken"; t: number };

export type Fighter = {
  pos: Vec2;
  /** Unit vector it faces (x, z). */
  facing: Vec2;
  state: State;
  /** 0..1: blocking spends it, it refills when not blocking; at 0 the guard breaks. */
  guard: number;
  dodgeIn: number;
  /** How long attack has been held (to tell a tap from a charge). */
  held: number;
  wasHeld: boolean;
  /** Counts flinches, to alternate the two hit clips. */
  flinches: number;
  /** A dodge pressed while it couldn't happen yet (mid-flinch, mid-swing) waits this long (s). */
  dodgeBuffer: number;
  bufferedDir: Vec2;
  kit: Kit;
};

/** What the fighter wants this frame. `dodge` is a press (an edge), `attack` and `block` are held. */
export type Intent = { attack: boolean; block: boolean; dodge: boolean; dir: Vec2 };
export type FighterEvent = "swing" | "charge" | "dodge" | "guard-break";

/** Held longer than this, attack charges the heavy instead of a light tap. */
export const HOLD = 0.22;
export const DODGE = { time: 0.5, iframes: [0.04, 0.36] as const, speed: 7.5, cooldown: 0.3 };
/** How long a dodge pressed too early stays wanted (input buffering, as fighting games do). */
export const BUFFER = 0.2;
export const GUARD = { drain: 0.12, perDamage: 0.035, regen: 0.3, broken: 1.3, arc: 1.2 };

export function fighter(kit: Kit, pos: Vec2 = [0, 0], facing: Vec2 = [0, 1]): Fighter {
  return { pos: [...pos], facing: [...facing], state: { kind: "idle" }, guard: 1, dodgeIn: 0, held: 0, wasHeld: false, flinches: 0, dodgeBuffer: 0, bufferedDir: [0, 0], kit };
}

const total = (m: Move) => m.startup + m.active + m.recovery;
const norm = (v: Vec2): Vec2 => {
  const n = Math.hypot(v[0], v[1]);
  return n < 1e-6 ? [0, 0] : [v[0] / n, v[1] / n];
};

export const moveOf = (f: Fighter): Move | null =>
  f.state.kind === "attack" || f.state.kind === "charge" ? (f.kit.moves[f.state.move] ?? null) : null;

/** Free to walk around (not attacking, rolling, stunned or broken). Blocking walks slowly. */
export const canMove = (f: Fighter) => f.state.kind === "idle" || f.state.kind === "block" || f.state.kind === "charge";
/** Walking speed factor for the state: slower while blocking or charging. */
export const moveScale = (f: Fighter) => (f.state.kind === "idle" ? 1 : f.state.kind === "block" ? 0.35 : f.state.kind === "charge" ? 0.25 : 0);
export const invulnerable = (f: Fighter) =>
  f.state.kind === "dodge" && f.state.t >= DODGE.iframes[0] && f.state.t <= DODGE.iframes[1];

/** A roll, a block or an attack's recovery can be cancelled by a dodge; idle can do anything. */
function canDodge(f: Fighter): boolean {
  if (f.dodgeIn > 0) return false;
  const s = f.state;
  if (s.kind === "idle" || s.kind === "block" || s.kind === "charge") return true;
  if (s.kind === "attack") {
    const m = f.kit.moves[s.move]!;
    return s.t >= m.startup + m.active;
  }
  return false;
}

function startAttack(f: Fighter, move: string, charge: number, events: FighterEvent[]) {
  f.state = { kind: "attack", move, t: 0, charge, hit: false, queued: false };
  events.push("swing");
}

export function step(f: Fighter, dt: number, intent: Intent): FighterEvent[] {
  const events: FighterEvent[] = [];
  f.dodgeIn = Math.max(0, f.dodgeIn - dt);
  const pressed = intent.attack && !f.wasHeld;
  const released = !intent.attack && f.wasHeld;
  f.held = intent.attack ? f.held + dt : 0;
  f.wasHeld = intent.attack;
  const s = f.state;
  if (s.kind !== "block" && s.kind !== "broken") f.guard = Math.min(1, f.guard + GUARD.regen * dt);

  if (intent.dodge) {
    f.dodgeBuffer = BUFFER;
    f.bufferedDir = intent.dir;
  } else f.dodgeBuffer = Math.max(0, f.dodgeBuffer - dt);
  if (f.dodgeBuffer > 0 && canDodge(f)) {
    f.dodgeBuffer = 0;
    const want = norm(intent.dodge ? intent.dir : f.bufferedDir);
    // No direction: roll back, away from what you face.
    const dir: Vec2 = want[0] === 0 && want[1] === 0 ? [-f.facing[0], -f.facing[1]] : want;
    f.state = { kind: "dodge", t: 0, dir };
    f.dodgeIn = DODGE.time + DODGE.cooldown;
    events.push("dodge");
    return events;
  }

  switch (s.kind) {
    case "idle":
    case "block": {
      if (intent.block) {
        if (s.kind === "idle") f.state = { kind: "block", t: 0 };
        else {
          s.t += dt;
          f.guard -= GUARD.drain * dt;
          if (f.guard <= 0) breakGuard(f, events);
        }
      } else if (s.kind === "block") f.state = { kind: "idle" };
      // A tap swings on release; a hold past HOLD starts charging the heavy.
      if (f.state.kind === "idle") {
        if (intent.attack && f.held >= HOLD) {
          f.state = { kind: "charge", move: f.kit.heavy, t: 0 };
          events.push("charge");
        } else if (released) startAttack(f, f.kit.light, 0, events);
      }
      break;
    }
    case "charge": {
      s.t += dt;
      const m = f.kit.moves[s.move]!;
      const max = m.charge?.max ?? 1;
      if (!intent.attack || s.t >= max + 0.4) startAttack(f, s.move, Math.min(1, s.t / max), events);
      break;
    }
    case "attack": {
      s.t += dt;
      const m = f.kit.moves[s.move]!;
      if (pressed && m.next) s.queued = true;
      // The combo: a tap queued during this move chains into the next once the hit window is over.
      if (s.queued && m.next && s.t >= m.startup + m.active) startAttack(f, m.next, 0, events);
      else if (s.t >= total(m)) f.state = { kind: "idle" };
      break;
    }
    case "dodge":
      s.t += dt;
      if (s.t >= DODGE.time) f.state = { kind: "idle" };
      break;
    case "stun":
      s.t += dt;
      if (s.t >= s.dur) f.state = { kind: "idle" };
      break;
    case "broken":
      s.t += dt;
      if (s.t >= GUARD.broken) {
        f.state = { kind: "idle" };
        f.guard = 0.5;
      }
      break;
  }
  return events;
}

function breakGuard(f: Fighter, events: FighterEvent[]) {
  f.guard = 0;
  f.state = { kind: "broken", t: 0 };
  events.push("guard-break");
}

/**
 * While rolling: how far (radians, about +Y) the body turns from its facing toward the roll's
 * direction, so a roll to the side or back is a real roll that way (the clip is a forward roll)
 * rather than a forward roll sliding sideways. Null when not rolling.
 */
export function dodgeTurn(f: Fighter): number | null {
  const s = f.state;
  if (s.kind !== "dodge") return null;
  const turn = Math.atan2(s.dir[0], s.dir[1]) - Math.atan2(f.facing[0], f.facing[1]);
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

/** The velocity the state forces (a roll, stepping into a hit), or null: the fighter walks as it likes. */
export function motion(f: Fighter): Vec2 | null {
  const s = f.state;
  if (s.kind === "dodge") {
    // Fast out, easing at the end of the roll.
    const k = DODGE.speed * (s.t < DODGE.time * 0.7 ? 1 : Math.max(0, 1 - (s.t - DODGE.time * 0.7) / (DODGE.time * 0.3)));
    return [s.dir[0] * k, s.dir[1] * k];
  }
  if (s.kind === "attack") {
    const m = f.kit.moves[s.move]!;
    const lunge = s.t < m.startup + m.active ? (m.lunge ?? 0) : 0;
    return [f.facing[0] * lunge, f.facing[1] * lunge];
  }
  if (s.kind === "stun" || s.kind === "broken") return [0, 0];
  return null;
}

/** The move landing right now (in its active window, not yet connected), with its charge. */
export function striking(f: Fighter): { move: Move; charge: number } | null {
  const s = f.state;
  if (s.kind !== "attack" || s.hit) return null;
  const m = f.kit.moves[s.move]!;
  return s.t >= m.startup && s.t <= m.startup + m.active ? { move: m, charge: s.charge } : null;
}

/** Whether `target` (a point) is inside the move's reach and arc from the fighter. */
export function inReach(f: Fighter, move: Move, target: Vec2, targetRadius = 0.4): boolean {
  const dx = target[0] - f.pos[0];
  const dz = target[1] - f.pos[1];
  const d = Math.hypot(dx, dz);
  if (d > move.reach + targetRadius) return false;
  if (d < 1e-6) return true;
  return (dx * f.facing[0] + dz * f.facing[1]) / d >= Math.cos(move.arc);
}

export type Received = {
  result: "hit" | "blocked" | "dodged";
  damage: number;
  /** Push direction (unit, from the attacker to the target) and its speed. */
  dir: Vec2;
  knockback: number;
};

/**
 * A hit reaching `target` from `from` (the attacker's position). Dodging (invulnerable)
 * avoids it; blocking it from the front costs guard; otherwise it stuns. Charge scales a
 * charged move. The caller applies the damage to its own rule (HP or %).
 */
/** How much a charge (0..1) multiplies a charged move's damage and knockback. */
export const chargeScale = (move: Move, charge: number) => (move.charge ? 1 + (move.charge.scale - 1) * charge : 1);

export function receive(target: Fighter, from: Vec2, move: Move, charge = 0): Received {
  const scale = chargeScale(move, charge);
  const dir = norm([target.pos[0] - from[0], target.pos[1] - from[1]]);
  const away: Vec2 = dir[0] === 0 && dir[1] === 0 ? [-target.facing[0], -target.facing[1]] : dir;
  const damage = move.damage * scale;
  const knockback = move.knockback * scale;
  if (invulnerable(target)) return { result: "dodged", damage: 0, dir: away, knockback: 0 };
  // Blocking covers the front: the attacker within GUARD.arc of where the target faces.
  const facingAttacker = -(away[0] * target.facing[0] + away[1] * target.facing[1]) >= Math.cos(GUARD.arc);
  if (target.state.kind === "block" && facingAttacker) {
    target.guard -= damage * GUARD.perDamage;
    if (target.guard <= 0) {
      const events: FighterEvent[] = [];
      breakGuard(target, events);
    }
    return { result: "blocked", damage: 0, dir: away, knockback: knockback * 0.25 };
  }
  target.flinches++;
  target.state = { kind: "stun", t: 0, dur: move.hitstun * scale, heavy: Boolean(move.heavy) || charge > 0.6, flinch: target.flinches };
  return { result: "hit", damage, dir: away, knockback };
}

/** Which clip shows the fighter now, and how far through it (0..1), or `loop` for a looping clip. */
export function clipOf(f: Fighter): { clip: string; progress: number } | { clip: string; loop: true } | null {
  const s = f.state;
  switch (s.kind) {
    case "attack": {
      const m = f.kit.moves[s.move]!;
      const [a, b] = m.clipRange ?? [0, 1];
      return { clip: m.clip, progress: a + (b - a) * Math.min(1, s.t / total(m)) };
    }
    case "charge": {
      // Held at the end of the windup, wound up and waiting.
      const m = f.kit.moves[s.move]!;
      const [a, b] = m.clipRange ?? [0, 1];
      return { clip: m.clip, progress: a + (b - a) * (m.startup / total(m)) * 0.8 };
    }
    case "dodge":
      return { clip: "Roll", progress: Math.min(1, s.t / DODGE.time) };
    case "block":
      return { clip: f.kit.blockClip, loop: true };
    case "stun":
      return s.heavy
        ? { clip: "Hit_Knockback", progress: Math.min(1, s.t / s.dur) }
        : { clip: s.flinch % 2 ? "Hit_Chest" : "Hit_Head", progress: Math.min(1, s.t / s.dur) };
    case "broken":
      return { clip: "Idle_Shield_Break", progress: Math.min(1, s.t / GUARD.broken) };
    default:
      return null;
  }
}
