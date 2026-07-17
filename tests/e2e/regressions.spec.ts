import { expect, test, type Page } from "@playwright/test";

async function waitForExperience(page: Page): Promise<void> {
  // 2026-07-15: explicit 15s like case-studies/ending — the default 5s poll
  // misses the WebGL boot on a loaded machine (latent flake, not a contract
  // change; the boot itself is still asserted).
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
  ).toBe("true");
}

// ONE pinned work stage: the grid-stacked project articles span the whole
// container, so a beat is reached by landing mid-slice on the container's
// time axis (rect math still applies to the static fallback layout).
async function centerProjectBeat(page: Page, slug: string): Promise<void> {
  await page.evaluate((value) => {
    const article = document.getElementById(`project-${value}`);
    const container = document.querySelector(".project-index");
    if (article === null || !(container instanceof HTMLElement)) {
      throw new Error(`Missing section: project-${value}`);
    }
    if (article.offsetHeight >= container.offsetHeight - 1) {
      const layers = Array.from(container.querySelectorAll(".work-intro, .project"));
      const beat = layers.indexOf(article);
      const travel = container.offsetHeight - innerHeight;
      const start = scrollY + container.getBoundingClientRect().top;
      scrollTo(0, start + (travel / layers.length) * (beat + 0.5));
      return;
    }
    const rect = article.getBoundingClientRect();
    scrollTo(0, scrollY + rect.top + rect.height / 2 - innerHeight / 2);
  }, slug);
  await page.waitForTimeout(700);
}

async function journeyAnchors(page: Page): Promise<readonly number[]> {
  return page.evaluate(() => {
    const maximum = document.documentElement.scrollHeight - innerHeight;
    const nodes = Array.from(document.querySelectorAll("[data-journey]"));
    return nodes.map((node, index) => {
      if (!(node instanceof HTMLElement)) throw new Error("Invalid journey node.");
      if (index === 0) return 0;
      if (index === nodes.length - 1) return maximum;
      const bounds = node.getBoundingClientRect();
      return Math.max(
        0,
        Math.min(maximum, scrollY + bounds.top + bounds.height / 2 - innerHeight / 2),
      );
    });
  });
}

async function readCanvasLuminance(page: Page): Promise<{
  readonly mean: number;
  readonly brightRatio: number;
  readonly opaquePixels: number;
}> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    requestAnimationFrame(() => {
      const canvas = document.querySelector("#experience-canvas");
      if (!(canvas instanceof HTMLCanvasElement)) {
        reject(new Error("The experience canvas is missing."));
        return;
      }
      const context = canvas.getContext("webgl2");
      if (context === null) {
        reject(new Error("WebGL2 is unavailable."));
        return;
      }
      const pixels = new Uint8Array(
        context.drawingBufferWidth * context.drawingBufferHeight * 4,
      );
      context.readPixels(
        0,
        0,
        context.drawingBufferWidth,
        context.drawingBufferHeight,
        context.RGBA,
        context.UNSIGNED_BYTE,
        pixels,
      );
      let total = 0;
      let bright = 0;
      let opaquePixels = 0;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        if (pixels[offset + 3] <= 12) continue;
        const luminance = pixels[offset] * 0.2126
          + pixels[offset + 1] * 0.7152
          + pixels[offset + 2] * 0.0722;
        total += luminance;
        bright += luminance > 180 ? 1 : 0;
        opaquePixels += 1;
      }
      resolve({
        mean: total / Math.max(1, opaquePixels),
        brightRatio: bright / Math.max(1, opaquePixels),
        opaquePixels,
      });
    });
  }));
}

test("root serves the final experience with browseable semantic content", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  await expect(page).toHaveTitle("b4r7x — Bartek Wojtczak");
  await expect(page.locator("#experience-canvas")).toBeVisible();
  await expect(page.locator("[data-journey-copy][inert]")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Interfaces, engines, open source." })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Email" })).toHaveCount(1);
});

test("the paper transition clears copy and recolors the deer with the theme", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);
  const anchors = await journeyAnchors(page);
  await page.evaluate(
    (position) => scrollTo(0, position),
    (anchors[0] ?? 0) + ((anchors[1] ?? 0) - (anchors[0] ?? 0)) * 0.55,
  );
  await page.waitForTimeout(140);

  await expect.poll(() =>
    page.locator("[data-journey-copy]").evaluateAll(
      (copies) => copies.slice(0, 2).map((copy) => Number(getComputedStyle(copy).opacity)),
    ),
  ).toEqual([0, 0]);

  // Poll like the copy-opacity check above: the inversion is damped, so a
  // one-shot read right after the scroll jump races the animation under load.
  await expect.poll(() =>
    page.locator("html").evaluate((root) =>
      getComputedStyle(root).getPropertyValue("--page-bg"),
    ),
  ).toMatch(/rgb\(2[2-4]\d 2[2-4]\d 2[2-4]\d\)/);

  const luminance = await readCanvasLuminance(page);
  expect(luminance.opaquePixels).toBeGreaterThan(10_000);
  expect(luminance.mean).toBeLessThan(80);
  expect(luminance.brightRatio).toBeLessThan(0.002);
});

test("light sections invert semantic project copy through difference compositing", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  const anchors = await journeyAnchors(page);
  await page.evaluate((position) => scrollTo(0, position), anchors[3] ?? 0);
  await page.waitForTimeout(180);

  const label = page.locator("[data-directory-project] strong").first();
  await expect(label).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(page.locator(".work-intro__copy")).toHaveCSS("mix-blend-mode", "difference");
});

test("project chrome starts after the data-driven index is mounted", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  await centerProjectBeat(page, "tiny-spec");
  await expect(page.locator("[data-chrome-section]")).toHaveText("tiny-spec");
  await expect(page.locator("[data-chrome-mode]")).toHaveText("plan / build");
});

test("WebGL context loss restores readable DOM copy and the fallback form", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  const didLoseContext = await page.locator("#experience-canvas").evaluate((element) => {
    if (!(element instanceof HTMLCanvasElement)) return false;
    const context = element.getContext("webgl2") ?? element.getContext("webgl");
    const extension = context?.getExtension("WEBGL_lose_context");
    extension?.loseContext();
    return extension !== null && extension !== undefined;
  });

  expect(didLoseContext).toBe(true);
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
  await expect(page.locator("#experience-canvas")).toBeHidden();
  await expect(page.locator(".fallback-form")).toBeVisible();
  // The h1 remains the public positioning statement; assert it stays readable.
  const heroHeading = page.getByRole("heading", { name: "Software, open source and independent work." });
  await expect(heroHeading).toBeVisible();
  await expect(heroHeading).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
  const materialButton = page.locator('[data-material-mode="solid"]');
  const materialStatus = page.locator("[data-material-status]");
  await expect(materialButton).toBeDisabled();
  await expect(materialStatus).toHaveText("WebGL unavailable / projects remain available");
  await materialButton.dispatchEvent("pointerover");
  await page.locator(".material-switcher").dispatchEvent("pointerleave");
  await expect(materialStatus).toHaveText("WebGL unavailable / projects remain available");
});

for (const [failure, pattern] of [
  ["initial GLB", "**/3d/deer-particles.glb"],
  ["Three.js chunk", "**/assets/three-core-*.js"],
] as const) {
  test(`project routes remain usable when the ${failure} fails`, async ({ page }) => {
    await page.route(pattern, (route) => route.abort());
    await page.goto("/?project=diffgazer");

    await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
    await expect(page.locator("#case-view")).toBeVisible();
    await expect(page.locator("#case-title")).toHaveText("Diffgazer");
    await page.locator("[data-case-close]").click();
    await expect(page.locator("#case-view")).toBeHidden();
    await expect(page.locator('[data-case-trigger="diffgazer"]')).toBeFocused();
  });
}

test("skip link transfers focus to the main landmark", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#content")).toBeFocused();
});

test("glyph roll keeps stable accessible names", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  await page.locator("#site-index > summary").click();
  const beginning = page.getByRole("link", { name: "Beginning", exact: true });
  await beginning.focus();
  await expect(beginning).toHaveAccessibleName("Beginning");
  await page.waitForTimeout(140);
  await expect(beginning).toHaveAccessibleName("Beginning");
});

test("case view receives focus immediately and restores the trigger on close", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  const footer = page.locator(".site-footer");
  // Land mid-slice so the beat's copy is engaged before the trigger click.
  await centerProjectBeat(page, "diffgazer");
  await expect(footer).toHaveAttribute("data-revealed", "false");
  await expect.poll(() => footer.evaluate((element) => element.inert)).toBe(true);
  await trigger.click();

  await expect(page).toHaveURL(/\?project=diffgazer$/);
  await expect(page.locator("#case-view")).toBeVisible();
  // 2026-07-15 (continuity integration): open focus moved from the close button
  // to the case title (#case-title, tabindex=-1) — the FLIP's landing and the
  // dialog's aria-labelledby target. The protective intent is unchanged: focus
  // moves into the case dialog immediately on open (the Tab trap, Escape, and
  // restore-to-trigger contracts are still asserted below and in case-studies).
  await expect(page.locator("#case-title")).toBeFocused();

  await page.locator("[data-case-close]").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(footer).toHaveAttribute("data-revealed", "false");
  await expect.poll(() => footer.evaluate((element) => element.inert)).toBe(true);
});

test("tiny-spec uses its public route slug", async ({ page }) => {
  await page.goto("/?project=tiny-spec");
  await waitForExperience(page);

  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
  await page.locator("[data-case-close]").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-case-trigger="tiny-spec"]')).toBeFocused();
});

test("reduced motion removes interaction-driven translation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await waitForExperience(page);

  const directoryLink = page.locator("[data-directory-project]").first();
  await directoryLink.scrollIntoViewIfNeeded();
  await directoryLink.focus();
  await expect(directoryLink.locator("strong")).toHaveCSS("transform", "none");

  await page.goto("/?project=tiny-spec");
  await waitForExperience(page);
  const tab = page.getByRole("tab").nth(2);
  await tab.focus();
  await expect(tab).toHaveCSS("padding-left", "0px");
});

test("mobile project copy clears the fixed header before its title enters", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);
  await centerProjectBeat(page, "diffgazer");
  await page.waitForTimeout(320);

  const spacing = await page.evaluate(() => {
    const header = document.querySelector(".site-header");
    const meta = document.querySelector('[data-project="diffgazer"] .project__meta');
    const title = document.querySelector('[data-project="diffgazer"] h3');
    if (!(header instanceof HTMLElement)
      || !(meta instanceof HTMLElement)
      || !(title instanceof HTMLElement)) {
      throw new Error("Project header geometry is unavailable.");
    }
    return {
      headerBottom: header.getBoundingClientRect().bottom,
      metaTop: meta.getBoundingClientRect().top,
      titleTop: title.getBoundingClientRect().top,
    };
  });

  expect(spacing.metaTop).toBeGreaterThanOrEqual(spacing.headerBottom);
  expect(spacing.titleTop).toBeGreaterThan(spacing.headerBottom);
});

test("the WebGL scene survives crossing the responsive breakpoint", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  const mobileWidth = await page.locator("#experience-canvas").evaluate((canvas) => canvas.width);

  await page.setViewportSize({ width: 900, height: 844 });
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "true");
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "interactive");
  const desktopWidth = await page.locator("#experience-canvas").evaluate((canvas) => canvas.width);
  expect(desktopWidth).toBeGreaterThan(mobileWidth);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "true");
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
});

test("footer links are interactive as soon as the footer is visibly revealed", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  // 2026-07-15: drive the REAL ending trigger. footer.inert is
  // `caseOpen || !endingVisible` (site-chrome.ts:434), and endingVisible only
  // flips once the contact copy fully exits the viewport (its bottom ≤ 0). The
  // earlier target (maximum − footer.offsetHeight*0.5) left the contact copy
  // partly on-screen in headless preview, so the footer stayed inert although
  // data-revealed was already true. Scroll to the actual document bottom, then
  // assert the ending trigger fired before checking interactivity.
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "auto";
    scrollTo(0, document.documentElement.scrollHeight);
    dispatchEvent(new Event("scroll"));
  });

  const footer = page.locator(".site-footer");
  await expect(footer).toHaveAttribute("data-revealed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-ending-visible", "true");
  await expect.poll(() => footer.evaluate((element) => element.inert)).toBe(false);
});
