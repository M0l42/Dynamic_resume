import { describe, expect, it, vi } from "vitest";
import { isStaleChunkError, loadWithRetry } from "./loadExhibit";

describe("loadWithRetry", () => {
  it("returns on the first success", async () => {
    const load = vi.fn().mockResolvedValue("ok");
    await expect(loadWithRetry(load, 1, 0)).resolves.toBe("ok");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("retries once, then succeeds", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("net")).mockResolvedValue("ok");
    await expect(loadWithRetry(load, 1, 0)).resolves.toBe("ok");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("gives up after the retry and surfaces the error", async () => {
    const load = vi.fn().mockRejectedValue(new Error("gone"));
    await expect(loadWithRetry(load, 1, 0)).rejects.toThrow("gone");
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("isStaleChunkError", () => {
  it.each([
    "Failed to fetch dynamically imported module: https://x/assets/ContentPanel-abc.js",
    "Importing a module script failed.",
    "error loading dynamically imported module",
  ])("recognizes %s", (msg) => expect(isStaleChunkError(new TypeError(msg))).toBe(true));

  it("ignores ordinary render errors", () => {
    expect(isStaleChunkError(new Error("Cannot read properties of undefined"))).toBe(false);
  });
});
