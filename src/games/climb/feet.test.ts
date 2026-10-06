import { describe, expect, it } from "vitest";
import { footholdsFor } from "./feet";
import type { Route } from "./logic";

const route = (holds: { x: number; y: number }[]): Route => ({ holds, start: [0, 1], top: holds.length - 1, reach: 1.9 });

describe("footholds", () => {
  it("puts chips below every hand hold, a body-length down", () => {
    const holds = [{ x: -0.4, y: 2 }, { x: 0.4, y: 2 }, { x: -0.45, y: 3 }];
    const chips = footholdsFor(route(holds));
    expect(chips.length).toBeGreaterThanOrEqual(4);
    for (const c of chips) expect(holds.some((h) => h.y - c.y >= 1.49 && Math.abs(h.x - c.x) <= 0.31)).toBe(true);
  });
  it("covers the whole route: every hold has a chip within a step of where the feet would be", () => {
    const holds = [0, 1, 2, 3, 4, 5, 6].map((k) => ({ x: k % 2 ? 0.45 : -0.45, y: 1 + k * 0.95 }));
    const chips = footholdsFor(route(holds));
    for (const h of holds.slice(2)) expect(chips.some((c) => Math.abs(c.x - h.x) < 0.8 && c.y < h.y - 1.2 && c.y > h.y - 2.3)).toBe(true);
  });
  it("merges chips that would sit on top of each other", () => {
    const chips = footholdsFor(route([{ x: 0, y: 3 }, { x: 0.05, y: 3 }]));
    for (let i = 0; i < chips.length; i++) for (let j = i + 1; j < chips.length; j++) expect(Math.hypot(chips[i]!.x - chips[j]!.x, chips[i]!.y - chips[j]!.y)).toBeGreaterThanOrEqual(0.35);
  });
});
