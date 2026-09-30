/**
 * Grip (the bloc park's graded boulders, M5): what makes a grade hard. Hanging on drains
 * your grip, faster on harder, steeper problems; every move costs a little; a jug (a big
 * hold) lets you shake out and recover. Empty, you fall off. Easy grades barely pump;
 * N6–N7 want quick, clean climbing and resting on the jugs. Pure (9A).
 */

export type GripConfig = {
  /** Grip lost per second hanging on ordinary holds (1 = full grip). */
  drain: number;
  /** Grip lost per move. */
  perMove: number;
  /** Grip regained per second while a hand is on a jug. */
  rest: number;
};

/** Hanging on nothing but jugs costs nothing: the easiest grades have no pump at all. */
export const NO_PUMP: GripConfig = { drain: 0, perMove: 0, rest: 0 };

/** Advances the grip by dt seconds; returns the new level (≤ 0: you've fallen). */
export function hang(grip: number, dt: number, c: GripConfig, onJug: boolean): number {
  return onJug ? Math.min(1, grip + c.rest * dt) : grip - c.drain * dt;
}

/** A move's cost. */
export const move = (grip: number, c: GripConfig) => grip - c.perMove;
