import { expect, test, type Page } from "@playwright/test";
import {
  centerProjectBeat,
  clickCaseTrigger,
  pinScrollY,
  readBeatLanding,
  settleIntroForRootScroll,
  waitForExperience,
  waitForSettledCase,
} from "./helpers/experience";

// Rail interaction followed by case loading can exceed the global 20-second budget.
test.describe.configure({ timeout: 45_000 });

async function dragRailThumb(
  page: import("@playwright/test").Page,
  selector: string,
  deltaY: number,
): Promise<void> {
  const rail = page.locator(selector);
  await expect(rail).toBeVisible();
  const box = await rail.boundingBox();
  if (box === null) throw new Error(`Missing rail geometry: ${selector}`);
  const x = box.x + box.width / 2;
  const y = box.y + Math.min(box.height * 0.35, box.height - 8);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + deltaY, { steps: 8 });
  await page.mouse.up();
}

type Point = { readonly x: number; readonly y: number };

async function clickIndexBackdrop(page: Page): Promise<void> {
  const overlay = page.locator("[data-index-overlay]");
  const findBackdropPoint = async (): Promise<Point | null> =>
    overlay.evaluate((element): Point | null => {
      if (!(element instanceof HTMLElement)) return null;
      const bounds = element.getBoundingClientRect();
      for (let row = 1; row < 12; row += 1) {
        for (let column = 1; column < 12; column += 1) {
          const x = bounds.left + bounds.width * column / 12;
          const y = bounds.top + bounds.height * row / 12;
          if (document.elementFromPoint(x, y) === element) return { x, y };
        }
      }
      return null;
    });
  await expect.poll(findBackdropPoint, { timeout: 5_000 }).not.toBeNull();
  const point = await findBackdropPoint();
  if (point === null) throw new Error("The index backdrop has no clickable surface.");
  await page.mouse.click(point.x, point.y);
}

test("dragging the case rail scrolls its port", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await clickCaseTrigger(page, "diffgazer");
  await waitForSettledCase(page);
  const caseBefore = await page.evaluate(() => document.getElementById("case-view")?.scrollTop ?? 0);
  await dragRailThumb(page, ".scroll-rail", 160);
  await expect.poll(() => page.evaluate(() => document.getElementById("case-view")?.scrollTop ?? 0), {
    timeout: 5_000,
  }).toBeGreaterThan(caseBefore + 40);
});

test("Escape closes index and restores summary focus", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  const summary = page.locator("#site-index > summary");
  await summary.click();
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator("#site-index")).not.toHaveAttribute("open");
  await expect(page.locator("html")).not.toHaveAttribute("data-index-open", "true");
  await expect(summary).toBeFocused();
});

test("a backdrop click closes a visibly rendered index", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await settleIntroForRootScroll(page);

  const index = page.locator("#site-index");
  const overlay = page.locator("[data-index-overlay]");

  // Open through the summary and let the materialization settle, so the
  // assertions read the arrived surface rather than a mid-animation frame.
  await page.locator("#site-index > summary").click();
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");
  await expect(overlay).toBeVisible();
  await expect
    .poll(() => index.evaluate((el) =>
      el.getAnimations({ subtree: true }).every((a) => a.playState === "finished")))
    .toBe(true);

  // The opened index must be a rendered, opaque backdrop with visible navigation,
  // not merely a hit-testable but transparent surface.
  await expect(overlay).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(overlay).toHaveCSS("opacity", "1");
  const aboutLink = page.locator('.site-index__nav a[href="#about"]');
  await expect(aboutLink).toBeVisible();
  await expect(aboutLink).toHaveCSS("opacity", "1");

  // Interaction half of the same flow: a backdrop click dismisses the index.
  await clickIndexBackdrop(page);
  await expect.poll(() => index.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator("html")).not.toHaveAttribute("data-index-open", "true");
});

test("Index closing animation resolves index-exit-fade before digest rebaseline", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await waitForExperience(page);
  await settleIntroForRootScroll(page);

  const index = page.locator("#site-index");
  const overlay = page.locator("[data-index-overlay]");

  // Open the Index through its summary control, then let the reveal settle so
  // the surface (decoded rows, latched open animations) is deterministic.
  await page.locator("#site-index > summary").click();
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");
  await expect(overlay).toBeVisible();
  await expect
    .poll(() => index.evaluate((el) => el.getAnimations({ subtree: true }).every((a) =>
      a.playState === "finished")))
    .toBe(true);
  await expect(index.locator("[data-index-decode]")).toHaveText("index b4r7x..2026");
  await expect(index.locator(".site-index__nav a > span:last-child"))
    .toHaveText(["Beginning", "About", "Work", "Contact"]);

  // Begin a normal-motion animated close and freeze it on the frame it starts.
  // The controller shuts the details after a 340ms finish timer; swallow that
  // one timer so the closing surface persists, then read the live exit fade and
  // pause every close animation synchronously, before any frame advances them.
  const fade = await index.evaluate((element) => {
    const nativeSetTimeout = window.setTimeout;
    window.setTimeout = ((..._args: unknown[]) => {
      window.setTimeout = nativeSetTimeout;
      return 0;
    }) as typeof window.setTimeout;
    element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    window.setTimeout = nativeSetTimeout;

    const animations = element.getAnimations({ subtree: true });
    const exitFade = animations.find(
      (animation): animation is CSSAnimation =>
        animation instanceof CSSAnimation && animation.animationName === "index-exit-fade",
    );
    if (exitFade === undefined) throw new Error("index-exit-fade did not start during the close.");

    const runningState = exitFade.playState;
    const keyframes = exitFade.effect instanceof KeyframeEffect ? exitFade.effect.getKeyframes() : [];
    const finalOpacity = keyframes.at(-1)?.opacity ?? null;

    for (const animation of animations) {
      if (!(animation instanceof CSSAnimation)) continue;
      // The content fade holds a mid-close frame; the overlay refurl stays fully
      // open so its opaque surface keeps occluding the scene canvas behind it.
      if (animation.animationName === "index-exit-fade") {
        animation.pause();
        animation.currentTime = 60;
      } else if (animation.animationName === "index-overlay-refurl") {
        animation.pause();
        animation.currentTime = 0;
      }
    }
    return { runningState, keyframeCount: keyframes.length, finalOpacity, pausedState: exitFade.playState };
  });

  await expect(index).toHaveAttribute("data-closing", "true");
  expect(fade.runningState).toBe("running");
  expect(fade.keyframeCount).toBeGreaterThan(0);
  expect(fade.finalOpacity).toBe("0");
  expect(fade.pausedState).toBe("paused");

  // The glyph field runs on its own rAF clock; hide it so the captured frame
  // reflects only the paused close, not a time-dependent wash.
  await index.locator("[data-index-field]").evaluate((canvas) => {
    canvas.style.visibility = "hidden";
  });

  await expect(overlay).toHaveScreenshot("index-closing-frame.png", { animations: "allow" });
});

test("enabling reduced motion mid-close settles the index immediately", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await waitForExperience(page);
  await settleIntroForRootScroll(page);

  const index = page.locator("#site-index");
  await page.locator("#site-index > summary").click();
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");

  // Begin the animated close but swallow the 340ms finish timer, so only a
  // reduced-motion settle — not the timer — can resolve the latched close.
  await index.evaluate((element) => {
    const native = window.setTimeout;
    window.setTimeout = ((..._args: unknown[]) => {
      window.setTimeout = native;
      return 0;
    }) as typeof window.setTimeout;
    element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    window.setTimeout = native;
  });
  await expect(index).toHaveAttribute("data-closing", "true");
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");

  // Turning reduced motion on must finish the swallowed close at once, not leave
  // the opaque overlay latched until the neutralized timer would have fired.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(index).not.toHaveAttribute("data-closing", "true");
  await expect(index).not.toHaveAttribute("open");
  await expect(page.locator("html")).not.toHaveAttribute("data-index-open", "true");
});

test("core index interaction survives a missing field-canvas 2D context", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  // Deny only the index field's 2D context before startup so the menu field
  // degrades to its no-op fallback; every other canvas keeps its real context.
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext as (
      this: HTMLCanvasElement,
      contextId: string,
      options?: unknown,
    ) => RenderingContext | null;
    function patched(this: HTMLCanvasElement, contextId: string, options?: unknown): RenderingContext | null {
      if (contextId === "2d" && this.matches("[data-index-field]")) return null;
      return original.call(this, contextId, options);
    }
    HTMLCanvasElement.prototype.getContext = patched as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto("/");
  await waitForExperience(page);
  await settleIntroForRootScroll(page);

  const index = page.locator("#site-index");
  const overlay = page.locator("[data-index-overlay]");

  // Escape-close flow: the index still opens to a visible overlay and closes.
  await page.locator("#site-index > summary").click();
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");
  await expect(overlay).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.poll(() => index.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator("html")).not.toHaveAttribute("data-index-open", "true");

  // Backdrop-close flow: the other dismissal path also survives the fallback.
  await page.locator("#site-index > summary").click();
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");
  await clickIndexBackdrop(page);
  await expect.poll(() => index.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator("html")).not.toHaveAttribute("data-index-open", "true");
});

test("skip interrupts an active smooth scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await pinScrollY(page, 0);
  await page.locator('[data-directory-project="nuke-skills"]').click();
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 5_000 }).toBeGreaterThan(300);
  const scrollBeforeSkip = await page.evaluate(() => Math.round(scrollY));
  await page.evaluate(() => {
    const skip = document.querySelector<HTMLAnchorElement>(".skip-link");
    if (skip === null) throw new Error("Skip link is unavailable.");
    skip.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
  await expect(page.locator("#content")).toBeFocused();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { timeout: 3_000 })
    .toBeLessThan(scrollBeforeSkip + 200);
});

test("a modified skip-link click leaves the source tab untouched", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  const notPrevented = await page.evaluate(() => {
    const skip = document.querySelector<HTMLAnchorElement>(".skip-link");
    if (skip === null) throw new Error("Skip link is unavailable.");
    return skip.dispatchEvent(new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      metaKey: true,
    }));
  });
  // Native alternate-tab navigation stays unprevented and the content region is
  // never focused, so the source tab keeps its place.
  expect(notPrevented).toBe(true);
  await page.evaluate(() => new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(page.locator("#content")).not.toBeFocused();
});

test("a modified index-link click keeps the index open", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await waitForExperience(page);
  await page.locator("#site-index > summary").click();
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");
  const notPrevented = await page.evaluate(() => {
    const link = document.querySelector<HTMLAnchorElement>('.site-index__nav a[href="#about"]');
    if (link === null) throw new Error("Index link is unavailable.");
    return link.dispatchEvent(new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
    }));
  });
  // Reduced motion collapses the Index synchronously if closed, so an open
  // overlay here proves the modified activation never triggered the close.
  expect(notPrevented).toBe(true);
  await expect(page.locator("#site-index")).toHaveAttribute("open");
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");
});

test("an index link closes the overlay", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await page.locator("#site-index > summary").click();
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");
  await expect(page.locator("[data-index-overlay]")).toBeVisible();
  await page.locator('.site-index__nav a[href="#about"]').click();
  await expect(page.locator("#site-index")).not.toHaveAttribute("open");
  await expect(page.locator("html")).not.toHaveAttribute("data-index-open", "true");
});

test("the section rail marks the station the readout names", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await settleIntroForRootScroll(page);
  await centerProjectBeat(page, "splitbrief");

  const current = page.locator('.section-rail [aria-current="location"]');
  await expect(current).toHaveCount(1);
  const readout = (await page.locator("[data-chrome-section]").textContent())?.trim() ?? "";
  await expect(current.locator("span[aria-hidden]")).toHaveText(readout.split(" ")[0] ?? "");
  // The plate under the ordinal fades, it never travels (2026-08-17, the wipe
  // became a fade): across nine stops a wiping edge read as a second cursor, so it
  // has to cover the whole ordinal for the whole window.
  const plate = await current.locator("span[aria-hidden]").evaluate((ordinal) => {
    const style = getComputedStyle(ordinal, "::before");
    return { opacity: Number(style.opacity), transform: style.transform };
  });
  expect(plate.opacity).toBeGreaterThan(0.9);
  expect(plate.transform).toBe("none");
  // Where the tick lands, not the arithmetic it lands by: the reader sees the
  // mark sitting on the stop the readout names, and the row pitch is free to be
  // written any way that keeps it there.
  const tick = page.locator(".section-rail__tick");
  await expect
    .poll(async () => {
      const stop = await current.boundingBox();
      const mark = await tick.boundingBox();
      if (stop === null || mark === null) return Number.NaN;
      return Math.abs(stop.y + stop.height / 2 - (mark.y + mark.height / 2));
    })
    .toBeLessThanOrEqual(2);
});

test("a rail entry lands on its work beat and records history", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await settleIntroForRootScroll(page);

  const landing = await readBeatLanding(page, "splitbrief");

  await page.locator('.section-rail a[href="#project-splitbrief"]').click();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { timeout: 8_000 })
    .toBeGreaterThanOrEqual(landing - 4);
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { timeout: 8_000 })
    .toBeLessThanOrEqual(landing + 4);
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#project-splitbrief");

  // One history entry, not two: the rail rides the delegated hash handler and
  // adds no click handler of its own.
  await page.goBack();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("");
});

test("a cold deep link lands on the beat it names", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/#project-nuke-skills");
  await waitForExperience(page);

  // The pinned work stage only lays out with the live experience, five viewport
  // heights below where the browser's fragment jump parked: a landing measured
  // before that growth leaves the reader beats short of an un-inked article.
  await expect
    .poll(
      () => page.locator("#project-nuke-skills .project__body")
        .evaluate((body) => Number(getComputedStyle(body).opacity)),
      { timeout: 10_000 },
    )
    .toBeGreaterThan(0.9);
  await expect(page.locator("[data-chrome-section]")).toHaveText("07 / 08 nuke-skills");
});

test("the rail yields to the case cut and the index overlay", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await settleIntroForRootScroll(page);

  const rail = page.locator("nav.section-rail");
  await expect(rail).toBeVisible();

  await page.locator("#site-index > summary").click();
  await expect(page.locator("html")).toHaveAttribute("data-index-open", "true");
  await expect(rail).toBeHidden();

  await page.keyboard.press("Escape");
  await expect(page.locator("html")).not.toHaveAttribute("data-index-open", "true");
  await expect(rail).toBeVisible();

  await clickCaseTrigger(page, "diffgazer");
  await expect(rail).toBeHidden();
});

test("a material-preview event overrides the chrome mode readout", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);

  const mode = page.locator("[data-chrome-mode]");
  const initialMode = (await mode.textContent())?.trim() ?? "";
  const previewMode = initialMode === "wire" ? "solid" : "wire";

  // A valid mode drives the readout; the override differs from the resting text
  // so the change is unambiguously the event's effect.
  await page.evaluate((detail) => {
    window.dispatchEvent(new CustomEvent("b4r7x:material-preview", { detail }));
  }, previewMode);
  await expect(mode).toHaveText(previewMode);

  // An invalid detail is rejected at the boundary, leaving the readout unchanged.
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("b4r7x:material-preview", { detail: { not: "a mode" } }));
  });
  await expect(mode).toHaveText(previewMode);
});
