import { describe, expect, it } from "vitest";
import { canOrder, menuFor, toggleItem, trayOf, voteOf } from "./logic";

const menu = menuFor([{ index: 0, name: "Big Mac" }, { index: 1, name: "Whopper" }]);

describe("the burger joint's order", () => {
  it("has a meal per burger up for the vote, then extras", () => {
    expect(menu.filter((m) => m.kind === "meal").map((m) => m.burger)).toEqual(["Big Mac", "Whopper"]);
    expect(menu.length).toBeGreaterThan(4);
  });
  it("lets an order hold one meal: picking the other swaps it", () => {
    let order = toggleItem([], "meal-0", menu);
    order = toggleItem(order, "fries", menu);
    order = toggleItem(order, "meal-1", menu);
    expect(order).toEqual(["fries", "meal-1"]);
    expect(toggleItem(order, "meal-1", menu)).toEqual(["fries"]);
  });
  it("ignores items that aren't on the menu", () => expect(toggleItem(["fries"], "caviar", menu)).toEqual(["fries"]));
  it("votes for the meal's burger, and not at all without a meal", () => {
    expect(voteOf(["meal-1", "shake"], menu)).toBe("Whopper");
    expect(voteOf(["meal-0"], menu)).toBe("Big Mac");
    expect(voteOf(["fries", "parmo"], menu)).toBeNull();
  });
  it("needs something in the order", () => {
    expect(canOrder([])).toBe(false);
    expect(canOrder(["cola"])).toBe(true);
  });
  it("puts a meal's fries and drink on the tray with its burger", () => {
    expect(trayOf(["meal-1"], menu)).toEqual({ burger: 1, fries: true, drink: true, nuggets: false, parmo: false });
    expect(trayOf(["nuggets", "parmo"], menu)).toEqual({ burger: null, fries: false, drink: false, nuggets: true, parmo: true });
  });
});
