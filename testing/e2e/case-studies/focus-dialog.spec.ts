import { expect, test } from "@playwright/test";
import { waitForExperience, waitForSettledCase } from "../helpers/experience";

const handoffTransitions = (page: import("@playwright/test").Page): Promise<readonly string[]> =>
  page.evaluate(() => window.__caseHandoff?.transitions() ?? []);

async function scrollCaseToTerminus(page: import("@playwright/test").Page): Promise<void> {
  await page.locator("#case-view").evaluate((view) => {
    view.scrollTop = view.scrollHeight;
    view.dispatchEvent(new Event("scroll"));
  });
  // The route rail stands down at this width, so the bottomed-out state is the
  // trailer itself standing in the viewport.
  await expect(page.locator("#case-actions")).toBeInViewport();
}

test("dialog wraps both directions and escapes", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);

  const traps = page.locator("#case-view").locator(
    'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
  );
  const first = traps.first();
  const last = traps.last();

  await page.locator("[data-case-close]").focus();
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();

  await last.focus();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(page.locator("#case-view")).toBeHidden();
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

  test("casual touch drag stays quiet and the trailer is honest", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    await scrollCaseToTerminus(page);
    // A short residual drag at the bottom stays inside the deadzone.
    await touchSwipe(page, 700, 670);
    await expect.poll(() => handoffTransitions(page)).toHaveLength(0);

    await expect(page.locator("[data-handoff-status]")).toHaveText(
      "unstaged change · pull to apply",
    );
    expect(new URL(page.url()).searchParams.get("project")).toBe("diffgazer");
  });

  test("deliberate touch over-scroll arms and commits the handoff", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    await scrollCaseToTerminus(page);
    // 2026-07-17 budget raise: committing now takes a near-full-screen pull
    // (~460px of finger travel through the rubber band), so the deliberate
    // gesture is a 600px drag — the old 500px drag only grazed the threshold.
    await touchSwipe(page, 780, 180);

    await expect.poll(() => handoffTransitions(page)).toContain("armed→committed");
    await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("splitbrief");
    await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
  });

  test("tapping the trailer block commits the handoff to the next case", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    const trailer = page.locator("[data-case-handoff]");
    await trailer.scrollIntoViewIfNeeded();
    const box = await trailer.boundingBox();
    if (box === null) throw new Error("trailer has no bounding box");
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);

    await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("splitbrief");
    await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
    // The forwarded tap drives the same committed morph as a completed drag.
    expect((await handoffTransitions(page)).join(",")).toContain("committed");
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
