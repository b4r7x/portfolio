import { expect, test, type Page } from "@playwright/test";
import { waitForExperience } from "../helpers/experience";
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

// One readback: locate the deer by the centroid of its rendered ink, then bound
// a window around that cluster and count the ink inside it. The canvas is drawn
// with an alpha channel, so only the deer's own particles clear the alpha gate —
// the centroid tracks the deer, not the frame. Attribution lives in the region,
// never in a whole-frame aggregate.
async function measureDeerRegion(page: Page): Promise<{ region: CanvasRegion; ink: number }> {
  return page.evaluate(() => new Promise<{ region: CanvasRegion; ink: number }>((resolve, reject) => {
    requestAnimationFrame(() => {
      const canvas = document.querySelector("#experience-canvas");
      if (!(canvas instanceof HTMLCanvasElement)) {
        reject(new Error("The experience canvas is missing."));
        return;
      }
      const gl = canvas.getContext("webgl2");
      if (gl === null) {
        reject(new Error("WebGL2 is unavailable."));
        return;
      }
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let sumX = 0;
      let sumY = 0;
      let mass = 0;
      for (let index = 0; index < width * height; index += 1) {
        const offset = index * 4;
        if (pixels[offset + 3] <= 12) continue;
        const luminance = pixels[offset] * 0.2126 + pixels[offset + 1] * 0.7152 + pixels[offset + 2] * 0.0722;
        if (luminance >= 220) continue;
        sumX += index % width;
        sumY += Math.floor(index / width);
        mass += 1;
      }
      if (mass === 0) {
        resolve({ region: { x: 0, y: 0, width, height }, ink: 0 });
        return;
      }
      const regionWidth = Math.round(width * 0.55);
      const regionHeight = Math.round(height * 0.7);
      const x = Math.max(0, Math.min(width - regionWidth, Math.round(sumX / mass - regionWidth / 2)));
      const y = Math.max(0, Math.min(height - regionHeight, Math.round(sumY / mass - regionHeight / 2)));
      let ink = 0;
      for (let row = y; row < y + regionHeight; row += 1) {
        for (let col = x; col < x + regionWidth; col += 1) {
          const offset = (row * width + col) * 4;
          if (pixels[offset + 3] <= 12) continue;
          const luminance = pixels[offset] * 0.2126 + pixels[offset + 1] * 0.7152 + pixels[offset + 2] * 0.0722;
          if (luminance < 220) ink += 1;
        }
      }
      resolve({ region: { x, y, width: regionWidth, height: regionHeight }, ink });
    });
  }));
}

// Bounded readback of the already-located deer window, so an endpoint check can
// only count ink where the deer was — a regression that drops the deer cannot be
// masked by ink elsewhere on the frame.
async function regionInk(page: Page, region: CanvasRegion): Promise<number> {
  return page.evaluate((bounds) => new Promise<number>((resolve, reject) => {
    requestAnimationFrame(() => {
      const canvas = document.querySelector("#experience-canvas");
      if (!(canvas instanceof HTMLCanvasElement)) {
        reject(new Error("The experience canvas is missing."));
        return;
      }
      const gl = canvas.getContext("webgl2");
      if (gl === null) {
        reject(new Error("WebGL2 is unavailable."));
        return;
      }
      const pixels = new Uint8Array(bounds.width * bounds.height * 4);
      gl.readPixels(bounds.x, bounds.y, bounds.width, bounds.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let ink = 0;
      for (let index = 0; index < bounds.width * bounds.height; index += 1) {
        const offset = index * 4;
        if (pixels[offset + 3] <= 12) continue;
        const luminance = pixels[offset] * 0.2126 + pixels[offset + 1] * 0.7152 + pixels[offset + 2] * 0.0722;
        if (luminance < 220) ink += 1;
      }
      resolve(ink);
    });
  }), region);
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
