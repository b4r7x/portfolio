import { mkdir, writeFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { GlyphContourDebugMode } from "../../../src/shared/portfolio-diagnostics";
import { waitForWebGLCopy } from "../helpers/experience";
import {
  freezeMotion,
  openGlyphContourDiagnostics,
  requestDiagnosticFrame,
  scrollJourneyTo,
} from "../helpers/glyph-contour";

async function setDebugMode(page: Page, mode: GlyphContourDebugMode): Promise<void> {
  await page.evaluate((nextMode) => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    api.setGlyphContourDebugMode(nextMode);
  }, mode);
  await requestDiagnosticFrame(page);
}

test.beforeAll(async () => {
  await mkdir("artifacts/phase-b", { recursive: true });
});

test("changes geometry only inside the outer glyph contour", async ({ browser }, testInfo) => {
  testInfo.setTimeout(45_000);
  const context = await browser.newContext({
    viewport: { width: 1_440, height: 900 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await openGlyphContourDiagnostics(page);
  await waitForWebGLCopy(page);
  await scrollJourneyTo(page, "#about");
  await freezeMotion(page);

  const metrics = await page.evaluate(async () => {
    const api = window.__portfolioDiagnostics;
    const canvas = document.querySelector("#experience-canvas");
    if (api === undefined || !(canvas instanceof HTMLCanvasElement)) {
      throw new Error("Contour diagnostics or canvas are unavailable.");
    }
    const context = canvas.getContext("webgl2");
    if (context === null) throw new Error("WebGL2 is unavailable.");

    const nextFrame = async (): Promise<void> => new Promise((resolve) => {
      api.requestFrame();
      requestAnimationFrame(() => resolve());
    });
    const capture = async (mode: GlyphContourDebugMode): Promise<Uint8Array> => (
      new Promise((resolve) => {
        api.setGlyphContourDebugMode(mode);
        api.requestFrame();
        requestAnimationFrame(() => {
          const pixels = new Uint8Array(
            context.drawingBufferWidth * context.drawingBufferHeight * 4,
          );
          context.readPixels(
            0,
            0,
            context.drawingBufferWidth,
            context.drawingBufferHeight,
            context.RGBA,
            context.UNSIGNED_BYTE,
            pixels,
          );
          resolve(pixels);
        });
      })
    );

    const bypass = await capture("bypass");
    const composite = await capture("composite");
    const contour = await capture("contour");
    const mask = await capture("mask");
    api.setGlyphContourDebugMode("composite");
    await nextFrame();

    let supportPixels = 0;
    let changedGeometryPixels = 0;
    let outsideRgbaDifferences = 0;
    let alphaDifferences = 0;
    let coverageDifferences = 0;
    let rgbaOverflowPixels = 0;
    let corePixels = 0;
    let coreRgbaDifferences = 0;
    let coreMaximumChroma = 0;
    let maximumCompositeChroma = 0;

    for (let offset = 0; offset < bypass.length; offset += 4) {
      const supported = contour[offset + 3] > 127;
      const rgbaDifferent = bypass[offset] !== composite[offset]
        || bypass[offset + 1] !== composite[offset + 1]
        || bypass[offset + 2] !== composite[offset + 2]
        || bypass[offset + 3] !== composite[offset + 3];
      if (supported) supportPixels += 1;
      if (supported && bypass[offset + 3] > 0 && rgbaDifferent) changedGeometryPixels += 1;
      if (!supported && rgbaDifferent) outsideRgbaDifferences += 1;
      if (bypass[offset + 3] !== composite[offset + 3]) alphaDifferences += 1;
      if ((bypass[offset + 3] > 0) !== (composite[offset + 3] > 0)) {
        coverageDifferences += 1;
      }
      if (Math.max(composite[offset], composite[offset + 1], composite[offset + 2])
        > composite[offset + 3]) {
        rgbaOverflowPixels += 1;
      }

      const compositeChroma = Math.max(
        composite[offset],
        composite[offset + 1],
        composite[offset + 2],
      ) - Math.min(
        composite[offset],
        composite[offset + 1],
        composite[offset + 2],
      );
      maximumCompositeChroma = Math.max(maximumCompositeChroma, compositeChroma);

      if (mask[offset + 3] <= 220) continue;
      corePixels += 1;
      if (rgbaDifferent) coreRgbaDifferences += 1;
      coreMaximumChroma = Math.max(coreMaximumChroma, compositeChroma);
    }

    return {
      width: context.drawingBufferWidth,
      height: context.drawingBufferHeight,
      supportPixels,
      changedGeometryPixels,
      outsideRgbaDifferences,
      alphaDifferences,
      coverageDifferences,
      rgbaOverflowPixels,
      corePixels,
      coreRgbaDifferences,
      coreMaximumChroma,
      maximumCompositeChroma,
      maskTarget: api.readGlyphMaskDiagnostics(),
      pass: api.getGlyphContourDiagnostics(),
    };
  });

  expect(metrics).toMatchObject({
    width: 1_944,
    height: 1_215,
    outsideRgbaDifferences: 0,
    alphaDifferences: 0,
    coverageDifferences: 0,
    rgbaOverflowPixels: 0,
    coreRgbaDifferences: 0,
  });
  expect(metrics.supportPixels, JSON.stringify(metrics)).toBeGreaterThan(2_000);
  expect(metrics.changedGeometryPixels).toBeGreaterThan(20);
  expect(metrics.corePixels).toBeGreaterThan(1_000);
  expect(metrics.coreMaximumChroma).toBeLessThanOrEqual(2);
  expect(metrics.maximumCompositeChroma).toBeGreaterThan(6);
  const serializedMetrics = JSON.stringify(metrics, null, 2);
  await writeFile("artifacts/phase-b/locality-metrics.json", `${serializedMetrics}\n`);
  await testInfo.attach("glyph contour locality metrics", {
    body: serializedMetrics,
    contentType: "application/json",
  });

  await setDebugMode(page, "bypass");
  await page.screenshot({ path: "artifacts/phase-b/about-bypass.png", scale: "css" });
  await setDebugMode(page, "composite");
  await page.screenshot({ path: "artifacts/phase-b/about-paper.png", scale: "css" });
  await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    api.setThemePreview("dark");
  });
  await requestDiagnosticFrame(page);
  await page.screenshot({ path: "artifacts/phase-b/about-dark.png", scale: "css" });
  await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    api.setThemePreview(null);
  });
  await requestDiagnosticFrame(page);
  await setDebugMode(page, "contour");
  await page.screenshot({ path: "artifacts/phase-b/about-contour-support.png", scale: "css" });
  await setDebugMode(page, "mask");
  await page.screenshot({ path: "artifacts/phase-b/about-glyph-mask.png", scale: "css" });
  await setDebugMode(page, "composite");
  await context.close();
});
