import { expect, test } from "@playwright/test";
import { nearby, openWorld } from "./helpers";

test("the Game of Life floor starts and pauses from its button (M3)", async ({ page }) => {
  await openWorld(page);
  const button = (await page.evaluate(() => window.__game.toyButton("game-of-life")))!;
  await page.evaluate(([x, , z]) => window.__game.teleport(x + 0.6, 1.5, z), button);
  await expect.poll(() => nearby(page)).toBe("toy:game-of-life");
  await expect(page.locator(".prompt", { hasText: "Start · Game of Life" })).toBeVisible();

  await page.keyboard.press("KeyE");
  await expect.poll(() => page.evaluate(() => window.__game.toy("game-of-life").on)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__game.toy("game-of-life").generation ?? 0), { timeout: 15_000 }).toBeGreaterThan(5);
  await expect(page.locator(".prompt", { hasText: "Stop · Game of Life" })).toBeVisible();

  await page.keyboard.press("KeyE");
  await expect.poll(() => page.evaluate(() => window.__game.toy("game-of-life").on)).toBe(false);
  const paused = await page.evaluate(() => window.__game.toy("game-of-life").generation);
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.__game.toy("game-of-life").generation)).toBe(paused);
});

test("the snake leaves its statue, eats apples, comes for dropped ones, and goes home (M3)", async ({ page }) => {
  await openWorld(page);
  const button = (await page.evaluate(() => window.__game.toyButton("snake-ai")))!;
  await page.evaluate(([x, , z]) => window.__game.teleport(x + 0.6, 1.5, z), button);
  await expect.poll(() => nearby(page)).toBe("toy:snake-ai");
  await expect(page.locator(".prompt", { hasText: "Start · Snake that plays itself" })).toBeVisible();

  await page.keyboard.press("KeyE");
  await expect.poll(() => page.evaluate(() => window.__game.toy("snake-ai").apples ?? 0)).toBe(16);
  await expect.poll(() => page.evaluate(() => window.__game.toy("snake-ai").eaten ?? 0), { timeout: 40_000 }).toBeGreaterThan(0);

  // Walk away from the button: with the snake out, E drops an apple where you stand.
  await page.evaluate(([x, , z]) => window.__game.teleport(x + 8, 1.5, z + 8), button);
  await expect.poll(() => nearby(page)).toBe(null);
  await expect(page.locator(".prompt", { hasText: "Drop an apple" })).toBeVisible();
  const before = await page.evaluate(() => window.__game.toy("snake-ai").apples ?? 0);
  await page.keyboard.press("KeyE");
  await expect.poll(() => page.evaluate(() => window.__game.toy("snake-ai").apples ?? 0)).toBe(before + 1);

  // Back at the statue, the button calls it home.
  await page.evaluate(([x, , z]) => window.__game.teleport(x + 0.6, 1.5, z), button);
  await expect.poll(() => nearby(page)).toBe("toy:snake-ai");
  await page.keyboard.press("KeyE");
  await expect.poll(() => page.evaluate(() => window.__game.toy("snake-ai").on)).toBe(false);
  await expect(page.locator(".prompt", { hasText: "Drop an apple" })).toHaveCount(0);
});

test("the Sonic agent's button plays its footage on every screen, and gives them back to the slides (M3)", async ({ page }) => {
  await openWorld(page);
  const button = (await page.evaluate(() => window.__game.toyButton("sonic-agent")))!;
  await page.evaluate(([x, , z]) => window.__game.teleport(x + 0.6, 1.5, z), button);
  await expect.poll(() => nearby(page)).toBe("toy:sonic-agent");
  await expect(page.locator(".prompt", { hasText: "Play on every screen · Sonic deep-learning agent" })).toBeVisible();

  await page.keyboard.press("KeyE");
  await expect.poll(() => page.evaluate(() => window.__game.toy("sonic-agent").onScreens ?? 0), { timeout: 20_000 }).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__game.toy("sonic-agent").time ?? 0), { timeout: 10_000 }).toBeGreaterThan(1);
  await expect(page.locator(".prompt", { hasText: "Back to the slides" })).toBeVisible();

  await page.keyboard.press("KeyE");
  await expect.poll(() => page.evaluate(() => window.__game.toy("sonic-agent").onScreens)).toBe(0);
  const stopped = await page.evaluate(() => window.__game.toy("sonic-agent").time);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.__game.toy("sonic-agent").time)).toBe(stopped);
});

test("the high school game's barrier: fight it, shoot it down, and a rematch brings the herd (secret)", async ({ page }) => {
  await openWorld(page);
  const home = (await page.evaluate(() => window.__game.toyButton("first-3d-game-barrier")))!;
  const [x, z]: [number, number] = [home[0] + 2, home[2]];
  await page.evaluate(([px, pz]) => window.__game.teleport(px, 1.5, pz), [x, z] as [number, number]);
  await expect.poll(() => nearby(page)).toBe("toy:first-3d-game-barrier");
  await expect(page.locator(".prompt", { hasText: "Fight the barrier" })).toBeVisible();

  // Face it and hold F: the pistols snap to it inside their aim cone.
  await page.evaluate(([dx, dz]) => window.__game.setWalkYaw(Math.atan2(-dx, -dz)), [home[0] - x, home[2] - z] as [number, number]);
  await page.keyboard.press("KeyE");
  await expect.poll(() => page.evaluate(() => window.__game.fight()?.round)).toBe(1);
  await expect(page.locator(".fight-hud")).toBeVisible();
  // It's faster than walking: keep backing off (a jump back, facing it) while holding fire.
  // Always toward its spot, where the ground is clear, so the fight stays in the open.
  // (Slow software rendering means fewer shots per second: allow plenty of hops.)
  test.setTimeout(150_000);
  await page.keyboard.down("KeyF");
  for (let k = 0; k < 200 && (await page.evaluate(() => window.__game.fightWins())) === 0; k++) {
    const s = await page.evaluate(() => window.__game.toy("first-3d-game-barrier"));
    if (!s.on) break;
    if (s.bx === undefined) {
      await page.waitForTimeout(100); // the fight hasn't drawn its first frame yet
      continue;
    }
    await page.evaluate(
      ([bx, bz, hx]) => {
        const side = bx > hx ? -1 : 1;
        window.__game.teleport(bx + side * 8, 1.5, bz);
        window.__game.setWalkYaw((side * Math.PI) / 2); // facing back at it along X
      },
      [s.bx ?? 0, s.bz ?? 0, home[0]] as [number, number, number],
    );
    await page.waitForTimeout(400);
  }
  await expect.poll(() => page.evaluate(() => window.__game.fightWins()), { timeout: 5_000 }).toBe(1);
  await page.keyboard.up("KeyF");
  await expect(page.locator(".fight-banner", { hasText: "Barrier defeated" })).toBeVisible();
  expect(await page.evaluate(() => window.__game.fight()?.playerHp)).toBeGreaterThan(0);

  // Back at its spot, it's standing again. Once beaten, it doesn't come back alone.
  await page.evaluate(([px, pz]) => window.__game.teleport(px, 1.5, pz), [x, z] as [number, number]);
  await expect(page.locator(".prompt", { hasText: "Fight again?" })).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect.poll(() => page.evaluate(() => window.__game.toy("first-3d-game-barrier").standing)).toBe(5);
  await expect(page.locator(".fight-enemies.swarm .fight-count")).toHaveText("5/5");
  await expect(page.locator(".fight-incoming", { hasText: "Here come 5 barriers!" })).toBeVisible();

  // Run far enough and they give up.
  await page.evaluate(([px, pz]) => window.__game.teleport(px + 120, 1.5, pz), [x, z] as [number, number]);
  await expect(page.locator(".fight-banner", { hasText: "gave up" })).toBeVisible();
  expect(await page.evaluate(() => window.__game.toy("first-3d-game-barrier").on)).toBe(false);
});

test("each herd you beat doubles the next: 5, 10, 20, then 40 at most (secret)", async ({ page }) => {
  await openWorld(page);
  const home = (await page.evaluate(() => window.__game.toyButton("first-3d-game-barrier")))!;
  for (const [wins, herd] of [[1, 5], [2, 10], [3, 20], [4, 40], [6, 40]] as const) {
    await page.evaluate((w) => window.__game.setFightWins(w), wins);
    await page.evaluate(([x, z]) => window.__game.teleport(x + 2, 1.5, z), [home[0], home[2]] as [number, number]);
    await expect.poll(() => nearby(page)).toBe("toy:first-3d-game-barrier");
    await page.keyboard.press("KeyE");
    await expect.poll(() => page.evaluate(() => window.__game.toy("first-3d-game-barrier").standing)).toBe(herd);
    await expect(page.locator(".fight-count")).toHaveText(`${herd}/${herd}`);
    await expect(page.locator(".fight-incoming", { hasText: `Here come ${herd} barriers!` })).toBeVisible();
    // They close in round the trees and buildings: none ever stands inside one.
    for (let k = 0; k < 6; k++) {
      await page.waitForTimeout(250);
      expect(await page.evaluate(() => window.__game.toy("first-3d-game-barrier").inside)).toBe(0);
    }
    // Run off: they give up, and the next round can start.
    await page.evaluate(([x, z]) => window.__game.teleport(x + 120, 1.5, z), [home[0], home[2]] as [number, number]);
    await expect.poll(() => page.evaluate(() => window.__game.toy("first-3d-game-barrier").on)).toBe(false);
  }
});
