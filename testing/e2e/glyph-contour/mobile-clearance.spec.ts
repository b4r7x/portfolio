import { expect, test } from "@playwright/test";
import { freezeMotion, openGlyphContourDiagnostics } from "../helpers/glyph-contour";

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
  await openGlyphContourDiagnostics(page);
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
      window.__interruptPageScroll?.();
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

      // One full readback per settled sample: the band count is the same frame's
      // record subregion, so the two counts describe one capture.
      const bufferWidth = gl.drawingBufferWidth;
      const bufferHeight = gl.drawingBufferHeight;
      const full = await new Promise<Uint8Array>((resolve) => {
        api.requestFrame();
        requestAnimationFrame(() => {
          const pixels = new Uint8Array(bufferWidth * bufferHeight * 4);
          gl.readPixels(0, 0, bufferWidth, bufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          resolve(pixels);
        });
      });
      let bandInkPixels = 0;
      for (let row = y; row < y + h; row += 1) {
        for (let column = x; column < x + w; column += 1) {
          if (full[(row * bufferWidth + column) * 4 + 3] > 8) bandInkPixels += 1;
        }
      }
      let organismInkPixels = 0;
      for (let offset = 3; offset < full.length; offset += 4) {
        if (full[offset] > 8) organismInkPixels += 1;
      }
      const bandPixels = w * h;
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
        bandPixels,
        bandInkPixels,
        bandInkRatio: bandInkPixels / bandPixels,
        organismInkPixels,
      };
    }, { frac: fraction, pageName });
    sweep.push(metrics);
    // Both counts come from one capture: the band ink is a subregion of the
    // organism ink, so it can never exceed it.
    expect(metrics.bandInkPixels, JSON.stringify(metrics)).toBeLessThanOrEqual(
      metrics.organismInkPixels,
    );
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
