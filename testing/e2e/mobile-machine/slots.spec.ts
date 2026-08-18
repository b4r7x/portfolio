import { expect, test, type Page } from "@playwright/test";
import { readCanvasInkStats } from "./canvas-ink";
import { pinScrollY, settleIntroForRootScroll, waitForExperience } from "../helpers/experience";

// The chapter copy blocks share the one pinned stage: each body pins in place
// for its section's travel and inks only while pinned, releasing on its own
// hang line rather than riding out. The about stage holds one band across two
// swapped pages, with the organism clearance re-keying to whichever page is inked.

type CopyState = "hidden" | "visible";
type ProfilePageState = "hidden" | "statement" | "record";

async function waitForProfilePageState(page: Page, expected: ProfilePageState): Promise<void> {
  await expect.poll(() => page.evaluate((expectedPage) => {
    const statement = document.querySelector<HTMLElement>(".profile-statement");
    const record = document.querySelector<HTMLElement>(".profile-record");
    if (statement === null || record === null) throw new Error("Missing about page markup");
    const statementOpacity = Number(getComputedStyle(statement).opacity);
    const recordOpacity = Number(getComputedStyle(record).opacity);
    if (expectedPage === "hidden") return statementOpacity < 0.02 && recordOpacity < 0.02;
    const activeOpacity = expectedPage === "statement" ? statementOpacity : recordOpacity;
    const inactiveOpacity = expectedPage === "statement" ? recordOpacity : statementOpacity;
    return activeOpacity > 0.98 && inactiveOpacity < 0.02;
  }, expected), { timeout: 5_000 }).toBe(true);
}

async function probeStickyBeat(
  page: Page,
  sectionSelector: string,
  bodySelector: string,
  fraction: number,
  expectedCopy: CopyState,
  expectedProfilePage?: ProfilePageState,
): Promise<{ bodyTop: number; copyOpacity: number }> {
  await settleIntroForRootScroll(page);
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
  await pinScrollY(page, target);
  const copy = page.locator(bodySelector);
  const readOpacity = () => copy.evaluate((element) => Number(getComputedStyle(element).opacity));
  if (expectedCopy === "visible") {
    await expect.poll(readOpacity, { timeout: 5_000 }).toBeGreaterThan(0.98);
  } else {
    await expect.poll(readOpacity, { timeout: 5_000 }).toBeLessThan(0.02);
  }
  if (expectedProfilePage !== undefined) {
    await waitForProfilePageState(page, expectedProfilePage);
  }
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
    await settleIntroForRootScroll(page);
    // Engaged from the pin start (scroll 0, through the intro lock): full ink
    // across the opening runway, and the block stands exactly still between
    // samples — the old hero rode out at anchor distance while the block flowed.
    const early = await probeStickyBeat(page, "#top", ".chapter-copy--hero", 0.35, "visible");
    const mid = await probeStickyBeat(page, "#top", ".chapter-copy--hero", 0.7, "visible");
    expect(early.copyOpacity).toBeGreaterThan(0.9);
    expect(mid.copyOpacity).toBeGreaterThan(0.9);
    expect(Math.abs(mid.bodyTop - early.bodyTop)).toBeLessThanOrEqual(1);
    // Late in the pin: faded to dark while the block is STILL pinned — released
    // in place, never mid-ride. It holds within the ~24px journey exit nudge of
    // the pinned top, where the old anchor-distance hero flowed hundreds of px
    // up the page as it faded.
    const released = await probeStickyBeat(page, "#top", ".chapter-copy--hero", 0.95, "hidden");
    expect(released.copyOpacity).toBeLessThan(0.1);
    expect(released.bodyTop).toBeGreaterThan(-30);
    expect(released.bodyTop).toBeLessThan(2);
    // At the pin's end the copy has fully released, yet the page ground is still
    // black: the flip to paper lands well past here, so no white source ink
    // survives to collide with the new ground.
    await probeStickyBeat(page, "#top", ".chapter-copy--hero", 1, "hidden");
    const ground = await page.evaluate(() =>
      getComputedStyle(document.body).backgroundColor);
    expect(ground).toBe("rgb(0, 0, 0)");
  });

  test("the instrument copy inks only while pinned", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    await settleIntroForRootScroll(page);
    // Approaching the pin, still riding: dark. (The old anchor window had
    // this at full ink hundreds of px before the dock.)
    const approaching = await probeStickyBeat(
      page, ".chapter--xray", ".chapter-copy--instrument", -0.08, "hidden",
    );
    expect(approaching.copyOpacity).toBeLessThan(0.1);
    // Docked: full ink, and the block stands exactly still between samples.
    const early = await probeStickyBeat(
      page, ".chapter--xray", ".chapter-copy--instrument", 0.35, "visible",
    );
    const late = await probeStickyBeat(
      page, ".chapter--xray", ".chapter-copy--instrument", 0.75, "visible",
    );
    expect(early.copyOpacity).toBeGreaterThan(0.9);
    expect(late.copyOpacity).toBeGreaterThan(0.9);
    expect(Math.abs(late.bodyTop - early.bodyTop)).toBeLessThanOrEqual(1);
    // The 9svh anchor leaves the fold to the machine band.
    expect(Math.abs(early.bodyTop - 844 * 0.09)).toBeLessThan(2);
    // Past the pin: released while it was still stationary, riding out dark.
    const released = await probeStickyBeat(
      page, ".chapter--xray", ".chapter-copy--instrument", 1.04, "hidden",
    );
    expect(released.copyOpacity).toBeLessThan(0.1);
  });

  test("holds the about stage through the morph then both inked pages", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    await settleIntroForRootScroll(page);
    // Probe 1 — copy-free morph beat: the deer→organism handoff plays on-screen
    // before either page inks.
    const morph = await probeStickyBeat(
      page, "#about", ".chapter-copy--profile", 0.15, "hidden", "hidden",
    );
    expect(morph.copyOpacity).toBeLessThan(0.05);
    const morphStats = await readCanvasInkStats(page, "ink");
    expect(morphStats.litCount).toBeGreaterThan(500);
    expect(morphStats.topCss).toBeLessThan(844);
    expect(morphStats.centroidYCss).toBeLessThan(800);
    // Probe 2 — statement page held: the statement inks, the record stays dark,
    // and the ribbon ducks below the statement's OWN bottom rule (the clearance
    // re-keys to the active page — a dynamic band floor, not the old sliver).
    const statement = await probeStickyBeat(
      page, "#about", ".chapter-copy--profile", 0.55, "visible", "statement",
    );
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
    const record = await probeStickyBeat(
      page, "#about", ".chapter-copy--profile", 0.86, "visible", "record",
    );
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

  test("the material previews keep the touch floor and still leave the fold", async ({ page }) => {
    await page.goto("/");
    await waitForExperience(page);
    await settleIntroForRootScroll(page);
    const docked = await probeStickyBeat(
      page, ".chapter--xray", ".chapter-copy--instrument", 0.35, "visible",
    );
    expect(docked.copyOpacity).toBeGreaterThan(0.9);

    const previews = page.locator(".material-switcher button");
    await expect(previews).toHaveCount(4);
    for (const preview of await previews.all()) {
      const box = await preview.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    // The floor is not paid out of the machine's seat: the instrument copy
    // still closes inside the upper two thirds, the same fraction the work
    // directory's own touch floor answers to.
    expect(await page.locator(".chapter-copy--instrument")
      .evaluate((body) => body.getBoundingClientRect().bottom / innerHeight))
      .toBeLessThanOrEqual(0.66);
  });
});
