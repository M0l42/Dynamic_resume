/**
 * Mode state machine (eng review 1A + D19).
 *
 * One mode owns input at a time. Every transition may name an anchor where the
 * incoming controller's body spawns; the outgoing body is unmounted first, so the
 * player never has two bodies.
 *
 *            ENTER_CAR @car.seat                 START_CLIMB @wall.base
 *   ┌──────┐ ──────────────────▶ ┌───────┐   ┌──────┐ ─────────────────▶ ┌───────┐
 *   │ WALK │ ◀── EXIT_CAR|BACK ── │ DRIVE │   │ WALK │ ◀── BACK @wall.base │ CLIMB │
 *   └──┬───┘     @car.exitSide    └───────┘   └──────┘ ◀─ FINISH_CLIMB ─── └───────┘
 *      │                                                   @wall.top
 *      │ OPEN_EXHIBIT(id)  (from walk | drive | climb)
 *      ▼
 *   ┌────────────────────┐  BACK (no anchor: the paused body never moved)
 *   │ EXHIBIT(id, prev)  │ ─────────────────────────────────────▶ prev
 *   └────────────────────┘
 */

export type Movement = "walk" | "drive" | "climb";

export type Mode = { kind: Movement } | { kind: "exhibit"; id: string; prev: Movement };

export type Anchor = "car.seat" | "car.exitSide" | "wall.base" | "wall.top";

export type ModeEvent =
  | { type: "ENTER_CAR" }
  | { type: "EXIT_CAR" }
  | { type: "START_CLIMB" }
  | { type: "FINISH_CLIMB" }
  | { type: "OPEN_EXHIBIT"; id: string }
  | { type: "BACK" };

export type Transition = { mode: Mode; anchor?: Anchor };

export const initialMode: Mode = { kind: "walk" };

/** The movement controller that owns the body in this mode (exhibits keep the previous one, paused). */
export function movementOf(mode: Mode): Movement {
  return mode.kind === "exhibit" ? mode.prev : mode.kind;
}

/** Pure transition. Returns null when the event is illegal in the current mode. */
export function transition(mode: Mode, event: ModeEvent): Transition | null {
  if (event.type === "OPEN_EXHIBIT") {
    if (mode.kind === "exhibit") return null;
    return { mode: { kind: "exhibit", id: event.id, prev: mode.kind } };
  }

  switch (mode.kind) {
    case "walk":
      if (event.type === "ENTER_CAR") return { mode: { kind: "drive" }, anchor: "car.seat" };
      if (event.type === "START_CLIMB") return { mode: { kind: "climb" }, anchor: "wall.base" };
      return null;
    case "drive":
      if (event.type === "EXIT_CAR" || event.type === "BACK") {
        return { mode: { kind: "walk" }, anchor: "car.exitSide" };
      }
      return null;
    case "climb":
      if (event.type === "BACK") return { mode: { kind: "walk" }, anchor: "wall.base" };
      if (event.type === "FINISH_CLIMB") return { mode: { kind: "walk" }, anchor: "wall.top" };
      return null;
    case "exhibit":
      if (event.type === "BACK") return { mode: { kind: mode.prev } };
      return null;
  }
}
