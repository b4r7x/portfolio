import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { waitForExperience } from "../helpers/experience";
import { openGlyphContourDiagnostics } from "../helpers/glyph-contour";

test.beforeAll(async () => {
  await mkdir("artifacts/phase-b", { recursive: true });
});

test("exposes contour diagnostics only through the explicit query mode", async ({ page }) => {
  await openGlyphContourDiagnostics(page);
  const diagnostics = await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    api.freezeMotion(true);
    api.requestFrame();
    return api.getGlyphContourDiagnostics();
  });

  expect(diagnostics).toMatchObject({
    enabled: true,
    resourcesAllocated: true,
  });
  expect(await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    return api.probeGlyphRendererStateRestoration();
  })).toBe(true);

  await page.goto("/");
  await waitForExperience(page);
  expect(await page.evaluate(() => window.__portfolioDiagnostics)).toBeUndefined();
});
