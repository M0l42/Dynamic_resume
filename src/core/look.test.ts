import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK, parseLook } from "./look";

describe("saved look", () => {
  it("falls back to the default for nothing or junk", () => {
    expect(parseLook(null)).toEqual(DEFAULT_LOOK);
    expect(parseLook("{not json")).toEqual(DEFAULT_LOOK);
  });
  it("keeps valid fields and replaces invalid ones", () => {
    const look = parseLook(JSON.stringify({ hair: "Hair_Long", skin: "dark", hoodie: "#112233", shoes: "red", trousers: 5 }));
    expect(look.hair).toBe("Hair_Long");
    expect(look.skin).toBe("dark");
    expect(look.hoodie).toBe("#112233");
    expect(look.shoes).toBe(DEFAULT_LOOK.shoes);
    expect(look.trousers).toBe(DEFAULT_LOOK.trousers);
  });
  it("accepts going bald and rejects unknown hairstyles", () => {
    expect(parseLook(JSON.stringify({ hair: "none" })).hair).toBe("none");
    expect(parseLook(JSON.stringify({ hair: "Hair_Mullet" })).hair).toBe(DEFAULT_LOOK.hair);
  });
});
