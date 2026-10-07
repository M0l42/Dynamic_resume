/**
 * How a climber tucks (pure, no three.js). With the feet on holds and the hands on holds, the body
 * isn't pressed against the wall: it sits out from it, knees bent, arms straight. This solves that in
 * the vertical plane through the climber: given where the feet and the hands are (height `y`, and `o`,
 * how far out from the wall's line, horizontally), where the hips and the shoulders go.
 *
 *   hips P and shoulders S = P + torso·(up, leaning φ toward the wall)
 *   |P − feet| = how bent the legs are      |S − hands| = the arms, straight
 *
 * Two circles meet in two points; the one with the hips further out is taken. Of the leans that
 * work, the one nearest the preferred lean.
 */

export type Spot = { y: number; o: number };

export type TuckInput = {
  feet: Spot;
  hands: Spot;
  /** Hips to shoulders. */
  torso: number;
  /** The legs' longest reach (hip to sole), and how bent they sit by default (a fraction of it). */
  legMax: number;
  legBent: number;
  /** The arms' reach from the shoulders to the hands (already shortened for a hold off to the side). */
  arms: number;
  /** The lean the body would like (radians toward the wall, from vertical). */
  preferredLean: number;
};

export type Tuck = { hips: Spot; shoulders: Spot; lean: number };

/** Leans tried, as offsets from the preferred one (radians). */
const OFFSETS = [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6];
/** Legs tried, from the default bend to straighter and more bent. */
const LEG_FRACTIONS = [1, 0.9, 1.1, 0.8, 1.2];

function meet(a: Spot, ra: number, b: Spot, rb: number): Spot[] {
  const dy = b.y - a.y;
  const d0 = b.o - a.o;
  const d = Math.hypot(dy, d0);
  if (d < 1e-9 || d > ra + rb || d < Math.abs(ra - rb)) return [];
  const along = (ra * ra - rb * rb + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, ra * ra - along * along));
  const my = a.y + (dy * along) / d;
  const mo = a.o + (d0 * along) / d;
  return [
    { y: my + (d0 * h) / d, o: mo - (dy * h) / d },
    { y: my - (d0 * h) / d, o: mo + (dy * h) / d },
  ];
}

export function tuckBody(i: TuckInput): Tuck | null {
  for (const fraction of LEG_FRACTIONS) {
    const leg = Math.min(i.legMax * 0.98, i.legMax * i.legBent * fraction);
    for (const offset of OFFSETS) {
      const lean = i.preferredLean + offset;
      // The torso's direction, up and leaning toward the wall (negative o).
      const up = { y: Math.cos(lean), o: -Math.sin(lean) };
      const around: Spot = { y: i.hands.y - i.torso * up.y, o: i.hands.o - i.torso * up.o };
      const hips = meet(i.feet, leg, around, i.arms).filter((p) => p.y > i.feet.y + 0.35 * leg);
      if (!hips.length) continue;
      // Hips out from the wall rather than in it.
      const p = hips.reduce((best, c) => (c.o > best.o ? c : best));
      return { hips: p, shoulders: { y: p.y + i.torso * up.y, o: p.o + i.torso * up.o }, lean };
    }
  }
  return null;
}
