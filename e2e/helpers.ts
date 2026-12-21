import { expect, type Page } from "@playwright/test";

type Vec3 = [number, number, number];
export type GameApi = {
  mode: () => { kind: string };
  nearby: () => string | null;
  focus: () => Vec3;
  carPosition: () => Vec3 | null;
  dispatch: (e: { type: string }) => boolean;
  teleport: (x: number, y: number, z: number) => void;
  climb: (dx: number, dy: number) => void;
  climbHint: () => "up" | "down" | "left" | "right" | null;
  drawCalls: () => number;
  screenAtlas: () => string | null;
  wallBase: () => Vec3;
  pitchBase: (id: string) => Vec3 | null;
  pitchTop: (id: string) => Vec3 | null;
  carPark: () => Vec3;
  exhibit: (id: string) => Vec3 | null;
  exhibitApproach: (id: string) => Vec3 | null;
  walkYaw: () => number;
  checkVersion: () => Promise<boolean>;
  riftSkip: (calm?: boolean) => void;
  toy: (id: string) => { on: boolean; generation?: number; length?: number; eaten?: number; apples?: number; onScreens?: number; time?: number; round?: number; playerHp?: number; standing?: number; hp?: number; bx?: number; bz?: number; inside?: number; phase?: number; next?: number; youPct?: number; youStocks?: number; foePct?: number; foeStocks?: number; fx?: number; fy?: number; fz?: number; me?: number; guard?: number; near?: number; hp0?: number; hp1?: number; hp2?: number; shots?: number; pistols?: number; paint?: number; foe?: number; population?: number; free?: number; headX?: number; headZ?: number; midX?: number; midZ?: number; duel?: number; youHp?: number; foeHp?: number; kx?: number; kz?: number; won?: number };
  fight: () => { round: number; playerHp: number; maxHp: number; barriers: number[]; result: "won" | "lost" | "gave-up" | null } | null;
  fightWins: () => number;
  setFightWins: (wins: number) => void;
  toyCenter: (id: string) => [number, number, number] | null;
  gauntlet: () => { attention: number; stones: number; locked: number; charged: boolean; recharge: number } | null;
  toyButton: (id: string) => Vec3 | null;
  setWalkYaw: (yaw: number) => void;
  walkerSpeed: () => number | null;
  slowParkour: (step: number | null) => number | null;
  scene: () => unknown;
  setClimbCamera: (out: number, right: number) => unknown;
  rockRay: (x: number, y: number, z: number, dx: number, dz: number, max: number) => number | null;
  climbState: () => { left: number; right: number } | null;
  setClip: (clip: { name: string; time: number; at: [number, number, number]; yaw: number } | null) => void;
  setWalkCamera: (back: number, up: number, lookAhead?: number, lookY?: number, side?: number) => void;
  parkourDir: () => [number, number];
  shadowCenter: () => Vec3;
  carUp: () => number | null;
};

declare global {
  interface Window {
    __game: GameApi;
  }
}

/** Opens the world with the test hook and waits until the shell hands over (assets loaded, physics running). */
export async function openWorld(page: Page) {
  await page.goto("./?test=1");
  await expect(page.locator("#shell")).toHaveClass(/ready/, { timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => window.__game?.carPosition() !== null)).toBe(true);
}

export const mode = (page: Page) => page.evaluate(() => window.__game.mode().kind);
export const nearby = (page: Page) => page.evaluate(() => window.__game.nearby());
export const focus = (page: Page) => page.evaluate(() => window.__game.focus());

/** Teleports the walker next to the parked car (reads its live position). */
export async function goToCar(page: Page) {
  const [x, , z] = (await page.evaluate(() => window.__game.carPosition()))!;
  await page.evaluate(([x, z]) => window.__game.teleport(x, 1.5, z + 2.6), [x, z] as const);
}

/** Teleports the walker to the foot of the climbing wall. */
export async function goToWall(page: Page) {
  const [x, y, z] = await page.evaluate(() => window.__game.wallBase());
  await page.evaluate(([x, y, z]) => window.__game.teleport(x, y, z), [x, y, z] as const);
}

/**
 * Holds a key until `done()` is true (or the timeout passes), then releases it.
 * Movement depends on frame rate, and CI's software renderer is slow, so tests wait for
 * the effect instead of guessing a duration. Returns whether `done()` became true.
 */
export async function holdUntil(page: Page, key: string, done: () => Promise<boolean>, timeoutMs = 10_000) {
  await page.keyboard.down(key);
  const start = Date.now();
  let ok = false;
  try {
    while (Date.now() - start < timeoutMs) {
      if ((ok = await done())) break;
      await page.waitForTimeout(100);
    }
  } finally {
    await page.keyboard.up(key);
  }
  return ok;
}

const HINT_KEYS = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" } as const;

/**
 * Climbs the current route like a person: asks the solver for the next direction and
 * presses that arrow key. Routes need sideways moves, so Up alone doesn't work.
 */
export async function climbWithHints(page: Page, maxPresses = 200) {
  // The E press that started the climb lands on the next frame: wait for climb mode.
  await expect.poll(() => page.evaluate(() => window.__game.mode().kind)).toBe("climb");
  for (let i = 0; i < maxPresses; i++) {
    if ((await page.evaluate(() => window.__game.mode().kind)) !== "climb") return;
    const hint = await page.evaluate(() => window.__game.climbHint());
    if (!hint) {
      await page.waitForTimeout(100); // topped out: waiting for the finish beat
      continue;
    }
    await page.keyboard.press(HINT_KEYS[hint]);
    await page.waitForTimeout(50);
  }
}
