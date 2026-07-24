import { expect, test } from "@playwright/test";
import {
  centerProjectBeat,
  clickCaseTrigger,
  clickPreparedCaseTrigger,
  waitForExperience,
  waitForSettledCase,
} from "../helpers/experience";

declare global {
  interface Window {
    __enhancementDisposeCount?: number;
    __enhancementOpenCount?: number;
    __enhancementResizeWidth?: number;
  }
}

/** A well-formed enhancement chunk whose handle satisfies the runtime contract. */
function fakeEnhancementModule(hooks: {
  open?: string;
  resize?: string;
  dispose?: string;
} = {}): string {
  return `
    export function createCaseEnhancement(targets) {
      return {
        open(context) { ${hooks.open ?? ""} },
        resize(viewport) { ${hooks.resize ?? ""} },
        setScrollTop() {},
        setTransitionProgress() {},
        inspect() {},
        close() {},
        setReduced() {},
        dispose() { ${hooks.dispose ?? ""} },
      };
    }
  `;
}

test("preloads the enhancement chunk before a case interaction needs it", async ({ page }) => {
  let hits = 0;
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/assets/controller-*.js*", async (route) => {
    hits += 1;
    await gate;
    await route.continue();
  });

  await page.goto("/");
  await waitForExperience(page);
  await expect.poll(() => hits).toBe(1);

  await centerProjectBeat(page, "tiny-spec");
  await clickPreparedCaseTrigger(page, "tiny-spec");
  await expect(page.locator("#case-view")).toBeVisible();
  expect(hits).toBe(1);

  release?.();
  await waitForSettledCase(page);
  expect(hits).toBe(1);
});

test("all four case routes work when enhancement import rejects", async ({ page }) => {
  let hits = 0;
  await page.route("**/assets/controller-*.js*", (route) => {
    hits += 1;
    return route.abort();
  });
  for (const [slug, title] of [
    ["diffgazer", "Diffgazer"],
    ["tiny-spec", "tiny-spec"],
    ["agent-skills", "agent-skills"],
    ["nuke-skills", "nuke-skills"],
  ]) {
    hits = 0;
    await page.goto(`/?project=${slug}`);
    await expect(page.locator("#case-view")).toBeVisible();
    await expect(page.locator("#case-title")).toHaveText(title);
    await expect.poll(() => hits).toBeGreaterThan(0);
  }
});

test("case closes and restores focus after enhancement rejection", async ({ page }) => {
  let hits = 0;
  await page.route("**/assets/controller-*.js*", (route) => {
    hits += 1;
    return route.abort();
  });
  await page.goto("/");
  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  await clickCaseTrigger(page, "diffgazer");
  await waitForSettledCase(page);
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 3_000 });
  await expect(trigger).toBeFocused();
  expect(hits).toBeGreaterThan(0);
});

test("back and forward work after enhancement rejection", async ({ page }) => {
  let hits = 0;
  await page.route("**/assets/controller-*.js*", (route) => {
    hits += 1;
    return route.abort();
  });
  await page.goto("/?project=diffgazer");
  await page.goBack();
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 3_000 });
  await page.goForward();
  await expect(page.locator("#case-title")).toHaveText("Diffgazer");
  expect(hits).toBeGreaterThan(0);
});

test("media cleanup survives enhancement rejection", async ({ page }) => {
  let hits = 0;
  await page.route("**/assets/controller-*.js*", (route) => {
    hits += 1;
    return route.abort();
  });
  await page.goto("/?project=diffgazer");
  await expect(page.locator("#case-view video")).toHaveCount(1);
  await expect.poll(() => page.locator("[data-case-close]").evaluate((button) => {
    if (!(button instanceof HTMLElement)) return false;
    const opacity = Number(getComputedStyle(button).opacity);
    const bounds = button.getBoundingClientRect();
    if (opacity < 0.9 || bounds.width < 1 || bounds.height < 1) return false;
    const hit = document.elementFromPoint(
      bounds.left + bounds.width / 2,
      bounds.top + bounds.height / 2,
    );
    return hit === button || button.contains(hit);
  })).toBe(true);
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 8_000 });
  await expect(page.locator("#case-view video")).toHaveCount(0);
  expect(hits).toBeGreaterThan(0);
});

test("activates the enhancement on the first open after an aborted preload", async ({ page }) => {
  const requestUrls: string[] = [];
  await page.route("**/assets/controller-*.js*", async (route) => {
    requestUrls.push(route.request().url());
    if (requestUrls.length === 1) {
      await route.abort();
      return;
    }
    await route.fulfill({
      contentType: "text/javascript",
      body: fakeEnhancementModule({ open: 'targets.drainCanvas.dataset.enhancementOpen = "true";' }),
    });
  });

  await page.goto("/");
  await clickCaseTrigger(page, "diffgazer");

  await expect.poll(() => requestUrls.length).toBe(2);
  expect(new URL(requestUrls[1] ?? "").searchParams.get("retry")).toBe("1");
  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("[data-case-drain]")).toHaveAttribute("data-enhancement-open", "true");
});

test("rejects a malformed enhancement handle and recovers on a later retry", async ({ page }) => {
  const requestUrls: string[] = [];
  await page.route("**/assets/controller-*.js*", async (route) => {
    requestUrls.push(route.request().url());
    if (requestUrls.length === 1) {
      await route.fulfill({
        contentType: "text/javascript",
        body: "export function createCaseEnhancement() { return { open() {}, resize() {} }; }",
      });
      return;
    }
    await route.fulfill({
      contentType: "text/javascript",
      body: fakeEnhancementModule({ open: 'targets.drainCanvas.dataset.enhancementOpen = "true";' }),
    });
  });

  await page.goto("/");
  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  await clickCaseTrigger(page, "diffgazer");
  await waitForSettledCase(page);
  await expect.poll(() => requestUrls.length).toBe(1);

  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 3_000 });
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");

  await waitForSettledCase(page);
  await expect.poll(() => requestUrls.length).toBe(2);
  expect(new URL(requestUrls[1] ?? "").searchParams.get("retry")).toBe("1");
  await expect(page.locator("[data-case-drain]")).toHaveAttribute("data-enhancement-open", "true");
});

test("reopening retries a cached enhancement factory after initialization failure", async ({ page }) => {
  let moduleRequests = 0;
  await page.route("**/assets/controller-*.js*", async (route) => {
    moduleRequests += 1;
    await route.fulfill({
      contentType: "text/javascript",
      body: `
        export function createCaseEnhancement(targets) {
          window.__factoryCalls = (window.__factoryCalls ?? 0) + 1;
          if (window.__factoryCalls === 1) throw new Error("enhancement init failed once");
          targets.drainCanvas.dataset.enhancementOwner = "factory-retry";
          return {
            open() { targets.drainCanvas.dataset.enhancementOpen = "true"; },
            resize() {},
            setScrollTop() {},
            setTransitionProgress() {},
            inspect() {
              return {
                progress: 1,
                coverageAt() { return 0.61; },
                alphaAt() { return 0.42; },
              };
            },
            close() {},
            setReduced() {},
            dispose() {},
          };
        }
      `,
    });
  });
  await page.goto("/?diagnostics=case-transition");
  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  await clickCaseTrigger(page, "diffgazer");
  await expect.poll(() => page.evaluate(() => {
    const calls = Reflect.get(window, "__factoryCalls");
    return typeof calls === "number" ? calls : 0;
  })).toBe(1);
  await waitForSettledCase(page);

  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");

  await waitForSettledCase(page);
  await expect.poll(() => page.evaluate(() => {
    const calls = Reflect.get(window, "__factoryCalls");
    return typeof calls === "number" ? calls : 0;
  })).toBe(2);
  expect(moduleRequests).toBe(1);
  await expect(page.locator("[data-case-drain]")).toHaveAttribute(
    "data-enhancement-owner",
    "factory-retry",
  );
  await expect(page.locator("[data-case-drain]")).toHaveAttribute("data-enhancement-open", "true");
  await expect.poll(() => page.evaluate(() =>
    window.__caseTransition?.drainCoverageAt(10, 10) ?? 0,
  )).toBe(0.61);
  await expect.poll(() => page.evaluate(() =>
    window.__caseTransition?.drainAlphaAt(10, 10) ?? 0,
  )).toBe(0.42);
});

test("applies the latest viewport to a delayed enhancement", async ({ page }) => {
  let hits = 0;
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/assets/controller-*.js*", async (route) => {
    hits += 1;
    await gate;
    await route.fulfill({
      contentType: "text/javascript",
      body: fakeEnhancementModule({ resize: "window.__enhancementResizeWidth = viewport.width;" }),
    });
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await expect.poll(() => hits).toBeGreaterThan(0);
  await expect(page.locator("#case-view")).toBeVisible();

  await page.setViewportSize({ width: 900, height: 1000 });
  const resizedWidth = await page.evaluate(() => window.innerWidth);
  expect(resizedWidth).not.toBe(1280);

  release?.();
  await expect.poll(
    () => page.evaluate(() => window.__enhancementResizeWidth ?? 0),
    { timeout: 8_000 },
  ).toBe(resizedWidth);
});

test("disposes a late enhancement without activating it after close", async ({ page }) => {
  let hits = 0;
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/assets/controller-*.js*", async (route) => {
    hits += 1;
    await gate;
    await route.fulfill({
      contentType: "text/javascript",
      body: fakeEnhancementModule({
        open: "window.__enhancementOpenCount = (window.__enhancementOpenCount ?? 0) + 1;",
        dispose: "window.__enhancementDisposeCount = (window.__enhancementDisposeCount ?? 0) + 1;",
      }),
    });
  });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await expect.poll(() => hits).toBeGreaterThan(0);
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 3_000 });
  release?.();
  await expect.poll(
    () => page.evaluate(() => window.__enhancementDisposeCount ?? 0),
    { timeout: 8_000 },
  ).toBe(1);
  expect(await page.evaluate(() => window.__enhancementOpenCount ?? 0)).toBe(0);
});
