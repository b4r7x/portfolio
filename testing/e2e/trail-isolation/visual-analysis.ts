import { expect, type Page } from "@playwright/test";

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
export async function readCanvasAnalysis(page: Page): Promise<CanvasAnalysis> {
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

export function spatialRedistribution(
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

export function relativeDifference(resting: number, active: number): number {
  return Math.abs(active - resting) / Math.max(1, resting);
}

// The deer's quiet copy-plane fringe is an approved resting aesthetic in
// interactive mode (user direction 2026-07-13). Bounds are ~2x the measured
// resting values (1,838 pixels / 112 chroma) so a full-page rainbow, which
// produces hundreds of thousands of colored pixels, still fails.
export function expectQuietRestingChroma(stats: ChromaStats): void {
  const diagnostics = `resting chroma stats: ${JSON.stringify(stats)}`;
  expect(stats.coloredPixels, diagnostics).toBeLessThan(4_000);
  expect(stats.maximumChroma, diagnostics).toBeLessThan(224);
}

export function expectVisiblePrismAtCssScale(stats: ResolvedChromaStats): void {
  const diagnostics = `CSS-resolved prism stats: ${JSON.stringify(stats)}`;
  expect(stats.perceptiblePixels, diagnostics).toBeGreaterThan(250);
  expect(stats.strongPixels, diagnostics).toBeGreaterThan(60);
  expect(stats.maximumChroma, diagnostics).toBeGreaterThan(24);
  expect(stats.occupiedTiles, diagnostics).toBeGreaterThan(5);
}
