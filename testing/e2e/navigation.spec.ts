import { expect, test, type Page } from "@playwright/test";

async function visit(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("progressbar", { name: "Loading" })).toBeHidden({ timeout: 30_000 });
  return {
    toggle: page.getByRole("button", { name: /^Index\b/i }),
    index: page.getByRole("navigation", { name: "Index" }),
    reader: page.getByRole("dialog"),
    selected: page.getByRole("main").locator('a[aria-current="true"]'),
  };
}

test("the trip from home to Work draws both passages and progressively reveals the summary", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { selected } = await visit(page, "/");
  const main = page.getByRole("main");
  const summary = main.locator("[data-summary]");
  await main.locator('a[href="#work"]').click();

  const motion = await summary.evaluate(async panel => {
    const sample = new OffscreenCanvas(96, 64).getContext("2d", { willReadFrequently: true })!;
    sample.globalCompositeOperation = "copy";
    function drawn(selector: string) {
      const layer = document.querySelector<HTMLCanvasElement>(selector);
      if (!layer || !layer.checkVisibility({ opacityProperty: true })) return false;
      sample.drawImage(layer, 0, 0, 96, 64);
      return sample.getImageData(0, 0, 96, 64).data.some((value, i) => i % 4 === 3 && value > 0);
    }

    // Hit testing follows the clip edge. Sample the text itself, excluding empty column space.
    function revealed(element: Element) {
      const range = document.createRange();
      range.selectNodeContents(element);
      const { x, y, width, height } = range.getClientRects()[0];
      return [0.1, 0.5, 0.9].filter(at => document.elementFromPoint(x + width * at, y + height / 2) === element).length;
    }

    const heading = panel.querySelector("h1")!;
    const body = panel.querySelector("p.lead")!;
    let outgoing = false, incoming = false;
    const frames = [];
    do {
      outgoing ||= drawn("#page canvas.departing");
      incoming ||= drawn("#page canvas.leaf-cipher");
      frames.push({ heading: revealed(heading), body: revealed(body) });
      await new Promise(requestAnimationFrame);
    } while (document.querySelector("#page canvas.departing, #page canvas.leaf-cipher"));
    return { outgoing, incoming, frames, final: { heading: revealed(heading), body: revealed(body) } };
  });
  expect(motion.outgoing).toBe(true);
  expect(motion.incoming).toBe(true);
  for (const field of ["heading", "body"] as const) {
    expect(motion.frames[0][field]).toBe(0);
    expect(motion.frames.some(frame => frame[field] > 0 && frame[field] < 3)).toBe(true);
    expect(motion.final[field]).toBe(3);
  }
  await expect(summary).toHaveCSS("opacity", "1");
  for (const text of [summary.getByRole("heading"), summary.locator("p.lead")]) {
    await expect(text).toBeVisible();
    await expect(text).toHaveCSS("clip-path", "none");
    await expect(text).toHaveCSS("opacity", "1");
  }
  await expect(main.locator(".departing, .leaf-cipher, [data-turning]")).toHaveCount(0);
  await expect(page).toHaveURL("/#work");
  await expect(selected).toBeVisible();
});

test("Work arrows move keyboard focus and Enter opens the selected project in both directions", async ({ page }) => {
  const { reader, selected } = await visit(page, "/?project=diffgazer");
  await expect(reader).toBeFocused();
  for (const [arrow, destination] of [
    ["ArrowRight", "/?project=specdivide"],
    ["ArrowLeft", "/?project=diffgazer"],
  ]) {
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL("/#work");
    await expect(selected).toBeFocused();
    await page.keyboard.press(arrow);
    await expect(selected).toHaveAttribute("href", destination);
    await expect(selected).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(destination);
    await expect(reader).toBeFocused();
  }
});

test("Index opens Work and browser history restores the selected project and its focus", async ({ page }) => {
  const { toggle, index, reader, selected } = await visit(page, "/");
  await toggle.click();
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(index.locator('a[href="/"]')).toBeFocused();
  await index.locator('a[href="#work"]').click();
  await expect(page).toHaveURL("/#work");
  await expect(selected).toHaveAttribute("href", "/?project=diffgazer");

  await page.keyboard.press("ArrowRight");
  await expect(selected).toHaveAttribute("href", "/?project=specdivide");
  await selected.click();
  await expect(page).toHaveURL("/?project=specdivide");
  await expect(reader).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL("/#work");
  await expect(selected).toHaveAttribute("href", "/?project=specdivide");
  await expect(selected).toBeFocused();
  await page.goForward();
  await expect(page).toHaveURL("/?project=specdivide");
  await expect(reader).toBeFocused();
});

test("a direct project keeps its place under Index and releases page scrolling on exit", async ({ page }) => {
  const { toggle, index, reader, selected } = await visit(page, "/?project=agent-skills");
  const pagePosition = () => page.evaluate(() => window.scrollY);
  await expect(reader).toBeFocused();
  const behind = await pagePosition();
  await toggle.click();
  const current = index.locator('a[aria-current="page"]');
  await expect(current).toHaveAttribute("href", "/?project=agent-skills");
  // Copy Link and modified clicks use the resolved URL without the router.
  const about = index.getByRole("link", { name: /about/i });
  const copied = await about.evaluate(link => (link as HTMLAnchorElement).href);
  expect(copied).toBe(new URL("/#about", page.url()).href);
  await current.hover();

  // Keep the Index open until the browser has processed the wheel input.
  const wheel = await page.evaluateHandle(() => ({
    delivered: new Promise<number>(resolve => {
      window.addEventListener("wheel", () => requestAnimationFrame(() => resolve(window.scrollY)), {
        capture: true, passive: true, once: true,
      });
    }),
  }));
  await page.mouse.wheel(0, 320);
  const underIndex = await wheel.evaluate(event => event.delivered);
  await wheel.dispose();
  expect(underIndex).toBe(behind);
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(reader).toBeVisible();
  expect(await reader.evaluate(element => element.scrollTop)).toBe(0);
  await reader.hover();
  await page.mouse.wheel(0, 320);
  await expect.poll(() => reader.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  expect(await pagePosition()).toBe(behind);

  await toggle.click();
  await index.locator('a[href="/?project=brokebot"]').click();
  await expect(page).toHaveURL("/?project=brokebot");
  await expect(reader).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/#work");
  await expect(selected).toHaveAttribute("href", "/?project=brokebot");
  const restored = await pagePosition();
  await page.mouse.wheel(0, 320);
  await expect.poll(pagePosition).toBeGreaterThan(restored);
});

test("unknown and repeated project parameters open the home page safely", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const query of ["project=unknown", "project=diffgazer&project=specdivide"]) {
    const { reader } = await visit(page, "/?" + query);
    await expect(page).toHaveURL("/");
    await expect(reader).toBeHidden();
    await expect(page.getByRole("banner").locator('a[href="/"]')).toHaveAttribute("aria-current", "true");
  }
});
