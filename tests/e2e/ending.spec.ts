import { expect, test, type Page } from "@playwright/test";

// 2026-07-14 finale rewrite: the footer's ASCII "Patch Current" canvas and the
// contact DOM glyph field/basin are gone. The ending now lives on the fixed
// WebGL canvas — reaching the document bottom re-assembles the deer, waits for a
// beat, then automatically applies the deer -> wolf patch. Leaving the bottom
// interrupts the morph and returns it to the deer. These specs pin the
// DOM-observable half of that contract; the canvas morph itself is covered by
// the WebGL suites.

async function waitForExperience(page: Page): Promise<void> {
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
  ).toBe("true");
}

// House scroll helper (ex-revealFooter): jump the page and fire a synthetic
// scroll so the reveal pipeline republishes. Programmatic scrollTo survives the
// intro's overflow lock, and the first displacement settles the intro, so this
// works whether or not the print run is still playing.
async function scrollToFraction(page: Page, ratio: number): Promise<void> {
  await page.evaluate((fraction) => {
    document.documentElement.style.scrollBehavior = "auto";
    scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * fraction);
    dispatchEvent(new Event("scroll"));
  }, ratio);
}

async function scrollToEnd(page: Page): Promise<void> {
  await scrollToFraction(page, 1);
}

function endingDiffOpacity(page: Page): Promise<number> {
  return page
    .locator("[data-ending-diff]")
    .evaluate((element) => Number(getComputedStyle(element).opacity));
}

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
  await expect.poll(() => page.locator("[data-ending-diff] span:first-child")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBeCloseTo(0.52, 1);
  await expect.poll(() => page.locator("[data-ending-diff] span:nth-child(2)")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBe(1);
  await expect(page.locator("[data-ending-diff]")).toBeVisible();
  await expect(page.locator("[data-ending-diff] span")).toContainText([
    "--- a/deer",
    "+++ b/wolf",
    "you're looking at unstaged changes.",
  ]);
  await expect.poll(() => endingDiffOpacity(page)).toBeGreaterThan(0.5);

  // Reverse to mid-document: leaving the bottom interrupts autoplay and the
  // return tween settles on the deer; the footer reveal and diff fade out.
  await scrollToFraction(page, 0.6);
  await expect(footer).toHaveAttribute("data-progress", "0.00");
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "away", {
    timeout: 2_000,
  });
  await expect(page.locator("[data-footer-status]"))
    .toHaveText("unstaged changes / deer -> wolf", { timeout: 5_000 });
  // The <0.62 hysteresis resets the sign-off along with the caption.
  await expect(page.locator(".site-footer__identity"))
    .not.toHaveAttribute("data-signed", "true");
  await expect(page.locator(".site-footer__identity span:last-child"))
    .toHaveText("b4r7x / bartek wojtczak / łódź, pl / 2026");
  await expect.poll(() => endingDiffOpacity(page)).toBeLessThan(0.05);
});

test("reduced motion signs off statically", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);

  // Reduced motion disables the timed morph (main.ts gates endingEnabled), so
  // drive the apply edge exactly as publishEnding does: stamp the progress
  // dataset (update() republishes from it) and dispatch the progress event.
  await page.evaluate(() => {
    document.documentElement.dataset.endingProgress = "1";
    dispatchEvent(new CustomEvent("b4r7x:ending-progress", { detail: { progress: 1 } }));
  });

  await expect(page.locator("html")).toHaveAttribute("data-ending-applied", "true");
  await expect(page.locator("[data-footer-status]")).toHaveText("patch applied cleanly");
  await expect(page.locator(".site-footer__identity")).toHaveAttribute("data-signed", "true");
  await expect(page.locator(".site-footer__identity span:last-child"))
    .toHaveText("b4r7x / bartek wojtczak / łódź, pl / 2026");
  // Static sign-off: the block cursor never blinks (rests at opacity 0).
  expect(await page.locator(".site-footer__identity span:last-child")
    .evaluate((element) => {
      const style = getComputedStyle(element, "::after");
      return { opacity: style.opacity, animationName: style.animationName };
    })).toEqual({ opacity: "0", animationName: "none" });
});

test("ending diff and footer wait until contact copy exits", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await expect.poll(() => page.locator("html").getAttribute("data-intro-state"), {
    timeout: 10_000,
  }).toBe("settled");

  await expect(page.locator("html")).not.toHaveAttribute("data-ending-visible", "true");
  await expect(page.locator("[data-ending-diff]")).toHaveCSS("opacity", "0");
  await expect(page.locator(".site-footer__current-status")).toHaveCSS("opacity", "0");

  // 2026-07-15 (4th project): the work section stretched by one ~124svh unit,
  // so the same readable beat — contact copy fully resolved, ending diff still
  // hidden — moved from fraction 0.94 to ≥0.945 (probed: opacity 1 from 0.945,
  // ending hidden through 0.98). 0.96 keeps margin on both sides; the
  // protective intent is unchanged.
  await scrollToFraction(page, 0.96);
  await expect(page.locator(".chapter-copy--contact")).toHaveCSS("opacity", "1");
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-visible", "true");
  await expect(page.locator("[data-ending-diff]")).toHaveCSS("opacity", "0");
  await expect(page.locator(".site-footer__current-status")).toHaveCSS("opacity", "0");

  await scrollToEnd(page);
  await expect.poll(() => page.locator(".chapter-copy--contact").evaluate((element) =>
    element.getBoundingClientRect().bottom,
  )).toBeLessThanOrEqual(0);
  await expect(page.locator("html")).toHaveAttribute("data-ending-visible", "true");
  // 2026-07-16: the unstaged-state assertions moved AHEAD of the slow polls.
  // Under the scroll engine window.scrollTo is instant (the old CSS
  // scroll-behavior:smooth animated it, silently consuming the ending's 1.2s
  // hold), so the auto-morph now legitimately completes while the footer
  // polls below run. The protected intent is unchanged: on arrival the layer
  // shows the UNSTAGED state first (applied=false, deletion full ink,
  // addition dim at the 0.52 contrast-floor tier — raised from 0.4, jury 7b).
  await expect(page.locator("html")).toHaveAttribute("data-ending-applied", "false");
  await expect.poll(() => page.locator("[data-ending-diff] span:first-child")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBe(1);
  await expect.poll(() => page.locator("[data-ending-diff] span:nth-child(2)")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBeCloseTo(0.52, 1);
  await expect.poll(() => endingDiffOpacity(page)).toBeGreaterThan(0.9);
  await expect.poll(() => page.locator(".site-footer__current-status")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBeGreaterThan(0.9);
  await expect.poll(() => page.locator(".site-footer")
    .evaluate((element) => ({ inert: element.inert, zIndex: getComputedStyle(element).zIndex })))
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
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "returning");
  await expect.poll(async () => {
    const progress = await page.locator("html").getAttribute("data-ending-progress");
    return Number(progress ?? "0");
  }).toBeLessThan(Number(beforeInterrupt ?? "1"));
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "away", {
    timeout: 2_000,
  });
});

test("footer is never clipped and links work at desktop + mobile", async ({ page }) => {
  for (const viewport of [{ width: 1_440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await waitForExperience(page);
    await scrollToEnd(page);

    const footer = page.locator(".site-footer");
    await expect(footer).toHaveAttribute("data-revealed", "true");

    // Reserved reveal space equals real footer height: the footer's top edge is
    // on screen and actually hit-testable above the ending canvas.
    expect(await page.evaluate(() => {
      const footerElement = document.querySelector(".site-footer");
      if (footerElement === null) return "missing";
      const bounds = footerElement.getBoundingClientRect();
      if (bounds.top < -1) return "clipped-above";
      const probe = document.elementFromPoint(innerWidth / 2, bounds.top + 2);
      return probe?.closest(".site-footer") === footerElement ? "footer" : (probe?.tagName ?? "none");
    })).toBe("footer");

    // The GitHub link is visible and the topmost element at its own centre, so
    // the ending compositing never parks anything clickable on top of it.
    const github = page.locator('.site-footer a[href*="github.com"]');
    await expect(github).toBeVisible();
    expect(await github.evaluate((link) => {
      const bounds = link.getBoundingClientRect();
      const target = document.elementFromPoint(
        bounds.left + bounds.width / 2,
        bounds.top + bounds.height / 2,
      );
      return target?.closest("a") === link;
    })).toBe(true);

    // Email / GitHub / Back-to-top stay labelled and keyboard reachable once the
    // footer is revealed (not inert).
    const links = [
      { locator: page.locator('.site-footer a[href^="mailto:"]'), name: "Email" },
      { locator: github, name: "GitHub" },
      { locator: page.locator('.site-footer a[href="#top"]'), name: "Back to top" },
    ];
    for (const link of links) {
      await expect(link.locator).toHaveAccessibleName(link.name);
      await link.locator.focus();
      await expect(link.locator).toBeFocused();
    }

    // Sign-off trailer stays intact: the "--" marker and the identity line.
    await expect(page.locator(".site-footer__identity span")).toContainText([
      "--",
      "b4r7x / bartek wojtczak / łódź, pl / 2026",
    ]);
  }
});

test("revealed footer keeps the ending canvas visible behind its text", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);

  // 2026-07-16 gate defect: the old synchronous read raced the reveal
  // pipeline's republish after the synthetic scroll (flaky under load).
  // Polled now; the protective intent is unchanged — once revealed, the
  // footer surface stays transparent so the ending canvas shows through.
  await expect.poll(() => page.locator(".site-footer").evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    revealed: element.getAttribute("data-revealed"),
  }))).toEqual({ background: "rgba(0, 0, 0, 0)", revealed: "true" });
});

test("removed systems stay removed", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  await expect(page.locator("[data-patch-current]")).toHaveCount(0);
  await expect(page.locator(".contact-glyph-field")).toHaveCount(0);
  await expect(page.locator(".contact-glyph-basin")).toHaveCount(0);
});

test("an open case study keeps the ending inert", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);
  await expect(page.locator("html")).toHaveAttribute("data-case-open", "true");

  // Even scrolled to the absolute bottom, a case study owning the viewport keeps
  // the footer inert so the ending scrub can never steal focus behind the dialog.
  await scrollToEnd(page);
  const footer = page.locator(".site-footer");
  await expect.poll(() => footer.evaluate((element) => element.inert)).toBe(true);
});

test("the ending scrub keeps WebGL present without console errors", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/");
  await waitForExperience(page);

  // Ignore anything logged during load/intro; only the finale scrub is under
  // test. Round-trip bottom -> up -> bottom across the deer/wolf morph.
  errors.length = 0;
  for (const fraction of [1, 0.85, 0.7, 0.6, 0.7, 0.85, 1]) {
    await scrollToFraction(page, fraction);
    await page.waitForTimeout(60);
  }

  await expect(page.locator("#experience-canvas")).toBeVisible();
  expect(errors).toEqual([]);
});
