import { expect, test } from "@playwright/test";
import {
  centerProjectBeat,
  clickCaseTrigger,
  waitForExperience,
  waitForIntroSettled,
  waitForSettledCase,
} from "../helpers/experience";

test("pagehide during an active case transition restores exact external inline styles", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await centerProjectBeat(page, "diffgazer");
  await expect(page.locator('[data-case-trigger="diffgazer"]')).toBeVisible();
  const result = await page.evaluate(() => {
    const trigger = document.querySelector<HTMLElement>('[data-case-trigger="diffgazer"]');
    const nodes = [
      trigger?.querySelector<HTMLElement>("h3"),
      trigger?.querySelector<HTMLElement>(".project__meta"),
    ];
    if (trigger === null || nodes.some((node) => node === null || node === undefined)) {
      throw new Error("Transition sentinel nodes are unavailable.");
    }
    const baselines = nodes.map((node, index) => {
      const style = `opacity: 0.${index + 4}; transform: translateX(${index + 2}px); --rollback-sentinel: ${index};`;
      node?.setAttribute("style", style);
      return style;
    });
    trigger.click();
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
    return {
      baselines,
      styles: [
        trigger?.querySelector<HTMLElement>("h3")?.getAttribute("style"),
        trigger?.querySelector<HTMLElement>(".project__meta")?.getAttribute("style"),
      ],
      restoration: history.scrollRestoration,
    };
  });
  expect(result.styles).toEqual(result.baselines);
  expect(result.restoration).toBe("auto");
});

test("WebGL copy ownership preserves a pre-existing marker across A to B retirement", async ({ page }) => {
  await page.route("**/", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      '<p class="meta">working principle / live system</p>',
      '<p class="meta" data-webgl-copy="sentinel">working principle / live system</p>',
    );
    await route.fulfill({ response, body });
  });
  await page.goto("/");
  await waitForExperience(page);
  const marker = page.locator(".chapter-copy--instrument > .meta");
  await expect(marker).toHaveAttribute("data-webgl-copy", "");

  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    await import(/* @vite-ignore */ `${entry.src}?application-cycle=marker-owner`);
  });
  await waitForExperience(page);
  await expect(marker).toHaveAttribute("data-webgl-copy", "");
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
  await expect(marker).toHaveAttribute("data-webgl-copy", "sentinel");
  await expect(page.locator("[data-webgl-copy]")).toHaveCount(1);
});

test("disposing mid-case open restores the case and scroll lock before restart", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await page.evaluate(() => window.dispatchEvent(new WheelEvent("wheel", { deltaY: 120 })));
  await waitForIntroSettled(page);
  await expect(page.locator('[data-case-trigger="diffgazer"]')).toBeVisible();
  await clickCaseTrigger(page, "diffgazer");
  // Park off the work stage before dispose/restart — a residual hover over the
  // trigger can pre-populate the hidden case shell as the next boot lands.
  await page.mouse.move(0, 0);
  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
    history.replaceState(null, "", "/");
    scrollTo(0, innerHeight);
  });

  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    await import(/* @vite-ignore */ `${entry.src}?application-cycle=case-lock`);
  });
  await waitForExperience(page);
  // A hash-less restart normalizes the landing back to the hero and re-arms
  // the intro run; settle it before probing the restored scroll lock, or the
  // wheel below is consumed as the intro skip gesture.
  await page.evaluate(() => window.dispatchEvent(new WheelEvent("wheel", { deltaY: 120 })));
  await waitForIntroSettled(page);
  await page.mouse.move(0, 0);
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(page.locator("#case-view")).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator("#case-title")).toBeEmpty();
  await expect(page.locator("#case-title")).not.toHaveAttribute("style", /.+/);

  const before = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 700);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
});

// A close whose reverse-FLIP has no on-screen card to fly to fades the case
// title out instead, which parks it at visibility:hidden — the reopen has to
// hand it back before it asks for focus, or the dialog opens unfocused.
test("reopening a closed case lands focus in the dialog again", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await waitForSettledCase(page);
  await expect(page.locator("#case-title")).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(page.locator("#case-view")).toBeHidden();

  await clickCaseTrigger(page, "diffgazer");
  await waitForSettledCase(page);
  await expect(page.locator("#case-title")).toBeFocused();

  // Escape reaches the case only through the view's own keydown listener, so
  // it answers here only if the reopen really put focus inside the dialog.
  await page.keyboard.press("Escape");
  await expect(page.locator("#case-view")).toBeHidden();
});
