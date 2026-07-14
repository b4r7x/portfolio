import { expect, test } from "@playwright/test";

async function waitForExperience(page: import("@playwright/test").Page): Promise<void> {
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
  ).toBe("true");
}

async function expectMaterialPreviewToSettle(
  page: import("@playwright/test").Page,
): Promise<void> {
  await page.locator(".material-switcher").scrollIntoViewIfNeeded();
  await page.waitForTimeout(240);
  await page.locator('[data-material-mode="solid"]').click();
  await expect(page.locator("[data-material-status]")).toHaveText("solid / locked");

  await page.waitForTimeout(80);
  const earlyFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(650);
  const resolvedFrame = await page.locator("#experience-canvas").screenshot();
  expect(resolvedFrame.equals(earlyFrame)).toBe(false);

  await page.waitForTimeout(350);
  const settledFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const idleFrame = await page.locator("#experience-canvas").screenshot();
  expect(idleFrame.equals(settledFrame)).toBe(true);
}

test("project media is loaded on demand and released after closing", async ({ page }) => {
  const mediaRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("diffgazer-demo")) mediaRequests.push(request.url());
  });

  await page.goto("/");
  await waitForExperience(page);
  expect(mediaRequests).toEqual([]);
  await expect(page.locator("#case-view video")).toHaveCount(0);

  await page.locator('[data-case-trigger="diffgazer"]').click();
  const video = page.locator("#case-view video");
  await expect(video).toBeVisible();
  await expect.poll(() => mediaRequests.length).toBeGreaterThan(0);
  await expect.poll(() => video.evaluate((element) => !element.paused)).toBe(true);

  await page.getByRole("button", { name: "Pause demo" }).click();
  await expect.poll(() => video.evaluate((element) => element.paused)).toBe(true);
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(page.locator("#case-view video")).toHaveCount(0);
});

test("system stages work with pointer and roving keyboard focus", async ({ page }) => {
  await page.goto("/?project=tiny-spec");
  await waitForExperience(page);

  const tabs = page.getByRole("tab");
  await expect(tabs).toHaveCount(6);
  await tabs.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#case-step-title")).toHaveText("Compile Task Briefs");
  await expect(page.locator('[data-trace-step="1"]')).toHaveClass(/is-active/);

  await page.keyboard.press("End");
  await expect(tabs.last()).toBeFocused();
  await expect(page.locator("#case-step-title")).toHaveText("Compare result to brief");
  await expect.poll(() => page.locator("#case-media-stage").evaluate((element) =>
    getComputedStyle(element).getPropertyValue("--active-position").trim(),
  )).toBe("100%");

  await tabs.nth(3).click();
  await expect(page.locator("#case-step-title")).toHaveText("Give routine work to the implementer");
});

test("mobile case studies scroll without horizontal page overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?project=tiny-spec");
  await waitForExperience(page);

  const layout = await page.locator("#case-view").evaluate((view) => ({
    clientWidth: view.clientWidth,
    scrollWidth: view.scrollWidth,
    clientHeight: view.clientHeight,
    scrollHeight: view.scrollHeight,
  }));
  expect(layout.scrollWidth).toBe(layout.clientWidth);
  expect(layout.scrollHeight).toBeGreaterThan(layout.clientHeight * 3);

  const steps = page.locator("#case-steps");
  const stepLayout = await steps.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(stepLayout.scrollWidth).toBeGreaterThan(stepLayout.clientWidth);
  await page.getByRole("tab").nth(4).click();
  await expect(page.locator("#case-step-title")).toHaveText("Run the repository gates");
});

test("reduced motion keeps project videos paused", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  const video = page.locator("#case-view video");
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((element) => element.paused)).toBe(true);
  await expect(page.getByRole("button", { name: "Play demo" })).toBeVisible();
  await expect(video).toHaveCSS("transition-duration", "0s");
});

test("desktop project sculptures keep moving after scroll settles", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);
  await page.locator('[data-project="nuke-skills"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1_400);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(false);
});

test("desktop case sculpture keeps moving after the open transition settles", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);
  await page.waitForTimeout(500);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(false);
});

test("reduced-motion case sculpture remains still after opening", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(true);
});

test("mobile case sculpture remains still after opening", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(true);
});

test("mobile project sculptures settle instead of idling forever", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);
  await page.locator('[data-project="nuke-skills"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1_400);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(true);
});

test("mobile material previews finish without enabling idle scene motion", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);

  await expectMaterialPreviewToSettle(page);
});

test("reduced-motion material previews finish without enabling idle scene motion", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await waitForExperience(page);

  await expectMaterialPreviewToSettle(page);
});

// 2026-07-13 (phase 3.1 case-study depth): the media slot became an authored
// instrument. The following pin the new contracts — Diffgazer's findings
// registry, the tiny-spec system map, next-case routing, and the dialog focus
// contracts the Tester lens flagged as previously unasserted.

test("diffgazer findings registry is keyboard operable and reveals evidence", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  const rows = page.locator("#case-registry-list [data-registry-row]");
  await expect(rows).toHaveCount(5);
  await expect(page.locator("#case-registry-locus")).toContainText("case-controller.ts");

  await rows.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(1)).toBeFocused();
  await expect(rows.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#case-registry-fields")).toContainText("innerHTML");

  await page.keyboard.press("End");
  await expect(rows.nth(4)).toBeFocused();
  await expect(page.locator("#case-registry-locus")).toContainText("case-studies.spec.ts");

  await rows.nth(2).click();
  await expect(page.locator("#case-registry-fields")).toContainText("per-frame allocations");
});

test("tiny-spec renders a live system map and hides the findings registry", async ({ page }) => {
  await page.goto("/?project=tiny-spec");
  await waitForExperience(page);

  await expect(page.locator("#case-media-stage .case-view__map")).toBeVisible();
  await expect(page.locator("#case-media-stage [data-trace-step]")).toHaveCount(6);
  await expect(page.locator("#case-registry")).toBeHidden();
});

test("nuke-skills shows the skill registry and the install line", async ({ page }) => {
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);

  await expect(page.locator("#case-registry-list [data-registry-row]")).toHaveCount(10);
  await expect(page.locator(".case-view__install-code")).toHaveText("npx skills add b4r7x/nuke-skills");
});

test("the next-case link advances through the existing routing", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  await page.locator(".case-view__next-link").click();
  await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("tiny-spec");
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
});

test("closing a case returns focus to the opening trigger", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);

  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  await expect(page.locator("#case-view")).toBeVisible();

  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("the open case dialog traps Tab focus", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  await page.locator("[data-case-close]").focus();
  await page.keyboard.press("Shift+Tab");
  const trapped = await page.evaluate(() =>
    document.getElementById("case-view")?.contains(document.activeElement) ?? false,
  );
  expect(trapped).toBe(true);
});
