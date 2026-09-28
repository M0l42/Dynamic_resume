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
  drawCalls: () => number;
  walkYaw: () => number;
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
