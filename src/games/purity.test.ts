import { readFileSync, readdirSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * 9A / T15: every game's rules live in src/games/<name>/logic.ts, pure: no three.js, no
 * React, no rendering. That's what keeps them unit-testable and reusable. (A test instead
 * of an ESLint rule: the project has no ESLint setup, and this guard is all 9A needs.)
 */
describe("game logic stays pure (9A)", () => {
  const games = readdirSync(new URL(".", import.meta.url)).filter((d) => existsSync(new URL(`./${d}/logic.ts`, import.meta.url)));
  it("finds the games", () => expect(games.length).toBeGreaterThan(0));
  // The shared fight core (games/fight) is all rules: every file in it stays pure.
  const fight = readdirSync(new URL("./fight", import.meta.url)).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
  it.each(fight)("fight/%s imports no rendering code", (file) => {
    const source = readFileSync(new URL(`./fight/${file}`, import.meta.url), "utf8");
    expect(source).not.toMatch(/from\s+["'](three|react|@react-three\/[^"']+|react-dom)(\/[^"']*)?["']/);
  });
  it.each(games)("%s/logic.ts imports no rendering code", (game) => {
    const source = readFileSync(new URL(`./${game}/logic.ts`, import.meta.url), "utf8");
    expect(source).not.toMatch(/from\s+["'](three|react|@react-three\/[^"']+|react-dom)(\/[^"']*)?["']/);
  });
});
