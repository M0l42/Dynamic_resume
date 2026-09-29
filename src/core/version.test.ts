import { describe, expect, it } from "vitest";
import { isStale } from "./version";

describe("new-version check (5A)", () => {
  it("flags a different deployed build", () => expect(isStale({ id: "b" }, "a")).toBe(true));
  it("stays quiet for the same build", () => expect(isStale({ id: "a" }, "a")).toBe(false));
  it("never nags on a missing, broken or empty version file", () => {
    for (const bad of [null, undefined, "oops", {}, { id: "" }, { id: 3 }]) expect(isStale(bad, "a")).toBe(false);
  });
});
