import { expect, test, type Page } from "@playwright/test";

// M4 (mobile round 4): on mobile the case machine is a full-viewport centered
// watermark backdrop (thread-organism caseMobilePose) replacing the 2D ambient
// dust on the whole ≤52rem profile. These specs pin the pose geometry, the
// scroll-driven ghost presence, the ambient gate, and the desktop dock.

async function waitForExperience(page: Page): Promise<void> {
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
  ).toBe("true");
}

async function waitForSettledCase(page: Page): Promise<void> {
  await waitForExperience(page);
  await expect.poll(
    () => page.locator("html").getAttribute("data-case-open"),
    { timeout: 10_000 },
  ).toBe("true");
  // The open flight + boot chrome must have cleared before pixels are read.
  await page.waitForTimeout(2_600);
}

type LitStats = {
  readonly width: number;
  readonly litCount: number;
  readonly meanLit: number;
  readonly centroidX: number;
  readonly centroidYCss: number;
  readonly columnSpan: number;
};

// House pattern (regressions.spec.ts readCanvasLuminance), extended with the
// lit-pixel (luminance > 25) geometry the backdrop contract is stated in. The
// synthetic scroll event wakes a render first (trail-isolation house pattern)
// — the idle mobile profile otherwise presents an undefined buffer.
async function readCanvasLitStats(page: Page): Promise<LitStats> {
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
      let litCount = 0;
      let total = 0;
      let weightedX = 0;
      let weightedY = 0;
      let minX = width;
      let maxX = -1;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        if (pixels[offset + 3] <= 12) continue;
        const luminance = pixels[offset] * 0.2126
          + pixels[offset + 1] * 0.7152
          + pixels[offset + 2] * 0.0722;
        if (luminance <= 25) continue;
        const pixelIndex = offset / 4;
        const x = pixelIndex % width;
        const y = Math.floor(pixelIndex / width);
        litCount += 1;
        total += luminance;
        weightedX += x * luminance;
        weightedY += y * luminance;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
      }
      resolve({
        width,
        litCount,
        meanLit: total / Math.max(1, litCount),
        centroidX: litCount > 0 ? weightedX / total : width / 2,
        // The buffer is y-flipped relative to CSS space.
        centroidYCss: litCount > 0
          ? (height - weightedY / total) * (innerHeight / height)
          : innerHeight / 2,
        columnSpan: litCount > 0 ? maxX - minX + 1 : 0,
      });
    });
  }));
}

async function setCaseScroll(page: Page, top: number): Promise<void> {
  await page.evaluate((value) => {
    const view = document.getElementById("case-view");
    if (view === null) throw new Error("The case view is missing.");
    view.scrollTop = value;
  }, top);
  await page.waitForTimeout(600);
}

test.describe("mobile case machine backdrop", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("mobile case machine is a centered full-width backdrop", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);
    const stats = await readCanvasLitStats(page);
    expect(stats.litCount).toBeGreaterThan(0);
    expect(Math.abs(stats.centroidX - stats.width / 2)).toBeLessThan(stats.width * 0.12);
    expect(stats.columnSpan).toBeGreaterThan(stats.width * 0.55);
  });

  test("ghost dims but survives body scroll", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);
    await setCaseScroll(page, 0);
    const hero = await readCanvasLitStats(page);
    await setCaseScroll(page, 1_200);
    const body = await readCanvasLitStats(page);
    expect(body.meanLit).toBeLessThan(hero.meanLit);
    expect(body.litCount).toBeGreaterThan(200);
  });

  test("ambient never runs on the mobile profile", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);
    await expect(page.locator(".case-view__ambient")).toHaveCSS("display", "none");
  });

  test("reduced motion keeps the centered backdrop", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);
    const stats = await readCanvasLitStats(page);
    expect(stats.litCount).toBeGreaterThan(0);
    expect(Math.abs(stats.centroidX - stats.width / 2)).toBeLessThan(stats.width * 0.12);
    expect(stats.columnSpan).toBeGreaterThan(stats.width * 0.55);
  });

  test("the journey composition never takes the case pose", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    await page.evaluate(() => {
      const work = document.querySelectorAll("[data-journey]")[3];
      if (!(work instanceof HTMLElement)) throw new Error("The work section is missing.");
      scrollTo(0, scrollY + work.getBoundingClientRect().top - innerHeight / 3);
    });
    await page.waitForTimeout(1_500);
    const stats = await readCanvasLitStats(page);
    expect(stats.columnSpan).toBeLessThan(stats.width * 0.55);
  });
});

// The 52rem gate alignment: the machine backdrop replaces the 2D dust on the
// whole mobile profile, including the 769-831px fine-pointer band.
test("ambient stays hidden in the 769-831px fine-pointer band", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);
  await expect(page.locator(".case-view__ambient")).toHaveCSS("display", "none");
});

test("desktop keeps the fig.01 dock", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);
  const frame = await page.locator(".case-view__fig-frame").boundingBox();
  if (frame === null) throw new Error("The fig frame is missing.");
  const stats = await readCanvasLitStats(page);
  const scaleX = stats.width / 1_440;
  expect(stats.centroidX / scaleX).toBeGreaterThan(frame.x);
  expect(stats.centroidX / scaleX).toBeLessThan(frame.x + frame.width);
  expect(stats.centroidYCss).toBeGreaterThan(frame.y);
  expect(stats.centroidYCss).toBeLessThan(frame.y + frame.height);
});
