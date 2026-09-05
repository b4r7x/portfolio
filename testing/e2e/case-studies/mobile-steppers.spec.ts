import { devices, expect, test } from "@playwright/test";
import { waitForExperience } from "../helpers/experience";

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
    await expect(page.locator("#case-step-position")).toHaveText("02 / 04");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#case-step-status")).toHaveText(
      "Stage 2 of 4: Attach nearby source",
    );
    await expect(prev).toHaveAttribute("aria-disabled", "false");

    for (let stage = 3; stage <= 4; stage += 1) {
      await next.click();
      await expect(page.locator("#case-step-position")).toHaveText(`0${stage} / 04`);
    }
    await expect(next).toHaveAttribute("aria-disabled", "true");
    // Clamped, no wrap — dispatch directly: a click() would wait forever for
    // the aria-disabled arrow to become actionable.
    await next.dispatchEvent("click");
    await expect(page.locator("#case-step-position")).toHaveText("04 / 04");
    // Active tab auto-scrolled into view (smooth — poll), clear of the
    // 2.25rem edge-fade masks (which only exist away from the hard ends).
    await expect.poll(() => tabs.nth(3).evaluate((tab) => {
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
    // The switch is ink alone (2026-08-17, the wipe became a fade): sampled
    // right off the dispatch — inside the 300ms fade — the panel may carry
    // neither a clip nor a transform, the two mechanisms every travelling
    // reveal here ever rode. Post-fade both stay `none`, so the sample cannot
    // race the clock; pre-fix the --print-y clip made it an inset either way.
    await next.click();
    expect(await page.locator("#case-registry-fields").evaluate((panel) => {
      const style = getComputedStyle(panel);
      return `${style.clipPath} ${style.transform}`;
    })).toBe("none none");
    await expect(page.locator("#case-registry-position")).toHaveText("02 / 31");
    for (let entry = 3; entry <= 7; entry += 1) {
      await next.click();
      await expect(page.locator("#case-registry-position")).toHaveText(
        `${String(entry).padStart(2, "0")} / 31`,
      );
    }
    const chips = page.locator("#case-registry-list [data-registry-row]");
    await expect(chips.nth(6)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#case-registry-name")).toHaveText("react-design-patterns");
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

  test("selecting a chip by touch never scrambles the label under the finger", async ({ page }) => {
    await page.goto("/?project=agent-skills");
    await waitForExperience(page);
    const chip = page.locator("#case-registry-list [data-registry-row]").nth(2);
    // Sampling is armed by the touch itself and outlives it: the label settles
    // back on its resting text ~220ms after a scramble starts, so any read
    // taken once the gesture has returned finds a clean chip either way.
    await chip.evaluate((row) => {
      const label = row.querySelector(".case-view__registry-loc");
      const resting = label?.textContent ?? "";
      row.dataset.drift = "";
      row.addEventListener("pointerenter", () => {
        const started = performance.now();
        row.dataset.sampling = "true";
        const sample = (): void => {
          const text = label?.textContent ?? "";
          if (text !== resting && row.dataset.drift === "") row.dataset.drift = text;
          if (performance.now() - started < 600) requestAnimationFrame(sample);
          else row.dataset.sampling = "false";
        };
        requestAnimationFrame(sample);
      });
    });

    await chip.tap();
    await expect(chip).toHaveAttribute("aria-selected", "true");
    await expect(chip).toHaveAttribute("data-sampling", "false");
    await expect(chip).toHaveAttribute("data-drift", "");
  });

  test("reduced motion first frame is stable", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?project=diffgazer");
    await waitForExperience(page);

    const readRegistry = () => page.evaluate(() => ({
      name: document.getElementById("case-registry-name")?.textContent ?? "",
      locus: document.getElementById("case-registry-locus")?.textContent ?? "",
      fields: document.getElementById("case-registry-fields")?.textContent ?? "",
    }));

    await page.locator("#case-registry-list [data-registry-row]").nth(1).click();
    const registryEarly = await readRegistry();
    await expect.poll(readRegistry, { timeout: 500 }).toEqual(registryEarly);
    expect(registryEarly.name).toBe("Guardian");

    await page.goto("/?project=splitbrief");
    await waitForExperience(page);
    const readStep = () => page.evaluate(() => ({
      title: document.getElementById("case-step-title")?.textContent ?? "",
      position: document.getElementById("case-step-position")?.textContent ?? "",
    }));
    await page.getByRole("tab").nth(1).click();
    const stepEarly = await readStep();
    await expect.poll(readStep, { timeout: 500 }).toEqual(stepEarly);
    expect(stepEarly.title).toBe("Compile Task Briefs");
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
    for (let stage = 2; stage <= 3; stage += 1) {
      await next.click();
      await expect(page.locator("#case-step-position")).toHaveText(`0${stage} / 04`);
    }
    await expect.poll(() => page.locator("#case-steps [role='tab']").nth(2).evaluate(async (tab) => {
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
