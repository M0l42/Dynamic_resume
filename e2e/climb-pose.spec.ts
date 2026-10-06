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

/** Measures the hand bones against the two held holds (by their meshes), and the foot bones against the ground. */
async function measure(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    type Obj = { name: string; updateWorldMatrix: (a: boolean, b: boolean) => void; matrixWorld: { elements: number[] } };
    const api = (window as unknown as { __game: { scene: () => { traverse: (f: (o: Obj) => void) => void }; climbState: () => { left: number; right: number } | null } }).__game;
    const st = api.climbState();
    if (!st) return null;
    const at = (o: Obj) => {
      o.updateWorldMatrix(true, false);
      return [o.matrixWorld.elements[12]!, o.matrixWorld.elements[13]!, o.matrixWorld.elements[14]!];
    };
    const bones: Record<string, number[]> = {};
    const feet: number[][] = [];
    const holds: Record<string, number[]> = {};
    api.scene().traverse((o) => {
      if (o.name === "hand_l" || o.name === "hand_r") bones[o.name] = at(o);
      if (o.name === "foot_l" || o.name === "foot_r") feet.push(at(o));
      if (o.name === "pelvis" || o.name === "Head" || o.name === "calf_l" || o.name === "thigh_l") bones[o.name] = at(o);
      if (o.name === `hold-${st.left}` || o.name === `hold-${st.right}`) holds[o.name] = at(o);
    });
    const chips = (window as unknown as { __game: { climbChips: () => number[][] } }).__game.climbChips();
    return { bones, holds, feet, chips, left: `hold-${st.left}`, right: `hold-${st.right}` };
  });
}

for (const id of ["boulder-slab", "boulder-overhang", "bloc-n5", "mountain"]) {
  test(`${id}: the hands reach the holds they have, move after move`, async ({ page }) => {
    test.setTimeout(120_000);
    await openWorld(page);
    if (id === "mountain") {
      // From the shelf: the wall first.
      const w = await page.evaluate(() => window.__game.wallBase());
      await page.evaluate(([x, y, z]) => window.__game.teleport(x, y, z), w);
      await expect.poll(() => nearby(page)).toBe("pitch:wall");
      await page.keyboard.press("KeyE");
      for (let i = 0; i < 200 && (await mode(page)) === "climb"; i++) {
        const hint = await page.evaluate(() => window.__game.climbHint());
        if (hint) await page.keyboard.press({ up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }[hint]);
        await page.waitForTimeout(50);
      }
      await expect.poll(() => mode(page)).toBe("walk");
    }
    const base = (await page.evaluate((i) => window.__game.pitchBase(i), id))!;
    await page.evaluate(([x, y, z]) => window.__game.teleport(x, y, z), base);
    await expect.poll(() => nearby(page)).toBe(`pitch:${id}`);
    await page.waitForTimeout(1200);
    const standing = (await page.evaluate(() => window.__game.focus()))[1]! - 0.84;
    await page.keyboard.press("KeyE");
    await expect.poll(() => mode(page)).toBe("climb");
    let worst = 0;
    let samples = 0;
    let footSamples = 0;
    let onChips = 0;
    for (let step = 0; step < (id === "mountain" ? 60 : 10) && (await mode(page)) === "climb"; step++) {
      const hint = await page.evaluate(() => window.__game.climbHint());
      if (hint) await page.keyboard.press({ up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }[hint]);
      await page.waitForTimeout(650);
      const m = await measure(page);
      if (!m || !m.holds[m.left] || !m.holds[m.right]) continue;
      const d = (p: number[], q: number[]) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!);
      const l = m.holds[m.left]!;
      const r = m.holds[m.right]!;
      const hl = m.bones["hand_l"]!;
      const hr = m.bones["hand_r"]!;
      // Either hand on either hold: the pairing that fits best.
      const fit = Math.min(Math.max(d(hl, l), d(hr, r)), Math.max(d(hl, r), d(hr, l)));
      worst = Math.max(worst, fit);
      samples++;
      // Each foot: how far from the nearest chip (the ankle bone is ~0.1 above the sole it rests with).
      for (const f of m.feet) {
        const nearest = Math.min(...m.chips.map((c) => Math.hypot(f[0]! - c[0]!, f[1]! - c[1]! - 0.1, f[2]! - c[2]!)));
        footSamples++;
        // On a chip, or standing on the ground (the ankle bone rides ~0.1 above the sole).
        if (nearest < 0.35 || f[1]! - standing < 0.3) onChips++;
      }
      if (process.env.DEBUG_CLIMB) console.log(id, step, "holds apart", d(l, r).toFixed(2), "fit", fit.toFixed(2), "hold y", l[1]!.toFixed(1), r[1]!.toFixed(1));
    }
    expect(samples).toBeGreaterThan(1);
    // The wrist bone is a mitten's length (~0.07 at this size) from the hold it grips.
    expect(worst).toBeLessThan(0.3);
    // Feet on the foot chips (or, at the very start, the ground) for nearly every move: not dangling in the air.
    if (id === "mountain" || id === "bloc-n5") expect(onChips / footSamples).toBeGreaterThan(0.8);
  });
}
