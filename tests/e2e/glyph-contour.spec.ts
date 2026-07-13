import { mkdir, writeFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

type GlyphContourDiagnostics = {
  readonly enabled: boolean;
  readonly resourcesAllocated: boolean;
  readonly targetWidth: number;
  readonly targetHeight: number;
  readonly allocationCount: number;
  readonly resizeCount: number;
  readonly maskRenderCount: number;
  readonly targetId: number;
  readonly strength: number;
};

type GlyphContourDebugMode = "composite" | "bypass" | "mask" | "contour";

declare global {
  interface Window {
    __portfolioDiagnostics?: {
      freezeMotion(value: boolean): void;
      setThemePreview(tone: "dark" | "paper" | null): void;
      setGlyphContourDebugMode(mode: GlyphContourDebugMode): void;
      getGlyphContourDiagnostics(): GlyphContourDiagnostics;
      readGlyphMaskDiagnostics(): { readonly maximumAlpha: number; readonly coveredPixels: number };
      getPixelTrailDiagnostics(): {
        readonly energy: number;
        readonly pointerEnabled: boolean;
        readonly simulationReady: boolean;
        readonly displacementPassEnabled: boolean;
      };
      getRendererTextureCount(): number;
      probeGlyphRendererStateRestoration(): boolean;
      requestFrame(): void;
    };
  }
}

async function waitForExperience(page: Page): Promise<void> {
  await page.goto("/?diagnostics=glyph-contour");
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
  ).toBe("true");
}

async function requestDiagnosticFrame(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) {
      reject(new Error("Glyph contour diagnostics are unavailable."));
      return;
    }
    api.requestFrame();
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
}

async function setDebugMode(page: Page, mode: GlyphContourDebugMode): Promise<void> {
  await page.evaluate((nextMode) => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    api.setGlyphContourDebugMode(nextMode);
  }, mode);
  await requestDiagnosticFrame(page);
}

async function freezeMotion(page: Page): Promise<void> {
  await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    api.freezeMotion(true);
  });
  await requestDiagnosticFrame(page);
}

async function scrollJourneyTo(page: Page, selector: string): Promise<void> {
  await page.locator(selector).evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Journey target is unavailable.");
    const maximum = document.documentElement.scrollHeight - innerHeight;
    const bounds = element.getBoundingClientRect();
    const center = scrollY + bounds.top + bounds.height / 2 - innerHeight / 2;
    const previousScrollBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "auto";
    scrollTo(0, Math.max(0, Math.min(maximum, center)));
    dispatchEvent(new Event("scroll"));
    document.documentElement.style.scrollBehavior = previousScrollBehavior;
  });
  await requestDiagnosticFrame(page);
}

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

test("mirrors profile and project facts into the glyph mask", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await waitForExperience(page);

  for (const selector of [
    ".profile-facts dt",
    ".profile-facts dd",
    ".project__preview-facts dt",
    ".project__preview-facts dd",
  ]) {
    const elements = page.locator(selector);
    const count = await elements.count();
    expect(count, `${selector} needs semantic source elements`).toBeGreaterThan(0);
    await expect(page.locator(`${selector}[data-webgl-copy]`)).toHaveCount(count);
  }

  await scrollJourneyTo(page, '[data-project="diffgazer"]');
  await freezeMotion(page);
  await page.screenshot({ path: "artifacts/phase-b/project-facts.png", scale: "css" });
});

test("keeps the semantic copy visible as a white difference layer", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await waitForExperience(page);
  const copy = page.locator('[data-project="diffgazer"] h3[data-webgl-copy]');
  const blendGroup = page.locator('[data-project="diffgazer"] [data-journey-copy]');

  await expect(copy).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(copy).toHaveCSS("-webkit-text-fill-color", "rgb(255, 255, 255)");
  await expect(blendGroup).toHaveCSS("mix-blend-mode", "difference");
});

test("removes preview and case fact dividers without removing facts", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await waitForExperience(page);
  const previewRows = page.locator('[data-project="diffgazer"] .project__preview-facts > div');
  await expect(previewRows).toHaveCount(3);
  for (const row of await previewRows.all()) await expect(row).toHaveCSS("border-top-width", "0px");

  await page.goto("/?project=diffgazer&diagnostics=glyph-contour");
  await expect(page.locator("#case-view")).toBeVisible();
  const caseRows = page.locator("#case-facts .case-view__fact");
  await expect(caseRows).toHaveCount(3);
  await expect(page.locator(".case-view__heading")).toHaveCSS("mix-blend-mode", "difference");
  await expect(page.locator("main [data-journey-copy]").first()).toHaveCSS("visibility", "hidden");
  await expect(page.locator("#case-facts")).toHaveCSS("border-top-width", "0px");
  for (const row of await caseRows.all()) await expect(row).toHaveCSS("border-bottom-width", "0px");
});

test("exposes contour diagnostics only through the explicit query mode", async ({ page }) => {
  await waitForExperience(page);
  const diagnostics = await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    api.freezeMotion(true);
    api.requestFrame();
    return api.getGlyphContourDiagnostics();
  });

  expect(diagnostics).toMatchObject({
    enabled: true,
    resourcesAllocated: true,
  });
  expect(await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    return api.probeGlyphRendererStateRestoration();
  })).toBe(true);

  await page.goto("/");
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
  ).toBe("true");
  expect(await page.evaluate(() => window.__portfolioDiagnostics)).toBeUndefined();
});

test("changes geometry only inside the outer glyph contour", async ({ browser }, testInfo) => {
  const context = await browser.newContext({
    viewport: { width: 1_440, height: 900 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await waitForExperience(page);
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

test("boosts contour strength on paper", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await waitForExperience(page);
  await freezeMotion(page);
  const dark = await getDiagnostics(page);

  await scrollJourneyTo(page, "#about");
  await freezeMotion(page);
  const paper = await getDiagnostics(page);

  // Paper strength factor raised from 0.88 to 1.45 so the prism clearly
  // reads on the paper theme (user direction 2026-07-13).
  expect(dark.strength).toBeCloseTo(0.18, 8);
  expect(paper.strength).toBeCloseTo(0.261, 8);
  expect(paper.strength / dark.strength).toBeCloseTo(1.45, 8);
});

test("keeps the pointer simulation active alongside the contour pass", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await waitForExperience(page);
  await page.mouse.move(420, 240);
  await page.mouse.move(820, 520, { steps: 4 });
  const diagnostics = await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    return api.getPixelTrailDiagnostics();
  });

  expect(diagnostics, JSON.stringify(diagnostics)).toMatchObject({
    pointerEnabled: true,
    simulationReady: true,
    displacementPassEnabled: true,
  });
  expect(diagnostics.energy).toBeGreaterThan(0.1);
});

test("keeps one mask target stable for 240 fixed-size frames and releases it in direct mode", async ({
  page,
}) => {
  test.setTimeout(90_000);
  // Must stay interactive to allocate a mask target: the trail-mode gate moved
  // to 832 on 2026-07-14, so this fixed-size interactive viewport (was 700) and
  // its resize below (was 720) both sit above the new boundary.
  await page.setViewportSize({ width: 880, height: 450 });
  await waitForExperience(page);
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
  expect(after.contour.maskRenderCount - before.contour.maskRenderCount).toBeGreaterThanOrEqual(240);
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

test("mobile, coarse, reduced-motion, and case modes hold no full mask target", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mobilePage = await mobileContext.newPage();
  await waitForExperience(mobilePage);
  expect(await getDiagnostics(mobilePage)).toMatchObject({
    enabled: false,
    resourcesAllocated: false,
    allocationCount: 0,
    targetId: 0,
  });
  await scrollJourneyTo(mobilePage, "#about");
  await freezeMotion(mobilePage);
  await mobilePage.waitForTimeout(100);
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
  await waitForExperience(coarsePage);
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
  await waitForExperience(reducedPage);
  expect(await getDiagnostics(reducedPage)).toMatchObject({
    enabled: false,
    resourcesAllocated: false,
    allocationCount: 0,
    targetId: 0,
  });
  await reducedContext.close();

  const caseContext = await browser.newContext({ viewport: { width: 1_440, height: 900 } });
  const casePage = await caseContext.newPage();
  await waitForExperience(casePage);
  expect((await getDiagnostics(casePage)).resourcesAllocated).toBe(true);
  await casePage.locator('[data-project="diffgazer"]').scrollIntoViewIfNeeded();
  await casePage.locator('[data-case-trigger="diffgazer"]').click();
  await expect(casePage.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  expect(await getDiagnostics(casePage)).toMatchObject({
    enabled: false,
    resourcesAllocated: false,
    targetId: 0,
  });
  await casePage.screenshot({ path: "artifacts/phase-b/case-direct-bypass.png", scale: "css" });
  await caseContext.close();
});
