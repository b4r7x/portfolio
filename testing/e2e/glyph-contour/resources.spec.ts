import { mkdir, writeFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { GlyphContourDiagnostics } from "../../../src/shared/portfolio-diagnostics";
import { clickCaseTrigger, waitForExperience } from "../helpers/experience";
import {
  freezeMotion,
  openGlyphContourDiagnostics,
  requestDiagnosticFrame,
  scrollJourneyTo,
} from "../helpers/glyph-contour";

async function getDiagnostics(page: Page): Promise<GlyphContourDiagnostics> {
  return page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    return api.getGlyphContourDiagnostics();
  });
}

test.beforeAll(async () => {
  await mkdir("artifacts/phase-b", { recursive: true });
});

test("keeps one mask target stable for 240 fixed-size frames and releases it in direct mode", async ({
  page,
}) => {
  test.setTimeout(90_000);
  // Must stay interactive to allocate a mask target: the trail-mode gate moved
  // to 832 on 2026-07-14, so this fixed-size interactive viewport (was 700) and
  // its resize below (was 720) both sit above the new boundary.
  await page.setViewportSize({ width: 880, height: 450 });
  await openGlyphContourDiagnostics(page);
  await freezeMotion(page);

  await page.evaluate(async () => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    for (let index = 0; index < 5; index += 1) {
      api.requestFrame();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
  });
  const before = await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    return {
      contour: api.getGlyphContourDiagnostics(),
      rendererTextures: api.getRendererTextureCount(),
    };
  });

  await page.evaluate(async () => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    for (let index = 0; index < 240; index += 1) {
      api.requestFrame();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
  });
  const after = await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    return {
      contour: api.getGlyphContourDiagnostics(),
      rendererTextures: api.getRendererTextureCount(),
    };
  });

  expect(after.contour.allocationCount).toBe(before.contour.allocationCount);
  expect(after.contour.resizeCount).toBe(before.contour.resizeCount);
  expect(after.contour.targetId).toBe(before.contour.targetId);
  expect(after.contour.targetWidth).toBe(before.contour.targetWidth);
  expect(after.contour.targetHeight).toBe(before.contour.targetHeight);
  // Identical frozen frames reuse the cached mask: the stable target must not
  // be re-rendered (or reallocated) by frames whose copy inputs are unchanged.
  expect(after.contour.maskRenderCount).toBe(before.contour.maskRenderCount);
  expect(after.rendererTextures).toBe(before.rendererTextures);

  await page.setViewportSize({ width: 900, height: 450 });
  await requestDiagnosticFrame(page);
  const resized = await getDiagnostics(page);
  expect(resized.resizeCount).toBe(before.contour.resizeCount + 1);
  expect(resized.targetId).toBe(before.contour.targetId);
  expect(resized.targetWidth).toBe(900);
  expect(resized.targetHeight).toBe(450);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  const direct = await getDiagnostics(page);
  expect(direct).toMatchObject({
    enabled: false,
    resourcesAllocated: false,
    targetWidth: 0,
    targetHeight: 0,
    targetId: 0,
  });
  await writeFile(
    "artifacts/phase-b/resource-metrics.json",
    `${JSON.stringify({ before, after, resized, direct }, null, 2)}\n`,
  );
});

test("a directly loaded case starts direct and never allocates the interactive mask", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer&diagnostics=glyph-contour");
  await waitForExperience(page);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  await expect(page.locator("#case-view")).toBeVisible();
  expect(await getDiagnostics(page)).toMatchObject({
    enabled: false,
    resourcesAllocated: false,
    allocationCount: 0,
    targetId: 0,
  });
});

test("mobile, coarse, reduced-motion, and case modes hold no full mask target", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mobilePage = await mobileContext.newPage();
  await openGlyphContourDiagnostics(mobilePage);
  expect(await getDiagnostics(mobilePage)).toMatchObject({
    enabled: false,
    resourcesAllocated: false,
    allocationCount: 0,
    targetId: 0,
  });
  await scrollJourneyTo(mobilePage, "#about");
  await freezeMotion(mobilePage);
  await requestDiagnosticFrame(mobilePage);
  await mobilePage.screenshot({
    path: "artifacts/phase-b/mobile-direct-bypass.png",
    scale: "css",
  });
  await mobileContext.close();

  const coarseContext = await browser.newContext({
    viewport: { width: 800, height: 900 },
    hasTouch: true,
    isMobile: true,
  });
  const coarsePage = await coarseContext.newPage();
  await openGlyphContourDiagnostics(coarsePage);
  expect(await getDiagnostics(coarsePage)).toMatchObject({
    enabled: false,
    resourcesAllocated: false,
    allocationCount: 0,
    targetId: 0,
  });
  await coarseContext.close();

  const reducedContext = await browser.newContext({ viewport: { width: 1_440, height: 900 } });
  const reducedPage = await reducedContext.newPage();
  await reducedPage.emulateMedia({ reducedMotion: "reduce" });
  await openGlyphContourDiagnostics(reducedPage);
  expect(await getDiagnostics(reducedPage)).toMatchObject({
    enabled: false,
    resourcesAllocated: false,
    allocationCount: 0,
    targetId: 0,
  });
  await reducedContext.close();

  const caseContext = await browser.newContext({ viewport: { width: 1_440, height: 900 } });
  const casePage = await caseContext.newPage();
  await openGlyphContourDiagnostics(casePage);
  expect((await getDiagnostics(casePage)).resourcesAllocated).toBe(true);
  await clickCaseTrigger(casePage, "diffgazer");
  await expect(casePage.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  expect(await getDiagnostics(casePage)).toMatchObject({
    enabled: false,
    resourcesAllocated: false,
    targetId: 0,
  });
  await casePage.screenshot({ path: "artifacts/phase-b/case-direct-bypass.png", scale: "css" });
  await caseContext.close();
});
