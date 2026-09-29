import { describe, expect, it } from "vitest";
import { PHONE } from "./privacyPatterns";

describe("privacy guard: phone numbers", () => {
  it("catches French numbers however they're written", () => {
    for (const n of ["06 12 34 56 78", "06.12.34.56.78", "06-12-34-56-78", "0612345678", "+33 6 12 34 56 78", "call 01 23 45 67 89 now"]) {
      expect(PHONE.test(n), n).toBe(true);
    }
  });
  it("ignores dates, times and years that happen to look similar", () => {
    for (const s of ["Creation date: 02-04-2026 14:03", "21-07-2025 18:16", "2025-10 – 2026-07", "v0.12.34", "2019 – 2020"]) {
      expect(PHONE.test(s), s).toBe(false);
    }
  });
});
