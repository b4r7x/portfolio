import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  centerProjectBeat,
  pinScrollY,
  settleIntroForRootScroll,
  waitForExperience,
  waitForJourneyCopyLatched,
  waitForProjectCopyVisible,
} from "../helpers/experience";

// Mobile work stages share one pinned machine band: project copy layers above
// it in reading order, while the shared time axis resolves each beat in place.

type BeatProbe = {
  readonly bodyTop: number;
  readonly beat: number;
  readonly copyOpacity: number;
};

type CopyState = "hidden" | "visible";

async function prepareRootScroll(page: Page): Promise<void> {
  await waitForExperience(page);
  await settleIntroForRootScroll(page);
}

async function waitForObservedBeat(root: Locator, expected: number): Promise<void> {
  const target = Math.max(0, Math.min(1, expected));
  await expect.poll(
    () => root.evaluate((element, value) => {
      if (!(element instanceof HTMLElement)) return false;
      const observed = Number.parseFloat(element.style.getPropertyValue("--beat"));
      return Number.isFinite(observed) && Math.abs(observed - value) < 0.015;
    }, target),
    { timeout: 5_000 },
  ).toBe(true);
}

async function waitForProjectCopyState(
  page: Page,
  slug: string,
  expected: CopyState,
): Promise<void> {
  if (expected === "visible") {
    await waitForProjectCopyVisible(page, slug);
    return;
  }
  const body = page.locator(`#project-${slug} .project__body`);
  await expect.poll(
    () => body.evaluate((element) => Number(getComputedStyle(element).opacity)),
    { timeout: 5_000 },
  ).toBeLessThan(0.02);
}

async function waitForScrollSmoothing(page: Page): Promise<void> {
  await expect.poll(
    () => page.evaluate(() => {
      const diagnostics = window.__portfolioDiagnostics;
      diagnostics?.requestFrame();
      const smoothing = diagnostics?.readScrollSmoothing();
      return smoothing !== undefined && smoothing.position === smoothing.target;
    }),
    { timeout: 5_000 },
  ).toBe(true);
}

// Scrolls so the beat's slice of the stage travel sits at `beatFraction` and
// reads the pinned geometry: the sticky body's viewport position, the
// scrubbed --beat, and the journey-fade ink state of the copy group.
async function probeBeat(
  page: Page,
  slug: string,
  beatFraction: number,
  expectedCopy: CopyState,
): Promise<BeatProbe> {
  await settleIntroForRootScroll(page);
  const target = await page.evaluate(([value, fraction]) => {
    const article = document.getElementById(`project-${value}`);
    const container = document.querySelector(".project-index");
    if (!(article instanceof HTMLElement) || !(container instanceof HTMLElement)) {
      throw new Error(`Missing beat markup: project-${value}`);
    }
    const layers = Array.from(container.querySelectorAll(".work-intro, .project"));
    const beat = layers.indexOf(article);
    const travel = container.offsetHeight - innerHeight;
    const start = scrollY + container.getBoundingClientRect().top;
    return Math.round(start + (travel / layers.length) * (beat + Number(fraction)));
  }, [slug, beatFraction] as const);
  await pinScrollY(page, target);
  await waitForObservedBeat(page.locator(`#project-${slug}`), beatFraction);
  await waitForProjectCopyState(page, slug, expectedCopy);
  await waitForJourneyCopyLatched(page);
  return page.evaluate((value) => {
    const article = document.getElementById(`project-${value}`);
    const body = article?.querySelector(".project__body");
    if (!(article instanceof HTMLElement) || !(body instanceof HTMLElement)) {
      throw new Error(`Missing beat markup: project-${value}`);
    }
    return {
      bodyTop: body.getBoundingClientRect().top,
      beat: Number.parseFloat(article.style.getPropertyValue("--beat")),
      copyOpacity: Number.parseFloat(getComputedStyle(body).opacity),
    };
  }, slug);
}

// The container's time-axis geometry, read the same way work-stage.ts does:
// the work-intro is beat 0, the four project articles are beats 1-4.
async function workStageGeometry(page: Page): Promise<{ start: number; slice: number }> {
  return page.evaluate(() => {
    const container = document.querySelector(".project-index");
    if (!(container instanceof HTMLElement)) throw new Error("Missing work stage");
    const layers = container.querySelectorAll(".work-intro, .project");
    const travel = container.offsetHeight - innerHeight;
    return {
      start: scrollY + container.getBoundingClientRect().top,
      slice: travel / Math.max(1, layers.length),
    };
  });
}

type BoundaryFrame = {
  readonly intro: { readonly top: number; readonly opacity: number };
  readonly beats: ReadonlyArray<{
    readonly top: number;
    readonly opacity: number;
    readonly bandY: number;
  }>;
};

// Walks the scroll axis across a beat boundary in sub-80px steps and reads
// the intro copy plus every project body + band at each settled step. The
// structural contract of the ONE pinned stage: settled visible copy stands
// exactly at its hang line at EVERY step (the only sanctioned motion is the
// 150ms/24px journey-fade settle itself), the band of a visible beat never
// moves, and the boundary includes a copy-free machine solo.
async function walkBoundary(page: Page, from: number, to: number): Promise<BoundaryFrame[]> {
  const step = Math.min(80, Math.ceil((to - from) / 16));
  const machineSoloTarget = Math.round((from + to) / 2);
  const targets = new Set<number>([machineSoloTarget, to]);
  for (let y = from; y < to; y += step) targets.add(y);
  const frames: BoundaryFrame[] = [];
  for (const y of [...targets].sort((left, right) => left - right)) {
    await pinScrollY(page, y);
    await waitForScrollSmoothing(page);
    // The midpoint is the semantic machine-only seam, not a lucky sample.
    await expect.poll(() => page.evaluate((expectMachineSolo) =>
      Array.from(
        document.querySelectorAll(".work-intro__copy, .project .project__body"),
      ).every((body) => {
        const opacity = Number(getComputedStyle(body).opacity);
        return expectMachineSolo ? opacity < 0.02 : opacity < 0.02 || opacity > 0.98;
      }), y === machineSoloTarget), { timeout: 5_000 }).toBe(true);
    frames.push(await page.evaluate(() => {
      const introCopy = document.querySelector(".work-intro__copy");
      if (!(introCopy instanceof HTMLElement)) throw new Error("Missing intro copy");
      const beats = Array.from(document.querySelectorAll(".project")).map((article) => {
        const body = article.querySelector(".project__body");
        const band = article.querySelector(".project__stage");
        if (!(body instanceof HTMLElement) || !(band instanceof HTMLElement)) {
          throw new Error("Missing beat markup");
        }
        return {
          top: Math.round(body.getBoundingClientRect().top * 10) / 10,
          opacity: Number(getComputedStyle(body).opacity),
          bandY: Math.round(band.getBoundingClientRect().y * 10) / 10,
        };
      });
      return {
        intro: {
          top: Math.round(introCopy.getBoundingClientRect().top * 10) / 10,
          opacity: Number(getComputedStyle(introCopy).opacity),
        },
        beats,
      };
    }));
  }
  return frames;
}

function expectBoundaryStillness(frames: readonly BoundaryFrame[]): void {
  const visibleTops = new Set<number>();
  const visibleBandYs = new Set<number>();
  const visibleIntroTops = new Set<number>();
  let copyFreeFrames = 0;
  for (const frame of frames) {
    let anyVisible = false;
    if (frame.intro.opacity > 0.5) {
      anyVisible = true;
      visibleIntroTops.add(frame.intro.top);
    }
    for (const beat of frame.beats) {
      if (beat.opacity > 0.5) {
        anyVisible = true;
        visibleTops.add(beat.top);
        visibleBandYs.add(beat.bandY);
      }
    }
    if (!anyVisible) copyFreeFrames += 1;
  }
  // Every visible composition sits on ONE hang line and its band on ONE slot
  // — across beats and across every frame of the crossing. The intro pins on
  // its own hang line (under the header), so it holds its own single value.
  expect(visibleTops.size).toBeGreaterThan(0);
  expect(Math.max(...visibleTops) - Math.min(...visibleTops)).toBeLessThanOrEqual(1);
  expect(Math.max(...visibleBandYs) - Math.min(...visibleBandYs)).toBeLessThanOrEqual(1);
  if (visibleIntroTops.size > 0) {
    expect(Math.max(...visibleIntroTops) - Math.min(...visibleIntroTops)).toBeLessThanOrEqual(1);
  }
  // The machine owns the viewport between beats.
  expect(copyFreeFrames).toBeGreaterThan(0);
}

test("shared work-stage resolver engages diffgazer on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await prepareRootScroll(page);
  await centerProjectBeat(page, "diffgazer");
  await expect.poll(() => page.locator('[data-case-trigger="diffgazer"]').evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
    return hit === element || element.contains(hit);
  })).toBe(true);
});

test.describe("one pinned work stage", () => {
  test.describe.configure({ timeout: 45_000 });
  test("mobile: crossing a beat boundary never moves visible copy or the band", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?diagnostics=glyph-contour");
    await prepareRootScroll(page);
    const geometry = await workStageGeometry(page);
    const frames = await walkBoundary(
      page,
      Math.round(geometry.start + geometry.slice * 1.5),
      Math.round(geometry.start + geometry.slice * 2.5),
    );
    expectBoundaryStillness(frames);
  });

  test("desktop: crossing a beat boundary never moves visible copy", async ({ page }) => {
    await page.setViewportSize({ width: 1_440, height: 900 });
    await page.goto("/?diagnostics=glyph-contour");
    await prepareRootScroll(page);
    const geometry = await workStageGeometry(page);
    const frames = await walkBoundary(
      page,
      Math.round(geometry.start + geometry.slice * 2.5),
      Math.round(geometry.start + geometry.slice * 3.5),
    );
    const visibleTops = frames.flatMap((frame) =>
      frame.beats.filter((beat) => beat.opacity > 0.5).map((beat) => beat.top),
    );
    expect(visibleTops.length).toBeGreaterThan(0);
    expect(Math.max(...visibleTops) - Math.min(...visibleTops)).toBeLessThanOrEqual(1);
  });

  // The intro is beat 0 of the same axis: crossing the intro→beat-1 seam,
  // the index copy must dissolve on its own hang line — never share a frame
  // with project copy, never move while visible — and the machine must own
  // the seam solo. This is the boundary the old private 150svh intro pin
  // used to ride out of.
  test("mobile: the intro dissolves in place at the intro→stage seam", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?diagnostics=glyph-contour");
    await prepareRootScroll(page);
    const geometry = await workStageGeometry(page);
    const frames = await walkBoundary(
      page,
      Math.round(geometry.start + geometry.slice * 0.5),
      Math.round(geometry.start + geometry.slice * 1.5),
    );
    expectBoundaryStillness(frames);
    expect(frames.some((frame) => frame.intro.opacity > 0.5)).toBe(true);
    for (const frame of frames) {
      const projectVisible = frame.beats.some((beat) => beat.opacity > 0.5);
      expect(frame.intro.opacity > 0.5 && projectVisible).toBe(false);
    }
  });

  test("desktop: the intro dissolves in place at the intro→stage seam", async ({ page }) => {
    await page.setViewportSize({ width: 1_440, height: 900 });
    await page.goto("/?diagnostics=glyph-contour");
    await prepareRootScroll(page);
    const geometry = await workStageGeometry(page);
    const frames = await walkBoundary(
      page,
      Math.round(geometry.start + geometry.slice * 0.5),
      Math.round(geometry.start + geometry.slice * 1.5),
    );
    const introTops = new Set<number>();
    let copyFree = 0;
    for (const frame of frames) {
      const projectVisible = frame.beats.some((beat) => beat.opacity > 0.5);
      expect(frame.intro.opacity > 0.5 && projectVisible).toBe(false);
      if (frame.intro.opacity > 0.5) introTops.add(frame.intro.top);
      else if (!projectVisible) copyFree += 1;
    }
    expect(introTops.size).toBeGreaterThan(0);
    expect(Math.max(...introTops) - Math.min(...introTops)).toBeLessThanOrEqual(1);
    expect(copyFree).toBeGreaterThan(0);
  });

  test("mobile: the machine band is one identical slot across all four beats", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await prepareRootScroll(page);
    const geometry = await workStageGeometry(page);
    const slots: string[] = [];
    for (let beat = 0; beat < 4; beat += 1) {
      // Project beats sit at layers 1-4 of the axis; the intro is layer 0.
      const target = Math.round(geometry.start + geometry.slice * (beat + 1.5));
      await pinScrollY(page, target);
      const project = page.locator(".project").nth(beat);
      await waitForObservedBeat(project, 0.5);
      const slug = await project.getAttribute("data-project");
      if (slug === null) throw new Error(`Project ${beat} has no data-project.`);
      await waitForProjectCopyVisible(page, slug);
      await waitForJourneyCopyLatched(page);
      slots.push(await page.evaluate((index) => {
        const article = document.querySelectorAll(".project")[index];
        const band = article?.querySelector(".project__stage");
        const body = article?.querySelector(".project__body");
        if (!(band instanceof HTMLElement) || !(body instanceof HTMLElement)) {
          throw new Error("Missing beat markup");
        }
        if (Number(getComputedStyle(body).opacity) < 0.9) {
          throw new Error(`Beat ${index} is not engaged at its slice center`);
        }
        const rect = band.getBoundingClientRect();
        return [rect.x, rect.y, rect.width, rect.height].map(Math.round).join(",");
      }, beat));
    }
    expect(new Set(slots).size).toBe(1);
  });
});

test.describe("pinned in-place project beats", () => {
  test("mobile: copy stays put and resolves in place while pinned", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await prepareRootScroll(page);
    const out = await probeBeat(page, "diffgazer", -0.3, "hidden");
    const early = await probeBeat(page, "diffgazer", 0.35, "visible");
    const late = await probeBeat(page, "diffgazer", 0.7, "visible");
    // Pinned: the sticky body does not move between the two scrub states.
    expect(Math.abs(late.bodyTop - early.bodyTop)).toBeLessThanOrEqual(1);
    expect(late.beat).toBeGreaterThan(early.beat + 0.2);
    // In-place reveal, material-instrument grammar: the whole copy group is
    // dark outside the engage window and full ink while pinned.
    expect(out.copyOpacity).toBeLessThan(0.1);
    expect(late.copyOpacity).toBeGreaterThan(0.9);
  });

  test("desktop: the beat pins at the hang line and resolves in place", async ({ page }) => {
    await page.setViewportSize({ width: 1_440, height: 900 });
    await page.goto("/");
    await prepareRootScroll(page);
    const out = await probeBeat(page, "splitbrief", -0.3, "hidden");
    const early = await probeBeat(page, "splitbrief", 0.25, "visible");
    const late = await probeBeat(page, "splitbrief", 0.65, "visible");
    expect(Math.abs(late.bodyTop - early.bodyTop)).toBeLessThanOrEqual(1);
    expect(late.beat).toBeGreaterThan(early.beat + 0.2);
    expect(out.copyOpacity).toBeLessThan(0.1);
    expect(late.copyOpacity).toBeGreaterThan(0.9);
  });

  test("reduced motion presents the copy without the scrub", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await prepareRootScroll(page);

    const readCopy = () => page.evaluate(() => {
      const article = document.getElementById("project-diffgazer");
      const body = article?.querySelector(".project__body");
      const actions = article?.querySelector(".project__actions");
      if (
        !(article instanceof HTMLElement)
        || !(body instanceof HTMLElement)
        || !(actions instanceof HTMLElement)
      ) {
        throw new Error("Missing beat markup: project-diffgazer");
      }
      return {
        bodyOpacity: getComputedStyle(body).opacity,
        actionsVisible: actions.getBoundingClientRect().height > 0,
      };
    });

    // Reduced motion is a static layout: the copy holds full ink and its
    // actions stay laid out at every scroll position, with no scrub fade
    // driving them. Sample two user scroll positions to prove the content
    // never depends on a motion-driven transition.
    await centerProjectBeat(page, "diffgazer");
    const centered = await readCopy();
    expect(centered.bodyOpacity).toBe("1");
    expect(centered.actionsVisible).toBe(true);

    const articleTop = await page.locator("#project-diffgazer").evaluate(
      (element) => Math.round(scrollY + element.getBoundingClientRect().top),
    );
    await pinScrollY(page, articleTop);
    const scrolled = await readCopy();
    expect(scrolled.bodyOpacity).toBe("1");
    expect(scrolled.actionsVisible).toBe(true);
  });
});
