import { describe, expect, it } from "vitest";
import { GATE_FONT, fitFontSize, gateWidth } from "./fitText";

describe("fitFontSize", () => {
  it("keeps the base size for short text", () => expect(fitFontSize("Cenareo", 3, 0.26)).toBe(0.26));
  it("shrinks long text so it fits the width", () => {
    const size = fitFontSize("OpenClassrooms", 2.9, 0.4);
    expect(size * "OpenClassrooms".length * 0.56).toBeLessThanOrEqual(2.9 + 1e-9);
    expect(size).toBeLessThan(0.4);
  });
  it("never goes below the legibility floor (text wraps instead)", () => {
    expect(fitFontSize("x".repeat(200), 3, 0.2)).toBeCloseTo(0.11);
  });
});

describe("gateWidth", () => {
  it("keeps short names on the standard board", () => expect(gateWidth("Marseille")).toBe(3.8));
  it("widens the board so a long name fits at full size (it used to spill off)", () => {
    const name = "OpenClassrooms Campus";
    expect(gateWidth(name) - 0.4).toBeGreaterThanOrEqual(name.length * 0.56 * GATE_FONT);
    expect(fitFontSize(name, gateWidth(name) - 0.4, GATE_FONT)).toBe(GATE_FONT);
  });
});
