import { devices, expect, test } from "@playwright/test";

type MediaPlayTestState = {
  pending: Array<{ element: HTMLMediaElement; reject: (reason?: unknown) => void }>;
  pauses: WeakMap<HTMLMediaElement, number>;
};

declare global {
  interface Window { __mediaPlayTest: MediaPlayTestState; }
}

async function waitForExperience(page: import("@playwright/test").Page): Promise<void> {
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
  ).toBe("true");
}

// The landing project sections are beats on the ONE pinned work stage: their
// copy only accepts pointer input while the beat's slice of the time axis is
// engaged, and the grid-stacked articles all span the whole container, so a
// rect-centered scroll cannot find a beat. Land mid-slice instead (the
// static fallback layout still rect-centers).
async function centerProjectBeat(
  page: import("@playwright/test").Page,
  slug: string,
): Promise<void> {
  await page.evaluate((value) => {
    const article = document.getElementById(`project-${value}`);
    const container = document.querySelector(".project-index");
    if (article === null || !(container instanceof HTMLElement)) {
      throw new Error(`Missing section: project-${value}`);
    }
    if (article.offsetHeight >= container.offsetHeight - 1) {
      const layers = Array.from(container.querySelectorAll(".work-intro, .project"));
      const beat = layers.indexOf(article);
      const travel = container.offsetHeight - innerHeight;
      const start = scrollY + container.getBoundingClientRect().top;
      scrollTo(0, start + (travel / layers.length) * (beat + 0.5));
      return;
    }
    const rect = article.getBoundingClientRect();
    scrollTo(0, scrollY + rect.top + rect.height / 2 - innerHeight / 2);
  }, slug);
  await page.waitForTimeout(700);
}

async function expectMaterialPreviewToSettle(
  page: import("@playwright/test").Page,
): Promise<void> {
  await page.locator(".material-switcher").scrollIntoViewIfNeeded();
  await page.waitForTimeout(240);
  await page.locator('[data-material-mode="solid"]').click();
  await expect(page.locator("[data-material-status]")).toHaveText("solid / locked");

  await page.waitForTimeout(80);
  const earlyFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(650);
  const resolvedFrame = await page.locator("#experience-canvas").screenshot();
  expect(resolvedFrame.equals(earlyFrame)).toBe(false);

  await page.waitForTimeout(350);
  const settledFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const idleFrame = await page.locator("#experience-canvas").screenshot();
  expect(idleFrame.equals(settledFrame)).toBe(true);
}

type LifecycleResourceSnapshot = {
  readonly diagnosticOwners: number;
  readonly rendererTextures: number;
  readonly canvases: number;
  readonly rails: number;
};

async function lifecycleResourceSnapshot(
  page: import("@playwright/test").Page,
): Promise<LifecycleResourceSnapshot> {
  return page.evaluate(() => {
    const diagnostics = window.__portfolioDiagnostics;
    if (diagnostics === undefined) throw new Error("Portfolio diagnostics are unavailable.");
    return {
      diagnosticOwners: [
        window.__portfolioDiagnostics,
        window.__caseTransition,
        window.__caseHandoff,
      ].filter((owner) => owner !== undefined).length,
      rendererTextures: diagnostics.getRendererTextureCount(),
      canvases: document.querySelectorAll("canvas").length,
      rails: document.querySelectorAll(".scroll-rail").length,
    };
  });
}

async function disposedLifecycleSnapshot(
  page: import("@playwright/test").Page,
): Promise<Readonly<{ diagnosticOwners: number; rails: number }>> {
  return page.evaluate(() => ({
    diagnosticOwners: [
      window.__portfolioDiagnostics,
      window.__caseTransition,
      window.__caseHandoff,
    ].filter((owner) => owner !== undefined).length,
    rails: document.querySelectorAll(".scroll-rail").length,
  }));
}

async function retainCurrentDiagnostics(page: import("@playwright/test").Page): Promise<void> {
  await page.evaluate(() => {
    const diagnostics = window.__portfolioDiagnostics;
    if (diagnostics === undefined) throw new Error("Portfolio diagnostics are unavailable.");
    Reflect.set(window, "__phase8RetiredDiagnostics", diagnostics);
  });
}

async function retiredRendererTextureCount(page: import("@playwright/test").Page): Promise<number> {
  return page.evaluate(() => {
    const diagnostics = Reflect.get(window, "__phase8RetiredDiagnostics") as unknown;
    if (typeof diagnostics !== "object" || diagnostics === null) return -1;
    const getter = Reflect.get(diagnostics, "getRendererTextureCount") as unknown;
    return typeof getter === "function" ? Number(Reflect.apply(getter, diagnostics, [])) : -1;
  });
}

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

  await centerProjectBeat(page, "diffgazer");
  const projectTrigger = page.locator('[data-case-trigger="diffgazer"]');
  await expect.poll(() => projectTrigger.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
    return hit === element || element.contains(hit);
  })).toBe(true);
  await projectTrigger.click();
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

  await page.addInitScript(() => {
    const originalPause = HTMLMediaElement.prototype.pause;
    const state: MediaPlayTestState = { pending: [], pauses: new WeakMap() };
    Object.assign(window, { __mediaPlayTest: state });
    HTMLMediaElement.prototype.play = function play(): Promise<void> {
      return new Promise((_resolve, reject) => { state.pending.push({ element: this, reject }); });
    };
    HTMLMediaElement.prototype.pause = function pause(): void {
      state.pauses.set(this, (state.pauses.get(this) ?? 0) + 1);
      originalPause.call(this);
    };
  });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await expect.poll(() => page.evaluate(() =>
    window.__mediaPlayTest.pending.length,
  )).toBe(1);
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await centerProjectBeat(page, "diffgazer");
  await page.locator('[data-case-trigger="diffgazer"]').click();
  await expect.poll(() => page.evaluate(() =>
    window.__mediaPlayTest.pending.length,
  )).toBe(2);
  const secondPauses = await page.evaluate(() => {
    const state = window.__mediaPlayTest;
    return state.pauses.get(state.pending[1]?.element as HTMLMediaElement) ?? 0;
  });
  await page.evaluate(() => {
    const state = window.__mediaPlayTest;
    state.pending[0]?.reject(new DOMException("stale play rejected", "NotAllowedError"));
  });
  await page.waitForTimeout(50);
  expect(await page.evaluate(() => {
    const state = window.__mediaPlayTest;
    return state.pauses.get(state.pending[1]?.element as HTMLMediaElement) ?? 0;
  })).toBe(secondPauses);
  await page.getByRole("button", { name: "Play demo" }).click();
  await expect.poll(() => page.evaluate(() => window.__mediaPlayTest.pending.length)).toBe(3);
  await page.evaluate(() => {
    window.__mediaPlayTest.pending[2]?.reject(
      new DOMException("manual play rejected", "NotAllowedError"),
    );
  });
  await page.waitForTimeout(50);
  expect(pageErrors).toEqual([]);
  await expect(page.getByRole("button", { name: "Play demo" }))
    .toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => page.locator("#case-view video").evaluate((node) =>
    node instanceof HTMLVideoElement && node.paused,
  )).toBe(true);
  await page.locator(".case-view__next-link").click();
  await expect(page).toHaveURL(/project=tiny-spec/);
  await expect.poll(() => page.evaluate(() => window.__mediaPlayTest.pending.length)).toBe(4);
});

test("system stages work with pointer and roving keyboard focus", async ({ page }) => {
  await page.goto("/?project=tiny-spec");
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
  await page.goto("/?project=tiny-spec");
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

test("desktop project sculptures keep moving after scroll settles", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);
  await page.locator('[data-project="nuke-skills"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1_400);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(false);
});

test("desktop case sculpture keeps moving after the open transition settles", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);
  await page.waitForTimeout(500);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(false);
});

test("reduced-motion case sculpture remains still after opening", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(true);
});

// W2 (2026-07-16): the machines' semantic animation plays on touch — mobile
// mirrors the desktop "keeps moving" contract (case pages at a half-rate
// clock); only reduced motion freezes the scene.
test("mobile case sculpture keeps its quiet motion clock after opening", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(false);
});

test("mobile project machines keep moving after scroll settles", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);
  await page.locator('[data-project="nuke-skills"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1_400);

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(false);
});

test("mobile material previews lock while the scene keeps moving", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await waitForExperience(page);
  await page.waitForTimeout(2_700);

  // Land mid-pin: the instrument copy inks only inside its measured pin
  // window on mobile now, and scrollIntoViewIfNeeded parks before the engage
  // edge, where the copy is still pointer-events: none.
  await page.evaluate(() => {
    const section = document.querySelector(".chapter--xray");
    const body = document.querySelector(".chapter-copy--instrument");
    if (!(section instanceof HTMLElement) || !(body instanceof HTMLElement)) {
      throw new Error("X-ray pin geometry is unavailable.");
    }
    const travel = section.offsetHeight - body.offsetHeight;
    const pinStart = scrollY + section.getBoundingClientRect().top
      - (Number.parseFloat(getComputedStyle(body).top) || 0);
    document.documentElement.style.scrollBehavior = "auto";
    scrollTo(0, Math.max(0, pinStart + travel * 0.5));
  });
  await page.waitForTimeout(600);
  await page.locator('[data-material-mode="solid"]').click();
  await expect(page.locator("[data-material-status]")).toHaveText("solid / locked");

  const firstFrame = await page.locator("#experience-canvas").screenshot();
  await page.waitForTimeout(420);
  const secondFrame = await page.locator("#experience-canvas").screenshot();
  expect(secondFrame.equals(firstFrame)).toBe(false);
});

test("reduced-motion material previews finish without enabling idle scene motion", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await waitForExperience(page);

  await expectMaterialPreviewToSettle(page);
});

// 2026-07-13 (phase 3.1 case-study depth): the media slot became an authored
// instrument. The following pin the new contracts — Diffgazer's findings
// registry, the tiny-spec system map, next-case routing, and the dialog focus
// contracts the Tester lens flagged as previously unasserted.

test("diffgazer findings registry is keyboard operable and reveals evidence", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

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

test("tiny-spec renders a live system map and hides the findings registry", async ({ page }) => {
  await page.goto("/?project=tiny-spec");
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

test("nuke-skills shows the skill registry and the install line", async ({ page }) => {
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);

  await expect(page.locator("#case-registry-list [data-registry-row]")).toHaveCount(10);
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

test("the next-case link advances through the existing routing", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  // The URL flips at settle START; the handoff stays "committed" through the
  // ~0.9s arrival choreography and clicks in that window are swallowed by
  // design (spec R2 — committed plays to settle). Wait for idle between hops
  // like a reader would, instead of racing the choreography.
  const handoffIdle = () => expect.poll(() => page.evaluate(() =>
    window.__caseHandoff?.state(),
  )).toBe("idle");

  await page.locator(".case-view__next-link").click();
  await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("tiny-spec");
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
  await handoffIdle();

  // 2026-07-15: the chain follows data order — tiny-spec → agent-skills (03)
  // → nuke-skills (04), the toolbox-before-doctrine pairing.
  await page.locator(".case-view__next-link").click();
  await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("agent-skills");
  await expect(page.locator("#case-title")).toHaveText("agent-skills");
  await handoffIdle();

  await page.locator(".case-view__next-link").click();
  await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("nuke-skills");
  await expect(page.locator("#case-title")).toHaveText("nuke-skills");
});

test("the next-case link keeps routing after WebGL context loss", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  const returnY = await page.evaluate(() => {
    const state: unknown = history.state;
    if (typeof state !== "object" || state === null || !("returnY" in state)) return -1;
    return typeof state.returnY === "number" ? state.returnY : -1;
  });

  await page.locator("#experience-canvas").dispatchEvent("webglcontextlost");
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");
  await expect.poll(() => page.evaluate(() => window.__caseHandoff?.state())).toBe("idle");
  await page.locator(".case-view__next-link").click();

  await expect(page).toHaveURL(/project=tiny-spec/);
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("#case-intro")).not.toBeEmpty();
  await page.waitForTimeout(1_700);
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");

  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  expect(new URL(page.url()).searchParams.has("project")).toBe(false);
  await expect(page.locator('[data-case-trigger="tiny-spec"]')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(returnY);
  await page.goForward();
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
});

// 2026-07-16 (machine-handoff integration): the over-scroll next-case handoff
// state machine — idle → armed → committed | sprung → idle, transitions logged
// on window.__caseHandoff. Spring-back must never navigate; commit must.
const handoffTransitions = (page: import("@playwright/test").Page): Promise<readonly string[]> =>
  page.evaluate(() => window.__caseHandoff?.transitions() ?? []);

test("over-scroll below the threshold springs back and never navigates", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.evaluate(() => {
    const view = document.getElementById("case-view");
    if (view !== null) view.scrollTop = view.scrollHeight;
  });
  await page.waitForTimeout(400);
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 120);
  await page.mouse.wheel(0, 80);
  await page.waitForTimeout(900);

  const transitions = (await handoffTransitions(page)).join(",");
  expect(transitions).toContain("idle→armed");
  expect(transitions).toContain("armed→sprung");
  expect(transitions).not.toContain("committed");
  expect(new URL(page.url()).searchParams.get("project")).toBe("diffgazer");
  await expect(page.locator("#case-title")).toHaveText("Diffgazer");
});

test("over-scroll past the threshold commits and hands off to the next case", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.evaluate(() => {
    const view = document.getElementById("case-view");
    if (view !== null) view.scrollTop = view.scrollHeight;
  });
  await page.waitForTimeout(400);
  await page.mouse.move(720, 450);
  for (let spin = 0; spin < 6; spin += 1) {
    await page.mouse.wheel(0, 220);
    await page.waitForTimeout(40);
  }

  await expect.poll(
    () => new URL(page.url()).searchParams.get("project"),
    { timeout: 10_000 },
  ).toBe("tiny-spec");
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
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

  // Native navigation (no preventDefault under reduced motion): the click
  // performs a full page load of the next case URL.
  await page.locator(".case-view__next-link").click();
  await waitForExperience(page);
  expect(new URL(page.url()).searchParams.get("project")).toBe("tiny-spec");
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
});

test("closing a case returns focus to the opening trigger", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);

  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  await centerProjectBeat(page, "diffgazer");
  await trigger.click();
  await expect(page.locator("#case-view")).toBeVisible();

  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("the open case dialog traps Tab focus", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);

  await page.locator("[data-case-close]").focus();
  await page.keyboard.press("Shift+Tab");
  const trapped = await page.evaluate(() =>
    document.getElementById("case-view")?.contains(document.activeElement) ?? false,
  );
  expect(trapped).toBe(true);
});

// 2026-07-16 (mobile round 4, M1): the over-scroll machine stays fine-pointer
// only — on coarse pointer the git-diff trailer is honest copy plus a tap
// affordance that forwards to the NEXT CASE link (standard open, no morph).

async function touchSwipe(
  page: import("@playwright/test").Page,
  fromY: number,
  toY: number,
): Promise<void> {
  const client = await page.context().newCDPSession(page);
  const x = 195;
  const steps = 8;
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y: fromY }],
  });
  for (let step = 1; step <= steps; step += 1) {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: fromY + ((toY - fromY) * step) / steps }],
    });
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await client.detach();
}

test.describe("coarse pointer next-case", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("casual touch drag stays quiet and the trailer is honest", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      if (view !== null) view.scrollTop = view.scrollHeight;
    });
    await page.waitForTimeout(400);
    // A short residual drag at the bottom stays inside the deadzone.
    await touchSwipe(page, 700, 670);
    await page.waitForTimeout(300);

    expect(await handoffTransitions(page)).toHaveLength(0);
    await expect(page.locator("[data-handoff-status]")).toHaveText(
      "unstaged change · pull to apply",
    );
    expect(new URL(page.url()).searchParams.get("project")).toBe("diffgazer");
  });

  test("deliberate touch over-scroll arms and commits the handoff", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      if (view !== null) view.scrollTop = view.scrollHeight;
    });
    await page.waitForTimeout(400);
    // 2026-07-17 budget raise: committing now takes a near-full-screen pull
    // (~460px of finger travel through the rubber band), so the deliberate
    // gesture is a 600px drag — the old 500px drag only grazed the threshold.
    await touchSwipe(page, 780, 180);

    await expect.poll(() => handoffTransitions(page)).toContain("armed→committed");
    await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("tiny-spec");
    await expect(page.locator("#case-title")).toHaveText("tiny-spec");
  });

  test("tapping the trailer block commits the handoff to the next case", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    const trailer = page.locator("[data-case-handoff]");
    await trailer.scrollIntoViewIfNeeded();
    const box = await trailer.boundingBox();
    if (box === null) throw new Error("trailer has no bounding box");
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);

    await expect.poll(() => new URL(page.url()).searchParams.get("project")).toBe("tiny-spec");
    await expect(page.locator("#case-title")).toHaveText("tiny-spec");
    // The forwarded tap drives the same committed morph as a completed drag.
    expect((await handoffTransitions(page)).join(",")).toContain("committed");
  });
});

test("fine pointer keeps the scroll promise after the copy refactor", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await expect(page.locator("[data-handoff-status]")).toHaveText(
    "unstaged change · keep scrolling to apply",
  );
});

test("reduced motion renders the plain-link promise", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await expect(page.locator("[data-handoff-status]")).toHaveText(
    "unstaged change · open next case to apply",
  );
});

// 2026-07-16 (mobile round 4, M2 + M3): the bay-nav stepper — one instrument
// on the system panel and the registry detail. Arrows clamp at the ends via
// aria-disabled; every activation recenters the active tab/chip in its strip.

// The device descriptor minus defaultBrowserType — Playwright forbids forcing
// a browser type from inside a describe group.
const iphone13 = devices["iPhone 13"];

test.describe("mobile bay steppers", () => {
  test.use({
    userAgent: iphone13.userAgent,
    deviceScaleFactor: iphone13.deviceScaleFactor,
    isMobile: iphone13.isMobile,
    hasTouch: iphone13.hasTouch,
    viewport: { width: 390, height: 844 },
  });

  test("system stepper walks stages with arrows and recenters the strip", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    // Bring strip AND panel fully into view before stepping: a moving arrow
    // makes Playwright's actionability retries re-dispatch the click, and
    // recenterStripChip scrolls only the strip, never the case scroller — so
    // this pre-scroll is what settles the layout for the clicks.
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      const strip = document.getElementById("case-steps");
      if (view !== null && strip !== null) {
        view.scrollTop += strip.getBoundingClientRect().top - 120;
      }
    });
    // Never getByRole("tab") on diffgazer — registry rows are tabs too.
    const tabs = page.locator("#case-steps [role='tab']");
    const prev = page.locator("#case-step-prev");
    const next = page.locator("#case-step-next");
    await expect(prev).toHaveAttribute("aria-disabled", "true");
    const hit = await next.boundingBox();
    if (hit === null) throw new Error("next arrow has no bounding box");
    expect(hit.width).toBeGreaterThanOrEqual(44);
    expect(hit.height).toBeGreaterThanOrEqual(44);

    await next.click();
    await expect(page.locator("#case-step-position")).toHaveText("02 / 05");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#case-step-status")).toHaveText(
      "Stage 2 of 5: Attach nearby source",
    );
    await expect(prev).toHaveAttribute("aria-disabled", "false");

    for (let stage = 3; stage <= 5; stage += 1) {
      await next.click();
      await expect(page.locator("#case-step-position")).toHaveText(`0${stage} / 05`);
    }
    await expect(next).toHaveAttribute("aria-disabled", "true");
    // Clamped, no wrap — dispatch directly: a click() would wait forever for
    // the aria-disabled arrow to become actionable.
    await next.dispatchEvent("click");
    await expect(page.locator("#case-step-position")).toHaveText("05 / 05");
    // Active tab auto-scrolled into view (smooth — poll), clear of the
    // 2.25rem edge-fade masks (which only exist away from the hard ends).
    await expect.poll(() => tabs.nth(4).evaluate((tab) => {
      const strip = tab.closest<HTMLElement>("#case-steps");
      if (strip === null) return false;
      const fade = 36;
      const stripRect = strip.getBoundingClientRect();
      const rect = tab.getBoundingClientRect();
      const clearLeft = stripRect.left + (strip.dataset.atStart === "true" ? 0 : fade);
      const clearRight = stripRect.right - (strip.dataset.atEnd === "true" ? 0 : fade);
      return rect.left >= clearLeft - 1 && rect.right <= clearRight + 1;
    })).toBe(true);
  });

  test("registry is a chip strip whose stepper keeps reading and choosing together", async ({ page }) => {
    await page.goto("/?project=agent-skills");
    await waitForExperience(page);
    const list = page.locator("#case-registry-list");
    const dims = await list.evaluate((element) => ({
      sw: element.scrollWidth,
      cw: element.clientWidth,
      h: element.getBoundingClientRect().height,
    }));
    expect(dims.sw).toBeGreaterThan(dims.cw); // horizontal strip…
    expect(dims.h).toBeLessThan(240); // …not a 4700px column

    await expect(page.locator("#case-registry-position")).toHaveText("01 / 31");
    await expect(page.locator("#case-registry-prev")).toHaveAttribute("aria-disabled", "true");
    // Same stability rule as the system stepper: strip + detail fully in view
    // before stepping, and each step settles before the next dispatch.
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      const strip = document.getElementById("case-registry-list");
      if (view !== null && strip !== null) {
        view.scrollTop += strip.getBoundingClientRect().top - 120;
      }
    });
    const next = page.locator("#case-registry-next");
    for (let entry = 2; entry <= 7; entry += 1) {
      await next.click();
      await expect(page.locator("#case-registry-position")).toHaveText(
        `${String(entry).padStart(2, "0")} / 31`,
      );
    }
    const chips = page.locator("#case-registry-list [data-registry-row]");
    await expect(chips.nth(6)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#case-registry-locus")).toContainText("react-design-patterns");
    await expect(page.locator("#case-registry-status")).toHaveText(
      "Entry 7 of 31: react-design-patterns",
    );
    await expect.poll(() => chips.nth(6).evaluate((chip) => {
      const strip = chip.closest<HTMLElement>("#case-registry-list");
      if (strip === null) return false;
      const fade = 36;
      const stripRect = strip.getBoundingClientRect();
      const rect = chip.getBoundingClientRect();
      const clearLeft = stripRect.left + (strip.dataset.atStart === "true" ? 0 : fade);
      const clearRight = stripRect.right - (strip.dataset.atEnd === "true" ? 0 : fade);
      return rect.left >= clearLeft - 1 && rect.right <= clearRight + 1;
    })).toBe(true);

    // Strip and detail coexist in one viewport after stepping.
    const gap = await page.evaluate(() => {
      const strip = document.getElementById("case-registry-list");
      const detail = document.getElementById("case-registry-detail");
      if (strip === null || detail === null) return Number.NaN;
      return detail.getBoundingClientRect().top - strip.getBoundingClientRect().bottom;
    });
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(400);

    // Page-level no-horizontal-scroll invariant holds with two strips.
    const layout = await page.locator("#case-view").evaluate((view) => ({
      cw: view.clientWidth,
      sw: view.scrollWidth,
    }));
    expect(layout.sw).toBe(layout.cw);
  });

  test("reduced motion steppers settle instantly", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    await page.locator("#case-step-next").click();
    await expect(page.locator("#case-step-position")).toHaveText("02 / 05");
    await expect(page.locator("#case-steps [role='tab']").nth(1)).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});

// 2026-07-16 (fix-final-two): at 500px the strip width is not a multiple of
// the 15rem chip width, so the old scrollIntoView target sat 20px off the
// nearest snap position and the proximity snap clipped every stepped-to chip
// but the last. The poll demands a settled strip (scrollLeft stable) that
// still shows the chip whole — the pre-fix snap-back is stable but clipped.
test.describe("mobile bay steppers at 500px", () => {
  test.use({
    userAgent: iphone13.userAgent,
    deviceScaleFactor: iphone13.deviceScaleFactor,
    isMobile: iphone13.isMobile,
    hasTouch: iphone13.hasTouch,
    viewport: { width: 500, height: 844 },
  });

  test("stepped-to system chips settle whole inside the strip", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      const strip = document.getElementById("case-steps");
      if (view !== null && strip !== null) {
        view.scrollTop += strip.getBoundingClientRect().top - 120;
      }
    });
    const next = page.locator("#case-step-next");
    for (let stage = 2; stage <= 4; stage += 1) {
      await next.click();
      await expect(page.locator("#case-step-position")).toHaveText(`0${stage} / 05`);
    }
    await expect.poll(() => page.locator("#case-steps [role='tab']").nth(3).evaluate(async (tab) => {
      const strip = tab.closest("#case-steps");
      if (strip === null) return false;
      const before = strip.scrollLeft;
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (strip.scrollLeft !== before) return false;
      const stripRect = strip.getBoundingClientRect();
      const rect = tab.getBoundingClientRect();
      return rect.left >= stripRect.left - 1 && rect.right <= stripRect.right + 1;
    })).toBe(true);
  });

  test("stepped-to registry chips settle whole inside the strip", async ({ page }) => {
    await page.goto("/?project=agent-skills");
    await waitForExperience(page);
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      const strip = document.getElementById("case-registry-list");
      if (view !== null && strip !== null) {
        view.scrollTop += strip.getBoundingClientRect().top - 120;
      }
    });
    const next = page.locator("#case-registry-next");
    for (let entry = 2; entry <= 5; entry += 1) {
      await next.click();
      await expect(page.locator("#case-registry-position")).toHaveText(
        `${String(entry).padStart(2, "0")} / 31`,
      );
    }
    await expect.poll(() => page.locator("#case-registry-list [data-registry-row]").nth(4).evaluate(async (chip) => {
      const strip = chip.closest("#case-registry-list");
      if (strip === null) return false;
      const before = strip.scrollLeft;
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (strip.scrollLeft !== before) return false;
      const stripRect = strip.getBoundingClientRect();
      const rect = chip.getBoundingClientRect();
      return rect.left >= stripRect.left - 1 && rect.right <= stripRect.right + 1;
    })).toBe(true);
  });
});

// 2026-07-16 (W4c, simplified overnight N10 — the mid-flight staging is
// retired): the open transition is regression-gated through
// window.__caseTransition (?diagnostics=case-transition). Gates: the FLIP
// title lands within 1px of its slot, the drain leaves in its own cell
// grammar (canvas opacity never fades), and a dark-origin open still paints
// a visible glyph front instead of silently no-oping.

type TransitionSample = {
  p: number;
  // Dark-origin gate only: sampled pixels with nonzero alpha in one mid-wipe frame.
  paintedAlpha?: number;
  cornerAlpha: number;
  canvasOpacity: string;
};

declare global {
  interface Window {
    __transitionSamples?: TransitionSample[];
  }
}

// Arms a rAF sampler that records one row per frame while the transition
// progresses 0 → 1; installed before the click so no frame is missed.
async function armTransitionSampler(page: import("@playwright/test").Page): Promise<void> {
  await page.evaluate(() => {
    window.__transitionSamples = [];
    const step = (): void => {
      const diagnostics = window.__caseTransition;
      const samples = window.__transitionSamples;
      if (diagnostics === undefined || samples === undefined) return;
      const p = diagnostics.progress();
      if (p > 0) {
        const canvas = document.querySelector("[data-case-drain]");
        samples.push({
          p,
          cornerAlpha: diagnostics.drainAlphaAt(window.innerWidth - 6, window.innerHeight - 6),
          canvasOpacity: canvas === null ? "" : getComputedStyle(canvas).opacity,
        });
        if (p >= 1) return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

const transitionSamples = (page: import("@playwright/test").Page): Promise<TransitionSample[]> =>
  page.evaluate(() => window.__transitionSamples ?? []);

test("the FLIP title lands within 1px and the drain leaves in its own grammar", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?diagnostics=case-transition");
  await waitForExperience(page);

  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  await centerProjectBeat(page, "diffgazer");
  await page.waitForTimeout(900);
  await armTransitionSampler(page);
  await trigger.click();
  await expect(page.locator("#case-view")).toBeVisible();
  await expect.poll(
    () => page.evaluate(() => window.__caseTransition?.progress() ?? 0),
    { timeout: 8_000 },
  ).toBe(1);

  // FLIP landing gate (spec §10): the settled title sits on the captured slot.
  const landingError = await page.evaluate(() => window.__caseTransition?.flipLandingError() ?? Number.NaN);
  expect(landingError).toBeLessThanOrEqual(1);

  const samples = await transitionSamples(page);
  expect(samples.length).toBeGreaterThan(10);
  // Exit-grammar gate (W4c): the drain never leaves via a whole-canvas fade —
  // opacity stays 1 while cells are still painted inside the exit window.
  expect(samples.every((sample) => sample.canvasOpacity === "1")).toBe(true);
  const exiting = samples.filter((sample) => sample.p > 0.7 && sample.p < 0.85);
  expect(exiting.length).toBeGreaterThan(0);
  expect(exiting.some((sample) => sample.cornerAlpha > 0)).toBe(true);
});

test("a dark-origin open paints a visible glyph front instead of no-oping", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?diagnostics=case-transition");
  await waitForExperience(page);

  const trigger = page.locator('[data-case-trigger="tiny-spec"]');
  await centerProjectBeat(page, "tiny-spec");
  // The relay journey state is the black page; wait for the damped scroll and
  // theme snap to settle so the open really samples a dark origin.
  await expect.poll(() => page.evaluate(() => {
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--page-bg");
    const channels = bg.match(/\d+(?:\.\d+)?/g);
    if (channels === null || channels.length === 0) return 255;
    return channels.reduce((total, channel) => total + Number(channel), 0) / channels.length;
  }), { timeout: 8_000 }).toBeLessThan(128);
  await page.waitForTimeout(400);

  // Capture one full drain frame mid-wipe: from a dark origin the fill is
  // skipped, so any painted alpha is the light-glyph front itself.
  await page.evaluate(() => {
    window.__transitionSamples = [];
    const step = (): void => {
      const diagnostics = window.__caseTransition;
      if (diagnostics === undefined) return;
      const p = diagnostics.progress();
      if (p >= 0.25 && p <= 0.55) {
        const canvas = document.querySelector<HTMLCanvasElement>("[data-case-drain]");
        const context = canvas?.getContext("2d");
        if (canvas !== null && canvas !== undefined && context !== null && context !== undefined) {
          const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let painted = 0;
          for (let index = 3; index < data.length; index += 16) {
            if (data[index] > 0) painted += 1;
          }
          window.__transitionSamples?.push({
            p,
            paintedAlpha: painted,
            cornerAlpha: 0,
            canvasOpacity: "1",
          });
          return;
        }
      }
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await trigger.click();
  await expect(page.locator("#case-view")).toBeVisible();
  await expect.poll(
    () => page.evaluate(() => window.__caseTransition?.progress() ?? 0),
    { timeout: 8_000 },
  ).toBe(1);

  const samples = await transitionSamples(page);
  expect(samples.length).toBe(1);
  // painted = sampled pixels (every 4th) with nonzero alpha; the glyph front
  // over a 1440x900 canvas paints thousands of them.
  expect(samples[0].paintedAlpha ?? 0).toBeGreaterThan(500);
});

test("desktop keeps the bay steppers hidden and the registry vertical", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await expect(page.locator("#case-step-prev")).toBeHidden();
  await expect(page.locator("#case-registry-prev")).toBeHidden();
  const dims = await page.locator("#case-registry-list").evaluate((element) => ({
    sw: element.scrollWidth,
    cw: element.clientWidth,
  }));
  expect(dims.sw).toBe(dims.cw);
});

test("normal case transition completes before controller restores transaction state", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await centerProjectBeat(page, "diffgazer");
  await page.locator('[data-case-trigger="diffgazer"]').click();
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeVisible();
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 3_000 });
});

test("late case transition completion is cancelled", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await centerProjectBeat(page, "diffgazer");
  await page.locator('[data-case-trigger="diffgazer"]').click();
  await page.goBack();
  await page.goto("/?project=tiny-spec");
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
  await page.waitForTimeout(1_800);
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
  await expect(page.locator("#case-view")).toBeVisible();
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
  await page.waitForTimeout(150);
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
      history.pushState(null, "", "/?project=tiny-spec");
      dispatchEvent(new PopStateEvent("popstate", { state: null }));
    });
    observer.observe(view, { attributes: true, attributeFilter: ["hidden"] });
  });
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
  await page.waitForTimeout(150);
  await expect.poll(() => page.evaluate(() => ({
    inline: document.documentElement.style.scrollBehavior,
    computed: getComputedStyle(document.documentElement).scrollBehavior,
  }))).toEqual({ inline: "smooth", computed: "smooth" });
});

test("handoff stays committed through the 0.9 second arrival", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.locator(".case-view__next-link").click();
  await expect(page).toHaveURL(/project=tiny-spec/, { timeout: 5_000 });
  await expect.poll(() => page.evaluate(() =>
    window.__caseHandoff?.state(),
  )).toBe("committed");
  await expect.poll(() => page.evaluate(() =>
    window.__caseHandoff?.state(),
  ), { timeout: 3_000 }).toBe("idle");
});

test("handoff arrival eases body scroll from one to zero", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.locator("#case-view").evaluate((view) => {
    view.scrollTop = view.scrollHeight;
    view.dispatchEvent(new Event("scroll"));
  });
  await page.locator(".case-view__next-link").click();
  await expect(page).toHaveURL(/project=tiny-spec/, { timeout: 5_000 });
  await expect(page.locator("#case-title")).toHaveText("tiny-spec");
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

test("all four case routes work when enhancement import rejects", async ({ page }) => {
  await page.route("**/assets/controller-*.js", (route) => route.abort());
  for (const [slug, title] of [
    ["diffgazer", "Diffgazer"],
    ["tiny-spec", "tiny-spec"],
    ["agent-skills", "agent-skills"],
    ["nuke-skills", "nuke-skills"],
  ]) {
    await page.goto(`/?project=${slug}`);
    await expect(page.locator("#case-view")).toBeVisible();
    await expect(page.locator("#case-title")).toHaveText(title);
  }
});

test("case closes and restores focus after enhancement rejection", async ({ page }) => {
  await page.route("**/assets/controller-*.js", (route) => route.abort());
  await page.goto("/");
  await centerProjectBeat(page, "diffgazer");
  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  await trigger.click();
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 3_000 });
  await expect(trigger).toBeFocused();
});

test("back and forward work after enhancement rejection", async ({ page }) => {
  await page.route("**/assets/controller-*.js", (route) => route.abort());
  await page.goto("/?project=diffgazer");
  await page.goBack();
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 3_000 });
  await page.goForward();
  await expect(page.locator("#case-title")).toHaveText("Diffgazer");
});

test("media cleanup survives enhancement rejection", async ({ page }) => {
  await page.route("**/assets/controller-*.js", (route) => route.abort());
  await page.goto("/?project=diffgazer");
  await expect(page.locator("#case-view video")).toHaveCount(1);
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(page.locator("#case-view video")).toHaveCount(0);
});

test("late enhancement resolution is disposed after case controller disposal", async ({ page }) => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/assets/controller-*.js*", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/?project=diffgazer");
  await expect(page.locator("#case-title")).toHaveText("Diffgazer");
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
  release?.();
  await page.waitForTimeout(300);
  await expect(page.locator("html")).not.toHaveAttribute("data-case-open", "false");
});

test("reopening retries a rejected enhancement", async ({ page }) => {
  let attempts = 0;
  await page.route("**/assets/controller-*.js*", async (route) => {
    attempts += 1;
    if (attempts === 1) await route.abort();
    else await route.continue();
  });
  await page.goto("/");
  await centerProjectBeat(page, "diffgazer");
  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  await trigger.click();
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden({ timeout: 3_000 });
  await trigger.click();
  await expect.poll(() => attempts).toBe(2);
  await expect(page.locator("#case-view")).toBeVisible();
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
  await centerProjectBeat(page, "diffgazer");
  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  await trigger.click();
  await expect.poll(() => page.evaluate(() => {
    const calls = Reflect.get(window, "__factoryCalls");
    return typeof calls === "number" ? calls : 0;
  })).toBe(1);
  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await trigger.click();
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

test("fine pointer media lens is owned and cleaned across policy and reopen cycles", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await centerProjectBeat(page, "diffgazer");
  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  const lens = page.locator("#case-media-caption > .case-view__media-lens");

  await trigger.click();
  await expect(lens).toHaveCount(1);
  for (let cycle = 0; cycle < 2; cycle += 1) {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(lens).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(lens).toHaveCount(1);
  }

  await page.locator("[data-case-close]").click();
  await expect(page.locator("#case-view")).toBeHidden();
  await expect(lens).toHaveCount(0);
  await trigger.click();
  await expect(lens).toHaveCount(1);
  await expect(page.locator("#case-media-caption > .case-view__media-lens")).toHaveCount(1);
});

test("live reduced motion stops an open case", async ({ page }) => {
  await page.goto("/?diagnostics=case-transition");
  await waitForExperience(page);
  await centerProjectBeat(page, "diffgazer");
  await page.locator('[data-case-trigger="diffgazer"]').click();
  const video = page.locator("#case-view video");
  await expect.poll(() => video.evaluate((node) => node instanceof HTMLVideoElement && !node.paused)).toBe(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => video.evaluate((node) => node instanceof HTMLVideoElement && node.paused)).toBe(true);
  await expect.poll(() => page.evaluate(() =>
    window.__caseTransition?.progress(),
  )).toBe(1);
  await expect(page.locator("#case-title")).toBeVisible();
});

test("live reduced motion reaches content registry and system steps", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("#case-registry-list [data-registry-row]").nth(1).click();
  await expect(page.locator("#case-registry-locus")).toContainText("Guardian");
  await page.goto("/?project=tiny-spec");
  await page.getByRole("tab").nth(1).click();
  await expect(page.locator("#case-step-title")).toHaveText("Compile Task Briefs");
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

test("leaving reduced motion preserves user media pause", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForExperience(page);
  await page.getByRole("button", { name: "Pause demo" }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(() => page.locator("#case-view video").evaluate((node) =>
    node instanceof HTMLVideoElement && node.paused,
  )).toBe(true);
});

test("repeated case open close leaves no child handles", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await centerProjectBeat(page, "diffgazer");
  const trigger = page.locator('[data-case-trigger="diffgazer"]');
  for (let cycle = 0; cycle < 2; cycle += 1) {
    await trigger.click();
    await page.locator("[data-case-close]").click();
    await expect(page.locator("#case-view")).toBeHidden({ timeout: 3_000 });
  }
  await expect(page.locator("#case-view video")).toHaveCount(0);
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

test("two complete lifecycle cycles return diagnostic and renderer resource counts to baseline", async ({ page }) => {
  await page.goto("/?diagnostics=glyph-contour");
  await waitForExperience(page);
  await expect.poll(() => page.evaluate(() =>
    window.__portfolioDiagnostics?.getRendererTextureCount() ?? 0,
  )).toBeGreaterThan(0);

  const liveBaseline = await lifecycleResourceSnapshot(page);
  await retainCurrentDiagnostics(page);
  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
  });
  const disposedBaseline = await disposedLifecycleSnapshot(page);
  expect(disposedBaseline).toEqual({ diagnosticOwners: 0, rails: 0 });
  const retiredTextureBaseline = await retiredRendererTextureCount(page);
  expect(retiredTextureBaseline).toBeLessThan(liveBaseline.rendererTextures);

  await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (entry === null) throw new Error("Application entry module is unavailable.");
    await import(/* @vite-ignore */ `${entry.src}?application-cycle=phase8-lifecycle`);
  });
  await waitForExperience(page);
  await expect.poll(() => page.evaluate(() =>
    window.__portfolioDiagnostics?.getRendererTextureCount() ?? 0,
  )).toBe(liveBaseline.rendererTextures);
  expect(await lifecycleResourceSnapshot(page)).toEqual(liveBaseline);

  await retainCurrentDiagnostics(page);
  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
  });
  expect(await disposedLifecycleSnapshot(page)).toEqual(disposedBaseline);
  expect(await retiredRendererTextureCount(page)).toBe(retiredTextureBaseline);
});
