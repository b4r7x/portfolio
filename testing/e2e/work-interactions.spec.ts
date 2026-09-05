import { expect, test } from "@playwright/test";
import {
  centerProjectBeat,
  pinScrollY,
  readBeatLanding,
  settleIntroForRootScroll,
  waitForExperience,
  waitForJourneyCopyLatched,
  waitForProjectCopyVisible,
} from "./helpers/experience";

async function prepareRootScroll(page: import("@playwright/test").Page): Promise<void> {
  await waitForExperience(page);
  await settleIntroForRootScroll(page);
}

/** Land mid-slice on beat 0 of the work stage, where the directory is inked. */
async function landOnWorkIntro(page: import("@playwright/test").Page): Promise<void> {
  await pinScrollY(page, await readBeatLanding(page, null, 0.5));
  await waitForJourneyCopyLatched(page);
}

test("primary directory click lands on its beat", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await prepareRootScroll(page);
  const landing = await readBeatLanding(page, "agent-skills");
  await page.locator('[data-directory-project="agent-skills"]').click();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { timeout: 8_000 })
    .toBeGreaterThanOrEqual(landing - 4);
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { timeout: 8_000 })
    .toBeLessThanOrEqual(landing + 4);
  await waitForProjectCopyVisible(page, "agent-skills");
});

test("a directory click records shareable, restorable history", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await prepareRootScroll(page);
  await page.locator('[data-directory-project="agent-skills"]').click();
  await expect.poll(() => page.evaluate(() => location.hash), { timeout: 8_000 })
    .toBe("#project-agent-skills");

  // The pushed fragment survives a reload, so copied/deep links resolve.
  await page.reload();
  await waitForExperience(page);
  expect(await page.evaluate(() => location.hash)).toBe("#project-agent-skills");

  // Back returns to the entry that preceded the selection.
  await page.goBack();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("");
});

test("a modified directory click stays native", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await prepareRootScroll(page);
  await pinScrollY(page, 0);
  const scrollBefore = await page.evaluate(() => Math.round(scrollY));
  const notPrevented = await page.evaluate(() => {
    const row = document.querySelector<HTMLAnchorElement>('[data-directory-project="agent-skills"]');
    if (row === null) throw new Error("Directory row is unavailable.");
    return row.dispatchEvent(new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      metaKey: true,
    }));
  });
  // Native new-tab activation: no in-page scroll and no pushed fragment.
  expect(notPrevented).toBe(true);
  await page.evaluate(() => new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(await page.evaluate(() => Math.round(scrollY))).toBe(scrollBefore);
  expect(await page.evaluate(() => location.hash)).toBe("");
});

test("keyboard directory focus is visible", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await prepareRootScroll(page);
  const row = page.locator('[data-directory-project="nuke-skills"]');
  const rowTarget = await row.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const maximum = document.documentElement.scrollHeight - innerHeight;
    return Math.round(Math.max(
      0,
      Math.min(maximum, scrollY + bounds.top + bounds.height / 2 - innerHeight / 2),
    ));
  });
  await pinScrollY(page, rowTarget);
  await row.focus();
  await expect.poll(() => row.evaluate((el) => el.classList.contains("is-active"))).toBe(true);
  await expect(page.locator("#work-directory")).toHaveAttribute("data-active", "true");
  await expect(page.locator("[data-work-caption]")).not.toHaveText("");
});

test("focus rebases to its work beat", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await prepareRootScroll(page);
  await pinScrollY(page, 0);
  const landing = await readBeatLanding(page, "splitbrief");
  await page.locator('[data-case-trigger="splitbrief"]').focus();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { timeout: 8_000 })
    .toBeGreaterThanOrEqual(landing - 6);
  await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { timeout: 8_000 })
    .toBeLessThanOrEqual(landing + 6);
});

test("the work directory reads as a four-column index", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await prepareRootScroll(page);
  await landOnWorkIntro(page);

  const rows = page.locator("[data-directory-project]");
  await expect(rows).toHaveCount(5);

  // The mono columns arrive through the entrance decode (directory.ts
  // enterAt), so right after landing a status can still be mid-scramble.
  // The retrying assertion IS the reveal contract — the columns settle on
  // their resting text — and it gates the one-shot geometry snapshot below.
  await expect(rows.locator(".work-directory__status")).toHaveText([
    "2026 / released, maintained",
    "ongoing / work in progress",
    "2026 / open source",
    "2026 / open source",
    "2026 / open source, v0.1",
  ]);

  const composition = await page.evaluate(() => {
    // A 0x0 inline-block's baseline is its bottom margin edge, so the probe's
    // rect bottom reads the baseline of the line box it is dropped into.
    const baselineOf = (element: Element): number => {
      const probe = document.createElement("span");
      probe.style.cssText = "display:inline-block;width:0;height:0";
      element.append(probe);
      const bottom = probe.getBoundingClientRect().bottom;
      probe.remove();
      return bottom;
    };
    return Array.from(
      document.querySelectorAll("[data-directory-project]"),
      (row) => {
        const name = row.querySelector(".work-directory__name");
        const status = row.querySelector(".work-directory__status");
        const leader = row.querySelector(".work-directory__leader");
        if (name === null || status === null || leader === null) {
          throw new Error("Row is missing a column");
        }
        return {
          columns: ["index", "name", "leader", "status"].map(
            (part) => row.querySelectorAll(`.work-directory__${part}`).length,
          ),
          leaderWidth: leader.getBoundingClientRect().width,
          baselineGap: Math.abs(baselineOf(name) - baselineOf(status)),
        };
      },
    );
  });

  expect(composition.map((row) => row.columns)).toEqual([
    [1, 1, 1, 1],
    [1, 1, 1, 1],
    [1, 1, 1, 1],
    [1, 1, 1, 1],
    [1, 1, 1, 1],
  ]);
  // The dotted rail is the column that absorbs the row's slack; a zero-width
  // leader means something else in the row took the slack instead.
  for (const row of composition) expect(row.leaderWidth).toBeGreaterThan(0);
  for (const row of composition) expect(row.baselineGap).toBeLessThanOrEqual(1);

  expect(await page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth === root.clientWidth;
  })).toBe(true);
});

test("every directory row keeps a leader at the narrow desktop widths", async ({ page }) => {
  await page.goto("/");
  await prepareRootScroll(page);

  // Just above the mobile breakpoint the list is only 256px wide and the
  // longest status cannot share a line with its name; it takes the next line
  // rather than costing that row its leader.
  for (const width of [833, 900, 1_024]) {
    await page.setViewportSize({ width, height: 900 });
    await landOnWorkIntro(page);
    const rows = await page.evaluate(() => Array.from(
      document.querySelectorAll("[data-directory-project]"),
      (row) => {
        const status = row.querySelector(".work-directory__status");
        const leader = row.querySelector(".work-directory__leader");
        if (status === null || leader === null) throw new Error("Row is missing a column");
        return {
          leaderWidth: leader.getBoundingClientRect().width,
          statusHeight: status.getBoundingClientRect().height,
          statusLine: Number.parseFloat(getComputedStyle(status).lineHeight),
          overflow: row.scrollWidth - row.clientWidth,
        };
      },
    ));
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      expect(row.leaderWidth, `leader at ${width}px`).toBeGreaterThanOrEqual(8);
      expect(row.statusHeight, `status lines at ${width}px`).toBeLessThan(row.statusLine * 1.5);
      expect(row.overflow, `row overflow at ${width}px`).toBe(0);
    }
    expect(await page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth === root.clientWidth;
    }), `page overflow at ${width}px`).toBe(true);
  }
});

test("hovering a row measures the shared plate onto it", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await prepareRootScroll(page);
  await landOnWorkIntro(page);

  const row = page.locator('[data-directory-project="agent-skills"]');
  const label = await row.getAttribute("aria-label");
  await row.hover();

  // The name scrambles for its own 360ms while the row's accessible name — the
  // thing a screen reader announces — holds still.
  const scrambled = await page.evaluate(() => new Promise<boolean>((resolve) => {
    const name = document.querySelector('[data-directory-project="agent-skills"] .work-directory__name');
    const started = performance.now();
    const sample = (): void => {
      if (name?.textContent !== "agent-skills") resolve(true);
      else if (performance.now() - started >= 400) resolve(false);
      else requestAnimationFrame(sample);
    };
    sample();
  }));
  expect(scrambled).toBe(true);
  expect(await row.getAttribute("aria-label")).toBe(label);

  await expect.poll(() => page.evaluate(() => {
    const directory = document.getElementById("work-directory");
    const hot = document.querySelector<HTMLElement>('[data-directory-project="agent-skills"]');
    if (directory === null || hot === null) throw new Error("Missing directory row");
    const styles = getComputedStyle(directory);
    const read = (name: string): number => Number.parseFloat(styles.getPropertyValue(name));
    return Math.abs(read("--active-h") - hot.offsetHeight)
      + Math.abs(read("--active-y") - hot.offsetTop) <= 2;
  })).toBe(true);
  await expect.poll(() => page.locator(".work-directory__bar").evaluate((bar) =>
    getComputedStyle(bar).opacity)).toBe("1");
});

test("the hover plate keeps ink polarity after a mobile-to-desktop resize", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await prepareRootScroll(page);
  await page.setViewportSize({ width: 1_440, height: 900 });
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "true");
  await landOnWorkIntro(page);

  await page.locator('[data-directory-project="diffgazer"]').hover();
  await expect.poll(() => page.locator(".work-directory__bar").evaluate((bar) =>
    getComputedStyle(bar).opacity)).toBe("1");

  // Plate polarity is a pure function of the copy-blend seam (2026-08-18,
  // journey/work.css): under mix-blend-mode difference the #fff source pair
  // renders as the ink slab over the paper beat, and without the blend — a
  // mobile load whose Troika copy never armed stays unblended after the
  // crossing — the plate must paint the live page ink itself. A literal white
  // plate on the paper work beat is the regression this pins.
  const polarity = await page.evaluate(() => {
    const copy = document.querySelector(".work-intro__copy");
    const bar = document.querySelector(".work-directory__bar");
    const name = document.querySelector(".work-directory a.is-active .work-directory__name");
    if (copy === null || bar === null || name === null) throw new Error("Missing hot plate parts");
    // Resolves the page tokens through a probe so both sides compare in the
    // serializer's normalized rgb() form.
    const resolve = (token: string): string => {
      const probe = document.createElement("span");
      probe.style.color = `var(${token})`;
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    };
    return {
      blended: getComputedStyle(copy).mixBlendMode === "difference",
      plate: getComputedStyle(bar).backgroundColor,
      type: getComputedStyle(name).color,
      pageInk: resolve("--page-fg"),
      pageGround: resolve("--page-bg"),
    };
  });
  expect(polarity.plate).toBe(polarity.blended ? "rgb(255, 255, 255)" : polarity.pageInk);
  expect(polarity.type).toBe(polarity.blended ? "rgb(0, 0, 0)" : polarity.pageGround);
});

test("mobile rows clear the touch floor and leave the machine its seat", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await prepareRootScroll(page);
  await landOnWorkIntro(page);

  const rows = page.locator("[data-directory-project]");
  await expect(rows).toHaveCount(5);
  for (const row of await rows.all()) {
    const box = await row.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }

  // The organism seats itself below the directory's bottom edge, so the whole
  // stack has to stay in the upper two thirds of the viewport.
  expect(await page.locator("#work-directory").evaluate((directory) =>
    directory.getBoundingClientRect().bottom / innerHeight)).toBeLessThanOrEqual(0.66);

  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth === root.clientWidth;
    })).toBe(true);
  }
});

test("desktop retarget keeps selected copy visible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await prepareRootScroll(page);
  await centerProjectBeat(page, "diffgazer");
  await waitForProjectCopyVisible(page, "diffgazer");
  await page.setViewportSize({ width: 1_440, height: 900 });
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "true");
  await centerProjectBeat(page, "diffgazer");
  await waitForJourneyCopyLatched(page);
  await waitForProjectCopyVisible(page, "diffgazer");
  const titleTop = await page.locator('[data-project="diffgazer"] h3').evaluate((title) =>
    title.getBoundingClientRect().top,
  );
  const headerBottom = await page.locator(".site-header").evaluate((header) =>
    header.getBoundingClientRect().bottom,
  );
  expect(titleTop).toBeGreaterThan(headerBottom);
});
