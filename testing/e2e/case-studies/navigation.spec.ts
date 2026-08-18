import { expect, test } from "@playwright/test";
import {
  clickCaseTrigger,
  waitForExperience,
  waitForJourneyCopyLatched,
} from "../helpers/experience";

async function sectionLandingError(page: import("@playwright/test").Page, sectionId: string): Promise<number> {
  return page.evaluate((id) => {
    const section = document.getElementById(id);
    if (!(section instanceof HTMLElement)) return Number.POSITIVE_INFINITY;
    const probe = id === "work"
      ? section.querySelector<HTMLElement>(".work-intro")
      : section.querySelector<HTMLElement>(".chapter-copy");
    const target = probe ?? section;
    const rect = target.getBoundingClientRect();
    return Math.abs(rect.top + rect.height / 2 - innerHeight / 2);
  }, sectionId);
}

async function projectLandingError(page: import("@playwright/test").Page, slug: string): Promise<number> {
  return page.evaluate((value) => {
    const article = document.querySelector<HTMLElement>(`[data-project="${value}"]`);
    if (article === null) return Number.POSITIVE_INFINITY;
    const rect = article.getBoundingClientRect();
    return Math.abs(rect.top + rect.height / 2 - innerHeight / 2);
  }, slug);
}

test("handoff swaps destination content", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  const handoffIdle = () => expect.poll(() => page.evaluate(() =>
    window.__caseHandoff?.state(),
  )).toBe("idle");

  await page.locator(".case-view__next-link").click();
  await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("splitbrief");
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
  await handoffIdle();
  await expect(page.locator("#case-registry")).toBeHidden();
  await expect(page.getByRole("tab")).toHaveCount(6);
  await expect(page.locator("#case-step-title")).toHaveText("Start with an ordinary task");

  await page.locator(".case-view__next-link").click();
  await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("agent-skills");
  await expect(page.locator("#case-title")).toHaveText("agent-skills");
  await expect(page.locator("#case-registry-list [data-registry-row]")).toHaveCount(31);
  await expect(page.locator(".case-view__install-code")).toHaveText("npx skills add b4r7x/agent-skills");
  await handoffIdle();

  await page.locator(".case-view__next-link").click();
  await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("nuke-skills");
  await expect(page.locator("#case-title")).toHaveText("nuke-skills");
  await expect(page.locator("#case-registry-list [data-registry-row]")).toHaveCount(27);
  await expect(page.locator(".case-view__install-code")).toHaveText("npx skills add b4r7x/nuke-skills");
});

test("the next-case link keeps routing after WebGL context loss", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  await page.locator("#experience-canvas").dispatchEvent("webglcontextlost");
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
  await expect.poll(() => page.evaluate(() => window.__caseHandoff?.state())).toBe("idle");
  await page.locator(".case-view__next-link").click();

  await expect(page).toHaveURL(/project=splitbrief/);
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("#case-intro")).not.toBeEmpty();
  await page.waitForTimeout(1_700);
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");

  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  expect(new URL(page.url()).searchParams.has("project")).toBe(false);
  await expect(page.locator('[data-case-trigger="splitbrief"]')).toBeFocused();
  // A case→case link anchors the destination on its OWN landing, so the close
  // parks on the splitbrief card in one move. Restoring the origin's anchor
  // instead dropped the index back where diffgazer was opened from and left the
  // focused card to scroll itself into view a beat later.
  expect(await projectLandingError(page, "splitbrief")).toBeLessThan(8);
  await page.goForward();
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
});

test("normal case transition completes before controller restores transaction state", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await clickCaseTrigger(page, "diffgazer");
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 3_000 });
});

test("same-document Forward supersedes close", async ({ page }) => {
  await page.goto("/?diagnostics=case-transition");
  await waitForExperience(page);
  await clickCaseTrigger(page, "diffgazer");
  await expect(page.locator("#case-view")).toBeVisible();
  await page.goBack();
  await expect.poll(() => new URL(page.url()).searchParams.has("project")).toBe(false);
  await page.goForward();
  await expect(page).toHaveURL(/project=diffgazer/);
  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("#case-title")).toHaveText("Diffgazer");
  await expect(page.locator("#case-title")).toBeFocused();
  await expect.poll(
    () => page.evaluate(() => window.__caseTransition?.progress() ?? 0),
    { timeout: 8_000 },
  ).toBe(1);
  await expect(page.locator("html")).toHaveAttribute("data-case-open", "true");
});

test("same-document history never leaves the app", async ({ page }) => {
  test.setTimeout(45_000);
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await expect.poll(
    () => page.locator("html").getAttribute("data-intro-state"),
    { timeout: 15_000 },
  ).toBe("settled");

  const shellId = await page.evaluate(() => {
    const id = crypto.randomUUID();
    Reflect.set(window, Symbol.for("b4r7x.same-document-shell"), id);
    return id;
  });

  await clickCaseTrigger(page, "diffgazer");
  await expect(page).toHaveURL(/project=diffgazer/);
  await page.goBack();
  await expect.poll(() => new URL(page.url()).searchParams.has("project")).toBe(false);
  await page.goForward();
  await expect(page).toHaveURL(/project=diffgazer/);
  await page.locator("[data-case-close]").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#case-view")).toBeHidden();

  await page.locator("#site-index > summary").click();
  await page.locator('#site-index a[href="#about"]').click();
  await expect(page).toHaveURL(/#about$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);

  expect(await page.evaluate((id) => {
    const shell = Reflect.get(window, Symbol.for("b4r7x.same-document-shell"));
    const navigations = performance.getEntriesByType("navigation");
    return shell === id && navigations.length === 1
      && (navigations[0] as PerformanceNavigationTiming | undefined)?.type === "navigate";
  }, shellId)).toBe(true);
});

test("restores the owning fragment landing on Back", async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto("/");
  await waitForExperience(page);
  await expect.poll(() => page.locator("html").getAttribute("data-intro-state"), {
    timeout: 15_000,
  }).toBe("settled");

  await page.locator("#site-index > summary").click();
  await page.locator('#site-index a[href="#about"]').click();
  await expect(page).toHaveURL(/#about$/);
  await waitForJourneyCopyLatched(page);
  await expect.poll(() => sectionLandingError(page, "about"), { timeout: 15_000 }).toBeLessThan(150);
  await page.locator("#site-index > summary").click();
  await page.locator('#site-index a[href="#work"]').click();
  await expect(page).toHaveURL(/#work$/);

  await page.goBack();
  await expect(page).toHaveURL(/#about$/);
  await expect.poll(() => sectionLandingError(page, "about")).toBeLessThan(150);
  await expect.poll(() => sectionLandingError(page, "work")).toBeGreaterThan(400);
});

test("disposing before location restore frame preserves prior scroll behavior", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "smooth";
    const view = document.getElementById("case-view");
    if (!(view instanceof HTMLElement)) throw new Error("Case view is unavailable.");
    const observer = new MutationObserver(() => {
      if (!view.hidden) return;
      observer.disconnect();
      dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
    });
    observer.observe(view, { attributes: true, attributeFilter: ["hidden"] });
  });
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await expect.poll(() => page.evaluate(() => ({
    inline: document.documentElement.style.scrollBehavior,
    computed: getComputedStyle(document.documentElement).scrollBehavior,
  }))).toEqual({ inline: "smooth", computed: "smooth" });
});

test("superseding location restore preserves prior scroll behavior", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "smooth";
    const view = document.getElementById("case-view");
    if (!(view instanceof HTMLElement)) throw new Error("Case view is unavailable.");
    const observer = new MutationObserver(() => {
      if (!view.hidden) return;
      observer.disconnect();
      history.pushState(null, "", "/?project=splitbrief");
      dispatchEvent(new PopStateEvent("popstate", { state: null }));
    });
    observer.observe(view, { attributes: true, attributeFilter: ["hidden"] });
  });
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
  await expect.poll(() => page.evaluate(() => ({
    inline: document.documentElement.style.scrollBehavior,
    computed: getComputedStyle(document.documentElement).scrollBehavior,
  }))).toEqual({ inline: "smooth", computed: "smooth" });
});
