import { expect, test, type Page } from "@playwright/test";
import { waitForExperience } from "../helpers/experience";
import { luminanceAt, readScreenshotPixels } from "../helpers/screenshot";
import { scrollToEnd, scrollToFraction } from "./scroll-helpers";

// 2026-07-14 finale rewrite: the footer's ASCII "Patch Current" canvas and the
// contact DOM glyph field/basin are gone. The ending now lives on the fixed
// WebGL canvas — reaching the document bottom re-assembles the deer, waits for a
// beat, then automatically applies the deer -> wolf patch. Leaving the bottom
// interrupts the morph and returns it to the deer. These specs pin the
// DOM-observable half of that contract; the canvas morph itself is covered by
// the WebGL suites.

type CanvasRegion = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

async function waitForConsumedEndingFrame(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
}

async function scrollToFractionAndConsume(page: Page, fraction: number): Promise<void> {
  await scrollToFraction(page, fraction);
  await waitForConsumedEndingFrame(page);
}

// 2026-08-17 readback move: both counts below read the COMPOSITED frame through
// `page.screenshot` (helpers/screenshot.ts), the idiom the rest of the repo's
// canvas pixel claims use, not the WebGL default framebuffer. The renderer is built without
// `preserveDrawingBuffer`, so the back buffer's contents are undefined once a
// frame is presented and `gl.readPixels` only returns ink in a frame the scene
// happened to draw in. Once the interrupt settles the machine back onto the deer
// nothing schedules further frames, so the old read landed on a cleared buffer
// and reported EXACTLY zero ink — measured here at 0 in every one of six runs,
// in the same instant the composited frame carried ~59 000 ink pixels of fully
// reassembled deer. The screenshot reads what the visitor is looking at, which
// is the claim these tests make.
//
// Two consequences of the move, both deliberate. The region is a viewport rect
// in CSS pixels with y growing DOWNWARD (`page.screenshot({ scale: "css" })`
// shares the canvas' coordinate space — it is `position: fixed; inset: 0`),
// where the framebuffer read bottom-up. And the canvas' ink arrives composited
// over the ending's black ground instead of carrying its own alpha, so a
// luminance gate replaces the alpha gate: the ground sits under luminance 16 and
// the ink's mass past 176, and INK_LUMINANCE stands between them.
const INK_LUMINANCE = 96;

// One readback: locate the deer by the centroid of its rendered ink, then bound
// a window around that cluster and count the ink inside it. Only the deer and
// the page's own thin chrome clear the gate on that black ground; measured with
// the canvas taken out of the composite, the chrome's own mass is ~5 600 px
// against the frame's 77k–98k, and inside the located window it is ~1 070 of
// ~70 300 — the centroid tracks the deer, not the frame. Attribution lives in
// the region, never in a whole-frame aggregate.
async function measureDeerRegion(page: Page): Promise<{ region: CanvasRegion; ink: number }> {
  const { width, height, rgba } = await readScreenshotPixels(page);
  let sumX = 0;
  let sumY = 0;
  let mass = 0;
  for (let index = 0; index < width * height; index += 1) {
    if (luminanceAt(rgba, index * 4) <= INK_LUMINANCE) continue;
    sumX += index % width;
    sumY += Math.floor(index / width);
    mass += 1;
  }
  if (mass === 0) return { region: { x: 0, y: 0, width, height }, ink: 0 };
  const regionWidth = Math.round(width * 0.55);
  const regionHeight = Math.round(height * 0.7);
  const x = Math.max(0, Math.min(width - regionWidth, Math.round(sumX / mass - regionWidth / 2)));
  const y = Math.max(0, Math.min(height - regionHeight, Math.round(sumY / mass - regionHeight / 2)));
  let ink = 0;
  for (let row = y; row < y + regionHeight; row += 1) {
    for (let col = x; col < x + regionWidth; col += 1) {
      if (luminanceAt(rgba, (row * width + col) * 4) > INK_LUMINANCE) ink += 1;
    }
  }
  return { region: { x, y, width: regionWidth, height: regionHeight }, ink };
}

// Bounded readback of the already-located deer window, so an endpoint check can
// only count ink where the deer was — a regression that drops the deer cannot be
// masked by ink elsewhere on the frame. The clip IS the bound: nothing outside
// the window is ever decoded.
async function regionInk(page: Page, region: CanvasRegion): Promise<number> {
  const { rgba } = await readScreenshotPixels(page, region);
  let ink = 0;
  for (let offset = 0; offset < rgba.length; offset += 4) {
    if (luminanceAt(rgba, offset) > INK_LUMINANCE) ink += 1;
  }
  return ink;
}

test("pre-split fallback baseline: ending", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  let coreRequests = 0;
  await page.route("**/assets/three-core-*.js", (route) => {
    coreRequests += 1;
    return route.abort();
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
  // Causality: the fallback exists because the aborted core chunk was intercepted,
  // not because some unrelated startup error normalized to the same DOM state.
  expect(coreRequests).toBeGreaterThan(0);

  await scrollToEnd(page);
  await expect(page.locator(".site-footer")).toBeInViewport();
  await expect(page).toHaveScreenshot(["visual-baselines", "ending-fallback.png"], {
    animations: "disabled",
    caret: "hide",
    maxDiffPixels: 0,
  });
});
test("removed systems stay removed", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  await expect(page.locator("[data-patch-current]")).toHaveCount(0);
  await expect(page.locator(".contact-glyph-field")).toHaveCount(0);
  await expect(page.locator(".contact-glyph-basin")).toHaveCount(0);
  // 2026-07-16 night (N8): the footer's terminal window box is gone — the diff
  // header is a plain hairline block in the case-footer grammar.
  await expect(page.locator(".ending-terminal")).toHaveCount(0);
  await expect(page.locator(".ending-header .term-window__title")).toHaveCount(0);
  await expect(page.locator(".ending-header .term-window__corner")).toHaveCount(0);
});

test("an open case study keeps the ending inert", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);
  await expect(page.locator("html")).toHaveAttribute("data-case-open", "true");

  // Even scrolled to the absolute bottom, a case study owning the viewport keeps
  // the footer inert so the ending scrub can never steal focus behind the dialog.
  await scrollToEnd(page);
  const footer = page.locator(".site-footer");
  await expect.poll(() => footer.evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Site footer is unavailable.");
    return element.inert;
  })).toBe(true);
  // The DOM inertness is only half the gate: assert the scene's own ending
  // controller output stays parked at "away". A broken case-motion handoff would
  // enable the ending behind the dialog, and its self-driven dwell would advance
  // off "away" well within this window — the footer would stay inert regardless.
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "away");
  await page.waitForTimeout(2_000);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "away");
  await expect(page.locator("html")).toHaveAttribute("data-ending-progress", "0.000");
});

test("ending scrub waits for a consumed frame", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/");
  await waitForExperience(page);

  errors.length = 0;
  for (const fraction of [1, 0.85, 0.7, 0.6, 0.7, 0.85, 1]) {
    await scrollToFractionAndConsume(page, fraction);
  }

  await expect(page.locator("#experience-canvas")).toBeVisible();
  expect(errors).toEqual([]);
});

test("reverse morph preserves endpoint pixels", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);

  await expect.poll(async () => {
    const progress = await page.locator("html").getAttribute("data-ending-progress");
    return Number(progress ?? "0");
  }, { timeout: 5_000 }).toBeGreaterThan(0.1);

  // Locate the deer once and record the ink inside its own window. This is the
  // endpoint the reverse morph must restore; nothing outside the deer counts.
  const deer = await measureDeerRegion(page);
  expect(deer.ink).toBeGreaterThan(2_000);

  const beforeInterrupt = await page.locator("html").getAttribute("data-ending-progress");
  await scrollToFraction(page, 0.98);
  // DOM markers — not pixel readbacks — synchronize the interrupt and the return:
  // progress falls back off its peak and the machine settles onto the deer.
  await expect.poll(async () => {
    const progress = await page.locator("html").getAttribute("data-ending-progress");
    return Number(progress ?? "0");
  }).toBeLessThan(Number(beforeInterrupt ?? "1"));
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "away", {
    timeout: 2_000,
  });

  // A single bounded readback of the same deer window proves the endpoint pixels
  // came back — the deer reassembled where it was, not merely that the frame is
  // still busy somewhere.
  await waitForConsumedEndingFrame(page);
  const recovered = await regionInk(page, deer.region);
  expect(recovered).toBeGreaterThan(deer.ink * 0.55);
});

test("pending wolf never publishes success", async ({ page }) => {
  let wolfRequests = 0;
  let releaseWolf!: () => void;
  const wolfSettled = new Promise<void>((resolve) => { releaseWolf = resolve; });
  await page.route("**/3d/wolf_head.glb", async (route) => {
    wolfRequests += 1;
    await wolfSettled;
    await route.continue();
  });
  await page.goto("/");
  await waitForExperience(page);
  // The held wolf route actually intercepted the fetch; the pending behavior below
  // is caused by a real in-flight asset, not a stale glob that never matched.
  await expect.poll(() => wolfRequests).toBeGreaterThan(0);

  await scrollToEnd(page);
  // While the wolf asset is unresolved the ending controller stays parked at
  // "away" and can never publish the applied wolf state.
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "away");
  await page.waitForTimeout(1_500);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "away");
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-state", "wolf");
  releaseWolf();
});

test("wolf asset settlement requests an otherwise idle frame", async ({ page }) => {
  let wolfRequests = 0;
  let releaseWolf!: () => void;
  const wolfSettled = new Promise<void>((resolve) => { releaseWolf = resolve; });
  await page.route("**/3d/wolf_head.glb", async (route) => {
    wolfRequests += 1;
    await wolfSettled;
    await route.continue();
  });
  await page.goto("/");
  await waitForExperience(page);
  await expect.poll(() => wolfRequests).toBeGreaterThan(0);

  await scrollToEnd(page);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "away");
  releaseWolf();
  // Settling the held asset must itself schedule a frame from the idle state so
  // the dwell can begin — the transition off "away" is that frame's observable.
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", /^(waiting|morphing)$/, {
    timeout: 3_000,
  });
});

test("hidden time does not advance ending dwell", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", /^(waiting|morphing)$/);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-state", "wolf", {
    timeout: 2_500,
  });
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-state", "wolf");
});

test("first visible frame starts a fresh ending dwell", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "waiting", {
    timeout: 2_500,
  });
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  // Becoming visible resets and restarts the dwell — no early fire on the first
  // frame back.
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "waiting");
  // The fresh dwell must actually run to completion: a returning visitor reaches
  // the applied wolf, not a stranded deer.
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "wolf", {
    timeout: 7_000,
  });
  await expect(page.locator("html")).toHaveAttribute("data-ending-applied", "true", {
    timeout: 3_000,
  });
});

test("wolf load failure keeps deer and publishes failure", async ({ page }) => {
  let wolfRequests = 0;
  await page.route("**/3d/wolf_head.glb", (route) => {
    wolfRequests += 1;
    return route.abort();
  });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "asset-failed");
  // The asset-failed state is caused by the aborted wolf fetch, not by an unrelated
  // load path degrading to the same visible outcome.
  expect(wolfRequests).toBeGreaterThan(0);
  await expect(page.locator("html")).toHaveAttribute("data-ending-progress", "0.000");
  await expect(page.locator("[data-footer-status]")).toHaveText("wolf asset unavailable / deer retained");
});

test("ending dispose removes its morph property and datasets", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);
  // Precondition: the ending is genuinely live before disposal — a dwelling state,
  // a published progress reading, and the morph custom property are all present.
  // Without this the removal assertions below could pass on an ending that never
  // ran.
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", /^(waiting|morphing)$/);
  await expect(page.locator("html")).toHaveAttribute("data-ending-progress", /^\d/);
  await expect.poll(() => page.locator("html").evaluate((root) =>
    root.style.getPropertyValue("--ending-morph"))).not.toBe("");

  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-state");
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-progress");
  await expect.poll(() => page.locator("html").evaluate((root) =>
    root.style.getPropertyValue("--ending-morph"))).toBe("");
  // Disposal also detached the band-measure listener: a late measure event can no
  // longer republish ending state onto the disposed root.
  await page.evaluate(() => dispatchEvent(new CustomEvent("b4r7x:ending-band-measure", { detail: "late" })));
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-band");
});

test("live context loss clears the ending and shows the fallback", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);
  // Precondition: a live ending owns the root before the running context dies —
  // this is the post-start path the import-failure baseline can never reach.
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", /^(waiting|morphing)$/);
  await expect(page.locator("html")).toHaveAttribute("data-ending-progress", /^\d/);

  const lostContext = await page.locator("#experience-canvas").evaluate((element) => {
    if (!(element instanceof HTMLCanvasElement)) return false;
    const context = element.getContext("webgl2") ?? element.getContext("webgl");
    const extension = context?.getExtension("WEBGL_lose_context");
    extension?.loseContext();
    return extension !== null && extension !== undefined;
  });
  expect(lostContext).toBe(true);

  // The runtime fallback reconciles the dead canvas with the ending it had begun:
  // readiness flips, the canvas hides, the DOM fallback shows, and every stale
  // ending marker and the morph property are cleared.
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
  await expect(page.locator("#experience-canvas")).toBeHidden();
  await expect(page.locator(".fallback-form")).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-state");
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-progress");
  await expect.poll(() => page.locator("html").evaluate((root) =>
    root.style.getPropertyValue("--ending-morph"))).toBe("");
});
