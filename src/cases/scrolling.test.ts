import { afterEach, describe, expect, it, vi } from "vitest";
import { bindScrolling } from "./scrolling";

function scroller() {
  const events = new AbortController();
  const clock = { now: 0 };
  vi.stubGlobal("performance", { now: () => clock.now });
  vi.stubGlobal("window", Object.assign(new EventTarget(), { devicePixelRatio: 1 }));
  vi.stubGlobal("document", { fullscreenElement: null });

  const dialog = Object.assign(new EventTarget(), { clientHeight: 900, scrollTop: 0 }) as HTMLElement;
  const reset = bindScrolling(dialog, () => 1000, events.signal);
  function wheel(deltaY: number, options: WheelEventInit = {}) {
    const event = Object.assign(new Event("wheel", { cancelable: true }), {
      deltaY, deltaMode: 0, deltaX: 0, ...options,
    });
    dialog.dispatchEvent(event);
    return event.defaultPrevented;
  }
  function touch() {
    dialog.dispatchEvent(Object.assign(new Event("touchstart"), { touches: [{}] }));
  }
  function scroll(top: number) {
    dialog.scrollTop = top;
    dialog.dispatchEvent(new Event("scroll"));
    return dialog.scrollTop;
  }

  return { clock, dialog, reset, wheel, touch, scroll, events };
}

afterEach(() => vi.unstubAllGlobals());

describe("reader input", () => {
  it("leaves ordinary wheel motion and zoom native, then limits the tail of a large fling", () => {
    const { wheel, dialog, clock } = scroller();
    expect(wheel(1200, { ctrlKey: true })).toBe(false);
    expect(wheel(1200, { deltaX: 1500 })).toBe(false);
    expect(wheel(200)).toBe(false);
    dialog.scrollTop += 200;
    clock.now += 16;
    expect(wheel(1200)).toBe(true);
    expect(dialog.scrollTop).toBeGreaterThan(500);
    expect(dialog.scrollTop).toBeLessThan(550);
    expect(wheel(-100)).toBe(false);
  });

  it("blocks only forward momentum during the handoff to the next project", () => {
    const { wheel, reset, clock } = scroller();
    reset(true);
    expect(wheel(25)).toBe(true);
    expect(wheel(-25)).toBe(false);
    expect(wheel(25, { ctrlKey: true })).toBe(false);
    clock.now = 360;
    expect(wheel(25)).toBe(false);
  });

  it("keeps touch momentum within a stride and releases it on a seek or rotation", () => {
    const { touch, scroll, reset } = scroller();
    touch();
    expect(scroll(900)).toBe(900);
    expect(scroll(1600)).toBe(952);
    reset();
    expect(scroll(4800)).toBe(4800);
    touch();
    expect(scroll(3000)).toBe(3848);
    window.dispatchEvent(new Event("resize"));
    expect(scroll(0)).toBe(0);
  });

  it("releases the wheel and touch listeners with their reader", () => {
    const { events, touch, scroll, wheel } = scroller();
    events.abort();
    touch();
    expect(scroll(3000)).toBe(3000);
    expect(wheel(2000)).toBe(false);
  });
});
