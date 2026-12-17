import { afterEach, expect, test, vi } from "vitest";
import { Scene } from "../geometry/coordinates";
import type { Stage } from "../geometry/world";
import { prepareStage } from "./context";

afterEach(() => {
  vi.unstubAllGlobals();
});

// Model WebGL ownership without a browser. Each allocation must be released
// by its matching delete call, including resources created lazily on a draw.
function device(parallelCompile = false) {
  const live = new Map<symbol, string>();
  const owner = new AbortController();
  const draw = vi.fn();
  const linked = vi.fn();
  const checked = vi.fn((_program: symbol, _property: number) => true);
  const flush = vi.fn();
  const pressure = vi.fn();
  const result = { pending: 1, signalled: 2, failed: 3 };
  const wait = vi.fn(() => result.pending);
  const fence = vi.fn(() => {
    if (fail === "Sync") return null;
    const handle = Symbol("Sync");
    live.set(handle, "Sync");
    return handle;
  });
  const fetchAtlas = vi.fn(async () => new Response(new Uint8Array(256 * 704)));
  function release(kind: string, handle: symbol) {
    expect(live.get(handle)).toBe(kind);
    live.delete(handle);
  }
  let fail = "";
  const gl = new Proxy({
    drawArrays: draw,
    drawingBufferWidth: 800,
    drawingBufferHeight: 600,
    linkProgram: linked,
    SYNC_GPU_COMMANDS_COMPLETE: 4,
    TIMEOUT_EXPIRED: result.pending,
    WAIT_FAILED: result.failed,
    fenceSync: fence,
    clientWaitSync: wait,
    flush,
    isContextLost: () => false,
    getExtension(name: string) {
      if (parallelCompile && name === "KHR_parallel_shader_compile") return { COMPLETION_STATUS_KHR: 1 };
      return name === "EXT_color_buffer_float" ? {} : null;
    },
    getProgramParameter: checked,
    getUniformLocation: (_: symbol, name: string) => name === "uMouseMove" ? name : null,
    uniform1f(location: string | null, value: number) {
      if (location === "uMouseMove") pressure(value);
    },
  }, {
    get(target, name: string) {
      if (name in target) return Reflect.get(target, name);
      if (name.startsWith("create")) return () => {
        const kind = name.slice(6);
        if (kind === fail) return null;
        const handle = Symbol(kind);
        live.set(handle, kind);
        return handle;
      };
      if (name.startsWith("delete")) return (handle: symbol) => release(name.slice(6), handle);
      // Draw-state calls and constant values have no storage of their own.
      if (/^[A-Z]/.test(name)) return 0;
      return () => {};
    },
  });
  const canvas = Object.assign(new EventTarget(), { getContext: () => gl }) as unknown as HTMLCanvasElement;
  const glyphs = {
    measureText: () => ({
      actualBoundingBoxLeft: 1, actualBoundingBoxRight: 1,
      actualBoundingBoxAscent: 1, actualBoundingBoxDescent: 1,
    }),
    fillText() {},
    strokeText() {},
  };
  vi.stubGlobal("document", Object.assign(new EventTarget(), {
    getElementById: () => null,
    createElement: () => ({ getContext: () => glyphs }),
  }));
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("requestAnimationFrame", (paint: FrameRequestCallback) => queueMicrotask(() => paint(0)));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("fetch", fetchAtlas);

  const firstLink = new Promise<void>(resolve => linked.mockImplementationOnce(() => resolve()));
  return {
    owner, live, draw, fetchAtlas, firstLink, fence, wait, flush, result, linked, checked, pressure,
    start: (fonts: Promise<unknown> = Promise.resolve(), complete?: () => void, reduced = false) =>
      prepareStage(canvas, fonts, reduced, owner.signal, complete),
    failAllocation: (kind: string) => { fail = kind; },
    lose: () => canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true })),
    restore: () => canvas.dispatchEvent(new Event("webglcontextrestored")),
  };
}

function frame(surface: Awaited<ReturnType<typeof prepareStage>>) {
  const worlds: Stage = new Map([
    [Scene.Form, { marks: new Float32Array(32), surfaces: new Float32Array(12), pin: [0, 0, 0, 1] }],
  ]);
  const cut = { a: Scene.Form, b: Scene.Form, u: 0 };
  const sites = new Float32Array(128);
  return (interrupt = false) => surface.draw(worlds, cut, {
    passage: interrupt ? [0, 1, 0, 0] : [1, 0, 0, 0],
    viewport: [800, 600, 4, 1],
    dial: [0, 9, 9, 0],
    material: [0, 1, 0, 0],
    shade: [0, 0, 0, 0],
    wind: [0, 1, 0, 0],
    front: [0, 0, 0, 0],
    ink: [1, 1, 1, 1],
    paper: [0, 0, 0, 1],
  }, sites);
}

test.each(["blur", "visibilitychange"])("a pointer trail clears on %s and resumes only with fresh movement", async event => {
  const gpu = device();
  vi.stubGlobal("innerWidth", 800);
  vi.stubGlobal("innerHeight", 600);
  const surface = await gpu.start();
  const paint = frame(surface);
  function move(x: number) {
    window.dispatchEvent(Object.assign(new Event("pointermove"), {
      pointerType: "mouse", isPrimary: true, clientX: x, clientY: 210,
    }));
    paint();
  }
  move(90);
  move(100);
  move(110);
  expect(gpu.pressure.mock.calls.at(-1)![0]).toBeGreaterThan(0.9);
  gpu.pressure.mockClear();
  if (event === "blur") window.dispatchEvent(new Event(event));
  else {
    Object.assign(document, { hidden: true });
    document.dispatchEvent(new Event(event));
    Object.assign(document, { hidden: false });
    document.dispatchEvent(new Event(event));
  }
  paint();
  move(120);
  expect(gpu.pressure).not.toHaveBeenCalled();
  move(130);
  expect(gpu.pressure.mock.calls.at(-1)![0]).toBeGreaterThan(0.9);
  surface.dispose();
  expect(gpu.live.size).toBe(0);
});

test("all supported effects finish parallel compilation before link validation, even on a slow driver", async () => {
  const gpu = device(true);
  // An early return from the completion loop would force a synchronous
  // link check when the first two seconds pass without a finished program.
  let time = 0;
  vi.stubGlobal("performance", { now: () => time });
  vi.stubGlobal("requestAnimationFrame", (paint: FrameRequestCallback) => queueMicrotask(() => paint(time += 2_000)));
  let waits = 2;
  gpu.checked.mockImplementation((program, property) => {
    if (property === 1 && program === gpu.linked.mock.calls.at(-1)?.[0] && waits > 0) {
      waits--;
      return false;
    }
    return true;
  });
  const surface = await gpu.start();
  const programs = gpu.linked.mock.calls.map(([program]) => program);
  expect(programs).toHaveLength(6); // Four scene programs and the two pointer passes. No text host.
  expect(waits).toBe(0);
  expect(gpu.checked.mock.calls).toEqual([
    ...programs.map(program => [program, 1]),
    [programs.at(-1), 1], [programs.at(-1), 1],
    ...programs.map(program => [program, 0]),
  ]);
  surface.dispose();
  expect(gpu.live.size).toBe(0);
});

test("a failed effect link rolls back the full batch on a device without parallel compilation", async () => {
  const gpu = device();
  vi.stubGlobal("CSS", { supports: () => true });
  vi.spyOn(document, "getElementById").mockReturnValue({} as HTMLElement);
  gpu.checked.mockImplementation(program => program !== gpu.linked.mock.calls[4]?.[0]);
  await expect(gpu.start()).rejects.toThrow("WebGL program failed to link");
  expect(gpu.linked).toHaveBeenCalledTimes(7);
  expect(gpu.checked.mock.invocationCallOrder[0]).toBeGreaterThan(gpu.linked.mock.invocationCallOrder[6]);
  expect(gpu.live.size).toBe(0);
});

test("reduced motion omits both effects on initial setup and context restoration", async () => {
  const gpu = device(true);
  const surface = await gpu.start(undefined, undefined, true);
  expect(gpu.linked).toHaveBeenCalledTimes(4);
  gpu.lose();
  gpu.restore();
  frame(surface)();
  expect(gpu.linked).toHaveBeenCalledTimes(8);
  surface.dispose();
  expect(gpu.live.size).toBe(0);
});

test("the startup watchdog can abort a driver whose completion status never changes", async () => {
  const gpu = device(true);
  const polling = new Promise<void>(resolve => gpu.checked.mockImplementation(() => {
    resolve();
    return false;
  }));
  const preparing = gpu.start();
  await polling;
  const failure = new Error("Scene preparation stalled");
  gpu.owner.abort(failure);
  await expect(preparing).rejects.toBe(failure);
  expect(gpu.live.size).toBe(0);
});

test("the first frame fences the complete draw once and polls without blocking or repeating GPU work", async () => {
  const gpu = device();
  const complete = vi.fn();
  const surface = await gpu.start(undefined, complete);
  const paint = frame(surface);
  expect(surface.pending?.()).toBe(false);
  paint();
  const sync = gpu.fence.mock.results[0].value!;
  expect(gpu.fence).toHaveBeenCalledExactlyOnceWith(4, 0);
  expect(gpu.flush).toHaveBeenCalledOnce();
  expect(gpu.wait).not.toHaveBeenCalled();
  expect(surface.pending?.()).toBe(true);
  expect(gpu.wait).toHaveBeenCalledExactlyOnceWith(sync, 0, 0);
  gpu.draw.mockClear();
  paint();
  expect(gpu.draw).not.toHaveBeenCalled();
  expect(complete).not.toHaveBeenCalled();

  gpu.wait.mockReturnValue(gpu.result.signalled);
  expect(surface.pending?.()).toBe(false);
  expect(gpu.live.has(sync)).toBe(false);
  paint();
  expect(gpu.draw).toHaveBeenCalled();
  expect(surface.pending?.()).toBe(false);
  expect(gpu.fence).toHaveBeenCalledOnce();
  expect(gpu.wait).toHaveBeenCalledTimes(2);
  expect(complete).toHaveBeenCalledOnce();
  surface.dispose();
  expect(gpu.live.size).toBe(0);
});

test("a context lost before the fence signals must complete the restored draw instead", async () => {
  const gpu = device();
  const complete = vi.fn();
  const surface = await gpu.start(undefined, complete);
  const paint = frame(surface);
  paint();
  gpu.lose();
  expect(gpu.live.size).toBe(0);
  expect(surface.pending?.()).toBe(false);
  expect(complete).not.toHaveBeenCalled();
  gpu.restore();
  paint();
  expect(gpu.fence).toHaveBeenCalledTimes(2);
  gpu.wait.mockReturnValue(gpu.result.signalled);
  expect(surface.pending?.()).toBe(false);
  expect(complete).toHaveBeenCalledOnce();
  surface.dispose();
  expect(gpu.live.size).toBe(0);
});

test("aborting a stalled first frame drops its pending fence without further polling", async () => {
  const gpu = device();
  const complete = vi.fn();
  const surface = await gpu.start(undefined, complete);
  frame(surface)();
  gpu.owner.abort();
  expect(gpu.live.size).toBe(0);
  expect(surface.pending?.()).toBe(false);
  expect(gpu.wait).not.toHaveBeenCalled();
  expect(complete).not.toHaveBeenCalled();
});

test("a failed wait releases its fence before reporting the error", async () => {
  const gpu = device();
  const complete = vi.fn();
  const surface = await gpu.start(undefined, complete);
  frame(surface)();
  gpu.wait.mockReturnValue(gpu.result.failed);
  expect(() => surface.pending?.()).toThrow("WebGL first frame failed");
  expect(gpu.live.has(gpu.fence.mock.results[0].value!)).toBe(false);
  expect(complete).not.toHaveBeenCalled();
  surface.dispose();
  expect(gpu.live.size).toBe(0);
});

test("a device without an allocated sync can still present its first successful draw", async () => {
  const gpu = device();
  const complete = vi.fn();
  const surface = await gpu.start(undefined, complete);
  gpu.failAllocation("Sync");
  const paint = frame(surface);
  paint();
  paint();
  expect(gpu.fence).toHaveBeenCalledOnce();
  expect(gpu.flush).not.toHaveBeenCalled();
  expect(gpu.wait).not.toHaveBeenCalled();
  expect(complete).toHaveBeenCalledOnce();
  surface.dispose();
  expect(gpu.live.size).toBe(0);
});

test("aborting while fonts are pending cancels startup and releases linked programs", async () => {
  const gpu = device();
  const preparing = gpu.start(new Promise(() => {}));
  await gpu.firstLink;
  expect(gpu.live.size).toBeGreaterThan(0);
  const reason = new Error("Page disposed");
  gpu.owner.abort(reason);
  await expect(preparing).rejects.toBe(reason);
  expect(gpu.live.size).toBe(0);
  expect(gpu.lose()).toBe(true);
});

test("partial allocation failure rolls back shader, effect and texture resources", async () => {
  const gpu = device();
  gpu.failAllocation("Framebuffer");
  await expect(gpu.start()).rejects.toThrow("WebGL allocation failed");
  expect(gpu.live.size).toBe(0);
  expect(gpu.lose()).toBe(true);
});

test("loss during parallel compilation and after rendering invalidates the old generation", async () => {
  const gpu = device(true);
  const preparing = gpu.start();
  await gpu.firstLink;
  expect(gpu.lose()).toBe(false);
  gpu.restore();
  const surface = await preparing;
  const paint = frame(surface);
  paint();
  expect(gpu.draw).toHaveBeenCalled();
  const initial = new Set(gpu.live.keys());
  const revision = surface.revision;

  expect(gpu.lose()).toBe(false);
  expect(gpu.live.size).toBe(0);
  gpu.draw.mockClear();
  paint();
  expect(gpu.draw).not.toHaveBeenCalled();
  gpu.restore();
  expect(surface.revision).toBeGreaterThan(revision);
  paint();
  expect(gpu.draw).toHaveBeenCalled();
  expect(gpu.live.size).toBe(initial.size);
  for (const handle of gpu.live.keys()) expect(initial.has(handle)).toBe(false);
  expect(gpu.fetchAtlas).toHaveBeenCalledOnce();

  paint(true);
  paint(true);
  const steady = new Set(gpu.live.keys());
  for (let i = 0; i < 10; i++) paint(true);
  expect(new Set(gpu.live.keys())).toEqual(steady);
  gpu.owner.abort();
  surface.dispose();
  gpu.restore();
  paint();
  expect(gpu.live.size).toBe(0);
});

test("a failed rebuild releases the replacement and reports the draw failure", async () => {
  const gpu = device();
  const surface = await gpu.start();
  const paint = frame(surface);
  paint();
  gpu.lose();
  gpu.restore();
  gpu.failAllocation("Buffer");
  expect(paint).toThrow("WebGL allocation failed");
  expect(gpu.live.size).toBe(0);
  expect(gpu.lose()).toBe(true);
});
