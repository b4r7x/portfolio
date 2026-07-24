import { expect, test } from "@playwright/test";
import { pinScrollY, settleIntroForRootScroll, waitForExperience } from "../helpers/experience";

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

test("real delayed GLB cancellation cannot activate the scene", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let glbRequests = 0;
  await page.route("**/3d/wolf_head.glb", async (route) => {
    glbRequests += 1;
    await gate;
    await route.continue();
  });

  await page.goto("/");
  await expect.poll(() => glbRequests).toBeGreaterThan(0);
  // Retain the soon-retired boot's ownership identity, then import a replacement
  // that disposes it and takes ownership while its wolf GLB is still held.
  const currentOwnsPage = await page.evaluate(async () => {
    const ownerKey = Symbol.for("b4r7x.application-owner");
    const retired: unknown = Reflect.get(window, ownerKey);
    Reflect.set(window, Symbol.for("b4r7x.delayed-glb-retired-owner"), retired);
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    await import(/* @vite-ignore */ `${entry.src}?application-cycle=delayed-glb`);
    const current: unknown = Reflect.get(window, ownerKey);
    Reflect.set(window, Symbol.for("b4r7x.delayed-glb-current-owner"), current);
    return typeof current === "object" && current !== null
      && typeof Reflect.get(current, "dispose") === "function";
  });
  expect(currentOwnsPage).toBe(true);

  // Release the retired boot's held wolf GLB. Its settled completion must not
  // seize ownership from, replace, or dispose the current owner.
  release();
  await waitForExperience(page);
  const ownership = await page.evaluate(() => {
    const current: unknown = Reflect.get(window, Symbol.for("b4r7x.application-owner"));
    const retired: unknown = Reflect.get(window, Symbol.for("b4r7x.delayed-glb-retired-owner"));
    const currentAtImport: unknown = Reflect.get(window, Symbol.for("b4r7x.delayed-glb-current-owner"));
    return {
      currentUnchanged: current === currentAtImport,
      retiredNeverSeized: current !== retired,
      currentIsDisposable: typeof current === "object" && current !== null
        && typeof Reflect.get(current, "dispose") === "function",
    };
  });
  expect(ownership).toEqual({
    currentUnchanged: true,
    retiredNeverSeized: true,
    currentIsDisposable: true,
  });
  await expect(page.locator("#experience-canvas")).toBeVisible();
  await settleIntroForRootScroll(page);
  const endingTarget = await page.evaluate(() =>
    Math.max(0, document.documentElement.scrollHeight - innerHeight));
  await pinScrollY(page, endingTarget);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "wolf", { timeout: 10_000 });
});

test("a delayed enhancement from a retired application never invokes its factory", async ({ page }) => {
  let release!: () => void;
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
  release();

  await expect.poll(() => page.evaluate(() => Reflect.get(window, "__delayedEnhancementCalls"))).toBe(1);
  await expect(page.locator("[data-case-drain]")).toHaveAttribute("data-delayed-enhancement", "current");
  await expect(page.locator("#case-title")).toHaveText("Diffgazer");
});
