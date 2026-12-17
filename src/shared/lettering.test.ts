import { afterEach, expect, it, vi } from "vitest";
import { cancelDecode, decode, drawDecode } from "./lettering";

afterEach(() => {
  cancelDecode();
  vi.unstubAllGlobals();
});

function heading() {
  const signs: string[] = [];
  const overlays = new Set<object>();
  const classes = new Set<string>();
  const text = { nodeType: 3, textContent: "A V" };
  const element = {
    dataset: {},
    offsetWidth: 42,
    firstChild: text,
    classList: { add: (name: string) => classes.add(name), remove: (name: string) => classes.delete(name) },
    append: (canvas: object) => overlays.add(canvas),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 42, height: 24 }),
  };
  vi.stubGlobal("document", {
    documentElement: { classList: { contains: () => false } },
    createRange: () => ({
      setStart() {},
      setEnd() {},
      getBoundingClientRect: element.getBoundingClientRect,
    }),
    createElement: () => ({
      style: {},
      setAttribute() {},
      getContext: () => ({
        scale() {},
        clearRect() { signs.length = 0; },
        fillRect() {},
        fillText(sign: string) { signs.push(sign); },
      }),
      get isConnected() { return overlays.has(this); },
      remove() { overlays.delete(this); },
    }),
  });
  const motion = { matches: false };
  vi.stubGlobal("matchMedia", () => motion);
  vi.stubGlobal("Node", { TEXT_NODE: 3 });
  vi.stubGlobal("devicePixelRatio", 2);
  vi.stubGlobal("getComputedStyle", () => ({ fontSize: "16px", getPropertyValue: () => "black" }));
  vi.stubGlobal("performance", { now: () => 100 });
  const scope = { querySelectorAll: () => [element] } as unknown as HTMLElement;
  return { scope, motion, overlays, signs, classes, text };
}

it("draws the first signs synchronously and never changes the native text or its spaces", () => {
  const { scope, signs, text } = heading();
  decode(scope, 1000);
  expect(signs).toEqual(["+", "<"]);
  drawDecode(96);
  expect(signs).toEqual(["+", "<"]);
  drawDecode(148);
  expect(signs).toEqual(["/", "+"]);
  expect(text.textContent).toBe("A V");
});

it("replaces a pending reveal and clears its overlay at the new deadline", () => {
  const { scope, overlays, classes } = heading();
  decode(scope, 1000);
  decode(scope, 200);
  expect(overlays.size).toBe(1);
  drawDecode(301);
  expect(overlays.size).toBe(0);
  expect(classes.size).toBe(0);
});

it("skips reduced-motion reveals and removes active ink immediately on cancellation", () => {
  const { scope, overlays, motion } = heading();
  motion.matches = true;
  decode(scope);
  expect(overlays.size).toBe(0);
  motion.matches = false;
  decode(scope);
  expect(overlays.size).toBe(1);
  cancelDecode();
  expect(overlays.size).toBe(0);
});
