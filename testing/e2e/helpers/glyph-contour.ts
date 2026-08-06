import type { Page } from "@playwright/test";
import { pinScrollY, settleIntroForRootScroll, waitForExperience } from "./experience";

export async function openGlyphContourDiagnostics(page: Page): Promise<void> {
  await page.goto("/?diagnostics=glyph-contour");
  await waitForExperience(page);
}

export async function requestDiagnosticFrame(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) {
      reject(new Error("Glyph contour diagnostics are unavailable."));
      return;
    }
    api.requestFrame();
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
}

export async function freezeMotion(page: Page): Promise<void> {
  await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    api.freezeMotion(true);
  });
  await requestDiagnosticFrame(page);
}

export async function scrollJourneyTo(page: Page, selector: string): Promise<void> {
  await settleIntroForRootScroll(page);
  const target = await page.locator(selector).evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Journey target is unavailable.");
    const maximum = document.documentElement.scrollHeight - innerHeight;
    let center: number | null = null;
    const layer = element.closest<HTMLElement>(".work-intro, .project") ?? element;
    const container = layer.closest(".project-index");
    if (container instanceof HTMLElement
      && layer.offsetHeight >= container.offsetHeight - 1) {
      const layers = Array.from(container.querySelectorAll(".work-intro, .project"));
      const beat = layers.indexOf(layer);
      if (beat !== -1) {
        const travel = container.offsetHeight - innerHeight;
        center = scrollY + container.getBoundingClientRect().top
          + (travel / layers.length) * (beat + 0.5);
      }
    }
    if (center === null) {
      const bounds = element.getBoundingClientRect();
      center = scrollY + bounds.top + bounds.height / 2 - innerHeight / 2;
    }
    return Math.round(Math.max(0, Math.min(maximum, center)));
  });
  // Arrive one pixel short, publish, then land: `applyFramePublication` keys its
  // copy/mask cache on scrollY and camera state, never on the measured copy
  // bounds. An instant jump can therefore publish the mask against the pre-pin
  // layout and then stay latched on it, because every later frame sees the same
  // key. Landing from a different scrollY forces exactly one more mask render,
  // by then against settled bounds — the same unlatch a real wheel gesture gives.
  const approach = Math.max(0, target - 1);
  if (approach !== target) {
    await pinScrollY(page, approach);
    await requestDiagnosticFrame(page);
  }
  await pinScrollY(page, target);
  await requestDiagnosticFrame(page);
}
