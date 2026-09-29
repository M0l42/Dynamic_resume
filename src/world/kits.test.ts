import { describe, expect, it } from "vitest";
import raw from "../content/resume.json" with { type: "json" };
import { Resume } from "../content/schema";
import { BUILDING_STYLES } from "../content/schema";
import { cenareoModel, modelOffset, modelSize, townModel, workshopModel } from "./kits";
import { worldPlan } from "./worldPlan";

const plan = worldPlan(Resume.parse(raw));

describe("final-art kits", () => {
  it("has every model a look or the workshop can ask for in the manifest (npm run assets)", () => {
    for (const style of BUILDING_STYLES) {
      for (let i = 0; i < 8; i++) {
        for (const look of ["cenareo", "campus", "suburban"] as const) expect(() => modelSize(townModel(look, style, i)), `${look} ${style} #${i}`).not.toThrow();
        const w = workshopModel(style, i);
        if (w) expect(() => modelSize(w), `workshop ${style} #${i}`).not.toThrow();
      }
    }
  });

  it("builds the towns and the workshop from kit models, each footprint exactly its model's size", () => {
    const cenareo = plan.towns.at(-1)!;
    for (const b of cenareo.buildings) {
      expect(b.model, b.exhibitId).toBeDefined();
      const size = modelSize(b.model!);
      size.forEach((v, i) => expect(b.box.size[i]).toBeCloseTo(v, 6));
    }
    // Every town building is final art now, each footprint its model's real size.
    for (const t of plan.towns) {
      for (const b of t.buildings) {
        expect(b.model, b.exhibitId).toBeDefined();
        modelSize(b.model!).forEach((v, i) => expect(b.box.size[i]).toBeCloseTo(v, 6));
      }
    }
    // The workshop too, except the code-built chapel and the set pieces.
    for (const b of plan.workshop) {
      const expectModel = b.display === "building" && b.style !== "chapel";
      expect(Boolean(b.model), b.exhibitId).toBe(expectModel);
    }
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
