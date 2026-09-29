import { describe, expect, it } from "vitest";
import { formatMonth, formatRange, isDraft } from "./format";

describe("formatRange", () => {
  it("names the months, in both languages", () => {
    expect(formatRange("2019-04", "2020-01", "en")).toBe("Apr 2019 – Jan 2020");
    expect(formatRange("2019-04", "2020-01", "fr")).toBe("avr. 2019 – janv. 2020");
  });
  it("keeps bare years as they are", () => expect(formatRange("2010", "2013", "en")).toBe("2010 – 2013"));
  it("says ongoing for open-ended entries, in both languages", () => {
    expect(formatRange("2026-07", null, "en")).toBe("Jul 2026 – ongoing");
    expect(formatRange("2026-07", null, "fr")).toBe("juil. 2026 – en cours");
  });
  it("leaves anything unexpected untouched", () => {
    expect(formatMonth("2026-13", "en")).toBe("2026-13");
    expect(formatMonth("soon", "fr")).toBe("soon");
  });
});

describe("isDraft", () => {
  it("spots TODO placeholders, and only them", () => {
    expect(isDraft("TODO: what the agent learned to do.")).toBe(true);
    expect(isDraft("A to-do list app")).toBe(false);
    expect(isDraft("TODOS")).toBe(false);
  });
});
