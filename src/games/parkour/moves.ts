/**
 * Parkour moves for the walker, anywhere in the world (the course is only a timed place to
 * practise them): which move an obstacle ahead calls for, and the path the body takes through
 * it. Pure: the controller (controllers/parkour.ts) probes the physics world for the numbers
 * below and plays the result. Heights are above the walker's feet, distances along its heading.
 */

export type Obstacle = {
  /** Distance from the walker's center to the obstacle's face. */
  face: number;
  /** Height of its top above the feet. */
  top: number;
  /** How far the top runs along the heading before it ends or drops away (Infinity: past what could be probed). */
  depth: number;
  /** Room above the top to pass through (no ceiling). */
  clear: boolean;
  /** Where the ground is beyond it, relative to the feet (negative: below), when it ends within reach. */
  landing: number | null;
};

export type Move = "vault" | "mantle";

/** Ecctrl steps up by itself, and a jump clears about 0.8 m: below this an obstacle is just in the way. */
export const STEP = 0.4;
/** The highest top to vault over (hands on it, legs through), and the highest to climb onto (hands reach the edge from a jump). */
export const VAULT_MAX = 1.1;
export const MANTLE_MAX = 2.3;
/** An obstacle thinner than this (along the heading) is vaulted; a deeper one is a platform to climb onto. */
export const THIN = 1.8;
/** How close the face must be (walker's center) for a move to start. */
export const REACH = 0.9;
/** Running speed from which a vault happens by itself; slower, it takes a jump press. */
export const VAULT_SPEED = 3;

export type Stance = { grounded: boolean; forward: boolean; jump: boolean; speed: number };

/** The move an obstacle ahead calls for given how the walker stands and moves, or null. */
export function chooseMove(o: Obstacle | null, s: Stance): Move | null {
  if (!o || !o.clear || !s.grounded || !s.forward || o.face > REACH || o.top <= STEP) return null;
  if (o.top <= VAULT_MAX && o.depth <= THIN && (s.speed >= VAULT_SPEED || s.jump)) return "vault";
  // A platform (or anything taller than a vault): climbed onto by a jump press, or by itself when it is a deep one waist-high.
  const platform = o.depth > THIN;
  if (o.top > 0.7 && o.top <= MANTLE_MAX && (s.jump || (platform && o.top <= VAULT_MAX && s.speed > 1))) return "mantle";
  return null;
}

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Clearance kept over the top while passing it, m. */
const OVER = 0.12;
/** The capsule's radius: its edge reaches this far past its center. */
const RADIUS = 0.3;
/** How far past the far edge the vault lands. */
const LAND_RUN = 0.55;

/** Total distance a vault covers, from the start to the landing. */
export const vaultLength = (o: Obstacle) => o.face + o.depth + RADIUS + LAND_RUN;

/**
 * Feet height (above where they started) at `s` meters along a vault: up before the face so
 * the feet are above the top the moment the capsule overlaps it, held over it, then down
 * to the ground beyond.
 */
export function vaultFeet(o: Obstacle, s: number): number {
  const over = o.top + OVER;
  const riseEnd = o.face - RADIUS;
  const riseStart = Math.max(0, riseEnd - 0.55);
  const dropStart = o.face + o.depth + RADIUS;
  const landing = o.landing ?? 0;
  if (s < riseEnd) return over * smooth((s - riseStart) / Math.max(0.01, riseEnd - riseStart));
  if (s <= dropStart) return over;
  return over + (landing - over) * smooth((s - dropStart) / LAND_RUN);
}

/** How long a vault takes at a run: the distance at a vaulting pace, never snappier than this. */
export const vaultDuration = (o: Obstacle) => Math.max(0.55, vaultLength(o) / 6);

/** A ledge climb in three beats: the jump-grab up the wall, the pull over the edge, the stand. */
export type MantleBeat = "grab" | "pull" | "stand";
export type MantleAt = {
  beat: MantleBeat;
  /** The center's distance from the wall face along the heading: negative while still in front of it, positive over the platform. */
  along: number;
  /** The center's height above where it started. */
  rise: number;
  /** 0 to 1 over the whole climb. */
  progress: number;
};

/** The center rides this far above the feet (ecctrl's float included). */
export const CENTER_ABOVE_FEET = 0.84;
/** Hanging by the hands from the edge, the center is this far under it (the arms' reach and the torso below the shoulders). */
const HANG_UNDER_EDGE = 0.535;
/** The hips are this far under the center, and clear the edge once this far above it. */
const HIPS_BELOW_CENTER = 0.16;
/** While hanging, the center is this far from the wall face; standing on top, this far past its edge. */
export const HANG_GAP = 0.2;
export const STAND_PAST = 0.35;

export const mantleDuration = (top: number) => 0.85 + 0.2 * Math.max(0, top - 1);

/** How high the center rises above its start to hang from a ledge `top` high: none for a low one (the hands reach it standing). */
export const hangRise = (top: number) => Math.max(0, top - HANG_UNDER_EDGE - CENTER_ABOVE_FEET);
/** And to stand on top of it. */
export const standRise = (top: number) => top + 0.02;

/** Where the center is `t` seconds into a climb onto a ledge `top` high whose face was `face` away. */
export function mantleAt(top: number, face: number, t: number): MantleAt {
  const total = mantleDuration(top);
  const grabEnd = 0.3 * total;
  const pullEnd = 0.75 * total;
  const progress = Math.min(1, Math.max(0, t / total));
  const hang = hangRise(top);
  const stand = standRise(top);
  if (t < grabEnd) {
    const k = smooth(t / grabEnd);
    return { beat: "grab", along: -face + (face - HANG_GAP) * k, rise: hang * k, progress };
  }
  if (t < pullEnd) {
    // Up the face until the hips are over the edge, and only then forward over it.
    const k = (t - grabEnd) / (pullEnd - grabEnd);
    const up = smooth(k / 0.75);
    const over = smooth((k - 0.5) / 0.5);
    return { beat: "pull", along: -HANG_GAP + (HANG_GAP + STAND_PAST) * over, rise: hang + (stand - hang) * up, progress };
  }
  return { beat: "stand", along: STAND_PAST, rise: stand, progress };
}

/** The height of the hips above the feet's start for a center `rise` above its start: used to know when they clear the edge. */
export const hipsHeight = (rise: number) => CENTER_ABOVE_FEET + rise - HIPS_BELOW_CENTER;
