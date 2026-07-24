import type { Page } from "@playwright/test";

type CanvasInkStats = {
  readonly cssWidth: number;
  readonly litCount: number;
  readonly centroidXCss: number;
  readonly centroidYCss: number;
  readonly columnSpanCss: number;
  readonly topCss: number;
};

export async function readCanvasInkStats(
  page: Page,
  mode: "lit" | "ink",
): Promise<CanvasInkStats> {
  return page.evaluate((inkMode) => new Promise((resolve, reject) => {
    dispatchEvent(new Event("scroll"));
    requestAnimationFrame(() => {
      const canvas = document.querySelector("#experience-canvas");
      if (!(canvas instanceof HTMLCanvasElement)) {
        reject(new Error("The experience canvas is missing."));
        return;
      }
      const context = canvas.getContext("webgl2");
      if (context === null) {
        reject(new Error("WebGL2 is unavailable."));
        return;
      }
      const width = context.drawingBufferWidth;
      const height = context.drawingBufferHeight;
      const pixels = new Uint8Array(width * height * 4);
      context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels);
      let litCount = 0;
      let weightedX = 0;
      let weightedY = 0;
      let minX = width;
      let maxX = -1;
      let maxY = -1;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        if (pixels[offset + 3] <= 12) continue;
        const luminance = pixels[offset] * 0.2126
          + pixels[offset + 1] * 0.7152
          + pixels[offset + 2] * 0.0722;
        if (inkMode === "lit" && luminance <= 25) continue;
        const pixelIndex = offset / 4;
        const x = pixelIndex % width;
        const y = Math.floor(pixelIndex / width);
        litCount += 1;
        weightedX += x;
        weightedY += y;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
      const scaleX = innerWidth / width;
      const scaleY = innerHeight / height;
      resolve({
        cssWidth: innerWidth,
        litCount,
        centroidXCss: litCount > 0 ? (weightedX / litCount) * scaleX : innerWidth / 2,
        centroidYCss: litCount > 0
          ? (height - weightedY / litCount) * scaleY
          : innerHeight / 2,
        columnSpanCss: litCount > 0 ? (maxX - minX + 1) * scaleX : 0,
        topCss: litCount > 0 ? (height - maxY) * scaleY : innerHeight,
      });
    });
  }), mode);
}
