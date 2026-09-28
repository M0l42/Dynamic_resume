import { expect, test } from "@playwright/test";
import { focus, mode, nearby, openWorld } from "./helpers";

test("boots into walk mode with identity and exits visible", async ({ page }) => {
  await openWorld(page);
  expect(await mode(page)).toBe("walk");
  await expect(page.locator(".hud-name")).toBeVisible();
  const base = new URL(page.url()).pathname; // e.g. /Dynamic_resume/
  await expect(page.locator(".hud-links a").first()).toHaveAttribute("href", `${base}resume/`);
  // The spawn hint fades after the first move (D8).
  const hint = page.locator(".prompt").first();
  await expect(hint).toHaveCSS("opacity", "1");
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(400);
  await page.keyboard.up("KeyW");
  await expect(hint).toHaveCSS("opacity", "0");
});

test("the parked car settles on its wheels instead of exploding (ecctrl NaN regression)", async ({ page }) => {
  await openWorld(page);
  await page.waitForTimeout(1500);
  const [x, y, z] = await page.evaluate(() => window.__game.carPosition()!);
  // ecctrl 2.0.2 divides by a zero gravity magnitude on the first frame if wheels mount
  // with the vehicle; the car then turns to NaN. See Car.tsx (wheelsReady).
  for (const v of [x, y, z]) expect(Number.isFinite(v)).toBe(true);
  expect(Math.hypot(x + 8, z)).toBeLessThan(0.5); // still in its parking spot
  expect(y).toBeGreaterThan(0.3); // not sunk through the ground
});

test("walking uses tank controls: A/D turn in place, W moves along the heading", async ({ page }) => {
  await openWorld(page);
  const yaw0 = await page.evaluate(() => window.__game.walkYaw());
  const [x0, , z0] = await focus(page);

  await page.keyboard.down("KeyA");
  await page.waitForTimeout(700);
  await page.keyboard.up("KeyA");
  const yaw1 = await page.evaluate(() => window.__game.walkYaw());
  expect(yaw1).toBeGreaterThan(yaw0 + 0.5); // turned left
  const [x1, , z1] = await focus(page);
  expect(Math.hypot(x1 - x0, z1 - z0)).toBeLessThan(0.3); // ...without strafing sideways

  await page.keyboard.down("KeyW");
  await page.waitForTimeout(800);
  await page.keyboard.up("KeyW");
  const [x2, , z2] = await focus(page);
  const moved = { x: x2 - x1, z: z2 - z1 };
  const heading = { x: -Math.sin(yaw1), z: -Math.cos(yaw1) };
  const along = moved.x * heading.x + moved.z * heading.z;
  expect(along).toBeGreaterThan(1); // walked forward along the new heading
  expect(Math.abs(moved.x * heading.z - moved.z * heading.x)).toBeLessThan(along * 0.3);
});

test("hard turns at full throttle don't roll the car over", async ({ page }) => {
  await openWorld(page);
  await page.evaluate(() => window.__game.teleport(-8, 1.5, 2.6));
  await expect.poll(() => nearby(page)).toBe("car");
  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("drive");
  let minUp = 1;
  const sample = async (ms: number) => {
    for (let t = 0; t < ms; t += 100) {
      minUp = Math.min(minUp, (await page.evaluate(() => window.__game.carUp())) ?? 1);
      await page.waitForTimeout(100);
    }
  };
  await page.keyboard.down("KeyW");
  await sample(2500);
  await page.keyboard.down("KeyA");
  await sample(2000);
  await page.keyboard.up("KeyA");
  await page.keyboard.down("KeyD");
  await sample(2000);
  await page.keyboard.up("KeyD");
  await page.keyboard.up("KeyW");
  // bodyUp.y: 1 = level, 0 = on its side. A centered center of mass fully flips here (-1).
  expect(minUp).toBeGreaterThan(0.8);
});

test("R re-parks the car upright", async ({ page }) => {
  await openWorld(page);
  await page.evaluate(() => window.__game.teleport(-8, 1.5, 2.6));
  await expect.poll(() => nearby(page)).toBe("car");
  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("drive");
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1500);
  await page.keyboard.up("KeyW");
  await page.keyboard.press("KeyR");
  await page.waitForTimeout(2000);
  const [x, y, z] = await page.evaluate(() => window.__game.carPosition()!);
  expect(Math.hypot(x + 8, z)).toBeLessThan(0.5);
  expect(y).toBeGreaterThan(0.3);
  expect(await page.evaluate(() => window.__game.carUp())).toBeGreaterThan(0.95);
});

test("walk to the car, drive it, and step out beside it", async ({ page }) => {
  await openWorld(page);
  await page.evaluate(() => window.__game.teleport(-8, 1.5, 2.6));
  await expect.poll(() => nearby(page)).toBe("car");
  await expect(page.locator(".prompt", { hasText: "Drive" })).toBeVisible();

  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("drive");
  const start = await page.evaluate(() => window.__game.carPosition()!);

  await page.keyboard.down("KeyW");
  await page.waitForTimeout(2000);
  await page.keyboard.up("KeyW");
  const end = await page.evaluate(() => window.__game.carPosition()!);
  expect(Math.hypot(end[0] - start[0], end[2] - start[2])).toBeGreaterThan(1.5);

  await page.keyboard.press("Escape");
  await expect.poll(() => mode(page)).toBe("walk");
  // The walker respawns next to the car, not back at spawn (D19 anchors).
  const car = await page.evaluate(() => window.__game.carPosition()!);
  await expect
    .poll(async () => {
      const [x, , z] = await focus(page);
      return Math.hypot(x - car[0], z - car[2]);
    })
    .toBeLessThan(4);
});

test("climb the wall to the top and stand on the ledge", async ({ page }) => {
  await openWorld(page);
  await page.evaluate(() => window.__game.teleport(0, 1.5, -15));
  await expect.poll(() => nearby(page)).toBe("wall");
  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("climb");

  for (let i = 0; i < 12 && (await mode(page)) === "climb"; i++) {
    await page.keyboard.press("ArrowUp");
    await page.waitForTimeout(120);
  }
  await expect.poll(() => mode(page), { timeout: 5_000 }).toBe("walk");
  // On the ledge (top ≈ 8 m), not back at the base. Polled: the walker reports its
  // position from its first frame after mounting.
  await expect.poll(async () => (await focus(page))[1]).toBeGreaterThan(7.5);
  await page.waitForTimeout(1000);
  expect((await focus(page))[1]).toBeGreaterThan(7.5); // and it stays there
});

test("Escape drops off the wall back to its base", async ({ page }) => {
  await openWorld(page);
  await page.evaluate(() => window.__game.teleport(0, 1.5, -15));
  await expect.poll(() => nearby(page)).toBe("wall");
  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("climb");
  await page.keyboard.press("Escape");
  await expect.poll(() => mode(page)).toBe("walk");
  await expect.poll(async () => (await focus(page))[2]).toBeGreaterThan(-17);
  expect((await focus(page))[1]).toBeLessThan(3);
});

test("shadows follow the player far from spawn", async ({ page }) => {
  await openWorld(page);
  await page.evaluate(() => window.__game.teleport(-70, 1.5, 20));
  // The sun's 80 m shadow square must stay centered on the player (it used to stay at spawn).
  await expect
    .poll(async () => {
      const [fx, , fz] = await focus(page);
      const [sx, , sz] = await page.evaluate(() => window.__game.shadowCenter());
      return Math.hypot(fx - sx, fz - sz);
    })
    .toBeLessThan(1);
});

test("stays within the draw-call budget at spawn", async ({ page }) => {
  await openWorld(page);
  await page.waitForTimeout(500);
  const calls = await page.evaluate(() => window.__game.drawCalls());
  expect(calls).toBeGreaterThan(0);
  expect(calls).toBeLessThanOrEqual(150);
});

test("the text resume renders in both languages", async ({ page }) => {
  await page.goto("./resume/");
  await expect(page.locator("h2", { hasText: "Career" })).toBeVisible();
  await page.getByRole("link", { name: "Version française" }).click();
  await expect(page).toHaveURL(/\/fr\/resume\/$/);
  await expect(page.locator("h2", { hasText: "Parcours" })).toBeVisible();
});
