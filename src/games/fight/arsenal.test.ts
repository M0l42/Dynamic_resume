import { describe, expect, it } from "vitest";
import { EMPTY, equipSlot, kitOf, parse, slotOf, unlock } from "./arsenal";
import { BRUSH, FISTS } from "./kits";

describe("the arsenal", () => {
  it("starts with fists; an unlock adds the weapon in slot order and equips it", () => {
    expect(EMPTY).toEqual({ unlocked: ["fists"], equipped: "fists" });
    const a = unlock(unlock(EMPTY, "brush"), "pistols");
    expect(a.unlocked).toEqual(["fists", "pistols", "brush"]);
    expect(a.equipped).toBe("pistols");
    expect(unlock(a, "brush")).toBe(a); // already there: unchanged
    expect(slotOf("brush")).toBe(3);
  });

  it("number keys equip only what's unlocked", () => {
    const a = unlock(EMPTY, "brush");
    expect(equipSlot(a, 1).equipped).toBe("fists");
    expect(equipSlot(a, 2)).toBe(a); // pistols locked
    expect(equipSlot(a, 9)).toBe(a);
    expect(equipSlot(equipSlot(a, 1), 3).equipped).toBe("brush");
  });

  it("reads a saved arsenal safely: junk, unknown weapons and a locked equip fall back", () => {
    expect(parse(null)).toEqual(EMPTY);
    expect(parse("not json")).toEqual(EMPTY);
    expect(parse(JSON.stringify({ unlocked: ["brush", "laser"], equipped: "laser" }))).toEqual({ unlocked: ["fists", "brush"], equipped: "fists" });
    expect(parse(JSON.stringify({ unlocked: ["pistols"], equipped: "pistols" })).equipped).toBe("pistols");
  });

  it("gives the brush's swings to the brush, fists otherwise", () => {
    expect(kitOf("brush")).toBe(BRUSH);
    expect(kitOf("fists")).toBe(FISTS);
    expect(kitOf("pistols")).toBe(FISTS);
  });
});
