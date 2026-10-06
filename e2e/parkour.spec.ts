import { expect, test, type Page } from "@playwright/test";
import { openWorld } from "./helpers";

/**
 * Parkour moves work anywhere (controllers/parkour.ts); the course's crates are just a handy place
 * to try them: a 0.95 m crate to vault, a 1.4 m crate to climb, and the gym's tall back wall to kick off.
 */

/** A key tap as a player makes it: held for a few frames (a press shorter than a frame is missed by the jump). */
async function tap(page: Page, key: string, ms = 110) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

/** The walker's position along the course (s) and its height, polled. */
async function courseFrame(page: Page) {
  const pad = (await page.evaluate(() => window.__game.toyButton("parkour")))!;
  const dir = await page.evaluate(() => window.__game.parkourDir());
  const along = (s: number): [number, number] => [pad[0] + (s + 1.5) * dir[0], pad[2] + (s + 1.5) * dir[1]];
  const where = async () => {
    const f = await page.evaluate(() => window.__game.focus());
    const [x, z] = along(0);
    return { s: (f[0]! - x) * dir[0] + (f[2]! - z) * dir[1], y: f[1]! };
  };
  return { along, dir, where };
}

test("running at a low crate vaults over it and keeps going", async ({ page }) => {
  await openWorld(page);
  const { along, dir, where } = await courseFrame(page);
  const [x, z] = along(2.6);
  await page.evaluate(([px, pz]) => window.__game.teleport(px, 1, pz), [x, z] as [number, number]);
  await page.evaluate(([dx, dz]) => window.__game.setWalkYaw(Math.atan2(-dx, -dz)), dir as [number, number]);
  await page.waitForTimeout(1200);
  await page.keyboard.down("KeyW");
  await page.keyboard.down("ShiftLeft");
  // Over the crate (its top is 0.95: the capsule's center clears 1.7 meanwhile) and out the far side (it spans s 4 to 5.4).
  let peak = 0;
  await expect
    .poll(async () => {
      const w = await where();
      peak = Math.max(peak, w.y);
      return w.s;
    }, { timeout: 8000 })
    .toBeGreaterThan(5.6);
  expect(peak).toBeGreaterThan(1.7);
  await page.keyboard.up("ShiftLeft");
  await page.keyboard.up("KeyW");
});

test("a jump press at a ledge climbs onto it", async ({ page }) => {
  await openWorld(page);
  const { along, dir, where } = await courseFrame(page);
  // Crate 3 (top 1.4, from s = 7) is too tall to vault: stand a step from it and press jump.
  const [x, z] = along(6.2);
  await page.evaluate(([px, pz]) => window.__game.teleport(px, 1, pz), [x, z] as [number, number]);
  await page.evaluate(([dx, dz]) => window.__game.setWalkYaw(Math.atan2(-dx, -dz)), dir as [number, number]);
  await page.waitForTimeout(1500);
  await page.keyboard.down("KeyW");
  await tap(page, "Space");
  // Standing on it: the center is 0.84 above the top.
  await expect.poll(async () => (await where()).y, { timeout: 8000 }).toBeGreaterThan(2.1);
  expect((await where()).s).toBeGreaterThan(6.9);
  await page.keyboard.up("KeyW");
});

test("a jump press in the air against a tall wall kicks off it, turned away", async ({ page }) => {
  await openWorld(page);
  // The gym's back wall (4.6 m, solid): stand 0.55 m from it, jump at it, and jump again on the way up.
  const squat = (await page.evaluate(() => window.__game.toyButton("gym-squat-1")))!;
  const pull = (await page.evaluate(() => window.__game.toyButton("gym-pullup-1")))!;
  const len = Math.hypot(pull[0] - squat[0], pull[2] - squat[2]);
  const h: [number, number] = [(pull[0] - squat[0]) / len, (pull[2] - squat[2]) / len];
  const at: [number, number] = [pull[0] + h[0] * 2.3, pull[2] + h[1] * 2.3];
  await page.evaluate(([px, pz]) => window.__game.teleport(px, 1, pz), at);
  await page.evaluate(([dx, dz]) => window.__game.setWalkYaw(Math.atan2(-dx, -dz)), h);
  await page.waitForTimeout(1500);
  const yawBefore = await page.evaluate(() => window.__game.walkYaw());
  await page.keyboard.down("KeyW");
  await tap(page, "Space", 160);
  await page.waitForTimeout(120);
  await tap(page, "Space");
  // Pushed back from the wall, and turned about to face away from it.
  const away = async () => {
    const f = await page.evaluate(() => window.__game.focus());
    return (f[0]! - at[0]) * h[0] + (f[2]! - at[1]) * h[1];
  };
  await expect.poll(away, { timeout: 5000 }).toBeLessThan(-0.8);
  const yawAfter = await page.evaluate(() => window.__game.walkYaw());
  const turned = Math.abs(Math.atan2(Math.sin(yawAfter - yawBefore), Math.cos(yawAfter - yawBefore)));
  expect(turned).toBeGreaterThan(2.4);
  await page.keyboard.up("KeyW");
});
