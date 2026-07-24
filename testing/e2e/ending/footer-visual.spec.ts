import { expect, test } from "@playwright/test";
import { waitForExperience } from "../helpers/experience";
import { scrollToEnd } from "./scroll-helpers";

test("revealed footer keeps the ending canvas visible behind its text", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);

  // 2026-07-16 gate defect: the old synchronous read raced the reveal
  // pipeline's republish after the synthetic scroll (flaky under load).
  // Polled now; the protective intent is unchanged — once revealed, the
  // footer surface stays transparent so the ending canvas shows through.
  await expect.poll(() => page.locator(".site-footer").evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    revealed: element.getAttribute("data-revealed"),
  }))).toEqual({ background: "rgba(0, 0, 0, 0)", revealed: "true" });
});
test("ending status paints both visible labels", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);

  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "wolf", {
    timeout: 7_000,
  });
  await expect(page.locator("html")).toHaveAttribute("data-ending-applied", "true", {
    timeout: 5_000,
  });
  await expect.poll(() => page.locator(".ending-diff__status > span:first-child")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBe(0);
  await expect.poll(() => page.locator(".ending-diff__status > span:last-child")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBe(1);
  await expect(page.locator(".ending-diff__status > span:last-child"))
    .toHaveText("patch applied cleanly");
});
