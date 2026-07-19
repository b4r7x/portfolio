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
  // 2026-07-16 (W5b): the pre-arrival choreography (intro settle, the 0.96
  // beat, then arrival) no longer fits the 20s default when the dev server is
  // under load — the unstaged-state window (~4s before autoplay applies the
  // patch) was being sampled after the test budget ran out. Assertions are
  // unchanged; this known slow flow gets one explicit local budget.
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await expect.poll(() => page.locator("html").getAttribute("data-intro-state"), {
    timeout: 15_000,
  }).toBe("settled");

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
  await expect.poll(() => page.locator("[data-ending-diff] > span:first-child")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBe(1);
  await expect.poll(() => page.locator("[data-ending-diff] > span:nth-child(2)")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBeCloseTo(0.52, 1);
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

test("pre-split fallback baseline: ending", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/assets/three-core-*.js", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");

  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "auto";
    scrollTo(0, document.documentElement.scrollHeight);
    dispatchEvent(new Event("scroll"));
  });
  await expect(page.locator(".site-footer")).toBeInViewport();
  await expect(page).toHaveScreenshot(["visual-baselines", "ending-fallback.png"], {
    animations: "disabled",
    caret: "hide",
    maxDiffPixels: 0,
  });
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
  // 2026-07-16 night (N8): the footer's terminal window box is gone — the diff
  // header is a plain hairline block in the case-footer grammar.
  await expect(page.locator(".ending-terminal")).toHaveCount(0);
  await expect(page.locator(".ending-header .term-window__title")).toHaveCount(0);
  await expect(page.locator(".ending-header .term-window__corner")).toHaveCount(0);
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
  await expect.poll(() => footer.evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Site footer is unavailable.");
    return element.inert;
  })).toBe(true);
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

test("pending wolf never publishes success", async ({ page }) => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/3d/wolf_head.glb", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);
  await page.waitForTimeout(1_500);
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-state", "wolf");
  release?.();
});

test("wolf asset settlement requests an otherwise idle frame", async ({ page }) => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/3d/wolf_head.glb", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "away");
  release?.();
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", /^(waiting|morphing)$/, {
    timeout: 3_000,
  });
});

test("hidden time does not advance ending dwell", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", /^(waiting|morphing)$/);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(1_600);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-state", "wolf");
});

test("first visible frame starts a fresh ending dwell", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(1_400);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "waiting");
  await page.waitForTimeout(500);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "waiting");
});

test("wolf load failure keeps deer and publishes failure", async ({ page }) => {
  await page.route("**/3d/wolf_head.glb", (route) => route.abort());
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "asset-failed");
  await expect(page.locator("html")).toHaveAttribute("data-ending-progress", "0.000");
  await expect(page.locator("[data-footer-status]")).toHaveText("wolf asset unavailable / deer retained");
});

test("ending dispose removes its morph property and datasets", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-state");
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-progress");
  await expect.poll(() => page.locator("html").evaluate((root) =>
    root.style.getPropertyValue("--ending-morph"),
  )).toBe("");
});

test("successful wolf transition still reverses on leave", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "wolf", { timeout: 7_000 });
  await scrollToFraction(page, 0.6);
  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "away", { timeout: 2_000 });
  await expect(page.locator("html")).toHaveAttribute("data-ending-progress", "0.000");
});
