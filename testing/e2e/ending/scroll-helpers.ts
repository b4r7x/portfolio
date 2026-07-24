import type { Page } from "@playwright/test";
import { pinScrollY, settleIntroForRootScroll } from "../helpers/experience";

export async function scrollToFraction(page: Page, ratio: number): Promise<number> {
  await settleIntroForRootScroll(page);
  const target = await page.evaluate((fraction) => Math.round(
    (document.documentElement.scrollHeight - innerHeight) * fraction,
  ), ratio);
  await pinScrollY(page, target);
  return target;
}

export async function scrollToEnd(page: Page): Promise<number> {
  return scrollToFraction(page, 1);
}

export function endingDiffOpacity(page: Page): Promise<number> {
  return page
    .locator("[data-ending-diff]")
    .evaluate((element) => Number(getComputedStyle(element).opacity));
}
