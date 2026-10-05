/**
 * The parkour course (M5, Nathan used to do parkour): a straight line of crates, a beam
 * and a finish platform behind the mountain. E at the start pad starts the clock; touch
 * the ground after the first crate and you've fallen (E to retry); reach the finish
 * platform to stop it. Positions are along the course: `s` metres from the start pad's
 * edge, `side` metres off its line. Pure (9A).
 */

/** An element: from s0 to s1 along the line, `width` across, its top at `top`. */
export type Piece = { s0: number; s1: number; width: number; top: number; kind: "crate" | "beam" | "finish" };
export type Phase = "idle" | "running" | "done" | "fell";
export type Run = { phase: Phase; t: number; time: number | null };
/** You: along the course, off its line, and your capsule's centre height. */
export type Input = { s: number; side: number; y: number; start: boolean; away: boolean };
export type Event = "go" | "finish" | "fell" | "gave-up";

/** Each rise is ≤ 0.45 m and each gap ≤ 1.6 m: the walker's jump (about 0.8 m up, 7 m at a run) makes them. */
export const COURSE: Piece[] = [
  { s0: 1, s1: 2.4, width: 1.4, top: 0.5, kind: "crate" },
  { s0: 4, s1: 5.4, width: 1.4, top: 0.95, kind: "crate" },
  { s0: 7, s1: 8.4, width: 1.4, top: 1.4, kind: "crate" },
  { s0: 8.4, s1: 12.4, width: 0.35, top: 1.4, kind: "beam" },
  { s0: 12.4, s1: 13.8, width: 1.4, top: 1.4, kind: "crate" },
  { s0: 15.2, s1: 16.6, width: 1.4, top: 1, kind: "crate" },
  { s0: 18, s1: 20, width: 2, top: 0.6, kind: "finish" },
];
export const LENGTH = 20;
/** The capsule's centre stands this far above whatever it's on. */
export const STAND = 0.8;
const FINISH = COURSE.at(-1)!;

export const init = (): Run => ({ phase: "idle", t: 0, time: null });

export function step(r: Run, dt: number, input: Input): Event[] {
  if (r.phase !== "running") {
    if (input.start) {
      Object.assign(r, { phase: "running", t: 0, time: null });
      return ["go"];
    }
    return [];
  }
  if (input.away) {
    r.phase = "idle";
    return ["gave-up"];
  }
  r.t += dt;
  if (input.s >= FINISH.s0 && input.s <= FINISH.s1 && Math.abs(input.side) <= FINISH.width / 2 && input.y > FINISH.top + STAND - 0.2) {
    Object.assign(r, { phase: "done", time: r.t });
    return ["finish"];
  }
  // Back on the ground once past the first crate: fallen.
  if (input.s > COURSE[0]!.s1 && input.y < STAND + 0.25) {
    r.phase = "fell";
    return ["fell"];
  }
  return [];
}
