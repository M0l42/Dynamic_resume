/**
 * The gym's treadmill (M6): a 30 s sprint. Every tap of F kicks the belt faster; drag and
 * friction slow it down, so only a fast steady tapping keeps the speed up. Your distance
 * is the score. Pure (9A).
 */
export type Phase = "idle" | "running" | "done";
export type Run = { phase: Phase; t: number; speed: number; dist: number };
export type Input = { press: boolean; start: boolean; away: boolean };
export type Event = "start" | "done" | "gave-up";

export const DURATION = 30;
export const KICK = 0.5; // m/s per tap
export const MAX_SPEED = 9; // m/s
const DRAG = 0.35; // 1/s
const FRICTION = 0.3; // m/s²

export const init = (): Run => ({ phase: "idle", t: 0, speed: 0, dist: 0 });
export const timeLeft = (r: Run) => Math.max(0, DURATION - r.t);

export function step(r: Run, dt: number, input: Input): Event[] {
  if (r.phase !== "running") {
    if (input.start) {
      Object.assign(r, { phase: "running", t: 0, speed: 0, dist: 0 });
      return ["start"];
    }
    return [];
  }
  if (input.away) {
    r.phase = "idle";
    r.speed = 0;
    return ["gave-up"];
  }
  if (input.press) r.speed = Math.min(MAX_SPEED, r.speed + KICK);
  r.speed = Math.max(0, r.speed * Math.exp(-DRAG * dt) - FRICTION * dt);
  r.dist += r.speed * dt;
  r.t += dt;
  if (r.t >= DURATION) {
    r.phase = "done";
    r.speed = 0;
    return ["done"];
  }
  return [];
}
