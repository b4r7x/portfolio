import { mkdir, writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { openGlyphContourDiagnostics } from "../helpers/glyph-contour";
import {
  ARTIFACT_DIRECTORY,
  CAPTURE_PREFIX,
  captureActiveFrame,
  instrumentBand,
  readScreenshotChroma,
  readVisualMetrics,
  settleAt,
} from "./metrics-helpers";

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
  await openGlyphContourDiagnostics(page);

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
  // The active prism must visibly light the glyph region above its rest state,
  // so unrelated static page colour cannot satisfy the screenshot gate on its
  // own (F-169). Both scores are measured over the same experience-canvas crop.
  expect(screenshotChroma.vividPixels, JSON.stringify(report)).toBeGreaterThan(
    restScreenshotChroma.vividPixels + 200,
  );
  expect(screenshotChroma.maximumChroma, JSON.stringify(report)).toBeGreaterThan(
    restScreenshotChroma.maximumChroma + 40,
  );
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
