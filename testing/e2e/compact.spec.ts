import { expect, test, type Locator } from "@playwright/test";

test.use({
  viewport: { width: 296, height: 418 },
  isMobile: true,
  hasTouch: true,
  contextOptions: { reducedMotion: "reduce" },
});

async function expectTapTargets(controls: Locator) {
  const issues = await controls.evaluateAll(elements => {
    const boxes = elements.map(element => element.getBoundingClientRect());
    return elements.flatMap((element, index) => {
      const { left, right, top, bottom } = boxes[index];
      const name = element.getAttribute("aria-label") || element.textContent?.replace(/\s+/g, " ").trim();
      if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) return [`${name} is clipped`];
      const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
      if (!element.contains(hit)) return [`${name} cannot receive a tap at its centre`];
      // Two controls can both receive a centre tap while sharing part of their hit area.
      const overlaps = boxes.slice(0, index).some(box =>
        left < box.right && right > box.left && top < box.bottom && bottom > box.top
      );
      return overlaps ? [`${name} overlaps another control`] : [];
    });
  });
  expect(issues).toEqual([]);
}

test("Work and reader actions stay clear of navigation on a short phone", async ({ page }) => {
  await page.goto("/?project=specdivide");
  const reader = page.getByRole("dialog");
  const header = page.getByRole("banner");
  await expect(reader).toBeFocused({ timeout: 16_000 });
  await header.locator("[data-close]").tap();

  const work = page.getByRole("main");
  await expect(work.locator('a[aria-current="true"]')).toHaveAttribute("href", "/?project=specdivide");
  await expectTapTargets(work.getByRole("link"));
  await work.locator("[data-summary]").getByRole("link").tap();
  await expect(reader).toBeFocused();
  await expect(page).toHaveURL("/?project=specdivide");

  await header.locator("#menu").tap();
  await page.getByRole("navigation").locator('a[href="/?project=nuke-skills"]').tap();
  await expect(page).toHaveURL("/?project=nuke-skills");
  await expectTapTargets(header.getByRole("button"));
  await expect(reader.getByRole("link")).toBeVisible();
  await expectTapTargets(reader.locator("a, [data-enter], nav button"));
  await reader.locator("[data-enter]").tap();
  await expect(reader.getByRole("navigation").getByRole("button").nth(1)).toHaveAttribute("aria-current", "true");
});
