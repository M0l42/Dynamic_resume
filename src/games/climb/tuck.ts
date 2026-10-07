/**
 * How a climber hangs from the wall (pure, no three.js), in the vertical plane through the climber.
 * The arms are straight and the body hangs from them: the shoulders are straight under the hands. The
 * feet are on the wall (holds, or pushed against it) and the legs are bent, so the hips swing out
 * from the wall until the legs reach: the torso leans in at the top, hips out. The nearer the feet
 * are to the hands, the further out the hips go; with the feet far below, the body hangs close to
 * the wall. An overhang or a slab changes nothing here: the real hand and foot places carry it.
 *
 * Heights are `y`, and `o` is how far out from the wall's line, horizontally.
 */

export type Spot = { y: number; o: number };

export type TuckInput = {
  feet: Spot;
  hands: Spot;
  /** Hips to shoulders. */
  torso: number;
  /** The legs' longest reach (hip to ankle), and how bent they sit by default (a fraction of it). */
  legMax: number;
  legBent: number;
  /** The arms' reach from the shoulders to the hands when straight (already shortened for hands off to the side). */
  arms: number;
  /** How far out from the hands the shoulders sit (the arms are straight, not quite vertical). */
  shoulderOut: number;
};

export type Tuck = { hips: Spot; shoulders: Spot; /** Radians the torso leans in at the top, from vertical (negative: away). */ lean: number };

/** Legs tried, as a fraction of the default bend: that first, then straighter and more bent. */
const LEG_FRACTIONS = [1, 0.9, 1.1, 0.8, 1.2];
/** The torso never leans in further than this at the top (radians from vertical): past it the body would fold over its hips. */
const MAX_LEAN = 0.75;
/** How far from reaching the feet a solution may be before it's no solution (m): the foot falls short rather than the body folding. */
const GOOD = 0.04;
const ACCEPT = 0.45;

export function tuckBody(i: TuckInput): Tuck | null {
  const shoulders: Spot = { y: i.hands.y - i.arms, o: i.hands.o + i.shoulderOut };
  let fallback: { lean: number; hips: Spot; error: number } | null = null;
  for (const fraction of LEG_FRACTIONS) {
    const leg = Math.min(i.legMax * 0.98, i.legMax * i.legBent * fraction);
    // The hips swing on the torso's length from the shoulders; which swing puts them a leg's length from the feet?
    // Of the swings that reach, the one with the hips furthest out: the knees then bend toward the wall, as a knee does.
    let best: { lean: number; hips: Spot; error: number } | null = null;
    for (let lean = -0.3; lean <= MAX_LEAN; lean += 0.025) {
      const hips: Spot = { y: shoulders.y - i.torso * Math.cos(lean), o: shoulders.o + i.torso * Math.sin(lean) };
      if (hips.y < i.feet.y + 0.35 * leg) continue;
      const error = Math.abs(Math.hypot(hips.y - i.feet.y, hips.o - i.feet.o) - leg);
      const better = !best || (error < GOOD ? best.error >= GOOD || hips.o > best.hips.o : best.error >= GOOD && error < best.error - 1e-9);
      if (better) best = { lean, hips, error };
    }
    if (!best) continue;
    if (best.error < GOOD) return { hips: best.hips, shoulders, lean: best.lean };
    if (!fallback || best.error < fallback.error) fallback = best;
  }
  // No lean within the cap reaches the feet exactly: take the nearest (the legs will stretch or fall a little short).
  return fallback && fallback.error < ACCEPT ? { hips: fallback.hips, shoulders, lean: fallback.lean } : null;
}
