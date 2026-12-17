import { afterEach, expect, test, vi } from "vitest";
import type { SceneFrame } from "./frame";
import { foundations, Scene } from "./geometry/coordinates";
import type { Stage } from "./geometry/world";
import { prepareStage } from "./gl/context";
import type { Draw } from "./gl/pipeline";
import { panorama } from "./preparation";
import { prepareRenderer } from "./renderer";

vi.mock("./preparation", () => ({ panorama: vi.fn() }));
vi.mock("./gl/context", () => ({ prepareStage: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function frame(): SceneFrame {
  return {
    width: 1440, height: 900, dpr: 1, t: 0, dark: true, loading: true,
    scene: "top", page: 0, detail: false, part: -1, piece: 0, id: 0, travel: 0,
    motion: 0, spin: 0, activeTilt: 0, pressure: 0,
    pointer: { x: 0, y: 0, active: false },
    exhibit: null,
    currentSites: new Float32Array(128),
    music: {
      stems: [0, 0, 0, 0], beat: [0, 0, 0, 0], transients: [0, 0, 0, 0],
      score: [0, 0, 0, 0], phrase: [0, 0, 0, 0], bassField: [0, 0, 0, 0],
    },
    disc: { angle: 0, needle: 0, bass: 0, hat: 0 },
  };
}

function device(reduced = true) {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("innerWidth", 1440);
  vi.stubGlobal("innerHeight", 900);
  vi.stubGlobal("document", Object.assign(new EventTarget(), {
    documentElement: { dataset: { theme: "black" } },
  }));
  vi.stubGlobal("matchMedia", () => new EventTarget());
  const owner = new AbortController();
  const options = {
    canvas: { width: 0, height: 0 } as HTMLCanvasElement,
    fonts: Promise.resolve(), progress: vi.fn(), onError: vi.fn(),
    reduced, signal: owner.signal,
  };
  const sheets: Stage = new Map();
  for (const id of [Scene.Lake, Scene.Wave, Scene.Beacon, Scene.Forest]) {
    sheets.set(id, { pin: foundations[id], marks: new Float32Array(), surfaces: new Float32Array() });
  }
  const surface = { dry: null, draw: vi.fn<Draw>(), dispose: vi.fn(), revision: 0 };
  vi.mocked(panorama).mockResolvedValue(sheets);
  vi.mocked(prepareStage).mockResolvedValue(surface);
  return { owner, options, surface, sheets };
}

test("the cover and wheel stay in CSS pixels while the drawing buffer scales with DPR", async () => {
  const { options } = device();
  const renderer = await prepareRenderer(options);
  const hero = frame();
  const first = renderer.draw(hero);
  expect(first.moon?.[0]).toBeCloseTo(682.67);
  expect(first.moon?.[1]).toBeCloseTo(221.55);
  expect(first.moon?.[2]).toBeCloseTo(100.72);
  expect(renderer.draw({ ...hero, dpr: 3 })).toEqual(first);
  expect(options.canvas.width).toBe(2880);
  expect(options.canvas.height).toBe(1800);

  const page: SceneFrame = {
    ...hero, scene: "work", page: 9.9, detail: true, id: 3, travel: 0.57, part: 1, loading: false,
  };
  const wheel = renderer.draw(page);
  expect(wheel).toEqual({ rim: { x: 534.25, y: 505.75, w: 436.25, h: 436.25 }, moon: null, film: false });
  expect(renderer.draw({ ...page, dpr: 1.5 })).toEqual(wheel);
  expect(renderer.draw({ ...page, part: 2 }).rim).toBeNull();
  renderer.dispose();
});

test("the cover moon clears the phone controls and stays on the art side of the heading", async () => {
  const { options } = device();
  const renderer = await prepareRenderer(options);
  for (const [width, height] of [[296, 418], [320, 477], [360, 568], [418, 296], [568, 320]]) {
    const hero = { ...frame(), width, height };
    const [x, y, radius] = renderer.draw(hero).moon!;
    expect(y - radius).toBeGreaterThan(46);
    expect(x + radius).toBeLessThan(width * (width > height ? 0.54 : 1));
    expect(renderer.draw({ ...hero, dpr: 2 }).moon).toEqual([x, y, radius]);
  }
  renderer.dispose();
});

test("the Wave reader clears the text on the first frame after rotation and preserves the large phone dial", async () => {
  const { options } = device(false);
  const renderer = await prepareRenderer(options);
  const reading: SceneFrame = { ...frame(), scene: "work", page: 9.9, id: 3, detail: true, part: 1, travel: 0.57 };
  for (const [width, height] of [[296, 418], [418, 296], [320, 477], [568, 320], [360, 568]]) {
    reading.t += 1 / 60;
    const rim = renderer.draw({ ...reading, width, height }).rim!;
    expect(rim.y - rim.h / 2).toBeGreaterThan(46);
    expect(rim.x - rim.w / 2).toBeGreaterThan(0);
    if (width > height) expect(rim.x + rim.w / 2).toBeLessThan(width * 0.515);
    else expect(rim.y + rim.h / 2).toBeLessThan(height * 0.39);
  }
  // The reader only mounts the draggable bezel at a diameter of 134 CSS pixels.
  expect(renderer.draw({ ...reading, width: 390, height: 844 }).rim!.w).toBeGreaterThanOrEqual(134);
  renderer.dispose();
});

test("the skill map opens at 478px in portrait and keeps its CSS bounds in landscape", async () => {
  const { options, surface } = device();
  const renderer = await prepareRenderer(options);
  const reading: SceneFrame = {
    ...frame(), width: 360, height: 477, dpr: 2, scene: "work", page: 8.9, id: 2,
    detail: true, part: 1, travel: 0.57, exhibit: { x: 30, y: 25, width: 260, height: 100 },
  };
  renderer.draw(reading);
  renderer.draw({ ...reading, height: 478 });
  renderer.draw({ ...reading, width: 844, height: 390 });
  const [compact, portrait, landscape] = surface.draw.mock.calls.map(call => call[2]);
  expect(compact.wind[1]).toBe(0);
  expect(portrait.wind[1]).toBe(1);
  expect(portrait.shade[2]).toBeCloseTo(478 * 0.39);
  expect(landscape.shade[2]).toBe(390);
  expect(landscape.windowBox).toEqual([160, 75, 130, 50]);
  expect(surface.draw.mock.calls[2][3]).toBe(reading.currentSites);
  renderer.dispose();
});

test("Canvas 2D fallback draws a static foreground, omits reflections and clips offscreen marks", async () => {
  const { options, surface, sheets } = device(false);
  const dry = {
    canvas: options.canvas, setTransform: vi.fn(), clearRect: vi.fn(), scale: vi.fn(), fillRect: vi.fn(),
  };
  vi.mocked(prepareStage).mockResolvedValue({ ...surface, dry: dry as unknown as CanvasRenderingContext2D });
  const marks = new Float32Array(48);
  marks.set([1000, 450, 0, 64, 1]);
  marks.set([1000, 450, 0, 128, 1], 16);
  marks.set([9000, 9000, 0, 64, 1], 32);
  sheets.get(Scene.Lake)!.marks = marks;
  const renderer = await prepareRenderer(options);
  const hero = { ...frame(), dpr: 3 };
  const ready = vi.fn();
  void renderer.firstFrame.then(ready);
  await Promise.resolve();
  expect(ready).not.toHaveBeenCalled();
  expect(renderer.draw(hero).moon).not.toBeNull();
  await renderer.firstFrame;
  expect(ready).toHaveBeenCalledOnce();
  renderer.draw({ ...hero, t: 1 });
  expect(dry.scale).toHaveBeenCalledExactlyOnceWith(2, 2);
  expect(dry.fillRect).toHaveBeenCalledOnce();
  expect(dry.fillRect.mock.calls[0][0]).toBeCloseTo(397.44);
  expect(dry.fillRect.mock.calls[0][1]).toBeCloseTo(458.58);
  expect(surface.draw).not.toHaveBeenCalled();
  renderer.dispose();
});

test("the first projection stays stable while the initial draw is pending, including reduced motion", async () => {
  const { options, surface } = device();
  let waiting = true;
  const pending = vi.fn();
  vi.mocked(prepareStage).mockImplementationOnce(async (_canvas, _fonts, _reduced, _signal, complete) => {
    pending.mockImplementation(() => {
      if (!surface.draw.mock.calls.length) return false;
      if (!waiting) complete?.();
      return waiting;
    });
    return { ...surface, pending };
  });
  const renderer = await prepareRenderer(options);
  const ready = vi.fn();
  void renderer.firstFrame.then(ready);
  const hero = frame();
  const first = renderer.draw(hero);
  expect(renderer.draw({ ...hero, width: 900 })).toBe(first);
  expect(surface.draw).toHaveBeenCalledOnce();
  await Promise.resolve();
  expect(ready).not.toHaveBeenCalled();
  waiting = false;
  renderer.draw(hero);
  await renderer.firstFrame;
  expect(ready).toHaveBeenCalledOnce();
  pending.mockClear();
  renderer.draw({ ...hero, width: 900 });
  expect(surface.draw).toHaveBeenCalledTimes(2);
  expect(pending).not.toHaveBeenCalled();
  renderer.dispose();
});

test("disposing a renderer releases the first-frame wait even when no draw has run", async () => {
  const { options, owner } = device();
  const renderer = await prepareRenderer(options);
  owner.abort();
  await renderer.firstFrame;
  renderer.dispose();
});

test("reduced motion keeps the live film projection and redraws an unchanged scene on context restore", async () => {
  const { owner, options, surface } = device();
  const renderer = await prepareRenderer(options);
  const film: SceneFrame = { ...frame(), scene: "work", page: 6.9, detail: true, part: 1 };
  expect(renderer.draw(film).film).toBe(true);
  expect(renderer.draw(film).film).toBe(true);
  expect(surface.draw).toHaveBeenCalledOnce();
  surface.revision++;
  expect(renderer.draw(film).film).toBe(true);
  expect(surface.draw).toHaveBeenCalledTimes(2);
  owner.abort();
  renderer.draw(film);
  renderer.dispose();
  expect(surface.draw).toHaveBeenCalledTimes(2);
  expect(surface.dispose).toHaveBeenCalledOnce();
});

test("a kick pushes the lens and its projected light together without rescaling the viewport", async () => {
  const { options, surface } = device(false);
  const renderer = await prepareRenderer(options);
  const song = frame();
  const before = renderer.draw(song);
  song.music.transients[0] = 1;
  const after = renderer.draw(song);
  const [rest, kick] = surface.draw.mock.calls.map(call => call[2]);
  expect(kick.eye[2] - rest.eye[2]).toBeCloseTo(41.86);
  expect(kick.shot[1]).toBeLessThan(rest.shot[1]);
  expect(kick.viewport).toEqual(rest.viewport);
  expect(after.moon![2]).toBeGreaterThan(before.moon![2]);
  renderer.dispose();
});

test("pointer entry and restored focus leave the registration band at rest while the pen and scroll still respond", async () => {
  const { options, surface } = device(false);
  // Dispatch on a button-like target, as when the invisible drag surface
  // receives the returning pointer or the browser restores a focused control.
  class Button extends EventTarget {
    closest() { return this; }
  }
  vi.stubGlobal("Element", Button);
  vi.stubGlobal("window", new Button());
  const renderer = await prepareRenderer(options);
  const hero = frame();
  hero.pointer = { active: true, x: 410, y: 450 };
  for (const event of ["pointerover", "focusin"]) {
    window.dispatchEvent(new Event(event));
    const now = performance.now() / 1000;
    for (const elapsed of [0.07, 0.18, 0.42]) {
      renderer.draw({ ...hero, t: now + elapsed });
      const uniforms = surface.draw.mock.calls.at(-1)![2];
      expect(uniforms.uRegister[3]).toBe(0);
      expect(uniforms.pen[3]).toBeGreaterThan(0);
    }
  }
  renderer.draw({ ...hero, motion: -1 });
  expect(surface.draw.mock.calls.at(-1)![2].uRegister[3]).toBeLessThan(0);
  renderer.dispose();
});

test("failed shaders cancel unfinished scenery without aborting the rest of the page", async () => {
  const { options } = device();
  const error = new Error("Link failed");
  const cancelled = vi.fn();
  vi.mocked(panorama).mockImplementationOnce((_, signal) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => {
      cancelled();
      reject(signal.reason);
    });
  }));
  vi.mocked(prepareStage).mockRejectedValueOnce(error);
  await expect(prepareRenderer(options)).rejects.toBe(error);
  expect(cancelled).toHaveBeenCalledOnce();
  expect(options.signal.aborted).toBe(false);
});

test("a failed restoration releases the renderer and reports the failure once", async () => {
  const { options, surface } = device();
  const renderer = await prepareRenderer(options);
  renderer.draw(frame());
  const failure = new Error("Restore failed");
  surface.revision++;
  surface.draw.mockImplementationOnce(() => { throw failure; });
  renderer.draw(frame());
  renderer.draw(frame());
  expect(options.onError).toHaveBeenCalledExactlyOnceWith(failure);
  expect(surface.dispose).toHaveBeenCalledOnce();
  expect(surface.draw).toHaveBeenCalledTimes(2);
});
