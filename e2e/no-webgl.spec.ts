import { expect, test } from "@playwright/test";

test("without WebGL2 the visitor lands on the text resume", async ({ page }) => {
  await page.goto("./");
  const base = new URL(page.url()).pathname.replace(/resume\/$/, "");
  await expect(page).toHaveURL(new RegExp(`${base}resume/$`));
  await expect(page.locator("h1")).toBeVisible();
});
