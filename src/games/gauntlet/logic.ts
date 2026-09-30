/**
 * The gauntlet (a secret): Nathan's mind-controlled robotic hand (bac SI, 2013), the way he
 * sees it: a power gauntlet. You concentrate and a noisy "attention" climbs, like the real
 * MindWave headset's; each threshold lights the next of five stones (the project's five
 * LEDs), which stay lit, like its "paliers". Lose focus and the unlocked ones go out; a
 * blink (the project's eye-blink button) locks them, at a small cost, since a blink
 * disturbs the headset. Five lit: the blink snaps instead, then it recharges.
 * Pure (9A): no three.js, no React.
 */

export type Gauntlet = {
  /** 0..100, like the headset's attention eSense. */
  attention: number;
  /** Stones lit (0..5). */
  stones: number;
  /** Stones a blink has locked (they don't go out when focus drops). */
  locked: number;
  charged: boolean;
  /** Seconds until it can charge again after a snap. */
  recharge: number;
  /** The headset's wander: a slow drift, plus the odd distraction. */
  drift: number;
  seed: number;
};
export type Input = { focus: boolean; blink: boolean };
export type Event = "stone" | "lost" | "locked" | "charged" | "snap";

/** The stones are the project's five LEDs: green, green, yellow, orange, red. */
export const STONE_COLORS = ["#3FD16B", "#8BE04A", "#F2D32C", "#F59A2B", "#E5392F"] as const;
/** The project's LED thresholds. */
export const THRESHOLDS = [30, 40, 50, 60, 70] as const;
export const STONES = THRESHOLDS.length;
/** Below this, focus is lost: unlocked stones go out. */
export const LOST = 15;
export const RISE = 24; // attention per second while concentrating
export const FALL = 30; // per second when not
export const BLINK_COST = 12;
export const RECHARGE = 20;
/** Distractions per second while concentrating (the headset's "binary" feel), and their size. */
const DISTRACTION_RATE = 0.25;
const DISTRACTION = [20, 38] as const;

export const init = (seed = 11): Gauntlet => ({ attention: 0, stones: 0, locked: 0, charged: false, recharge: 0, drift: 0, seed });

function rand(g: Gauntlet): number {
  g.seed = (g.seed * 1103515245 + 12345) % 2147483648;
  return g.seed / 2147483648;
}

/** Advances by dt seconds. Mutates `g`; returns what happened. */
export function step(g: Gauntlet, dt: number, input: Input): Event[] {
  const events: Event[] = [];
  g.recharge = Math.max(0, g.recharge - dt);

  // The headset's attention: climbs while you focus, falls when you don't, and wanders.
  g.drift = Math.max(-12, Math.min(12, g.drift + (rand(g) - 0.5) * 60 * dt));
  const focusing = input.focus && g.recharge === 0;
  g.attention += ((focusing ? RISE : -FALL) + g.drift) * dt;
  if (focusing && rand(g) < DISTRACTION_RATE * dt) g.attention -= DISTRACTION[0] + rand(g) * (DISTRACTION[1] - DISTRACTION[0]);
  g.attention = Math.max(0, Math.min(100, g.attention));

  if (input.blink) {
    if (g.charged) {
      Object.assign(g, { stones: 0, locked: 0, charged: false, recharge: RECHARGE, attention: 0 });
      events.push("snap");
      return events;
    }
    g.locked = g.stones;
    g.attention = Math.max(0, g.attention - BLINK_COST);
    if (g.stones > 0) events.push("locked");
  }

  if (!g.charged && g.recharge === 0) {
    while (g.stones < STONES && g.attention >= THRESHOLDS[g.stones]!) {
      g.stones += 1;
      events.push("stone");
    }
    if (g.stones === STONES) {
      g.charged = true;
      events.push("charged");
    } else if (g.attention < LOST && g.stones > g.locked) {
      g.stones = g.locked;
      events.push("lost");
    }
  }
  return events;
}
