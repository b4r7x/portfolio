import { expect, test } from "@playwright/test";
import {
  centerProjectBeat,
  clickCaseTrigger,
  clickPreparedCaseTrigger,
  waitForExperience,
} from "../helpers/experience";

// 2026-07-16 (W4c, simplified overnight N10 — the mid-flight staging is
// retired): the open transition is regression-gated through
// window.__caseTransition (?diagnostics=case-transition). Gates: the FLIP
// title lands within 1px of its slot, the drain leaves in its own cell
// grammar (canvas opacity never fades), and a dark-origin open still paints
// a visible glyph front instead of silently no-oping.

type TransitionSample = {
  p: number;
  // Dark-origin gate only: sampled pixels with nonzero alpha in one mid-wipe frame.
  paintedAlpha?: number;
  cornerAlpha: number;
  canvasOpacity: string;
};

declare global {
  interface Window {
    __transitionSamples?: TransitionSample[];
  }
}

// Arms a rAF sampler that records one row per frame while the transition
// progresses 0 → 1; installed before the click so no frame is missed.
async function armTransitionSampler(page: import("@playwright/test").Page): Promise<void> {
  await page.evaluate(() => {
    window.__transitionSamples = [];
    const step = (): void => {
      const diagnostics = window.__caseTransition;
      const samples = window.__transitionSamples;
      if (diagnostics === undefined || samples === undefined) return;
      const p = diagnostics.progress();
      if (p > 0) {
        const canvas = document.querySelector("[data-case-drain]");
        samples.push({
          p,
          cornerAlpha: diagnostics.drainAlphaAt(window.innerWidth - 6, window.innerHeight - 6),
          canvasOpacity: canvas === null ? "" : getComputedStyle(canvas).opacity,
        });
        if (p >= 1) return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

const transitionSamples = (page: import("@playwright/test").Page): Promise<TransitionSample[]> =>
  page.evaluate(() => window.__transitionSamples ?? []);

test("the FLIP title lands within 1px and the drain leaves in its own grammar", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?diagnostics=case-transition");
  await waitForExperience(page);

  await centerProjectBeat(page, "diffgazer");
  await armTransitionSampler(page);
  await clickPreparedCaseTrigger(page, "diffgazer");
  await expect(page.locator("#case-view")).toBeVisible();
  await expect.poll(
    () => page.evaluate(() => window.__caseTransition?.progress() ?? 0),
    { timeout: 8_000 },
  ).toBe(1);

  // FLIP landing gate (spec §10): the settled title sits on the captured slot.
  const landingError = await page.evaluate(() => window.__caseTransition?.flipLandingError() ?? Number.NaN);
  expect(landingError).toBeLessThanOrEqual(1);

  const samples = await transitionSamples(page);
  expect(samples.length).toBeGreaterThan(10);
  // Exit-grammar gate (W4c): the drain never leaves via a whole-canvas fade —
  // opacity stays 1 while cells are still painted inside the exit window.
  expect(samples.every((sample) => sample.canvasOpacity === "1")).toBe(true);
  const exiting = samples.filter((sample) => sample.p > 0.7 && sample.p < 0.85);
  expect(exiting.length).toBeGreaterThan(0);
  expect(exiting.some((sample) => sample.cornerAlpha > 0)).toBe(true);
});

test("a dark-origin open paints a visible glyph front instead of no-oping", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?diagnostics=case-transition");
  await waitForExperience(page);

  await centerProjectBeat(page, "tiny-spec");
  // The relay journey state is the black page; wait for the damped scroll and
  // theme snap to settle so the open really samples a dark origin.
  await expect.poll(() => page.evaluate(() => {
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--page-bg");
    const channels = bg.match(/\d+(?:\.\d+)?/g);
    if (channels === null || channels.length === 0) return 255;
    return channels.reduce((total, channel) => total + Number(channel), 0) / channels.length;
  }), { timeout: 8_000 }).toBeLessThan(128);

  // Capture one full drain frame mid-wipe: from a dark origin the fill is
  // skipped, so any painted alpha is the light-glyph front itself.
  await page.evaluate(() => {
    window.__transitionSamples = [];
    const step = (): void => {
      const diagnostics = window.__caseTransition;
      if (diagnostics === undefined) return;
      const p = diagnostics.progress();
      if (p >= 0.25 && p <= 0.55) {
        const canvas = document.querySelector<HTMLCanvasElement>("[data-case-drain]");
        const context = canvas?.getContext("2d");
        if (canvas !== null && canvas !== undefined && context !== null && context !== undefined) {
          const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let painted = 0;
          for (let index = 3; index < data.length; index += 16) {
            if (data[index] > 0) painted += 1;
          }
          window.__transitionSamples?.push({
            p,
            paintedAlpha: painted,
            cornerAlpha: 0,
            canvasOpacity: "1",
          });
          return;
        }
      }
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await clickPreparedCaseTrigger(page, "tiny-spec");
  await expect(page.locator("#case-view")).toBeVisible();
  await expect.poll(
    () => page.evaluate(() => window.__caseTransition?.progress() ?? 0),
    { timeout: 8_000 },
  ).toBe(1);

  const samples = await transitionSamples(page);
  expect(samples.length).toBe(1);
  // painted = sampled pixels (every 4th) with nonzero alpha; the glyph front
  // over a 1440x900 canvas paints thousands of them.
  expect(samples[0].paintedAlpha ?? 0).toBeGreaterThan(500);
});
test("fine pointer media lens is owned and cleaned across policy and reopen cycles", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  const lens = page.locator("#case-media-caption > .case-view__media-lens");

  await clickCaseTrigger(page, "diffgazer");
  await expect(lens).toHaveCount(1);
  for (let cycle = 0; cycle < 2; cycle += 1) {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(lens).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(lens).toHaveCount(1);
  }

  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(lens).toHaveCount(0);
  await clickCaseTrigger(page, "diffgazer");
  await expect(lens).toHaveCount(1);
});

test("live reduced motion stops an open case", async ({ page }) => {
  await page.goto("/?diagnostics=case-transition");
  await waitForExperience(page);
  await clickCaseTrigger(page, "diffgazer");
  const video = page.locator("#case-view video");
  await expect.poll(() => video.evaluate((node) => node instanceof HTMLVideoElement && !node.paused)).toBe(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => video.evaluate((node) => node instanceof HTMLVideoElement && node.paused)).toBe(true);
  await expect.poll(() => page.evaluate(() =>
    window.__caseTransition?.progress(),
  )).toBe(1);
  await expect(page.locator("#case-title")).toBeVisible();
});


test("leaving reduced motion preserves user media pause", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.getByRole("button", { name: "Pause demo" }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(() => page.locator("#case-view video").evaluate((node) =>
    node instanceof HTMLVideoElement && node.paused,
  )).toBe(true);
});
