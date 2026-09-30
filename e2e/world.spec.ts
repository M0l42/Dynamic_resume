import { expect, test } from "@playwright/test";
import { climbWithHints, focus, goToCar, goToWall, holdUntil, mode, nearby, openWorld } from "./helpers";

test("boots into walk mode with identity and exits visible", async ({ page }) => {
  await openWorld(page);
  expect(await mode(page)).toBe("walk");
  await expect(page.locator(".hud-name")).toBeVisible();
  const base = new URL(page.url()).pathname; // e.g. /Dynamic_resume/
  await expect(page.locator(".hud-links a").first()).toHaveAttribute("href", `${base}resume/`);
  // The spawn hint fades after the first move (D8).
  const hint = page.locator(".prompt").first();
  await expect(hint).toHaveCSS("opacity", "1");
  const hintGone = async () => (await hint.evaluate((el) => getComputedStyle(el).opacity)) === "0";
  expect(await holdUntil(page, "KeyW", hintGone)).toBe(true);
});

test("the parked car settles on its wheels instead of exploding (ecctrl NaN regression)", async ({ page }) => {
  await openWorld(page);
  await page.waitForTimeout(1500);
  const [x, y, z] = await page.evaluate(() => window.__game.carPosition()!);
  const [px, , pz] = await page.evaluate(() => window.__game.carPark());
  // ecctrl 2.0.2 divides by a zero gravity magnitude on the first frame if wheels mount
  // with the vehicle; the car then turns to NaN. See Car.tsx (wheelsReady).
  for (const v of [x, y, z]) expect(Number.isFinite(v)).toBe(true);
  expect(Math.hypot(x - px, z - pz)).toBeLessThan(0.5); // still in its parking spot
  expect(y).toBeGreaterThan(0.3); // not sunk through the ground
});

test("walking uses tank controls: A/D turn in place, W moves along the heading", async ({ page }) => {
  await openWorld(page);
  const yaw0 = await page.evaluate(() => window.__game.walkYaw());
  const [x0, , z0] = await focus(page);

  const walkYaw = () => page.evaluate(() => window.__game.walkYaw());
  expect(await holdUntil(page, "KeyA", async () => (await walkYaw()) > yaw0 + 0.5)).toBe(true); // turned left
  const yaw1 = await walkYaw();
  const [x1, , z1] = await focus(page);
  expect(Math.hypot(x1 - x0, z1 - z0)).toBeLessThan(0.3); // ...without strafing sideways

  const heading = { x: -Math.sin(yaw1), z: -Math.cos(yaw1) };
  const alongHeading = async () => {
    const [x, , z] = await focus(page);
    return (x - x1) * heading.x + (z - z1) * heading.z;
  };
  expect(await holdUntil(page, "KeyW", async () => (await alongHeading()) > 1.5)).toBe(true);
  const [x2, , z2] = await focus(page);
  const moved = { x: x2 - x1, z: z2 - z1 };
  const along = moved.x * heading.x + moved.z * heading.z;
  expect(along).toBeGreaterThan(1); // walked forward along the new heading
  expect(Math.abs(moved.x * heading.z - moved.z * heading.x)).toBeLessThan(along * 0.3);
});

test("hard turns at full throttle don't roll the car over", async ({ page }) => {
  await openWorld(page);
  await goToCar(page);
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
  await goToCar(page);
  await expect.poll(() => nearby(page)).toBe("car");
  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("drive");
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1500);
  await page.keyboard.up("KeyW");
  await page.keyboard.press("KeyR");
  await page.waitForTimeout(2000);
  const [x, y, z] = await page.evaluate(() => window.__game.carPosition()!);
  const [px, , pz] = await page.evaluate(() => window.__game.carPark());
  expect(Math.hypot(x - px, z - pz)).toBeLessThan(0.5);
  expect(y).toBeGreaterThan(0.3);
  expect(await page.evaluate(() => window.__game.carUp())).toBeGreaterThan(0.95);
});

test("walk to the car, drive it, and step out beside it", async ({ page }) => {
  await openWorld(page);
  await goToCar(page);
  await expect.poll(() => nearby(page)).toBe("car");
  await expect(page.locator(".prompt", { hasText: "Drive" })).toBeVisible();

  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("drive");
  const start = await page.evaluate(() => window.__game.carPosition()!);
  const driven = async () => {
    const end = await page.evaluate(() => window.__game.carPosition()!);
    return Math.hypot(end[0] - start[0], end[2] - start[2]);
  };
  // Distance, not time: on a loaded software renderer physics covers little per real second.
  expect(await holdUntil(page, "KeyW", async () => (await driven()) > 3, 40_000)).toBe(true);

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

test("stepping out with W still held leaves the car parked (setMovement merge bug)", async ({ page }) => {
  await openWorld(page);
  await goToCar(page);
  await expect.poll(() => nearby(page)).toBe("car");
  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("drive");
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(600);
  await page.keyboard.press("Escape"); // exit while W is still down
  await expect.poll(() => mode(page)).toBe("walk");
  // The car coasts to a stop under its parking brake and stays put while W is still held.
  // With the bug it keeps "pressing" forward and drives off, so it never settles.
  const drift = async (ms: number) => {
    const a = await page.evaluate(() => window.__game.carPosition()!);
    await page.waitForTimeout(ms);
    const b = await page.evaluate(() => window.__game.carPosition()!);
    return Math.hypot(b[0] - a[0], b[2] - a[2]);
  };
  await expect.poll(() => drift(400), { timeout: 10_000 }).toBeLessThan(0.05);
  expect(await drift(1500)).toBeLessThan(0.1);
  await page.keyboard.up("KeyW");
});

test("climb the wall to the top and stand on the ledge", async ({ page }) => {
  await openWorld(page);
  await goToWall(page);
  await expect.poll(() => nearby(page)).toBe("pitch:wall");
  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("climb");

  // Spamming Up doesn't top the wall: the route has a traverse.
  for (let i = 0; i < 15; i++) await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(800);
  expect(await mode(page)).toBe("climb");
  // Playing it properly (with ← →) does. Presses come fast; each must count.
  await climbWithHints(page);
  await expect.poll(() => mode(page), { timeout: 5_000 }).toBe("walk");
  // On the ledge (top ≈ 8 m), not back at the base. Polled: the walker reports its
  // position from its first frame after mounting.
  await expect.poll(async () => (await focus(page))[1]).toBeGreaterThan(7.5);
  await page.waitForTimeout(1000);
  expect((await focus(page))[1]).toBeGreaterThan(7.5); // and it stays there
});

test("full ascent: bouldering wall to the shelf, then around the mountain to the summit", async ({ page }) => {
  test.setTimeout(150_000);
  await openWorld(page);
  await goToWall(page);
  await expect.poll(() => nearby(page)).toBe("pitch:wall");
  await page.keyboard.press("KeyE");
  await climbWithHints(page);
  await expect.poll(() => mode(page), { timeout: 5_000 }).toBe("walk");
  await expect.poll(async () => (await focus(page))[1]).toBeGreaterThan(7.5); // on the shelf

  // Walk across the shelf to the start of the mountain route.
  const base = (await page.evaluate(() => window.__game.pitchBase("mountain")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y, z), base);
  await expect.poll(() => nearby(page)).toBe("pitch:mountain");
  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("climb");
  await climbWithHints(page, 400);
  await expect.poll(() => mode(page), { timeout: 5_000 }).toBe("walk");
  await expect.poll(async () => (await focus(page))[1]).toBeGreaterThan(43); // the summit
});

for (const id of ["boulder-slab", "boulder-overhang"]) {
  test(`the practice boulder ${id} by the trail can be climbed, and you stand on top`, async ({ page }) => {
    await openWorld(page);
    const base = (await page.evaluate((id) => window.__game.pitchBase(id), id))!;
    const top = (await page.evaluate((id) => window.__game.pitchTop(id), id))!;
    await page.evaluate(([x, y, z]) => window.__game.teleport(x, y, z), base);
    await expect.poll(() => nearby(page)).toBe(`pitch:${id}`);
    await page.keyboard.press("KeyE");
    await climbWithHints(page, 40);
    await expect.poll(() => mode(page), { timeout: 5_000 }).toBe("walk");
    // Standing on the boulder's flat top (it holds the walker, not a fall to the ground).
    await page.waitForTimeout(800);
    const [x, y, z] = await focus(page);
    expect(y).toBeGreaterThan(top[1] - 1.5);
    expect(Math.hypot(x - top[0], z - top[2])).toBeLessThan(1.5);
  });
}

test("totems and signs are solid: walking into them stops you", async ({ page }) => {
  await openWorld(page);
  // The trail totem stands at (-3.8, -16), square to the path; walk north into it (heading 0).
  await page.evaluate(() => window.__game.teleport(-3.8, 1.5, -12));
  await holdUntil(page, "KeyW", async () => false, 2_500);
  expect((await focus(page))[2]).toBeGreaterThan(-16);
  // The bouldering sign by the trail: its board runs north-south, walk into its end.
  const sign = (await page.evaluate(() => window.__game.exhibit("bouldering")))!;
  await page.evaluate(([x, z]) => window.__game.teleport(x, 1.5, z + 4), [sign[0], sign[2]] as const);
  await holdUntil(page, "KeyW", async () => false, 2_500);
  expect((await focus(page))[2]).toBeGreaterThan(sign[2]);
});

test("the rim hills stop you at the world's edge, with open meadow before them", async ({ page }) => {
  await openWorld(page);
  // 195 m south of the valley center (the valley is centered at z = -80), facing south
  // (heading π), toward the rim at ~250 m.
  await page.evaluate(() => window.__game.teleport(0, 1.5, 115));
  await page.evaluate(() => window.__game.setWalkYaw(Math.PI));
  // Walk until the walker stops making progress (the rim), whatever the frame rate.
  const fromCenter = async () => {
    const [x, , z] = await focus(page);
    return Math.hypot(x, z + 80);
  };
  // Wait for the teleport to land before walking.
  await expect.poll(fromCenter).toBeGreaterThan(190);
  const start = await fromCenter();
  let last = start;
  let still = 0;
  await holdUntil(
    page,
    "KeyW",
    async () => {
      const d = await fromCenter();
      // Only a stop *after* moving counts: slow frames can delay the first steps.
      still = d - start > 3 && d - last < 0.05 ? still + 1 : 0;
      last = d;
      return still >= 10; // ~1 s without progress
    },
    60_000,
  );
  const [, y] = await focus(page);
  expect(last).toBeGreaterThan(200); // it walked out into the meadow...
  expect(last).toBeLessThan(250); // ...and the rim stopped it
  expect(y).toBeLessThan(15); // without climbing over
});

test("the DOOH screens show slides drawn from the resume, in both languages", async ({ page }) => {
  await openWorld(page);
  // The atlas is drawn once the web fonts are ready.
  await expect.poll(() => page.evaluate(() => window.__game.screenAtlas() !== null), { timeout: 15_000 }).toBe(true);
  const en = (await page.evaluate(() => window.__game.screenAtlas()))!;
  expect(en.length).toBeGreaterThan(20_000); // a real picture, not a blank canvas
  await page.getByRole("button", { name: "FR" }).click();
  await expect.poll(async () => (await page.evaluate(() => window.__game.screenAtlas())) !== en).toBe(true);
});

test("the mountain can't be walked up: its faces only give way to climbing", async ({ page }) => {
  await openWorld(page);
  // Beside the wall, facing the cliff band (heading 0 = north, into the mountain).
  await page.evaluate(() => window.__game.teleport(12, 1.5, -34));
  await holdUntil(page, "KeyW", async () => false, 4_000);
  // The scree at the cliff's foot is walkable (up to ~2.8 m), the cliff above it isn't.
  expect((await focus(page))[1]).toBeLessThan(5);
  // From the shelf, into the upper mountain (even its "easy" slabs need climbing).
  const base = (await page.evaluate(() => window.__game.pitchBase("mountain")))!;
  await page.evaluate(([x, y, z]) => window.__game.teleport(x + 6, y, z), base);
  await holdUntil(page, "KeyW", async () => false, 4_000);
  expect((await focus(page))[1]).toBeLessThan(11);
});

test("Escape drops off the wall back to its base", async ({ page }) => {
  await openWorld(page);
  await goToWall(page);
  await expect.poll(() => nearby(page)).toBe("pitch:wall");
  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("climb");
  await page.keyboard.press("Escape");
  await expect.poll(() => mode(page)).toBe("walk");
  await expect.poll(async () => (await focus(page))[2]).toBeGreaterThan(-61);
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

test("stays within the draw-call budget at spawn and in every busy stretch (12A)", async ({ page }) => {
  await openWorld(page);
  const drawCalls = () => page.evaluate(() => window.__game.drawCalls());
  await page.waitForTimeout(500);
  expect(await drawCalls()).toBeGreaterThan(0);
  expect(await drawCalls()).toBeLessThanOrEqual(150);
  // Busiest stretches, found through the plan so the test follows the layout: Marseille,
  // the campus, Cenareo City (final-art models + every kind of screen: M2 measures the
  // budget on real assets), the workshop.
  for (const id of ["lycee-jean-perrin", "software-architect", "cenareo", "screen-control-room", "cenareo-tech-lead", "the-book"]) {
    const spot = (await page.evaluate((id) => window.__game.exhibitApproach(id), id))!;
    await page.evaluate(([x, , z]) => window.__game.teleport(x, 1.5, z), spot);
    await page.waitForTimeout(1200); // lets the kit models stream in
    expect(await drawCalls(), `draw calls at ${id}`).toBeLessThanOrEqual(150);
  }
});

test("the text resume renders in both languages", async ({ page }) => {
  await page.goto("./resume/");
  await expect(page.locator("h2", { hasText: "Career" })).toBeVisible();
  await page.getByRole("link", { name: "Version française" }).click();
  await expect(page).toHaveURL(/\/fr\/resume\/$/);
  await expect(page.locator("h2", { hasText: "Parcours" })).toBeVisible();
});

test("the bloc park: a quick climber sends N5 (Nathan's grade), a slow one pumps off N7 (M5)", async ({ page }) => {
  test.setTimeout(120_000);
  await openWorld(page);
  const go = async (id: string) => {
    const base = (await page.evaluate((id) => window.__game.pitchBase(id), id))!;
    await page.evaluate(([x, y, z]) => window.__game.teleport(x, y, z), base);
    await expect.poll(() => nearby(page)).toBe(`pitch:${id}`);
  };
  await go("bloc-n5");
  await expect(page.locator(".prompt", { hasText: "Climb · N5 boulder · Nathan's latest send" })).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect(page.locator(".prompt .grip")).toBeVisible();
  await climbWithHints(page, 40);
  await expect.poll(() => mode(page), { timeout: 5_000 }).toBe("walk");
  await expect(page.locator(".climb-note")).toContainText(/Sent N5 in .*a new best.*That's Nathan's best grade/);

  // Too slow on N7: the grip runs out and you're off the wall.
  await go("bloc-n7");
  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("climb");
  for (let i = 0; i < 12 && (await mode(page)) === "climb"; i++) {
    const hint = await page.evaluate(() => window.__game.climbHint());
    if (hint) await page.keyboard.press({ up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }[hint]);
    await page.waitForTimeout(1300);
  }
  await expect.poll(() => mode(page), { timeout: 10_000 }).toBe("walk");
  await expect(page.locator(".climb-note")).toContainText("Pumped off N7");
});
