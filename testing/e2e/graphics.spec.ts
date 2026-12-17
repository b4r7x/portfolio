import { expect, test, type Page } from "@playwright/test";

async function openHome(page: Page) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true", { timeout: 15_000 });
  await expect(page.locator("#cover")).toBeHidden();
  await expect(page.locator("#page h1")).toBeVisible();
}

async function navigate(page: Page) {
  await page.locator("#menu").click();
  await page.locator('#index a[href="/?project=specdivide"]').click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL("/?project=specdivide");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page).toHaveURL("/#work");
}

// Sample the scene before compositing discards the WebGL drawing buffer.
// The low-resolution copy excludes the header, navigation and DOM text.
async function hasInk(page: Page, region: "scene" | "edges" = "scene") {
  return page.locator("#etch").evaluate(async (canvas: HTMLCanvasElement, region) => {
    await new Promise(requestAnimationFrame);
    if (canvas.getContext("webgl2")?.isContextLost()) return false;
    if (region === "edges" && Math.abs(canvas.width / canvas.height - innerWidth / innerHeight) > 0.01) return false;
    const sample = new OffscreenCanvas(96, 64).getContext("2d")!;
    sample.drawImage(canvas, 0, 0, 96, 64);
    if (region === "edges") {
      // Check both ends of the home shoreline. A few stray stars can
      // be visible even when the landscape stops short of an edge.
      return [0, 91].every(x => {
        const strip = sample.getImageData(x, 15, 5, 16).data;
        let visible = 0;
        for (let i = 3; i < strip.length; i += 4) if (strip[i] > 16) visible++;
        return visible >= 4;
      });
    }
    const pixels = sample.getImageData(0, 0, 96, 64).data;
    return pixels.some((channel, i) => i % 4 === 3 && channel > 0);
  }, region);
}

async function expectHomeFillsWidth(page: Page) {
  const original = page.viewportSize();
  for (const viewport of [{ width: 430, height: 434 }, { width: 768, height: 1024 }]) {
    await page.setViewportSize(viewport);
    await expect.poll(() => hasInk(page, "edges"), { message: `Shoreline at ${viewport.width} × ${viewport.height}` }).toBe(true);
  }
  if (original) await page.setViewportSize(original);
}

test("a stalled frame at 100% still shows the completed meter and the animated reveal", async ({ page }) => {
  type Sample = { meter: number; alpha: number };
  type ObservedWindow = Window & { stopCoverProbe?: () => Sample[] };
  await page.addInitScript(() => {
    const samples: Sample[] = [];
    const host = window as ObservedWindow;
    const frame = window.requestAnimationFrame;
    const now = performance.now;
    let pending = 0;
    let offset = 0;

    function visible(element: Element) {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && box.left >= 0 && box.right <= innerWidth &&
        box.top >= 0 && box.bottom <= innerHeight &&
        element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    }

    const observer = new MutationObserver(() => {
      const cover = document.querySelector<HTMLElement>('#cover[aria-valuenow="100"]');
      if (!cover) return;
      observer.disconnect();

      const meter = cover.querySelector("div")!;
      const digits = meter.firstElementChild!;
      const canvas = cover.querySelector("canvas")!;
      const corner = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
      corner.globalCompositeOperation = "copy";
      pending = requestAnimationFrame(function sample() {
        if (!cover.isConnected) return;
        const complete = Number(digits.textContent) === 100 && visible(digits);
        const opacity = complete ? Number(getComputedStyle(meter).opacity) : 0;
        corner.drawImage(canvas, 0, 0);
        const alpha = visible(canvas) ? corner.getImageData(0, 0, 1, 1).data[3] : 0;
        samples.push({ meter: opacity, alpha });
        // Simulate a single long frame immediately after the first 100% sample.
        if (samples.length === 1) offset = 1_000;
        pending = requestAnimationFrame(sample);
      });
    });
    observer.observe(document, { subtree: true, attributeFilter: ["aria-valuenow"] });
    window.requestAnimationFrame = callback => frame.call(window, time => callback(time + offset));
    performance.now = () => now.call(performance) + offset;
    host.stopCoverProbe = () => {
      observer.disconnect();
      cancelAnimationFrame(pending);
      offset = 0;
      window.requestAnimationFrame = frame;
      performance.now = now;
      delete host.stopCoverProbe;
      return samples;
    };
  });

  let samples: Sample[];
  try {
    await openHome(page);
  } finally {
    samples = await page.evaluate(() => (window as ObservedWindow).stopCoverProbe?.() ?? []);
  }
  expect(samples.filter(s => s.meter === 1).length).toBeGreaterThan(1);
  expect(samples.some(s => s.meter > 0 && s.meter < 1)).toBe(true);
  const fading = samples.filter(s => s.alpha > 0 && s.alpha < 255);
  expect(new Set(fading.map(s => s.alpha)).size).toBeGreaterThan(1);
  await expect.poll(() => hasInk(page)).toBe(true);
});

test("the scene redraws the current route after a real WebGL context loss", async ({ page }) => {
  await openHome(page);
  const canvas = page.locator("#etch");
  await expect(canvas).toBeVisible();
  await expect.poll(() => hasInk(page)).toBe(true);
  await expectHomeFillsWidth(page);
  const extension = await canvas.evaluateHandle(async (element: HTMLCanvasElement) => {
    const loss = element.getContext("webgl2")?.getExtension("WEBGL_lose_context");
    if (!loss) throw new Error("This test requires WebGL2 and WEBGL_lose_context");
    const lost = new Promise<Event>(resolve => element.addEventListener("webglcontextlost", resolve, { once: true }));
    loss.loseContext();
    if (!(await lost).defaultPrevented) throw new Error("The renderer did not request restoration");
    return loss;
  });
  try {
    await navigate(page);
    await extension.evaluate(loss => loss.restoreContext());
    await expect.poll(() => hasInk(page), { timeout: 15_000 }).toBe(true);
    await expect(canvas).toBeVisible();
    await expect(page).toHaveURL("/#work");
  } finally {
    await extension.dispose();
  }
});

test("Canvas 2D shows scenery and keeps navigation available without WebGL2", async ({ page }) => {
  await page.addInitScript(() => {
    const canvas = HTMLCanvasElement.prototype;
    canvas.getContext = new Proxy(canvas.getContext, {
      apply(get, element: HTMLCanvasElement, args) {
        if (element.id === "etch" && args[0] === "webgl2") return null;
        return Reflect.apply(get, element, args);
      },
    });
  });
  await openHome(page);
  await expect(page.locator("#etch")).toBeVisible();
  await expect.poll(() => hasInk(page)).toBe(true);
  await expectHomeFillsWidth(page);
  await navigate(page);
});

test("a shader link failure releases the loader and leaves the portfolio usable", async ({ page }) => {
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const original = gl.shaderSource;
    gl.shaderSource = function (shader, source) {
      const scene = this.canvas instanceof HTMLCanvasElement && this.canvas.id === "etch";
      original.call(this, shader, scene ? "#version 300 es\n#error test" : source);
    };
  });
  await openHome(page);
  await expect(page.locator("#etch")).toBeHidden();
  await navigate(page);
});
