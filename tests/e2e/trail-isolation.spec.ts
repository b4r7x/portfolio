import { expect, test, type Page } from "@playwright/test";

declare global {
  interface Window {
    __portfolioDiagnostics?: {
      freezeMotion(value: boolean): void;
      setGlyphContourDebugMode(mode: "composite" | "bypass" | "mask" | "contour"): void;
      getGlyphContourDiagnostics(): { readonly strength: number };
      requestFrame(): void;
    };
  }
}

type ChromaStats = {
  readonly coloredPixels: number;
  readonly maximumChroma: number;
};

type ResolvedChromaStats = {
  readonly perceptiblePixels: number;
  readonly strongPixels: number;
  readonly maximumChroma: number;
  readonly occupiedTiles: number;
};

type RgbaContractStats = {
  readonly overflowPixels: number;
  readonly maximumOverflow: number;
};

type MonochromeStats = {
  readonly alphaMass: number;
  readonly luminanceMass: number;
  readonly coveredPixels: number;
};

type SpatialRedistributionStats = {
  readonly relativeMovedMass: number;
  readonly changedBins: number;
  readonly gainedBins: number;
  readonly lostBins: number;
};

type GeometryBounds = {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
};

type CanvasPixelMask = {
  readonly width: number;
  readonly height: number;
  readonly positions: readonly number[];
};

type CanvasAnalysis = {
  readonly wholeChroma: ChromaStats;
  readonly geometryChroma: ChromaStats;
  readonly geometryResolvedChroma: ResolvedChromaStats;
  readonly geometryMonochrome: MonochromeStats;
  readonly rgbaContract: RgbaContractStats;
  readonly geometryOpaquePixels: number;
  readonly textCoreChroma: ChromaStats;
  readonly textCorePixels: number;
  readonly geometryBounds: GeometryBounds;
  readonly geometryAlphaBins: readonly number[];
};

async function waitForExperience(page: Page, glyphDiagnostics = false): Promise<void> {
  await page.goto(glyphDiagnostics ? "/?diagnostics=glyph-contour" : "/");
  await expect.poll(
    () => page.locator("html").getAttribute("data-experience-ready"),
    { timeout: 15_000 },
  ).toBe("true");
  await page.waitForTimeout(2_700);
}

async function readGlyphContourSupportMask(page: Page): Promise<CanvasPixelMask> {
  return page.evaluate(() => new Promise<CanvasPixelMask>((resolve, reject) => {
    const api = window.__portfolioDiagnostics;
    const canvas = document.querySelector("#experience-canvas");
    if (api === undefined || !(canvas instanceof HTMLCanvasElement)) {
      reject(new Error("Glyph contour diagnostics or canvas are unavailable."));
      return;
    }
    const context = canvas.getContext("webgl2");
    if (context === null) {
      reject(new Error("WebGL2 is unavailable."));
      return;
    }
    api.setGlyphContourDebugMode("contour");
    api.requestFrame();
    requestAnimationFrame(() => {
      const width = context.drawingBufferWidth;
      const height = context.drawingBufferHeight;
      const pixels = new Uint8Array(width * height * 4);
      context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels);
      const positions: number[] = [];
      for (let screenY = 0; screenY < height; screenY += 1) {
        for (let x = 0; x < width; x += 1) {
          const offset = ((height - 1 - screenY) * width + x) * 4;
          if (pixels[offset + 3] > 127) positions.push(screenY * width + x);
        }
      }
      api.setGlyphContourDebugMode("composite");
      api.requestFrame();
      resolve({ width, height, positions });
    });
  }));
}

async function readChromaOutsideMask(page: Page, mask: CanvasPixelMask): Promise<ChromaStats> {
  return page.evaluate(
    ({ width: expectedWidth, height: expectedHeight, positions }) => (
      new Promise<ChromaStats>((resolve, reject) => {
        dispatchEvent(new Event("scroll"));
        requestAnimationFrame(() => {
          const canvas = document.querySelector("#experience-canvas");
          if (!(canvas instanceof HTMLCanvasElement)) {
            reject(new Error("The experience canvas is missing."));
            return;
          }
          const context = canvas.getContext("webgl2");
          if (context === null) {
            reject(new Error("WebGL2 is unavailable."));
            return;
          }
          const width = context.drawingBufferWidth;
          const height = context.drawingBufferHeight;
          if (width !== expectedWidth || height !== expectedHeight) {
            reject(new Error("The canvas changed size while excluding contour support."));
            return;
          }
          const excluded = new Set(positions);
          const pixels = new Uint8Array(width * height * 4);
          context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels);
          let coloredPixels = 0;
          let maximumChroma = 0;
          for (let screenY = 0; screenY < height; screenY += 1) {
            for (let x = 0; x < width; x += 1) {
              if (excluded.has(screenY * width + x)) continue;
              const offset = ((height - 1 - screenY) * width + x) * 4;
              if (pixels[offset + 3] <= 8) continue;
              const chroma = Math.max(
                pixels[offset],
                pixels[offset + 1],
                pixels[offset + 2],
              ) - Math.min(
                pixels[offset],
                pixels[offset + 1],
                pixels[offset + 2],
              );
              if (chroma > 3) coloredPixels += 1;
              maximumChroma = Math.max(maximumChroma, chroma);
            }
          }
          resolve({ coloredPixels, maximumChroma });
        });
      })
    ),
    mask,
  );
}

async function movePointerAcrossGeometry(page: Page, steps = 30): Promise<void> {
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error("The viewport is unavailable.");
  for (let index = 0; index <= steps; index += 1) {
    const progress = index / steps;
    await page.mouse.move(
      viewport.width * (0.28 + progress * 0.45),
      viewport.height * (0.2 + progress * 0.29)
        + Math.sin(progress * Math.PI * 2) * viewport.height * 0.04,
    );
    await page.waitForTimeout(16);
  }
}

async function refreshCanvas(page: Page): Promise<void> {
  await page.evaluate(() => dispatchEvent(new Event("scroll")));
  await page.waitForTimeout(32);
}

async function readCanvasAnalysis(page: Page): Promise<CanvasAnalysis> {
  return page.evaluate(() => new Promise<CanvasAnalysis>((resolveAnalysis, reject) => {
    dispatchEvent(new Event("scroll"));
    requestAnimationFrame(() => {
      const canvas = document.querySelector("#experience-canvas");
      const title = document.querySelector("[data-journey-copy] h1");
      if (!(canvas instanceof HTMLCanvasElement) || !(title instanceof HTMLElement)) {
        reject(new Error("The experience canvas or title is missing."));
        return;
      }
      const context = canvas.getContext("webgl2");
      if (context === null) {
        reject(new Error("WebGL2 is unavailable."));
        return;
      }

      const width = context.drawingBufferWidth;
      const height = context.drawingBufferHeight;
      const scaleX = width / innerWidth;
      const scaleY = height / innerHeight;
      const geometryColumnStart = Math.min(520, innerWidth * 0.52) * scaleX;
      const geometryTopSlice = Math.min(620, innerHeight * 0.69) * scaleY;
      const deerLeft = Math.min(300, innerWidth);
      const deerRight = Math.min(1_200, innerWidth);
      const deerTop = Math.min(70, innerHeight);
      const deerBottom = innerHeight;
      const titleBounds = title.getBoundingClientRect();
      const analysisColumns = 72;
      const analysisRows = 45;
      const pixels = new Uint8Array(width * height * 4);
      context.readPixels(
        0,
        0,
        width,
        height,
        context.RGBA,
        context.UNSIGNED_BYTE,
        pixels,
      );

      let wholeColoredPixels = 0;
      let wholeMaximumChroma = 0;
      let geometryColoredPixels = 0;
      let geometryMaximumChroma = 0;
      let geometryAlphaMass = 0;
      let geometryLuminanceMass = 0;
      let geometryCoveredPixels = 0;
      let geometryOpaquePixels = 0;
      let textCoreColoredPixels = 0;
      let textCoreMaximumChroma = 0;
      let textCorePixels = 0;
      let rgbaOverflowPixels = 0;
      let maximumRgbaOverflow = 0;
      let left = width;
      let right = -1;
      let top = height;
      let bottom = -1;
      const geometryAlphaBins = new Array<number>(
        analysisColumns * analysisRows,
      ).fill(0);

      for (let screenY = 0; screenY < height; screenY += 1) {
        for (let x = 0; x < width; x += 1) {
          const offset = ((height - 1 - screenY) * width + x) * 4;
          const red = pixels[offset];
          const green = pixels[offset + 1];
          const blue = pixels[offset + 2];
          const alpha = pixels[offset + 3];
          const inDeerRegion = x >= deerLeft * scaleX
            && x < deerRight * scaleX
            && screenY >= deerTop * scaleY
            && screenY < deerBottom * scaleY;
          if (inDeerRegion) {
            const rgbaOverflow = Math.max(red, green, blue) - alpha;
            if (rgbaOverflow > 0) rgbaOverflowPixels += 1;
            maximumRgbaOverflow = Math.max(maximumRgbaOverflow, rgbaOverflow);
          }
          const inGeometrySample = x > geometryColumnStart || screenY < geometryTopSlice;
          if (inGeometrySample) {
            const column = Math.min(
              analysisColumns - 1,
              Math.floor((x / width) * analysisColumns),
            );
            const row = Math.min(
              analysisRows - 1,
              Math.floor((screenY / height) * analysisRows),
            );
            geometryAlphaBins[row * analysisColumns + column] += alpha;
          }
          if (alpha <= 8) continue;

          const maximum = Math.max(red, green, blue);
          const minimum = Math.min(red, green, blue);
          const chroma = maximum - minimum;
          if (chroma > 3) wholeColoredPixels += 1;
          wholeMaximumChroma = Math.max(wholeMaximumChroma, chroma);

          const inGeometryColumn = x > geometryColumnStart;
          if (inGeometryColumn) {
            geometryOpaquePixels += 1;
            if (chroma > 3) geometryColoredPixels += 1;
            geometryMaximumChroma = Math.max(geometryMaximumChroma, chroma);
            top = Math.min(top, screenY);
            bottom = Math.max(bottom, screenY);
          }
          if (screenY < geometryTopSlice) {
            left = Math.min(left, x);
            right = Math.max(right, x);
          }

          const inTitle = x >= titleBounds.left * scaleX
            && x <= titleBounds.right * scaleX
            && screenY >= titleBounds.top * scaleY
            && screenY <= titleBounds.bottom * scaleY;
          if (inTitle && minimum > 180) {
            textCorePixels += 1;
            if (chroma > 3) textCoreColoredPixels += 1;
            textCoreMaximumChroma = Math.max(textCoreMaximumChroma, chroma);
          }
        }
      }

      if (right < left || bottom < top) {
        reject(new Error("Could not measure the geometry bounds."));
        return;
      }

      const tileSize = 90;
      const tileColumns = Math.ceil((deerRight - deerLeft) / tileSize);
      const tileRows = Math.ceil((deerBottom - deerTop) / tileSize);
      const tileHits = new Uint16Array(tileColumns * tileRows);
      let resolvedPerceptiblePixels = 0;
      let resolvedStrongPixels = 0;
      let resolvedMaximumChroma = 0;

      for (let cssY = deerTop; cssY < deerBottom; cssY += 1) {
        const sampleTop = Math.floor(cssY * scaleY);
        const sampleBottom = Math.min(
          height,
          Math.max(sampleTop + 1, Math.floor((cssY + 1) * scaleY)),
        );
        for (let cssX = deerLeft; cssX < deerRight; cssX += 1) {
          const sampleLeft = Math.floor(cssX * scaleX);
          const sampleRight = Math.min(
            width,
            Math.max(sampleLeft + 1, Math.floor((cssX + 1) * scaleX)),
          );
          let red = 0;
          let green = 0;
          let blue = 0;
          let alpha = 0;
          let sampleCount = 0;

          for (let screenY = sampleTop; screenY < sampleBottom; screenY += 1) {
            for (let x = sampleLeft; x < sampleRight; x += 1) {
              const offset = ((height - 1 - screenY) * width + x) * 4;
              const sampleAlpha = pixels[offset + 3];
              red += pixels[offset] * sampleAlpha / 255;
              green += pixels[offset + 1] * sampleAlpha / 255;
              blue += pixels[offset + 2] * sampleAlpha / 255;
              alpha += sampleAlpha;
              sampleCount += 1;
            }
          }

          const averageAlpha = alpha / sampleCount;
          const compositeRed = red / sampleCount;
          const compositeGreen = green / sampleCount;
          const compositeBlue = blue / sampleCount;
          geometryAlphaMass += averageAlpha;
          geometryLuminanceMass += compositeRed * 0.2126
            + compositeGreen * 0.7152
            + compositeBlue * 0.0722;
          if (averageAlpha <= 8) continue;

          geometryCoveredPixels += 1;
          const chroma = Math.max(
            compositeRed,
            compositeGreen,
            compositeBlue,
          ) - Math.min(
            compositeRed,
            compositeGreen,
            compositeBlue,
          );
          resolvedMaximumChroma = Math.max(resolvedMaximumChroma, chroma);
          if (chroma <= 4) continue;

          resolvedPerceptiblePixels += 1;
          if (chroma > 12) resolvedStrongPixels += 1;
          const tileColumn = Math.floor((cssX - deerLeft) / tileSize);
          const tileRow = Math.floor((cssY - deerTop) / tileSize);
          tileHits[tileRow * tileColumns + tileColumn] += 1;
        }
      }

      let occupiedTiles = 0;
      for (const hits of tileHits) {
        if (hits >= 6) occupiedTiles += 1;
      }

      resolveAnalysis({
        wholeChroma: {
          coloredPixels: wholeColoredPixels,
          maximumChroma: wholeMaximumChroma,
        },
        geometryChroma: {
          coloredPixels: geometryColoredPixels,
          maximumChroma: geometryMaximumChroma,
        },
        geometryResolvedChroma: {
          perceptiblePixels: resolvedPerceptiblePixels,
          strongPixels: resolvedStrongPixels,
          maximumChroma: resolvedMaximumChroma,
          occupiedTiles,
        },
        geometryMonochrome: {
          alphaMass: geometryAlphaMass,
          luminanceMass: geometryLuminanceMass,
          coveredPixels: geometryCoveredPixels,
        },
        rgbaContract: {
          overflowPixels: rgbaOverflowPixels,
          maximumOverflow: maximumRgbaOverflow,
        },
        geometryOpaquePixels,
        textCoreChroma: {
          coloredPixels: textCoreColoredPixels,
          maximumChroma: textCoreMaximumChroma,
        },
        textCorePixels,
        geometryBounds: {
          left,
          right,
          top,
          bottom,
          width: right - left + 1,
          height: bottom - top + 1,
        },
        geometryAlphaBins,
      });
    });
  }));
}

async function readTitleCoreMask(page: Page): Promise<CanvasPixelMask> {
  return page.evaluate(() => new Promise<CanvasPixelMask>((resolveMask, rejectMask) => {
    dispatchEvent(new Event("scroll"));
    requestAnimationFrame(() => {
      try {
        const canvas = document.querySelector("#experience-canvas");
        const title = document.querySelector("[data-journey-copy] h1");
        if (!(canvas instanceof HTMLCanvasElement) || !(title instanceof HTMLElement)) {
          throw new Error("The experience canvas or title is missing.");
        }
        const context = canvas.getContext("webgl2");
        if (context === null) throw new Error("WebGL2 is unavailable.");

        const width = context.drawingBufferWidth;
        const height = context.drawingBufferHeight;
        const scaleX = width / innerWidth;
        const scaleY = height / innerHeight;
        const bounds = title.getBoundingClientRect();
        const pixels = new Uint8Array(width * height * 4);
        context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels);
        const positions: number[] = [];
        const left = Math.max(0, Math.floor(bounds.left * scaleX));
        const right = Math.min(width - 1, Math.ceil(bounds.right * scaleX));
        const top = Math.max(0, Math.floor(bounds.top * scaleY));
        const bottom = Math.min(height - 1, Math.ceil(bounds.bottom * scaleY));

        for (let screenY = top; screenY <= bottom; screenY += 1) {
          for (let x = left; x <= right; x += 1) {
            const offset = ((height - 1 - screenY) * width + x) * 4;
            const red = pixels[offset];
            const green = pixels[offset + 1];
            const blue = pixels[offset + 2];
            const alpha = pixels[offset + 3];
            if (alpha > 8 && Math.min(red, green, blue) > 220) {
              positions.push(screenY * width + x);
            }
          }
        }
        resolveMask({ width, height, positions });
      } catch (error: unknown) {
        rejectMask(error);
      }
    });
  }));
}

async function readMaskedChroma(
  page: Page,
  mask: CanvasPixelMask,
): Promise<ChromaStats> {
  return page.evaluate(
    ({ width: expectedWidth, height: expectedHeight, positions }) => (
      new Promise<ChromaStats>((resolveChroma, rejectChroma) => {
        dispatchEvent(new Event("scroll"));
        requestAnimationFrame(() => {
          try {
            const canvas = document.querySelector("#experience-canvas");
            if (!(canvas instanceof HTMLCanvasElement)) {
              throw new Error("The experience canvas is missing.");
            }
            const context = canvas.getContext("webgl2");
            if (context === null) throw new Error("WebGL2 is unavailable.");
            const width = context.drawingBufferWidth;
            const height = context.drawingBufferHeight;
            if (width !== expectedWidth || height !== expectedHeight) {
              throw new Error("The canvas changed size while measuring copy chroma.");
            }

            const pixels = new Uint8Array(width * height * 4);
            context.readPixels(0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels);
            let coloredPixels = 0;
            let maximumChroma = 0;
            for (const position of positions) {
              const x = position % width;
              const screenY = Math.floor(position / width);
              const offset = ((height - 1 - screenY) * width + x) * 4;
              const chroma = Math.max(
                pixels[offset],
                pixels[offset + 1],
                pixels[offset + 2],
              ) - Math.min(
                pixels[offset],
                pixels[offset + 1],
                pixels[offset + 2],
              );
              if (chroma > 3) coloredPixels += 1;
              maximumChroma = Math.max(maximumChroma, chroma);
            }
            resolveChroma({ coloredPixels, maximumChroma });
          } catch (error: unknown) {
            rejectChroma(error);
          }
        });
      })
    ),
    mask,
  );
}

function spatialRedistribution(
  resting: readonly number[],
  active: readonly number[],
): SpatialRedistributionStats {
  expect(active).toHaveLength(resting.length);
  let restingTotal = 0;
  let absoluteDifference = 0;
  let changedBins = 0;
  let gainedBins = 0;
  let lostBins = 0;
  for (let index = 0; index < resting.length; index += 1) {
    const restingValue = resting[index] ?? 0;
    const activeValue = active[index] ?? 0;
    const difference = activeValue - restingValue;
    restingTotal += restingValue;
    absoluteDifference += Math.abs(difference);
    const meaningfulDifference = Math.max(
      1_024,
      Math.max(restingValue, activeValue) * 0.08,
    );
    if (Math.abs(difference) <= meaningfulDifference) continue;
    changedBins += 1;
    if (difference > 0) gainedBins += 1;
    else lostBins += 1;
  }
  return {
    relativeMovedMass: absoluteDifference / Math.max(1, restingTotal),
    changedBins,
    gainedBins,
    lostBins,
  };
}

function relativeDifference(resting: number, active: number): number {
  return Math.abs(active - resting) / Math.max(1, resting);
}

function expectNoChroma(analysis: CanvasAnalysis): void {
  expect(analysis.wholeChroma).toEqual({
    coloredPixels: 0,
    maximumChroma: 0,
  });
}

function expectVisiblePrismAtCssScale(stats: ResolvedChromaStats): void {
  const diagnostics = `CSS-resolved prism stats: ${JSON.stringify(stats)}`;
  expect(stats.perceptiblePixels, diagnostics).toBeGreaterThan(250);
  expect(stats.strongPixels, diagnostics).toBeGreaterThan(60);
  expect(stats.maximumChroma, diagnostics).toBeGreaterThan(24);
  expect(stats.occupiedTiles, diagnostics).toBeGreaterThan(5);
}

test("desktop applies Codrops-style grid displacement while keeping copy sharp and the silhouette bounded", async ({
  browser,
}, testInfo) => {
  testInfo.setTimeout(45_000);
  const restScreenshot = testInfo.outputPath("desktop-glass-rest.png");
  const activeScreenshot = testInfo.outputPath("desktop-glass-active.png");
  const activeCrop = testInfo.outputPath("desktop-glass-active-crop.png");
  const context = await browser.newContext({
    viewport: { width: 1_440, height: 900 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await waitForExperience(page, true);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "interactive");

  await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Portfolio diagnostics are unavailable.");
    api.freezeMotion(true);
  });

  await refreshCanvas(page);
  const resting = await readCanvasAnalysis(page);
  await page.screenshot({ path: restScreenshot, scale: "css" });
  const titleCoreMask = await readTitleCoreMask(page);
  expect(titleCoreMask.positions.length).toBeGreaterThan(1_000);
  const restingContour = await readGlyphContourSupportMask(page);
  expectNoChroma({
    ...resting,
    wholeChroma: await readChromaOutsideMask(page, restingContour),
  });

  await movePointerAcrossGeometry(page);
  const active = await readCanvasAnalysis(page);
  await page.screenshot({ path: activeScreenshot, scale: "css" });
  await page.screenshot({
    path: activeCrop,
    clip: { x: 280, y: 90, width: 900, height: 520 },
  });
  await testInfo.attach("resting canvas", { path: restScreenshot, contentType: "image/png" });
  await testInfo.attach("active canvas", { path: activeScreenshot, contentType: "image/png" });
  await testInfo.attach("active canvas crop", { path: activeCrop, contentType: "image/png" });

  const spatial = spatialRedistribution(
    resting.geometryAlphaBins,
    active.geometryAlphaBins,
  );
  expect(spatial.relativeMovedMass).toBeGreaterThan(0.12);
  expect(spatial.changedBins).toBeGreaterThan(80);
  expect(spatial.gainedBins).toBeGreaterThan(30);
  expect(spatial.lostBins).toBeGreaterThan(30);
  expect(active.geometryChroma.coloredPixels).toBeGreaterThan(1_000);
  expect(active.geometryChroma.maximumChroma).toBeGreaterThan(20);
  expectVisiblePrismAtCssScale(active.geometryResolvedChroma);
  expect(active.rgbaContract).toEqual({
    overflowPixels: 0,
    maximumOverflow: 0,
  });
  expect(
    active.geometryChroma.coloredPixels / active.geometryOpaquePixels,
  ).toBeLessThan(0.5);
  const alphaDrift = relativeDifference(
    resting.geometryMonochrome.alphaMass,
    active.geometryMonochrome.alphaMass,
  );
  const luminanceDrift = relativeDifference(
    resting.geometryMonochrome.luminanceMass,
    active.geometryMonochrome.luminanceMass,
  );
  const coverageDrift = relativeDifference(
    resting.geometryMonochrome.coveredPixels,
    active.geometryMonochrome.coveredPixels,
  );
  await testInfo.attach("pointer prism metrics", {
    body: JSON.stringify({
      resolvedChroma: active.geometryResolvedChroma,
      rgbaContract: active.rgbaContract,
      spatial,
      alphaDrift,
      luminanceDrift,
      coverageDrift,
    }, null, 2),
    contentType: "application/json",
  });
  expect(alphaDrift).toBeLessThan(0.03);
  expect(luminanceDrift).toBeLessThan(0.05);
  expect(coverageDrift).toBeLessThan(0.03);
  const copyChroma = await readMaskedChroma(page, titleCoreMask);
  expect(copyChroma.coloredPixels / titleCoreMask.positions.length).toBeLessThan(0.0005);
  expect(copyChroma.maximumChroma).toBeLessThanOrEqual(10);

  const widthRatio = active.geometryBounds.width / resting.geometryBounds.width;
  const heightRatio = active.geometryBounds.height / resting.geometryBounds.height;
  const restingCenterX = (resting.geometryBounds.left + resting.geometryBounds.right) / 2;
  const activeCenterX = (active.geometryBounds.left + active.geometryBounds.right) / 2;
  const restingCenterY = (resting.geometryBounds.top + resting.geometryBounds.bottom) / 2;
  const activeCenterY = (active.geometryBounds.top + active.geometryBounds.bottom) / 2;
  expect(Math.abs(widthRatio - 1)).toBeLessThan(0.18);
  expect(Math.abs(heightRatio - 1)).toBeLessThan(0.18);
  expect(Math.abs(activeCenterX - restingCenterX)).toBeLessThan(75);
  expect(Math.abs(activeCenterY - restingCenterY)).toBeLessThan(75);

  await page.waitForTimeout(2_000);
  await refreshCanvas(page);
  const settled = await readCanvasAnalysis(page);
  const settledContour = await readGlyphContourSupportMask(page);
  expectNoChroma({
    ...settled,
    wholeChroma: await readChromaOutsideMask(page, settledContour),
  });
  expect(
    Math.abs(settled.geometryBounds.width / resting.geometryBounds.width - 1),
  ).toBeLessThan(0.03);
  expect(
    Math.abs(settled.geometryBounds.height / resting.geometryBounds.height - 1),
  ).toBeLessThan(0.03);

  await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Portfolio diagnostics are unavailable.");
    api.freezeMotion(false);
  });
  await page.locator('[data-project="diffgazer"]').scrollIntoViewIfNeeded();
  await page.locator('[data-case-trigger="diffgazer"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");
  await context.close();
});

test("desktop scroll creates a brief prism field without pointer input", async ({ page }) => {
  await page.setViewportSize({ width: 1_440, height: 900 });
  await waitForExperience(page, true);
  await page.locator("#about").scrollIntoViewIfNeeded();
  await page.waitForTimeout(1_600);
  const active = await page.evaluate(() => new Promise<number>((resolve, reject) => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) {
      reject(new Error("Glyph contour diagnostics are unavailable."));
      return;
    }
    const previousScrollBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "auto";
    scrollBy(0, 180);
    dispatchEvent(new Event("scroll"));
    document.documentElement.style.scrollBehavior = previousScrollBehavior;
    requestAnimationFrame(() => resolve(api.getGlyphContourDiagnostics().strength));
  }));

  await page.waitForTimeout(1_600);
  const settled = await page.evaluate(() => {
    const api = window.__portfolioDiagnostics;
    if (api === undefined) throw new Error("Glyph contour diagnostics are unavailable.");
    return api.getGlyphContourDiagnostics().strength;
  });
  expect(active).toBeGreaterThan(settled + 0.05);
  expect(active).toBeLessThanOrEqual(0.46);
});

test("compact viewports hard-bypass the color trail", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await waitForExperience(page);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");

  await movePointerAcrossGeometry(page);
  expectNoChroma(await readCanvasAnalysis(page));

  await page.evaluate(() => scrollBy(0, 320));
  await page.waitForTimeout(32);
  expectNoChroma(await readCanvasAnalysis(page));
});

test("coarse pointers hard-bypass the color trail", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 800, height: 900 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await waitForExperience(page);
  await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");

  await movePointerAcrossGeometry(page);
  expectNoChroma(await readCanvasAnalysis(page));
  await context.close();
});

test.describe("reduced motion", () => {
  test("hard-bypasses the color trail", async ({ page }) => {
    await page.setViewportSize({ width: 1_440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await waitForExperience(page);
    await expect(page.locator("html")).toHaveAttribute("data-trail-mode", "direct");

    await movePointerAcrossGeometry(page);
    expectNoChroma(await readCanvasAnalysis(page));
  });
});
