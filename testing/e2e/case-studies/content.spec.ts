import { expect, test } from "@playwright/test";
import { waitForExperience, waitForSettledCase } from "../helpers/experience";

test("system stages work with pointer and roving keyboard focus", async ({ page }) => {
  await page.goto("/?project=splitbrief");
  await waitForExperience(page);

  const tabs = page.getByRole("tab");
  await expect(tabs).toHaveCount(6);
  await tabs.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#case-step-title")).toHaveText("Compile Task Briefs");
  await expect(page.locator('[data-trace-step="1"]')).toHaveClass(/is-active/);

  await page.keyboard.press("End");
  await expect(tabs.last()).toBeFocused();
  await expect(page.locator("#case-step-title")).toHaveText("Compare result to brief");
  await expect.poll(() => page.locator("#case-media-stage").evaluate((element) =>
    getComputedStyle(element).getPropertyValue("--active-position").trim(),
  )).toBe("100%");

  await tabs.nth(3).click();
  await expect(page.locator("#case-step-title")).toHaveText("Give routine work to the implementer");
});

test("mobile case studies scroll without horizontal page overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?project=splitbrief");
  await waitForExperience(page);

  const layout = await page.locator("#case-view").evaluate((view) => ({
    clientWidth: view.clientWidth,
    scrollWidth: view.scrollWidth,
    clientHeight: view.clientHeight,
    scrollHeight: view.scrollHeight,
  }));
  expect(layout.scrollWidth).toBe(layout.clientWidth);
  expect(layout.scrollHeight).toBeGreaterThan(layout.clientHeight * 3);

  const steps = page.locator("#case-steps");
  const stepLayout = await steps.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(stepLayout.scrollWidth).toBeGreaterThan(stepLayout.clientWidth);
  await page.getByRole("tab").nth(4).click();
  await expect(page.locator("#case-step-title")).toHaveText("Run the repository gates");
});

test("reduced motion keeps project videos paused", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  const video = page.locator("#case-view video");
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((element) => {
    if (!(element instanceof HTMLVideoElement)) throw new Error("Case video is unavailable.");
    return element.paused;
  })).toBe(true);
  await expect(page.getByRole("button", { name: "Play demo" })).toBeVisible();
  await expect(video).toHaveCSS("transition-duration", "0s");
});


// 2026-07-13 (phase 3.1 case-study depth): the media slot became an authored
// instrument. The following pin the new contracts — Diffgazer's findings
// registry, the splitbrief system map, next-case routing, and the dialog focus
// contracts the Tester lens flagged as previously unasserted.

test("diffgazer findings registry is keyboard operable and reveals evidence", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);

  const rows = page.locator("#case-registry-list [data-registry-row]");
  await expect(rows).toHaveCount(5);
  await expect(page.locator("#case-registry-locus")).toContainText("cases/controller.ts");

  await rows.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(1)).toBeFocused();
  await expect(rows.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#case-registry-fields")).toContainText("innerHTML");

  await page.keyboard.press("End");
  await expect(rows.nth(4)).toBeFocused();
  await expect(page.locator("#case-registry-locus")).toContainText("case-studies.spec.ts");

  await rows.nth(2).click();
  await expect(page.locator("#case-registry-fields")).toContainText("per-frame allocations");
});

test("splitbrief renders a live system map and hides the findings registry", async ({ page }) => {
  await page.goto("/?project=splitbrief");
  await waitForExperience(page);

  await expect(page.locator("#case-media-stage .case-view__map")).toBeVisible();
  await expect(page.locator("#case-media-stage [data-trace-step]")).toHaveCount(6);
  await expect(page.locator("#case-media-stage .case-view__map-gate"))
    .toHaveText(["typecheck", "lint", "tests"]);
  const token = page.locator("#case-media-stage .case-view__map-token");
  await expect(token).toHaveAttribute("transform", /translate\(/);
  const movingTransform = await token.getAttribute("transform");
  await expect.poll(() => token.getAttribute("transform")).not.toBe(movingTransform);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(token).toHaveAttribute("transform", "translate(120 170)");
  await page.waitForTimeout(160);
  await expect(token).toHaveAttribute("transform", "translate(120 170)");
  await expect(page.locator("#case-registry")).toBeHidden();
});

// 2026-08-10 (data refresh): nuke-skills 4.2 is 25 skills plus the
// constitution — the registry grows from 10 to 26 rows.
test("nuke-skills shows the skill registry and the install line", async ({ page }) => {
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);

  await expect(page.locator("#case-registry-list [data-registry-row]")).toHaveCount(26);
  await expect(page.locator(".case-view__install-code")).toHaveText("npx skills add b4r7x/nuke-skills");
});

// 2026-07-15 (constellation integration): agent-skills joined as project 03.
// The work directory grows to four rows and its case carries the full
// skill registry with its own install line.
// 2026-07-16 (data refresh): the repo is 31 skills — nuke-audit/nuke-fix
// moved out to nuke-skills, so the registry count drops from 33 to 31.
test("agent-skills is project 03 with the 31-skill registry", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await expect(page.locator("[data-directory-project]")).toHaveCount(4);
  await expect(page.locator("[data-directory-project]").nth(2)).toHaveAttribute(
    "data-directory-project",
    "agent-skills",
  );

  await page.goto("/?project=agent-skills");
  await waitForExperience(page);
  await expect(page.locator("#case-title")).toHaveText("agent-skills");
  await expect(page.locator("#case-registry-list [data-registry-row]")).toHaveCount(31);
  await expect(page.locator(".case-view__install-code")).toHaveText("npx skills add b4r7x/agent-skills");
});

test("live reduced motion stops content hunk observer and decodes", async ({ page }) => {
  await page.addInitScript(() => {
    const NativeObserver = window.IntersectionObserver;
    const active = new Set<IntersectionObserver>();
    class CountingObserver extends NativeObserver {
      private caseOwned = false;

      override observe(target: Element): void {
        if (
          target.matches("[data-case-section], [data-case-hunk], #case-actions")
          && target.closest("#case-view") !== null
        ) {
          this.caseOwned = true;
          active.add(this);
        }
        super.observe(target);
      }

      override disconnect(): void {
        if (this.caseOwned) active.delete(this);
        super.disconnect();
      }
    }
    Object.defineProperty(window, "IntersectionObserver", { value: CountingObserver });
    Reflect.set(window, "__caseContentObserverCount", () => active.size);
  });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("#case-view [data-case-hunk-live]")).toHaveCount(0);
  await page.locator('[data-case-section="system"]').evaluate((node) => {
    node.scrollIntoView({ block: "center" });
  });
  await expect(page.locator("[data-case-orient] [data-orient-label]")).toHaveText("system");
  await page.locator("#case-view").evaluate((view) => { view.scrollTop = view.scrollHeight; });
  await expect(page.locator("#case-view")).toHaveAttribute("data-case-terminus", "true");
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 3_000 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => page.evaluate(() => {
    const count = Reflect.get(window, "__caseContentObserverCount");
    return typeof count === "function" ? count() : -1;
  })).toBe(0);
});

test("case registry exposes provenance", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await expect(page.locator('[data-registry-status="current"]')).toHaveCount(1);
  await expect(page.locator('[data-registry-status="open"]')).toHaveCount(1);
  await expect(page.locator('[data-registry-status="fixed"]')).toHaveCount(1);
  await page.locator('[data-registry-status="fixed"]').click();
  await expect(page.locator("[data-registry-provenance]")).toContainText("fixed · as of 2026-07-18");
  await expect(page.locator("#case-registry-locus")).toContainText("scene/experience.ts");
});
