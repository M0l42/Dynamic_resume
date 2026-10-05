/**
 * The marathon (M5): one lap of the ring road, on foot, against the clock and Sonic. Eight
 * checkpoints round the ring, passed in order (no shortcuts across the valley); the last
 * one is the finish, back at the start. Taking the car disqualifies you. Sonic runs the
 * lap at a steady pace you can just beat by holding the inside line. Pure (9A).
 */

export type Vec2 = [number, number];
export type Phase = "idle" | "countdown" | "running" | "done" | "dq";
export type Race = { phase: Phase; t: number; next: number; time: number | null };
export type Input = { you: Vec2; driving: boolean; start: boolean; away: boolean };
export type Event = "go" | "checkpoint" | "finish" | "dq" | "gave-up";

export const COUNTDOWN = 3;
/** Sonic's lap, seconds (flat-out running on the road's middle takes ~56 s). */
export const SONIC_LAP = 53;
/** How near a checkpoint (its flag on the road) counts as passing it. */
export const CHECK_RADIUS = 12;

export const init = (): Race => ({ phase: "idle", t: 0, next: 0, time: null });

/** Advances by dt; `checkpoints` in order, the last one the finish. */
export function step(r: Race, dt: number, input: Input, checkpoints: Vec2[]): Event[] {
  const events: Event[] = [];
  if (r.phase === "idle" || r.phase === "done" || r.phase === "dq") {
    if (input.start) Object.assign(r, { phase: "countdown", t: 0, next: 0, time: null });
    return events;
  }
  r.t += dt;
  if (r.phase === "countdown") {
    if (input.driving) return dq(r);
    if (r.t >= COUNTDOWN) {
      Object.assign(r, { phase: "running", t: 0 });
      events.push("go");
    }
    return events;
  }
  if (input.driving) return dq(r);
  if (input.away) {
    Object.assign(r, { phase: "idle", t: 0 });
    return ["gave-up"];
  }
  const cp = checkpoints[r.next]!;
  if (Math.hypot(input.you[0] - cp[0], input.you[1] - cp[1]) < CHECK_RADIUS) {
    r.next += 1;
    if (r.next === checkpoints.length) {
      Object.assign(r, { phase: "done", time: r.t });
      events.push("finish");
    } else events.push("checkpoint");
  }
  return events;
}

function dq(r: Race): Event[] {
  Object.assign(r, { phase: "dq", time: null });
  return ["dq"];
}

/** Where Sonic is on the lap (0..1, then he waits at the finish). */
export const sonicLap = (r: Race) => (r.phase === "running" ? Math.min(1, r.t / SONIC_LAP) : r.phase === "done" ? 1 : 0);
