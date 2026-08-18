import { expect, test, type Page } from "@playwright/test";
import { waitForSettledCase } from "../helpers/experience";
import { readScreenshotPixels } from "../helpers/screenshot";

test.use({ viewport: { width: 1440, height: 900 } });

const railStops = (page: Page) =>
  page.getByRole("navigation", { name: "Case sections" }).getByRole("button");

/**
 * Where a stop's click has to leave the reader: the section's own top resting
 * at the scroller's chrome exclusion zone, read off the live box rather than
 * recomputed from the rail's arithmetic — an expectation derived the same way
 * as the implementation can only ever fail on a target never reached. The tail
 * sections cannot reach the inset because the scroller runs out first, so a
 * bottomed-out scroller settles those instead. Measured on a frame boundary,
 * which is also what makes the reduced-motion landing readable.
 */
async function sectionInsetError(page: Page, section: string): Promise<number> {
  return page.evaluate((key) => new Promise<number>((resolve) => {
    requestAnimationFrame(() => {
      const view = document.getElementById("case-view");
      const target = document.querySelector<HTMLElement>(`[data-case-section="${key}"]`);
      if (view === null || target === null) throw new Error(`Missing case section: ${key}`);
      const inset = parseFloat(getComputedStyle(view).scrollPaddingTop) || 0;
      const seated = target.getBoundingClientRect().top - view.getBoundingClientRect().top - inset;
      const remaining = view.scrollHeight - view.clientHeight - view.scrollTop;
      resolve(Math.min(Math.abs(seated), Math.abs(remaining)));
    });
  }), section);
}

async function expectSeatedAtInset(page: Page, section: string): Promise<void> {
  await expect.poll(() => sectionInsetError(page, section), { timeout: 8_000 })
    .toBeLessThanOrEqual(2);
}

/**
 * How far into its margin the rail currently reaches, and what is left between
 * it and the text column. The column is read off a hunk header — the first
 * thing every section prints on the field, and what the stops used to sit on
 * top of. Positive clearance is the whole point of the reserved gutter, so it
 * is asserted in both the compact and the unfolded state.
 */
async function railReach(page: Page): Promise<{ widest: number; clearance: number }> {
  const columnLeft = await page.locator('[data-case-section="decisions"] [data-case-hunk]')
    .evaluate((label) => label.getBoundingClientRect().left);
  return railStops(page).evaluateAll((stops, left) => ({
    widest: Math.max(...stops.map((stop) => stop.getBoundingClientRect().width)),
    clearance: left - Math.max(...stops.map((stop) => stop.getBoundingClientRect().right)),
  }), columnLeft);
}

test("the rail carries one labelled stop per visible section", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);

  await expect(railStops(page)).toHaveText([
    "case file", "demo", "findings", "system", "decisions", "limits", "end of file",
  ]);
  // The gutter mark is painted, not read: the label alone is the stop's name.
  await expect(railStops(page).last()).toHaveAccessibleName("end of file");

  await page.goto("/?project=splitbrief");
  await waitForSettledCase(page);

  await expect(railStops(page)).toHaveText([
    "case file", "map", "system", "decisions", "limits", "end of file",
  ]);
});

test("stops rest compact and unfold clear of the text column", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);

  const rest = await railReach(page);
  expect(rest.clearance).toBeGreaterThan(0);

  await page.locator("[data-case-rail-ticks]").hover();

  await expect.poll(async () => (await railReach(page)).widest)
    .toBeGreaterThan(rest.widest * 2);
  expect((await railReach(page)).clearance).toBeGreaterThan(0);

  // Off the rail entirely — the pointer is the only thing holding the labels
  // open, so leaving the column has to fold them back.
  await page.mouse.move(900, 450);

  await expect.poll(async () => (await railReach(page)).widest)
    .toBeLessThanOrEqual(rest.widest);

  // A click leaves focus on the stop it lands on. That focus is not an
  // address: the column still has to fold back once the pointer leaves, and
  // the stop the click just made current has to keep its plate rather than be
  // read as "the reader is looking somewhere else in the rail".
  await railStops(page).filter({ hasText: "system" }).click();
  await page.mouse.move(900, 450);

  await expect.poll(async () => (await railReach(page)).widest)
    .toBeLessThanOrEqual(rest.widest);
  const current = railStops(page).and(page.locator("[aria-current]"));
  await expect(current).toHaveText("system");
  await expect.poll(() => current.evaluate((stop) =>
    Number(getComputedStyle(stop, "::after").opacity)))
    .toBeGreaterThan(0.9);
  // The plate fades, it never travels (2026-08-17, the wipe became a fade): it
  // covers the whole stop for the entire window, so no edge crosses the label.
  expect(await current.evaluate((stop) =>
    getComputedStyle(stop, "::after").transform)).toBe("none");
});

test("the hero stop is lit before any scroll", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);

  const current = railStops(page).and(page.locator("[aria-current]"));
  await expect(current).toHaveCount(1);
  await expect(current).toHaveText("case file");
});

test("a stop scrolls the case, not the page", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);
  const pageScroll = await page.evaluate(() => scrollY);

  await railStops(page).filter({ hasText: "system" }).click();

  await expectSeatedAtInset(page, "system");
  expect(await page.evaluate(() => scrollY)).toBe(pageScroll);
  await expect(page.locator("[data-case-orient] [data-orient-label]")).toHaveText("system");
});

test("the end-of-file stop closes the file", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);

  await page.locator("#case-view").evaluate((view) => {
    view.scrollTo({ top: view.scrollHeight, behavior: "auto" });
  });

  const current = railStops(page).and(page.locator("[aria-current]"));
  await expect(current).toHaveText("end of file");
  await expect(page.locator("[data-case-orient] [data-orient-index]")).toHaveText("@@");
});

test("stops are keyboard operable and show a focus ring", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);

  // The stops are the dialog's last tab stops, so the trap's backward wrap
  // walks into them from the close control.
  await page.locator("[data-case-close]").focus();
  const compact = (await railReach(page)).widest;
  for (let step = 0; step < 3; step += 1) await page.keyboard.press("Shift+Tab");
  const decisions = railStops(page).filter({ hasText: "decisions" });
  await expect(decisions).toBeFocused();
  expect(await decisions.evaluate((stop) =>
    parseFloat(getComputedStyle(stop).outlineWidth))).toBeGreaterThan(0);
  // A keyboard reader never hovers, so the labels have to answer to focus too.
  await expect.poll(async () => (await railReach(page)).widest)
    .toBeGreaterThan(compact * 2);

  await page.keyboard.press("Enter");

  await expectSeatedAtInset(page, "decisions");
});

for (const width of [390, 500]) {
  test(`the rail stays out of the ${width}px measure`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);

    // Hidden, so it is out of the accessibility tree and a role locator cannot
    // reach it — the box is what this test is about.
    expect(await page.locator("[data-case-rail]")
      .evaluate((rail) => rail.getClientRects().length)).toBe(0);
    const layout = await page.locator("#case-view").evaluate((view) => ({
      clientWidth: view.clientWidth,
      scrollWidth: view.scrollWidth,
    }));
    expect(layout.scrollWidth).toBe(layout.clientWidth);
  });
}

// Between the 52rem hide and the 48rem block-flow revert the chassis is still a
// grid, which is where a column that outlived its rail hides best: it reserves
// a margin nothing paints in and pushes every section off the edge the hero
// already prints on. iPad portrait widths sit inside that band.
for (const width of [769, 820, 832]) {
  test(`the ${width}px band drops the rail column with the rail`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/?project=diffgazer");
    await waitForSettledCase(page);

    expect(await page.locator("[data-case-rail]")
      .evaluate((rail) => rail.getClientRects().length)).toBe(0);

    const heroLeft = await page.locator("#case-title")
      .evaluate((title) => title.getBoundingClientRect().left);
    // Every divider the file prints, not just the decisions one: sections that
    // carry a span of their own are exactly where a retired column springs back
    // a gap right of the hero, and one of them would go unread here.
    const offsets = await page.locator("#case-view [data-case-hunk]")
      .evaluateAll((hunks, left) => hunks
        .filter((hunk) => hunk.getClientRects().length > 0)
        .map((hunk) => Math.abs(hunk.getBoundingClientRect().left - left)), heroLeft);
    expect(offsets.length).toBeGreaterThan(0);
    expect(Math.max(...offsets)).toBeLessThanOrEqual(0.5);

    const layout = await page.locator("#case-view").evaluate((view) => ({
      clientWidth: view.clientWidth,
      scrollWidth: view.scrollWidth,
    }));
    expect(layout.scrollWidth).toBe(layout.clientWidth);
  });
}

// Above the 52rem hide the rail either carries the touch floor or is not there:
// a landscape phone is wide enough for the gutter but too short to hold seven
// 44px stops inside the rail's fixed box, so it stands down there rather than
// shipping 16px stops or pushing the last ones under the viewport.
test.describe("coarse pointer above the mobile hide", () => {
  test.describe("landscape phone", () => {
    test.use({ viewport: { width: 932, height: 430 }, hasTouch: true, isMobile: true });

    test("stands the rail down", async ({ page }) => {
      await page.goto("/?project=diffgazer");
      await waitForSettledCase(page);

      expect(await page.locator("[data-case-rail]")
        .evaluate((rail) => rail.getClientRects().length)).toBe(0);
    });
  });

  test.describe("tablet", () => {
    test.use({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });

    test("gives every stop the touch floor, inside the box", async ({ page }) => {
      await page.goto("/?project=diffgazer");
      await waitForSettledCase(page);

      await expect(railStops(page)).toHaveCount(7);
      const stops = await railStops(page).evaluateAll((nodes) => ({
        shortest: Math.min(...nodes.map((node) => node.getBoundingClientRect().height)),
        offscreen: nodes.filter((node) => node.getBoundingClientRect().bottom > innerHeight).length,
      }));
      expect(stops.shortest).toBeGreaterThanOrEqual(44);
      expect(stops.offscreen).toBe(0);
    });

    test("keeps the plate on the section the reader is in, not the one they tapped", async ({ page }) => {
      await page.goto("/?project=diffgazer");
      await waitForSettledCase(page);

      // A tap leaves :hover stuck on the stop it landed on for the rest of the
      // visit. Sticky hover is not an address: reading on past the tapped
      // section has to move the one lit plate along with the reader.
      await railStops(page).filter({ hasText: "demo" }).tap();
      await expectSeatedAtInset(page, "demo");
      await page.locator("#case-view").evaluate((view) => {
        view.scrollTo({ top: view.scrollHeight, behavior: "auto" });
      });

      await expect(railStops(page).and(page.locator("[aria-current]"))).toHaveText("end of file");
      await expect.poll(() => railStops(page).evaluateAll((stops) => stops
        .filter((stop) => Number(getComputedStyle(stop, "::after").opacity) > 0.9)
        .map((stop) => stop.textContent)))
        .toEqual(["end of file"]);
    });
  });
});

/**
 * The rail's height is cut from svh, so every viewport change re-cuts the box
 * and moves both its edges. Two things have to hold through that: the column
 * stays on the viewport's centre line, and its gutter above the instrument
 * stays EMPTY — a cold load kept printing a hairline the width of this column
 * up beside the eyebrow, the old top edge of a box that had already moved.
 * Read off the pixels rather than the DOM: the artifact was paint, not a node,
 * so a rule is looked for by its shape (a long horizontal run of lit pixels;
 * the ambient dust's glyphs are a few px wide and can never make one).
 *
 * The whole gutter is scanned, top of the viewport down. The docked close
 * control prints the only rules that belong in this column — its own 1px box —
 * and it is discounted by its box rather than by cropping the rows it sits on:
 * the reported artifact landed level with that control on a frame where the
 * control had not arrived yet, so a cropped band could never witness it. The
 * rail column is wider than the control, so a stale edge drawn across the same
 * rows still reads as a longer run than the box it crosses.
 */
async function railGutterRule(page: Page): Promise<number> {
  const { clip, dock } = await page.locator("[data-case-rail]").evaluate((rail) => {
    const rect = rail.getBoundingClientRect();
    const control = document.querySelector("[data-case-close]")?.getBoundingClientRect();
    return {
      clip: {
        x: Math.round(rect.left),
        y: 0,
        width: Math.round(rect.width),
        height: Math.max(1, Math.floor(rect.top)),
      },
      // Local to the clip, which starts at the top of the viewport.
      dock: control === undefined ? null : {
        left: control.left - rect.left,
        right: control.right - rect.left,
        top: control.top,
        bottom: control.bottom,
      },
    };
  });
  const { width, height, rgba } = await readScreenshotPixels(page, clip);
  const isDockEdge = (row: number, start: number, end: number): boolean => dock !== null
    && row >= dock.top - 1 && row <= dock.bottom + 1
    && start >= dock.left - 1 && end <= dock.right + 1;
  let longest = 0;
  for (let y = 0; y < height; y += 1) {
    let run = 0;
    const close = (end: number): void => {
      if (run > 0 && !isDockEdge(y, end - run, end)) longest = Math.max(longest, run);
      run = 0;
    };
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      if (Math.max(rgba[at], rgba[at + 1], rgba[at + 2]) > 12) {
        run += 1;
        continue;
      }
      close(x);
    }
    close(width);
  }
  return longest;
}

test("the rail rides the centre line and leaves its gutter clean", async ({ page }) => {
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);

  const offCentre = (): Promise<number> => page.locator("[data-case-rail]").evaluate((rail) => {
    const box = rail.getBoundingClientRect();
    return Math.abs(box.top + box.height / 2 - innerHeight / 2);
  });
  expect(await offCentre()).toBeLessThanOrEqual(1);
  expect(await railGutterRule(page)).toBeLessThan(60);

  await page.setViewportSize({ width: 1_440, height: 760 });

  await expect.poll(offCentre).toBeLessThanOrEqual(1);
  expect(await railGutterRule(page)).toBeLessThan(60);
});

test("reduced motion lands a stop within one frame", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?project=diffgazer");
  await waitForSettledCase(page);

  await railStops(page).filter({ hasText: "limits" }).click();

  // One frame, not a poll: under reduce the stop teleports, so the landing is
  // already right on the frame after the click.
  expect(await sectionInsetError(page, "limits")).toBeLessThanOrEqual(2);
});
