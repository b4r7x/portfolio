import { expect, test, type Page } from "@playwright/test";
import {
  pinScrollY,
  waitForExperience,
  waitForWebGLCopy,
} from "../helpers/experience";
import { ownedApplicationState } from "./lifecycle-helpers";

async function journeyAnchors(page: Page): Promise<readonly number[]> {
  return page.evaluate(() => {
    const maximum = document.documentElement.scrollHeight - innerHeight;
    const nodes = Array.from(document.querySelectorAll("[data-journey]"));
    return nodes.map((node, index) => {
      if (!(node instanceof HTMLElement)) throw new Error("Invalid journey node.");
      if (index === 0) return 0;
      if (index === nodes.length - 1) return maximum;
      const bounds = node.getBoundingClientRect();
      return Math.max(
        0,
        Math.min(maximum, scrollY + bounds.top + bounds.height / 2 - innerHeight / 2),
      );
    });
  });
}

async function readCanvasLuminance(page: Page): Promise<{
  readonly mean: number;
  readonly brightRatio: number;
  readonly opaquePixels: number;
}> {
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
      let total = 0;
      let bright = 0;
      let opaquePixels = 0;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        if (pixels[offset + 3] <= 12) continue;
        const luminance = pixels[offset] * 0.2126
          + pixels[offset + 1] * 0.7152
          + pixels[offset + 2] * 0.0722;
        total += luminance;
        bright += luminance > 180 ? 1 : 0;
        opaquePixels += 1;
      }
      resolve({
        mean: total / Math.max(1, opaquePixels),
        brightRatio: bright / Math.max(1, opaquePixels),
        opaquePixels,
      });
    });
  }));
}
test("root serves the final experience with browseable semantic content", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  await expect(page).toHaveTitle("b4r7x — Bartek Wojtczak");
  await expect(page.locator("#experience-canvas")).toBeVisible();
  await expect(page.locator("[data-journey-copy][inert]")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Interfaces, engines, open source." })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Email" })).toHaveCount(1);
});

test("local Unicode fallback keeps optional copy off third-party CDNs", async ({ page, baseURL }) => {
  test.setTimeout(45_000);
  if (baseURL === undefined) throw new Error("A baseURL is required for the network policy check.");
  const sameOrigin = new URL(baseURL).host;
  const thirdPartyRequests: string[] = [];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.host === sameOrigin || url.protocol === "data:" || url.protocol === "blob:") {
      await route.continue();
      return;
    }
    thirdPartyRequests.push(url.href);
    await route.abort();
  });

  await page.goto("/");
  await waitForExperience(page);
  await waitForWebGLCopy(page);

  expect(thirdPartyRequests).toEqual([]);
  await expect(page.locator("html")).toHaveAttribute("data-webgl-copy-ready", "true");
  await expect(page.locator("#experience-canvas")).toBeVisible();
});

test("a blocked optional copy font cannot block the core experience", async ({ page }, testInfo) => {
  testInfo.setTimeout(40_000);
  let fontRequests = 0;
  await page.route("**/troika-unicode/**", async (route) => {
    fontRequests += 1;
    await route.abort();
  });
  await page.route("https://cdn.jsdelivr.net/**", (route) => route.abort());

  await page.goto("/");
  await waitForExperience(page);

  await expect.poll(() => fontRequests, { timeout: 20_000 }).toBeGreaterThan(0);
  await expect.poll(() => page.locator("[data-webgl-copy]").count(), { timeout: 20_000 }).toBe(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-webgl-copy-ready", "true");
  await expect(page.locator("#experience-canvas")).toBeVisible();
  await expect(page.locator(".fallback-form")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Interfaces, engines, open source." })).toBeVisible();
});

test("context loss cancels a pending optional copy font", async ({ page }) => {
  let fontRequests = 0;
  await page.route("**/troika-unicode/**", async (route) => {
    fontRequests += 1;
    await route.abort();
  });
  await page.route("https://cdn.jsdelivr.net/**", async (route) => {
    await route.abort();
  });

  await page.goto("/");
  await waitForExperience(page);
  await expect.poll(() => fontRequests, { timeout: 8_000 }).toBeGreaterThan(0);

  await page.locator("#experience-canvas").dispatchEvent("webglcontextlost");
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
  await expect(page.locator("[data-webgl-copy]")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-webgl-copy-ready", "true");
  await expect(page.locator(".fallback-form")).toBeVisible();
});

test("pre-split fallback baseline: index", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/assets/three-core-*.js", (route) => route.abort());
  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
  await expect(page).toHaveScreenshot(["visual-baselines", "index-fallback.png"], {
    animations: "disabled",
    caret: "hide",
    maxDiffPixels: 0,
  });
});

test("pre-split fallback baseline: open case", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/assets/three-core-*.js", (route) => route.abort());
  await page.goto("/?project=diffgazer");

  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page).toHaveScreenshot(["visual-baselines", "case-fallback.png"], {
    animations: "disabled",
    caret: "hide",
    maxDiffPixels: 0,
  });
});

test("the paper transition clears copy and recolors the deer with the theme", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await expect.poll(() => page.locator("html").getAttribute("data-intro-state"), {
    timeout: 15_000,
  }).toBe("settled");
  const anchors = await journeyAnchors(page);
  await pinScrollY(
    page,
    (anchors[0] ?? 0) + ((anchors[1] ?? 0) - (anchors[0] ?? 0)) * 0.55,
  );

  await expect.poll(() =>
    page.locator("[data-journey-copy]").evaluateAll(
      (copies) => copies.slice(0, 2).map((copy) => Number(getComputedStyle(copy).opacity)),
    ),
  ).toEqual([0, 0]);

  // Poll like the copy-opacity check above: the inversion is damped, so a
  // one-shot read right after the scroll jump races the animation under load.
  await expect.poll(() =>
    page.locator("html").evaluate((root) =>
      getComputedStyle(root).getPropertyValue("--page-bg"),
    ),
  ).toMatch(/rgb\(2[2-4]\d 2[2-4]\d 2[2-4]\d\)/);

  const luminance = await readCanvasLuminance(page);
  expect(luminance.opaquePixels).toBeGreaterThan(10_000);
  expect(luminance.mean).toBeLessThan(80);
  expect(luminance.brightRatio).toBeLessThan(0.002);
});

test("light sections invert semantic project copy through difference compositing", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  const anchors = await journeyAnchors(page);
  await pinScrollY(page, anchors[3] ?? 0);

  const label = page.locator("[data-directory-project] strong").first();
  await expect.poll(() => label.evaluate((element) => getComputedStyle(element).color))
    .toBe("rgb(255, 255, 255)");
  await expect(page.locator(".work-intro__copy")).toHaveCSS("mix-blend-mode", "difference");
});

test("context loss clears a stale material preview from the chrome readout", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);

  const mode = page.locator("[data-chrome-mode]");
  const restingMode = (await mode.textContent())?.trim() ?? "";
  const previewMode = restingMode === "wire" ? "solid" : "wire";
  await page.evaluate((detail) => {
    window.dispatchEvent(new CustomEvent("b4r7x:material-preview", { detail }));
  }, previewMode);
  await expect(mode).toHaveText(previewMode);

  await page.locator("#experience-canvas").dispatchEvent("webglcontextlost");
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");

  // The fallback published a null preview, so scroll updates own the readout
  // again instead of the stale preview mode surviving the dead scene.
  const anchors = await journeyAnchors(page);
  await pinScrollY(page, anchors[2] ?? 320);
  await pinScrollY(page, 0);
  await expect(mode).toHaveText(restingMode);
});

test("WebGL context loss restores readable DOM copy and the fallback form", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  await page.locator("#experience-canvas").dispatchEvent("webglcontextlost");
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
  await expect(page.locator("#experience-canvas")).toBeHidden();
  await expect(page.locator(".fallback-form")).toBeVisible();
  // Fallback is terminal: the trail publishes direct, and later pointer or
  // visibility events cannot revive interactive GPU work on the dead renderer.
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  await page.mouse.move(720, 450);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  // The h1 remains the public positioning statement; assert it stays readable.
  const heroHeading = page.getByRole("heading", { name: "Software, open source and independent work." });
  await expect(heroHeading).toBeVisible();
  await expect(heroHeading).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
  const materialButton = page.locator('[data-material-mode="solid"]');
  const materialStatus = page.locator("[data-material-status]");
  await expect(materialButton).toBeDisabled();
  await expect(materialStatus).toHaveText("WebGL unavailable / projects remain available");
  await materialButton.dispatchEvent("pointerover");
  await page.locator(".material-switcher").dispatchEvent("pointerleave");
  await expect(materialStatus).toHaveText("WebGL unavailable / projects remain available");

  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
  });
  const baseline = await ownedApplicationState(page);
  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    const cycleEntry = `${entry.src}?application-cycle=fallback`;
    await import(/* @vite-ignore */ cycleEntry);
  });
  await waitForExperience(page);
  const didLoseContext = await page.locator("#experience-canvas").evaluate((element) => {
    if (!(element instanceof HTMLCanvasElement)) return false;
    const context = element.getContext("webgl2") ?? element.getContext("webgl");
    const extension = context?.getExtension("WEBGL_lose_context");
    extension?.loseContext();
    return extension !== null && extension !== undefined;
  });
  expect(didLoseContext).toBe(true);
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
  await expect(page.locator(".fallback-form")).toBeVisible();
  await expect(heroHeading).toBeVisible();
  await expect(heroHeading).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
  await expect(page.locator("[data-material-mode]:disabled")).toHaveCount(4);
  await expect(materialStatus).toHaveText("WebGL unavailable / projects remain available");
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
  expect(await ownedApplicationState(page)).toEqual(baseline);
});

for (const [failure, pattern] of [
  ["initial GLB", "**/3d/deer-particles.glb"],
  ["Three.js chunk", "**/assets/three-core-*.js"],
] as const) {
  test(`project routes remain usable when the ${failure} fails`, async ({ page }) => {
    await page.route(pattern, (route) => route.abort());
    await page.goto("/?project=diffgazer");

    await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
    await expect(page.locator("#case-view")).toBeVisible();
    await expect(page.locator("#case-title")).toHaveText("Diffgazer");
    await page.locator("[data-case-close]").click();
    await expect(page.locator("#case-view")).toBeHidden();
    await expect(page.locator('[data-case-trigger="diffgazer"]')).toBeFocused();
  });
}
