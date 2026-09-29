/**
 * Mode state machine (eng review 1A + D19).
 *
 * One mode owns input at a time. Every transition may name an anchor where the
 * incoming controller's body spawns; the outgoing body is unmounted first, so the
 * player never has two bodies. The mountain is climbed pitch by pitch, so climb mode
 * carries which pitch you're on, and its anchors name that pitch's base or top.
 *
 *            ENTER_CAR @car.seat                 START_CLIMB(pitch)
 *   ┌──────┐ ──────────────────▶ ┌───────┐   ┌──────┐ ─────────────────────────▶ ┌──────────────┐
 *   │ WALK │ ◀── EXIT_CAR|BACK ── │ DRIVE │   │ WALK │ ◀── BACK @pitch:<p>:base ── │ CLIMB(pitch) │
 *   └──┬───┘     @car.exitSide    └───────┘   └──────┘ ◀─ FINISH_CLIMB ────────── └──────────────┘
 *      │                                                   @pitch:<p>:top
 *      │ OPEN_EXHIBIT(id)  (from walk | drive | climb)
 *      ▼
 *   ┌────────────────────┐  BACK (no anchor: the paused body never moved)
 *   │ EXHIBIT(id, prev)  │ ─────────────────────────────────────▶ prev (same pitch, if climbing)
 *   └────────────────────┘
 */

export type Movement = "walk" | "drive" | "climb";

export type MovementMode = { kind: "walk" } | { kind: "drive" } | { kind: "climb"; pitch: string };
export type Mode = MovementMode | { kind: "exhibit"; id: string; prev: MovementMode };

export type Anchor = "car.seat" | "car.exitSide" | `pitch:${string}:base` | `pitch:${string}:top`;

export type ModeEvent =
  | { type: "ENTER_CAR" }
  | { type: "EXIT_CAR" }
  | { type: "START_CLIMB"; pitch: string }
  | { type: "FINISH_CLIMB" }
  | { type: "OPEN_EXHIBIT"; id: string }
  | { type: "BACK" };

export type Transition = { mode: Mode; anchor?: Anchor };

export const initialMode: Mode = { kind: "walk" };

/** The movement controller that owns the body in this mode (exhibits keep the previous one, paused). */
export function movementOf(mode: Mode): Movement {
  return mode.kind === "exhibit" ? mode.prev.kind : mode.kind;
}

/** The pitch being climbed, if any (also while an exhibit is open mid-climb). */
export function pitchOf(mode: Mode): string | null {
  const m = mode.kind === "exhibit" ? mode.prev : mode;
  return m.kind === "climb" ? m.pitch : null;
}

/** Splits a pitch anchor back into its pitch id and end. */
export function parsePitchAnchor(anchor: Anchor | null): { pitch: string; end: "base" | "top" } | null {
  const match = anchor?.match(/^pitch:(.+):(base|top)$/);
  return match ? { pitch: match[1]!, end: match[2] as "base" | "top" } : null;
}

/** Pure transition. Returns null when the event is illegal in the current mode. */
export function transition(mode: Mode, event: ModeEvent): Transition | null {
  if (event.type === "OPEN_EXHIBIT") {
    if (mode.kind === "exhibit") return null;
    return { mode: { kind: "exhibit", id: event.id, prev: mode } };
  }

  switch (mode.kind) {
    case "walk":
      if (event.type === "ENTER_CAR") return { mode: { kind: "drive" }, anchor: "car.seat" };
      if (event.type === "START_CLIMB") return { mode: { kind: "climb", pitch: event.pitch } };
      return null;
    case "drive":
      if (event.type === "EXIT_CAR" || event.type === "BACK") {
        return { mode: { kind: "walk" }, anchor: "car.exitSide" };
      }
      return null;
    case "climb":
      if (event.type === "BACK") return { mode: { kind: "walk" }, anchor: `pitch:${mode.pitch}:base` };
      if (event.type === "FINISH_CLIMB") return { mode: { kind: "walk" }, anchor: `pitch:${mode.pitch}:top` };
      return null;
    case "exhibit":
      if (event.type === "BACK") return { mode: mode.prev };
      return null;
  }
}
