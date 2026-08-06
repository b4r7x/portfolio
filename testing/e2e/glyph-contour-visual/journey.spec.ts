import { expect, test } from "@playwright/test";
import { centerProjectBeat, pinScrollY, waitForExperience } from "../helpers/experience";

test("renders the wolf endpoint after the deer-to-wolf transition", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await pinScrollY(page, end);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "wolf", {
    timeout: 7_000,
  });
  await expect(page.locator("[data-footer-status]"))
    .toHaveText("patch applied cleanly", { timeout: 5_000 });
  await expect(page.locator("html")).toHaveAttribute("data-ending-applied", "true");
  await expect(page.locator(".site-footer")).toHaveAttribute("data-progress", "1.00");
  await expect(page.locator("[data-ending-diff]")).toBeVisible();
  await expect.poll(() => page.locator("[data-ending-diff]").evaluate((element) => (
    Number(getComputedStyle(element).opacity)
  ))).toBeGreaterThan(0.5);
});

test("shared work-stage resolver lands splitbrief before visual entry", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await centerProjectBeat(page, "splitbrief");
  await expect(page.locator('[data-case-trigger="splitbrief"]')).toBeVisible();
});
