import { expect, test, type Page } from "@playwright/test";

async function openSection(page: Page, section: "form" | "work" | "contact") {
  await page.goto("/#" + section);
  await expect(page.getByRole("main").locator("#page")).toBeVisible({ timeout: 16_000 });
}

function depth(page: Page) {
  return page.evaluate(() => window.scrollY / window.innerHeight);
}

test("dragging a Work figure preserves the selection and Space opens it", async ({ page }) => {
  await openSection(page, "work");
  const grip = page.locator("#page .grip");
  const selected = page.locator('.strip a[aria-current="true"]');
  const href = await selected.evaluate(link => (link as HTMLAnchorElement).href);
  const start = await depth(page);
  const box = await grip.boundingBox();
  if (!box) throw new Error("Missing the Work figure's hit area");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + box.width / 4, y, { steps: 4 });
  await expect(grip).toHaveCSS("cursor", "grabbing");
  await page.mouse.up();
  await expect(grip).toHaveCSS("cursor", "grab");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page).toHaveURL(/#work$/);

  // The focused figure owns the arrow keys, so turning it must keep the selection.
  await grip.press("ArrowRight");
  expect(await depth(page)).toBeCloseTo(start, 2);
  await grip.press("Space");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(href);
});

test("the Contact patch moves the page in both directions and keeps its buttons in sync", async ({ page }) => {
  await openSection(page, "contact");
  const choices = page.locator(".patch").getByRole("button");
  const deer = choices.first();
  const wolf = choices.last();
  await expect(deer).toHaveAttribute("aria-pressed", "true");
  const start = await depth(page);
  await wolf.click();
  await expect(wolf).toHaveAttribute("aria-pressed", "true");
  await expect(deer).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => depth(page)).toBeGreaterThan(start + 1);

  await deer.press("Enter");
  await expect(deer).toHaveAttribute("aria-pressed", "true");
  await expect(wolf).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => depth(page)).toBeCloseTo(start, 2);
});

test.describe("phone with reduced motion", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("Form materials swap passages in place and preserve the selection through theme and rotation", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openSection(page, "form");
    const form = page.locator("#page");
    const materials = form.locator(".materials");
    const buttons = materials.getByRole("button");
    const copy = form.locator(".form-copy > :is(h1, p.body):visible");
    const email = form.getByRole("link");
    const bounds = () => buttons.evaluateAll(items => items.map(item => {
      const { x, y, width, height } = item.getBoundingClientRect();
      return [x, y, width, height].map(Math.round);
    }));

    async function choose(index: number) {
      const button = buttons.nth(index);
      await button.tap();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(materials.locator('[aria-pressed="true"]')).toHaveCount(1);
      await expect(button).toBeFocused();
      await expect(email).toHaveAttribute("href", /^mailto:/);
      await email.tap({ trial: true });
    }

    await expect(buttons).toHaveCount(4);
    await expect(buttons.first()).toHaveAttribute("aria-pressed", "true");
    const start = await depth(page);
    const portrait = await bounds();
    const passages: string[][] = [];
    for (const index of [0, 1, 2, 3]) {
      await choose(index);
      await expect(copy).toHaveText([/\S/, /\S/]);
      passages.push(await copy.allTextContents());
      expect(await bounds()).toEqual(portrait);
    }
    expect(new Set(passages.map(([heading]) => heading)).size).toBe(4);
    expect(new Set(passages.map(([, body]) => body)).size).toBe(4);

    const selected = await depth(page);
    expect(selected).toBeGreaterThan(start);
    const body = page.locator("body");
    const color = await body.evaluate(element => getComputedStyle(element).color);
    await page.locator("#theme").tap();
    await expect(body).not.toHaveCSS("color", color);
    await expect(buttons.last()).toHaveAttribute("aria-pressed", "true");

    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(() => depth(page)).toBeCloseTo(selected, 2);
    await expect(buttons.last()).toBeInViewport();
    await expect(buttons.last()).toHaveAttribute("aria-pressed", "true");
    await expect(copy).toHaveText(passages[3]);
    const landscape = await bounds();
    for (const index of [2, 1, 0]) {
      await choose(index);
      await expect(copy).toHaveText(passages[index]);
      expect(await bounds()).toEqual(landscape);
    }
    await expect.poll(() => depth(page)).toBeCloseTo(start, 2);
  });
});
