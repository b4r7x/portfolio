import { expect, test } from "@playwright/test";
import { waitForExperience } from "../helpers/experience";

const handoffTransitions = (page: import("@playwright/test").Page): Promise<readonly string[]> =>
  page.evaluate(() => window.__caseHandoff?.transitions() ?? []);

async function scrollCaseToTerminus(page: import("@playwright/test").Page): Promise<void> {
  await page.locator("#case-view").evaluate((view) => {
    view.scrollTop = view.scrollHeight;
    view.dispatchEvent(new Event("scroll"));
  });
  await expect(page.locator("#case-view")).toHaveAttribute("data-case-terminus", "true");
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

test("reduced motion keeps the next-case row a plain link", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  await page.locator(".case-view__next-link").click();
  await waitForExperience(page);
  expect(new URL(page.url()).searchParams.get("project")).toBe("splitbrief");
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
});

test("handoff stays committed through the 0.9 second arrival", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.locator(".case-view__next-link").click();
  await expect(page).toHaveURL(/project=splitbrief/, { timeout: 5_000 });
  await expect.poll(() => page.evaluate(() =>
    window.__caseHandoff?.state(),
  )).toBe("committed");
  await expect.poll(() => page.evaluate(() =>
    window.__caseHandoff?.state(),
  ), { timeout: 3_000 }).toBe("idle");
});

test("Back during handoff clears the arrival latch", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.locator(".case-view__next-link").click();
  await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("splitbrief");
  await expect.poll(() => page.evaluate(() => window.__caseHandoff?.state())).toBe("committed");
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
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await scrollCaseToTerminus(page);
  await page.locator(".case-view__next-link").click();
  await expect(page).toHaveURL(/project=splitbrief/, { timeout: 5_000 });
  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
  await expect(page.locator("[data-case-close]")).toBeVisible();
  await expect.poll(() => page.locator("#case-view").evaluate((view) => view.scrollTop)).toBe(0);
  await expect.poll(() => page.evaluate(() =>
    window.__caseHandoff?.state(),
  ), { timeout: 3_000 }).toBe("idle");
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
