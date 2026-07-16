import { devices, expect, test } from "@playwright/test";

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

// 2026-07-15 (constellation integration): agent-skills joined as project 03.
// The work directory grows to four rows and its case carries the full
// skill registry with its own install line.
// 2026-07-16 (data refresh): the repo is 31 skills — nuke-audit/nuke-fix
// moved out to nuke-skills, so the registry count drops from 33 to 31.
test("agent-skills is project 03 with the 31-skill registry", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await expect(page.locator("[data-directory-project]")).toHaveCount(4);
  await expect(page.locator("[data-directory-project]").nth(2)).toHaveAttribute(
    "data-directory-project",
    "agent-skills",
  );

  await page.goto("/?project=agent-skills");
  await waitForExperience(page);
  await expect(page.locator("#case-title")).toHaveText("agent-skills");
  await expect(page.locator("#case-registry-list [data-registry-row]")).toHaveCount(31);
  await expect(page.locator(".case-view__install-code")).toHaveText("npx skills add b4r7x/agent-skills");
});

test("the next-case link advances through the existing routing", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  await page.locator(".case-view__next-link").click();
  await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("tiny-spec");
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");

  // 2026-07-15: the chain follows data order — tiny-spec → agent-skills (03)
  // → nuke-skills (04), the toolbox-before-doctrine pairing.
  await page.locator(".case-view__next-link").click();
  await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("agent-skills");
  await expect(page.locator("#case-title")).toHaveText("agent-skills");

  await page.locator(".case-view__next-link").click();
  await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("nuke-skills");
  await expect(page.locator("#case-title")).toHaveText("nuke-skills");
});

// 2026-07-16 (machine-handoff integration): the over-scroll next-case handoff
// state machine — idle → armed → committed | sprung → idle, transitions logged
// on window.__caseHandoff. Spring-back must never navigate; commit must.
const handoffTransitions = (page: import("@playwright/test").Page): Promise<string[]> =>
  page.evaluate(() =>
    (window as unknown as { __caseHandoff: { transitions(): string[] } })
      .__caseHandoff.transitions(),
  );

test("over-scroll below the threshold springs back and never navigates", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.evaluate(() => {
    const view = document.getElementById("case-view");
    if (view !== null) view.scrollTop = view.scrollHeight;
  });
  await page.waitForTimeout(400);
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 120);
  await page.mouse.wheel(0, 80);
  await page.waitForTimeout(900);

  const transitions = (await handoffTransitions(page)).join(",");
  expect(transitions).toContain("idle→armed");
  expect(transitions).toContain("armed→sprung");
  expect(transitions).not.toContain("committed");
  expect(new URL(page.url()).searchParams.get("project")).toBe("diffgazer");
  await expect(page.locator("#case-title")).toHaveText("Diffgazer");
});

test("over-scroll past the threshold commits and hands off to the next case", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.evaluate(() => {
    const view = document.getElementById("case-view");
    if (view !== null) view.scrollTop = view.scrollHeight;
  });
  await page.waitForTimeout(400);
  await page.mouse.move(720, 450);
  for (let spin = 0; spin < 6; spin += 1) {
    await page.mouse.wheel(0, 220);
    await page.waitForTimeout(40);
  }

  await expect.poll(
    () => new URL(page.url()).searchParams.get("project"),
    { timeout: 10_000 },
  ).toBe("tiny-spec");
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
  const transitions = (await handoffTransitions(page)).join(",");
  expect(transitions).toContain("armed→committed");
  await expect.poll(() =>
    page.evaluate(() => document.activeElement?.id ?? ""),
  ).toBe("case-title");
});

test("reduced motion keeps the next-case row a plain link", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  // Native navigation (no preventDefault under reduced motion): the click
  // performs a full page load of the next case URL.
  await page.locator(".case-view__next-link").click();
  await waitForExperience(page);
  expect(new URL(page.url()).searchParams.get("project")).toBe("tiny-spec");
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

// 2026-07-16 (mobile round 4, M1): the over-scroll machine stays fine-pointer
// only — on coarse pointer the git-diff trailer is honest copy plus a tap
// affordance that forwards to the NEXT CASE link (standard open, no morph).

async function touchSwipe(
  page: import("@playwright/test").Page,
  fromY: number,
  toY: number,
): Promise<void> {
  const client = await page.context().newCDPSession(page);
  const x = 195;
  const steps = 8;
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y: fromY }],
  });
  for (let step = 1; step <= steps; step += 1) {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: fromY + ((toY - fromY) * step) / steps }],
    });
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await client.detach();
}

test.describe("coarse pointer next-case", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("touch over-scroll never arms and the trailer is honest", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      if (view !== null) view.scrollTop = view.scrollHeight;
    });
    await page.waitForTimeout(400);
    await touchSwipe(page, 700, 250);
    await touchSwipe(page, 700, 250);
    await page.waitForTimeout(300);

    expect(await handoffTransitions(page)).toHaveLength(0);
    await expect(page.locator("[data-handoff-status]")).toHaveText(
      "unstaged change · tap to apply",
    );
    expect(new URL(page.url()).searchParams.get("project")).toBe("diffgazer");
  });

  test("tapping the trailer block opens the next case", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    const trailer = page.locator("[data-case-handoff]");
    await trailer.scrollIntoViewIfNeeded();
    const box = await trailer.boundingBox();
    if (box === null) throw new Error("trailer has no bounding box");
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);

    await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("tiny-spec");
    await expect(page.locator("#case-title")).toHaveText("tiny-spec");
    // A plain standard open — the morph machine never runs.
    expect((await handoffTransitions(page)).join(",")).not.toContain("committed");
  });
});

test("fine pointer keeps the scroll promise after the copy refactor", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await expect(page.locator("[data-handoff-status]")).toHaveText(
    "unstaged change · keep scrolling to apply",
  );
});

test("reduced motion renders the plain-link promise", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await expect(page.locator("[data-handoff-status]")).toHaveText(
    "unstaged change · open next case to apply",
  );
});

// 2026-07-16 (mobile round 4, M2 + M3): the bay-nav stepper — one instrument
// on the system panel and the registry detail. Arrows clamp at the ends via
// aria-disabled; every activation recenters the active tab/chip in its strip.

// The device descriptor minus defaultBrowserType — Playwright forbids forcing
// a browser type from inside a describe group.
const iphone13 = devices["iPhone 13"];

test.describe("mobile bay steppers", () => {
  test.use({
    userAgent: iphone13.userAgent,
    deviceScaleFactor: iphone13.deviceScaleFactor,
    isMobile: iphone13.isMobile,
    hasTouch: iphone13.hasTouch,
    viewport: { width: 390, height: 844 },
  });

  test("system stepper walks stages with arrows and recenters the strip", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    // Bring strip AND panel fully into view before stepping: a moving arrow
    // makes Playwright's actionability retries re-dispatch the click, and
    // recenterStripChip scrolls only the strip, never the case scroller — so
    // this pre-scroll is what settles the layout for the clicks.
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      const strip = document.getElementById("case-steps");
      if (view !== null && strip !== null) {
        view.scrollTop += strip.getBoundingClientRect().top - 120;
      }
    });
    // Never getByRole("tab") on diffgazer — registry rows are tabs too.
    const tabs = page.locator("#case-steps [role='tab']");
    const prev = page.locator("#case-step-prev");
    const next = page.locator("#case-step-next");
    await expect(prev).toHaveAttribute("aria-disabled", "true");
    const hit = await next.boundingBox();
    if (hit === null) throw new Error("next arrow has no bounding box");
    expect(hit.width).toBeGreaterThanOrEqual(44);
    expect(hit.height).toBeGreaterThanOrEqual(44);

    await next.click();
    await expect(page.locator("#case-step-position")).toHaveText("02 / 05");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#case-step-status")).toHaveText(
      "Stage 2 of 5: Attach nearby source",
    );
    await expect(prev).toHaveAttribute("aria-disabled", "false");

    for (let stage = 3; stage <= 5; stage += 1) {
      await next.click();
      await expect(page.locator("#case-step-position")).toHaveText(`0${stage} / 05`);
    }
    await expect(next).toHaveAttribute("aria-disabled", "true");
    // Clamped, no wrap — dispatch directly: a click() would wait forever for
    // the aria-disabled arrow to become actionable.
    await next.dispatchEvent("click");
    await expect(page.locator("#case-step-position")).toHaveText("05 / 05");
    // Active tab auto-scrolled into view (smooth — poll).
    await expect.poll(() => tabs.nth(4).evaluate((tab) => {
      const strip = tab.closest("#case-steps");
      if (strip === null) return false;
      const stripRect = strip.getBoundingClientRect();
      const rect = tab.getBoundingClientRect();
      return rect.left >= stripRect.left - 1 && rect.right <= stripRect.right + 1;
    })).toBe(true);
  });

  test("registry is a chip strip whose stepper keeps reading and choosing together", async ({ page }) => {
    await page.goto("/?project=agent-skills");
    await waitForExperience(page);
    const list = page.locator("#case-registry-list");
    const dims = await list.evaluate((element) => ({
      sw: element.scrollWidth,
      cw: element.clientWidth,
      h: element.getBoundingClientRect().height,
    }));
    expect(dims.sw).toBeGreaterThan(dims.cw); // horizontal strip…
    expect(dims.h).toBeLessThan(240); // …not a 4700px column

    await expect(page.locator("#case-registry-position")).toHaveText("01 / 31");
    await expect(page.locator("#case-registry-prev")).toHaveAttribute("aria-disabled", "true");
    // Same stability rule as the system stepper: strip + detail fully in view
    // before stepping, and each step settles before the next dispatch.
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      const strip = document.getElementById("case-registry-list");
      if (view !== null && strip !== null) {
        view.scrollTop += strip.getBoundingClientRect().top - 120;
      }
    });
    const next = page.locator("#case-registry-next");
    for (let entry = 2; entry <= 7; entry += 1) {
      await next.click();
      await expect(page.locator("#case-registry-position")).toHaveText(
        `${String(entry).padStart(2, "0")} / 31`,
      );
    }
    const chips = page.locator("#case-registry-list [data-registry-row]");
    await expect(chips.nth(6)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#case-registry-locus")).toContainText("react-design-patterns");
    await expect(page.locator("#case-registry-status")).toHaveText(
      "Entry 7 of 31: react-design-patterns",
    );
    await expect.poll(() => chips.nth(6).evaluate((chip) => {
      const strip = chip.closest("#case-registry-list");
      if (strip === null) return false;
      const stripRect = strip.getBoundingClientRect();
      const rect = chip.getBoundingClientRect();
      return rect.left >= stripRect.left - 1 && rect.right <= stripRect.right + 1;
    })).toBe(true);

    // Strip and detail coexist in one viewport after stepping.
    const gap = await page.evaluate(() => {
      const strip = document.getElementById("case-registry-list");
      const detail = document.getElementById("case-registry-detail");
      if (strip === null || detail === null) return Number.NaN;
      return detail.getBoundingClientRect().top - strip.getBoundingClientRect().bottom;
    });
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(400);

    // Page-level no-horizontal-scroll invariant holds with two strips.
    const layout = await page.locator("#case-view").evaluate((view) => ({
      cw: view.clientWidth,
      sw: view.scrollWidth,
    }));
    expect(layout.sw).toBe(layout.cw);
  });

  test("reduced motion steppers settle instantly", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    await page.locator("#case-step-next").click();
    await expect(page.locator("#case-step-position")).toHaveText("02 / 05");
    await expect(page.locator("#case-steps [role='tab']").nth(1)).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});

// 2026-07-16 (fix-final-two): at 500px the strip width is not a multiple of
// the 15rem chip width, so the old scrollIntoView target sat 20px off the
// nearest snap position and the proximity snap clipped every stepped-to chip
// but the last. The poll demands a settled strip (scrollLeft stable) that
// still shows the chip whole — the pre-fix snap-back is stable but clipped.
test.describe("mobile bay steppers at 500px", () => {
  test.use({
    userAgent: iphone13.userAgent,
    deviceScaleFactor: iphone13.deviceScaleFactor,
    isMobile: iphone13.isMobile,
    hasTouch: iphone13.hasTouch,
    viewport: { width: 500, height: 844 },
  });

  test("stepped-to system chips settle whole inside the strip", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      const strip = document.getElementById("case-steps");
      if (view !== null && strip !== null) {
        view.scrollTop += strip.getBoundingClientRect().top - 120;
      }
    });
    const next = page.locator("#case-step-next");
    for (let stage = 2; stage <= 4; stage += 1) {
      await next.click();
      await expect(page.locator("#case-step-position")).toHaveText(`0${stage} / 05`);
    }
    await expect.poll(() => page.locator("#case-steps [role='tab']").nth(3).evaluate(async (tab) => {
      const strip = tab.closest("#case-steps");
      if (strip === null) return false;
      const before = strip.scrollLeft;
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (strip.scrollLeft !== before) return false;
      const stripRect = strip.getBoundingClientRect();
      const rect = tab.getBoundingClientRect();
      return rect.left >= stripRect.left - 1 && rect.right <= stripRect.right + 1;
    })).toBe(true);
  });

  test("stepped-to registry chips settle whole inside the strip", async ({ page }) => {
    await page.goto("/?project=agent-skills");
    await waitForExperience(page);
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      const strip = document.getElementById("case-registry-list");
      if (view !== null && strip !== null) {
        view.scrollTop += strip.getBoundingClientRect().top - 120;
      }
    });
    const next = page.locator("#case-registry-next");
    for (let entry = 2; entry <= 5; entry += 1) {
      await next.click();
      await expect(page.locator("#case-registry-position")).toHaveText(
        `${String(entry).padStart(2, "0")} / 31`,
      );
    }
    await expect.poll(() => page.locator("#case-registry-list [data-registry-row]").nth(4).evaluate(async (chip) => {
      const strip = chip.closest("#case-registry-list");
      if (strip === null) return false;
      const before = strip.scrollLeft;
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (strip.scrollLeft !== before) return false;
      const stripRect = strip.getBoundingClientRect();
      const rect = chip.getBoundingClientRect();
      return rect.left >= stripRect.left - 1 && rect.right <= stripRect.right + 1;
    })).toBe(true);
  });
});

test("desktop keeps the bay steppers hidden and the registry vertical", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await expect(page.locator("#case-step-prev")).toBeHidden();
  await expect(page.locator("#case-registry-prev")).toBeHidden();
  const dims = await page.locator("#case-registry-list").evaluate((element) => ({
    sw: element.scrollWidth,
    cw: element.clientWidth,
  }));
  expect(dims.sw).toBe(dims.cw);
});
