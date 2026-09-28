import { describe, expect, it } from "vitest";
import { initialMode, movementOf, transition, type Mode, type ModeEvent } from "./modeMachine";

const walk: Mode = { kind: "walk" };
const drive: Mode = { kind: "drive" };
const climb: Mode = { kind: "climb" };

describe("transition: legal moves", () => {
  it.each<[Mode, ModeEvent, Mode, string | undefined]>([
    [walk, { type: "ENTER_CAR" }, drive, "car.seat"],
    [walk, { type: "START_CLIMB" }, climb, "wall.base"],
    [drive, { type: "EXIT_CAR" }, walk, "car.exitSide"],
    [drive, { type: "BACK" }, walk, "car.exitSide"],
    [climb, { type: "BACK" }, walk, "wall.base"],
    [climb, { type: "FINISH_CLIMB" }, walk, "wall.top"],
  ])("%o + %o → %o @%s", (from, event, to, anchor) => {
    expect(transition(from, event)).toEqual({ mode: to, anchor });
  });

  it.each<Mode>([walk, drive, climb])("opens an exhibit from %o and remembers it as prev", (from) => {
    const result = transition(from, { type: "OPEN_EXHIBIT", id: "snake" });
    expect(result).toEqual({ mode: { kind: "exhibit", id: "snake", prev: from.kind } });
    expect(result?.anchor).toBeUndefined();
  });

  it.each<Mode>([walk, drive, climb])("BACK from an exhibit returns to %o without moving the body", (prev) => {
    const exhibit: Mode = { kind: "exhibit", id: "snake", prev: prev.kind as "walk" };
    expect(transition(exhibit, { type: "BACK" })).toEqual({ mode: prev });
  });
});

describe("transition: illegal moves are rejected", () => {
  it.each<[Mode, ModeEvent]>([
    [walk, { type: "EXIT_CAR" }],
    [walk, { type: "FINISH_CLIMB" }],
    [walk, { type: "BACK" }],
    [drive, { type: "ENTER_CAR" }],
    [drive, { type: "START_CLIMB" }],
    [drive, { type: "FINISH_CLIMB" }],
    [climb, { type: "ENTER_CAR" }],
    [climb, { type: "EXIT_CAR" }],
    [climb, { type: "START_CLIMB" }],
    [{ kind: "exhibit", id: "a", prev: "walk" }, { type: "OPEN_EXHIBIT", id: "b" }],
    [{ kind: "exhibit", id: "a", prev: "walk" }, { type: "ENTER_CAR" }],
    [{ kind: "exhibit", id: "a", prev: "drive" }, { type: "EXIT_CAR" }],
  ])("%o + %o → null", (from, event) => {
    expect(transition(from, event)).toBeNull();
  });
});

describe("movementOf", () => {
  it("starts in walk", () => expect(movementOf(initialMode)).toBe("walk"));
  it("keeps the previous controller during an exhibit", () => {
    expect(movementOf({ kind: "exhibit", id: "x", prev: "drive" })).toBe("drive");
  });
});
