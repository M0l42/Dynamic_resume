import { describe, expect, it } from "vitest";
import raw from "../content/resume.json" with { type: "json" };
import { Resume } from "../content/schema";
import { BUILDING_STYLES } from "../content/schema";
import { COMPOSITES, cenareoModel, modelOffset, modelSize, modelWallInset, townModel, workshopModel } from "./kits";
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
    // The workshop too (the chapel is assembled from kit pieces), except the set pieces.
    for (const b of plan.workshop) expect(Boolean(b.model), b.exhibitId).toBe(b.display === "building");
  });

  it("assembles the chapel from kit pieces: a tower in front, taller than the nave, door to the road", () => {
    const chapel = workshopModel("chapel", 0)!;
    const [w, h, d] = modelSize(chapel);
    expect(d).toBeGreaterThan(w * 2); // a long nave behind the tower
    expect(h).toBeGreaterThan(10); // the spire
    const parts = COMPOSITES.chapel!.parts;
    const door = parts.find((p) => p.name === "wall-doorway-round")!;
    expect(door.turn).toBe(3); // +Z: the side that faces the road
    expect(Math.max(...parts.map((p) => p.cell[2]))).toBe(door.cell[2]); // the door is the front-most cell
  });

  it("knows where each building's real front wall is, so screens mount on it (not on the ledges)", () => {
    const house = workshopModel("lab", 0)!;
    const inset = modelWallInset(house);
    expect(inset).toBeGreaterThan(0.1); // sills and ledges stick out in front of the wall
    expect(inset).toBeLessThan(modelSize(house)[2] / 3); // but the wall is still near the front
    expect(modelWallInset(workshopModel("chapel", 0)!)).toBe(0); // composites: their own walls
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
