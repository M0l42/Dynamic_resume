/**
 * The paper shredder & laser cutter (Nathan built it for his sister-in-law's school
 * project): one box, one Arduino, two machines, played out as its two sketches run them.
 *
 * - Laser cutter: `homeMotors()` drives X, then Y, into their limit switches; `cutPaper()`
 *   follows a fixed path with the laser off/on per move (below), which burns a cross into
 *   the sheet: four quarters. Timing from the sketch: 1500 steps a full side at 1 ms a
 *   step, a 0.5 s pause after each move, a 1 s pause between homing and cutting.
 * - Shredder: the IR sensor sees the quarters, both DC motors spin (opposite ways) with the
 *   blue LED on; when the paper's gone they stop and the ultrasonic sensor checks the
 *   basket: under the threshold, the red LED means full and the green (idle) stays off.
 *
 * Pure (9A): no three.js, no React. Sheet coordinates run 0..1 from the homed corner.
 */

export type Phase = "idle" | "homing" | "cutting" | "dropping" | "shredding" | "full";
export type Machine = {
  phase: Phase;
  /** Seconds into the current phase (or the current move's pause). */
  t: number;
  /** The laser head on the sheet (x, y), 0..1. */
  head: [number, number];
  laserOn: boolean;
  /** The move of `cutPaper()` in progress, and whether it's in its pause. */
  move: number;
  pausing: boolean;
  /** How far each burn line has got (0..1): the horizontal one, then the vertical one. */
  cuts: [number, number];
  /** Sheets in the basket. */
  sheets: number;
};
export type Event = "fed" | "homed" | "cut" | "shredded" | "full" | "emptied";

/** Sim speed over the real machine (the panel says so). */
export const SPEEDUP = 2;
/** One full side (X_Y_LIMIT = 1500 steps at 1 ms a step), seconds. */
const FULL_SIDE = 1.5 / SPEEDUP;
const PAUSE = 0.5 / SPEEDUP;
const BEFORE_CUT = 1 / SPEEDUP;
export const DROP_TIME = 0.8;
export const SHRED_TIME = 2.2;
/** The basket holds this many sheets before the ultrasonic sensor calls it full. */
export const BASKET = 4;

/** `cutPaper()`: where each move goes, and whether the laser burns on the way. */
export const PATH: { to: [number, number]; laser: boolean }[] = [
  { to: [0, 0.5], laser: false }, // half Y
  { to: [1, 0.5], laser: true }, // full X: the horizontal cut
  { to: [1, 1], laser: false }, // the other half Y
  { to: [0.5, 1], laser: false }, // back half X
  { to: [0.5, 0], laser: true }, // back full Y: the vertical cut
  { to: [0, 0], laser: false }, // back half X, home
];

export const init = (): Machine => ({ phase: "idle", t: 0, head: [0.3, 0.7], laserOn: false, move: 0, pausing: false, cuts: [0, 0], sheets: 0 });

/** The three status LEDs, as the shredder sketch drives them. */
export function leds(m: Machine): { green: boolean; blue: boolean; red: boolean } {
  return { green: m.phase === "idle", blue: m.phase === "shredding", red: m.phase === "full" };
}

/** Moves `from` toward `to` along one axis at a time (steppers), by `d` sheet units; true when there. */
function stepToward(head: [number, number], to: [number, number], d: number): boolean {
  for (const axis of [0, 1] as const) {
    const gap = to[axis] - head[axis];
    if (Math.abs(gap) > 1e-9) {
      head[axis] += Math.sign(gap) * Math.min(Math.abs(gap), d);
      return false;
    }
  }
  return true;
}

/** Advances by dt seconds; `press` is the visitor's E (feed a sheet, or empty the basket). */
export function step(m: Machine, dt: number, press = false): Event[] {
  const events: Event[] = [];
  m.t += dt;
  const d = dt / FULL_SIDE;
  switch (m.phase) {
    case "idle":
      if (press) {
        Object.assign(m, { phase: "homing", t: 0, cuts: [0, 0], move: 0, pausing: false, laserOn: false });
        events.push("fed");
      }
      break;
    case "homing":
      // X first, then Y, into the limit switches at the sheet's corner.
      if (stepToward(m.head, [0, 0], d) && m.t > 0) {
        if (!m.pausing) Object.assign(m, { pausing: true, t: 0 });
        else if (m.t >= BEFORE_CUT) {
          Object.assign(m, { phase: "cutting", t: 0, pausing: false, move: 0 });
          events.push("homed");
        }
      }
      break;
    case "cutting": {
      const move = PATH[m.move]!;
      if (m.pausing) {
        if (m.t >= PAUSE) {
          m.move += 1;
          Object.assign(m, { pausing: false, t: 0 });
          if (m.move >= PATH.length) {
            Object.assign(m, { phase: "dropping", t: 0, move: 0 });
            events.push("cut");
          }
        }
        break;
      }
      m.laserOn = move.laser;
      const there = stepToward(m.head, move.to, d);
      // The two burns: the horizontal line follows x, the vertical one runs y down to 0.
      if (m.move === 1) m.cuts[0] = m.head[0];
      if (m.move === 4) m.cuts[1] = 1 - m.head[1];
      if (there) Object.assign(m, { pausing: true, t: 0, laserOn: false });
      break;
    }
    case "dropping":
      // The four quarters slide into the shredder's slot; the IR sensor sees them.
      if (m.t >= DROP_TIME) Object.assign(m, { phase: "shredding", t: 0 });
      break;
    case "shredding":
      if (m.t >= SHRED_TIME) {
        // Motors stop; the ultrasonic sensor checks the basket.
        m.sheets += 1;
        events.push("shredded");
        if (m.sheets >= BASKET) {
          Object.assign(m, { phase: "full", t: 0 });
          events.push("full");
        } else Object.assign(m, { phase: "idle", t: 0 });
      }
      break;
    case "full":
      if (press) {
        Object.assign(m, { phase: "idle", t: 0, sheets: 0 });
        events.push("emptied");
      }
      break;
  }
  return events;
}
