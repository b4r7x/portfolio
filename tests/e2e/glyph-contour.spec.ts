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
      readOrganismPose(): {
        readonly statePosition: number;
        readonly x: number;
        readonly y: number;
        readonly scale: number;
        readonly cameraZ: number;
        readonly cameraFov: number;
      };
    };
  }
}

async function waitForExperience(page: Page): Promise<void> {
  await page.goto("/?diagnostics=glyph-contour");
  // 2026-07-16: explicit 15s like case-studies/regressions/visual — the
  // default 5s poll misses the WebGL boot on a loaded machine (latent flake,
  // not a contract change; the boot itself is still asserted). Same repair as
  // regressions.spec.ts, 2026-07-15.
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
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
    // ONE pinned work stage: the grid-stacked layers span the whole container,
    // so a target's rect no longer localizes the beat — resolve the target to
    // its owning layer (#work-directory sits inside the .work-intro layer,
    // beat 0) and land mid-slice on the container's time axis instead.
    let center: number | null = null;
    const layer = element.closest<HTMLElement>(".work-intro, .project") ?? element;
    const container = layer.closest(".project-index");
    if (container instanceof HTMLElement
      && layer.offsetHeight >= container.offsetHeight - 1) {
      const layers = Array.from(container.querySelectorAll(".work-intro, .project"));
      const beat = layers.indexOf(layer);
      if (beat !== -1) {
        const travel = container.offsetHeight - innerHeight;
        center = scrollY + container.getBoundingClientRect().top
          + (travel / layers.length) * (beat + 0.5);
      }
    }
    if (center === null) {
      const bounds = element.getBoundingClientRect();
      center = scrollY + bounds.top + bounds.height / 2 - innerHeight / 2;
    }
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
    // One stage, two pages: the about title now lives in .profile-statement,
    // so its direct-child mirror must survive the wrapping (the mask would
    // silently lose the about copy otherwise).
    ".profile-statement > h2",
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
  // 2026-07-16 (PATCHBAY PROOF, landing B3): the preview facts became a ruled
  // ledger — each row carries a hairline top rule at the copy measure. This
  // supersedes the borderless-preview contract the 0px assertion encoded.
  for (const row of await previewRows.all()) await expect(row).toHaveCSS("border-top-width", "1px");

  await page.goto("/?project=diffgazer&diagnostics=glyph-contour");
  await expect(page.locator("#case-view")).toBeVisible();
  const caseRows = page.locator("#case-facts .case-view__fact");
  await expect(caseRows).toHaveCount(3);
  // 2026-07-15 (continuity integration): the case title's legibility no longer
  // comes from mix-blend-mode:difference — that reads light-on-paper wherever the
  // drain canvas is still transparent (§6). The controller now drives the title
  // ink from the drain coverage at its (FLIP-moving) centre: dark on paper, white
  // once the drain has passed. At settle the coverage is 1, so it resolves to
  // white on the black case. Assert that resolved colour instead of the blend.
  await expect(page.locator("#case-title")).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(page.locator("main [data-journey-copy]").first()).toHaveCSS("visibility", "hidden");
  // 2026-07-16 (PATCHBAY chassis): the facts are now the hero's spec bar — the
  // dl container carries the single top rule and the cells divide with
  // hairline verticals instead of per-row top borders (contract A4). The facts
  // still render (count 3 above).
  await expect(page.locator("#case-facts")).toHaveCSS("border-top-width", "1px");
  for (const row of await caseRows.all()) await expect(row).toHaveCSS("border-top-width", "0px");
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
  // Same readiness wait as waitForExperience: the default 5s poll flakes on
  // a loaded machine while the plain page warms up (~11s observed).
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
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

// ═══════════════════════════════════════════════════════════════════════════
// 2026-07-16 — rez-W1a, awwwards elevation #1 (work-index statuses vs organism).
// DENSITY CONTRACT, not a visual baseline — a glyph-contour re-baseline (W3)
// must keep this block. The work-state anchor (thread-organism.ts
// REFERENCE_STATES[3], x 0.68 -> 1.45) moves the organism's left extent clear
// of the ledger cap min(36rem, 42vw); same-tone status text under organism ink
// on paper is a release-class failure. Canvas alpha inside the status band IS
// organism ink: the mirrored [data-webgl-copy] text renders only into the
// contour mask target (main.ts renderMask), never the visible drawing buffer.
// Measured at landing (2026-07-16): 0 band ink pixels at 1280/1440/1920 with
// ~111.5k organism pixels on canvas; the 0.001 ratio (~60px) absorbs AA
// jitter while a real fringe crossing lights hundreds of pixels.
// ═══════════════════════════════════════════════════════════════════════════
test("keeps the work-index status band free of organism ink at desktop widths", async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  type BandMetrics = {
    readonly width: number;
    readonly band: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
    readonly bandPixels: number;
    readonly bandInkPixels: number;
    readonly bandInkRatio: number;
    readonly organismInkPixels: number;
  };
  const sweep: BandMetrics[] = [];

  for (const width of [1_280, 1_440, 1_920]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    await waitForExperience(page);
    await scrollJourneyTo(page, "#work-directory");
    await freezeMotion(page);

    const metrics = await page.evaluate(async (): Promise<BandMetrics> => {
      const api = window.__portfolioDiagnostics;
      const canvas = document.querySelector("#experience-canvas");
      if (api === undefined || !(canvas instanceof HTMLCanvasElement)) {
        throw new Error("Contour diagnostics or canvas are unavailable.");
      }
      const gl = canvas.getContext("webgl2");
      if (gl === null) throw new Error("WebGL2 is unavailable.");
      const directory = document.querySelector("#work-directory");
      const statuses = [...document.querySelectorAll(".work-directory__status")];
      if (directory === null || statuses.length === 0) {
        throw new Error("Work directory rows are unavailable.");
      }

      const canvasRect = canvas.getBoundingClientRect();
      const statusRects = statuses.map((status) => status.getBoundingClientRect());
      const directoryRect = directory.getBoundingClientRect();
      // The band: the status column plus an 8px halo, clipped to the canvas.
      const bandLeft = Math.max(canvasRect.left, Math.min(...statusRects.map((rect) => rect.left)) - 8);
      const bandRight = Math.min(canvasRect.right, Math.max(...statusRects.map((rect) => rect.right)) + 8);
      const bandTop = Math.max(canvasRect.top, directoryRect.top);
      const bandBottom = Math.min(canvasRect.bottom, directoryRect.bottom);
      const scale = gl.drawingBufferWidth / canvasRect.width;
      const x = Math.floor((bandLeft - canvasRect.left) * scale);
      const y = Math.floor((canvasRect.bottom - bandBottom) * scale);
      const w = Math.floor((bandRight - bandLeft) * scale);
      const h = Math.floor((bandBottom - bandTop) * scale);
      if (w <= 0 || h <= 0) throw new Error("Status band does not intersect the canvas.");

      const read = async (rx: number, ry: number, rw: number, rh: number): Promise<Uint8Array> => (
        new Promise((resolve) => {
          api.requestFrame();
          requestAnimationFrame(() => {
            const pixels = new Uint8Array(rw * rh * 4);
            gl.readPixels(rx, ry, rw, rh, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            resolve(pixels);
          });
        })
      );

      const band = await read(x, y, w, h);
      const full = await read(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      let bandInkPixels = 0;
      for (let offset = 3; offset < band.length; offset += 4) {
        if (band[offset] > 8) bandInkPixels += 1;
      }
      let organismInkPixels = 0;
      for (let offset = 3; offset < full.length; offset += 4) {
        if (full[offset] > 8) organismInkPixels += 1;
      }
      return {
        width: innerWidth,
        band: { x, y, w, h },
        bandPixels: band.length / 4,
        bandInkPixels,
        bandInkRatio: bandInkPixels / (band.length / 4),
        organismInkPixels,
      };
    });

    sweep.push(metrics);
    // Non-vacuous: the organism must actually be rendering at this state...
    expect(metrics.organismInkPixels, JSON.stringify(metrics)).toBeGreaterThan(10_000);
    // ...while its ink stays out of the status column band.
    expect(metrics.bandInkRatio, JSON.stringify(metrics)).toBeLessThan(0.001);
    await context.close();
  }

  await testInfo.attach("work-index status band density sweep", {
    body: JSON.stringify(sweep, null, 2),
    contentType: "application/json",
  });
});
// ═══════════════════════════ end rez-W1a block ══════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
// 2026-07-16 night — N9 fix pass (profile record vs about/x-ray ribbon).
// DENSITY CONTRACT like the rez-W1a block above, at mobile width. The record
// grew to seven rows (N9) and no longer fits over the ribbon at 390x844, so
// thread-organism's update() rides the ribbon below the record's bottom rule
// while the record is READABLE — "every line readable" (direction doc).
// 2026-07-17 (pinned about beat): the composition pins for the whole hold, so
// the record no longer parks at arbitrary viewport fractions — the sweep now
// samples scroll positions across the inked stretch of the measured pin
// travel, asserting the copy is actually resolved at each (the clamp is
// ink-gated now; an uninked page carries no readability contract). Fourth
// pass (one stage, two pages): the statement and the record hold alternating
// windows of the travel, so each band is sampled inside its own page's hold.
// ═══════════════════════════════════════════════════════════════════════════
test("keeps the profile record rows free of organism ink at mobile width", async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  type RecordMetrics = {
    readonly fraction: number;
    readonly ink: number;
    readonly band: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
    readonly bandPixels: number;
    readonly bandInkPixels: number;
    readonly bandInkRatio: number;
    readonly organismInkPixels: number;
  };
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await waitForExperience(page);
  await freezeMotion(page);

  const sweep: RecordMetrics[] = [];
  // One stage, two pages: the statement page holds ~0.40-0.68 of the pin
  // travel, the record page ~0.74-release — each band is asserted only while
  // its own page is inked, and the ink precondition is the body x page
  // product the clearance actually rides.
  const samples = [
    { fraction: 0.48, page: "statement" },
    { fraction: 0.6, page: "statement" },
    { fraction: 0.81, page: "record" },
    { fraction: 0.85, page: "record" },
    { fraction: 0.89, page: "record" },
    { fraction: 0.93, page: "record" },
  ] as const;
  for (const { fraction, page: pageName } of samples) {
    const metrics = await page.evaluate(async ({ frac, pageName: pageKey }): Promise<RecordMetrics> => {
      const api = window.__portfolioDiagnostics;
      const canvas = document.querySelector("#experience-canvas");
      const bandSource = document.querySelector(
        pageKey === "statement" ? ".profile-statement" : ".profile-facts",
      );
      if (api === undefined || !(canvas instanceof HTMLCanvasElement) || bandSource === null) {
        throw new Error("Diagnostics, canvas, or the page band element are unavailable.");
      }
      const gl = canvas.getContext("webgl2");
      if (gl === null) throw new Error("WebGL2 is unavailable.");

      // The about pin travel, measured like main.ts measureJourney: the copy
      // body is sticky, so the record stands still from pinStart for
      // (section - body) of scroll. frac lands inside the inked hold.
      const section = document.querySelector("#about");
      const body = document.querySelector(".chapter-copy--profile");
      if (!(section instanceof HTMLElement) || !(body instanceof HTMLElement)) {
        throw new Error("About pin geometry is unavailable.");
      }
      const travel = section.offsetHeight - body.offsetHeight;
      const pinStart = scrollY + section.getBoundingClientRect().top
        - (Number.parseFloat(getComputedStyle(body).top) || 0);
      const target = pinStart + travel * frac;
      const previousScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";
      scrollTo(0, Math.max(0, target));
      dispatchEvent(new Event("scroll"));
      document.documentElement.style.scrollBehavior = previousScrollBehavior;
      // Let the damped scroll pose, the copy settle and the record clearance
      // finish (the clamp rides the copy's 150ms print).
      for (let frame = 0; frame < 60; frame += 1) {
        api.requestFrame();
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 220));
      api.requestFrame();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

      const canvasRect = canvas.getBoundingClientRect();
      const bandRect = bandSource.getBoundingClientRect();
      const bandLeft = Math.max(canvasRect.left, bandRect.left - 4);
      const bandRight = Math.min(canvasRect.right, bandRect.right + 4);
      const bandTop = Math.max(canvasRect.top, bandRect.top - 4);
      const bandBottom = Math.min(canvasRect.bottom, bandRect.bottom + 4);
      const scale = gl.drawingBufferWidth / canvasRect.width;
      const x = Math.floor((bandLeft - canvasRect.left) * scale);
      const y = Math.floor((canvasRect.bottom - bandBottom) * scale);
      const w = Math.floor((bandRight - bandLeft) * scale);
      const h = Math.floor((bandBottom - bandTop) * scale);
      if (w <= 0 || h <= 0) throw new Error("Record band does not intersect the canvas.");

      const read = async (rx: number, ry: number, rw: number, rh: number): Promise<Uint8Array> => (
        new Promise((resolve) => {
          api.requestFrame();
          requestAnimationFrame(() => {
            const pixels = new Uint8Array(rw * rh * 4);
            gl.readPixels(rx, ry, rw, rh, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            resolve(pixels);
          });
        })
      );

      const band = await read(x, y, w, h);
      const full = await read(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      let bandInkPixels = 0;
      for (let offset = 3; offset < band.length; offset += 4) {
        if (band[offset] > 8) bandInkPixels += 1;
      }
      let organismInkPixels = 0;
      for (let offset = 3; offset < full.length; offset += 4) {
        if (full[offset] > 8) organismInkPixels += 1;
      }
      const copy = document.querySelector<HTMLElement>(".chapter-copy--profile");
      const pageWrap = document.querySelector<HTMLElement>(
        pageKey === "statement" ? ".profile-statement" : ".profile-record",
      );
      const readInk = (element: HTMLElement | null): number =>
        element === null || element.style.opacity === "" ? 1 : Number(element.style.opacity);
      return {
        fraction: frac,
        ink: readInk(copy) * readInk(pageWrap),
        band: { x, y, w, h },
        bandPixels: band.length / 4,
        bandInkPixels,
        bandInkRatio: bandInkPixels / (band.length / 4),
        organismInkPixels,
      };
    }, { frac: fraction, pageName });
    sweep.push(metrics);
    // Precondition: the sample sits inside the inked hold — an invisible
    // record would make the density assertion vacuous.
    expect(metrics.ink, JSON.stringify(metrics)).toBeGreaterThan(0.9);
    expect(metrics.bandInkRatio, JSON.stringify(metrics)).toBeLessThan(0.001);
  }

  // Non-vacuous: the ribbon must actually render somewhere in the sweep — the
  // clearance rides it below the record, it must not blank it out.
  expect(
    Math.max(...sweep.map((metrics) => metrics.organismInkPixels)),
    JSON.stringify(sweep),
  ).toBeGreaterThan(10_000);
  await testInfo.attach("profile record band density sweep", {
    body: JSON.stringify(sweep, null, 2),
    contentType: "application/json",
  });
  await context.close();
});

// 2026-07-17 — pinned about beat, one stage / two pages (user-directed: the
// deer→organism morph is the payoff and plays on a held stage; the copy
// appears in place as two alternating pages — statement then record). The
// contract, sampled across the measured pin travel at 390x844:
//   - the pin opens copy-free (the morph beat) and the copy resolves to full
//     ink deeper in the hold; effective ink is the body gate times whichever
//     page (statement or record) is currently held;
//   - the organism's settled pose is STILL between consecutive samples —
//     including across the statePosition-1 segment boundary, where the old
//     max(stateTop) clamp reference popped the ribbon ~45px in one frame;
//   - the one sanctioned move is an ink transition (the clamp rides the copy's
//     150ms print settle to re-key onto the active page's bottom), so pairs
//     where any of the three channels changed are exempt from the stillness
//     bound.
test("holds the about morph stage still and resolves its copy in place at mobile width", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await waitForExperience(page);
  await freezeMotion(page);

  const samples = await page.evaluate(async () => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Pose diagnostics are unavailable.");
    const section = document.querySelector("#about");
    const body = document.querySelector(".chapter-copy--profile");
    const statement = document.querySelector<HTMLElement>(".profile-statement");
    const record = document.querySelector<HTMLElement>(".profile-record");
    if (
      !(section instanceof HTMLElement)
      || !(body instanceof HTMLElement)
      || statement === null
      || record === null
    ) {
      throw new Error("About pin geometry is unavailable.");
    }
    // Inline opacity, "" → 1 convention: the driver writes each page's own
    // channel under the body gate (main.ts updateCopy).
    const readInk = (element: HTMLElement): number =>
      element.style.opacity === "" ? 1 : Number(element.style.opacity);
    const travel = section.offsetHeight - body.offsetHeight;
    const pinStart = scrollY + section.getBoundingClientRect().top
      - (Number.parseFloat(getComputedStyle(body).top) || 0);
    document.documentElement.style.scrollBehavior = "auto";
    const out: { sp: number; y: number; body: number; statement: number; record: number }[] = [];
    for (let step = 0; step <= 16; step += 1) {
      scrollTo(0, Math.max(0, pinStart + (travel * step) / 16));
      dispatchEvent(new Event("scroll"));
      api.freezeMotion(true);
      api.requestFrame();
      // Outlast the 150ms copy settle so every sample is a rested frame.
      await new Promise<void>((resolve) => setTimeout(resolve, 230));
      api.requestFrame();
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      const pose = api.readOrganismPose();
      out.push({
        sp: pose.statePosition,
        y: pose.y,
        body: readInk(body),
        statement: readInk(statement),
        record: readInk(record),
      });
    }
    return out;
  });

  const detail = JSON.stringify(samples);
  const effectiveInk = (sample: { body: number; statement: number; record: number }): number =>
    sample.body * Math.max(sample.statement, sample.record);
  // The pin opens as the copy-free morph stage and resolves to full ink on
  // whichever page is held.
  expect(effectiveInk(samples[0]), detail).toBeLessThan(0.05);
  expect(Math.max(...samples.map(effectiveInk)), detail).toBeGreaterThan(0.99);
  let boundaryCovered = false;
  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1];
    const current = samples[index];
    // A constant-ink stretch is one where the body gate AND both page channels
    // rest; a change in any one is the sanctioned re-key move.
    if (
      Math.abs(current.body - previous.body) > 0.01
      || Math.abs(current.statement - previous.statement) > 0.01
      || Math.abs(current.record - previous.record) > 0.01
    ) continue;
    // Copy-free morph beat exempt (2026-07-18, beat-hold dock grammar): with
    // the clamp keyed to the scroll HOLD instead of copy ink, the pose docks
    // on scroll BEFORE the statement inks — so the dock ramps (and the
    // deer→loom morph shrinks the ribbon) across this copy-dark stretch. Both
    // are intended motion while no line is on screen; the stillness contract
    // is for the INKED hold (below) and the statePosition-1 crossing, which
    // sits deep inside the inked statement page.
    if (effectiveInk(previous) < 0.05 && effectiveInk(current) < 0.05) continue;
    const delta = Math.abs(current.y - previous.y);
    expect(delta, `${index}: ${detail}`).toBeLessThan(0.2);
    if (previous.sp < 1 && current.sp >= 1) boundaryCovered = true;
  }
  // Non-vacuous: the sweep must cross the statePosition-1 boundary inside a
  // constant-ink stretch — that crossing is where the old clamp popped.
  expect(boundaryCovered, detail).toBe(true);
  await context.close();
});
// ═══════════════════════════ end N9 record block ════════════════════════════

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
  await scrollJourneyTo(casePage, '[data-project="diffgazer"]');
  await casePage.waitForTimeout(700);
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
