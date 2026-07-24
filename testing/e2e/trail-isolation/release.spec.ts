import { expect, test } from "@playwright/test";
import { clickCaseTrigger, pinScrollY } from "../helpers/experience";
import { readCanvasAnalysis } from "./visual-analysis";
import { movePointerAcrossGeometry, waitForExperience } from "./visual-support";

type CanvasAnalysis = Awaited<ReturnType<typeof readCanvasAnalysis>>;

function expectNoChroma(analysis: CanvasAnalysis): void {
  expect(analysis.wholeChroma).toEqual({
    coloredPixels: 0,
    maximumChroma: 0,
  });
}
test("compact viewports hard-bypass the color trail", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await waitForExperience(page);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");

  await movePointerAcrossGeometry(page);
  expectNoChroma(await readCanvasAnalysis(page));

  const scrollTarget = await page.evaluate(() =>
    Math.min(document.documentElement.scrollHeight - innerHeight, scrollY + 320));
  await pinScrollY(page, scrollTarget);
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  expectNoChroma(await readCanvasAnalysis(page));
});

test("wide coarse profile still renders trail pixels", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1_024, height: 900 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await waitForExperience(page);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");

  await movePointerAcrossGeometry(page);
  const analysis = await readCanvasAnalysis(page);
  expect(analysis.geometryMonochrome.coveredPixels).toBeGreaterThan(10_000);
  expectNoChroma(analysis);
  await context.close();
});

test("opening a case releases live trail chroma", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1_440, height: 900 });
  await waitForExperience(page, true);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "interactive");

  await movePointerAcrossGeometry(page);
  const active = await readCanvasAnalysis(page);
  expect(active.geometryChroma.coloredPixels).toBeGreaterThan(1_000);

  await clickCaseTrigger(page, "diffgazer");
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  await expect(page.locator("#case-view")).toBeVisible();
  expectNoChroma(await readCanvasAnalysis(page));
});

test("returning interactive restarts trail pixels", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1_440, height: 900 });
  await waitForExperience(page, true);
  await clickCaseTrigger(page, "diffgazer");
  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");

  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "interactive");

  await movePointerAcrossGeometry(page);
  const restarted = await readCanvasAnalysis(page);
  expect(restarted.geometryChroma.coloredPixels).toBeGreaterThan(1_000);
});

test("an open index parks the trail direct and pointer movement schedules no mask work", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await waitForExperience(page, true);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "interactive");

  await page.locator("#site-index > summary").click();
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  const before = await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    return api.getGlyphContourDiagnostics();
  });
  expect(before.enabled).toBe(false);

  await movePointerAcrossGeometry(page);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  const after = await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    return api.getGlyphContourDiagnostics();
  });
  expect(after.enabled).toBe(false);
  expect(after.maskRenderCount).toBe(before.maskRenderCount);
});

test.describe("reduced motion", () => {
  test("hard-bypasses the color trail", async ({ page }) => {
    await page.setViewportSize({ width: 1_440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await waitForExperience(page);
    await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");

    await movePointerAcrossGeometry(page);
    expectNoChroma(await readCanvasAnalysis(page));
  });
});
