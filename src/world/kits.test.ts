import { describe, expect, it } from "vitest";
import raw from "../content/resume.json" with { type: "json" };
import { Resume } from "../content/schema";
import { BUILDING_STYLES } from "../content/schema";
import { cenareoModel, modelOffset, modelSize } from "./kits";
import { worldPlan } from "./worldPlan";

const plan = worldPlan(Resume.parse(raw));

describe("final-art kits", () => {
  it("has every model a style can ask for in the manifest (npm run assets)", () => {
    for (const style of BUILDING_STYLES) {
      for (let i = 0; i < 4; i++) {
        const ref = cenareoModel(style, i);
        if (ref) expect(() => modelSize(ref), `${style} #${i}`).not.toThrow();
      }
    }
  });

  it("builds Cenareo City from kit models, each footprint exactly its model's size", () => {
    const cenareo = plan.towns.at(-1)!;
    for (const b of cenareo.buildings) {
      expect(b.model, b.exhibitId).toBeDefined();
      const size = modelSize(b.model!);
      size.forEach((v, i) => expect(b.box.size[i]).toBeCloseTo(v, 6));
    }
    // Other towns stay blockout until their art pass.
    for (const t of plan.towns.slice(0, -1)) for (const b of t.buildings) expect(b.model).toBeUndefined();
  });

  it("centers each model on its footprint, feet on the ground", () => {
    const ref = cenareoModel("office", 0)!;
    const [ox, oy, oz] = modelOffset(ref);
    // Kenney models are near-centered already: the correction is small.
    expect(Math.abs(ox)).toBeLessThan(1);
    expect(Math.abs(oz)).toBeLessThan(1);
    expect(oy).toBeCloseTo(0, 1);
  });
});
