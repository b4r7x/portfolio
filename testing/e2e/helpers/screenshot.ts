import type { Page } from "@playwright/test";

type ScreenshotClip = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

type ScreenshotPixels = {
  readonly width: number;
  readonly height: number;
  /** Row-major RGBA, four bytes per CSS pixel. */
  readonly rgba: Uint8ClampedArray;
};

/**
 * The composited frame as pixels: what the visitor is looking at, in the CSS
 * pixel space the DOM measures in — `page.screenshot({ scale: "css" })` shares
 * a coordinate space with `getBoundingClientRect`, so a clip taken from a box
 * needs no rescaling and pixel offsets index straight back to CSS positions.
 * Playwright hands back a PNG and Node has no decoder of its own, so the bytes
 * round-trip through the page's canvas.
 */
export async function readScreenshotPixels(page: Page, clip?: ScreenshotClip): Promise<ScreenshotPixels> {
  return decodeScreenshot(page, await page.screenshot({ clip, scale: "css" }));
}

/** Decode a PNG the caller already captured, through the page's canvas. */
export async function decodeScreenshot(page: Page, png: Buffer): Promise<ScreenshotPixels> {
  return page.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context === null) throw new Error("Screenshot canvas is unavailable.");
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    return {
      width: canvas.width,
      height: canvas.height,
      rgba: context.getImageData(0, 0, canvas.width, canvas.height).data,
    };
  }, png.toString("base64"));
}

/** Rec. 709 luminance of the pixel whose red byte sits at `offset`. */
export function luminanceAt(rgba: Uint8ClampedArray, offset: number): number {
  return rgba[offset] * 0.2126 + rgba[offset + 1] * 0.7152 + rgba[offset + 2] * 0.0722;
}
