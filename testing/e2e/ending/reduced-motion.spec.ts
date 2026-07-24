import { expect, test } from "@playwright/test";
import { scrollToEnd } from "./scroll-helpers";

// 2026-07-14 finale rewrite: the footer's ASCII "Patch Current" canvas and the
// contact DOM glyph field/basin are gone. The ending now lives on the fixed
// WebGL canvas — reaching the document bottom re-assembles the deer, waits for a
// beat, then automatically applies the deer -> wolf patch. Leaving the bottom
// interrupts the morph and returns it to the deer. These specs pin the
// DOM-observable half of that contract; the canvas morph itself is covered by
// the WebGL suites.

test("reduced motion renders the real static ending outcome", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1_440, height: 900 });
  await page.route("**/assets/three-core-*.js", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-experience-ready", "fallback");

  await scrollToEnd(page);
  await expect(page.locator(".site-footer")).toHaveAttribute("data-revealed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-ending-visible", "true");
  await expect(page.locator("html")).not.toHaveAttribute("data-ending-state", "wolf");

  // Fallback + reduced motion signs off from footer scroll progress only — no
  // synthetic ending-progress producer.
  await expect(page.locator("html")).toHaveAttribute("data-ending-applied", "true");
  await expect(page.locator("[data-footer-status]")).toHaveText("patch applied cleanly");
  await expect(page.locator(".site-footer__identity")).toHaveAttribute("data-signed", "true");
  await expect(page.locator(".site-footer__identity span:last-child"))
    .toHaveText("b4r7x / bartek wojtczak / łódź, pl / 2026");
  expect(await page.locator(".site-footer__identity span:last-child")
    .evaluate((element) => {
      const style = getComputedStyle(element, "::after");
      return { opacity: style.opacity, animationName: style.animationName };
    })).toEqual({ opacity: "0", animationName: "none" });
});
