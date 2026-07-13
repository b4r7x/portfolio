import { expect, test, type Page } from "@playwright/test";

async function revealFooter(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "auto";
    scrollTo(0, document.documentElement.scrollHeight - innerHeight);
    dispatchEvent(new Event("scroll"));
  });
  await expect(page.locator(".site-footer")).toHaveAttribute("data-revealed", "true");
}

async function waitForExperience(page: Page): Promise<void> {
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
  ).toBe("true");
}

test("Patch Current reveals behind accessible, clickable footer links", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await revealFooter(page);

  const canvas = page.locator("[data-patch-current]");
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("aria-hidden", "true");
  await expect(canvas).toHaveCSS("pointer-events", "none");
  await expect(canvas).toHaveAttribute("data-motion", "animated");
  const github = page.locator('.site-footer__actions a[href*="github.com"]');
  await expect(github).toBeVisible();
  expect(await github.evaluate((link) => {
    const bounds = link.getBoundingClientRect();
    const target = document.elementFromPoint(
      bounds.left + bounds.width / 2,
      bounds.top + bounds.height / 2,
    );
    return target?.closest("a") === link;
  })).toBe(true);
});

test("Patch Current animates and responds to a fine pointer", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await revealFooter(page);
  const canvas = page.locator("[data-patch-current]");
  await expect.poll(() => canvas.getAttribute("data-frame")).not.toBeNull();

  const firstFrame = await canvas.evaluate((element) => element.toDataURL());
  await page.waitForTimeout(220);
  const animatedFrame = await canvas.evaluate((element) => element.toDataURL());
  expect(animatedFrame).not.toBe(firstFrame);

  const bounds = await canvas.boundingBox();
  if (bounds === null) throw new Error("Patch Current canvas is unavailable.");
  const frameBeforePointer = Number(await canvas.getAttribute("data-frame"));
  await page.mouse.move(bounds.x + bounds.width * 0.72, bounds.y + bounds.height * 0.42);
  await expect(canvas).toHaveAttribute("data-interaction", "active");
  await expect.poll(async () => Number(await canvas.getAttribute("data-frame")))
    .toBeGreaterThan(frameBeforePointer);
  const pointerFrame = await canvas.evaluate((element) => element.toDataURL());
  expect(pointerFrame).not.toBe(animatedFrame);
});

test("Patch Current coalesces pointer bursts into its 24fps frame cadence", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await revealFooter(page);
  const canvas = page.locator("[data-patch-current]");
  await expect.poll(() => canvas.getAttribute("data-frame")).not.toBeNull();

  const started = await canvas.evaluate((element) => ({
    frame: Number(element.dataset.frame),
    time: performance.now(),
  }));
  await page.locator(".site-footer").evaluate((footer) => {
    const bounds = footer.getBoundingClientRect();
    for (let index = 0; index < 320; index += 1) {
      footer.dispatchEvent(new PointerEvent("pointermove", {
        bubbles: true,
        clientX: bounds.left + bounds.width * (0.2 + (index % 60) / 100),
        clientY: bounds.top + bounds.height * (0.3 + (index % 20) / 100),
      }));
    }
  });
  await page.waitForTimeout(180);
  const finished = await canvas.evaluate((element) => ({
    frame: Number(element.dataset.frame),
    time: performance.now(),
  }));
  const frameDelta = finished.frame - started.frame;
  const frameBudget = Math.ceil((finished.time - started.time) / (1_000 / 24)) + 2;
  expect(frameDelta).toBeGreaterThan(0);
  expect(frameDelta).toBeLessThanOrEqual(frameBudget);
});

test("Patch Current resets pointer state to its deterministic reduced-motion frame", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await revealFooter(page);
  const canvas = page.locator("[data-patch-current]");
  await page.evaluate(() => document.fonts.ready);

  const bounds = await canvas.boundingBox();
  if (bounds === null) throw new Error("Patch Current canvas is unavailable.");
  await page.mouse.move(bounds.x + bounds.width * 0.74, bounds.y + bounds.height * 0.36);
  await expect(canvas).toHaveAttribute("data-interaction", "active");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(canvas).toHaveAttribute("data-motion", "static");
  await expect(canvas).toHaveAttribute("data-interaction", "idle");
  const resetFrame = await canvas.evaluate((element) => element.toDataURL());

  await page.reload();
  await waitForExperience(page);
  await revealFooter(page);
  await page.evaluate(() => document.fonts.ready);
  const canonicalCanvas = page.locator("[data-patch-current]");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(canonicalCanvas).toHaveAttribute("data-motion", "animated");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(canonicalCanvas).toHaveAttribute("data-motion", "static");
  await expect(canonicalCanvas).toHaveAttribute("data-interaction", "idle");
  const canonicalFrame = await canonicalCanvas.evaluate((element) => element.toDataURL());
  expect(resetFrame).toBe(canonicalFrame);

  await page.waitForTimeout(420);
  expect(await canonicalCanvas.evaluate((element) => element.toDataURL())).toBe(canonicalFrame);
});

test("missing Patch Current 2D context leaves WebGL and project routing usable", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value(this: HTMLCanvasElement, contextId: string, ...options: unknown[]) {
        if (contextId === "2d" && this.matches("[data-patch-current]")) return null;
        return Reflect.apply(getContext, this, [contextId, ...options]);
      },
    });
  });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  await expect(page.locator("html")).toHaveAttribute("data-case-open", "true");
  await expect(page.locator("#experience-canvas")).toBeVisible();
  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("#case-title")).toContainText("Diffgazer");

  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await page.locator('[data-case-trigger="diffgazer"]').click();
  await expect(page.locator("#case-view")).toBeVisible();
});

test("Patch Current pauses while a case study owns the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);

  await expect(page.locator("html")).toHaveAttribute("data-case-open", "true");
  await expect(page.locator("[data-patch-current]")).toHaveAttribute("data-motion", "paused");
});

test("Patch Current stays static and overflow-free on mobile and resizes safely", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await revealFooter(page);
  const canvas = page.locator("[data-patch-current]");
  await expect(canvas).toHaveAttribute("data-motion", "static");
  const firstFrame = await canvas.evaluate((element) => element.toDataURL());
  await page.waitForTimeout(320);
  expect(await canvas.evaluate((element) => element.toDataURL())).toBe(firstFrame);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.setViewportSize({ width: 430, height: 844 });
  await expect.poll(() => canvas.evaluate((element) => element.clientWidth)).toBe(430);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(430);
});
