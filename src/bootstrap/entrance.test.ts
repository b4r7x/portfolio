import { afterEach, expect, test, vi } from "vitest";
import { startClock } from "./entrance";
import { startGraphics } from "./graphics";

vi.mock("../scene/renderer", () => ({
  // Shader preparation can wait for a frame indefinitely in a hidden tab.
  prepareRenderer: () => new Promise<never>(() => {}),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function tab() {
  const page = Object.assign(new EventTarget(), {
    hidden: true,
    documentElement: { classList: { add: vi.fn() } },
  });
  const window = Object.assign(new EventTarget(), { setTimeout, scrollY: 0 });
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", window);
  return {
    window,
    visible(active: boolean) {
      page.hidden = !active;
      page.dispatchEvent(new Event("visibilitychange"));
    },
  };
}

test("only visible time can expire the graphics startup watchdog", async () => {
  vi.useFakeTimers();
  const { visible } = tab();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const canvas = { hidden: false, style: {} } as HTMLCanvasElement;
  const graphics = startGraphics(canvas, Promise.resolve(), false);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(canvas.hidden).toBe(false);
  visible(true);
  await vi.advanceTimersByTimeAsync(1000);
  visible(false);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(canvas.hidden).toBe(false);
  visible(true);
  await vi.advanceTimersByTimeAsync(12_001);
  await graphics.ready;
  expect(canvas.hidden).toBe(true);
  graphics.dispose();
});

test("a broken frame stops the clock and reports the error to the application owner", () => {
  const { visible } = tab();
  const request = vi.fn((_draw: FrameRequestCallback) => 1);
  vi.stubGlobal("requestAnimationFrame", request);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const events = new AbortController();
  const failure = new Error("Cannot draw");
  const stop = vi.fn(() => events.abort());
  visible(true);
  startClock(
    events.signal,
    false,
    () => {
      throw failure;
    },
    stop,
  );
  request.mock.calls[0][0](1000);
  expect(stop).toHaveBeenCalledWith(failure);
  visible(false);
  visible(true);
  expect(request).toHaveBeenCalledTimes(1);
});

test("visibility and page restoration resume one clock without replaying the elapsed time", () => {
  const { window, visible } = tab();
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal("requestAnimationFrame", (draw: FrameRequestCallback) => {
    frames.set(++id, draw);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (frame: number) => frames.delete(frame));
  const tick = (time: number) => {
    const next = [...frames.values()];
    frames.clear();
    next.forEach((draw) => draw(time));
  };
  const events = new AbortController();
  const update = vi.fn();
  startClock(events.signal, false, update, (error) => {
    throw error;
  });
  expect(frames.size).toBe(0);
  visible(true);
  window.dispatchEvent(new Event("pageshow"));
  expect(frames.size).toBe(1);
  tick(1000);
  tick(1500);
  expect(update).toHaveBeenLastCalledWith(1500, 0.05);
  window.dispatchEvent(new Event("pagehide"));
  visible(false);
  expect(frames.size).toBe(0);
  visible(true);
  window.dispatchEvent(new Event("pageshow"));
  tick(5000);
  expect(update).toHaveBeenCalledTimes(3);
  expect(update).toHaveBeenLastCalledWith(5000, 1 / 60);
  events.abort();
  expect(frames.size).toBe(0);
});
