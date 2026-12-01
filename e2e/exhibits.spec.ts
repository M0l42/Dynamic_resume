import { expect, test, type Page } from "@playwright/test";
import { focus, mode, nearby, openWorld } from "./helpers";

/** Teleports to the spot on the road where an exhibit sign is read. */
async function goToExhibit(page: Page, id: string) {
  const spot = await page.evaluate((id) => window.__game.exhibitApproach(id), id);
  expect(spot, `exhibit ${id} exists`).not.toBeNull();
  const [x, , z] = spot!;
  await page.evaluate(([tx, tz]) => window.__game.teleport(tx, 1.5, tz), [x, z] as [number, number]);
  await expect.poll(() => nearby(page)).toBe(`exhibit:${id}`);
}

test("walk up to an exhibit, read it, and close it with Esc", async ({ page }) => {
  await openWorld(page);
  await goToExhibit(page, "cenareo");
  await expect(page.locator(".prompt", { hasText: "Read · Cenareo" })).toBeVisible();

  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("exhibit");
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".panel-heading")).toHaveText(/Cenareo/);
  await expect(dialog.locator(".panel-bullets li")).toHaveCount(3);
  await expect(dialog).toBeFocused(); // focus moved into the dialog (D12)

  // Walking keys do nothing while reading (the FSM owns input, 1A).
  const before = await focus(page);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(400);
  await page.keyboard.up("KeyW");
  const after = await focus(page);
  expect(Math.hypot(after[0] - before[0], after[2] - before[2])).toBeLessThan(0.2);

  await page.keyboard.press("Escape");
  await expect.poll(() => mode(page)).toBe("walk");
  await expect(dialog).toHaveCount(0);
});

test("reading while walking: the character stops instead of walking on (setMovement merge bug)", async ({ page }) => {
  await openWorld(page);
  await goToExhibit(page, "cenareo");
  // Walk toward it with W held, and press E without releasing W.
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(150);
  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("exhibit");
  // The character must come to rest (momentum only) and stay at rest while W is still held.
  // With the bug it keeps walking at full speed (5.5 m/s) forever. Physics speed is used
  // rather than position deltas: CI's software renderer stalls, which fakes "no movement".
  // Under CI's 15 fps software renderer the character controller's balance spring wobbles
  // (brief ~0.6 m/s readings, no net travel), so "at rest" means: far below walking speed
  // (5.5 m/s) and almost no distance covered.
  const speed = () => page.evaluate(() => window.__game.walkerSpeed() ?? 0);
  await expect.poll(speed, { timeout: 8_000 }).toBeLessThan(0.1);
  const [x0, , z0] = await focus(page);
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(200);
    expect(await speed()).toBeLessThan(1.5);
  }
  const [x1, , z1] = await focus(page);
  expect(Math.hypot(x1 - x0, z1 - z0)).toBeLessThan(0.3);
  await page.keyboard.up("KeyW");
});

test("a job's places are exhibits too, labeled with their job", async ({ page }) => {
  await openWorld(page);
  await goToExhibit(page, "security-hq");
  await expect(page.locator(".prompt", { hasText: "Read · Security HQ" })).toBeVisible();
  await page.keyboard.press("KeyE");
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".panel-heading")).toHaveText("Security HQ");
  await expect(dialog.locator(".panel-meta")).toHaveText(/^Cenareo · /);
});

test("secrets hide their name until found", async ({ page }) => {
  await openWorld(page);
  await goToExhibit(page, "mind-controlled-arm");
  await expect(page.locator(".prompt", { hasText: "Inspect · ?" })).toBeVisible();
  await page.keyboard.press("KeyE");
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".panel-heading")).toHaveText("Mind-controlled robotic arm");
  await expect(dialog.locator(".panel-meta")).toHaveText("Easter egg found");
  await expect(dialog).toContainText("NeuroSky MindWave");
});

test("project panels link to the real repo", async ({ page }) => {
  await openWorld(page);
  await goToExhibit(page, "snake-ai");
  await page.keyboard.press("KeyE");
  await expect(page.getByRole("dialog").getByRole("link", { name: /Code/ })).toHaveAttribute(
    "href",
    "https://github.com/M0l42/snake",
  );
});

test("a failed exhibit download shows 'Out of order'; Reload brings you back to it (5A)", async ({ page }) => {
  await openWorld(page);
  await page.route(/ContentPanel-[^/]*\.js$/, (route) => route.abort());
  await goToExhibit(page, "cenareo");
  const [x0, , z0] = await focus(page);
  await page.keyboard.press("KeyE");
  await expect(page.getByRole("alertdialog")).toContainText("Out of order");

  // The chunk is reachable again (e.g. the connection came back / the new version is live).
  await page.unroute(/ContentPanel-[^/]*\.js$/);
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(page.locator("#shell")).toHaveClass(/ready/, { timeout: 30_000 });
  // Same spot, and the exhibit reopens by itself.
  await expect(page.getByRole("dialog").locator(".panel-heading")).toHaveText(/Cenareo/, { timeout: 15_000 });
  const [x1, , z1] = await focus(page);
  expect(Math.hypot(x1 - x0, z1 - z0)).toBeLessThan(1.5);
});

test("a new deploy while you play shows a toast; Reload keeps your position (5A)", async ({ page }) => {
  await openWorld(page);
  // No toast while this build is the deployed one.
  expect(await page.evaluate(() => window.__game.checkVersion())).toBe(false);
  await expect(page.locator(".update-toast")).toHaveCount(0);

  await page.evaluate(() => window.__game.teleport(40, 1.5, 0));
  await expect.poll(async () => (await focus(page))[0]).toBeGreaterThan(38);
  const [x0, , z0] = await focus(page);
  // A newer build goes live.
  await page.route(/version\.json/, (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ id: "a-newer-build" }) }));
  expect(await page.evaluate(() => window.__game.checkVersion())).toBe(true);
  const toast = page.locator(".update-toast");
  await expect(toast).toContainText("A new version is out");

  await page.unroute(/version\.json/);
  await toast.getByRole("button", { name: "Reload" }).click();
  await expect(page.locator("#shell")).toHaveClass(/ready/, { timeout: 30_000 });
  await expect.poll(async () => {
    const [x1, , z1] = await focus(page);
    return Math.hypot(x1 - x0, z1 - z0);
  }).toBeLessThan(1.5);
  await expect(page.locator(".update-toast")).toHaveCount(0);
});

test("a lost WebGL context shows the resume card and recovers when restored (6A)", async ({ page }) => {
  await openWorld(page);
  // Keep the extension handle: once the context is lost, getExtension() returns null.
  await page.evaluate(() => {
    const gl = document.querySelector("canvas")!.getContext("webgl2")!;
    const ext = gl.getExtension("WEBGL_lose_context")!;
    (window as unknown as { __lose: WEBGL_lose_context }).__lose = ext;
    ext.loseContext();
  });
  await expect(page.locator(".context-lost")).toBeVisible();
  await page.evaluate(() => (window as unknown as { __lose: WEBGL_lose_context }).__lose.restoreContext());
  await expect(page.locator(".context-lost")).toHaveCount(0);
});

test("a reload keeps the visitor where they were (5A/6A resume point)", async ({ page }) => {
  await openWorld(page);
  await page.evaluate(() =>
    sessionStorage.setItem("playable-resume:resume-point", JSON.stringify({ position: [40, 1.5, 0], yaw: 1 })),
  );
  await page.reload();
  await expect(page.locator("#shell")).toHaveClass(/ready/, { timeout: 30_000 });
  await expect.poll(async () => (await focus(page))[0]).toBeGreaterThan(38);
  expect(await page.evaluate(() => window.__game.walkYaw())).toBeCloseTo(1, 1);
});

test("loads nothing from third-party servers (fonts included)", async ({ page }) => {
  const foreign: string[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (!["localhost", "127.0.0.1"].includes(url.hostname) && !/^(data|blob):/.test(req.url())) foreign.push(req.url());
  });
  await openWorld(page);
  await page.waitForTimeout(1000);
  expect(foreign).toEqual([]);
});

test("a website project's panel shows its capture, linked to the live site (M3)", async ({ page }) => {
  await openWorld(page);
  await goToExhibit(page, "caza-de-pinoy");
  await page.keyboard.press("KeyE");
  const shot = page.getByRole("dialog").locator(".panel-shot");
  await expect(shot).toHaveAttribute("href", "https://caza-de-pinoy.com");
  const img = shot.locator("img");
  await expect(img).toHaveAttribute("alt", "Screenshot of CaZa de Pinoy");
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBeGreaterThan(0);
});

test("a project with footage plays it in its panel (the laser cutter's prototype)", async ({ page }) => {
  await openWorld(page);
  await goToExhibit(page, "arduino-shredder");
  await page.keyboard.press("KeyE");
  const video = page.getByRole("dialog").locator("video.panel-video");
  await expect(video).toHaveCount(1);
  await expect(video.locator("source")).toHaveCount(2);
  expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(true);
});

test("the burger joint stands before Cenareo City: a side job with a panel, never on /resume", async ({ page }) => {
  await openWorld(page);
  await goToExhibit(page, "burger-joint");
  await page.keyboard.press("KeyE");
  await expect(page.getByRole("dialog").locator(".panel-heading")).toHaveText("Burger joint");
  await expect(page.getByRole("dialog").locator(".panel-meta")).toContainText("McDonald's, then Burger King");
  await page.goto("./resume/");
  await expect(page.locator("body")).not.toContainText("Burger");
});

test("a project panel shows its repo's GitHub stats from the build's fetch (4A)", async ({ page }) => {
  await openWorld(page);
  await goToExhibit(page, "snake-ai");
  await page.keyboard.press("KeyE");
  await expect(page.getByRole("dialog").locator(".panel-stats")).toContainText(/★ \d+ · .*JavaScript \d+%.* · last push \w+ \d{4}/);
});

test("a theme building lists its course projects, each with its own links", async ({ page }) => {
  await openWorld(page);
  await goToExhibit(page, "devops-ci-cd");
  await page.keyboard.press("KeyE");
  await expect.poll(() => mode(page)).toBe("exhibit");
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".panel-heading")).toHaveText("DevOps & CI/CD");
  await expect(dialog.locator(".panel-section-heading")).toHaveText([/CI\/CD pipeline/, /MicroCRM/]);
  await expect(dialog.locator(".panel-section-links a")).toHaveCount(2);
});
