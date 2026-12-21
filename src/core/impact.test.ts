import { describe, expect, it } from "vitest";
import { feel, fightDt, flashOf, impact } from "./impact";

describe("how a hit feels", () => {
  it("a landed hit holds the fight still a few frames, then lets it go; shakes; flashes who took it", () => {
    Object.assign(feel, { stop: 0, shake: 0, flashAt: {} });
    impact(["swing", "hit"], "mira");
    expect(feel.stop).toBeGreaterThan(0);
    expect(feel.shake).toBeGreaterThan(0);
    expect(flashOf("mira")).toBeGreaterThan(0.5);
    expect(flashOf("kairo")).toBe(0);
    expect(fightDt(1 / 60)).toBe(0);
    for (let k = 0; k < 10; k++) fightDt(1 / 60);
    expect(fightDt(1 / 60)).toBeCloseTo(1 / 60);
  });
  it("a heavy one holds longer; being hit or blocking only shakes", () => {
    Object.assign(feel, { stop: 0, shake: 0, flashAt: {} });
    impact(["hit"], "a");
    const light = feel.stop;
    Object.assign(feel, { stop: 0, shake: 0 });
    impact(["won"], "a");
    expect(feel.stop).toBeGreaterThan(light);
    Object.assign(feel, { stop: 0, shake: 0 });
    impact(["hurt", "blocked"], "a");
    expect(feel.stop).toBe(0);
    expect(feel.shake).toBeGreaterThan(0);
  });
});
