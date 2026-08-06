import { expect, test } from "@playwright/test";
import {
  centerProjectBeat,
  pinScrollY,
  settleIntroForRootScroll,
  waitForExperience,
  waitForJourneyCopyLatched,
  waitForProjectCopyVisible,
} from "./helpers/experience";

async function readBeatLanding(page: import("@playwright/test").Page, slug: string): Promise<number> {
  return page.evaluate((value) => {
    const container = document.querySelector(".project-index");
    if (!(container instanceof HTMLElement)) throw new Error("Missing work stage");
    const layers = Array.from(container.querySelectorAll(".work-intro, .project"));
    const article = document.getElementById(`project-${value}`);
    const beat = layers.indexOf(article ?? layers[0]);
    const travel = container.offsetHeight - innerHeight;
    const start = scrollY + container.getBoundingClientRect().top;
    return Math.round(start + (travel / layers.length) * (beat + 0.35));
  }, slug);
}

async function prepareRootScroll(page: import("@playwright/test").Page): Promise<void> {
  await waitForExperience(page);
  await settleIntroForRootScroll(page);
}

test("primary directory click lands on its beat", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await prepareRootScroll(page);
  const landing = await readBeatLanding(page, "agent-skills");
  await page.locator('[data-directory-project="agent-skills"]').click();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { timeout: 8_000 })
    .toBeGreaterThanOrEqual(landing - 4);
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { timeout: 8_000 })
    .toBeLessThanOrEqual(landing + 4);
  await waitForProjectCopyVisible(page, "agent-skills");
});

test("a directory click records shareable, restorable history", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await prepareRootScroll(page);
  await page.locator('[data-directory-project="agent-skills"]').click();
  await expect.poll(() => page.evaluate(() => location.hash), { timeout: 8_000 })
    .toBe("#project-agent-skills");

  // The pushed fragment survives a reload, so copied/deep links resolve.
  await page.reload();
  await waitForExperience(page);
  expect(await page.evaluate(() => location.hash)).toBe("#project-agent-skills");

  // Back returns to the entry that preceded the selection.
  await page.goBack();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("");
});

test("a modified directory click stays native", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await prepareRootScroll(page);
  await pinScrollY(page, 0);
  const scrollBefore = await page.evaluate(() => Math.round(scrollY));
  const notPrevented = await page.evaluate(() => {
    const row = document.querySelector<HTMLAnchorElement>('[data-directory-project="agent-skills"]');
    if (row === null) throw new Error("Directory row is unavailable.");
    return row.dispatchEvent(new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      metaKey: true,
    }));
  });
  // Native new-tab activation: no in-page scroll and no pushed fragment.
  expect(notPrevented).toBe(true);
  await page.evaluate(() => new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(await page.evaluate(() => Math.round(scrollY))).toBe(scrollBefore);
  expect(await page.evaluate(() => location.hash)).toBe("");
});

test("keyboard directory focus is visible", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await prepareRootScroll(page);
  const row = page.locator('[data-directory-project="nuke-skills"]');
  const rowTarget = await row.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const maximum = document.documentElement.scrollHeight - innerHeight;
    return Math.round(Math.max(
      0,
      Math.min(maximum, scrollY + bounds.top + bounds.height / 2 - innerHeight / 2),
    ));
  });
  await pinScrollY(page, rowTarget);
  await row.focus();
  await expect.poll(() => row.evaluate((el) => el.classList.contains("is-active"))).toBe(true);
  await expect(page.locator("#work-directory")).toHaveAttribute("data-active", "true");
  await expect(page.locator("[data-work-caption]")).not.toHaveText("");
});

test("focus rebases to its work beat", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await prepareRootScroll(page);
  await pinScrollY(page, 0);
  const landing = await readBeatLanding(page, "splitbrief");
  await page.locator('[data-case-trigger="splitbrief"]').focus();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { timeout: 8_000 })
    .toBeGreaterThanOrEqual(landing - 6);
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { timeout: 8_000 })
    .toBeLessThanOrEqual(landing + 6);
});

test("desktop retarget keeps selected copy visible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await prepareRootScroll(page);
  await centerProjectBeat(page, "diffgazer");
  await waitForProjectCopyVisible(page, "diffgazer");
  await page.setViewportSize({ width: 1_440, height: 900 });
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "true");
  await centerProjectBeat(page, "diffgazer");
  await waitForJourneyCopyLatched(page);
  await waitForProjectCopyVisible(page, "diffgazer");
  const titleTop = await page.locator('[data-project="diffgazer"] h3').evaluate((title) =>
    title.getBoundingClientRect().top,
  );
  const headerBottom = await page.locator(".site-header").evaluate((header) =>
    header.getBoundingClientRect().bottom,
  );
  expect(titleTop).toBeGreaterThan(headerBottom);
});
