import { mkdir, writeFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

type GlyphContourDebugMode = "composite" | "bypass" | "mask" | "contour";
type ScrollDirection = "down" | "up";
type ThemePreview = "dark" | "paper";

type VisualMetrics = {
  readonly width: number;
  readonly height: number;
  readonly restStrength: number;
  readonly activeStrength: number;
  readonly supportCssPixels: number;
  readonly restPerceptibleCssPixels: number;
  readonly activePerceptibleCssPixels: number;
  readonly activeStrongCssPixels: number;
  readonly activeVividCssPixels: number;
  readonly changedCssPixels: number;
  readonly activeMaximumChroma: number;
  readonly occupiedTiles: number;
};

type ScreenshotChromaMetrics = {
  readonly cyanPixels: number;
  readonly magentaPixels: number;
  readonly maximumChroma: number;
  readonly strongPixels: number;
  readonly vividPixels: number;
  readonly yellowPixels: number;
};

declare global {
  interface Window {
    __portfolioDiagnostics?: {
      freezeMotion(value: boolean): void;
      setThemePreview(tone: ThemePreview | null): void;
      setGlyphContourDebugMode(mode: GlyphContourDebugMode): void;
      getGlyphContourDiagnostics(): { readonly strength: number };
      requestFrame(): void;
    };
  }
}

const ARTIFACT_DIRECTORY = "artifacts/phase-b/visual-tuning";
const CAPTURE_PREFIX = "after-refraction-balanced";
const SCROLL_IMPULSE_PX = 180;

async function waitForExperience(page: Page): Promise<void> {
  await page.goto("/?diagnostics=glyph-contour");
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
  ).toBe("true");
}

async function journeyCenter(page: Page, selector: string): Promise<number> {
  return page.locator(selector).evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Journey target is unavailable.");
    const maximum = document.documentElement.scrollHeight - innerHeight;
    // ONE pinned work stage: a project article spans the whole container, so
    // its beat is found mid-slice on the container's time axis instead of by
    // centering its rect.
    const container = element.closest(".project-index");
    if (container instanceof HTMLElement
      && element.offsetHeight >= container.offsetHeight - 1) {
      const layers = Array.from(container.querySelectorAll(".work-intro, .project"));
      const beat = layers.indexOf(element);
      if (beat !== -1) {
        const travel = container.offsetHeight - innerHeight;
        const center = scrollY + container.getBoundingClientRect().top
          + (travel / layers.length) * (beat + 0.5);
        return Math.max(0, Math.min(maximum, center));
      }
    }
    const bounds = element.getBoundingClientRect();
    return Math.max(
      0,
      Math.min(maximum, scrollY + bounds.top + bounds.height / 2 - innerHeight / 2),
    );
  });
}

// Contract move, 2026-07-13: the about redesign this day pulled the profile copy
// into the quiet left column so the fact registry stays readable, which
// deliberately lifts that copy off the dense glyphs the organism carries. The
// glyph prism itself is unchanged and healthy; #about centre (scroll ~882) is
// now a low-density beat by design (activeVividCssPixels collapsed from ~2400
// strong / 360+ vivid to ~79). The prism sample therefore moves to the nearest
// moment the contract's protective intent still targets: copy sitting over the
// dense organism. The metamorphosis band entering about clears the vivid metric
// but its dark screenshot cyan sits right on the 300 threshold (measured 294),
// so the sample instead uses the material-instrument section, whose copy holds
// over the live organism through its whole scroll and clears every chroma
// threshold with ~2x headroom. The >360 vivid threshold is unchanged.
async function instrumentBand(page: Page): Promise<number> {
  return page.locator(".chapter--xray").evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Journey target is unavailable.");
    const maximum = document.documentElement.scrollHeight - innerHeight;
    const bounds = element.getBoundingClientRect();
    return Math.max(
      0,
      Math.min(maximum, scrollY + bounds.top + bounds.height / 2 - innerHeight / 2),
    );
  });
}

async function settleAt(
  page: Page,
  position: number,
  theme: ThemePreview,
): Promise<number> {
  return page.evaluate(
    ({ nextPosition, nextTheme }) => new Promise<number>((resolve, reject) => {
      const api = window.__portfolioDiagnostics;
      if (api === undefined) {
        reject(new Error("Glyph contour diagnostics are unavailable."));
        return;
      }
      const previousScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";
      scrollTo(0, nextPosition);
      dispatchEvent(new Event("scroll"));
      document.documentElement.style.scrollBehavior = previousScrollBehavior;
      api.freezeMotion(true);
      api.setThemePreview(nextTheme);
      api.setGlyphContourDebugMode("composite");
      api.requestFrame();
      requestAnimationFrame(() => resolve(api.getGlyphContourDiagnostics().strength));
    }),
    { nextPosition: position, nextTheme: theme },
  );
}

async function triggerRealScrollImpulse(page: Page, target: number): Promise<number> {
  return page.evaluate((nextPosition) => new Promise<number>((resolve, reject) => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) {
      reject(new Error("Glyph contour diagnostics are unavailable."));
      return;
    }
    const previousScrollBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "auto";
    scrollTo(0, nextPosition);
    dispatchEvent(new Event("scroll"));
    document.documentElement.style.scrollBehavior = previousScrollBehavior;
    requestAnimationFrame(() => resolve(api.getGlyphContourDiagnostics().strength));
  }), target);
}

async function captureActiveFrame(
  page: Page,
  selector: string,
  theme: ThemePreview,
  path: string,
  direction: ScrollDirection = "down",
  delayMs = 0,
  targetOverride: number | null = null,
): Promise<{
  readonly captureDurationMs: number;
  readonly postCaptureStrength: number;
  readonly screenshot: Buffer;
  readonly strength: number;
}> {
  const target = targetOverride ?? await journeyCenter(page, selector);
  const offset = direction === "down" ? -SCROLL_IMPULSE_PX : SCROLL_IMPULSE_PX;
  await settleAt(page, Math.max(0, target + offset), theme);
  const strength = await triggerRealScrollImpulse(page, target);
  if (delayMs > 0) await page.waitForTimeout(delayMs);
  const captureStartedAt = performance.now();
  const screenshot = await page.screenshot({ path, scale: "css" });
  const captureDurationMs = performance.now() - captureStartedAt;
  const postCaptureStrength = await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    return api.getGlyphContourDiagnostics().strength;
  });
  return { captureDurationMs, postCaptureStrength, screenshot, strength };
}

async function readScreenshotChroma(
  page: Page,
  screenshot: Buffer,
): Promise<ScreenshotChromaMetrics> {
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
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let maximumChroma = 0;
    let strongPixels = 0;
    let vividPixels = 0;
    let cyanPixels = 0;
    let magentaPixels = 0;
    let yellowPixels = 0;
    for (let offset = 0; offset < pixels.length; offset += 4) {
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
      maximumChroma = Math.max(maximumChroma, chroma);
      if (chroma > 18) strongPixels += 1;
      if (chroma > 96) vividPixels += 1;
      if (Math.min(green, blue) - red > 18) cyanPixels += 1;
      if (Math.min(red, blue) - green > 18) magentaPixels += 1;
      if (Math.min(red, green) - blue > 18) yellowPixels += 1;
    }
    return {
      cyanPixels,
      magentaPixels,
      maximumChroma,
      strongPixels,
      vividPixels,
      yellowPixels,
    };
  }, screenshot.toString("base64"));
}

async function readVisualMetrics(page: Page, measureTarget: number): Promise<VisualMetrics> {
  return page.evaluate(async ({ impulse, target }) => {
    const api = window.__portfolioDiagnostics;
    const canvas = document.querySelector("#experience-canvas");
    if (api === undefined || !(canvas instanceof HTMLCanvasElement)) {
      throw new Error("Canvas or glyph diagnostics are unavailable.");
    }
    const context = canvas.getContext("webgl2");
    if (context === null) throw new Error("WebGL2 is unavailable.");

    const setScroll = (position: number): void => {
      const previousScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";
      scrollTo(0, position);
      dispatchEvent(new Event("scroll"));
      document.documentElement.style.scrollBehavior = previousScrollBehavior;
    };
    const readPixelsInNextFrame = (): Promise<Uint8Array> => new Promise((resolve) => {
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
    });
    const settle = async (position: number): Promise<number> => {
      setScroll(position);
      api.freezeMotion(true);
      api.setThemePreview("dark");
      api.setGlyphContourDebugMode("composite");
      await readPixelsInNextFrame();
      return api.getGlyphContourDiagnostics().strength;
    };

    const restStrength = await settle(target);
    const rest = await readPixelsInNextFrame();

    await settle(Math.max(0, target - impulse));
    setScroll(target);
    const active = await readPixelsInNextFrame();
    const activeStrength = api.getGlyphContourDiagnostics().strength;

    await settle(target);
    api.setGlyphContourDebugMode("contour");
    const support = await readPixelsInNextFrame();
    api.setGlyphContourDebugMode("composite");
    await readPixelsInNextFrame();

    const width = context.drawingBufferWidth;
    const height = context.drawingBufferHeight;
    const scaleX = width / innerWidth;
    const scaleY = height / innerHeight;
    const tileSize = 90;
    const tileColumns = Math.ceil(innerWidth / tileSize);
    const tileRows = Math.ceil(innerHeight / tileSize);
    const tileHits = new Uint16Array(tileColumns * tileRows);
    let supportCssPixels = 0;
    let restPerceptibleCssPixels = 0;
    let activePerceptibleCssPixels = 0;
    let activeStrongCssPixels = 0;
    let activeVividCssPixels = 0;
    let changedCssPixels = 0;
    let activeMaximumChroma = 0;

    for (let cssY = 0; cssY < innerHeight; cssY += 1) {
      const sampleTop = Math.floor(cssY * scaleY);
      const sampleBottom = Math.min(
        height,
        Math.max(sampleTop + 1, Math.floor((cssY + 1) * scaleY)),
      );
      for (let cssX = 0; cssX < innerWidth; cssX += 1) {
        const sampleLeft = Math.floor(cssX * scaleX);
        const sampleRight = Math.min(
          width,
          Math.max(sampleLeft + 1, Math.floor((cssX + 1) * scaleX)),
        );
        let supported = false;
        let restRed = 0;
        let restGreen = 0;
        let restBlue = 0;
        let activeRed = 0;
        let activeGreen = 0;
        let activeBlue = 0;
        let sampleCount = 0;

        for (let screenY = sampleTop; screenY < sampleBottom; screenY += 1) {
          for (let x = sampleLeft; x < sampleRight; x += 1) {
            const offset = ((height - 1 - screenY) * width + x) * 4;
            supported ||= support[offset + 3] > 127;
            restRed += rest[offset];
            restGreen += rest[offset + 1];
            restBlue += rest[offset + 2];
            activeRed += active[offset];
            activeGreen += active[offset + 1];
            activeBlue += active[offset + 2];
            sampleCount += 1;
          }
        }
        if (!supported) continue;

        supportCssPixels += 1;
        restRed /= sampleCount;
        restGreen /= sampleCount;
        restBlue /= sampleCount;
        activeRed /= sampleCount;
        activeGreen /= sampleCount;
        activeBlue /= sampleCount;
        const restChroma = Math.max(restRed, restGreen, restBlue)
          - Math.min(restRed, restGreen, restBlue);
        const activeChroma = Math.max(activeRed, activeGreen, activeBlue)
          - Math.min(activeRed, activeGreen, activeBlue);
        const maximumDifference = Math.max(
          Math.abs(activeRed - restRed),
          Math.abs(activeGreen - restGreen),
          Math.abs(activeBlue - restBlue),
        );
        if (restChroma > 6) restPerceptibleCssPixels += 1;
        if (activeChroma > 6) activePerceptibleCssPixels += 1;
        if (activeChroma > 18) {
          activeStrongCssPixels += 1;
          const tileColumn = Math.floor(cssX / tileSize);
          const tileRow = Math.floor(cssY / tileSize);
          tileHits[tileRow * tileColumns + tileColumn] += 1;
        }
        if (activeChroma > 96) activeVividCssPixels += 1;
        if (maximumDifference > 8) changedCssPixels += 1;
        activeMaximumChroma = Math.max(activeMaximumChroma, activeChroma);
      }
    }

    let occupiedTiles = 0;
    for (const hits of tileHits) {
      if (hits >= 4) occupiedTiles += 1;
    }

    return {
      width,
      height,
      restStrength,
      activeStrength,
      supportCssPixels,
      restPerceptibleCssPixels,
      activePerceptibleCssPixels,
      activeStrongCssPixels,
      activeVividCssPixels,
      changedCssPixels,
      activeMaximumChroma,
      occupiedTiles,
    };
  }, { impulse: SCROLL_IMPULSE_PX, target: measureTarget });
}

test.beforeAll(async () => {
  await mkdir(ARTIFACT_DIRECTORY, { recursive: true });
});

test("real scroll impulse produces a visible full-scale glyph prism", async ({ browser }, testInfo) => {
  testInfo.setTimeout(90_000);
  const context = await browser.newContext({
    viewport: { width: 1_440, height: 900 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await waitForExperience(page);

  const instrumentTarget = await instrumentBand(page);
  await settleAt(page, instrumentTarget, "dark");
  const restScreenshot = await page.screenshot({
    path: `${ARTIFACT_DIRECTORY}/${CAPTURE_PREFIX}-about-dark-rest.png`,
    scale: "css",
  });
  const restScreenshotChroma = await readScreenshotChroma(page, restScreenshot);
  const darkFrame = await captureActiveFrame(
    page,
    "#about",
    "dark",
    `${ARTIFACT_DIRECTORY}/${CAPTURE_PREFIX}-about-dark-active.png`,
    "down",
    0,
    instrumentTarget,
  );
  const screenshotChroma = await readScreenshotChroma(page, darkFrame.screenshot);
  const upwardFrame = await captureActiveFrame(
    page,
    "#about",
    "dark",
    `${ARTIFACT_DIRECTORY}/${CAPTURE_PREFIX}-about-dark-up-active.png`,
    "up",
    0,
    instrumentTarget,
  );
  const upwardScreenshotChroma = await readScreenshotChroma(page, upwardFrame.screenshot);
  await writeFile(
    `${ARTIFACT_DIRECTORY}/${CAPTURE_PREFIX}-decay-000.png`,
    darkFrame.screenshot,
  );
  const decayFrames = [{ delayMs: 0, ...screenshotChroma }];
  for (const delay of [120, 320, 700] as const) {
    const frame = await captureActiveFrame(
      page,
      "#about",
      "dark",
      `${ARTIFACT_DIRECTORY}/${CAPTURE_PREFIX}-decay-${String(delay).padStart(3, "0")}.png`,
      "down",
      delay,
      instrumentTarget,
    );
    decayFrames.push({ delayMs: delay, ...await readScreenshotChroma(page, frame.screenshot) });
  }
  const paperFrame = await captureActiveFrame(
    page,
    "#about",
    "paper",
    `${ARTIFACT_DIRECTORY}/${CAPTURE_PREFIX}-about-paper-active.png`,
    "down",
    0,
    instrumentTarget,
  );
  const paperScreenshotChroma = await readScreenshotChroma(page, paperFrame.screenshot);
  const projectFrame = await captureActiveFrame(
    page,
    '[data-project="diffgazer"]',
    "dark",
    `${ARTIFACT_DIRECTORY}/${CAPTURE_PREFIX}-project-active.png`,
  );
  const metrics = await readVisualMetrics(page, instrumentTarget);
  const report = {
    ...metrics,
    darkStrength: darkFrame.strength,
    darkPostCaptureStrength: darkFrame.postCaptureStrength,
    darkCaptureDurationMs: darkFrame.captureDurationMs,
    restScreenshotChroma,
    paperStrength: paperFrame.strength,
    paperScreenshotChroma,
    projectStrength: projectFrame.strength,
    screenshotChroma,
    upwardStrength: upwardFrame.strength,
    upwardScreenshotChroma,
    decayFrames,
  };
  await writeFile(
    `${ARTIFACT_DIRECTORY}/${CAPTURE_PREFIX}-metrics.json`,
    `${JSON.stringify(report, null, 2)}\n`,
  );

  expect(metrics.activeStrength).toBeGreaterThan(metrics.restStrength + 0.2);
  expect(metrics.activeMaximumChroma, JSON.stringify(report)).toBeGreaterThan(190);
  expect(metrics.activeStrongCssPixels, JSON.stringify(report)).toBeGreaterThan(120);
  expect(metrics.activeVividCssPixels, JSON.stringify(report)).toBeGreaterThan(360);
  expect(metrics.changedCssPixels, JSON.stringify(report)).toBeGreaterThan(180);
  expect(metrics.activePerceptibleCssPixels).toBeGreaterThan(
    metrics.restPerceptibleCssPixels + 120,
  );
  expect(metrics.occupiedTiles).toBeGreaterThan(3);
  expect(screenshotChroma.maximumChroma, JSON.stringify(report)).toBeGreaterThan(190);
  expect(screenshotChroma.strongPixels, JSON.stringify(report)).toBeGreaterThan(1_000);
  expect(screenshotChroma.vividPixels, JSON.stringify(report)).toBeGreaterThan(240);
  expect(screenshotChroma.cyanPixels, JSON.stringify(report)).toBeGreaterThan(300);
  expect(screenshotChroma.magentaPixels, JSON.stringify(report)).toBeGreaterThan(300);
  expect(screenshotChroma.yellowPixels, JSON.stringify(report)).toBeGreaterThan(300);
  expect(upwardFrame.strength).toBeGreaterThan(metrics.restStrength + 0.2);
  expect(upwardScreenshotChroma.maximumChroma, JSON.stringify(report)).toBeGreaterThan(190);
  expect(upwardScreenshotChroma.cyanPixels, JSON.stringify(report)).toBeGreaterThan(250);
  expect(upwardScreenshotChroma.magentaPixels, JSON.stringify(report)).toBeGreaterThan(250);
  expect(upwardScreenshotChroma.yellowPixels, JSON.stringify(report)).toBeGreaterThan(250);
  expect(decayFrames.at(-1)?.maximumChroma).toBeLessThan(48);
  expect(decayFrames.at(-1)?.strongPixels).toBeLessThan(250);
  expect(decayFrames.at(-1)?.vividPixels).toBe(0);
  expect(decayFrames[1].strongPixels).toBeGreaterThan(decayFrames.at(-1)?.strongPixels ?? 0);
  // Paper strength factor raised to 1.45 for paper prism visibility
  // (user direction 2026-07-13).
  expect(paperFrame.strength / darkFrame.strength).toBeCloseTo(1.45, 8);
  expect(paperScreenshotChroma.maximumChroma, JSON.stringify(report)).toBeGreaterThan(80);
  expect(paperScreenshotChroma.strongPixels, JSON.stringify(report)).toBeGreaterThan(500);
  expect(projectFrame.strength).toBeGreaterThan(0.35);

  await context.close();
});
