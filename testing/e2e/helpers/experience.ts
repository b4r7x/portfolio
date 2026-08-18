import { expect, type Page } from "@playwright/test";
import type { ProjectSlug } from "../../../src/shared/projects";

/** Poll until the real WebGL experience publishes `data-experience-ready="true"`. */
export async function waitForExperience(page: Page): Promise<void> {
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
  ).toBe("true");
}

/** Wait for the optional Troika copy layer when a test specifically needs its mask. */
export async function waitForWebGLCopy(page: Page): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("data-webgl-copy-ready", "true", {
    timeout: 15_000,
  });
}

/** Journey copy groups rest at latched opacity before geometry reads. */
export async function waitForJourneyCopyLatched(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() =>
    Array.from(
      document.querySelectorAll(".work-intro__copy, .project .project__body"),
    ).every((body) => {
      const opacity = Number(getComputedStyle(body).opacity);
      return opacity < 0.02 || opacity > 0.98;
    })), { timeout: 5_000 }).toBe(true);
}

/**
 * Wait until one project's body has finished its latch tween and is visible.
 * Mid-crossing reads (≈0.7–0.8) fail a one-shot `> 0.9` assertion after
 * retarget/resize even when other bodies already look latched.
 */
export async function waitForProjectCopyVisible(page: Page, slug: string): Promise<void> {
  const body = page.locator(`#project-${slug} .project__body`);
  await expect.poll(
    () => body.evaluate((element) => Number(getComputedStyle(element).opacity)),
    { timeout: 5_000 },
  ).toBeGreaterThan(0.98);
}

/** Pin scrollY, abandoning any in-flight Lenis lerp the way interruptEngineFlight does. */
export async function pinScrollY(page: Page, top: number): Promise<void> {
  const target = Math.round(top);
  await expect.poll(async () => {
    await page.evaluate((nextTop) => {
      const root = document.documentElement;
      const previous = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      window.__interruptPageScroll?.();
      scrollTo(0, nextTop);
      dispatchEvent(new Event("scroll"));
      if (previous === "") root.style.removeProperty("scroll-behavior");
      else root.style.scrollBehavior = previous;
    }, target);
    return page.evaluate(() => Math.round(scrollY));
  }, { timeout: 10_000 }).toBe(target);
}

/**
 * Document scrollY where the pinned time axis rests `fraction` into a beat's
 * slice — the project's beat, or beat 0 (the work intro) for a null slug.
 * Directory clicks, rail entries and the case close all land 0.35 in.
 */
export async function readBeatLanding(
  page: Page,
  slug: ProjectSlug | null,
  fraction = 0.35,
): Promise<number> {
  return page.evaluate(([value, portion]) => {
    const container = document.querySelector(".project-index");
    if (!(container instanceof HTMLElement)) throw new Error("Missing work stage");
    const layers = Array.from(container.querySelectorAll(".work-intro, .project"));
    const article = value === null ? layers[0] : document.getElementById(`project-${value}`);
    const beat = article === null ? -1 : layers.indexOf(article);
    if (beat === -1) throw new Error(`Missing beat: ${value ?? "work intro"}`);
    const travel = container.offsetHeight - innerHeight;
    const start = scrollY + container.getBoundingClientRect().top;
    return Math.round(start + (travel / layers.length) * (beat + portion));
  }, [slug, fraction] as const);
}

/** Land mid-slice on the pinned work-stage time axis for `project-${slug}`. */
export async function centerProjectBeat(page: Page, slug: ProjectSlug): Promise<void> {
  const staticTarget = await page.evaluate((value) => {
    const article = document.getElementById(`project-${value}`);
    const container = document.querySelector(".project-index");
    if (article === null || !(container instanceof HTMLElement)) {
      throw new Error(`Missing section: project-${value}`);
    }
    if (article.offsetHeight >= container.offsetHeight - 1) return null;
    const rect = article.getBoundingClientRect();
    return Math.round(scrollY + rect.top + rect.height / 2 - innerHeight / 2);
  }, slug);
  const target = staticTarget ?? await readBeatLanding(page, slug, 0.5);
  await expect.poll(async () => {
    await pinScrollY(page, target);
    return page.evaluate(() => Math.round(scrollY));
  }, { timeout: 10_000 }).toBe(target);
  await waitForJourneyCopyLatched(page);
  await waitForProjectCopyVisible(page, slug);
  // Re-pin after the latch wait — Lenis or layout settle can drift a few px
  // and hand pointer ownership back to the sticky work-intro directory.
  await pinScrollY(page, target);
  const trigger = page.locator(`[data-case-trigger="${slug}"]`);
  if (await trigger.count() > 0) {
    await expect.poll(async () => {
      await pinScrollY(page, target);
      return trigger.evaluate((element) => {
        if (!(element instanceof HTMLElement)) return false;
        if (getComputedStyle(element).pointerEvents === "none") return false;
        const body = element.closest<HTMLElement>(".work-intro__copy, .project__body");
        if (body !== null && getComputedStyle(body).pointerEvents === "none") return false;
        const bounds = element.getBoundingClientRect();
        if (bounds.width < 1 || bounds.height < 1) return false;
        const hit = document.elementFromPoint(
          bounds.left + bounds.width / 2,
          bounds.top + bounds.height / 2,
        );
        return hit === element || element.contains(hit);
      });
    }, { timeout: 8_000 }).toBe(true);
  }
}

/**
 * Open a case from its beat without Playwright's scroll-into-view pass.
 * Actionability scrolling on stacked work-stage layers re-homes scrollY onto
 * the sticky work-intro directory and undoes beat-scrub pointer ownership.
 */
export async function clickCaseTrigger(page: Page, slug: ProjectSlug): Promise<void> {
  await waitForExperience(page);
  await centerProjectBeat(page, slug);
  await clickPreparedCaseTrigger(page, slug);
}

/** Click a trigger whose project beat the caller has already centered. */
export async function clickPreparedCaseTrigger(page: Page, slug: ProjectSlug): Promise<void> {
  const point = await page.locator(`[data-case-trigger="${slug}"]`).evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1) {
      throw new Error("Case trigger has no clickable bounds.");
    }
    return {
      x: bounds.left + bounds.width / 2,
      y: bounds.top + bounds.height / 2,
    };
  });
  await page.mouse.click(point.x, point.y);
}

export async function waitForIntroSettled(page: Page): Promise<void> {
  await expect.poll(
    () => page.locator("html").getAttribute("data-intro-state"),
    { timeout: 15_000 },
  ).toBe("settled");
}

/** Use a real root-scroll gesture before measuring document-relative targets. */
export async function settleIntroForRootScroll(page: Page): Promise<void> {
  if (await page.locator("html").getAttribute("data-intro-state") === "settled") return;
  await page.mouse.wheel(0, 120);
  await waitForIntroSettled(page);
}

/** Case open flight finished: routed, titled, and the fig frame is measurable. */
export async function waitForSettledCase(page: Page): Promise<void> {
  await waitForExperience(page);
  await expect.poll(
    () => page.locator("html").getAttribute("data-case-open"),
    { timeout: 10_000 },
  ).toBe("true");
  await expect(page.locator("#case-view")).toBeVisible();
  await expect.poll(
    () => page.locator("#case-title").evaluate((title) => Number(getComputedStyle(title).opacity)),
    { timeout: 8_000 },
  ).toBeGreaterThan(0.9);
  await expect(page.locator("[data-case-close]")).toBeVisible();
  await expect.poll(
    () => page.locator(".case-view__fig-frame").evaluate((frame) => {
      if (!(frame instanceof HTMLElement)) return false;
      const rect = frame.getBoundingClientRect();
      return rect.width > 8 && rect.height > 8;
    }),
    { timeout: 8_000 },
  ).toBe(true);
}
