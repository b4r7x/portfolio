import { expect, test } from "@playwright/test";
import { readCanvasInkStats } from "./canvas-ink";
import { waitForSettledCase } from "../helpers/experience";

// The case machine docks into the fig.01 frame -- a full-width band under the
// case hero copy that rides out of view with it -- on both mobile and desktop.
// The 2D dust ambient stays off across the whole mobile profile, including the
// 769-831px fine-pointer band.

test.describe("mobile case machine dock", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("direct case waits for visual readiness", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);
    const frame = await page.locator(".case-view__fig-frame").boundingBox();
    if (frame === null) throw new Error("The fig frame is missing.");
    const stats = await readCanvasInkStats(page, "lit");
    expect(stats.litCount).toBeGreaterThan(500);
    expect(stats.centroidXCss).toBeGreaterThan(frame.x);
    expect(stats.centroidXCss).toBeLessThan(frame.x + frame.width);
    expect(stats.centroidYCss).toBeGreaterThan(frame.y);
    expect(stats.centroidYCss).toBeLessThan(frame.y + frame.height);
  });

  test("the machine rides out of view with the hero", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);
    const hero = await readCanvasInkStats(page, "lit");
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      if (view === null) throw new Error("The case view is missing.");
      view.scrollTop = 2_000;
    });
    await expect.poll(() => page.evaluate(() => {
      const view = document.getElementById("case-view");
      return view?.scrollTop ?? 0;
    }), { timeout: 5_000 }).toBeGreaterThan(400);
    const body = await readCanvasInkStats(page, "lit");
    expect(hero.litCount).toBeGreaterThan(1_000);
    expect(body.litCount).toBeLessThan(hero.litCount * 0.1);
  });

  test("ambient never runs on the mobile profile", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);
    await expect(page.locator(".case-view__ambient")).toHaveCSS("display", "none");
  });

  test("reduced motion keeps the docked machine", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);
    const frame = await page.locator(".case-view__fig-frame").boundingBox();
    if (frame === null) throw new Error("The fig frame is missing.");
    const stats = await readCanvasInkStats(page, "lit");
    expect(stats.litCount).toBeGreaterThan(0);
    expect(stats.centroidYCss).toBeGreaterThan(frame.y);
    expect(stats.centroidYCss).toBeLessThan(frame.y + frame.height);
  });
});

// The 52rem gate alignment: the machine dock replaces the 2D dust on the
// whole mobile profile, including the 769-831px fine-pointer band.
test("ambient stays hidden in the 769-831px fine-pointer band", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);
  await expect(page.locator(".case-view__ambient")).toHaveCSS("display", "none");
});

test("desktop keeps the fig.01 dock", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);
  const frame = await page.locator(".case-view__fig-frame").boundingBox();
  if (frame === null) throw new Error("The fig frame is missing.");
  const stats = await readCanvasInkStats(page, "lit");
  expect(stats.centroidXCss).toBeGreaterThan(frame.x);
  expect(stats.centroidXCss).toBeLessThan(frame.x + frame.width);
  expect(stats.centroidYCss).toBeGreaterThan(frame.y);
  expect(stats.centroidYCss).toBeLessThan(frame.y + frame.height);
});
