import { CLIMB_SCALE } from "../controllers/climbPose";

/**
 * Which animation clip the avatar plays, as pure logic (no three): from how the walker moves
 * (speed along the heading, vertical speed) to a clip name and a playback speed. Avatar.tsx
 * feeds it every frame and crossfades when the clip changes.
 */

export type Move = {
  /** Signed speed along the heading, m/s (negative when backing up). */
  forward: number;
  /** Vertical velocity, m/s. */
  vy: number;
  /** Carrying a tray: walks with it held out. */
  carrying?: boolean;
};

export type Play = {
  clip: string;
  /** 1 = as authored; negative runs the clip backwards (walking backwards). */
  timeScale: number;
  /** Plays once and holds its last pose (take-off, landing) instead of looping. */
  once: boolean;
};

/** Where jogging turns into sprinting (m/s; ecctrl's walk is 5.5, run 9). */
export const SPRINT_FROM = 7.2;
/** Leaving the ground: going up faster than this, or falling faster than this, counts as airborne. */
const AIR_UP = 1;
const AIR_DOWN = -2.5;
/** How long the take-off and landing clips run before handing over, s. */
const TAKE_OFF = 0.25;
const LANDING = 0.3;
/** Authored stride speeds, m/s at the avatar's scale: the clips play faster or slower to match the ground covered. */
const JOG_SPEED = 2.8 * CLIMB_SCALE;
const SPRINT_SPEED = 5.2 * CLIMB_SCALE;
const CARRY_SPEED = 1.4 * CLIMB_SCALE;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export class Locomotion {
  private phase: "ground" | "start" | "loop" | "land" = "ground";
  private t = 0;

  update(dt: number, m: Move): Play {
    this.t += dt;
    const airborne = m.vy > AIR_UP || m.vy < AIR_DOWN;
    if (airborne && (this.phase === "ground" || this.phase === "land")) {
      // Stepping off a ledge falls straight into the loop; a jump gets its take-off.
      this.phase = m.vy > 0 ? "start" : "loop";
      this.t = 0;
    } else if (airborne && this.phase === "start" && this.t > TAKE_OFF) {
      this.phase = "loop";
    } else if (!airborne && (this.phase === "start" || this.phase === "loop")) {
      this.phase = "land";
      this.t = 0;
    } else if (this.phase === "land" && this.t > LANDING) {
      this.phase = "ground";
    }
    if (this.phase === "start") return { clip: "Jump_Start", timeScale: 1, once: true };
    if (this.phase === "loop") return { clip: "Jump_Loop", timeScale: 1, once: false };
    if (this.phase === "land") return { clip: "Jump_Land", timeScale: 1, once: true };

    const speed = Math.abs(m.forward);
    // Standing with a tray: the carry clip held on its first frame (arms out, tray level).
    if (speed < 0.4) return m.carrying ? { clip: "Walk_Carry_Loop", timeScale: 0, once: false } : { clip: "Idle_Loop", timeScale: 1, once: false };
    const sign = m.forward < 0 ? -1 : 1;
    if (m.carrying) return { clip: "Walk_Carry_Loop", timeScale: sign * clamp(speed / CARRY_SPEED, 0.6, 2.2), once: false };
    if (speed < SPRINT_FROM) return { clip: "Jog_Fwd_Loop", timeScale: sign * clamp(speed / JOG_SPEED, 0.6, 2.2), once: false };
    return { clip: "Sprint_Loop", timeScale: sign * clamp(speed / SPRINT_SPEED, 0.8, 2), once: false };
  }
}
