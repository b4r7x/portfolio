import { expect, test } from "@playwright/test";
import { centerProjectBeat, clickCaseTrigger, waitForExperience } from "../helpers/experience";

test("work-stage callers wait for their asserted outcome", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  await centerProjectBeat(page, "splitbrief");
  await expect(page.locator("[data-chrome-section]")).toHaveText("05 / 08 splitbrief", { timeout: 5_000 });
  await expect(page.locator("[data-chrome-mode]")).toHaveText("plan / build", { timeout: 5_000 });
});

test("shared work-stage resolver lands splitbrief before chrome reads", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await centerProjectBeat(page, "splitbrief");
  await expect.poll(() => page.evaluate(() => {
    const article = document.getElementById("project-splitbrief");
    const body = article?.querySelector(".project__body");
    if (!(body instanceof HTMLElement)) return 0;
    return Number(getComputedStyle(body).opacity);
  })).toBeGreaterThan(0.9);
  await expect(page.locator("[data-chrome-section]")).toHaveText("05 / 08 splitbrief");
});

test("reduced motion removes interaction-driven translation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await waitForExperience(page);

  const directoryLink = page.locator("[data-directory-project]").first();
  await directoryLink.scrollIntoViewIfNeeded();
  await directoryLink.focus();
  await expect(directoryLink.locator("strong")).toHaveCSS("transform", "none");

  await page.goto("/?project=splitbrief");
  await waitForExperience(page);
  const tab = page
    .getByRole("tablist", { name: "System stages" })
    .getByRole("tab", { name: "Keep the human in the loop" });
  const restPadding = await tab.evaluate((el) => getComputedStyle(el).paddingLeft);
  await tab.focus();
  await expect(tab).toHaveCSS("padding-left", restPadding);
});

test("mobile project copy clears the fixed header before its title enters", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await expect.poll(() => page.locator("html").getAttribute("data-intro-state"), {
    timeout: 15_000,
  }).toBe("settled");
  await centerProjectBeat(page, "diffgazer");

  await expect.poll(() => page.evaluate(() => {
    const header = document.querySelector(".site-header");
    const meta = document.querySelector('[data-project="diffgazer"] .project__meta');
    const title = document.querySelector('[data-project="diffgazer"] h3');
    if (!(header instanceof HTMLElement)
      || !(meta instanceof HTMLElement)
      || !(title instanceof HTMLElement)) {
      throw new Error("Project header geometry is unavailable.");
    }
    const headerBottom = header.getBoundingClientRect().bottom;
    const metaTop = meta.getBoundingClientRect().top;
    const titleTop = title.getBoundingClientRect().top;
    return metaTop >= headerBottom && titleTop > headerBottom;
  })).toBe(true);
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

  await clickCaseTrigger(page, "diffgazer");
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
});
