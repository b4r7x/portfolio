import { PerspectiveCamera, Scene } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { IntroChannels } from "../intro";
import { WebGLCopy } from "../journey/webgl-copy";
import { GlyphContourPass } from "../trail/contour-pass";
import { applyFramePublication, type FramePublication } from "./frame-publication";

afterEach(() => {
  vi.unstubAllGlobals();
});

function createRoot(): { element: HTMLElement; setProperty: ReturnType<typeof vi.fn> } {
  const setProperty = vi.fn();
  const element = {
    style: { setProperty },
    dataset: {} as Record<string, string | undefined>,
  } as unknown as HTMLElement;
  return { element, setProperty };
}

function createIntro(): IntroChannels {
  return { storm: 0, assemble: 1, pulse: 0, print: 1, reveal: 1, impact: 0 };
}

function createGlyphContour(): { pass: GlyphContourPass; renderMask: ReturnType<typeof vi.fn> } {
  const pass = Object.create(GlyphContourPass.prototype) as GlyphContourPass;
  const renderMask = vi.fn();
  pass.renderMask = renderMask;
  return { pass, renderMask };
}

function createWebGLCopy(): {
  copy: WebGLCopy;
  update: ReturnType<typeof vi.fn>;
  completeTextSync: () => void;
} {
  const copy = Object.create(WebGLCopy.prototype) as WebGLCopy;
  const update = vi.fn();
  let revision = 0;
  Object.defineProperty(copy, "revision", { get: () => revision });
  copy.setPalette = vi.fn();
  copy.setJourneyOpacity = vi.fn();
  copy.setGlobalOpacity = vi.fn();
  copy.update = update;
  return { copy, update, completeTextSync: () => { revision += 1; } };
}

describe("frame publication", () => {
  it("writes root custom properties only when their derived values change", () => {
    vi.stubGlobal("window", { scrollY: 0, innerWidth: 1_440, innerHeight: 900 });
    const { element, setProperty } = createRoot();
    const { pass } = createGlyphContour();
    const camera = new PerspectiveCamera();
    const scene = new Scene();
    const intro = createIntro();
    const result: FramePublication = { heroExit: 0, heroDifference: false };

    applyFramePublication(element, 0, 0, 0, false, intro, false, false, null, pass, scene, camera, result);
    expect(setProperty).toHaveBeenCalledTimes(6);

    // A repeated frame with identical inputs makes no root style writes.
    setProperty.mockClear();
    applyFramePublication(element, 0, 0, 0, false, intro, false, false, null, pass, scene, camera, result);
    expect(setProperty).not.toHaveBeenCalled();

    // Changed inversion republishes the page colors.
    applyFramePublication(element, 0, 0, 1, false, intro, false, false, null, pass, scene, camera, result);
    expect(setProperty).toHaveBeenCalledWith("--page-bg", "rgb(241 240 235)");
    expect(setProperty).toHaveBeenCalledWith("--page-fg", "rgb(35 35 35)");

    // Changed journey position republishes the hero channels.
    setProperty.mockClear();
    applyFramePublication(element, 0.7, 0.7, 1, false, intro, false, false, null, pass, scene, camera, result);
    expect(setProperty).toHaveBeenCalledWith("--hero-exit", "1.0000");
    expect(setProperty).toHaveBeenCalledWith("--hero-veil", "0.4444");

    // Changed intro pulse republishes only its own channel.
    setProperty.mockClear();
    intro.pulse = 0.5;
    applyFramePublication(element, 0.7, 0.7, 1, false, intro, false, false, null, pass, scene, camera, result);
    expect(setProperty).toHaveBeenCalledTimes(1);
    expect(setProperty).toHaveBeenCalledWith("--hero-pulse", "0.5000");
  });

  it("reuses the copy mask on ambient frames and refreshes it when scroll or camera change", () => {
    const windowStub = { scrollY: 0, innerWidth: 1_440, innerHeight: 900 };
    vi.stubGlobal("window", windowStub);
    const { element } = createRoot();
    const { pass, renderMask } = createGlyphContour();
    const { copy, update, completeTextSync } = createWebGLCopy();
    const camera = new PerspectiveCamera();
    const scene = new Scene();
    const intro = createIntro();
    const result: FramePublication = { heroExit: 0, heroDifference: false };

    applyFramePublication(element, 1, 1, 1, false, intro, true, false, copy, pass, scene, camera, result);
    expect(update).toHaveBeenCalledTimes(1);
    expect(renderMask).toHaveBeenCalledTimes(1);

    // An ambient frame with settled copy inputs reuses the previous mask.
    applyFramePublication(element, 1, 1, 1, false, intro, true, false, copy, pass, scene, camera, result);
    expect(update).toHaveBeenCalledTimes(1);
    expect(renderMask).toHaveBeenCalledTimes(1);

    // Scroll refreshes the copy scan and mask render.
    windowStub.scrollY = 120;
    applyFramePublication(element, 1, 1, 1, false, intro, true, false, copy, pass, scene, camera, result);
    expect(update).toHaveBeenCalledTimes(2);
    expect(renderMask).toHaveBeenCalledTimes(2);

    // A camera move refreshes them as well.
    camera.position.x = 0.4;
    applyFramePublication(element, 1, 1, 1, false, intro, true, false, copy, pass, scene, camera, result);
    expect(update).toHaveBeenCalledTimes(3);
    expect(renderMask).toHaveBeenCalledTimes(3);

    // Async glyph sync completion refreshes the mask so it never freezes on
    // text that had not landed yet.
    completeTextSync();
    applyFramePublication(element, 1, 1, 1, false, intro, true, false, copy, pass, scene, camera, result);
    expect(update).toHaveBeenCalledTimes(4);
    expect(renderMask).toHaveBeenCalledTimes(4);

    // Copy-settling frames ease opacity without moving any cached input, so
    // they always re-render; the first settled frame reuses the final mask.
    applyFramePublication(element, 1, 1, 1, false, intro, true, true, copy, pass, scene, camera, result);
    applyFramePublication(element, 1, 1, 1, false, intro, true, true, copy, pass, scene, camera, result);
    expect(renderMask).toHaveBeenCalledTimes(6);
    applyFramePublication(element, 1, 1, 1, false, intro, true, false, copy, pass, scene, camera, result);
    expect(renderMask).toHaveBeenCalledTimes(6);
  });
});
