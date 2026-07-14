import { expect, test, type Page } from "@playwright/test";

// 2026-07-14 finale rewrite: the footer's ASCII "Patch Current" canvas and the
// contact DOM glyph field/basin are gone. The ending now lives on the fixed
// WebGL canvas — scrolling through the contact section re-assembles the deer and
// the footer reveal progress (`.site-footer[data-progress]`, "0.00".."1.00",
// republished every scroll frame) morphs it into a wolf. The morph is a pure
// function of scroll, so reversing the scroll reverses it. These specs pin the
// DOM-observable half of that contract; the canvas morph itself is covered by
// the WebGL suites. See the ending integration notes for the full grammar.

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

test("ending scrubs to the wolf and back", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);

  // Bottom of the run: reveal at 1.00, the caption has scrambled to its applied
  // line, and the diff overlay is fully inked.
  await scrollToEnd(page);
  const footer = page.locator(".site-footer");
  await expect(footer).toHaveAttribute("data-progress", "1.00");
  await expect(page.locator("[data-footer-status]"))
    .toHaveText("patch applied cleanly", { timeout: 5_000 });
  await expect(page.locator("[data-ending-diff]")).toBeVisible();
  await expect(page.locator("[data-ending-diff] span")).toContainText([
    "--- a/deer",
    "+++ b/wolf",
    "you're looking at unstaged changes.",
  ]);
  await expect.poll(() => endingDiffOpacity(page)).toBeGreaterThan(0.5);

  // The caption block still composites through difference (walk up from the
  // status hook rather than pinning a class the finale rewrite may rename).
  expect(await page.locator("[data-footer-status]").evaluate((status) => {
    let node: HTMLElement | null = status;
    while (node !== null) {
      if (getComputedStyle(node).mixBlendMode === "difference") return true;
      if (node.classList.contains("site-footer")) break;
      node = node.parentElement;
    }
    return false;
  })).toBe(true);

  // Reverse to mid-document: the morph is a pure function of scroll, so reveal
  // drops back to 0.00, the caption unscrambles to its resting line (~1s), and
  // the diff overlay fades out.
  await scrollToFraction(page, 0.6);
  await expect(footer).toHaveAttribute("data-progress", "0.00");
  await expect(page.locator("[data-footer-status]"))
    .toHaveText("unstaged changes / deer -> wolf", { timeout: 5_000 });
  await expect.poll(() => endingDiffOpacity(page)).toBeLessThan(0.05);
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
    // on screen and actually hit-testable (not clipped behind main).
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
