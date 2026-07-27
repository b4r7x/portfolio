import { expect, test, type Page } from "@playwright/test";
import { waitForExperience, waitForIntroSettled } from "./helpers/experience";

// The print-run intro (2026-07-14) locks the page while a GSAP timeline plays
// (~5.4s nominal), flips data-intro-state armed -> storm -> printing -> settled
// on <html>, and converges every abort path (wheel/touch fast-forward,
// programmatic scroll, reduced motion, deep link) on the same settled frame.
// See .nuke/prototypes/2026-07-14-hero-collision/INTEGRATION-SPEC.md + WOW-NOTES.md.

const SETTLE_TIMEOUT = 15_000;

test.describe.configure({ timeout: 45_000 });

function introState(page: Page): Promise<string | null> {
  return page.evaluate(() => document.documentElement.dataset.introState ?? null);
}

// The lock is a single inline style.overflow = "hidden" written by
// lockIntroScroll and removed by settleIntro — read it directly, not the
// computed value, so we observe the lock/unlock rather than a stylesheet rule.
function rootOverflow(page: Page): Promise<string> {
  return page.evaluate(() => document.documentElement.style.overflow);
}

test("the full print run settles with the hero copy set and the ghosts spent", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);

  await expect.poll(() => introState(page), { timeout: SETTLE_TIMEOUT }).toBe("settled");

  // render() is the single writer of --hero-print; it lands at 1 when the sheet
  // has printed all the way across the column.
  await expect.poll(() =>
    page.locator("html").evaluate((root) =>
      Number(getComputedStyle(root).getPropertyValue("--hero-print")),
    ),
  ).toBe(1);

  const heroHeading = page.getByRole("heading", { name: "Software, open source and independent work." });
  await expect(heroHeading).toBeVisible();
  await expect(heroHeading).toHaveCSS("color", "rgb(35, 35, 35)");
  // toBeVisible ignores opacity, so confirm the paper column has actually
  // resolved to full ink rather than sitting at the armed/hidden opacity.
  await expect.poll(() =>
    page.locator("[data-hero-copy]").evaluate((el) => Number(getComputedStyle(el).opacity)),
  ).toBeGreaterThan(0.9);

  // Settled removes the CMY registration ghosts from the layout entirely.
  for (const ghost of [".ghost--c", ".ghost--m", ".ghost--y"]) {
    await expect(page.locator(ghost)).toBeHidden();
  }
});

test("the run locks the page and settleIntro restores scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);

  // The run is still playing the moment WebGL reports ready; read the lock and
  // the state together so neither observation races the settle.
  const locked = await page.evaluate(() => ({
    overflow: document.documentElement.style.overflow,
    introState: document.documentElement.dataset.introState,
  }));
  expect(locked.overflow).toBe("hidden");
  expect(locked.introState).not.toBe("settled");

  await page.evaluate(() => window.scrollTo(0, 120));
  await expect.poll(() => introState(page), { timeout: SETTLE_TIMEOUT }).toBe("settled");
  await expect.poll(() => rootOverflow(page)).toBe("");
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test("an impatient wheel fast-forwards the run without unlocking it early", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);

  // The wheel handler is a synchronous latch: it sets timeScale(4) but must not
  // settle, so the lock survives the same tick that speeds up the timeline.
  await page.mouse.wheel(0, 120);
  const overflowAfterWheel = await rootOverflow(page);
  expect(overflowAfterWheel).toBe("hidden");

  await expect.poll(() => introState(page), { timeout: SETTLE_TIMEOUT }).toBe("settled");
  await expect.poll(() => rootOverflow(page)).toBe("");
});

test("watchdog late intro preserves settled print and reveal and runs only one second assembly", async ({ page }) => {
  await page.addInitScript(() => {
    const nativeSetTimeout = window.setTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) =>
      nativeSetTimeout(handler, timeout === 3_500 ? 30 : timeout, ...args)) as typeof window.setTimeout;
  });
  let deerRequests = 0;
  await page.route("**/3d/deer-particles.glb", async (route) => {
    deerRequests += 1;
    await new Promise((resolve) => setTimeout(resolve, 4_000));
    await route.continue();
  });
  const readBaseline = (): Promise<Record<string, unknown>> => page.evaluate(() => ({
    root: Array.from(document.documentElement.attributes, ({ name, value }) => [name, value]),
    loader: document.getElementById("loader")?.outerHTML ?? null,
    canvas: document.getElementById("experience-canvas")?.outerHTML ?? null,
    controls: document.querySelector(".material-switcher")?.outerHTML ?? null,
  }));

  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-intro-state", "settled");
  await expect(page.locator("#loader")).toBeHidden();
  await waitForExperience(page);
  // The delayed route must have been entered, or the watchdog path was never
  // actually exercised and the early settle proves nothing.
  expect(deerRequests).toBe(1);
  const readyAt = Date.now();
  await expect.poll(() => introState(page), { timeout: 3_000 }).toBe("settled");
  expect(Date.now() - readyAt).toBeLessThan(2_000);
  await expect.poll(() => page.locator("html").evaluate((root) => ({
    print: Number(getComputedStyle(root).getPropertyValue("--hero-print")),
    reveal: Number(getComputedStyle(root).getPropertyValue("--hero-reveal")),
  }))).toEqual({ print: 1, reveal: 1 });
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
  const baseline = await readBaseline();

  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    const cycleEntry = `${entry.src}?application-cycle=watchdog`;
    await import(/* @vite-ignore */ cycleEntry);
  });
  await expect(page.locator("html")).toHaveAttribute("data-intro-state", "settled");
  await expect(page.locator("#loader")).toBeHidden();
  await waitForExperience(page);
  // Exactly one more deer fetch: the cycle ran one second assembly, no more.
  expect(deerRequests).toBe(2);
  await expect.poll(() => introState(page), { timeout: 3_000 }).toBe("settled");
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
  expect(await readBaseline()).toEqual(baseline);
});

test("reduced motion arrives settled with no lock and a readable, scrollable page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);

  // bootstrap sets settled synchronously and runIntro aborts before locking.
  expect(await introState(page)).toBe("settled");
  expect(await rootOverflow(page)).toBe("");

  const heroHeading = page.getByRole("heading", { name: "Software, open source and independent work." });
  await expect(heroHeading).toBeVisible();
  await expect(heroHeading).toHaveCSS("color", "rgb(35, 35, 35)");
  await expect(page.locator(".ghost--c")).toBeHidden();

  const scrolled = await page.evaluate(() => {
    window.scrollTo(0, 400);
    return window.scrollY;
  });
  expect(scrolled).toBeGreaterThan(0);
});

test("a delayed scene keeps its assemble-only lock after motion preference changes", async ({ page }) => {
  await page.addInitScript(() => {
    const query = "(prefers-reduced-motion: reduce)";
    const nativeMatchMedia = window.matchMedia.bind(window);
    let reduced = true;
    const listeners = new Set<EventListenerOrEventListenerObject>();
    const reducedMotion = {
      get matches(): boolean { return reduced; },
      media: query,
      onchange: null,
      addListener(listener: EventListenerOrEventListenerObject | null): void {
        if (listener !== null) listeners.add(listener);
      },
      removeListener(listener: EventListenerOrEventListenerObject | null): void {
        if (listener !== null) listeners.delete(listener);
      },
      addEventListener(type: string, listener: EventListenerOrEventListenerObject | null): void {
        if (type === "change" && listener !== null) listeners.add(listener);
      },
      removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null): void {
        if (type === "change" && listener !== null) listeners.delete(listener);
      },
      dispatchEvent(): boolean { return true; },
    } as MediaQueryList;
    window.matchMedia = ((value: string) =>
      value === query ? reducedMotion : nativeMatchMedia(value)) as typeof window.matchMedia;
    Reflect.set(window, "__releaseReducedMotionForDelayedIntro", () => {
      reduced = false;
      const event = new Event("change");
      for (const listener of listeners) {
        if (typeof listener === "function") listener(event);
        else listener.handleEvent(event);
      }
    });
  });

  let releaseScene!: () => void;
  const sceneGate = new Promise<void>((resolve) => { releaseScene = resolve; });
  let sceneRequests = 0;
  await page.route("**/3d/deer-particles.glb", async (route) => {
    sceneRequests += 1;
    await sceneGate;
    await route.continue();
  });

  await page.goto("/");
  await expect.poll(() => sceneRequests).toBe(1);
  await page.evaluate(() => {
    const release = Reflect.get(window, "__releaseReducedMotionForDelayedIntro");
    if (typeof release !== "function") throw new Error("Reduced-motion flip is unavailable.");
    release();
  });
  releaseScene();

  await waitForExperience(page);
  // Bootstrap began settled, while the delayed scene now runs the one-second
  // assembly. Its dataset therefore remains settled and cannot proxy whether
  // the scene owns the lock at handover.
  expect(await introState(page)).toBe("settled");
  expect(await rootOverflow(page)).toBe("hidden");
  await expect.poll(() => rootOverflow(page)).toBe("");
});

test("a deep-linked case skips the run and opens as before", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  // The deep link is an abort path: settled immediately, page never locked.
  expect(await introState(page)).toBe("settled");
  expect(await rootOverflow(page)).toBe("");

  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("#case-title")).toHaveText("Diffgazer");
  await page.locator("[data-case-close]").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(page.locator('[data-case-trigger="diffgazer"]')).toBeFocused();
});

test("the 700-831 band stays a chroma-free mobile hero", async ({ page }) => {
  // 768px is inside the old gap: the layout stacks (mobile) but the trail mode
  // used to resolve interactive, leaking the pointer prism + "move pointer" cue
  // onto a mobile composition. The 2026-07-14 threshold move to 832 keeps this
  // band in direct mode (no-chroma-on-mobile contract).
  await page.setViewportSize({ width: 768, height: 1_024 });
  await page.goto("/");
  await waitForExperience(page);

  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  // Stacked mobile hero: the desktop split paper panel is out of the layout.
  await expect(page.locator(".hero-panel")).toBeHidden();
  // The pointer affordance is display:none outside interactive trail mode, so
  // the mobile composition never invites a pointer that would fire chroma.
  await expect(page.locator(".stage-tag--pointer")).toBeHidden();
});

test.describe("touch input", () => {
  test.use({ hasTouch: true });

  test("touch during intro settles without releasing the scroll lock early", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await waitForExperience(page);
    const beforeTouch = await page.evaluate(() => ({
      state: document.documentElement.dataset.introState,
      overflow: document.documentElement.style.overflow,
    }));
    expect(beforeTouch.state).not.toBe("settled");
    expect(beforeTouch.overflow).toBe("hidden");
    await page.touchscreen.tap(195, 422);
    expect(await rootOverflow(page)).toBe("hidden");
    await waitForIntroSettled(page);
    await expect.poll(() => rootOverflow(page)).toBe("");
    await expect.poll(() =>
      page.locator("[data-hero-copy]").evaluate((el) => Number(getComputedStyle(el).opacity)),
    ).toBeGreaterThan(0.9);
  });
});

test("the glyphs assemble before the copy prints", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);

  // The readiness flip and the storm flip land in one synchronous task, so this
  // atomic read (no intervening waits) catches the intro mid-storm: the deer is
  // assembling on black while the copy is still gated dark on the reveal channel.
  const duringStorm = await page.evaluate(() => ({
    introState: document.documentElement.dataset.introState,
    copyOpacity: getComputedStyle(
      document.querySelector("[data-hero-copy]") ?? document.querySelector(".chapter-copy--hero")!,
    ).opacity,
    reveal: getComputedStyle(document.documentElement).getPropertyValue("--hero-reveal"),
  }));
  expect(duringStorm.introState).toBe("storm");
  expect(Number(duringStorm.copyOpacity)).toBeLessThan(0.05);
  expect(Number(duringStorm.reveal)).toBeLessThan(0.05);

  // Only once the run settles does the copy reach full ink, and the page unlocks.
  await expect.poll(() => introState(page), { timeout: SETTLE_TIMEOUT }).toBe("settled");
  await expect.poll(() =>
    page.locator("[data-hero-copy]").evaluate((el) => Number(getComputedStyle(el).opacity)),
  ).toBeGreaterThan(0.9);
  expect(await rootOverflow(page)).toBe("");
});

test("the stacked mobile hero is one black ground that flips to paper on scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await expect.poll(() => introState(page), { timeout: SETTLE_TIMEOUT }).toBe("settled");

  // One ground: the copy block carries no paper sheet of its own — white
  // source ink under difference on the shared black stage.
  const copy = page.locator(".chapter-copy--hero");
  await expect(copy).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(copy).toHaveCSS("mix-blend-mode", "difference");
  await expect(copy).toHaveCSS("color", "rgb(255, 255, 255)");
  const pageBackground = (): Promise<string> =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await pageBackground()).toBe("rgb(0, 0, 0)");

  // The color change is the scroll-driven inversion. The staged copy contract
  // holds around it: the hero copy has fully released before the page ground
  // flips to paper, so no white ink is left to collide with the new ground.
  await page.evaluate(() => {
    document.querySelector("#about")?.scrollIntoView({ behavior: "instant", block: "center" });
  });
  await expect.poll(pageBackground).toBe("rgb(241, 240, 235)");
  await expect.poll(() =>
    copy.evaluate((el) => Number(getComputedStyle(el).opacity)),
  ).toBeLessThan(0.05);
});
