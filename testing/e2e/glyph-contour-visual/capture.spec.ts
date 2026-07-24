import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { waitForExperience } from "../helpers/experience";

const CAPTURE_PATH = "artifacts/phase-b/visual-tuning/active-prism-capture.png";

test.beforeAll(async () => {
  await mkdir("artifacts/phase-b/visual-tuning", { recursive: true });
});

test("captures an active prism frame without dropping motion", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?diagnostics=glyph-contour");
  await waitForExperience(page);

  const activeStrength = await page.locator(".chapter--xray").evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Journey target is unavailable.");
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    const bounds = element.getBoundingClientRect();
    const maximum = document.documentElement.scrollHeight - innerHeight;
    const target = Math.max(
      0,
      Math.min(maximum, scrollY + bounds.top + bounds.height / 2 - innerHeight / 2),
    );
    document.documentElement.style.scrollBehavior = "auto";
    window.__interruptPageScroll?.();
    scrollTo(0, Math.max(0, target - 180));
    dispatchEvent(new Event("scroll"));
    api.freezeMotion(true);
    api.setThemePreview("dark");
    api.setGlyphContourDebugMode("composite");
    window.__interruptPageScroll?.();
    scrollTo(0, target);
    dispatchEvent(new Event("scroll"));
    api.requestFrame();
    return new Promise<number>((resolve) => {
      requestAnimationFrame(() => resolve(api.getGlyphContourDiagnostics().strength));
    });
  });

  const screenshot = await page.screenshot({ path: CAPTURE_PATH, scale: "css" });
  const postCaptureStrength = await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    return api.getGlyphContourDiagnostics().strength;
  });

  expect(screenshot.byteLength).toBeGreaterThan(0);
  expect(activeStrength).toBeGreaterThan(0);
  expect(postCaptureStrength).toBeGreaterThan(0);
});
