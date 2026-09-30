import { describe, expect, it } from "vitest";
import { fetchStats, repoSlug, type StatsFile } from "./githubStats";

const previous: StatsFile = { fetchedAt: "2026-01-01T00:00:00.000Z", repos: { "me/old": { stars: 1, languages: [], pushedAt: "2025-01-01T00:00:00Z" } } };
const now = new Date("2026-09-30T12:00:00Z");

/** A fake GitHub: path → [status, body]. */
function github(routes: Record<string, [number, unknown]>) {
  const calls: { url: string; auth?: string }[] = [];
  const fetch = async (url: string, init?: { headers: Record<string, string> }) => {
    calls.push({ url, auth: init?.headers.Authorization });
    const [status, body] = routes[url.replace("https://api.github.com/", "")] ?? [500, null];
    return { status, json: async () => body };
  };
  return { fetch, calls };
}

describe("GitHub stats (4A)", () => {
  it("reads owner/name from repo links, and nothing else", () => {
    expect(repoSlug("https://github.com/M0l42/snake")).toBe("M0l42/snake");
    expect(repoSlug("https://github.com/M0l42/OC_P7_GrandpyBot/")).toBe("M0l42/OC_P7_GrandpyBot");
    expect(repoSlug("https://caza-de-pinoy.com")).toBeNull();
  });

  it("writes stars, top languages and the last push, with fetchedAt, using the token", async () => {
    const { fetch, calls } = github({
      "repos/me/a": [200, { stargazers_count: 3, pushed_at: "2024-03-01T10:00:00Z", name: "a" }],
      "repos/me/a/languages": [200, { Python: 7000, JavaScript: 2000, HTML: 900, CSS: 100 }],
    });
    const { file, warnings, fellBack } = await fetchStats(["me/a"], { fetch, token: "t0ken", previous, now });
    expect(fellBack).toBe(false);
    expect(warnings).toEqual([]);
    expect(file.fetchedAt).toBe(now.toISOString());
    expect(file.repos["me/a"]).toEqual({
      stars: 3,
      pushedAt: "2024-03-01T10:00:00Z",
      languages: [
        { name: "Python", share: 0.7 },
        { name: "JavaScript", share: 0.2 },
        { name: "HTML", share: 0.09 },
      ],
    });
    expect(calls.every((c) => c.auth === "Bearer t0ken")).toBe(true);
  });

  it("drops only the repo that 404s", async () => {
    const { fetch } = github({
      "repos/me/gone": [404, { message: "Not Found" }],
      "repos/me/a": [200, { stargazers_count: 0, pushed_at: "2024-01-01T00:00:00Z" }],
      "repos/me/a/languages": [200, {}],
    });
    const { file, warnings, fellBack } = await fetchStats(["me/gone", "me/a"], { fetch, previous, now });
    expect(fellBack).toBe(false);
    expect(Object.keys(file.repos)).toEqual(["me/a"]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("me/gone");
  });

  it("keeps the committed stats whole on a rate limit, with a warning", async () => {
    const { fetch } = github({
      "repos/me/a": [200, { stargazers_count: 0, pushed_at: "2024-01-01T00:00:00Z" }],
      "repos/me/a/languages": [200, {}],
      "repos/me/b": [403, { message: "API rate limit exceeded" }],
    });
    const { file, warnings, fellBack } = await fetchStats(["me/a", "me/b"], { fetch, previous, now });
    expect(fellBack).toBe(true);
    expect(file).toBe(previous);
    expect(warnings[0]).toMatch(/not refreshed.*403/);
  });

  it("never takes a surprise response shape as data", async () => {
    const { fetch } = github({
      "repos/me/a": [200, { stars: "lots" }],
      "repos/me/a/languages": [200, {}],
    });
    const { file, fellBack } = await fetchStats(["me/a"], { fetch, previous, now });
    expect(fellBack).toBe(true);
    expect(file).toBe(previous);
  });
});
