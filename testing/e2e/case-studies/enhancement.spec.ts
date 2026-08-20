import { expect, test, type Page } from "@playwright/test";
import type { ProjectSlug } from "../../../src/shared/projects";
import {
  centerProjectBeat,
  clickCaseTrigger,
  clickPreparedCaseTrigger,
  waitForExperience,
  waitForSettledCase,
} from "../helpers/experience";
import { readScreenshotPixels } from "../helpers/screenshot";

// 2026-08-06 (the cut cover replaces the glyph drain): the open transition is
// regression-gated through window.__caseTransition
// (?diagnostics=case-transition). Gates: the FLIP title lands within 1px of
// its slot, the shutter blades are fully closed over the page-inversion band
// so the swap is never seen, a dark landing inverts the whole cut to paper
// blades, and the spent field leaves nothing mounted after settlement.

// Five columns at 1440 wide (four rows only ≤52rem, transition/shutter.ts).
const DESKTOP_BLADES = 5;
// Sub-pixel blade seams are allowed; a gap of a whole column is not.
const CLOSED = 0.995;

type TransitionSample = {
  p: number;
  blades: number;
  dark: boolean;
  // Fraction of a mid-height viewport scanline the blades occupy this frame.
  cover: number;
  // Mean channel of --page-bg: the scene's page inversion, read the same way
  // the controller reads its dark landing.
  pageBg: number;
};

declare global {
  interface Window {
    __transitionSamples?: TransitionSample[];
  }
}

// Arms a rAF sampler that records one row per frame while the transition
// progresses 0 → 1; installed before the click so no frame is missed. Cover is
// measured from the blades' live rects rather than from progress: the closed
// hold is ~80ms, far too short to address by sampling a progress window.
async function armTransitionSampler(page: import("@playwright/test").Page): Promise<void> {
  await page.evaluate(() => {
    window.__transitionSamples = [];
    const scanlineCover = (): number => {
      const y = window.innerHeight / 2;
      const spans = Array.from(document.querySelectorAll(".cut-shutter__panel"))
        .map((panel) => panel.getBoundingClientRect())
        .filter((rect) => rect.top <= y && rect.bottom >= y)
        .map((rect) => [Math.max(0, rect.left), Math.min(window.innerWidth, rect.right)] as const)
        .filter(([left, right]) => right > left)
        .sort((a, b) => a[0] - b[0]);
      let covered = 0;
      let edge = 0;
      for (const [left, right] of spans) {
        const start = Math.max(left, edge);
        if (right > start) {
          covered += right - start;
          edge = right;
        }
      }
      return covered / window.innerWidth;
    };
    const pageBackground = (): number => {
      const bg = getComputedStyle(document.documentElement).getPropertyValue("--page-bg");
      const channels = bg.match(/\d+(?:\.\d+)?/gu);
      if (channels === null || channels.length === 0) return 255;
      return channels.reduce((total, channel) => total + Number(channel), 0) / channels.length;
    };
    const step = (): void => {
      const diagnostics = window.__caseTransition;
      const samples = window.__transitionSamples;
      if (diagnostics === undefined || samples === undefined) return;
      const p = diagnostics.progress();
      if (p > 0) {
        const field = document.querySelector(".cut-shutter");
        samples.push({
          p,
          blades: document.querySelectorAll(".cut-shutter__panel").length,
          dark: field !== null && field.classList.contains("cut-shutter--dark"),
          cover: scanlineCover(),
          pageBg: pageBackground(),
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

const mountedBlades = (page: import("@playwright/test").Page): Promise<number> =>
  page.evaluate(() => document.querySelectorAll(".cut-shutter__panel").length);

test("the FLIP title lands within 1px and the cut covers the swap", async ({ page }) => {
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
  // Cover gate: the five blades really do close over the whole viewport.
  const closed = samples.filter((sample) => sample.cover >= CLOSED);
  expect(closed.length).toBeGreaterThan(0);
  expect(closed.every((sample) => sample.blades === DESKTOP_BLADES)).toBe(true);
  // A paper landing keeps the ink blades; only a dark landing inverts them.
  expect(samples.every((sample) => !sample.dark)).toBe(true);
  // The swap gate, read on consecutive pairs: EVERY frame where the page
  // inverts to the case's black ground — and the frame that preceded it, the
  // last one the user could have been shown — sits behind a fully closed cut.
  // The inversion is structurally unseeable rather than merely fast, and the
  // gate fails only when a flash was actually presentable.
  const inversions = samples.flatMap((sample, index) =>
    index > 0 && samples[index - 1].pageBg >= 128 && sample.pageBg < 128 ? [index] : [],
  );
  expect(inversions.length).toBeGreaterThan(0);
  const exposed = inversions
    .filter((index) => samples[index].cover < CLOSED || samples[index - 1].cover < CLOSED)
    .map((index) => [samples[index - 1].cover, samples[index].cover]);
  expect(exposed).toEqual([]);
  // The release carries every blade off screen, and settlement unmounts the
  // spent field instead of leaving it over the case for the whole visit.
  await expect.poll(() => mountedBlades(page)).toBe(0);
});

test("a dark landing inverts the whole cut", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?diagnostics=case-transition");
  await waitForExperience(page);

  await centerProjectBeat(page, "splitbrief");
  // The relay journey state is the black page; wait for the damped scroll and
  // theme snap to settle so the open really reads a dark landing.
  await expect.poll(() => page.evaluate(() => {
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--page-bg");
    const channels = bg.match(/\d+(?:\.\d+)?/g);
    if (channels === null || channels.length === 0) return 255;
    return channels.reduce((total, channel) => total + Number(channel), 0) / channels.length;
  }), { timeout: 8_000 }).toBeLessThan(128);

  await armTransitionSampler(page);
  await clickPreparedCaseTrigger(page, "splitbrief");
  await expect(page.locator("#case-view")).toBeVisible();
  await expect.poll(
    () => page.evaluate(() => window.__caseTransition?.progress() ?? 0),
    { timeout: 8_000 },
  ).toBe(1);

  const samples = await transitionSamples(page);
  expect(samples.length).toBeGreaterThan(10);
  // Over the black ground the blades themselves flip to paper — the cut
  // inverts, it does not merely tint its edges — and it still closes fully.
  expect(samples.every((sample) => sample.dark)).toBe(true);
  const closed = samples.filter((sample) => sample.cover >= CLOSED);
  expect(closed.length).toBeGreaterThan(0);
  expect(closed.every((sample) => sample.blades === DESKTOP_BLADES)).toBe(true);
  await expect.poll(() => mountedBlades(page)).toBe(0);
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

type FigFrameReading = {
  /** Fraction of the frame the scene paints. */
  readonly ink: number;
  /** Ink centroid in frame-relative units — 0.5, 0.5 is the frame's middle. */
  readonly x: number;
  readonly y: number;
};

/**
 * What the fig. 01 frame prints, read from a css-scale screenshot clipped to
 * the frame — the empty frame prints only its four corner marks, a docked
 * machine prints strands over the whole window. The clip
 * IS the frame, so the centroid is already frame-relative: it says where the
 * machine sits in its seat, independent of where the layout put the seat.
 */
async function figFrameInk(page: Page): Promise<FigFrameReading> {
  const clip = await page.locator(".case-view__fig-frame").boundingBox();
  if (clip === null) throw new Error("The fig. 01 frame is unavailable.");
  const { width, height, rgba } = await readScreenshotPixels(page, clip);
  let ink = 0;
  let sumX = 0;
  let sumY = 0;
  for (let index = 0; index < rgba.length; index += 4) {
    const channel = Math.max(rgba[index], rgba[index + 1], rgba[index + 2]);
    if (channel <= 40) continue;
    const pixel = index / 4;
    ink += 1;
    sumX += (pixel % width) / width;
    sumY += Math.floor(pixel / width) / height;
  }
  return {
    ink: ink / (width * height),
    x: ink === 0 ? 0.5 : sumX / ink,
    y: ink === 0 ? 0.5 : sumY / ink,
  };
}

/**
 * The same reading, taken once the arrival surge has decayed. The machine runs
 * brighter mid-flight and eases back to its docked level
 * (`thread/organism/presentation.ts`, `caseFlight`), while `waitForSettledCase`
 * gates only on the title and the frame's geometry — so a first frame can land
 * on the ramp while its later comparison lands after it, eating the margin.
 * Two consecutive reads within 5% put both on the same phase.
 */
async function settledFigFrameInk(page: Page): Promise<FigFrameReading> {
  let reading = await figFrameInk(page);
  await expect.poll(async () => {
    const next = await figFrameInk(page);
    const agrees = Math.abs(next.ink - reading.ink) <= Math.max(reading.ink, next.ink) * 0.05;
    reading = next;
    return agrees;
  }, { timeout: 8_000 }).toBe(true);
  return reading;
}

// 2026-08-17: the landing behind an open case is inert, and reloading a
// ?project= URL parks it by scroll anchoring — the deferred work-stage layout
// grows under the restored offset and the browser re-anchors it to the
// document end, where the late project beats sit. The scene still ran the
// landing's contact resolve over the machine the case had just docked, so
// agent-skills and nuke-skills reloaded onto an empty fig. 01 frame for the
// whole visit. The parked landing is scripted here because the anchoring that
// produces it is the browser's; the gate is the measurement the user made on
// every project — cold, then with the landing at the ending, the frame prints.
test("the docked machine survives an inert landing parked at the ending", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1_440, height: 900 });
  const slugs: readonly ProjectSlug[] = ["diffgazer", "splitbrief", "agent-skills", "nuke-skills", "sedno"];
  for (const slug of slugs) {
    await page.goto(`/?project=${slug}&diagnostics=glyph-contour`);
    await waitForSettledCase(page);
    const docked = await settledFigFrameInk(page);
    expect(docked.ink).toBeGreaterThan(0.004);

    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    // The damped journey position is the settle gate, not the assertion: past
    // the ending state start (8, `journeyNodes.length - 2`) plus its 0.62
    // resolve window the dissolve that erased the machine was fully charged,
    // so the ink below is read on the frame the regression owned outright.
    await expect.poll(
      () => page.evaluate(() => window.__portfolioDiagnostics?.readOrganismPose().statePosition ?? 0),
      { timeout: 10_000 },
    ).toBeGreaterThan(8.7);
    // An empty frame reads 0.0005 — its four corner marks alone — against every
    // project's docked ink, so this separates the two by orders of magnitude.
    expect((await figFrameInk(page)).ink).toBeGreaterThan(docked.ink * 0.6);
  }
});

// 2026-08-17: every resize reseats the camera fov to ExperienceViewport's
// 28/33 base, and the thread presentation used to gate its own state fov on a
// private mirror — so from the first resize on, the base stuck. Dock poses map
// world to pixels through the state fov, so the machine rendered ~18% oversized
// and drifted radially off the frame it was seated in, and reloading the same
// width cured it. That is the shape this gate reads: where the machine sits
// inside fig. 01 may not depend on how the viewport reached its width.
test("the docked machine holds its seat when the viewport width changes", async ({ page }) => {
  test.setTimeout(60_000);
  // Reduced motion parks the sculpture, so the two readings of a width differ
  // only by the path that reached it, never by the breathing clock's phase.
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Both profiles, each resized inside itself: they seat the machine through
  // different poses (caseDockPose vs caseMobilePose plus its +4 fov) but share
  // the one camera, so mobile lost its 37 to the viewport's 33 exactly as
  // desktop lost 33 to 28 — a 1.13× swell there against desktop's 1.19×.
  for (const { height, widths } of [
    { height: 900, widths: [1_440, 900] },
    { height: 844, widths: [390, 430] },
  ]) {
    const loaded: FigFrameReading[] = [];
    for (const width of widths) {
      await page.setViewportSize({ width, height });
      await page.goto("/?project=agent-skills");
      await waitForSettledCase(page);
      loaded.push(await settledFigFrameInk(page));
    }

    await page.setViewportSize({ width: widths[0], height });
    await page.goto("/?project=agent-skills");
    await waitForSettledCase(page);
    // Away from the loaded width and back: the seat must match the same-width
    // reload at both ends, so neither direction of the change is exempt.
    for (const index of [1, 0]) {
      await page.setViewportSize({ width: widths[index], height });
      const resized = await settledFigFrameInk(page);
      // A tenth of the frame is what the stale fov moved the cluster; a
      // twentieth is well inside the seat's own sampling noise.
      expect(Math.abs(resized.x - loaded[index].x)).toBeLessThan(0.05);
      expect(Math.abs(resized.y - loaded[index].y)).toBeLessThan(0.05);
    }
  }
});
