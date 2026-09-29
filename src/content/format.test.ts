import { describe, expect, it } from "vitest";
import { formatRange } from "./format";

describe("formatRange", () => {
  it("formats closed ranges as-is", () => expect(formatRange("2019-04", "2020-01", "en")).toBe("2019-04 – 2020-01"));
  it("says ongoing for open-ended entries, in both languages", () => {
    expect(formatRange("2026-07", null, "en")).toBe("2026-07 – ongoing");
    expect(formatRange("2026-07", null, "fr")).toBe("2026-07 – en cours");
  });
});
