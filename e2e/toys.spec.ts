import { expect, test } from "@playwright/test";
import { nearby, openWorld } from "./helpers";

test("the Game of Life floor starts and pauses from its button (M3)", async ({ page }) => {
  await openWorld(page);
  const button = (await page.evaluate(() => window.__game.toyButton("game-of-life")))!;
  await page.evaluate(([x, , z]) => window.__game.teleport(x + 0.6, 1.5, z), button);
  // The first test of a run pays the cold start (slow under software rendering): more time.
  await expect.poll(() => nearby(page), { timeout: 20_000 }).toBe("toy:game-of-life");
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

test("the gauntlet: put it on, concentrate until the five stones light, and snap half a herd to dust (secret)", async ({ page }) => {
  test.setTimeout(180_000);
  await openWorld(page);
  const stand = (await page.evaluate(() => window.__game.toyButton("mind-controlled-arm-gauntlet")))!;
  await page.evaluate(([x, z]) => window.__game.teleport(x + 1.2, 1.5, z), [stand[0], stand[2]] as [number, number]);
  await expect.poll(() => nearby(page)).toBe("toy:mind-controlled-arm-gauntlet");
  await expect(page.locator(".prompt", { hasText: "Put on the gauntlet" })).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect(page.locator(".gauntlet-hud")).toBeVisible();

  // Concentrate (hold C). Attention wanders like the real headset: blink (B) to lock the
  // stones lit so far whenever it's slipping.
  // (Slow software rendering runs game time slower: allow plenty of tries.)
  await page.keyboard.down("KeyC");
  for (let k = 0; k < 600; k++) {
    const g = (await page.evaluate(() => window.__game.gauntlet()))!;
    if (g.charged) break;
    if (g.stones > g.locked && g.attention < 30) await page.keyboard.press("KeyB");
    await page.waitForTimeout(100);
  }
  await page.keyboard.up("KeyC");
  await expect.poll(() => page.evaluate(() => window.__game.gauntlet()?.charged)).toBe(true);
  await expect(page.locator(".gauntlet-hud", { hasText: "Charged! B to snap" })).toBeVisible();

  // A herd of five comes (you've beaten the barrier before), then the snap.
  const barrier = (await page.evaluate(() => window.__game.toyButton("first-3d-game-barrier")))!;
  await page.evaluate(() => window.__game.setFightWins(1));
  await page.evaluate(([x, z]) => window.__game.teleport(x + 2, 1.5, z), [barrier[0], barrier[2]] as [number, number]);
  await expect.poll(() => nearby(page)).toBe("toy:first-3d-game-barrier");
  await page.keyboard.press("KeyE");
  await expect.poll(() => page.evaluate(() => window.__game.toy("first-3d-game-barrier").standing)).toBe(5);
  await page.keyboard.press("KeyB");
  await expect.poll(() => page.evaluate(() => window.__game.toy("first-3d-game-barrier").standing)).toBe(3);
  await expect(page.locator(".snap-flash")).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.__game.gauntlet()?.recharge ?? 0)).toBeGreaterThan(0);

  // Back at its base, E takes it off.
  await page.evaluate(([x, z]) => window.__game.teleport(x + 120, 1.5, z), [barrier[0], barrier[2]] as [number, number]);
  await page.evaluate(([x, z]) => window.__game.teleport(x + 1.2, 1.5, z), [stand[0], stand[2]] as [number, number]);
  await expect(page.locator(".prompt", { hasText: "Take off the gauntlet" })).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect(page.locator(".gauntlet-hud")).toHaveCount(0);
});

test("the shredder & laser cutter: feed it sheets, it cuts and shreds them, the basket fills, E empties it", async ({ page }) => {
  test.setTimeout(300_000); // four full cycles: slow under software rendering
  await openWorld(page);
  const front = (await page.evaluate(() => window.__game.toyButton("arduino-shredder")))!;
  await page.evaluate(([x, z]) => window.__game.teleport(x, 1.5, z), [front[0], front[2]] as [number, number]);
  await expect.poll(() => nearby(page)).toBe("toy:arduino-shredder");
  await expect(page.locator(".prompt", { hasText: "Feed it a sheet" })).toBeVisible();
  const state = () => page.evaluate(() => window.__game.toy("arduino-shredder") as unknown as { phase: number; sheets: number; laserOn: number });
  // Phases: 0 idle, 1 homing, 2 cutting, 3 dropping, 4 shredding, 5 full.
  for (let sheet = 1; sheet <= 4; sheet++) {
    await page.keyboard.press("KeyE");
    await expect.poll(async () => (await state()).phase, { timeout: 20_000 }).toBe(2);
    if (sheet === 1) await expect(page.locator(".prompt", { hasText: "Working…" })).toBeVisible();
    await expect.poll(async () => (await state()).sheets, { timeout: 80_000 }).toBe(sheet);
  }
  await expect.poll(async () => (await state()).phase).toBe(5);
  await expect(page.locator(".prompt", { hasText: "Empty the basket" })).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect.poll(async () => (await state()).sheets).toBe(0);
  await expect(page.locator(".prompt", { hasText: "Feed it a sheet" })).toBeVisible();
});

test("the Smash fight: 3-2-1 GO, jab and smash Mira's % up, and falling off costs you a stock (M5)", async ({ page }) => {
  test.setTimeout(120_000);
  await openWorld(page);
  const pad = (await page.evaluate(() => window.__game.toyButton("smash-fight")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), pad);
  await expect.poll(() => nearby(page)).toBe("toy:smash-fight");
  await expect(page.locator(".prompt", { hasText: "Fight Mira" })).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect(page.locator(".smash-hud")).toBeVisible();
  const state = () => page.evaluate(() => window.__game.toy("smash-fight"));
  await expect.poll(async () => (await state()).phase, { timeout: 15_000 }).toBe(1); // after 3-2-1

  // Right next to her, facing her: a few jabs, then a charged smash.
  const face = async () => {
    const s = await state();
    await page.evaluate(([x, y, z]) => {
      window.__game.teleport(x + 1.1, y + 1.2, z);
      window.__game.setWalkYaw(Math.PI / 2); // facing -X, at her
    }, [s.fx!, s.fy!, s.fz!] as [number, number, number]);
  };
  for (let i = 0; i < 20 && ((await state()).foePct ?? 0) === 0; i++) {
    await face();
    await page.keyboard.press("KeyF");
    await page.waitForTimeout(150);
  }
  expect((await state()).foePct).toBeGreaterThan(0);
  await expect(page.locator(".smash-card", { hasText: "Mira" }).locator(".smash-pct")).not.toHaveText("0%");

  // Q rolls (state 3), V shields (state 4): the shared fight moves (games/fight).
  await page.waitForTimeout(800);
  let rolled = false;
  for (let i = 0; i < 5 && !rolled; i++) {
    await page.keyboard.press("KeyQ");
    rolled = await expect.poll(async () => (await state()).me, { timeout: 600 }).toBe(3).then(() => true, () => false);
  }
  expect(rolled).toBe(true);
  await page.waitForTimeout(700);
  await page.keyboard.down("KeyV");
  await expect.poll(async () => (await state()).me).toBe(4);
  await page.keyboard.up("KeyV");

  // Off the cliff edge yourself: a stock gone, back on the pad.
  await page.evaluate(([x, , z]) => window.__game.teleport(x, 2, z + 30), pad);
  await expect.poll(async () => (await state()).youStocks, { timeout: 10_000 }).toBe(2);
});

test("the marathon: one lap through the checkpoints in order, timed against Sonic (M5)", async ({ page }) => {
  test.setTimeout(120_000);
  await openWorld(page);
  const pad = (await page.evaluate(() => window.__game.toyButton("marathon")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), pad);
  await expect.poll(() => nearby(page)).toBe("toy:marathon");
  await page.keyboard.press("KeyE");
  const state = () => page.evaluate(() => window.__game.toy("marathon"));
  await expect.poll(async () => (await state()).phase, { timeout: 15_000 }).toBe(2);
  // Hop round the ring, checkpoint to checkpoint (the e2e can't run 500 m in time).
  for (let k = 1; k <= 8; k++) {
    const theta = (k / 8) * Math.PI * 2 - 0.02;
    await page.evaluate(([x, z]) => window.__game.teleport(x, 1.5, z), [-80 * Math.sin(theta), -80 + 80 * Math.cos(theta)] as [number, number]);
    await expect.poll(async () => (await state()).next, { timeout: 10_000 }).toBe(k);
  }
  await expect.poll(async () => (await state()).phase).toBe(3);
  await expect(page.locator(".fight-hint", { hasText: "You beat Sonic!" })).toBeVisible();
});

test("dodge the skillshots: they come, they hit if you stand still, and Ekko's R rewinds you (M5)", async ({ page }) => {
  test.setTimeout(90_000);
  await openWorld(page);
  const pad = (await page.evaluate(() => window.__game.toyButton("rift")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), pad);
  await expect.poll(() => nearby(page)).toBe("toy:rift");
  await page.keyboard.press("KeyE");
  const state = () => page.evaluate(() => window.__game.toy("rift") as unknown as { phase: number; hp: number; rewindIn: number });
  await expect.poll(async () => (await state()).phase, { timeout: 15_000 }).toBe(2);
  await expect.poll(async () => (await state()).hp, { timeout: 30_000 }).toBeLessThan(3);
  await page.keyboard.press("KeyR");
  await expect.poll(async () => (await state()).rewindIn).toBeGreaterThan(0);
  await expect.poll(async () => (await state()).phase, { timeout: 60_000 }).toBe(3);
  await expect(page.locator(".fight-hint", { hasText: "You lasted" })).toBeVisible();
});

test("the burger joint: order a Whopper meal at a till and that is your vote, with a tray on the counter (M6)", async ({ page }) => {
  await openWorld(page);
  const spot = (await page.evaluate(() => window.__game.toyButton("burger-joint-till-2")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), spot);
  await expect.poll(() => nearby(page)).toBe("toy:burger-joint-till-2");
  await expect(page.locator(".prompt", { hasText: "Order food" })).toBeVisible();
  await page.keyboard.press("KeyE");
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".panel-heading")).toHaveText("What can I get you?");
  // Nothing picked: no order.
  await dialog.getByRole("button", { name: "Place order" }).click();
  await expect(dialog.getByText("Pick something first")).toBeVisible();
  // Extras alone are not a vote; a meal is, and picking the other meal swaps it.
  await dialog.getByRole("button", { name: /Fries/ }).click();
  await dialog.getByRole("button", { name: /Big Mac meal/ }).click();
  await dialog.getByRole("button", { name: /Whopper meal/ }).click();
  await expect(dialog.getByRole("button", { name: /Big Mac meal/ })).toHaveAttribute("aria-pressed", "false");
  await dialog.getByRole("button", { name: "Place order" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".prompt", { hasText: "Your vote: Whopper" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("burger-vote"))).toBe("Whopper");

  // The tray waits at the till: pick it up, set it down at a table, finish the meal.
  await expect(page.locator(".prompt", { hasText: "Pick up your tray" })).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect(page.locator(".prompt", { hasText: "Order food" })).toBeVisible();
  const seat = (await page.evaluate(() => window.__game.toyButton("burger-joint-seat-1")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), seat);
  await expect.poll(() => nearby(page)).toBe("toy:burger-joint-seat-1");
  await expect(page.locator(".prompt", { hasText: "Put the tray down" })).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect(page.locator(".prompt", { hasText: "Finish your meal" })).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect.poll(() => nearby(page)).toBe(null);
  // A tray in your hands can go in the bin.
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), spot);
  await expect.poll(() => nearby(page)).toBe("toy:burger-joint-till-2");
  await page.keyboard.press("KeyE");
  await page.getByRole("dialog").getByRole("button", { name: /Cola/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Place order" }).click();
  await expect(page.locator(".prompt", { hasText: "Pick up your tray" })).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect(page.locator(".prompt", { hasText: "Order food" })).toBeVisible();
  const bin = (await page.evaluate(() => window.__game.toyButton("burger-joint-bin")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), bin);
  await expect(page.locator(".prompt", { hasText: "Throw the tray away" })).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect.poll(() => nearby(page)).toBe(null);
});

test("the gym: E starts a set, F on the beat lifts reps, three misses end it (M5)", async ({ page }) => {
  await openWorld(page);
  const spot = (await page.evaluate(() => window.__game.toyButton("gym")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), spot);
  await expect.poll(() => nearby(page)).toBe("toy:gym");
  await expect(page.locator(".prompt", { hasText: "Bench press" })).toBeVisible();
  await page.keyboard.press("KeyE");
  const state = () => page.evaluate(() => window.__game.toy("gym") as unknown as { phase: number; reps: number; fails: number });
  await expect.poll(async () => (await state()).phase).toBe(1);
  await expect(page.locator(".gym-meter")).toBeVisible();
  // Mash F: some presses land in the green, most don't; three misses end the set.
  for (let i = 0; i < 12 && (await state()).phase === 1; i++) {
    await page.keyboard.press("KeyF");
    await page.waitForTimeout(600);
  }
  await expect.poll(async () => (await state()).phase).toBe(2);
  expect((await state()).fails).toBe(3);
  await expect(page.locator(".fight-hint", { hasText: "Set over" })).toBeVisible();
});

test("the gym hall has pull-up towers too, each its own station (M6)", async ({ page }) => {
  await openWorld(page);
  const spot = (await page.evaluate(() => window.__game.toyButton("gym-pullup-1")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), spot);
  await expect.poll(() => nearby(page)).toBe("toy:gym-pullup-1");
  await expect(page.locator(".prompt", { hasText: "Pull-ups" })).toBeVisible();
  await page.keyboard.press("KeyE");
  const state = () => page.evaluate(() => window.__game.toy("gym-pullup-1") as unknown as { phase: number });
  await expect.poll(async () => (await state()).phase).toBe(1);
  await expect(page.locator(".gym-meter")).toBeVisible();
});

test("the gym's treadmill: E starts a run, tapping F builds speed and distance; the squat rack takes sets too (M6)", async ({ page }) => {
  await openWorld(page);
  const spot = (await page.evaluate(() => window.__game.toyButton("gym-treadmill-2")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), spot);
  await expect.poll(() => nearby(page)).toBe("toy:gym-treadmill-2");
  await expect(page.locator(".prompt", { hasText: "Treadmill" })).toBeVisible();
  await page.keyboard.press("KeyE");
  const state = () => page.evaluate(() => window.__game.toy("gym-treadmill-2") as unknown as { phase: number; dist: number });
  await expect.poll(async () => (await state()).phase).toBe(1);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("KeyF");
    await page.waitForTimeout(120);
  }
  await expect.poll(async () => (await state()).dist).toBeGreaterThan(0);
  const squat = (await page.evaluate(() => window.__game.toyButton("gym-squat-1")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), squat);
  await expect.poll(() => nearby(page)).toBe("toy:gym-squat-1");
  await expect(page.locator(".prompt", { hasText: "Squats" })).toBeVisible();
});

test("the parkour course: E starts the clock, the crates hold you, the finish stops it, the ground is a fall (M5)", async ({ page }) => {
  test.setTimeout(90_000);
  await openWorld(page);
  const pad = (await page.evaluate(() => window.__game.toyButton("parkour")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), pad);
  await expect.poll(() => nearby(page)).toBe("toy:parkour");
  await page.keyboard.press("KeyE");
  const state = () => page.evaluate(() => window.__game.toy("parkour") as unknown as { phase: number });
  await expect.poll(async () => (await state()).phase).toBe(1);
  // Dropped onto the top crate (beside the beam), you stand on it: the course is solid.
  const along = (s: number, side = 0): [number, number] => [pad[0] + (s + 1.5) * dir[0] - side * dir[1], pad[2] + (s + 1.5) * dir[1] + side * dir[0]];
  const dir = await page.evaluate(() => window.__game.parkourDir());
  await page.evaluate(([x, z]) => window.__game.teleport(x, 3, z), along(13.1));
  await page.waitForTimeout(1500);
  expect((await page.evaluate(() => window.__game.focus()))[1]).toBeGreaterThan(2);
  expect((await state()).phase).toBe(1);
  await page.evaluate(([x, z]) => window.__game.teleport(x, 2.5, z), along(19));
  await expect.poll(async () => (await state()).phase).toBe(2);
  await expect(page.locator(".fight-hint", { hasText: "Course done in" })).toBeVisible();
  // Again, and step off onto the grass: a fall.
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), pad);
  await page.keyboard.press("KeyE");
  await expect.poll(async () => (await state()).phase).toBe(1);
  await page.evaluate(([x, z]) => window.__game.teleport(x, 1.5, z), along(6, 2.5));
  await expect.poll(async () => (await state()).phase).toBe(3);
});

test("sound: the HUD's mute button toggles it and is remembered (M6)", async ({ page }) => {
  await openWorld(page);
  const mute = page.getByRole("button", { name: "Mute sound" });
  await expect(mute).toBeVisible();
  await mute.click();
  await expect(page.getByRole("button", { name: "Turn sound on" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("button", { name: "Turn sound on" })).toBeVisible();
});

test("training dummies by the arena: the brush swings and the pistols shoot their HP down (arsenal)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => localStorage.setItem("arsenal", JSON.stringify({ unlocked: ["fists", "pistols", "brush"], equipped: "brush" })));
  await openWorld(page);
  await expect(page.locator(".arsenal-slot.on")).toHaveAttribute("title", "Mira's brush");
  const pad = (await page.evaluate(() => window.__game.toyButton("smash-fight")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), pad);
  const yard = () => page.evaluate(() => window.__game.toy("training-yard"));
  await expect.poll(async () => (await yard()).hp1 ?? -1, { timeout: 15_000 }).toBe(30);
  // Stand beside the middle dummy, facing it.
  const besideDummy = (dx: number) =>
    page.evaluate((dx) => {
      const d = (window.__game.scene() as { getObjectByName: (n: string) => { children: { updateWorldMatrix: (a: boolean, b: boolean) => void; matrixWorld: { elements: number[] } }[] } }).getObjectByName("training-yard").children[1]!;
      d.updateWorldMatrix(true, false);
      const e = d.matrixWorld.elements;
      window.__game.teleport(e[12]! + dx, e[13]! + 1.5, e[14]!);
      window.__game.setWalkYaw(Math.atan2(dx, 0));
    }, dx);
  await besideDummy(1.3);
  await expect.poll(async () => (await yard()).near).toBe(1);
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("KeyF");
    await page.waitForTimeout(220);
  }
  await expect.poll(async () => (await yard()).hp1!).toBeLessThan(30);
  // Key 2: the pistols. Each F is a shot along where you face.
  await page.keyboard.press("Digit2");
  await expect(page.locator(".arsenal-slot.on")).toHaveAttribute("title", "Pistols");
  await besideDummy(3);
  await page.waitForTimeout(300);
  const before = (await yard()).hp1!;
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("KeyF");
    await page.waitForTimeout(120);
  }
  await expect.poll(async () => (await yard()).hp1!).toBeLessThan(before);
});

test("your weapons anywhere: the brush paints the life floor, a punch clears it, the pistols shoot the snake (arsenal)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => localStorage.setItem("arsenal", JSON.stringify({ unlocked: ["fists", "pistols", "brush"], equipped: "brush" })));
  await openWorld(page);
  // On the life floor, facing along it: a brush swing paints a glider.
  const floor = await page.evaluate(() => {
    const g = (window.__game.scene() as { getObjectByName: (n: string) => { updateWorldMatrix: (a: boolean, b: boolean) => void; matrixWorld: { elements: number[] } } }).getObjectByName("life-floor");
    g.updateWorldMatrix(true, false);
    const e = g.matrixWorld.elements;
    return [e[12]!, e[13]!, e[14]!] as [number, number, number];
  });
  await page.evaluate(([x, y, z]) => {
    window.__game.teleport(x, y + 1.5, z + 2);
    window.__game.setWalkYaw(0); // facing -Z, over the floor's middle
  }, floor);
  await expect.poll(() => page.evaluate(() => window.__game.toy("armed").free ?? 0), { timeout: 15_000 }).toBe(1);
  const population = () => page.evaluate(() => window.__game.toy("game-of-life").population ?? -1);
  await page.keyboard.press("KeyF");
  await expect.poll(population).toBeGreaterThan(0);
  const painted = await population();
  expect(painted).toBeGreaterThanOrEqual(5);
  // Fists clear cells.
  await page.keyboard.press("Digit1");
  await page.waitForTimeout(600);
  await page.keyboard.press("KeyF");
  await expect.poll(population).toBeLessThan(painted);

  // The snake out: two pistol shots down its length cut it shorter.
  const button = (await page.evaluate(() => window.__game.toyButton("snake-ai")))!;
  await page.evaluate(([x, , z]) => window.__game.teleport(x + 0.6, 1.5, z), button);
  await expect.poll(() => nearby(page)).toBe("toy:snake-ai");
  await page.keyboard.press("KeyE");
  await page.keyboard.press("Digit2");
  await expect(page.locator(".arsenal-slot.on")).toHaveAttribute("title", "Pistols");
  // Once it has eaten, it's long enough to cut (it starts at 4, each apple adds 3).
  await expect.poll(() => page.evaluate(() => window.__game.toy("snake-ai").eaten ?? 0), { timeout: 40_000 }).toBeGreaterThan(0);
  const shotsBefore = await page.evaluate(() => window.__game.toy("armed").shots ?? 0);
  // Stand beside the middle of its body, facing it, and shoot.
  let cut = false;
  for (let k = 0; k < 20 && !cut; k++) {
    const before = await page.evaluate(() => window.__game.toy("snake-ai").length ?? 0);
    await page.evaluate(() => {
      const s = window.__game.toy("snake-ai");
      window.__game.teleport((s.midX ?? 0) + 5, 1.5, s.midZ ?? 0);
      window.__game.setWalkYaw(Math.PI / 2); // facing -X, at the middle of its body
    });
    await page.keyboard.press("KeyF");
    await page.waitForTimeout(250);
    cut = (await page.evaluate(() => window.__game.toy("snake-ai").length ?? 0)) < before;
  }
  expect(await page.evaluate(() => window.__game.toy("armed").shots ?? 0)).toBeGreaterThan(shotsBefore);
  expect(cut).toBe(true);
});

test("the rift's duel: last the dodging and Kairo steps in; your hits take his HP bar down; walking off ends it (M5)", async ({ page }) => {
  test.setTimeout(120_000);
  await openWorld(page);
  const pad = (await page.evaluate(() => window.__game.toyButton("rift")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), pad);
  await expect.poll(() => nearby(page)).toBe("toy:rift");
  await page.keyboard.press("KeyE");
  const state = () => page.evaluate(() => window.__game.toy("rift"));
  await expect.poll(async () => (await state()).phase, { timeout: 15_000 }).toBe(2);
  // (His AI off for the test: it checks the wiring; his fighting is unit-tested.)
  await page.evaluate(() => window.__game.riftSkip(true));
  await expect.poll(async () => (await state()).phase, { timeout: 10_000 }).toBe(4);
  await expect(page.locator(".smash-fact", { hasText: "Ekko" })).toBeVisible();
  await expect.poll(async () => (await state()).duel, { timeout: 10_000 }).toBe(1);
  // Close in on him, facing him, and swing until his bar drops.
  let hit = false;
  for (let k = 0; k < 40 && !hit; k++) {
    await page.evaluate(() => {
      const s = window.__game.toy("rift");
      window.__game.teleport((s.kx ?? 0) + 1.2, 1.5, s.kz ?? 0);
      window.__game.setWalkYaw(Math.PI / 2); // facing -X, at him
    });
    await page.keyboard.press("KeyF");
    await page.waitForTimeout(350);
    hit = ((await state()).foeHp ?? 140) < 140;
  }
  expect(hit).toBe(true);
  await expect(page.locator(".fight-bar[aria-label='Kairo']")).toBeVisible();
  // Walking off the rift gives up: the run ends.
  await page.evaluate(([x, y, z]) => window.__game.teleport(x + 40, y + 1.5, z), pad);
  await expect.poll(async () => (await state()).phase, { timeout: 10_000 }).toBe(3);
});

test("the rift's duel with the pistols in hand: F shoots, and the shots take Kairo's HP (arsenal)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => localStorage.setItem("arsenal", JSON.stringify({ unlocked: ["fists", "pistols"], equipped: "pistols" })));
  await openWorld(page);
  const pad = (await page.evaluate(() => window.__game.toyButton("rift")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y + 1.5, z), pad);
  await expect.poll(() => nearby(page)).toBe("toy:rift");
  await page.keyboard.press("KeyE");
  const state = () => page.evaluate(() => window.__game.toy("rift"));
  await expect.poll(async () => (await state()).phase, { timeout: 15_000 }).toBe(2);
  await page.evaluate(() => window.__game.riftSkip(true)); // his AI off: this checks the wiring
  await expect.poll(async () => (await state()).duel, { timeout: 15_000 }).toBe(1);
  // A few meters off, facing him: hold F.
  let hit = false;
  await page.keyboard.down("KeyF");
  for (let k = 0; k < 30 && !hit; k++) {
    await page.evaluate(() => {
      const s = window.__game.toy("rift");
      window.__game.teleport((s.kx ?? 0) + 4, 1.5, s.kz ?? 0);
      window.__game.setWalkYaw(Math.PI / 2); // facing -X, at him
    });
    await page.waitForTimeout(300);
    hit = ((await state()).foeHp ?? 140) < 140;
  }
  await page.keyboard.up("KeyF");
  expect(hit).toBe(true);
});
