/**
 * The gym (M5, Nathan's weight-loss journey since December 2025): bench-press reps on the
 * beat. A cursor swings across the bar's meter; press when it's in the green zone to lift
 * a rep. Every good rep adds 5 kg, swings faster and narrows the zone; a miss is a failed
 * rep, and three end the set. Your best set (the heaviest bar lifted) is the score. Pure (9A).
 */

export type Phase = "idle" | "lifting" | "done";
export type Set = { phase: Phase; t: number; reps: number; fails: number; cursor: number; lift: number };
export type Input = { press: boolean; start: boolean; away: boolean };
export type Event = "rep" | "fail" | "done" | "gave-up";

export const BAR = 20; // kg, the empty bar
export const PER_REP = 5;
export const FAILS = 3;
/** How long the bar takes to go up after a rep (no presses count meanwhile). */
export const LIFT = 0.45;

export const init = (): Set => ({ phase: "idle", t: 0, reps: 0, fails: 0, cursor: 0, lift: 0 });
export const weight = (s: Set) => BAR + s.reps * PER_REP;
/** The green zone's half-width (0..1 meter): narrows as you go. */
export const zone = (reps: number) => Math.max(0.05, 0.16 - reps * 0.008);
/** Swings per second: speeds up as you go. */
export const tempo = (reps: number) => 0.5 + reps * 0.06;

export function step(s: Set, dt: number, input: Input): Event[] {
  if (s.phase !== "lifting") {
    if (input.start) Object.assign(s, { phase: "lifting", t: 0, reps: 0, fails: 0, cursor: 0, lift: 0 });
    return [];
  }
  if (input.away) {
    s.phase = "idle";
    return ["gave-up"];
  }
  s.lift = Math.max(0, s.lift - dt);
  // A press is judged on the cursor you saw (last frame's), then the cursor moves on.
  const events: Event[] = [];
  if (input.press && s.lift === 0) {
    s.lift = LIFT;
    if (Math.abs(s.cursor - 0.5) <= zone(s.reps)) {
      s.reps += 1;
      events.push("rep");
    } else {
      s.fails += 1;
      events.push("fail");
      if (s.fails >= FAILS) {
        s.phase = "done";
        events.push("done");
      }
    }
  }
  // The cursor swings 0 → 1 → 0 (a triangle wave), centre at 0.5.
  s.t += dt;
  const ph = (s.t * tempo(s.reps)) % 1;
  s.cursor = ph < 0.5 ? ph * 2 : 2 - ph * 2;
  return events;
}
