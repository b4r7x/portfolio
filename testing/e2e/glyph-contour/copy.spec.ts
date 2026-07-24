import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { waitForWebGLCopy } from "../helpers/experience";
import { freezeMotion, openGlyphContourDiagnostics, scrollJourneyTo } from "../helpers/glyph-contour";

test.beforeAll(async () => {
  await mkdir("artifacts/phase-b", { recursive: true });
});

test("mirrors profile and project facts into the glyph mask", async ({ page }) => {
  test.setTimeout(45_000);
  await page.setViewportSize({ width: 1_440, height: 900 });
  await openGlyphContourDiagnostics(page);
  await waitForWebGLCopy(page);

  for (const selector of [
    // One stage, two pages: the about title now lives in .profile-statement,
    // so its direct-child mirror must survive the wrapping (the mask would
    // silently lose the about copy otherwise).
    ".profile-statement > h2",
    ".profile-facts dt",
    ".profile-facts dd",
    ".project__preview-facts dt",
    ".project__preview-facts dd",
  ]) {
    const elements = page.locator(selector);
    const count = await elements.count();
    expect(count, `${selector} needs semantic source elements`).toBeGreaterThan(0);
    await expect(page.locator(`${selector}[data-webgl-copy]`)).toHaveCount(count);
  }

  await scrollJourneyTo(page, '[data-project="diffgazer"]');
  await freezeMotion(page);
  await page.screenshot({ path: "artifacts/phase-b/project-facts.png", scale: "css" });
});

test("journey copy has visible contrast", async ({ page }) => {
  test.setTimeout(45_000);
  await page.setViewportSize({ width: 1_440, height: 900 });
  await openGlyphContourDiagnostics(page);
  await waitForWebGLCopy(page);
  const copy = page.locator('[data-project="diffgazer"] h3[data-webgl-copy]');
  const blendGroup = page.locator('[data-project="diffgazer"] [data-journey-copy]');

  await expect(copy).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(copy).toHaveCSS("-webkit-text-fill-color", "rgb(255, 255, 255)");
  await expect(blendGroup).toHaveCSS("mix-blend-mode", "difference");
});

test("rules preview and case fact rows at the copy measure without dropping facts", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await openGlyphContourDiagnostics(page);
  const previewRows = page.locator('[data-project="diffgazer"] .project__preview-facts > div');
  await expect(previewRows).toHaveCount(3);
  // 2026-07-16 (PATCHBAY PROOF, landing B3): the preview facts became a ruled
  // ledger — each row carries a hairline top rule at the copy measure. This
  // supersedes the borderless-preview contract the 0px assertion encoded.
  for (const row of await previewRows.all()) await expect(row).toHaveCSS("border-top-width", "1px");

  await page.goto("/?project=diffgazer&diagnostics=glyph-contour");
  await expect(page.locator("#case-view")).toBeVisible();
  const caseRows = page.locator("#case-facts .case-view__fact");
  await expect(caseRows).toHaveCount(3);
  // 2026-07-15 (continuity integration): the case title's legibility no longer
  // comes from mix-blend-mode:difference — that reads light-on-paper wherever the
  // drain canvas is still transparent (§6). The controller now drives the title
  // ink from the drain coverage at its (FLIP-moving) centre: dark on paper, white
  // once the drain has passed. At settle the coverage is 1, so it resolves to
  // white on the black case. Assert that resolved colour instead of the blend.
  await expect(page.locator("#case-title")).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(page.locator("main [data-journey-copy]").first()).toHaveCSS("visibility", "hidden");
  // 2026-07-16 (PATCHBAY chassis): the facts are now the hero's spec bar — the
  // dl container carries the single top rule and the cells divide with
  // hairline verticals instead of per-row top borders (contract A4). The facts
  // still render (count 3 above).
  await expect(page.locator("#case-facts")).toHaveCSS("border-top-width", "1px");
  for (const row of await caseRows.all()) await expect(row).toHaveCSS("border-top-width", "0px");
});
