import { expect, test } from "@playwright/test";
import { mode, nearby, openWorld } from "./helpers";

/**
 * The avatar on the wall must stand on the ground at the start of a route, not float above it or sink
 * into it: its soles are measured (the lowest foot bone) against the ground the walker just stood on.
 */
for (const id of ["wall", "boulder-slab", "boulder-overhang", "bloc-n5"]) {
  test(`${id}: at the start of the route the feet are on the ground, not above it or in it`, async ({ page }) => {
    await openWorld(page);
    const base = (await page.evaluate((i) => window.__game.pitchBase(i), id))!;
    await page.evaluate(([x, y, z]) => window.__game.teleport(x, y, z), base);
    await expect.poll(() => nearby(page)).toBe(`pitch:${id}`);
    // Standing at the base, the walker's center rides 0.84 above the ground.
    await page.waitForTimeout(1200);
    const ground = (await page.evaluate(() => window.__game.focus()))[1]! - 0.84;
    await page.keyboard.press("KeyE");
    await expect.poll(() => mode(page)).toBe("climb");
    await page.waitForTimeout(1500);
    const soles = await page.evaluate(() => {
      const scene = (window as unknown as { __game: { scene: () => unknown } }).__game.scene() as { traverse: (f: (o: { name: string; updateWorldMatrix: (a: boolean, b: boolean) => void; matrixWorld: { elements: number[] } }) => void) => void };
      const ys: number[] = [];
      scene.traverse((o) => {
        if (o.name === "foot_l" || o.name === "foot_r") {
          o.updateWorldMatrix(true, false);
          ys.push(o.matrixWorld.elements[13]!);
        }
      });
      return ys;
    });
    expect(soles.length).toBe(2);
    const lowest = Math.min(...soles) - ground;
    // The ankle bone sits ~0.09 above the sole at this size; allow for a foot on a step or hanging a little.
    expect(lowest).toBeGreaterThan(-0.05);
    expect(lowest).toBeLessThan(0.6);
  });
}
