import { describe, expect, it } from "vitest";
import {
  initialMode,
  movementOf,
  parsePitchAnchor,
  pitchOf,
  transition,
  type Mode,
  type ModeEvent,
  type MovementMode,
} from "./modeMachine";

const walk: Mode = { kind: "walk" };
const drive: Mode = { kind: "drive" };
const climbWall: Mode = { kind: "climb", pitch: "wall" };
const climbRoof: Mode = { kind: "climb", pitch: "toit" };

describe("transition: legal moves", () => {
  it.each<[Mode, ModeEvent, Mode, string | undefined]>([
    [walk, { type: "ENTER_CAR" }, drive, "car.seat"],
    [walk, { type: "START_CLIMB", pitch: "wall" }, climbWall, undefined],
    [walk, { type: "START_CLIMB", pitch: "toit" }, climbRoof, undefined],
    [drive, { type: "EXIT_CAR" }, walk, "car.exitSide"],
    [drive, { type: "BACK" }, walk, "car.exitSide"],
    [climbWall, { type: "BACK" }, walk, "pitch:wall:base"],
    [climbWall, { type: "FINISH_CLIMB" }, walk, "pitch:wall:top"],
    [climbRoof, { type: "FINISH_CLIMB" }, walk, "pitch:toit:top"],
  ])("%o + %o → %o @%s", (from, event, to, anchor) => {
    expect(transition(from, event)).toEqual({ mode: to, anchor });
  });

  it.each<MovementMode>([walk, drive, climbWall] as MovementMode[])("opens an exhibit from %o and remembers it as prev", (from) => {
    const result = transition(from, { type: "OPEN_EXHIBIT", id: "snake" });
    expect(result).toEqual({ mode: { kind: "exhibit", id: "snake", prev: from } });
    expect(result?.anchor).toBeUndefined();
  });

  it.each<MovementMode>([walk, drive, climbRoof] as MovementMode[])("BACK from an exhibit returns to %o exactly (same pitch) without moving the body", (prev) => {
    expect(transition({ kind: "exhibit", id: "snake", prev }, { type: "BACK" })).toEqual({ mode: prev });
  });
});

describe("transition: illegal moves are rejected", () => {
  it.each<[Mode, ModeEvent]>([
    [walk, { type: "EXIT_CAR" }],
    [walk, { type: "FINISH_CLIMB" }],
    [walk, { type: "BACK" }],
    [drive, { type: "ENTER_CAR" }],
    [drive, { type: "START_CLIMB", pitch: "wall" }],
    [drive, { type: "FINISH_CLIMB" }],
    [climbWall, { type: "ENTER_CAR" }],
    [climbWall, { type: "EXIT_CAR" }],
    [climbWall, { type: "START_CLIMB", pitch: "toit" }],
    [{ kind: "exhibit", id: "a", prev: { kind: "walk" } }, { type: "OPEN_EXHIBIT", id: "b" }],
    [{ kind: "exhibit", id: "a", prev: { kind: "walk" } }, { type: "ENTER_CAR" }],
    [{ kind: "exhibit", id: "a", prev: { kind: "drive" } }, { type: "EXIT_CAR" }],
  ])("%o + %o → null", (from, event) => {
    expect(transition(from, event)).toBeNull();
  });
});

describe("helpers", () => {
  it("starts in walk", () => expect(movementOf(initialMode)).toBe("walk"));
  it("keeps the previous controller during an exhibit", () => {
    expect(movementOf({ kind: "exhibit", id: "x", prev: { kind: "drive" } })).toBe("drive");
    expect(pitchOf({ kind: "exhibit", id: "x", prev: climbRoof as MovementMode })).toBe("toit");
    expect(pitchOf(walk)).toBeNull();
  });
  it("parses pitch anchors", () => {
    expect(parsePitchAnchor("pitch:devers:top")).toEqual({ pitch: "devers", end: "top" });
    expect(parsePitchAnchor("car.seat")).toBeNull();
    expect(parsePitchAnchor(null)).toBeNull();
  });
});
