import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 1440, height: 900 } });

async function openReader(page: Page, slug: string) {
  await page.goto("/?project=" + slug);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeFocused({ timeout: 16_000 });
  const chapters = dialog.getByRole("navigation").getByRole("button");
  const top = () => dialog.evaluate(element => element.scrollTop);
  const scroll = (offset: number) => dialog.evaluate((element, value) => {
    element.scrollTop = value;
  }, offset);
  return { dialog, chapters, top, scroll };
}

test("small wheel movements cross the Overview boundary in both directions without snapping", async ({ page }) => {
  const { dialog, chapters, top, scroll } = await openReader(page, "specdivide");
  const steps = dialog.getByRole("group").getByRole("button");
  await chapters.nth(1).click();
  await expect(steps.first()).toHaveAttribute("aria-pressed", "true");
  const first = await top();
  await page.keyboard.press("ArrowRight");
  await expect(steps.nth(1)).toHaveAttribute("aria-pressed", "true");
  const second = await top();

  // Measure the physical distance from two successive controls so this also
  // exercises the agreement between keyboard navigation and native scrolling.
  const stride = second - first;
  await scroll(stride - 4);
  await expect(chapters.first()).toHaveAttribute("aria-current", "true");
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 20);
  await expect(chapters.nth(1)).toHaveAttribute("aria-current", "true");
  expect(await top()).toBeGreaterThan(stride);
  expect(await top()).toBeLessThan(first);
  await page.mouse.wheel(0, -40);
  await expect(chapters.first()).toHaveAttribute("aria-current", "true");

  await scroll(second);
  await expect(steps.nth(1)).toHaveAttribute("aria-pressed", "true");
  const progress = () => dialog.evaluate(el => el.scrollTop / (el.scrollHeight - el.clientHeight));
  const before = await progress();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(top).toBeLessThan(second);
  await expect.poll(progress).toBeCloseTo(before, 3);
  await expect(steps.nth(1)).toHaveAttribute("aria-pressed", "true");
});

test("keyboard browsing selects a skill independently of the single scroll stop", async ({ page }) => {
  const { dialog, chapters, top, scroll } = await openReader(page, "nuke-skills");
  const browse = dialog.getByRole("button", { name: "Browse all" });
  const directory = dialog.getByRole("region", { name: "Browse entries" });
  const categories = directory.getByRole("group").getByRole("button");
  const rows = directory.locator("button[aria-current]");

  await chapters.nth(1).click();
  await expect(browse).toBeVisible();
  const anchor = await top();
  await browse.click();
  await expect(categories.first()).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(categories.nth(1)).toBeFocused();
  await rows.nth(1).press("Enter");
  await expect(browse).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await browse.press("Enter");
  await expect(categories.nth(1)).toBeFocused();
  await expect(rows.nth(2)).toHaveAttribute("aria-current", "true");
  expect(await top()).toBe(anchor);

  // A directory left open must yield to Decisions with the same scroll
  // gesture. Returning restores the hand-picked entry.
  await scroll(anchor * 1.5);
  await expect(chapters.nth(2)).toHaveAttribute("aria-current", "true");
  await expect(directory).toBeHidden();
  await scroll(anchor);
  await browse.click();
  await expect(categories.nth(1)).toBeFocused();
  await expect(rows.nth(2)).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("Escape");
  await expect(browse).toBeFocused();
});

test("scrolling past the final project opens the first project at its Overview", async ({ page }) => {
  const { dialog, chapters, top, scroll } = await openReader(page, "scrubline");
  await chapters.last().click();
  await expect(chapters.last()).toHaveAttribute("aria-current", "true");
  const end = await dialog.evaluate(element => element.scrollHeight - element.clientHeight);
  await scroll(end - 8);
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 40);
  await expect(page).toHaveURL("/?project=diffgazer");
  await expect(chapters.first()).toHaveAttribute("aria-current", "true");
  await expect(dialog).toBeFocused();
  await expect.poll(top).toBe(0);
});
