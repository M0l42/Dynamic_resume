/**
 * Footholds (pure, no three.js): small chips on the rock for the climber's feet. A route's hand
 * holds are spaced for reaching; the feet need somewhere to stand under them, so each hand hold
 * brings two chips a body-length below it, staggered either side, which is where a climber's feet
 * sit when the hands are there. Chips closer together than a foot's width are merged.
 */
import type { Hold, Route } from "./logic";

/** How far below a hand hold the chips sit (the first a knee-bent step, the second a long reach), m. */
const BELOW = [1.5, 2.0] as const;
/** How far left and right of the hold they sit, m. */
const ASIDE = 0.3;
/** Chips nearer than this are one, m. */
const MERGE = 0.35;

export function footholdsFor(route: Route): Hold[] {
  const chips: Hold[] = [];
  route.holds.forEach((h, i) => {
    const sign = i % 2 === 0 ? 1 : -1;
    const wanted: Hold[] = [
      { x: h.x + sign * ASIDE, y: h.y - BELOW[0] },
      { x: h.x - sign * ASIDE, y: h.y - BELOW[1] },
    ];
    for (const w of wanted) if (!chips.some((c) => Math.hypot(c.x - w.x, c.y - w.y) < MERGE)) chips.push(w);
  });
  return chips;
}
