import { expect, test } from "@playwright/test";
import { pinScrollY } from "../helpers/experience";
import { openGlyphContourDiagnostics } from "../helpers/glyph-contour";

test("footer canvas stays visible behind text", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await openGlyphContourDiagnostics(page);
  const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await pinScrollY(page, end);
  await expect.poll(() => page.locator(".site-footer").evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    revealed: element.getAttribute("data-revealed"),
  }))).toEqual({ background: "rgba(0, 0, 0, 0)", revealed: "true" });
});
