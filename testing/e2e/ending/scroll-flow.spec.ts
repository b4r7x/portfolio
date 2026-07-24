import { expect, test } from "@playwright/test";
import { settleIntroForRootScroll, waitForExperience } from "../helpers/experience";
import { endingDiffOpacity, scrollToEnd, scrollToFraction } from "./scroll-helpers";

// 2026-07-14 finale rewrite: the footer's ASCII "Patch Current" canvas and the
// contact DOM glyph field/basin are gone. The ending now lives on the fixed
// WebGL canvas — reaching the document bottom re-assembles the deer, waits for a
// beat, then automatically applies the deer -> wolf patch. Leaving the bottom
// interrupts the morph and returns it to the deer. These specs pin the
// DOM-observable half of that contract; the canvas morph itself is covered by
// the WebGL suites.

test("ending waits at the bottom, auto-morphs, and returns on scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);

  // Bottom of the run: the footer is revealed, but the animal first holds on
  // the resolved deer before autoplay applies the patch.
  await scrollToEnd(page);
  const footer = page.locator(".site-footer");
  await expect(footer).toHaveAttribute("data-progress", "1.00");
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", /^(waiting|morphing)$/);
  await expect(page.locator("[data-footer-status]")).toHaveText(
    "unstaged changes / deer -> wolf",
  );

  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "wolf", {
    timeout: 7_000,
  });
  await expect(page.locator("[data-footer-status]"))
    .toHaveText("patch applied cleanly", { timeout: 5_000 });
  await expect(page.locator("html")).toHaveAttribute("data-ending-applied", "true");
  // 2026-07-16 sign-off: the apply edge re-typesets the identity trailer and
  // stamps data-signed once it settles; the settled text is byte-identical.
  await expect(page.locator(".site-footer__identity"))
    .toHaveAttribute("data-signed", "true", { timeout: 3_000 });
  await expect(page.locator(".site-footer__identity span:last-child"))
    .toHaveText("b4r7x / bartek wojtczak / łódź, pl / 2026");
  // 2026-07-16: dim tier raised 0.4 -> 0.52 for the >=4.5:1 contrast floor
  // (jury move 7b; measured 5.66:1). The protected hierarchy is unchanged:
  // the deletion line stays visibly dimmer than the full-ink addition line.
  await expect.poll(() => page.locator("[data-ending-diff] > span:first-child")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBeCloseTo(0.52, 1);
  await expect.poll(() => page.locator("[data-ending-diff] > span:nth-child(2)")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBe(1);
  await expect(page.locator("[data-ending-diff]")).toBeVisible();
  // 2026-07-16 night (N8): the diff header speaks the case-handoff grammar —
  // status line at rest, swapping to "patch applied cleanly" on the decoder.
  await expect(page.locator("[data-ending-diff] span")).toContainText([
    "--- a/deer",
    "+++ b/wolf",
    "unstaged change · keep scrolling to apply",
  ]);
  await expect(page.locator(".ending-diff__status > span:last-child"))
    .toHaveText("patch applied cleanly");
  await expect.poll(() => endingDiffOpacity(page)).toBeGreaterThan(0.5);

  // Reverse to mid-document: leaving the bottom interrupts autoplay and the
  // return tween settles on the deer; the footer reveal and diff fade out.
  await scrollToFraction(page, 0.6);
  await expect(footer).toHaveAttribute("data-progress", "0.00");
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "away", {
    timeout: 2_000,
  });
  await expect(page.locator("html")).toHaveAttribute("data-ending-progress", "0.000");
  await expect(page.locator("[data-footer-status]"))
    .toHaveText("unstaged changes / deer -> wolf", { timeout: 5_000 });
  // The <0.62 hysteresis resets the sign-off along with the caption.
  await expect(page.locator(".site-footer__identity"))
    .not.toHaveAttribute("data-signed", "true");
  await expect(page.locator(".site-footer__identity span:last-child"))
    .toHaveText("b4r7x / bartek wojtczak / łódź, pl / 2026");
  await expect.poll(() => endingDiffOpacity(page)).toBeLessThan(0.05);
});

test("ending diff and footer wait until contact copy exits", async ({ page }) => {
  // 2026-07-16 (W5b): the pre-arrival choreography (intro settle, the 0.96
  // beat, then arrival) no longer fits the 20s default when the dev server is
  // under load — the unstaged-state window (~4s before autoplay applies the
  // patch) was being sampled after the test budget ran out. Assertions are
  // unchanged; this known slow flow gets one explicit local budget.
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await settleIntroForRootScroll(page);

  await expect(page.locator("html")).not.toHaveAttribute("data-ending-visible", "true");
  await expect(page.locator("[data-ending-diff]")).toHaveCSS("opacity", "0");
  await expect(page.locator(".site-footer__current-status")).toHaveCSS("opacity", "0");

  // 2026-07-17 (WS2-desktop): the contact copy is now a pinned beat that
  // reveals IN PLACE — it fades out around fraction 0.95 instead of riding
  // opaque to the bottom, so the readable beat (contact copy fully resolved,
  // ending diff still hidden) moved earlier. Re-probed at 1440x900: opacity 1
  // across 0.915-0.95, ending hidden throughout; 0.93 keeps margin on both
  // sides. The protective intent is unchanged.
  await scrollToFraction(page, 0.93);
  await expect(page.locator(".chapter-copy--contact")).toHaveCSS("opacity", "1");
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-visible", "true");
  await expect(page.locator("[data-ending-diff]")).toHaveCSS("opacity", "0");
  await expect(page.locator(".site-footer__current-status")).toHaveCSS("opacity", "0");

  await page.evaluate(() => {
    const root = document.documentElement;
    const deletion = document.querySelector<HTMLElement>("[data-ending-diff] > span:first-child");
    const addition = document.querySelector<HTMLElement>("[data-ending-diff] > span:nth-child(2)");
    if (deletion === null || addition === null) {
      throw new Error("Ending diff rows are unavailable.");
    }
    const phases = new Promise((resolve) => {
      let unstagedObserved = false;
      const sample = (): void => {
        const deletionOpacity = Number(getComputedStyle(deletion).opacity);
        const additionOpacity = Number(getComputedStyle(addition).opacity);
        if (!unstagedObserved
          && root.dataset.endingApplied === "false"
          && deletionOpacity > 0.95
          && Math.abs(additionOpacity - 0.52) < 0.05) {
          unstagedObserved = true;
        }
        if (unstagedObserved
          && root.dataset.endingApplied === "true"
          && Math.abs(deletionOpacity - 0.52) < 0.05
          && additionOpacity > 0.95) {
          resolve({ unstagedObserved, appliedObserved: true });
          return;
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    Reflect.set(window, "__endingOpacityPhases", phases);
  });

  await scrollToEnd(page);
  await expect.poll(() => page.locator(".chapter-copy--contact").evaluate((element) =>
    element.getBoundingClientRect().bottom,
  ), { timeout: 10_000 }).toBeLessThanOrEqual(0);
  await expect(page.locator("html")).toHaveAttribute("data-ending-visible", "true");
  expect(await page.evaluate(async () => {
    const phases = Reflect.get(window, "__endingOpacityPhases");
    if (!(phases instanceof Promise)) throw new Error("Ending opacity latch is unavailable.");
    return phases;
  })).toEqual({ unstagedObserved: true, appliedObserved: true });
  await expect.poll(() => endingDiffOpacity(page)).toBeGreaterThan(0.9);
  await expect.poll(() => page.locator(".site-footer__current-status")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBeGreaterThan(0.9);
  await expect.poll(() => page.locator(".site-footer")
    .evaluate((element) => {
      if (!(element instanceof HTMLElement)) throw new Error("Site footer is unavailable.");
      return { inert: element.inert, zIndex: getComputedStyle(element).zIndex };
    }))
    .toEqual({ inert: false, zIndex: "4" });
});

test("leaving during autoplay reverses from the current progress", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);

  await expect.poll(async () => {
    const progress = await page.locator("html").getAttribute("data-ending-progress");
    return Number(progress ?? "0");
  }, { timeout: 5_000 }).toBeGreaterThan(0.1);

  const beforeInterrupt = await page.locator("html").getAttribute("data-ending-progress");
  await scrollToFraction(page, 0.98);
  await expect.poll(async () => {
    const progress = await page.locator("html").getAttribute("data-ending-progress");
    return Number(progress ?? "0");
  }).toBeLessThan(Number(beforeInterrupt ?? "1"));
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "away", {
    timeout: 2_000,
  });
});
