import { expect, test } from "@playwright/test";
import {
  clickCaseTrigger,
  waitForExperience,
} from "../helpers/experience";

test("pagehide releases intro scroll lock", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);

  // Experience publishes ready after intro.start(); the lock must still be held
  // on that same frame (hero-intro uses the same atomic read).
  const locked = await page.evaluate(() => ({
    overflow: document.documentElement.style.overflow,
    introState: document.documentElement.dataset.introState,
  }));
  expect(locked.overflow).toBe("hidden");
  expect(locked.introState).not.toBe("settled");

  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
  });

  expect(await page.evaluate(() => ({
    overflow: document.documentElement.style.overflow,
    ownsApplication: Reflect.has(window, Symbol.for("b4r7x.application-owner")),
  }))).toEqual({
    overflow: "",
    ownsApplication: false,
  });
});
test("skip link transfers focus to the main landmark", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  expect(await page.evaluate(() => {
    const root = document.documentElement;
    const skip = document.querySelector<HTMLAnchorElement>(".skip-link");
    if (skip === null) throw new Error("Skip link is unavailable.");
    root.style.scrollBehavior = "smooth";
    skip.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    const pending = root.style.scrollBehavior;
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
    return [pending, root.style.scrollBehavior];
  })).toEqual(["auto", "smooth"]);

  await page.reload();
  await waitForExperience(page);

  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#content")).toBeFocused();
});

test("case view receives focus immediately and restores the trigger on close", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);

  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  const footer = page.locator(".site-footer");
  await expect(footer).toHaveAttribute("data-revealed", "false");
  await expect.poll(() => footer.evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Site footer is unavailable.");
    return element.inert;
  })).toBe(true);
  await clickCaseTrigger(page, "diffgazer");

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
  await expect.poll(() => footer.evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Site footer is unavailable.");
    return element.inert;
  })).toBe(true);
});

test("splitbrief uses its public route slug", async ({ page }) => {
  await page.goto("/?project=splitbrief");
  await waitForExperience(page);

  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
  await page.locator("[data-case-close]").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-case-trigger="splitbrief"]')).toBeFocused();
});

test("concepts compatibility URL preserves search and hash", async ({ page }) => {
  await page.goto("/concepts.html?project=splitbrief#contact");
  await expect(page).toHaveURL(/\/?\?project=splitbrief#contact$/);
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
});
