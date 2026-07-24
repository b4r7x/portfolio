import { expect, test, type Page } from "@playwright/test";
import { waitForExperience } from "../helpers/experience";
import { scrollToEnd } from "./scroll-helpers";

// 2026-07-16 (W3c): touch profiles run the full deer -> wolf ending.
// 2026-07-17 (mobile stage re-author): the fixed 19-46svh band is retired — it
// parked the animal small in the upper middle with a ~24svh void over the
// colophon on 390x844. main.ts layoutGlyphDeer now measures the stage live
// (diff-header bottom + 1.5rem -> colophon trailer top - 1.5rem, scale capped
// at 0.92 viewport width) and publishes the frame the animal actually spans as
// data-ending-band ("topPx,bottomPx"). The copy zones must stay clear of that
// band through the whole away -> waiting -> morphing -> wolf sequence; the
// zones are the pinned diff header plus the colophon rows (the mobile status
// caption is gone — one status voice).

function publishedBand(page: Page): Promise<{ top: number; bottom: number }> {
  return page.evaluate(() => {
    const [top, bottom] = (document.documentElement.dataset.endingBand ?? "")
      .split(",")
      .map(Number);
    return { top, bottom };
  });
}

// The copy zones are static CSS layout, so one measurement per viewport covers
// every phase of the sequence. The 12px guard asserts the seams keep real
// breathing room, not bare non-overlap.
function bandCollisions(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const [top, bottom] = (document.documentElement.dataset.endingBand ?? "")
      .split(",")
      .map(Number);
    const zones = [
      ".ending-diff",
      ".site-footer__identity",
      ".site-footer__note",
      ".site-footer__actions",
    ];
    if (!Number.isFinite(top) || !Number.isFinite(bottom)) return ["no-band"];
    return zones.filter((selector) => {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      return rect !== undefined && rect.bottom > top - 12 && rect.top < bottom + 12;
    });
  });
}

// The stage is the footer's signature: it must keep real presence (>=32svh of
// the viewport) instead of floating in the old upper-middle band, and the air
// between its lower seam and the colophon trailer must stay subordinate to the
// colophon it separates, or it reads as leftover void instead of a quiet beat.
async function expectComposedStage(page: Page): Promise<void> {
  const band = await publishedBand(page);
  const composition = await page.evaluate((frame) => {
    const trailer = document.querySelector(".site-footer__identity");
    if (trailer === null) return null;
    const trailerTop = trailer.getBoundingClientRect().top;
    return {
      presence: (frame.bottom - frame.top) / innerHeight,
      air: trailerTop - frame.bottom,
      cluster: innerHeight - trailerTop,
    };
  }, band);
  expect(composition).not.toBeNull();
  expect(composition!.presence).toBeGreaterThan(0.32);
  expect(composition!.air).toBeGreaterThan(0);
  expect(composition!.air).toBeLessThan(composition!.cluster);
}
test("mobile ending reaches wolf and copy stays clear of the scene band", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);

  // The state machine runs on mobile: arrival holds/morphs, then lands on wolf.
  await expect(page.locator("html")).toHaveAttribute(
    "data-ending-state",
    /^(waiting|morphing|wolf)$/,
  );
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "wolf", {
    timeout: 7_000,
  });
  await expect(page.locator("html")).toHaveAttribute("data-ending-applied", "true", {
    timeout: 5_000,
  });

  // One status voice at this width: the pinned diff header speaks the
  // unstaged/applied swap; the footer caption row (which repeated it verbatim
  // on the stacked screen) is desktop frame grammar and stays hidden.
  await expect(page.locator(".site-footer__current-status")).toBeHidden();
  await expect(page.locator(".ending-diff__status > span:last-child"))
    .toHaveText("patch applied cleanly");

  // No copy block intersects the animal's screen-space band, and the stage
  // keeps its presence with the air under it subordinate to the colophon.
  expect(await bandCollisions(page)).toEqual([]);
  await expectComposedStage(page);
});

// The 390x664 short phone squeezes the stage hardest (the diff header bottoms
// at ~18.7svh, the trailer tops at ~61svh); the 430x932 tall phone is where
// the retired fixed band wasted the most space. Both get the geometry pin (no
// wolf wait needed; the zones are laid out once the ending reveals).
for (const viewport of [{ width: 390, height: 664 }, { width: 430, height: 932 }]) {
  test(`${viewport.width}x${viewport.height} copy zones stay clear of the scene band`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await waitForExperience(page);
    await scrollToEnd(page);

    await expect(page.locator("html")).toHaveAttribute("data-ending-visible", "true");
    // The reveal rides a 0.7s translateY(1.1rem -> 0) on .ending-header; measure
    // the settled geometry, not the mid-transition rect.
    await expect.poll(() => page.locator(".ending-header")
      .evaluate((element) => getComputedStyle(element).transform))
      .toBe("matrix(1, 0, 0, 1, 0, 0)");
    expect(await bandCollisions(page)).toEqual([]);
    await expectComposedStage(page);
  });
}
