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
      if (["pelvis", "spine_03", "Head", "calf_l", "calf_r", "thigh_l", "thigh_r", "foot_l", "foot_r"].includes(o.name)) bones[o.name] = at(o);
      if (o.name === `hold-${st.left}` || o.name === `hold-${st.right}`) holds[o.name] = at(o);
    });
    // How far inside the rock each body bone is: a level ray in from the wall's open side. The wall's direction: from the hips to the hands.
    const mid = [(bones["hand_l"]![0]! + bones["hand_r"]![0]!) / 2, 0, (bones["hand_l"]![2]! + bones["hand_r"]![2]!) / 2];
    const toWall = [mid[0]! - bones["pelvis"]![0]!, mid[2]! - bones["pelvis"]![2]!];
    const len = Math.hypot(toWall[0]!, toWall[1]!) || 1;
    const dir = [toWall[0]! / len, toWall[1]! / len];
    const api2 = (window as unknown as { __game: { rockRay: (x: number, y: number, z: number, dx: number, dz: number, max: number) => number | null } }).__game;
    const gaps: Record<string, number> = {};
    for (const n of ["pelvis", "spine_03", "Head", "calf_l", "calf_r", "thigh_l", "thigh_r", "foot_l", "foot_r"]) {
      const p = bones[n]!;
      const d = api2.rockRay(p[0]! - dir[0]! * 3, p[1]!, p[2]! - dir[1]! * 3, dir[0]!, dir[1]!, 6);
      // The ray runs toward the wall from 3 m out and meets the rock at d: the bone is d - 3 in front of it (negative: inside it).
      gaps[n] = d === null ? 9 : d - 3;
    }
    // Which way each knee bends: its offset from the hip-ankle line, toward the wall (positive: the normal way, forward) or away.
    const kneeBend: Record<string, number> = {};
    for (const sd of ["l", "r"]) {
      const th = bones["thigh_" + sd]!, kn = bones["calf_" + sd]!, ft = bones["foot_" + sd]!;
      const off = [kn[0]! - (th[0]! + ft[0]!) / 2, kn[2]! - (th[2]! + ft[2]!) / 2];
      kneeBend[sd] = off[0]! * dir[0]! + off[1]! * dir[1]!;
    }
    return { bones, holds, feet, gaps, kneeBend, left: `hold-${st.left}`, right: `hold-${st.right}` };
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
    await page.keyboard.press("KeyE");
    await expect.poll(() => mode(page)).toBe("climb");
    let worst = 0;
    let samples = 0;
    let bodySamples = 0;
    const inside: string[] = [];
    const crossed: number[] = [];
    const kneeBack: string[] = [];
    let kneeSamples = 0;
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
      // The feet are never crossed: the left foot is on the same side of the right one as the left hand of the right hand.
      const b = m.bones;
      const side = (a: number[], c: number[], d: number[], e: number[]) => (a[0]! - c[0]!) * (d[0]! - e[0]!) + (a[2]! - c[2]!) * (d[2]! - e[2]!);
      if (side(b["foot_l"]!, b["foot_r"]!, b["hand_l"]!, b["hand_r"]!) < -0.02) crossed.push(step);
      for (const v of Object.values(m.kneeBend)) {
        kneeSamples++;
        if (v < -0.04) kneeBack.push(`${step}:${v.toFixed(2)}`);
      }
      for (const [n, g] of Object.entries(m.gaps)) {
        bodySamples++;
        // The feet are left out: the probe runs along the hips-to-hands line, which on a bulge is not the foot's own normal.
        if (g < -0.12 && !n.startsWith("foot")) inside.push(`${n} ${g.toFixed(2)} (step ${step})`);
      }
      if (process.env.DEBUG_TUCK) {
        const mid = [(hl[0]! + hr[0]!) / 2, (hl[1]! + hr[1]!) / 2, (hl[2]! + hr[2]!) / 2];
        const horiz = (p: number[]) => Math.hypot(p[0]! - mid[0]!, p[2]! - mid[2]!);
        const footY = (m.feet[0]![1]! + m.feet[1]![1]!) / 2;
        console.log("TUCK", id, step,  "hands-above-feet", (mid[1]! - footY).toFixed(2), "hips-out", horiz(m.bones["pelvis"]!).toFixed(2), "shoulders-out", horiz(m.bones["spine_03"]!).toFixed(2));
      }
      if (process.env.DEBUG_CLIMB && fit > 0.24) console.log("MISS", id, step, "holds apart", d(l, r).toFixed(2), "fit", fit.toFixed(2), "hold y", l[1]!.toFixed(1), r[1]!.toFixed(1));
    }
    expect(samples).toBeGreaterThan(1);
    // The wrist bone is a mitten's length (~0.07 at this size) from the hold it grips.
    expect(worst).toBeLessThan(0.3);
    // And the body (hips, spine, head, thighs, calves, feet) stays out of the rock: the legs were poking into it.
    if (process.env.DEBUG_CLIMB) console.log("INSIDE", id, inside.length, "of", bodySamples, inside.slice(0, 12).join(", "));
    expect(inside.length / bodySamples).toBeLessThan(0.04);
    if (process.env.DEBUG_CLIMB) console.log("KNEES", id, kneeBack.length, "of", kneeSamples, "backward:", kneeBack.slice(0, 20).join(" "));
    // (Two moves on the near-flat summit slab, where "left" and "right" are ambiguous from above, are tolerated.)
    expect(crossed.length, `steps with crossed feet: ${crossed}`).toBeLessThanOrEqual(2);
  });
}
