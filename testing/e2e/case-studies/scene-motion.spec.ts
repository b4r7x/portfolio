import { expect, test, type Page } from "@playwright/test";
import {
  centerProjectBeat,
  pinScrollY,
  settleIntroForRootScroll,
  waitForExperience,
  waitForSettledCase,
} from "../helpers/experience";

async function scrollToXrayHold(page: Page): Promise<void> {
  await settleIntroForRootScroll(page);
  const target = await page.evaluate(() => {
    const section = document.querySelector(".chapter--xray");
    const body = document.querySelector(".chapter-copy--instrument");
    if (!(section instanceof HTMLElement) || !(body instanceof HTMLElement)) {
      throw new Error("X-ray pin geometry is unavailable.");
    }
    const travel = section.offsetHeight - body.offsetHeight;
    const pinStart = scrollY + section.getBoundingClientRect().top
      - (Number.parseFloat(getComputedStyle(body).top) || 0);
    return Math.round(Math.max(0, pinStart + travel * 0.5));
  });
  await pinScrollY(page, target);
  await expect.poll(
    () => page.locator(".chapter--xray").evaluate((section) => {
      const bounds = section.getBoundingClientRect();
      const visibleHeight = Math.max(
        0,
        Math.min(innerHeight, bounds.bottom) - Math.max(0, bounds.top),
      );
      return bounds.height > 0 && visibleHeight / bounds.height >= 0.18;
    }),
    { timeout: 5_000 },
  ).toBe(true);
}

async function expectMaterialPreviewToSettle(page: Page): Promise<void> {
  await scrollToXrayHold(page);
  const beforeSelection = await page.locator("#experience-canvas").screenshot();
  await page.locator('[data-material-mode="solid"]').click();
  await expect(page.locator("[data-material-status]")).toHaveText("solid / locked");

  // Reduced motion snaps the preview in the selection's own frames (plus the
  // control's brief pressed-state paint); no interpolation frames follow,
  // where the previous easing kept repainting the scene for roughly a second.
  await page.waitForTimeout(400);
  const appliedFrame = await page.locator("#experience-canvas").screenshot();
  expect(appliedFrame.equals(beforeSelection)).toBe(false);
  await page.waitForTimeout(650);
  const laterFrame = await page.locator("#experience-canvas").screenshot();
  expect(laterFrame.equals(appliedFrame)).toBe(true);

  await page.waitForTimeout(420);
  const idleFrame = await page.locator("#experience-canvas").screenshot();
  expect(idleFrame.equals(appliedFrame)).toBe(true);
}

test("desktop project sculptures keep moving after scroll settles", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await settleIntroForRootScroll(page);
  await centerProjectBeat(page, "nuke-skills");

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(false);
});

test("desktop case sculpture keeps moving after the open transition settles", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);
  await expect.poll(
    () => page.locator("#case-title").evaluate((title) => Number(getComputedStyle(title).opacity)),
    { timeout: 8_000 },
  ).toBeGreaterThan(0.9);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(false);
});

test("reduced-motion case sculpture remains still after opening", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?project=nuke-skills");
  await waitForSettledCase(page);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(true);
});

test("mobile case sculpture keeps its quiet motion clock after opening", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?project=nuke-skills");
  await waitForSettledCase(page);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(false);
});

test("mobile project machines keep moving after scroll settles", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await settleIntroForRootScroll(page);
  await centerProjectBeat(page, "nuke-skills");

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(false);
});

test("mobile material previews lock while the scene keeps moving", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);

  await scrollToXrayHold(page);
  await page.locator('[data-material-mode="solid"]').click();
  await expect(page.locator("[data-material-status]")).toHaveText("solid / locked");

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(false);
});

test("reduced-motion material previews finish without enabling idle scene motion", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await waitForExperience(page);

  await expectMaterialPreviewToSettle(page);
});
