import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK, parseLook } from "./look";

describe("saved look", () => {
  it("falls back to the default for nothing or junk", () => {
    expect(parseLook(null)).toEqual(DEFAULT_LOOK);
    expect(parseLook("{not json")).toEqual(DEFAULT_LOOK);
  });
  it("keeps valid fields and replaces invalid ones", () => {
    const look = parseLook(JSON.stringify({ hair: "Hair_Long", top: "hoodie", topColor: "#112233", shoes: "red", trousers: 5, glasses: false }));
    expect(look.hair).toBe("Hair_Long");
    expect(look.top).toBe("hoodie");
    expect(look.topColor).toBe("#112233");
    expect(look.glasses).toBe(false);
    expect(look.shoes).toBe(DEFAULT_LOOK.shoes);
    expect(look.trousers).toBe(DEFAULT_LOOK.trousers);
  });
  it("accepts going bald and clean-shaven, and rejects unknown styles", () => {
    expect(parseLook(JSON.stringify({ hair: "none", facial: "none" }))).toMatchObject({ hair: "none", facial: "none" });
    expect(parseLook(JSON.stringify({ hair: "Hair_Mullet", facial: "Beard_Wizard" }))).toMatchObject({ hair: DEFAULT_LOOK.hair, facial: DEFAULT_LOOK.facial });
  });
});
