import { expect, test } from "@playwright/test";
import {
  clickCaseTrigger,
  readBeatLanding,
  settleIntroForRootScroll,
  waitForExperience,
  waitForProjectCopyVisible,
  waitForSettledCase,
} from "../helpers/experience";

const handoffTransitions = (page: import("@playwright/test").Page): Promise<readonly string[]> =>
  page.evaluate(() => window.__caseHandoff?.transitions() ?? []);

async function scrollCaseToTerminus(page: import("@playwright/test").Page): Promise<void> {
  await page.locator("#case-view").evaluate((view) => {
    view.scrollTop = view.scrollHeight;
    view.dispatchEvent(new Event("scroll"));
  });
  // The rail's lit stop is the visible "bottomed out" state: it lights `end of
  // file` off the scroll the view just took.
  await expect(page.getByRole("navigation", { name: "Case sections" }).locator("[aria-current]"))
    .toHaveText("end of file");
}

/**
 * Record scrollY at the instant the case leaves, then every frame after it.
 * The landing has to be back BEFORE the dialog disappears — a page that only
 * arrives afterwards shows the index at the wrong beat and then jumps.
 */
async function traceCloseScroll(page: import("@playwright/test").Page): Promise<void> {
  await page.evaluate(() => {
    const view = document.getElementById("case-view");
    if (!(view instanceof HTMLElement)) throw new Error("Case view is unavailable.");
    const trace = { atHide: -1, min: -1, max: -1 };
    Reflect.set(window, "__closeScrollTrace", trace);
    const observer = new MutationObserver(() => {
      if (!view.hidden) return;
      observer.disconnect();
      trace.atHide = Math.round(scrollY);
      trace.min = trace.atHide;
      trace.max = trace.atHide;
      const sample = (): void => {
        trace.min = Math.min(trace.min, Math.round(scrollY));
        trace.max = Math.max(trace.max, Math.round(scrollY));
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    observer.observe(view, { attributes: true, attributeFilter: ["hidden"] });
  });
}

async function readCloseScroll(page: import("@playwright/test").Page): Promise<{
  atHide: number;
  min: number;
  max: number;
}> {
  return page.evaluate(() => {
    const trace: unknown = Reflect.get(window, "__closeScrollTrace");
    if (typeof trace !== "object" || trace === null
      || !("atHide" in trace) || !("min" in trace) || !("max" in trace)) {
      throw new Error("Close scroll trace is unavailable.");
    }
    return { atHide: Number(trace.atHide), min: Number(trace.min), max: Number(trace.max) };
  });
}

test("over-scroll below the threshold springs back and never navigates", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await scrollCaseToTerminus(page);
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 120);
  await page.mouse.wheel(0, 80);
  await expect
    .poll(() => page.evaluate(() => window.__caseHandoff?.state()))
    .toBe("idle");

  const transitions = (await handoffTransitions(page)).join(",");
  expect(transitions).toContain("idle→armed");
  expect(transitions).toContain("armed→sprung");
  expect(transitions).not.toContain("committed");
  expect(new URL(page.url()).searchParams.get("project")).toBe("diffgazer");
  await expect(page.locator("#case-title")).toHaveText("Diffgazer");
});

test("closing a case cannot re-enter the handoff", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await scrollCaseToTerminus(page);

  await page.locator("[data-case-close]").click();
  await page.mouse.move(720, 450);
  for (let spin = 0; spin < 8; spin += 1) {
    await page.mouse.wheel(0, 600);
  }

  await expect
    .poll(() => page.evaluate(() => window.__caseHandoff?.state()))
    .toBe("idle");
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 3_000 });
  expect(new URL(page.url()).searchParams.get("project")).not.toBe("splitbrief");
  expect((await handoffTransitions(page)).join(",")).not.toContain("committed");
});

test("over-scroll past the threshold commits and hands off to the next case", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await scrollCaseToTerminus(page);
  await page.mouse.move(720, 450);
  for (let spin = 0; spin < 6; spin += 1) {
    await page.mouse.wheel(0, 220);
    await page.waitForTimeout(40);
  }

  await expect.poll(
    () => new URL(page.url()).searchParams.get("project"),
    { timeout: 10_000 },
  ).toBe("splitbrief");
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
  const transitions = (await handoffTransitions(page)).join(",");
  expect(transitions).toContain("armed→committed");
  await expect.poll(() =>
    page.evaluate(() => document.activeElement?.id ?? ""),
  ).toBe("case-title");
});

test("closing a handed-off case lands on the arriving project's beat", async ({ page }) => {
  test.setTimeout(45_000);
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await settleIntroForRootScroll(page);
  // Opened from its own beat, not deep-linked: a deep link anchors the return
  // at 0 and never exercises the anchor the handoff has to replace.
  await clickCaseTrigger(page, "diffgazer");
  await waitForSettledCase(page);

  await scrollCaseToTerminus(page);
  await page.mouse.move(720, 450);
  for (let spin = 0; spin < 12; spin += 1) {
    if (await page.evaluate(() => window.__caseHandoff?.state()) === "committed") break;
    await page.mouse.wheel(0, 220);
  }
  await expect(page.locator("#case-title")).toHaveText(/^\s*splitbrief\s*$/i, { timeout: 10_000 });
  // The close control is inert for the ~0.9s arrival by design.
  await expect
    .poll(() => page.evaluate(() => window.__caseHandoff?.state()), { timeout: 5_000 })
    .toBe("idle");

  await traceCloseScroll(page);
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 8_000 });
  await expect(page.locator("html")).not.toHaveAttribute("data-case-open", "true");
  await expect(page.locator('[data-case-trigger="splitbrief"]')).toBeFocused();
  await waitForProjectCopyVisible(page, "splitbrief");

  const landing = await readBeatLanding(page, "splitbrief");
  const trace = await readCloseScroll(page);
  expect(Math.abs(trace.atHide - landing)).toBeLessThanOrEqual(4);
  expect(trace.max - trace.min).toBeLessThanOrEqual(2);
});

test("reduced motion keeps the next-case row a plain link", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  await page.locator(".case-view__next-link").click();
  await waitForExperience(page);
  expect(new URL(page.url()).searchParams.get("project")).toBe("splitbrief");
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
});

test("handoff stays committed through the 1.0 second arrival", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.locator(".case-view__next-link").click();
  // Committed is read before the route flips, for the reason spelled out on the
  // Back test below: the latch clears under the closed blades a beat past the
  // flip, which leaves a window narrower than the poll's own backoff.
  await expect.poll(() => page.evaluate(() => window.__caseHandoff?.state())).toBe("committed");
  await expect(page).toHaveURL(/project=splitbrief/, { timeout: 5_000 });
  await expect.poll(() => page.evaluate(() =>
    window.__caseHandoff?.state(),
  ), { timeout: 3_000 }).toBe("idle");
});

test("Back during handoff clears the arrival latch", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.locator(".case-view__next-link").click();
  // Committed is read before the route flips, not after: the swap that
  // releases the outgoing surfaces also resets the latch, and it fires under
  // the closed blades ~0.4 s past the flip. Read after the flip this samples a
  // window narrower than the poll's own backoff.
  await expect.poll(() => page.evaluate(() => window.__caseHandoff?.state())).toBe("committed");
  await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("splitbrief");
  await page.goBack();
  await expect.poll(() => new URL(page.url()).searchParams.has("project")).toBe(false);
  await page.goForward();
  await expect(page).toHaveURL(/project=splitbrief/);
  await page.locator("#case-view").evaluate((view) => {
    view.scrollTop = 200;
    view.dispatchEvent(new Event("scroll"));
  });
  await expect(page.locator("#case-view")).toHaveAttribute("data-case-scrolled", "true");
  await expect(page.locator("#case-title")).toBeFocused();
});

test("handoff arrival eases body scroll from one to zero", async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto("/?project=diffgazer");
  // Settled, not merely ready: the deep-link open prints these same blocks,
  // and the arrival's print is only distinguishable once that one is spent.
  await waitForSettledCase(page);
  await scrollCaseToTerminus(page);
  // The arrival prints instead of popping: the blades park #case-intro out of
  // sight inside the closed hold, then it fades back up across the release
  // rather than appearing whole with the lift. Sampled off the frame loop and
  // sequenced against the cut — the commit ahead of the arrival has no fixed
  // duration, so nothing here may measure against a clock.
  // Opacity, not a band (2026-08-17, the wipe became a fade): the print is
  // now the block's own fade (controller/presentation.ts printReadout), so
  // the intermediate frames the old --print-y clip wipe made
  // impossible are exactly what proves it ran. The clip band is sampled in the
  // same frames as the negative half of the claim: no edge may travel down the
  // copy at any point of the arrival.
  await page.evaluate(() => {
    const intro = document.getElementById("case-intro");
    if (intro === null) throw new Error("Case intro is unavailable.");
    Reflect.set(window, "__introPrintSeen", false);
    Reflect.set(window, "__introWipeSeen", false);
    let parked = false;
    const sample = (): void => {
      const style = getComputedStyle(intro);
      if (style.visibility === "hidden") parked = true;
      // The clip's bottom inset — third component — is the share of the block
      // a wipe would still be holding back. Read positionally: Blink elides
      // inset()'s fourth component today, and an end-anchored match silently
      // reads 0 on any engine that serializes all four.
      const clip = /inset\(([^)]*)\)/.exec(style.clipPath);
      const hidden = clip === null ? 0 : Number.parseFloat(clip[1].split(/\s+/)[2] ?? "0");
      if (hidden > 2) Reflect.set(window, "__introWipeSeen", true);
      const ink = Number.parseFloat(style.opacity);
      if (parked && ink > 0.02 && ink < 0.98) {
        Reflect.set(window, "__introPrintSeen", true);
        return;
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.locator(".case-view__next-link").click();
  await expect.poll(
    () => page.evaluate(() => Reflect.get(window, "__introPrintSeen") === true),
    { timeout: 15_000 },
  ).toBe(true);
  expect(await page.evaluate(() => Reflect.get(window, "__introWipeSeen"))).toBe(false);
  await expect(page).toHaveURL(/project=splitbrief/, { timeout: 5_000 });
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
  await expect(page.locator("[data-case-close]")).toBeVisible();
  await expect.poll(() => page.locator("#case-view").evaluate((view) => view.scrollTop)).toBe(0);
  await expect.poll(() => page.evaluate(() =>
    window.__caseHandoff?.state(),
  ), { timeout: 3_000 }).toBe("idle");
});

/**
 * The route rail is fixed chrome parked OUTSIDE the article it names, so the
 * commit's fade cannot reach it by inheritance — and a legend left lit over a
 * blank file is the whole complaint. "In step", not merely "gone": sampled off
 * the frame loop against the file's own opacity, the rail may never be more
 * present than what it is a legend for, and it has to come back with the
 * arriving case rather than stay spent.
 */
test("the rail leaves with the file it names and returns with the next one", async ({ page }) => {
  test.setTimeout(45_000);
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);
  await scrollCaseToTerminus(page);

  await page.evaluate(() => {
    const rail = document.querySelector("[data-case-rail]");
    const content = document.querySelector(".case-view__content");
    if (rail === null || content === null) throw new Error("Case chrome is unavailable.");
    const trace = { lead: 0, rail: 1 };
    Reflect.set(window, "__railFadeTrace", trace);
    const sample = (): void => {
      const railAlpha = Number(getComputedStyle(rail).opacity);
      const fileAlpha = Number(getComputedStyle(content).opacity);
      trace.lead = Math.max(trace.lead, railAlpha - fileAlpha);
      trace.rail = Math.min(trace.rail, railAlpha);
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });

  await page.mouse.move(720, 450);
  for (let spin = 0; spin < 12; spin += 1) {
    if (await page.evaluate(() => window.__caseHandoff?.state()) === "committed") break;
    await page.mouse.wheel(0, 220);
  }
  await expect(page.locator("#case-title")).toHaveText(/^\s*splitbrief\s*$/i, { timeout: 10_000 });

  const trace = await page.evaluate(() => {
    const value: unknown = Reflect.get(window, "__railFadeTrace");
    if (typeof value !== "object" || value === null || !("lead" in value) || !("rail" in value)) {
      throw new Error("Rail fade trace is unavailable.");
    }
    return { lead: Number(value.lead), rail: Number(value.rail) };
  });
  expect(trace.rail).toBeLessThanOrEqual(0.02);
  expect(trace.lead).toBeLessThanOrEqual(0.02);

  const rail = page.getByRole("navigation", { name: "Case sections" });
  await expect(rail).toBeVisible();
  await expect(rail.getByRole("button")).toHaveText([
    "case file", "map", "system", "decisions", "limits", "end of file",
  ]);
  await expect.poll(() => rail.evaluate((node) => Number(getComputedStyle(node).opacity))).toBe(1);
});

test("handoff reset and dispose reverse every input and async owner", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  const activeBaseline = await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>("[data-case-handoff]");
    const meta = document.getElementById("case-meta");
    if (root === null || meta === null) throw new Error("Handoff baseline is unavailable.");
    return {
      handoff: root.style.getPropertyValue("--case-handoff"),
      meta: meta.textContent,
    };
  });
  await page.locator(".case-view__next-link").click();
  await expect.poll(() => page.locator("#case-meta").textContent()).not.toBe(activeBaseline.meta);
  await page.locator("#experience-canvas").dispatchEvent("webglcontextlost");
  await expect.poll(() => page.evaluate(() => window.__caseHandoff?.state())).toBe("idle");
  await expect(page.locator("#case-meta")).toHaveText(activeBaseline.meta ?? "");
  await expect.poll(() => page.locator("[data-case-handoff]").evaluate((root) =>
    (root as HTMLElement).style.getPropertyValue("--case-handoff"),
  )).toBe(activeBaseline.handoff);
  await page.waitForTimeout(1_700);
  expect(new URL(page.url()).searchParams.get("project")).toBe("diffgazer");

  await page.reload();
  await waitForExperience(page);
  await page.locator(".case-view__next-link").click();
  await expect.poll(() => page.locator("#case-meta").textContent()).not.toBe(activeBaseline.meta);
  expect(await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
    const root = document.querySelector<HTMLElement>("[data-case-handoff]");
    return {
      handoff: root?.style.getPropertyValue("--case-handoff") ?? null,
      meta: document.getElementById("case-meta")?.textContent ?? null,
      from: root?.querySelector("[data-handoff-from]")?.textContent ?? null,
      to: root?.querySelector("[data-handoff-to]")?.textContent ?? null,
    };
  })).toEqual({ handoff: "", meta: "", from: "", to: "" });
});
