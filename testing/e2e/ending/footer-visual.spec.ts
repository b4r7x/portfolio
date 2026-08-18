import { expect, test, type Page } from "@playwright/test";
import { waitForExperience } from "../helpers/experience";
import { luminanceAt, readScreenshotPixels } from "../helpers/screenshot";
import { scrollToEnd } from "./scroll-helpers";

type Rect = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

const EMAIL_ROW = '.site-footer a[href^="mailto:"]';

/** Viewport rect of the first match, rounded out by `pad` on every side. */
async function boundsOf(page: Page, selector: string, pad = 0): Promise<Rect> {
  return page.locator(selector).evaluate((element, padding) => {
    const bounds = element.getBoundingClientRect();
    return {
      x: Math.round(bounds.x) - padding,
      y: Math.round(bounds.y) - padding,
      width: Math.round(bounds.width) + padding * 2,
      height: Math.round(bounds.height) + padding * 2,
    };
  }, pad);
}

/** Share of a viewport rect that reads as paper and as ink in the composed frame. */
async function readSurface(page: Page, rect: Rect): Promise<{ paper: number; ink: number }> {
  const { rgba } = await readScreenshotPixels(page, rect);
  let paper = 0;
  let ink = 0;
  for (let offset = 0; offset < rgba.length; offset += 4) {
    const luminance = luminanceAt(rgba, offset);
    if (luminance >= 245) paper += 1;
    else if (luminance <= 40) ink += 1;
  }
  const total = rgba.length / 4;
  return { paper: paper / total, ink: ink / total };
}

test("revealed footer keeps the ending canvas visible behind its text", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);

  // 2026-07-16 gate defect: the old synchronous read raced the reveal
  // pipeline's republish after the synthetic scroll (flaky under load).
  // Polled now; the protective intent is unchanged — once revealed, the
  // footer surface stays transparent so the ending canvas shows through.
  await expect.poll(() => page.locator(".site-footer").evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    revealed: element.getAttribute("data-revealed"),
  }))).toEqual({ background: "rgba(0, 0, 0, 0)", revealed: "true" });
});
test("ending status paints both visible labels", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);

  await expect(page.locator("html")).toHaveAttribute("data-ending-state", "wolf", {
    timeout: 7_000,
  });
  await expect(page.locator("html")).toHaveAttribute("data-ending-applied", "true", {
    timeout: 5_000,
  });
  await expect.poll(() => page.locator(".ending-diff__status > span:first-child")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBe(0);
  await expect.poll(() => page.locator(".ending-diff__status > span:last-child")
    .evaluate((element) => Number(getComputedStyle(element).opacity))).toBe(1);
  await expect(page.locator(".ending-diff__status > span:last-child"))
    .toHaveText("patch applied cleanly");
});
test("a pointed footer row reads as ink on paper over the wolf's field", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);

  const row = await boundsOf(page, EMAIL_ROW);
  await page.mouse.move(row.x + row.width / 2, row.y + row.height / 2);

  // The wolf's glyphs are drawn on the canvas the footer is composited against,
  // and under the footer's difference blend a plate they cross inverts to mid
  // grey while the black label standing on it prints the glyph itself — the
  // destination reads as noise. Pointed at, the row is a solid slab whatever the
  // field is doing underneath.
  //
  // The floor is read off the ROW box rather than the label's own frame, and it
  // is pinned between the two states rather than at a comfortable distance from
  // both: measured 2026-08-17 at this viewport the row holds 0.9639 paper with
  // the blend standing down and never rose above 0.8394 across twelve frames
  // with it forced back on, while the label frame stays past 0.68 either way and
  // so cannot fail. The wipe takes --motion-structural, so the surface is polled
  // until the plate has arrived — and the box is re-read each pass, because the
  // reveal ladder still holds the rows 1.1rem low when the pointer arrives and a
  // rect taken before it lands clips stage into the sample.
  const rowPaper = async (): Promise<number> =>
    (await readSurface(page, await boundsOf(page, EMAIL_ROW))).paper;

  await expect.poll(rowPaper).toBeGreaterThan(0.93);

  // Then read across the animal's drift: the guarantee is every frame the row is
  // pointed at, not the one frame where the animal happens to be elsewhere.
  const drift: number[] = [];
  for (let pass = 0; pass < 8; pass += 1) drift.push(await rowPaper());
  expect(Math.min(...drift)).toBeGreaterThan(0.93);

  // The type is cut out of the slab rather than painted away with it.
  const label = await boundsOf(page, `${EMAIL_ROW} > span:first-child`, 3);
  expect((await readSurface(page, label)).ink).toBeGreaterThan(0.02);

  // What buys the frames above: the blend belongs to the footer BOX (the box is
  // a stacking context at any z-index because it is fixed, so no descendant can
  // leave the group), and it stands down for the pointed row. Named here only as
  // the mechanism the pixels are already holding to account.
  await expect(page.locator(".site-footer")).toHaveCSS("mix-blend-mode", "normal");

  // Bounded to the plate: the colophon keeps inverting over the field the moment
  // the row is released, so the ending's ink stays live everywhere the plate is
  // not.
  await page.mouse.move(4, 4);
  await expect(page.locator(".site-footer")).toHaveCSS("mix-blend-mode", "difference");
});
