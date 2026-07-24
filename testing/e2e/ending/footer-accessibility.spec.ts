import { expect, test, type Page } from "@playwright/test";
import { waitForExperience } from "../helpers/experience";
import { scrollToEnd } from "./scroll-helpers";

async function expectAccessibleFooter(
  page: Page,
  viewport: { width: number; height: number },
): Promise<void> {
  await page.setViewportSize(viewport);
  await page.goto("/");
  await waitForExperience(page);
  await scrollToEnd(page);

  const footer = page.locator(".site-footer");
  await expect(footer).toHaveAttribute("data-revealed", "true");

  // Reserved reveal space equals real footer height: the footer's top edge is
  // on screen and actually hit-testable above the ending canvas.
  expect(await page.evaluate(() => {
    const footerElement = document.querySelector(".site-footer");
    if (footerElement === null) return "missing";
    const bounds = footerElement.getBoundingClientRect();
    if (bounds.top < -1) return "clipped-above";
    const probe = document.elementFromPoint(innerWidth / 2, bounds.top + 2);
    return probe?.closest(".site-footer") === footerElement ? "footer" : (probe?.tagName ?? "none");
  })).toBe("footer");

  // The GitHub link is visible and the topmost element at its own centre, so
  // the ending compositing never parks anything clickable on top of it.
  const github = page.locator('.site-footer a[href*="github.com"]');
  await expect(github).toBeVisible();
  expect(await github.evaluate((link) => {
    const bounds = link.getBoundingClientRect();
    const target = document.elementFromPoint(
      bounds.left + bounds.width / 2,
      bounds.top + bounds.height / 2,
    );
    return target?.closest("a") === link;
  })).toBe(true);

  // Email / GitHub / Back-to-top stay labelled and keyboard reachable once the
  // footer is revealed (not inert).
  const links = [
    { locator: page.locator('.site-footer a[href^="mailto:"]'), name: "Email" },
    { locator: github, name: "GitHub" },
    { locator: page.locator('.site-footer a[href="#top"]'), name: "Back to top" },
  ];
  for (const link of links) {
    await expect(link.locator).toHaveAccessibleName(link.name);
    await link.locator.focus();
    await expect(link.locator).toBeFocused();
  }
  await expect(page.locator(".site-footer__identity span")).toContainText([
    "--",
    "b4r7x / bartek wojtczak / łódź, pl / 2026",
  ]);
}

for (const [viewportName, viewport] of [
  ["desktop", { width: 1_440, height: 900 }],
  ["mobile", { width: 390, height: 844 }],
] as const) {
  test(`footer is never clipped and links work on ${viewportName}`, async ({ page }) => {
    await expectAccessibleFooter(page, viewport);
  });
}
