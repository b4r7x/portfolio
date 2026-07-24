import { expect, test } from "@playwright/test";
import {
  clickCaseTrigger,
  waitForExperience,
  waitForIntroSettled,
  waitForWebGLCopy,
} from "../helpers/experience";
import {
  disposedLifecycleSnapshot,
  lifecycleResourceSnapshot,
  ownedApplicationState,
  retainCurrentDiagnostics,
  retiredRendererTextureCount,
} from "./lifecycle-helpers";

test("two real boot-dispose cycles restore the DOM", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await page.evaluate(() => window.dispatchEvent(new WheelEvent("wheel", { deltaY: 120 })));
  await waitForIntroSettled(page);

  // The field canvas has no authored inline size; capture that pristine baseline
  // before any open writes a pixel box, so teardown restoration is verifiable.
  const pristineFieldStyle = await page.locator("[data-index-field]")
    .evaluate((el) => ({ width: el.style.width, height: el.style.height }));

  await page.locator("#site-index > summary").click();
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");
  // The ResizeObserver writes an inline pixel box once the overlay opens; wait for
  // it so teardown actually has measured residue to restore.
  await expect.poll(() =>
    page.locator("[data-index-field]").evaluate((el) => el.style.width)).not.toBe("");
  await page.locator("#site-index > summary").click();
  await expect(page.locator("html")).not.toHaveAttribute("data-index-open", "true");
  // Cycle 1: dispose the first boot back to the static ownership baseline.
  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
  });
  const baseline = await ownedApplicationState(page);
  // Teardown returns the opened-and-measured field to its pre-open inline size,
  // so the baseline this cycle canonizes is the pristine DOM, not resize residue.
  expect(await page.locator("[data-index-field]")
    .evaluate((el) => ({ width: el.style.width, height: el.style.height })))
    .toEqual(pristineFieldStyle);
  expect(baseline).toMatchObject({
    projectChildren: 1,
    directoryChildren: 0,
    projects: 0,
    bars: 0,
    rails: 0,
  });

  // Cycle 2: real re-boot, exercise owners, dispose, and match the baseline.
  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    await import(/* @vite-ignore */ `${entry.src}?application-cycle=normal`);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
  await waitForExperience(page);
  await page.evaluate(() => window.dispatchEvent(new WheelEvent("wheel", { deltaY: 120 })));
  await waitForIntroSettled(page);

  await page.locator("#site-index").evaluate((element) => {
    if (!(element instanceof HTMLDetailsElement)) throw new Error("Index is unavailable.");
    element.open = true;
  });
  const beginning = page.locator('.site-index__nav [data-index-target="top"]');
  await beginning.focus();
  await expect(beginning).toHaveAccessibleName("Beginning");
  await page.locator("#site-index").evaluate((element) => {
    if (element instanceof HTMLDetailsElement) element.open = false;
  });
  await expect(page.locator('[data-case-trigger="diffgazer"]')).toBeVisible();
  await clickCaseTrigger(page, "diffgazer");
  await expect(page.locator("#case-view")).toBeVisible();
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
  const restored = await ownedApplicationState(page);
  const normalizeOwnedMarkup = (value: unknown): unknown => {
    if (typeof value === "string") return value.replaceAll(' style=""', "");
    if (Array.isArray(value)) return value.map(normalizeOwnedMarkup);
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [key, normalizeOwnedMarkup(entry)]),
      );
    }
    return value;
  };
  expect(normalizeOwnedMarkup(restored)).toEqual(normalizeOwnedMarkup(baseline));
});

test("fallback remains readable when DOM bootstrap fails", async ({ page }) => {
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

  const heroHeading = page.getByRole("heading", {
    name: "Software, open source and independent work.",
  });
  await expect(heroHeading).toBeVisible();
  await expect(heroHeading).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
  await expect(
    page.getByRole("heading", { name: "Interfaces, engines, open source." }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Email" })).toBeVisible();

  expect(await page.evaluate(() => ({
    restoration: history.scrollRestoration,
    hasRail: document.documentElement.classList.contains("has-rail"),
  }))).toEqual({
    restoration: "auto",
    hasRail: false,
  });
});

test("two complete lifecycle cycles return diagnostic and renderer resource counts to baseline", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/?diagnostics=glyph-contour");
  await waitForExperience(page);
  await waitForWebGLCopy(page);
  await expect.poll(() => page.evaluate(() =>
    window.__portfolioDiagnostics?.getRendererTextureCount() ?? 0,
  )).toBeGreaterThan(0);

  const liveBaseline = await lifecycleResourceSnapshot(page);
  await retainCurrentDiagnostics(page);
  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
  });
  const disposedBaseline = await disposedLifecycleSnapshot(page);
  expect(disposedBaseline).toEqual({ diagnosticOwners: 0, rails: 0 });
  const retiredTextureBaseline = await retiredRendererTextureCount(page);
  expect(retiredTextureBaseline).toBeLessThan(liveBaseline.rendererTextures);

  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    await import(/* @vite-ignore */ `${entry.src}?application-cycle=lifecycle-regression`);
  });
  await waitForExperience(page);
  await waitForWebGLCopy(page);
  await expect.poll(() => page.evaluate(() =>
    window.__portfolioDiagnostics?.getRendererTextureCount() ?? 0,
  )).toBe(liveBaseline.rendererTextures);
  expect(await lifecycleResourceSnapshot(page)).toEqual(liveBaseline);

  await retainCurrentDiagnostics(page);
  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
  });
  expect(await disposedLifecycleSnapshot(page)).toEqual(disposedBaseline);
  expect(await retiredRendererTextureCount(page)).toBe(retiredTextureBaseline);
});
