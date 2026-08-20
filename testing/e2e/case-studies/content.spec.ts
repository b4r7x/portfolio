import { expect, test, type Page } from "@playwright/test";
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

test("system stages read as a full-width lane strip with a ghost stage index", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=splitbrief");
  await waitForExperience(page);

  const lanes = page.locator("#case-steps [data-case-step]");
  await expect(lanes).toHaveCount(6);

  // One row of equal lanes, whatever the stage count.
  const widths = await lanes.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect().width));
  const tops = await lanes.evaluateAll((nodes) =>
    nodes.map((node) => Math.round(node.getBoundingClientRect().top)));
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1.5);
  expect(new Set(tops).size).toBe(1);

  // The stage sits below the strip, ghost index left of the copy.
  const geometry = await page.evaluate(() => {
    const strip = document.getElementById("case-steps");
    const ghost = document.getElementById("case-step-index");
    const body = document.getElementById("case-step-body");
    if (strip === null || ghost === null || body === null) throw new Error("system section missing");
    return {
      stageBelowStrip: ghost.getBoundingClientRect().top >= strip.getBoundingClientRect().bottom,
      ghostLeftOfCopy: ghost.getBoundingClientRect().left < body.getBoundingClientRect().left,
      ghost: ghost.textContent,
      hidden: ghost.getAttribute("aria-hidden"),
    };
  });
  expect(geometry).toMatchObject({ stageBelowStrip: true, ghostLeftOfCopy: true, ghost: "01", hidden: "true" });

  // The 2px rule sits on the selected lane's own bottom edge and nowhere else,
  // so a change fades one mark out while another fades in. The untransformed
  // mark is the claim that nothing travels: no lane's rule ever grows from an
  // edge or slides across the strip.
  const laneMarks = (): Promise<string[]> => page.evaluate(() => Array.from(
    document.querySelectorAll<HTMLElement>("#case-steps [data-case-step]"),
  ).map((lane) => {
    const mark = getComputedStyle(lane, "::after");
    return `${lane.getAttribute("aria-selected")} ${mark.opacity} ${mark.transform} ${mark.height}`;
  }));
  const lit = "true 1 none 2px";
  const dark = "false 0 none 2px";
  await expect.poll(laneMarks).toEqual([lit, dark, dark, dark, dark, dark]);

  await lanes.nth(3).click();
  await expect(page.locator("#case-step-index")).toHaveText("04");
  await expect(page.locator("#case-step-title")).toHaveText("Give routine work to the implementer");
  await expect.poll(laneMarks).toEqual([dark, dark, dark, lit, dark, dark]);
});

// Reduced motion is read live, never at boot: the toggle lands after the case
// is open, so this also pins that the stage reconciles the preference itself.
test("reduced motion turns a lane change into a static swap", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=splitbrief");
  await waitForExperience(page);
  // One lane change under normal motion first: the carriage it starts is what
  // the flip below has to tear down. setReduced never fires on that path, so
  // the activation itself is the only place the tear-down can happen.
  await page.locator("#case-steps [data-case-step]").nth(1).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  // The map token only parks once the running page has read the new
  // preference, so it is the barrier that the toggle actually landed. The rest
  // position is the map's own (media/controller.ts holds it clear of the stop
  // rings); what this waits on is that the token has stopped moving.
  const parked = page.locator("#case-media-stage .case-view__map-token");
  await expect.poll(async () => {
    const first = await parked.getAttribute("transform");
    await page.waitForTimeout(160);
    return await parked.getAttribute("transform") === first;
  }).toBe(true);

  await page.locator("#case-steps [data-case-step]").nth(4).click();
  const stage = await page.evaluate(() => {
    const lane = document.querySelector("#case-steps [aria-selected='true']");
    const ghost = document.getElementById("case-step-index");
    const body = document.getElementById("case-step-body");
    const title = document.getElementById("case-step-title");
    if (lane === null || ghost === null || body === null || title === null) throw new Error("system stage missing");
    return {
      ghost: ghost.textContent,
      title: title.textContent,
      animations: ghost.getAnimations().length + body.getAnimations().length,
      lane: getComputedStyle(lane).transitionDuration,
      underline: getComputedStyle(lane, "::after").transitionDuration,
    };
  });
  expect(stage).toEqual({
    ghost: "05",
    title: "Run the repository gates",
    animations: 0,
    lane: "0s",
    underline: "0s",
  });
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

  await expect(page.locator("#case-title")).toHaveText("SPLITBRIEF");
  // The name is a single text node again (2026-08-17 entrance restore), so
  // the no-wrap fact is read off its line boxes — one client rect per rendered
  // line. Polled: the fit stamp lands a frame after the fonts settle.
  await expect.poll(
    () => page.locator("#case-title").evaluate((title) => {
      const name = title.firstChild;
      if (name === null) return 0;
      const range = document.createRange();
      range.selectNodeContents(name);
      return new Set(
        Array.from(range.getClientRects(), (rect) => Math.round(rect.top)),
      ).size;
    }),
    { timeout: 8_000 },
  ).toBe(1);

  const steps = page.locator("#case-steps");
  const stepLayout = await steps.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(stepLayout.scrollWidth).toBeGreaterThan(stepLayout.clientWidth);

  // The stage carriage arrives by ink alone (2026-08-18 ink-only reveals — the
  // sideways travel is deleted), so no frame of the switch may widen the
  // view. Peak-sampled every frame from before the click until the carriage
  // has landed, never once at rest, so a travelling mechanism regressing in
  // would be caught mid-flight.
  await page.evaluate(() => {
    const view = document.getElementById("case-view");
    if (view === null) throw new Error("case view missing");
    let peak = 0;
    const sample = (): void => {
      peak = Math.max(peak, view.scrollWidth - view.clientWidth);
      Reflect.set(window, "__peakViewOverflow", peak);
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.getByRole("tab").nth(4).click();
  await expect(page.locator("#case-step-title")).toHaveText("Run the repository gates");
  await expect
    .poll(() => page.locator("#case-step-body").evaluate((body) => body.getAnimations().length))
    .toBe(0);
  expect(await page.evaluate(() => Reflect.get(window, "__peakViewOverflow"))).toBe(0);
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
  // Five lenses, five distinct tags: no run collects rows, so the ledger
  // renders flat and each row keeps its own tag.
  await expect(page.locator("#case-registry-list [data-registry-group]")).toHaveCount(0);
  await expect(page.locator("#case-registry-locus")).toContainText("cases/controller.ts");

  await rows.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(1)).toBeFocused();
  await expect(rows.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#case-registry-fields")).toContainText("innerHTML");

  // The section divider inks in where it sits (2026-08-17, the wipe became a fade):
  // full opacity on an UNTRANSFORMED hairline is the claim that nothing drew
  // itself across the field as the section came into view — the scaleX draw-out
  // this replaces would rest at the same width but pass through matrix frames.
  // The cadence moves with the mechanism and is pinned here: an ink change
  // rides --motion-ink (160ms) where the draw-out rode --motion-structural
  // (300ms), so a section now inks in at hover speed rather than at the
  // blades' speed.
  await expect.poll(() => page.evaluate(() => {
    const hunk = document.querySelector('[data-case-section="findings"] [data-case-hunk]');
    if (hunk === null) throw new Error("The findings hunk is unavailable.");
    const rule = getComputedStyle(hunk, "::after");
    return `${hunk.hasAttribute("data-hunk-live")} ${rule.opacity} ${rule.transform} ${rule.transitionDuration}`;
  })).toBe("true 1 none 0.16s");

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
  await expect.poll(async () => {
    const first = await token.getAttribute("transform");
    await page.waitForTimeout(160);
    return await token.getAttribute("transform") === first;
  }).toBe(true);
  // Parked is not enough: the flow is laid from stop 01's own centre, so a
  // token resting at the path origin stands its plate on that ring and blanks
  // the index printed inside it — and under reduced motion that frame is the
  // only one the reader ever gets.
  expect(await page.evaluate(() => {
    const plate = document.querySelector("#case-media-stage .case-view__map-token")
      ?.getBoundingClientRect();
    if (plate === undefined) throw new Error("The trace token is missing.");
    return Array.from(document.querySelectorAll("#case-media-stage .case-view__map-node-ring"))
      .filter((ring) => {
        const stop = ring.getBoundingClientRect();
        return Math.min(plate.right, stop.right) > Math.max(plate.left, stop.left)
          && Math.min(plate.bottom, stop.bottom) > Math.max(plate.top, stop.top);
      }).length;
  })).toBe(0);
  await expect(page.locator("#case-registry")).toBeHidden();
});

// 2026-08-20 (data refresh): nuke-skills 4.4 is 27 skills plus the
// constitution — 28 registry rows, grouped into six runs.
test("nuke-skills shows the skill registry and the install line", async ({ page }) => {
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);

  await expect(page.locator("#case-registry-list [data-registry-row]")).toHaveCount(28);
  await expect(page.locator("#case-registry-list [data-registry-group]")).toHaveText([
    "PIPELINE · 07", "LOOP · 09", "DOCTRINE · 06", "DAILY · 03", "HELPER · 02", "CORE · 01",
  ]);
  await expect(page.locator(".case-view__install-code")).toHaveText("npx skills add b4r7x/nuke-skills");

  // Selection is ink, not structure: the plate fades in place, so on a 28-row
  // ledger the eye lands on the row the reader chose instead of on a travelling
  // edge. The untransformed plate is that claim — a wipe would rest the dark
  // plates at a scaled matrix, so reading transform beside opacity on both a
  // lit and a dark row is what stops one being reintroduced.
  const plates = (): Promise<string[]> => page.evaluate(() => Array.from(
    document.querySelectorAll<HTMLElement>("#case-registry-list [data-registry-row]"),
  ).slice(0, 2).map((row) => {
    const plate = row.querySelector(".case-view__registry-plate");
    if (plate === null) throw new Error("registry plate missing");
    const paint = getComputedStyle(plate);
    return `${row.getAttribute("aria-selected")} ${paint.opacity} ${paint.transform}`;
  }));
  await expect.poll(plates).toEqual(["true 1 none", "false 0 none"]);
});

// 2026-08-17 (registry group rhythm): a taxonomy label and its hairline are one
// mark, and the mark belongs to the run BELOW it. The law is ordinal, not
// metric, so it survives the touch floor widening the rows: a header sits
// closer to the run it opens than that run's rows sit to each other, and the
// air that closes the previous run is the largest of the three. Reading the
// gaps between printed lines — not paddings — is what would catch the label
// floating free of its rule again. The lead is one figure for every pointer
// density: a mouse prints 1.68×, and the touch floor — which widens only the
// gaps INSIDE a run — has to be held to that same reading rather than to the
// bare ordering, or the grouping erodes precisely where the rows are largest.
const registryRunLead = 1.6;

const readRegistryRhythm = (page: Page): Promise<{
  header: boolean;
  toRun: number;
  betweenRows: number;
  betweenRuns: number;
}> => page.evaluate(() => {
  const headers = document.querySelectorAll<HTMLElement>(
    "#case-registry-list [data-registry-group]",
  );
  // The second run: the first opens under the list's own rule, so only a
  // later header carries the air that separates one run from the previous.
  const header = headers[1];
  const line = (row: Element | null): DOMRect => {
    const head = row === null ? null : row.querySelector(".case-view__registry-head");
    if (head === null) throw new Error("registry run is not header-then-rows");
    return head.getBoundingClientRect();
  };
  const after = (steps: number): Element | null => {
    let cursor: Element | null = header;
    for (let step = 0; step < steps && cursor !== null; step += 1) cursor = cursor.nextElementSibling;
    return cursor;
  };
  const label = document.createRange();
  label.selectNodeContents(header);
  const printed = label.getBoundingClientRect();
  return {
    header: printed.height > 0,
    toRun: line(after(1)).top - printed.bottom,
    betweenRows: line(after(2)).top - line(after(1)).bottom,
    betweenRuns: printed.top - line(header.previousElementSibling).bottom,
  };
});

test("registry group headers bind down into the run they open", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/?project=nuke-skills");
  await waitForExperience(page);
  await expect(page.locator("#case-registry-list [data-registry-group]")).toHaveCount(6);

  const rhythm = await readRegistryRhythm(page);
  expect(rhythm.header).toBe(true);
  expect(rhythm.toRun).toBeLessThan(rhythm.betweenRows);
  expect(rhythm.betweenRuns).toBeGreaterThan(rhythm.betweenRows * registryRunLead);

  // 2026-08-17 (registry redesign): the ledger frames nothing — its run
  // underlines are the column's only horizontal strokes, so a top or bottom
  // rule returning would box them back into the rejected pre-redesign state.
  // Two tiers of hairline survive the frame's removal: the frame tier is now
  // the bay's seat (the one vertical hairline the panel sits on), and a run
  // underline has to sit UNDER it or the boundary reads as a third stroke
  // rather than as the label's own mark. Read as a relation, so the pair can
  // be repainted together and only the ordering is pinned.
  const hairlines = await page.evaluate(() => {
    const list = document.getElementById("case-registry-list");
    const bay = document.getElementById("case-registry-detail");
    const run = list === null ? null : list.querySelector("[data-registry-group]");
    if (list === null || bay === null || run === null) throw new Error("registry ledger missing");
    const frame = getComputedStyle(list);
    return {
      ledgerFrame: `${frame.borderTopWidth} ${frame.borderBottomWidth}`,
      run: getComputedStyle(run).borderBottomColor,
      seat: getComputedStyle(bay).borderLeftColor,
      seatWidth: getComputedStyle(bay).borderLeftWidth,
    };
  });
  const inked = (paint: string): number => {
    const channels = paint.match(/[\d.]+/gu);
    if (channels === null) throw new Error(`unreadable hairline: ${paint}`);
    return channels.length < 4 ? 1 : Number(channels[3]);
  };
  expect(hairlines.ledgerFrame).toBe("0px 0px");
  expect(hairlines.seatWidth).toBe("1px");
  expect(inked(hairlines.run)).toBeGreaterThan(0);
  expect(inked(hairlines.run)).toBeLessThan(inked(hairlines.seat));
});

test.describe("registry rhythm on a coarse pointer", () => {
  // 1024 keeps the ledger printed as a ledger (the ≤48rem chip strip is a
  // different grammar with no run air of its own to guard), while hasTouch is
  // what raises the rows to the 2.75rem finger floor.
  test.use({ hasTouch: true, viewport: { width: 1_024, height: 900 } });

  test("registry runs keep their lead once the touch floor widens the rows", async ({ page }) => {
    await page.goto("/?project=nuke-skills");
    await waitForExperience(page);
    await expect(page.locator("#case-registry-list [data-registry-group]")).toHaveCount(6);

    const rhythm = await readRegistryRhythm(page);
    expect(rhythm.toRun).toBeLessThan(rhythm.betweenRows);
    expect(rhythm.betweenRuns).toBeGreaterThan(rhythm.betweenRows * registryRunLead);
  });
});

// 2026-07-15 (constellation integration): agent-skills joined as project 03.
// The work directory grows to four rows (five since sedno, 2026-08-20) and its case carries the full
// skill registry with its own install line.
// 2026-07-16 (data refresh): the repo is 31 skills — nuke-audit/nuke-fix
// moved out to nuke-skills, so the registry count drops from 33 to 31.
test("agent-skills is project 03 with the 31-skill registry", async ({ page }) => {
  await page.goto("/");
  await waitForExperience(page);
  await expect(page.locator("[data-directory-project]")).toHaveCount(5);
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
          target.matches("[data-case-section], [data-case-hunk]")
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
  await expect(page.getByRole("navigation", { name: "Case sections" }).locator("[aria-current]"))
    .toHaveText("end of file");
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
