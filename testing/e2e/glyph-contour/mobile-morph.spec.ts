import { expect, test } from "@playwright/test";
import { freezeMotion, openGlyphContourDiagnostics } from "../helpers/glyph-contour";

// 2026-07-17 — pinned about beat, one stage / two pages (user-directed: the
// deer→organism morph is the payoff and plays on a held stage; the copy
// appears in place as two alternating pages — statement then record). The
// contract, sampled across the measured pin travel at 390x844:
//   - the pin opens copy-free (the morph beat) and the copy resolves to full
//     ink deeper in the hold; effective ink is the body gate times whichever
//     page (statement or record) is currently held;
//   - the organism's settled pose is STILL between consecutive samples —
//     including across the statePosition-1 segment boundary, where the old
//     max(stateTop) clamp reference popped the ribbon ~45px in one frame;
//   - the one sanctioned move is an ink transition (the clamp rides the copy's
//     150ms print settle to re-key onto the active page's bottom), so pairs
//     where any of the three channels changed are exempt from the stillness
//     bound.

test("holds the about morph stage still and resolves its copy in place at mobile width", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await openGlyphContourDiagnostics(page);
  await freezeMotion(page);

  const samples = await page.evaluate(async () => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Pose diagnostics are unavailable.");
    const section = document.querySelector("#about");
    const body = document.querySelector(".chapter-copy--profile");
    const statement = document.querySelector<HTMLElement>(".profile-statement");
    const record = document.querySelector<HTMLElement>(".profile-record");
    if (
      !(section instanceof HTMLElement)
      || !(body instanceof HTMLElement)
      || statement === null
      || record === null
    ) {
      throw new Error("About pin geometry is unavailable.");
    }
    // Inline opacity, "" → 1 convention: the driver writes each page's own
    // channel under the body gate (main.ts updateCopy).
    const readInk = (element: HTMLElement): number =>
      element.style.opacity === "" ? 1 : Number(element.style.opacity);
    const travel = section.offsetHeight - body.offsetHeight;
    const pinStart = scrollY + section.getBoundingClientRect().top
      - (Number.parseFloat(getComputedStyle(body).top) || 0);
    document.documentElement.style.scrollBehavior = "auto";
    const out: { sp: number; y: number; body: number; statement: number; record: number }[] = [];
    for (let step = 0; step <= 16; step += 1) {
      window.__interruptPageScroll?.();
      scrollTo(0, Math.max(0, pinStart + (travel * step) / 16));
      dispatchEvent(new Event("scroll"));
      api.freezeMotion(true);
      api.requestFrame();
      // Outlast the 150ms copy settle so every sample is a rested frame.
      await new Promise<void>((resolve) => setTimeout(resolve, 230));
      api.requestFrame();
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      const pose = api.readOrganismPose();
      out.push({
        sp: pose.statePosition,
        y: pose.y,
        body: readInk(body),
        statement: readInk(statement),
        record: readInk(record),
      });
    }
    return out;
  });

  const detail = JSON.stringify(samples);
  const effectiveInk = (sample: { body: number; statement: number; record: number }): number =>
    sample.body * Math.max(sample.statement, sample.record);
  // The pin opens as the copy-free morph stage and resolves to full ink on
  // whichever page is held.
  expect(effectiveInk(samples[0]), detail).toBeLessThan(0.05);
  expect(Math.max(...samples.map(effectiveInk)), detail).toBeGreaterThan(0.99);
  let boundaryCovered = false;
  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1];
    const current = samples[index];
    // A constant-ink stretch is one where the body gate AND both page channels
    // rest; a change in any one is the sanctioned re-key move.
    if (
      Math.abs(current.body - previous.body) > 0.01
      || Math.abs(current.statement - previous.statement) > 0.01
      || Math.abs(current.record - previous.record) > 0.01
    ) continue;
    // Copy-free morph beat exempt (2026-07-18, beat-hold dock grammar): with
    // the clamp keyed to the scroll HOLD instead of copy ink, the pose docks
    // on scroll BEFORE the statement inks — so the dock ramps (and the
    // deer→loom morph shrinks the ribbon) across this copy-dark stretch. Both
    // are intended motion while no line is on screen; the stillness contract
    // is for the INKED hold (below) and the statePosition-1 crossing, which
    // sits deep inside the inked statement page.
    if (effectiveInk(previous) < 0.05 && effectiveInk(current) < 0.05) continue;
    const delta = Math.abs(current.y - previous.y);
    expect(delta, `${index}: ${detail}`).toBeLessThan(0.2);
    if (previous.sp < 1 && current.sp >= 1) boundaryCovered = true;
  }
  // Non-vacuous: the sweep must cross the statePosition-1 boundary inside a
  // constant-ink stretch — that crossing is where the old clamp popped.
  expect(boundaryCovered, detail).toBe(true);
  await context.close();
});
