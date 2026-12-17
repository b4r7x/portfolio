import { afterEach, expect, test, vi } from "vitest";
import * as cipher from "../shared/cipher";
import * as lettering from "../shared/lettering";
import { linkIndex } from "./selection";

// The outgoing row becomes unmeasurable during navigation, and the incoming
// title only exists after that point.
function mountTransfer() {
  const classes = new Set<string>();
  const overlays = new Set<unknown>();
  const measurements: string[] = [];
  const title = { isConnected: true, offsetWidth: 140 };
  class Label {
    closest(selector: string) { return selector === "a" || selector === "#index a" ? row : null; }
  }
  const label = new Label();
  const row = {
    getBoundingClientRect: () => ({ x: 30, y: 80, bottom: 105, width: 110 }),
    querySelector: () => label,
  };
  const menu = { hidden: false, querySelectorAll: () => [row] } as unknown as HTMLElement;
  const arrival = { draw: vi.fn(), dispose: vi.fn() };
  const context = {
    translate() {}, scale() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
  };
  const page = Object.assign(new EventTarget(), {
    documentElement: {
      classList: {
        add: (...names: string[]) => names.forEach(name => classes.add(name)),
        remove: (...names: string[]) => names.forEach(name => classes.delete(name)),
        contains: (name: string) => classes.has(name),
      },
      style: { setProperty() {}, removeProperty() {} },
    },
    body: { append: (canvas: unknown) => overlays.add(canvas) },
    createElement: () => ({
      setAttribute() {},
      getContext: () => context,
      remove() { overlays.delete(this); },
    }),
    querySelector: () => menu.hidden ? { querySelector: () => title, querySelectorAll: () => [title] } : null,
    getElementById: () => null,
  });
  const viewport = Object.assign(new EventTarget(), { innerWidth: 960, innerHeight: 700, devicePixelRatio: 1 });
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", viewport);
  vi.stubGlobal("Element", Label);
  vi.stubGlobal("getComputedStyle", () => ({ clipPath: "none", transform: "none", getPropertyValue: () => "#111" }));
  vi.spyOn(lettering, "print").mockImplementation(() => {});
  vi.spyOn(cipher, "measureRun").mockImplementation(element => {
    if (element === title) measurements.push("destination");
    return undefined;
  });
  vi.spyOn(cipher, "decipher").mockReturnValue(arrival);
  vi.spyOn(lettering, "types").mockImplementation(scope => {
    if (scope === menu && menu.hidden) return [];
    const text = scope === menu ? "index" : "other";
    measurements.push(text);
    return [{
      el: label as unknown as HTMLElement, text, x: 30, y: 80, w: 1, h: 1,
      font: "", tracking: "", colour: "",
    }];
  });
  const transfer = linkIndex(menu);
  const click = () => {
    menu.hidden = false;
    const event = Object.assign(new Event("click"), { button: 0 });
    Object.defineProperty(event, "target", { value: label });
    page.dispatchEvent(event);
    menu.hidden = true;
  };
  return { transfer, click, overlays, measurements, viewport, title, arrival };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("the Index freezes its row before navigation and reveals the destination on the main clock", () => {
  const { transfer, click, overlays, measurements, arrival } = mountTransfer();
  click();
  expect(measurements).toEqual(["index"]);
  expect(overlays.size).toBe(1);
  transfer.update(1000);
  transfer.update(1040);
  expect(measurements).toEqual(["index", "destination"]);
  expect(arrival.draw).toHaveBeenCalled();
  for (let frame = 2; frame <= 21; frame++) transfer.update(1000 + frame * 40);
  expect(overlays.size).toBe(0);
  expect(arrival.dispose).toHaveBeenCalledOnce();
  transfer.dispose();
});

test("a stale transfer disappears on rotation, title replacement, keyboard navigation or disposal", () => {
  const { transfer, click, overlays, viewport, title } = mountTransfer();
  click();
  viewport.innerWidth = 700;
  transfer.update(1000);
  expect(overlays.size).toBe(0);

  click();
  transfer.update(1100);
  title.isConnected = false;
  transfer.update(1116);
  expect(overlays.size).toBe(0);

  click();
  viewport.dispatchEvent(Object.assign(new Event("keydown"), { key: "Tab" }));
  expect(overlays.size).toBe(0);
  click();
  expect(overlays.size).toBe(1);
  transfer.dispose();
  click();
  expect(overlays.size).toBe(0);
});
