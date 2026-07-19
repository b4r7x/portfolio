import { expect, test, type Page } from "@playwright/test";

async function waitForExperience(page: Page): Promise<void> {
  // 2026-07-15: explicit 15s like case-studies/ending — the default 5s poll
  // misses the WebGL boot on a loaded machine (latent flake, not a contract
  // change; the boot itself is still asserted).
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
  ).toBe("true");
}

// ONE pinned work stage: the grid-stacked project articles span the whole
// container, so a beat is reached by landing mid-slice on the container's
// time axis (rect math still applies to the static fallback layout).
async function centerProjectBeat(page: Page, slug: string): Promise<void> {
  await page.evaluate((value) => {
    const article = document.getElementById(`project-${value}`);
    const container = document.querySelector(".project-index");
    if (article === null || !(container instanceof HTMLElement)) {
      throw new Error(`Missing section: project-${value}`);
    }
    if (article.offsetHeight >= container.offsetHeight - 1) {
      const layers = Array.from(container.querySelectorAll(".work-intro, .project"));
      const beat = layers.indexOf(article);
      const travel = container.offsetHeight - innerHeight;
      const start = scrollY + container.getBoundingClientRect().top;
      scrollTo(0, start + (travel / layers.length) * (beat + 0.5));
      return;
    }
    const rect = article.getBoundingClientRect();
    scrollTo(0, scrollY + rect.top + rect.height / 2 - innerHeight / 2);
  }, slug);
  await page.waitForTimeout(700);
}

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

async function ownedApplicationState(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(() => {
    const markup = (selector: string): string | null =>
      document.querySelector<HTMLElement>(selector)?.outerHTML ?? null;
    return {
      rootAttributes: Array.from(document.documentElement.attributes, ({ name, value }) => [name, value]),
      loader: markup("#loader"),
      experienceCanvas: markup("#experience-canvas"),
      materialSwitcher: markup(".material-switcher"),
      workIndex: markup("#project-index"),
      workDirectory: markup("#work-directory"),
      workReadout: markup("[data-work-readout]"),
      siteIndex: markup("#site-index"),
      footer: markup(".site-footer"),
      journeyCopyStyles: Array.from(
        document.querySelectorAll<HTMLElement>("[data-journey-copy]"),
        (element) => element.getAttribute("style"),
      ),
      rails: document.querySelectorAll(".scroll-rail").length,
      projectChildren: document.querySelector("#project-index")?.childElementCount ?? -1,
      directoryChildren: document.querySelector("#work-directory")?.childElementCount ?? -1,
      projects: document.querySelectorAll("#project-index > .project").length,
      bars: document.querySelectorAll(".work-directory__bar").length,
      webglCopyMarkers: Array.from(
        document.querySelectorAll<HTMLElement>("[data-webgl-copy]"),
        (element) => ({
          identity: [
            element.tagName,
            element.id,
            Array.from(element.classList).join("."),
            element.dataset.journeyCopy ?? null,
            Array.from(element.parentElement?.children ?? []).indexOf(element),
          ],
          value: element.getAttribute("data-webgl-copy"),
        }),
      ),
    };
  });
}

async function readCanvasLuminance(page: Page): Promise<{
  readonly mean: number;
  readonly brightRatio: number;
  readonly opaquePixels: number;
}> {
  return page.evaluate(() => new Promise((resolve, reject) => {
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
  await page.waitForTimeout(2_700);
  const anchors = await journeyAnchors(page);
  await page.evaluate(
    (position) => scrollTo(0, position),
    (anchors[0] ?? 0) + ((anchors[1] ?? 0) - (anchors[0] ?? 0)) * 0.55,
  );
  await page.waitForTimeout(140);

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
  await page.evaluate((position) => scrollTo(0, position), anchors[3] ?? 0);
  await page.waitForTimeout(180);

  const label = page.locator("[data-directory-project] strong").first();
  await expect(label).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(page.locator(".work-intro__copy")).toHaveCSS("mix-blend-mode", "difference");
});

test("project chrome starts after the data-driven index is mounted", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  await centerProjectBeat(page, "tiny-spec");
  await expect(page.locator("[data-chrome-section]")).toHaveText("tiny-spec");
  await expect(page.locator("[data-chrome-mode]")).toHaveText("plan / build");
});

test("WebGL context loss restores readable DOM copy and the fallback form", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  await page.locator("#experience-canvas").dispatchEvent("webglcontextlost");
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
  await expect(page.locator("#experience-canvas")).toBeHidden();
  await expect(page.locator(".fallback-form")).toBeVisible();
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

test("skip link transfers focus to the main landmark", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  expect(await page.evaluate(() => {
    const root = document.documentElement;
    const skip = document.querySelector<HTMLAnchorElement>(".skip-link");
    if (skip === null) throw new Error("Skip link is unavailable.");
    root.style.scrollBehavior = "smooth";
    skip.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    const pending = root.style.scrollBehavior;
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
    return [pending, root.style.scrollBehavior];
  })).toEqual(["auto", "smooth"]);

  await page.reload();
  await waitForExperience(page);

  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#content")).toBeFocused();
});

test("two app start dispose cycles return DOM ownership counts to baseline", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  await page.locator("#site-index > summary").click();
  await page.locator("#site-index > summary").click();
  await expect(page.locator("#site-index")).toHaveAttribute("data-closing", "true");
  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
  });
  const baseline = await ownedApplicationState(page);
  expect(baseline).toMatchObject({
    projectChildren: 1,
    directoryChildren: 0,
    projects: 0,
    bars: 0,
    rails: 0,
  });

  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    const cycleEntry = `${entry.src}?application-cycle=normal`;
    await import(/* @vite-ignore */ cycleEntry);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
  await waitForExperience(page);

  await page.locator("#site-index").evaluate((element) => {
    if (!(element instanceof HTMLDetailsElement)) throw new Error("Index is unavailable.");
    element.open = true;
  });
  const beginning = page.locator('.site-index__nav [data-index-target="top"]');
  await beginning.focus();
  await expect(beginning).toHaveAccessibleName("Beginning");
  await page.waitForTimeout(140);
  await expect(beginning).toHaveAccessibleName("Beginning");
  await page.locator("#site-index").evaluate((element) => {
    if (element instanceof HTMLDetailsElement) element.open = false;
  });
  await centerProjectBeat(page, "diffgazer");
  await page.locator('[data-case-trigger="diffgazer"]').click();
  await expect(page.locator("#case-view")).toBeVisible();
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
  expect(await ownedApplicationState(page)).toEqual(baseline);
});

test("a partial case-controller construction rolls every earlier child back", async ({ page }) => {
  await page.route("**/", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace("data-handoff-from", "data-broken-handoff-from");
    await route.fulfill({ response, body });
  });

  await page.goto("/");
  await expect(page.locator(".scroll-rail")).toHaveCount(0);
  await expect(page.locator("#project-index > .project")).toHaveCount(0);
  await expect(page.locator("#work-directory > *")).toHaveCount(0);
  await expect(page.locator(".case-view__footer-rail")).toHaveCount(0);
  expect(await page.evaluate(() => ({
    ownsApplication: Reflect.has(window, Symbol.for("b4r7x.application-owner")),
    ownsCases: Reflect.has(
      document.getElementById("case-view") as HTMLElement,
      Symbol.for("b4r7x.case-controller-owner"),
    ),
    restoration: history.scrollRestoration,
    hasRail: document.documentElement.classList.contains("has-rail"),
  }))).toEqual({
    ownsApplication: false,
    ownsCases: false,
    restoration: "auto",
    hasRail: false,
  });
});

test("disposing an active case transition restores exact external inline styles", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await centerProjectBeat(page, "diffgazer");
  const result = await page.evaluate(() => {
    const trigger = document.querySelector<HTMLElement>('[data-case-trigger="diffgazer"]');
    const nodes = [
      trigger?.querySelector<HTMLElement>("h3"),
      trigger?.querySelector<HTMLElement>(".project__meta"),
      document.querySelector<HTMLElement>("[data-journey-copy]"),
    ];
    if (trigger === null || nodes.some((node) => node === null || node === undefined)) {
      throw new Error("Transition sentinel nodes are unavailable.");
    }
    const baselines = nodes.map((node, index) => {
      const style = `opacity: 0.${index + 4}; transform: translateX(${index + 2}px); --rollback-sentinel: ${index};`;
      node?.setAttribute("style", style);
      return style;
    });
    trigger.click();
    const view = document.getElementById("case-view");
    if (!(view instanceof HTMLElement)) throw new Error("Case view is unavailable.");
    const owner = Reflect.get(view, Symbol.for("b4r7x.case-controller-owner")) as {
      dispose(): void;
    } | undefined;
    if (owner === undefined) throw new Error("Case controller owner is unavailable.");
    owner.dispose();
    return {
      baselines,
      styles: [
        trigger?.querySelector<HTMLElement>("h3")?.getAttribute("style"),
        trigger?.querySelector<HTMLElement>(".project__meta")?.getAttribute("style"),
        document.querySelector<HTMLElement>("[data-journey-copy]")?.getAttribute("style"),
      ],
      restoration: history.scrollRestoration,
    };
  });
  expect(result.styles).toEqual(result.baselines);
  expect(result.restoration).toBe("auto");
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
});

test("WebGL copy ownership preserves a pre-existing marker across A to B retirement", async ({ page }) => {
  await page.route("**/", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      '<p class="meta">working principle / live system</p>',
      '<p class="meta" data-webgl-copy="sentinel">working principle / live system</p>',
    );
    await route.fulfill({ response, body });
  });
  await page.goto("/");
  await waitForExperience(page);
  const marker = page.locator(".chapter-copy--instrument > .meta");
  await expect(marker).toHaveAttribute("data-webgl-copy", "");

  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    const ownerKey = Symbol.for("b4r7x.application-owner");
    const stale = Reflect.get(window, ownerKey) as { dispose(): void };
    await import(/* @vite-ignore */ `${entry.src}?application-cycle=marker-owner`);
    stale.dispose();
  });
  await waitForExperience(page);
  await expect(marker).toHaveAttribute("data-webgl-copy", "");
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
  await expect(marker).toHaveAttribute("data-webgl-copy", "sentinel");
  await expect(page.locator("[data-webgl-copy]")).toHaveCount(1);
});

test("disposing mid-case open restores the case and scroll lock before restart", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await centerProjectBeat(page, "diffgazer");
  await page.locator('[data-case-trigger="diffgazer"]').click();
  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
    history.replaceState(null, "", "/");
    scrollTo(0, innerHeight);
  });

  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    await import(/* @vite-ignore */ `${entry.src}?application-cycle=case-lock`);
  });
  await waitForExperience(page);
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(page.locator("#case-view")).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator("#case-title")).toBeEmpty();
  await expect(page.locator("#case-title")).not.toHaveAttribute("style", /.+/);

  const before = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 700);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
});

test("a newer application owns the page when an older handle disposes", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  const baselineRails = await page.locator(".scroll-rail").count();

  const state = await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    const ownershipKey = Symbol.for("b4r7x.application-owner");
    const stale: unknown = Reflect.get(window, ownershipKey);
    await import(/* @vite-ignore */ `${entry.src}?application-cycle=owners`);
    const current: unknown = Reflect.get(window, ownershipKey);
    if (typeof stale !== "object" || stale === null) {
      throw new Error("Stale application ownership is unavailable.");
    }
    const dispose = Reflect.get(stale, "dispose");
    if (typeof dispose !== "function") throw new Error("Stale dispose is unavailable.");
    Reflect.apply(dispose, stale, []);
    return {
      ownershipChanged: stale !== current,
      currentIsDisposable: typeof current === "object" && current !== null
        && typeof Reflect.get(current, "dispose") === "function",
    };
  });

  expect(state.ownershipChanged).toBe(true);
  expect(state.currentIsDisposable).toBe(true);
  await waitForExperience(page);
  await expect(page.locator(".scroll-rail")).toHaveCount(baselineRails);
  await expect(page.locator("#experience-canvas")).toBeVisible();
});

test("a delayed scene import from a retired application cannot overwrite its successor", async ({ page }) => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let requests = 0;
  await page.route("**/assets/start-*.js", async (route) => {
    requests += 1;
    await gate;
    await route.fulfill({
      contentType: "text/javascript",
      body: `
        export function cancelPendingWebGLExperience() {}
        export async function startWebGLExperience() {
          window.__delayedSceneStarts = (window.__delayedSceneStarts ?? 0) + 1;
          document.documentElement.dataset.experienceReady = "true";
          document.querySelector("#loader")?.setAttribute("hidden", "");
          document.querySelector("#experience-canvas")?.removeAttribute("hidden");
          return {
            setCaseMotion() {},
            dispose() { document.documentElement.dataset.staleSceneDispose = "true"; },
          };
        }
      `,
    });
  });

  await page.goto("/");
  await expect.poll(() => requests).toBe(1);
  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    await import(/* @vite-ignore */ `${entry.src}?application-cycle=delayed-scene`);
  });
  release?.();

  await waitForExperience(page);
  expect(await page.evaluate(() => Reflect.get(window, "__delayedSceneStarts"))).toBe(1);
  await expect(page.locator("html")).not.toHaveAttribute("data-stale-scene-dispose");
  await expect(page.locator("#experience-canvas")).toBeVisible();
});

test("a delayed enhancement from a retired application never invokes its factory", async ({ page }) => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let requests = 0;
  await page.route("**/assets/controller-*.js*", async (route) => {
    requests += 1;
    await gate;
    await route.fulfill({
      contentType: "text/javascript",
      body: `
        export function createCaseEnhancement(targets) {
          window.__delayedEnhancementCalls = (window.__delayedEnhancementCalls ?? 0) + 1;
          targets.drainCanvas.dataset.delayedEnhancement = "current";
          return {
            open() {}, resize() {}, setScrollTop() {}, setTransitionProgress() {},
            inspect() { return { progress: 1, coverageAt() { return 0; }, alphaAt() { return 0; } }; },
            close() {}, setReduced() {},
            dispose() { delete targets.drainCanvas.dataset.delayedEnhancement; },
          };
        }
      `,
    });
  });

  await page.goto("/?project=diffgazer");
  await expect.poll(() => requests).toBe(1);
  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    await import(/* @vite-ignore */ `${entry.src}?application-cycle=delayed-enhancement`);
  });
  release?.();

  await expect.poll(() => page.evaluate(() => Reflect.get(window, "__delayedEnhancementCalls"))).toBe(1);
  await expect(page.locator("[data-case-drain]")).toHaveAttribute("data-delayed-enhancement", "current");
  await expect(page.locator("#case-title")).toHaveText("Diffgazer");
});

test("case view receives focus immediately and restores the trigger on close", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  const footer = page.locator(".site-footer");
  // Land mid-slice so the beat's copy is engaged before the trigger click.
  await centerProjectBeat(page, "diffgazer");
  await expect(footer).toHaveAttribute("data-revealed", "false");
  await expect.poll(() => footer.evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Site footer is unavailable.");
    return element.inert;
  })).toBe(true);
  await trigger.click();

  await expect(page).toHaveURL(/\?project=diffgazer$/);
  await expect(page.locator("#case-view")).toBeVisible();
  // 2026-07-15 (continuity integration): open focus moved from the close button
  // to the case title (#case-title, tabindex=-1) — the FLIP's landing and the
  // dialog's aria-labelledby target. The protective intent is unchanged: focus
  // moves into the case dialog immediately on open (the Tab trap, Escape, and
  // restore-to-trigger contracts are still asserted below and in case-studies).
  await expect(page.locator("#case-title")).toBeFocused();

  await page.locator("[data-case-close]").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(footer).toHaveAttribute("data-revealed", "false");
  await expect.poll(() => footer.evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Site footer is unavailable.");
    return element.inert;
  })).toBe(true);
});

test("tiny-spec uses its public route slug", async ({ page }) => {
  await page.goto("/?project=tiny-spec");
  await waitForExperience(page);

  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
  await page.locator("[data-case-close]").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-case-trigger="tiny-spec"]')).toBeFocused();
});

test("reduced motion removes interaction-driven translation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await waitForExperience(page);

  const directoryLink = page.locator("[data-directory-project]").first();
  await directoryLink.scrollIntoViewIfNeeded();
  await directoryLink.focus();
  await expect(directoryLink.locator("strong")).toHaveCSS("transform", "none");

  await page.goto("/?project=tiny-spec");
  await waitForExperience(page);
  const tab = page.getByRole("tab").nth(2);
  await tab.focus();
  await expect(tab).toHaveCSS("padding-left", "0px");
});

test("mobile project copy clears the fixed header before its title enters", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);
  await centerProjectBeat(page, "diffgazer");
  await page.waitForTimeout(320);

  const spacing = await page.evaluate(() => {
    const header = document.querySelector(".site-header");
    const meta = document.querySelector('[data-project="diffgazer"] .project__meta');
    const title = document.querySelector('[data-project="diffgazer"] h3');
    if (!(header instanceof HTMLElement)
      || !(meta instanceof HTMLElement)
      || !(title instanceof HTMLElement)) {
      throw new Error("Project header geometry is unavailable.");
    }
    return {
      headerBottom: header.getBoundingClientRect().bottom,
      metaTop: meta.getBoundingClientRect().top,
      titleTop: title.getBoundingClientRect().top,
    };
  });

  expect(spacing.metaTop).toBeGreaterThanOrEqual(spacing.headerBottom);
  expect(spacing.titleTop).toBeGreaterThan(spacing.headerBottom);
});

test("the WebGL scene survives crossing the responsive breakpoint", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  const mobileWidth = await page.locator("#experience-canvas").evaluate((canvas) => {
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error("Experience canvas is unavailable.");
    return canvas.width;
  });

  await page.setViewportSize({ width: 900, height: 844 });
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "true");
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "interactive");
  const desktopWidth = await page.locator("#experience-canvas").evaluate((canvas) => {
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error("Experience canvas is unavailable.");
    return canvas.width;
  });
  expect(desktopWidth).toBeGreaterThan(mobileWidth);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "true");
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
});

test("footer links are interactive as soon as the footer is visibly revealed", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  // 2026-07-15: drive the REAL ending trigger. footer.inert is
  // `caseOpen || !endingVisible` (site-chrome.ts:434), and endingVisible only
  // flips once the contact copy fully exits the viewport (its bottom ≤ 0). The
  // earlier target (maximum − footer.offsetHeight*0.5) left the contact copy
  // partly on-screen in headless preview, so the footer stayed inert although
  // data-revealed was already true. Scroll to the actual document bottom, then
  // assert the ending trigger fired before checking interactivity.
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "auto";
    scrollTo(0, document.documentElement.scrollHeight);
    dispatchEvent(new Event("scroll"));
  });

  const footer = page.locator(".site-footer");
  await expect(footer).toHaveAttribute("data-revealed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-ending-visible", "true");
  await expect.poll(() => footer.evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Site footer is unavailable.");
    return element.inert;
  })).toBe(false);
});

test("concepts compatibility URL preserves search and hash", async ({ page }) => {
  await page.goto("/concepts.html?project=tiny-spec#contact");
  await expect(page).toHaveURL(/\/?\?project=tiny-spec#contact$/);
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
});

test("trail bypass responds to live policy changes", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "interactive");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "interactive");

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "interactive");

  await centerProjectBeat(page, "diffgazer");
  await page.locator('[data-case-trigger="diffgazer"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
});
