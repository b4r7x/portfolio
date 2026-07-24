import { type Page } from "@playwright/test";
import { waitForExperience as waitForReadyExperience } from "../helpers/experience";

type ChromaStats = {
  readonly coloredPixels: number;
  readonly maximumChroma: number;
};
export async function waitForExperience(page: Page, glyphDiagnostics = false): Promise<void> {
  await page.goto(glyphDiagnostics ? "/?diagnostics=glyph-contour" : "/");
  await waitForReadyExperience(page);
}

// Captures the glyph-contour support mask and measures composite chroma outside
// it in a single page evaluation, so the per-pixel exclusion mask stays a
// browser-local typed array instead of round-tripping one number per opaque
// pixel across the CDP boundary.
export async function readChromaOutsideGlyphContour(page: Page): Promise<ChromaStats> {
  return page.evaluate(() => new Promise<ChromaStats>((resolve, reject) => {
    const api = window.__portfolioDiagnostics;
    const canvas = document.querySelector("#experience-canvas");
    if (api === undefined || !(canvas instanceof HTMLCanvasElement)) {
      reject(new Error("Glyph contour diagnostics or canvas are unavailable."));
      return;
    }
    const context = canvas.getContext("webgl2");
    if (context === null) {
      reject(new Error("WebGL2 is unavailable."));
      return;
    }
    api.setGlyphContourDebugMode("contour");
    api.requestFrame();
    requestAnimationFrame(() => {
      const width = context.drawingBufferWidth;
      const height = context.drawingBufferHeight;
      const contour = new Uint8Array(width * height * 4);
      context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, contour);
      const excluded = new Uint8Array(width * height);
      for (let screenY = 0; screenY < height; screenY += 1) {
        for (let x = 0; x < width; x += 1) {
          const offset = ((height - 1 - screenY) * width + x) * 4;
          if (contour[offset + 3] > 127) excluded[screenY * width + x] = 1;
        }
      }
      api.setGlyphContourDebugMode("composite");
      api.requestFrame();
      dispatchEvent(new Event("scroll"));
      requestAnimationFrame(() => {
        if (context.drawingBufferWidth !== width || context.drawingBufferHeight !== height) {
          reject(new Error("The canvas changed size while excluding contour support."));
          return;
        }
        const pixels = new Uint8Array(width * height * 4);
        context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels);
        let coloredPixels = 0;
        let maximumChroma = 0;
        for (let screenY = 0; screenY < height; screenY += 1) {
          for (let x = 0; x < width; x += 1) {
            if (excluded[screenY * width + x] === 1) continue;
            const offset = ((height - 1 - screenY) * width + x) * 4;
            if (pixels[offset + 3] <= 8) continue;
            const chroma = Math.max(
              pixels[offset],
              pixels[offset + 1],
              pixels[offset + 2],
            ) - Math.min(
              pixels[offset],
              pixels[offset + 1],
              pixels[offset + 2],
            );
            if (chroma > 3) coloredPixels += 1;
            maximumChroma = Math.max(maximumChroma, chroma);
          }
        }
        resolve({ coloredPixels, maximumChroma });
      });
    });
  }));
}

export async function movePointerAcrossGeometry(page: Page, steps = 30): Promise<void> {
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error("The viewport is unavailable.");
  for (let index = 0; index <= steps; index += 1) {
    const progress = index / steps;
    await page.mouse.move(
      viewport.width * (0.28 + progress * 0.45),
      viewport.height * (0.2 + progress * 0.29)
        + Math.sin(progress * Math.PI * 2) * viewport.height * 0.04,
    );
    await page.evaluate(() => new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    }));
  }
}

export async function refreshCanvas(page: Page): Promise<void> {
  await page.evaluate(() => dispatchEvent(new Event("scroll")));
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
}
