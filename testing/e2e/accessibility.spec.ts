import { expect, test, type Page, type Route } from "@playwright/test";

async function expectScene(page: Page) {
  const progress = page.getByRole("progressbar");
  const canvas = page.locator("#etch");
  await expect.poll(async () => {
    if (await progress.isVisible() || !(await canvas.isVisible())) return false;
    return canvas.evaluate(async (source: HTMLCanvasElement) => {
      // Sample during a frame, before the compositor clears WebGL's buffer.
      // A uniformly filled surface is not evidence that the scene drew.
      await new Promise(requestAnimationFrame);
      const sample = new OffscreenCanvas(64, 36).getContext("2d")!;
      sample.drawImage(source, 0, 0, 64, 36);
      const pixels = sample.getImageData(0, 0, 64, 36).data;
      return pixels.some((channel, index) => channel !== pixels[index % 4]);
    });
  }, { timeout: 10_000 }).toBe(true);
}

test.describe("Without JavaScript", () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 360, height: 640 } });

  test("all six repositories and contact links are reachable by keyboard", async ({ page }) => {
    await page.goto("/");
    const main = page.getByRole("main");
    await expect(main).toHaveCount(1);
    await expect(page.getByRole("progressbar")).toBeHidden();
    const projects = main.getByRole("list").getByRole("link");
    await expect(projects).toHaveCount(6);
    for (const project of await projects.all()) {
      await page.keyboard.press("Tab");
      await expect(project).toBeFocused();
      await expect(project).toHaveAttribute("href", /^https:\/\/github\.com\/b4r7x\/[\w-]+$/);
    }

    const contact = main.getByRole("navigation");
    const email = contact.getByRole("link", { name: /email/i });
    const profile = contact.getByRole("link", { name: /github/i });
    await page.keyboard.press("Tab");
    await expect(email).toBeFocused();
    await expect(email).toHaveAttribute("href", /^mailto:.+@/);
    await page.keyboard.press("Tab");
    await expect(profile).toBeFocused();
    await expect(profile).toBeInViewport();
    await expect(profile).toHaveAttribute("href", "https://github.com/b4r7x");
  });
});

test("a missing entry script releases focus to the static portfolio and retry link", async ({ page }) => {
  await page.route("**/*", (route) =>
    route.request().resourceType() === "script" ? route.abort() : route.continue()
  );
  await page.goto("/");
  await expect(page.getByRole("progressbar")).toBeHidden();
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  const retry = page.getByRole("link", { name: /try again/i });
  await expect(retry).toBeFocused();
  await expect(retry).toHaveAttribute("href", "/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("list").getByRole("link").first()).toBeFocused();
});

test("a startup error after route setup leaves retry and keyboard input to the static page", async ({ page }) => {
  // Keep the first render pending after the app has restored a deep link.
  await page.route("**/renderer-*.js", () => {}, { times: 1 });
  await page.goto("/?project=specdivide", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#case-view")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new ErrorEvent("error", { error: new Error("Startup failed") })));
  const retry = page.getByRole("link", { name: /try again/i });
  await expect(retry).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/?project=specdivide");
  const reload = page.waitForRequest(request => request.isNavigationRequest(), { timeout: 5000 });
  await retry.click();
  expect(new URL((await reload).url()).pathname).toBe("/");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("progressbar")).toBeHidden({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: /^Index\b/i })).toBeVisible({ timeout: 15_000 });
});

test("the scene and reader open before a late font and keep the chapter usable through resize", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  let delayed: Route | undefined;
  await page.route(/\/archivo-variable-latin(?!-ext).*\.woff2$/, route => { delayed = route; }, { times: 1 });
  const fontReady = () => page.evaluate(() => document.fonts.check('16px "Archivo Variable"', "A"));
  const dialog = page.getByRole("dialog");
  const chapter = dialog.getByRole("navigation").getByRole("button").nth(1);
  try {
    // The load event itself can wait for the intercepted font.
    await page.goto("/?project=specdivide", { waitUntil: "domcontentloaded" });
    await expectScene(page);
    expect(delayed).toBeDefined();
    expect(await fontReady()).toBe(false);
    await expect(dialog).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(chapter).toHaveAttribute("aria-current", "true");
  } finally {
    await delayed?.continue();
  }

  await expect.poll(fontReady).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog.getByRole("heading", { level: 2 })).toBeInViewport({ ratio: 1 });
  const next = dialog.getByRole("button", { name: "Next", exact: true });
  await expect(next).toBeInViewport({ ratio: 1 });
  await next.click();
  await expect(dialog.getByRole("group").getByRole("button").nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(chapter).toHaveAttribute("aria-current", "true");
});

test("a missing scenery worker still draws the scene and allows navigation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  let blocked = false;
  await page.route("**/scenery.worker-*.js", route => {
    blocked = true;
    return route.abort();
  });
  await page.goto("/");
  await expectScene(page);
  expect(blocked).toBe(true);
  await page.getByRole("button", { name: /^Index\b/i }).click();
  await page.getByRole("navigation", { name: "Index" }).locator('a[href="#contact"]').click();
  await expect(page).toHaveURL("/#contact");
  await expect(page.getByRole("main").getByRole("link", { name: /email/i })).toBeVisible();
});

test("with reduced motion, theme changes preserve keyboard focus and the next tab stop", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("progressbar")).toBeHidden({ timeout: 15_000 });
  const header = page.getByRole("banner");
  const light = header.getByRole("button", { name: "Light", exact: true });
  const dark = header.getByRole("button", { name: "Dark", exact: true });
  const body = page.locator("body");
  const initial = await body.evaluate((element) => getComputedStyle(element).backgroundColor);
  await light.press("Space");
  await expect(dark).toBeFocused();
  await expect(body).not.toHaveCSS("background-color", initial);
  await page.keyboard.press("Tab");
  await expect(header.getByRole("button", { name: /index/i })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dark).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(light).toBeFocused();
  await expect(body).toHaveCSS("background-color", initial);
});
