import { expect, test } from "@playwright/test";
import { centerProjectBeat } from "../helpers/experience";
import { freezeMotion, openGlyphContourDiagnostics, scrollJourneyTo } from "../helpers/glyph-contour";

test("shared work-stage resolver centers diffgazer before journey probes", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await openGlyphContourDiagnostics(page);
  await centerProjectBeat(page, "diffgazer");
  await expect.poll(() => page.locator('[data-case-trigger="diffgazer"]').evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
    return hit === element || element.contains(hit);
  })).toBe(true);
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
    await openGlyphContourDiagnostics(page);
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

      // One full readback per settled sample: the band count is the same frame's
      // status-column subregion, so the two counts describe one capture.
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
      return {
        width: innerWidth,
        band: { x, y, w, h },
        bandPixels,
        bandInkPixels,
        bandInkRatio: bandInkPixels / bandPixels,
        organismInkPixels,
      };
    });

    sweep.push(metrics);
    // Both counts come from one capture: the band ink is a subregion of the
    // organism ink, so it can never exceed it.
    expect(metrics.bandInkPixels, JSON.stringify(metrics)).toBeLessThanOrEqual(
      metrics.organismInkPixels,
    );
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
