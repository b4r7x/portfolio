import { expect, test, type Page } from "@playwright/test";
import { readCanvasInkStats } from "./canvas-ink";
import {
  centerProjectBeat,
  waitForExperience,
} from "../helpers/experience";

// Each project section reserves a stage band below its copy in reading order;
// the journey machine fills that band centered with zero overlap. Its motion
// clock runs on touch and freezes under reduced motion while the band pose holds.

async function readCanvasSignature(page: Page): Promise<number> {
  return page.evaluate(() => new Promise((resolve, reject) => {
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
      let signature = 0;
      for (let offset = 3; offset < pixels.length; offset += 613 * 4) {
        signature = (signature + pixels[offset] * (offset % 8191)) % 2_147_483_647;
      }
      resolve(signature);
    });
  }));
}

type BandRects = {
  readonly copyBottom: number;
  readonly stage: { x: number; y: number; width: number; height: number };
};

async function readBandRects(page: Page, slug: string): Promise<BandRects> {
  return page.evaluate((value) => {
    const article = document.getElementById(`project-${value}`);
    const actions = article?.querySelector(".project__actions");
    const stage = article?.querySelector(".project__stage");
    if (!(actions instanceof HTMLElement) || !(stage instanceof HTMLElement)) {
      throw new Error(`Missing band markup: project-${value}`);
    }
    const stageRect = stage.getBoundingClientRect();
    return {
      copyBottom: actions.getBoundingClientRect().bottom,
      stage: {
        x: stageRect.x,
        y: stageRect.y,
        width: stageRect.width,
        height: stageRect.height,
      },
    };
  }, slug);
}

test.describe("mobile journey machine bands", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("mobile settles on observable geometry", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    await centerProjectBeat(page, "tiny-spec");
    const geometry = await page.evaluate(() => {
      const article = document.getElementById("project-tiny-spec");
      const body = article?.querySelector(".project__body");
      const stage = article?.querySelector(".project__stage");
      if (!(body instanceof HTMLElement) || !(stage instanceof HTMLElement)) {
        throw new Error("Missing beat markup");
      }
      return {
        copyOpacity: Number(getComputedStyle(body).opacity),
        bodyTop: body.getBoundingClientRect().top,
        bandY: stage.getBoundingClientRect().y,
      };
    });
    expect(geometry.copyOpacity).toBeGreaterThan(0.9);
    const rects = await readBandRects(page, "tiny-spec");
    const stats = await readCanvasInkStats(page, "lit");
    expect(stats.litCount).toBeGreaterThan(500);
    expect(stats.topCss).toBeGreaterThan(rects.copyBottom - 4);
    expect(stats.centroidYCss).toBeGreaterThan(rects.stage.y);
    expect(stats.centroidYCss).toBeLessThan(rects.stage.y + rects.stage.height);
    expect(Math.abs(geometry.bandY - rects.stage.y)).toBeLessThanOrEqual(1);
  });

  test("the relay machine fills its reserved band below the copy", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    await centerProjectBeat(page, "tiny-spec");
    const stats = await readCanvasInkStats(page, "lit");
    const rects = await readBandRects(page, "tiny-spec");
    expect(stats.litCount).toBeGreaterThan(500);
    expect(stats.columnSpanCss).toBeGreaterThan(stats.cssWidth * 0.6);
    expect(Math.abs(stats.centroidXCss - stats.cssWidth / 2)).toBeLessThan(stats.cssWidth * 0.12);
    expect(stats.topCss).toBeGreaterThan(rects.copyBottom - 4);
    expect(stats.centroidYCss).toBeGreaterThan(rects.stage.y);
    expect(stats.centroidYCss).toBeLessThan(rects.stage.y + rects.stage.height);
  });

  test("the reactor machine sits in its band on the paper theme", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    await centerProjectBeat(page, "nuke-skills");
    const stats = await readCanvasInkStats(page, "ink");
    const rects = await readBandRects(page, "nuke-skills");
    expect(stats.litCount).toBeGreaterThan(500);
    expect(stats.columnSpanCss).toBeGreaterThan(stats.cssWidth * 0.6);
    expect(Math.abs(stats.centroidXCss - stats.cssWidth / 2)).toBeLessThan(stats.cssWidth * 0.12);
    expect(stats.topCss).toBeGreaterThan(rects.copyBottom - 4);
    expect(stats.centroidYCss).toBeGreaterThan(rects.stage.y);
    expect(stats.centroidYCss).toBeLessThan(rects.stage.y + rects.stage.height);
  });

  test("machine motion plays on touch", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    await centerProjectBeat(page, "tiny-spec");
    const first = await readCanvasSignature(page);
    await expect.poll(() => readCanvasSignature(page), { timeout: 5_000 }).not.toBe(first);
  });

  test("reduced motion keeps the band pose but freezes the clock", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await waitForExperience(page);
    await centerProjectBeat(page, "tiny-spec");
    const stats = await readCanvasInkStats(page, "lit");
    expect(stats.litCount).toBeGreaterThan(500);
    expect(stats.columnSpanCss).toBeGreaterThan(stats.cssWidth * 0.6);
    const first = await readCanvasSignature(page);
    await page.waitForTimeout(400);
    const second = await readCanvasSignature(page);
    expect(second).toBe(first);
  });
});
