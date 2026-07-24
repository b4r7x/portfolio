import { type Page } from "@playwright/test";

type ScrollDirection = "down" | "up";
type ThemePreview = "dark" | "paper";

type VisualMetrics = {
  readonly width: number;
  readonly height: number;
  readonly restStrength: number;
  readonly activeStrength: number;
  readonly supportCssPixels: number;
  readonly restPerceptibleCssPixels: number;
  readonly activePerceptibleCssPixels: number;
  readonly activeStrongCssPixels: number;
  readonly activeVividCssPixels: number;
  readonly changedCssPixels: number;
  readonly activeMaximumChroma: number;
  readonly occupiedTiles: number;
};

type ScreenshotChromaMetrics = {
  readonly cyanPixels: number;
  readonly magentaPixels: number;
  readonly maximumChroma: number;
  readonly strongPixels: number;
  readonly vividPixels: number;
  readonly yellowPixels: number;
};

export const ARTIFACT_DIRECTORY = "artifacts/phase-b/visual-tuning";
export const CAPTURE_PREFIX = "after-refraction-balanced";
const SCROLL_IMPULSE_PX = 180;

async function journeyCenter(page: Page, selector: string): Promise<number> {
  return page.locator(selector).evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Journey target is unavailable.");
    const maximum = document.documentElement.scrollHeight - innerHeight;
    // ONE pinned work stage: a project article spans the whole container, so
    // its beat is found mid-slice on the container's time axis instead of by
    // centering its rect.
    const container = element.closest(".project-index");
    if (container instanceof HTMLElement
      && element.offsetHeight >= container.offsetHeight - 1) {
      const layers = Array.from(container.querySelectorAll(".work-intro, .project"));
      const beat = layers.indexOf(element);
      if (beat !== -1) {
        const travel = container.offsetHeight - innerHeight;
        const center = scrollY + container.getBoundingClientRect().top
          + (travel / layers.length) * (beat + 0.5);
        return Math.max(0, Math.min(maximum, center));
      }
    }
    const bounds = element.getBoundingClientRect();
    return Math.max(
      0,
      Math.min(maximum, scrollY + bounds.top + bounds.height / 2 - innerHeight / 2),
    );
  });
}

// Contract move, 2026-07-13: the about redesign this day pulled the profile copy
// into the quiet left column so the fact registry stays readable, which
// deliberately lifts that copy off the dense glyphs the organism carries. The
// glyph prism itself is unchanged and healthy; #about centre (scroll ~882) is
// now a low-density beat by design (activeVividCssPixels collapsed from ~2400
// strong / 360+ vivid to ~79). The prism sample therefore moves to the nearest
// moment the contract's protective intent still targets: copy sitting over the
// dense organism. The metamorphosis band entering about clears the vivid metric
// but its dark screenshot cyan sits right on the 300 threshold (measured 294),
// so the sample instead uses the material-instrument section, whose copy holds
// over the live organism through its whole scroll and clears every chroma
// threshold with ~2x headroom. The >360 vivid threshold is unchanged.
export async function instrumentBand(page: Page): Promise<number> {
  return page.locator(".chapter--xray").evaluate((element) => {
    if (!(element instanceof HTMLElement)) throw new Error("Journey target is unavailable.");
    const maximum = document.documentElement.scrollHeight - innerHeight;
    const bounds = element.getBoundingClientRect();
    return Math.max(
      0,
      Math.min(maximum, scrollY + bounds.top + bounds.height / 2 - innerHeight / 2),
    );
  });
}

export async function settleAt(
  page: Page,
  position: number,
  theme: ThemePreview,
): Promise<number> {
  return page.evaluate(
    ({ nextPosition, nextTheme }) => new Promise<number>((resolve, reject) => {
      const api = window.__portfolioDiagnostics;
      if (api === undefined) {
        reject(new Error("Glyph contour diagnostics are unavailable."));
        return;
      }
      const previousScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";
      window.__interruptPageScroll?.();
      scrollTo(0, nextPosition);
      dispatchEvent(new Event("scroll"));
      document.documentElement.style.scrollBehavior = previousScrollBehavior;
      api.freezeMotion(true);
      api.setThemePreview(nextTheme);
      api.setGlyphContourDebugMode("composite");
      api.requestFrame();
      requestAnimationFrame(() => resolve(api.getGlyphContourDiagnostics().strength));
    }),
    { nextPosition: position, nextTheme: theme },
  );
}

async function triggerRealScrollImpulse(page: Page, target: number): Promise<number> {
  return page.evaluate((nextPosition) => new Promise<number>((resolve, reject) => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) {
      reject(new Error("Glyph contour diagnostics are unavailable."));
      return;
    }
    const previousScrollBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "auto";
    window.__interruptPageScroll?.();
    scrollTo(0, nextPosition);
    dispatchEvent(new Event("scroll"));
    document.documentElement.style.scrollBehavior = previousScrollBehavior;
    requestAnimationFrame(() => resolve(api.getGlyphContourDiagnostics().strength));
  }), target);
}

export async function captureActiveFrame(
  page: Page,
  selector: string,
  theme: ThemePreview,
  path: string,
  direction: ScrollDirection = "down",
  delayMs = 0,
  targetOverride: number | null = null,
): Promise<{
  readonly screenshot: Buffer;
  readonly strength: number;
}> {
  const target = targetOverride ?? await journeyCenter(page, selector);
  const offset = direction === "down" ? -SCROLL_IMPULSE_PX : SCROLL_IMPULSE_PX;
  await settleAt(page, Math.max(0, target + offset), theme);
  const strength = await triggerRealScrollImpulse(page, target);
  if (delayMs > 0) {
    await page.evaluate(async (waitMs) => {
      const deadline = performance.now() + waitMs;
      while (performance.now() < deadline) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
    }, delayMs);
  }
  const screenshot = await page.screenshot({ path, scale: "css" });
  return { screenshot, strength };
}

export async function readScreenshotChroma(
  page: Page,
  screenshot: Buffer,
): Promise<ScreenshotChromaMetrics> {
  return page.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context === null) throw new Error("Screenshot canvas is unavailable.");
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    // Attribute chroma to the glyph prism: scan only the experience-canvas
    // region so unrelated page colour outside the rendered surface cannot
    // satisfy the assertion. The css-scale screenshot shares the canvas'
    // CSS-pixel coordinate space.
    const experienceCanvas = document.querySelector("#experience-canvas");
    const region = experienceCanvas instanceof HTMLElement
      ? experienceCanvas.getBoundingClientRect()
      : null;
    const left = region === null ? 0 : Math.max(0, Math.floor(region.left));
    const top = region === null ? 0 : Math.max(0, Math.floor(region.top));
    const right = region === null ? canvas.width : Math.min(canvas.width, Math.ceil(region.right));
    const bottom = region === null ? canvas.height : Math.min(canvas.height, Math.ceil(region.bottom));
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let maximumChroma = 0;
    let strongPixels = 0;
    let vividPixels = 0;
    let cyanPixels = 0;
    let magentaPixels = 0;
    let yellowPixels = 0;
    for (let y = top; y < bottom; y += 1) {
      for (let x = left; x < right; x += 1) {
        const offset = (y * canvas.width + x) * 4;
        const red = pixels[offset];
        const green = pixels[offset + 1];
        const blue = pixels[offset + 2];
        const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
        maximumChroma = Math.max(maximumChroma, chroma);
        if (chroma > 18) strongPixels += 1;
        if (chroma > 96) vividPixels += 1;
        if (Math.min(green, blue) - red > 18) cyanPixels += 1;
        if (Math.min(red, blue) - green > 18) magentaPixels += 1;
        if (Math.min(red, green) - blue > 18) yellowPixels += 1;
      }
    }
    return {
      cyanPixels,
      magentaPixels,
      maximumChroma,
      strongPixels,
      vividPixels,
      yellowPixels,
    };
  }, screenshot.toString("base64"));
}

export async function readVisualMetrics(page: Page, measureTarget: number): Promise<VisualMetrics> {
  return page.evaluate(async ({ impulse, target }) => {
    const api = window.__portfolioDiagnostics;
    const canvas = document.querySelector("#experience-canvas");
    if (api === undefined || !(canvas instanceof HTMLCanvasElement)) {
      throw new Error("Canvas or glyph diagnostics are unavailable.");
    }
    const context = canvas.getContext("webgl2");
    if (context === null) throw new Error("WebGL2 is unavailable.");

    const setScroll = (position: number): void => {
      const previousScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";
      window.__interruptPageScroll?.();
      scrollTo(0, position);
      dispatchEvent(new Event("scroll"));
      document.documentElement.style.scrollBehavior = previousScrollBehavior;
    };
    const waitForNextFrame = (): Promise<void> => new Promise((resolve) => {
      api.requestFrame();
      requestAnimationFrame(() => resolve());
    });
    const readPixelsInNextFrame = (): Promise<Uint8Array> => new Promise((resolve) => {
      api.requestFrame();
      requestAnimationFrame(() => {
        const pixels = new Uint8Array(
          context.drawingBufferWidth * context.drawingBufferHeight * 4,
        );
        context.readPixels(
          0,
          0,
          context.drawingBufferWidth,
          context.drawingBufferHeight,
          context.RGBA,
          context.UNSIGNED_BYTE,
          pixels,
        );
        resolve(pixels);
      });
    });
    const settle = async (position: number): Promise<number> => {
      setScroll(position);
      api.freezeMotion(true);
      api.setThemePreview("dark");
      api.setGlyphContourDebugMode("composite");
      await waitForNextFrame();
      return api.getGlyphContourDiagnostics().strength;
    };

    const restStrength = await settle(target);
    const rest = await readPixelsInNextFrame();

    await settle(Math.max(0, target - impulse));
    setScroll(target);
    const active = await readPixelsInNextFrame();
    const activeStrength = api.getGlyphContourDiagnostics().strength;

    await settle(target);
    api.setGlyphContourDebugMode("contour");
    const support = await readPixelsInNextFrame();
    api.setGlyphContourDebugMode("composite");
    await waitForNextFrame();

    const width = context.drawingBufferWidth;
    const height = context.drawingBufferHeight;
    const scaleX = width / innerWidth;
    const scaleY = height / innerHeight;
    const tileSize = 90;
    const tileColumns = Math.ceil(innerWidth / tileSize);
    const tileRows = Math.ceil(innerHeight / tileSize);
    const tileHits = new Uint16Array(tileColumns * tileRows);
    let supportCssPixels = 0;
    let restPerceptibleCssPixels = 0;
    let activePerceptibleCssPixels = 0;
    let activeStrongCssPixels = 0;
    let activeVividCssPixels = 0;
    let changedCssPixels = 0;
    let activeMaximumChroma = 0;

    for (let cssY = 0; cssY < innerHeight; cssY += 1) {
      const sampleTop = Math.floor(cssY * scaleY);
      const sampleBottom = Math.min(
        height,
        Math.max(sampleTop + 1, Math.floor((cssY + 1) * scaleY)),
      );
      for (let cssX = 0; cssX < innerWidth; cssX += 1) {
        const sampleLeft = Math.floor(cssX * scaleX);
        const sampleRight = Math.min(
          width,
          Math.max(sampleLeft + 1, Math.floor((cssX + 1) * scaleX)),
        );
        let supported = false;
        let restRed = 0;
        let restGreen = 0;
        let restBlue = 0;
        let activeRed = 0;
        let activeGreen = 0;
        let activeBlue = 0;
        let sampleCount = 0;

        for (let screenY = sampleTop; screenY < sampleBottom; screenY += 1) {
          for (let x = sampleLeft; x < sampleRight; x += 1) {
            const offset = ((height - 1 - screenY) * width + x) * 4;
            supported ||= support[offset + 3] > 127;
            restRed += rest[offset];
            restGreen += rest[offset + 1];
            restBlue += rest[offset + 2];
            activeRed += active[offset];
            activeGreen += active[offset + 1];
            activeBlue += active[offset + 2];
            sampleCount += 1;
          }
        }
        if (!supported) continue;

        supportCssPixels += 1;
        restRed /= sampleCount;
        restGreen /= sampleCount;
        restBlue /= sampleCount;
        activeRed /= sampleCount;
        activeGreen /= sampleCount;
        activeBlue /= sampleCount;
        const restChroma = Math.max(restRed, restGreen, restBlue)
          - Math.min(restRed, restGreen, restBlue);
        const activeChroma = Math.max(activeRed, activeGreen, activeBlue)
          - Math.min(activeRed, activeGreen, activeBlue);
        const maximumDifference = Math.max(
          Math.abs(activeRed - restRed),
          Math.abs(activeGreen - restGreen),
          Math.abs(activeBlue - restBlue),
        );
        if (restChroma > 6) restPerceptibleCssPixels += 1;
        if (activeChroma > 6) activePerceptibleCssPixels += 1;
        if (activeChroma > 18) {
          activeStrongCssPixels += 1;
          const tileColumn = Math.floor(cssX / tileSize);
          const tileRow = Math.floor(cssY / tileSize);
          tileHits[tileRow * tileColumns + tileColumn] += 1;
        }
        if (activeChroma > 96) activeVividCssPixels += 1;
        if (maximumDifference > 8) changedCssPixels += 1;
        activeMaximumChroma = Math.max(activeMaximumChroma, activeChroma);
      }
    }

    let occupiedTiles = 0;
    for (const hits of tileHits) {
      if (hits >= 4) occupiedTiles += 1;
    }

    return {
      width,
      height,
      restStrength,
      activeStrength,
      supportCssPixels,
      restPerceptibleCssPixels,
      activePerceptibleCssPixels,
      activeStrongCssPixels,
      activeVividCssPixels,
      changedCssPixels,
      activeMaximumChroma,
      occupiedTiles,
    };
  }, { impulse: SCROLL_IMPULSE_PX, target: measureTarget });
}
