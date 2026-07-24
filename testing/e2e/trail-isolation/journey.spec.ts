import { expect, test } from "@playwright/test";
import { clickCaseTrigger, waitForExperience } from "../helpers/experience";

test("shared work-stage resolver opens diffgazer without trail bleed", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await clickCaseTrigger(page, "diffgazer");
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
});
