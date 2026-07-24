import { expect, test } from "@playwright/test";
import { waitForWebGLCopy } from "../helpers/experience";
import {
  expectQuietRestingChroma,
  expectVisiblePrismAtCssScale,
  readCanvasAnalysis,
  relativeDifference,
  spatialRedistribution,
} from "./visual-analysis";
import {
  movePointerAcrossGeometry,
  readChromaOutsideGlyphContour,
  refreshCanvas,
  waitForExperience,
} from "./visual-support";

test("desktop applies Codrops-style grid displacement while keeping copy sharp and the silhouette bounded", async ({
  browser,
}, testInfo) => {
  testInfo.setTimeout(45_000);
  const restScreenshot = testInfo.outputPath("desktop-glass-rest.png");
  const activeScreenshot = testInfo.outputPath("desktop-glass-active.png");
  const activeCrop = testInfo.outputPath("desktop-glass-active-crop.png");
  const context = await browser.newContext({
    viewport: { width: 1_440, height: 900 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await waitForExperience(page, true);
  await waitForWebGLCopy(page);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "interactive");

  await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Portfolio diagnostics are unavailable.");
    api.freezeMotion(true);
  });

  await refreshCanvas(page);
  const resting = await readCanvasAnalysis(page);
  await page.screenshot({ path: restScreenshot, scale: "css" });
  // The hero copy is dark ink on the paper panel (excluded from the webgl-copy
  // difference scheme); the white/difference contract holds for every other
  // journey copy.
  const heroTitle = page.locator("[data-hero-copy] h1");
  await expect(heroTitle).toHaveCSS("color", "rgb(35, 35, 35)");
  const semanticTitle = page.locator("[data-journey-copy]:not([data-hero-copy]) h2").first();
  const blendGroup = page.locator("[data-journey-copy]:not([data-hero-copy])").first();
  await expect(semanticTitle).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(semanticTitle).toHaveCSS("text-shadow", "none");
  await expect(semanticTitle).toHaveCSS("filter", "none");
  await expect(blendGroup).toHaveCSS("mix-blend-mode", "difference");
  expectQuietRestingChroma(await readChromaOutsideGlyphContour(page));

  await movePointerAcrossGeometry(page);
  const active = await readCanvasAnalysis(page);
  await page.screenshot({ path: activeScreenshot, scale: "css" });
  await page.screenshot({
    path: activeCrop,
    clip: { x: 280, y: 90, width: 900, height: 520 },
  });
  await testInfo.attach("resting canvas", { path: restScreenshot, contentType: "image/png" });
  await testInfo.attach("active canvas", { path: activeScreenshot, contentType: "image/png" });
  await testInfo.attach("active canvas crop", { path: activeCrop, contentType: "image/png" });

  const spatial = spatialRedistribution(
    resting.geometryAlphaBins,
    active.geometryAlphaBins,
  );
  expect(spatial.relativeMovedMass).toBeGreaterThan(0.12);
  expect(spatial.changedBins).toBeGreaterThan(80);
  expect(spatial.gainedBins).toBeGreaterThan(30);
  expect(spatial.lostBins).toBeGreaterThan(30);
  expect(active.geometryChroma.coloredPixels).toBeGreaterThan(1_000);
  expect(active.geometryChroma.maximumChroma).toBeGreaterThan(20);
  expectVisiblePrismAtCssScale(active.geometryResolvedChroma);
  expect(active.rgbaContract).toEqual({
    overflowPixels: 0,
    maximumOverflow: 0,
  });
  // Ceiling raised 0.5 -> 0.6 with the deliberate pointer-prism visibility
  // boost (user direction 2026-07-13): the sweep may tint over half the
  // silhouette at its peak, but must never read as a full wash.
  expect(
    active.geometryChroma.coloredPixels / active.geometryOpaquePixels,
  ).toBeLessThan(0.6);
  const alphaDrift = relativeDifference(
    resting.geometryMonochrome.alphaMass,
    active.geometryMonochrome.alphaMass,
  );
  const luminanceDrift = relativeDifference(
    resting.geometryMonochrome.luminanceMass,
    active.geometryMonochrome.luminanceMass,
  );
  const coverageDrift = relativeDifference(
    resting.geometryMonochrome.coveredPixels,
    active.geometryMonochrome.coveredPixels,
  );
  await testInfo.attach("pointer prism metrics", {
    body: JSON.stringify({
      resolvedChroma: active.geometryResolvedChroma,
      rgbaContract: active.rgbaContract,
      spatial,
      alphaDrift,
      luminanceDrift,
      coverageDrift,
    }, null, 2),
    contentType: "application/json",
  });
  // Transient bounds raised for the approved blocky cell displacement (user
  // direction 2026-07-13): nearest-grid pixelation duplicates/skips content at
  // cell seams at full energy (~0.13 measured), so mid-sweep mass drift is
  // inherent to the look. The settled assertions below stay strict — decay to
  // rest is the protected invariant.
  expect(alphaDrift).toBeLessThan(0.2);
  // 0.25, not 0.2: the CMY tint is luminance-neutral in hue but the original
  // prismCenter 0.9 cap pulls bright glyph cores down ~10% at full chroma —
  // measured 0.215 on the glyph-quad deer. Original look kept per user
  // direction 2026-07-13; erasure is still caught by the alpha/coverage bounds.
  expect(luminanceDrift).toBeLessThan(0.25);
  expect(coverageDrift).toBeLessThan(0.2);
  await expect(semanticTitle).toHaveCSS("text-shadow", "none");
  await expect(semanticTitle).toHaveCSS("filter", "none");

  const widthRatio = active.geometryBounds.width / resting.geometryBounds.width;
  const heightRatio = active.geometryBounds.height / resting.geometryBounds.height;
  const restingCenterX = (resting.geometryBounds.left + resting.geometryBounds.right) / 2;
  const activeCenterX = (active.geometryBounds.left + active.geometryBounds.right) / 2;
  const restingCenterY = (resting.geometryBounds.top + resting.geometryBounds.bottom) / 2;
  const activeCenterY = (active.geometryBounds.top + active.geometryBounds.bottom) / 2;
  expect(Math.abs(widthRatio - 1)).toBeLessThan(0.18);
  expect(Math.abs(heightRatio - 1)).toBeLessThan(0.18);
  expect(Math.abs(activeCenterX - restingCenterX)).toBeLessThan(75);
  expect(Math.abs(activeCenterY - restingCenterY)).toBeLessThan(75);

  await expect.poll(() => page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Portfolio diagnostics are unavailable.");
    return api.getPixelTrailDiagnostics().energy === 0;
  }), { timeout: 5_000 }).toBe(true);
  await refreshCanvas(page);
  const settled = await readCanvasAnalysis(page);
  expect(settled.geometryChroma.coloredPixels).toBeLessThan(250);
  expectQuietRestingChroma(await readChromaOutsideGlyphContour(page));
  expect(
    Math.abs(settled.geometryBounds.width / resting.geometryBounds.width - 1),
  ).toBeLessThan(0.03);
  expect(
    Math.abs(settled.geometryBounds.height / resting.geometryBounds.height - 1),
  ).toBeLessThan(0.03);

  await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Portfolio diagnostics are unavailable.");
    api.freezeMotion(false);
  });
  await context.close();
});
