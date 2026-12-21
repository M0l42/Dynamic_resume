import { describe, expect, it } from "vitest";
import { DUMMY, SHOT, dummies, shootAt, swingAt, tick } from "./logic";
import { fighter } from "../fight/fighter";
import { BRUSH, FISTS } from "../fight/kits";

describe("training dummies", () => {
  it("a swing hits the dummies in its reach and arc, not the one behind you", () => {
    const ds = dummies([[0, 1.2], [0, -1.2], [0, 5]]);
    const f = fighter(FISTS, [0, 0], [0, 1]);
    expect(swingAt(ds, f, FISTS.moves.jab!)).toEqual(["hit"]);
    expect(ds.map((d) => d.hp)).toEqual([DUMMY.hp - FISTS.moves.jab!.damage, DUMMY.hp, DUMMY.hp]);
    // The brush's sweep is wider and longer.
    const g = fighter(BRUSH, [0, 0], [0, 1]);
    const wide = dummies([[1.2, 1.2], [0, 2.2]]);
    expect(swingAt(wide, g, BRUSH.moves.sweep!)).toHaveLength(2);
  });

  it("knocked down at 0 HP, it stands back up full after a moment", () => {
    const ds = dummies([[0, 1]]);
    const f = fighter(BRUSH, [0, 0], [0, 1]);
    const results: string[] = [];
    while (ds[0]!.down === 0) results.push(...swingAt(ds, f, BRUSH.moves.slam!));
    expect(results.at(-1)).toBe("down");
    expect(swingAt(ds, f, BRUSH.moves.slam!)).toEqual([]); // lying down: no more hits
    expect(tick(ds, DUMMY.down - 0.1)).toEqual([]);
    expect(tick(ds, 0.2)).toEqual(["up"]);
    expect(ds[0]!.hp).toBe(DUMMY.hp);
  });

  it("a pistol shot finds the nearest dummy along your aim, within range", () => {
    const ds = dummies([[0, 10], [0, 5], [3, 5], [0, SHOT.range + 2]]);
    expect(shootAt(ds, [0, 0], [0, 1])).toEqual({ index: 1, result: "hit" });
    expect(ds[1]!.hp).toBe(DUMMY.hp - SHOT.damage);
    expect(shootAt(ds, [0, 0], [1, 0]).index).toBe(-1); // nothing that way
    expect(shootAt(dummies([[0, SHOT.range + 2]]), [0, 0], [0, 1]).index).toBe(-1);
  });
});
