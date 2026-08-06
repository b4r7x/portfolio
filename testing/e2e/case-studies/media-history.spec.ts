import { expect, test } from "@playwright/test";
import { clickCaseTrigger, waitForExperience } from "../helpers/experience";

type MediaPlayTestState = {
  pending: Array<{ element: HTMLMediaElement; reject: (reason?: unknown) => void; manual?: boolean }>;
  pauses: WeakMap<HTMLMediaElement, number>;
};

declare global {
  interface Window { __mediaPlayTest: MediaPlayTestState; }
}

async function pollStablePendingPlayCount(
  page: import("@playwright/test").Page,
  minimum = 2,
): Promise<number> {
  let last = -1;
  let stable = 0;
  let settled = minimum;
  await expect.poll(async () => {
    const length = await page.evaluate(() => window.__mediaPlayTest.pending.length);
    if (length >= minimum && length === last) stable += 1;
    else {
      stable = 0;
      last = length;
    }
    if (stable >= 4) settled = length;
    return stable >= 4;
  }, { timeout: 10_000 }).toBe(true);
  return settled;
}

test("BFCache restore republishes persisted owners", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("#case-title")).toHaveText("Diffgazer");

  const restored = await page.evaluate(() => {
    const applicationKey = Symbol.for("b4r7x.application-owner");
    const caseKey = Symbol.for("b4r7x.case-controller-owner");
    const view = document.getElementById("case-view");
    if (!(view instanceof HTMLElement)) throw new Error("Case view is unavailable.");
    const app = Reflect.get(window, applicationKey);
    const caseOwner = Reflect.get(view, caseKey);
    const handoff = window.__caseHandoff;
    if (app === undefined || caseOwner === undefined || handoff === undefined) {
      throw new Error("Persisted owners are unavailable before BFCache.");
    }

    let resizeCount = 0;
    let scrollCount = 0;
    const onResize = (): void => { resizeCount += 1; };
    const onScroll = (): void => { scrollCount += 1; };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll);
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    window.removeEventListener("resize", onResize);
    window.removeEventListener("scroll", onScroll);

    return {
      sameApp: Reflect.get(window, applicationKey) === app,
      sameCase: Reflect.get(view, caseKey) === caseOwner,
      sameHandoff: window.__caseHandoff === handoff,
      handoffState: window.__caseHandoff?.state() ?? null,
      resizeCount,
      scrollCount,
      ownsApplication: Reflect.has(window, applicationKey),
    };
  });

  expect(restored).toEqual({
    sameApp: true,
    sameCase: true,
    sameHandoff: true,
    handoffState: "idle",
    resizeCount: 1,
    scrollCount: 1,
    ownsApplication: true,
  });

  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
});

test("project media is loaded on demand and released after closing", async ({ page }) => {
  const mediaRequests: string[] = [];
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("request", (request) => {
    if (request.url().includes("diffgazer-demo")) mediaRequests.push(request.url());
  });

  await page.goto("/");
  await waitForExperience(page);
  expect(mediaRequests).toEqual([]);
  await expect(page.locator("#case-view video")).toHaveCount(0);

  await clickCaseTrigger(page, "diffgazer");
  const video = page.locator("#case-view video");
  await expect(video).toBeVisible();
  await expect.poll(() => mediaRequests.length).toBeGreaterThan(0);
  await expect.poll(() => video.evaluate((element) => {
    if (!(element instanceof HTMLVideoElement)) throw new Error("Case video is unavailable.");
    return !element.paused;
  })).toBe(true);
  await expect(page.locator("#case-media-caption .case-view__media-timecode"))
    .toContainText(/^t=\d{2}:\d{2} \/ \d{2}:\d{2}/);

  await page.getByRole("button", { name: "Pause demo" }).click();
  await expect.poll(() => video.evaluate((element) => {
    if (!(element instanceof HTMLVideoElement)) throw new Error("Case video is unavailable.");
    return element.paused;
  })).toBe(true);
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(page.locator("#case-view video")).toHaveCount(0);
  await clickCaseTrigger(page, "diffgazer");
  await expect(page.locator("#case-view video")).toHaveCount(1);
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(page.locator("#case-view video")).toHaveCount(0);

  expect(pageErrors, pageErrors.join("\n")).toEqual([]);
});

test("deferred media waits for completion", async ({ page }) => {
  await page.addInitScript(() => {
    const originalPause = HTMLMediaElement.prototype.pause;
    const state: MediaPlayTestState = { pending: [], pauses: new WeakMap() };
    let manualPlayRequested = false;
    document.addEventListener("click", (event) => {
      const target = event.target;
      if (target instanceof Element && target.closest(".case-view__media-toggle")) {
        manualPlayRequested = true;
      }
    }, true);
    Object.assign(window, { __mediaPlayTest: state });
    HTMLMediaElement.prototype.play = function play(): Promise<void> {
      const manual = manualPlayRequested;
      manualPlayRequested = false;
      return new Promise((_resolve, reject) => {
        state.pending.push({ element: this, reject, manual });
      });
    };
    HTMLMediaElement.prototype.pause = function pause(): void {
      state.pauses.set(this, (state.pauses.get(this) ?? 0) + 1);
      originalPause.call(this);
    };
  });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await expect.poll(() => page.evaluate(() => window.__mediaPlayTest.pending.length)).toBe(1);
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await clickCaseTrigger(page, "diffgazer");
  await expect.poll(() => page.evaluate(() => window.__mediaPlayTest.pending.length)).toBe(2);
  const baselinePauses = await page.evaluate(() => {
    const state = window.__mediaPlayTest;
    return state.pauses.get(state.pending[1]?.element as HTMLMediaElement) ?? 0;
  });
  await page.evaluate(() => {
    window.__mediaPlayTest.pending[0]?.reject(new DOMException("stale play rejected", "NotAllowedError"));
  });
  await expect.poll(() => page.evaluate(() => {
    const state = window.__mediaPlayTest;
    return state.pauses.get(state.pending[1]?.element as HTMLMediaElement) ?? 0;
  })).toBe(baselinePauses);
  await page.getByRole("button", { name: "Play demo" }).click();
  await expect.poll(() => page.evaluate(() =>
    window.__mediaPlayTest.pending.findIndex((entry) => entry.manual),
  )).toBeGreaterThanOrEqual(0);
  const manualPlayIndex = await page.evaluate(() =>
    window.__mediaPlayTest.pending.findIndex((entry) => entry.manual),
  );
  await page.evaluate((index) => {
    window.__mediaPlayTest.pending[index]?.reject(
      new DOMException("manual play rejected", "NotAllowedError"),
    );
  }, manualPlayIndex);
  await expect.poll(() => page.getByRole("button", { name: "Play demo" })
    .getAttribute("aria-pressed")).toBe("false");
  await expect.poll(() => page.locator("#case-view video").evaluate((node) =>
    node instanceof HTMLVideoElement && node.paused,
  )).toBe(true);
  const playsBeforeHandoff = await pollStablePendingPlayCount(page, 2);
  await page.locator(".case-view__next-link").click();
  await expect(page).toHaveURL(/project=splitbrief/);
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
  await expect.poll(() => page.evaluate(() => window.__caseHandoff?.state())).toBe("idle");
  await expect(page.locator("#case-view video")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__mediaPlayTest.pending.length)).toBe(playsBeforeHandoff);
});
