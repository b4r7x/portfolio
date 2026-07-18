import { expect, test, type Page } from "@playwright/test";

// W2 (mobile recomposition): journey machines own a reserved stage band in
// each project section's reading order (copy strata above, machine below,
// zero overlap), and the case machine docks into the fig.01 frame shown as a
// full-width band under the case hero copy — riding out of view with it.
// ONE pinned work stage (2026-07-17, supersedes the N5 per-project pins):
// the four articles are grid-stacked over one tall container and every
// sticky body pins for the WHOLE container travel, so scroll is purely a
// time axis — the shared journey fade (journey-copy-motion) resolves each
// beat's copy in place and the machine band is one constant slot shared by
// all four beats. These specs pin the band/dock geometry, the no-overlap
// contract, the in-place reveal, the beat-boundary stillness, the machine
// motion clock on touch, the ambient gate, and the desktop dock.

async function waitForExperience(page: Page): Promise<void> {
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
  ).toBe("true");
}

async function waitForSettledCase(page: Page): Promise<void> {
  await waitForExperience(page);
  await expect.poll(
    () => page.locator("html").getAttribute("data-case-open"),
    { timeout: 10_000 },
  ).toBe("true");
  // The open flight + boot chrome must have cleared before pixels are read.
  await page.waitForTimeout(2_600);
}

type InkStats = {
  readonly width: number;
  readonly cssWidth: number;
  readonly litCount: number;
  readonly meanLit: number;
  readonly centroidXCss: number;
  readonly centroidYCss: number;
  readonly columnSpanCss: number;
  readonly topCss: number;
  readonly bottomCss: number;
};

// House pattern (regressions.spec.ts readCanvasLuminance), extended with the
// ink-pixel geometry the band contracts are stated in, converted to CSS px.
// `mode` picks the ink test: "lit" = white glyphs on dark states, "ink" = any
// drawn pixel (alpha), needed on paper states where glyphs are dark. The
// synthetic scroll event wakes a render first (trail-isolation house
// pattern).
async function readCanvasInkStats(page: Page, mode: "lit" | "ink"): Promise<InkStats> {
  return page.evaluate((inkMode) => new Promise((resolve, reject) => {
    dispatchEvent(new Event("scroll"));
    requestAnimationFrame(() => {
      const canvas = document.querySelector("#experience-canvas");
      if (!(canvas instanceof HTMLCanvasElement)) {
        reject(new Error("The experience canvas is missing."));
        return;
      }
      const context = canvas.getContext("webgl2");
      if (context === null) {
        reject(new Error("WebGL2 is unavailable."));
        return;
      }
      const width = context.drawingBufferWidth;
      const height = context.drawingBufferHeight;
      const pixels = new Uint8Array(width * height * 4);
      context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels);
      let litCount = 0;
      let total = 0;
      let weightedX = 0;
      let weightedY = 0;
      let minX = width;
      let maxX = -1;
      let minY = height;
      let maxY = -1;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        if (pixels[offset + 3] <= 12) continue;
        const luminance = pixels[offset] * 0.2126
          + pixels[offset + 1] * 0.7152
          + pixels[offset + 2] * 0.0722;
        if (inkMode === "lit" && luminance <= 25) continue;
        const pixelIndex = offset / 4;
        const x = pixelIndex % width;
        const y = Math.floor(pixelIndex / width);
        litCount += 1;
        total += luminance;
        weightedX += x;
        weightedY += y;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      const scaleX = innerWidth / width;
      const scaleY = innerHeight / height;
      resolve({
        width,
        cssWidth: innerWidth,
        litCount,
        meanLit: total / Math.max(1, litCount),
        centroidXCss: litCount > 0 ? (weightedX / litCount) * scaleX : innerWidth / 2,
        // The buffer is y-flipped relative to CSS space.
        centroidYCss: litCount > 0
          ? (height - weightedY / litCount) * scaleY
          : innerHeight / 2,
        columnSpanCss: litCount > 0 ? (maxX - minX + 1) * scaleX : 0,
        topCss: litCount > 0 ? (height - maxY) * scaleY : innerHeight,
        bottomCss: litCount > 0 ? (height - minY) * scaleY : 0,
      });
    });
  }), mode);
}

// A cheap frame signature: sampled alpha bytes, position-weighted. Two equal
// signatures = a bit-identical sampled frame; machine motion must change it.
async function readCanvasSignature(page: Page): Promise<number> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    dispatchEvent(new Event("scroll"));
    requestAnimationFrame(() => {
      const canvas = document.querySelector("#experience-canvas");
      if (!(canvas instanceof HTMLCanvasElement)) {
        reject(new Error("The experience canvas is missing."));
        return;
      }
      const context = canvas.getContext("webgl2");
      if (context === null) {
        reject(new Error("WebGL2 is unavailable."));
        return;
      }
      const width = context.drawingBufferWidth;
      const height = context.drawingBufferHeight;
      const pixels = new Uint8Array(width * height * 4);
      context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels);
      let signature = 0;
      for (let offset = 3; offset < pixels.length; offset += 613 * 4) {
        signature = (signature + pixels[offset] * (offset % 8191)) % 2_147_483_647;
      }
      resolve(signature);
    });
  }));
}

// ONE pinned work stage: the articles span the whole container, so centering
// their rect no longer lands on a beat — land mid-slice on the container's
// time axis. The static fallback layout (reduced motion) still rect-centers.
async function centerJourneySection(page: Page, slug: string): Promise<void> {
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
  await page.waitForTimeout(1_500);
}

type BandRects = {
  readonly copyBottom: number;
  readonly stage: { x: number; y: number; width: number; height: number };
};

async function readBandRects(page: Page, slug: string): Promise<BandRects> {
  return page.evaluate((value) => {
    const article = document.getElementById(`project-${value}`);
    // The stage sits inside the sticky body (N5) — the copy floor is the
    // last copy stratum (the actions row), not the body box.
    const actions = article?.querySelector(".project__actions");
    const stage = article?.querySelector(".project__stage");
    if (!(actions instanceof HTMLElement) || !(stage instanceof HTMLElement)) {
      throw new Error(`Missing band markup: project-${value}`);
    }
    const stageRect = stage.getBoundingClientRect();
    return {
      copyBottom: actions.getBoundingClientRect().bottom,
      stage: {
        x: stageRect.x,
        y: stageRect.y,
        width: stageRect.width,
        height: stageRect.height,
      },
    };
  }, slug);
}

test.describe("mobile journey machine bands", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the relay machine fills its reserved band below the copy", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    await centerJourneySection(page, "tiny-spec");
    const stats = await readCanvasInkStats(page, "lit");
    const rects = await readBandRects(page, "tiny-spec");
    expect(stats.litCount).toBeGreaterThan(500);
    // Large and centered: >=60% of the viewport width.
    expect(stats.columnSpanCss).toBeGreaterThan(stats.cssWidth * 0.6);
    expect(Math.abs(stats.centroidXCss - stats.cssWidth / 2)).toBeLessThan(stats.cssWidth * 0.12);
    // Owned band: the machine draws below the copy strata, never under them.
    expect(stats.topCss).toBeGreaterThan(rects.copyBottom - 4);
    expect(stats.centroidYCss).toBeGreaterThan(rects.stage.y);
    expect(stats.centroidYCss).toBeLessThan(rects.stage.y + rects.stage.height);
  });

  test("the reactor machine sits in its band on the paper theme", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    await centerJourneySection(page, "nuke-skills");
    const stats = await readCanvasInkStats(page, "ink");
    const rects = await readBandRects(page, "nuke-skills");
    expect(stats.litCount).toBeGreaterThan(500);
    expect(stats.columnSpanCss).toBeGreaterThan(stats.cssWidth * 0.6);
    expect(Math.abs(stats.centroidXCss - stats.cssWidth / 2)).toBeLessThan(stats.cssWidth * 0.12);
    expect(stats.topCss).toBeGreaterThan(rects.copyBottom - 4);
    expect(stats.centroidYCss).toBeGreaterThan(rects.stage.y);
    expect(stats.centroidYCss).toBeLessThan(rects.stage.y + rects.stage.height);
  });

  test("machine motion plays on touch", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    await centerJourneySection(page, "tiny-spec");
    const first = await readCanvasSignature(page);
    await page.waitForTimeout(900);
    const second = await readCanvasSignature(page);
    expect(second).not.toBe(first);
  });

  test("reduced motion keeps the band pose but freezes the clock", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await waitForExperience(page);
    await centerJourneySection(page, "tiny-spec");
    const stats = await readCanvasInkStats(page, "lit");
    expect(stats.litCount).toBeGreaterThan(500);
    expect(stats.columnSpanCss).toBeGreaterThan(stats.cssWidth * 0.6);
    const first = await readCanvasSignature(page);
    await page.waitForTimeout(900);
    const second = await readCanvasSignature(page);
    expect(second).toBe(first);
  });
});

type BeatProbe = {
  readonly bodyTop: number;
  readonly beat: number;
  readonly copyOpacity: number;
};

// Scrolls so the beat's slice of the stage travel sits at `beatFraction` and
// reads the pinned geometry: the sticky body's viewport position, the
// scrubbed --beat, and the journey-fade ink state of the copy group.
async function probeBeat(page: Page, slug: string, beatFraction: number): Promise<BeatProbe> {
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
  // The intro scroll lock can swallow an early programmatic scroll — keep
  // asking until the document really sits on the target.
  await expect.poll(async () => {
    await page.evaluate((top) => scrollTo(0, top), target);
    return page.evaluate(() => Math.round(scrollY));
  }, { timeout: 10_000 }).toBe(target);
  await page.waitForTimeout(900);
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
  readonly y: number;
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
  const frames: BoundaryFrame[] = [];
  for (let y = from; y <= to; y += step) {
    // The intro lock can swallow an early programmatic scroll — keep asking.
    await expect.poll(async () => {
      await page.evaluate((top) => scrollTo(0, top), y);
      return page.evaluate(() => Math.round(scrollY));
    }, { timeout: 10_000 }).toBe(y);
    // Let the damped mobile follower and the 150ms fade finish: every copy
    // group must rest at a latched end state before the frame is read.
    await expect.poll(() => page.evaluate(() =>
      Array.from(
        document.querySelectorAll(".work-intro__copy, .project .project__body"),
      ).every((body) => {
        const opacity = Number(getComputedStyle(body).opacity);
        return opacity < 0.02 || opacity > 0.98;
      })), { timeout: 5_000 }).toBe(true);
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
        y: Math.round(scrollY),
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

test.describe("one pinned work stage", () => {
  test("mobile: crossing a beat boundary never moves visible copy or the band", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await waitForExperience(page);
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
    await page.goto("/");
    await waitForExperience(page);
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
    await page.goto("/");
    await waitForExperience(page);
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
    await page.goto("/");
    await waitForExperience(page);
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
    await waitForExperience(page);
    const geometry = await workStageGeometry(page);
    const slots: string[] = [];
    for (let beat = 0; beat < 4; beat += 1) {
      // Project beats sit at layers 1-4 of the axis; the intro is layer 0.
      const target = Math.round(geometry.start + geometry.slice * (beat + 1.5));
      // The intro scroll lock can swallow an early programmatic scroll.
      await expect.poll(async () => {
        await page.evaluate((top) => scrollTo(0, top), target);
        return page.evaluate(() => Math.round(scrollY));
      }, { timeout: 10_000 }).toBe(target);
      await page.waitForTimeout(900);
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
    await waitForExperience(page);
    const out = await probeBeat(page, "diffgazer", -0.3);
    const early = await probeBeat(page, "diffgazer", 0.35);
    const late = await probeBeat(page, "diffgazer", 0.7);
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
    await waitForExperience(page);
    const out = await probeBeat(page, "tiny-spec", -0.3);
    const early = await probeBeat(page, "tiny-spec", 0.25);
    const late = await probeBeat(page, "tiny-spec", 0.65);
    expect(Math.abs(late.bodyTop - early.bodyTop)).toBeLessThanOrEqual(1);
    expect(late.beat).toBeGreaterThan(early.beat + 0.2);
    expect(out.copyOpacity).toBeLessThan(0.1);
    expect(late.copyOpacity).toBeGreaterThan(0.9);
  });

  test("reduced motion presents the copy without the scrub", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await waitForExperience(page);
    await centerJourneySection(page, "diffgazer");
    const state = await page.evaluate(() => {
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
        beat: article.style.getPropertyValue("--beat"),
        bodyOpacity: getComputedStyle(body).opacity,
        actionsVisible: actions.getBoundingClientRect().height > 0,
      };
    });
    // No scrub variable is written and no journey fade applies: content is
    // simply present.
    expect(state.beat).toBe("");
    expect(state.bodyOpacity).toBe("1");
    expect(state.actionsVisible).toBe(true);
  });
});

test.describe("mobile case machine dock", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the case machine docks into the mobile fig frame", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);
    const frame = await page.locator(".case-view__fig-frame").boundingBox();
    if (frame === null) throw new Error("The fig frame is missing.");
    const stats = await readCanvasInkStats(page, "lit");
    expect(stats.litCount).toBeGreaterThan(0);
    expect(stats.centroidXCss).toBeGreaterThan(frame.x);
    expect(stats.centroidXCss).toBeLessThan(frame.x + frame.width);
    expect(stats.centroidYCss).toBeGreaterThan(frame.y);
    expect(stats.centroidYCss).toBeLessThan(frame.y + frame.height);
  });

  test("the machine rides out of view with the hero", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);
    const hero = await readCanvasInkStats(page, "lit");
    await page.evaluate(() => {
      const view = document.getElementById("case-view");
      if (view === null) throw new Error("The case view is missing.");
      view.scrollTop = 2_000;
    });
    await page.waitForTimeout(600);
    const body = await readCanvasInkStats(page, "lit");
    expect(hero.litCount).toBeGreaterThan(1_000);
    expect(body.litCount).toBeLessThan(hero.litCount * 0.1);
  });

  test("ambient never runs on the mobile profile", async ({ page }) => {
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);
    await expect(page.locator(".case-view__ambient")).toHaveCSS("display", "none");
  });

  test("reduced motion keeps the docked machine", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);
    const frame = await page.locator(".case-view__fig-frame").boundingBox();
    if (frame === null) throw new Error("The fig frame is missing.");
    const stats = await readCanvasInkStats(page, "lit");
    expect(stats.litCount).toBeGreaterThan(0);
    expect(stats.centroidYCss).toBeGreaterThan(frame.y);
    expect(stats.centroidYCss).toBeLessThan(frame.y + frame.height);
  });
});

// The 52rem gate alignment: the machine dock replaces the 2D dust on the
// whole mobile profile, including the 769-831px fine-pointer band.
test("ambient stays hidden in the 769-831px fine-pointer band", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);
  await expect(page.locator(".case-view__ambient")).toHaveCSS("display", "none");
});

test("desktop keeps the fig.01 dock", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);
  const frame = await page.locator(".case-view__fig-frame").boundingBox();
  if (frame === null) throw new Error("The fig frame is missing.");
  const stats = await readCanvasInkStats(page, "lit");
  expect(stats.centroidXCss).toBeGreaterThan(frame.x);
  expect(stats.centroidXCss).toBeLessThan(frame.x + frame.width);
  expect(stats.centroidYCss).toBeGreaterThan(frame.y);
  expect(stats.centroidYCss).toBeLessThan(frame.y + frame.height);
});

// Pinned about + instrument beats (2026-07-17 mobile fixes): the instrument
// copy joined the measured pin windows (its fallback anchor window used to
// ink it mid-ride, hundreds of px before the dock), and the about beat became
// one stage / two pages — the statement and the record hold alternating
// windows of the pin travel and the organism clearance re-keys onto whichever
// page is inked, so the ribbon keeps a full-size band on a held stage instead
// of being pushed below the fold.

// Scrolls so the beat's sticky pin travel sits at `fraction` (0 = pin start,
// 1 = travel exhausted; negatives approach the pin) and reads the body's
// viewport position plus its journey-fade ink.
async function probeStickyBeat(
  page: Page,
  sectionSelector: string,
  bodySelector: string,
  fraction: number,
): Promise<{ bodyTop: number; copyOpacity: number }> {
  const target = await page.evaluate(([section, body, frac]) => {
    const sectionEl = document.querySelector(section);
    const bodyEl = document.querySelector(body);
    if (!(sectionEl instanceof HTMLElement) || !(bodyEl instanceof HTMLElement)) {
      throw new Error(`Missing pinned beat markup: ${section}`);
    }
    const travel = sectionEl.offsetHeight - bodyEl.offsetHeight;
    const pinStart = scrollY + sectionEl.getBoundingClientRect().top
      - (Number.parseFloat(getComputedStyle(bodyEl).top) || 0);
    return Math.round(Math.max(0, pinStart + travel * Number(frac)));
  }, [sectionSelector, bodySelector, fraction] as const);
  // The intro scroll lock can swallow an early programmatic scroll.
  await expect.poll(async () => {
    await page.evaluate((top) => scrollTo(0, top), target);
    return page.evaluate(() => Math.round(scrollY));
  }, { timeout: 10_000 }).toBe(target);
  await page.waitForTimeout(900);
  return page.evaluate((body) => {
    const bodyEl = document.querySelector(body);
    if (!(bodyEl instanceof HTMLElement)) throw new Error(`Missing body: ${body}`);
    return {
      bodyTop: bodyEl.getBoundingClientRect().top,
      copyOpacity: Number.parseFloat(getComputedStyle(bodyEl).opacity),
    };
  }, bodySelector);
}

// One stage, two pages: each about page's effective ink is the body gate times
// the page's own inline channel ("" → 1, matching what main.ts updateCopy
// writes as separate inline opacities), and the organism clearance re-keys onto
// whichever page is inked. Read both page inks and both band bottoms in one
// pass so the dynamic band floor is measured against the same frame.
async function readAboutPageInk(page: Page): Promise<{
  statement: number;
  record: number;
  statementBottom: number;
  factsBottom: number;
}> {
  return page.evaluate(() => {
    const body = document.querySelector<HTMLElement>(".chapter-copy--profile");
    const statement = document.querySelector<HTMLElement>(".profile-statement");
    const record = document.querySelector<HTMLElement>(".profile-record");
    const facts = document.querySelector(".profile-facts");
    if (body === null || statement === null || record === null || facts === null) {
      throw new Error("Missing about page markup");
    }
    const readInk = (element: HTMLElement): number =>
      element.style.opacity === "" ? 1 : Number(element.style.opacity);
    const gate = readInk(body);
    return {
      statement: gate * readInk(statement),
      record: gate * readInk(record),
      statementBottom: statement.getBoundingClientRect().bottom,
      factsBottom: facts.getBoundingClientRect().bottom,
    };
  });
}

test.describe("pinned about and instrument beats", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the hero copy pins and releases in place before the paper flip", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    // Engaged from the pin start (scroll 0, through the intro lock): full ink
    // across the opening runway, and the block stands exactly still between
    // samples — the old hero rode out at anchor distance while the block flowed.
    const early = await probeStickyBeat(page, "#top", ".chapter-copy--hero", 0.35);
    const mid = await probeStickyBeat(page, "#top", ".chapter-copy--hero", 0.7);
    expect(early.copyOpacity).toBeGreaterThan(0.9);
    expect(mid.copyOpacity).toBeGreaterThan(0.9);
    expect(Math.abs(mid.bodyTop - early.bodyTop)).toBeLessThanOrEqual(1);
    // Late in the pin: faded to dark while the block is STILL pinned — released
    // in place, never mid-ride. It holds within the ~24px journey exit nudge of
    // the pinned top, where the old anchor-distance hero flowed hundreds of px
    // up the page as it faded.
    const released = await probeStickyBeat(page, "#top", ".chapter-copy--hero", 0.95);
    expect(released.copyOpacity).toBeLessThan(0.1);
    expect(released.bodyTop).toBeGreaterThan(-30);
    expect(released.bodyTop).toBeLessThan(2);
    // At the pin's end the copy has fully released, yet the page ground is still
    // black: the flip to paper lands well past here, so no white source ink
    // survives to collide with the new ground.
    await probeStickyBeat(page, "#top", ".chapter-copy--hero", 1);
    const ground = await page.evaluate(() =>
      getComputedStyle(document.body).backgroundColor);
    expect(ground).toBe("rgb(0, 0, 0)");
  });

  test("the instrument copy inks only while pinned", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    // Approaching the pin, still riding: dark. (The old anchor window had
    // this at full ink hundreds of px before the dock.)
    const approaching = await probeStickyBeat(
      page, ".chapter--xray", ".chapter-copy--instrument", -0.08,
    );
    expect(approaching.copyOpacity).toBeLessThan(0.1);
    // Docked: full ink, and the block stands exactly still between samples.
    const early = await probeStickyBeat(
      page, ".chapter--xray", ".chapter-copy--instrument", 0.35,
    );
    const late = await probeStickyBeat(
      page, ".chapter--xray", ".chapter-copy--instrument", 0.75,
    );
    expect(early.copyOpacity).toBeGreaterThan(0.9);
    expect(late.copyOpacity).toBeGreaterThan(0.9);
    expect(Math.abs(late.bodyTop - early.bodyTop)).toBeLessThanOrEqual(1);
    expect(Math.abs(early.bodyTop - 844 * 0.16)).toBeLessThan(2);
    // Past the pin: released while it was still stationary, riding out dark.
    const released = await probeStickyBeat(
      page, ".chapter--xray", ".chapter-copy--instrument", 1.04,
    );
    expect(released.copyOpacity).toBeLessThan(0.1);
  });

  test("holds the about stage through the morph then both inked pages", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    // Probe 1 — copy-free morph beat: the deer→organism handoff plays on-screen
    // before either page inks.
    const morph = await probeStickyBeat(page, "#about", ".chapter-copy--profile", 0.15);
    expect(morph.copyOpacity).toBeLessThan(0.05);
    const morphStats = await readCanvasInkStats(page, "ink");
    expect(morphStats.litCount).toBeGreaterThan(500);
    expect(morphStats.topCss).toBeLessThan(844);
    expect(morphStats.centroidYCss).toBeLessThan(800);
    // Probe 2 — statement page held: the statement inks, the record stays dark,
    // and the ribbon ducks below the statement's OWN bottom rule (the clearance
    // re-keys to the active page — a dynamic band floor, not the old sliver).
    const statement = await probeStickyBeat(page, "#about", ".chapter-copy--profile", 0.55);
    expect(statement.copyOpacity).toBeGreaterThan(0.9);
    const statementInk = await readAboutPageInk(page);
    expect(statementInk.statement).toBeGreaterThan(0.9);
    expect(statementInk.record).toBeLessThan(0.05);
    const statementStats = await readCanvasInkStats(page, "ink");
    expect(statementStats.litCount).toBeGreaterThan(500);
    // The clearance keys the ribbon's geometry top to the active page's bottom
    // + 30; the first lit pixel sits ~74px further down (envelope top vs first
    // ink), so the band floor is the page bottom plus a bounded margin — still
    // a full band, never a below-the-fold sliver.
    expect(statementStats.topCss).toBeGreaterThan(statementInk.statementBottom - 4);
    expect(statementStats.topCss).toBeLessThan(statementInk.statementBottom + 150);
    // Probe 3 — record page held: the record inks, the statement clears, and
    // the ribbon ducks below the facts while staying meaningfully in frame.
    const record = await probeStickyBeat(page, "#about", ".chapter-copy--profile", 0.86);
    expect(record.copyOpacity).toBeGreaterThan(0.9);
    const recordInk = await readAboutPageInk(page);
    expect(recordInk.record).toBeGreaterThan(0.9);
    expect(recordInk.statement).toBeLessThan(0.05);
    const recordStats = await readCanvasInkStats(page, "ink");
    expect(recordStats.litCount).toBeGreaterThan(500);
    // N9 stands: the record rows stay free of organism ink; the band floor is
    // the facts bottom plus the same bounded margin as the statement page.
    expect(recordStats.topCss).toBeGreaterThan(recordInk.factsBottom - 4);
    expect(recordStats.topCss).toBeLessThan(recordInk.factsBottom + 150);
    expect(recordStats.centroidYCss).toBeLessThan(844 - 20);
  });
});
