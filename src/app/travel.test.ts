import { afterEach, expect, test, vi } from "vitest";
import { disposeScrollEngine, positionPage, sampleScroll, scroll, scrollJumpCount } from "../shared/page-scroll";
import { total } from "../shared/projects";
import { end } from "./journey";
import { pageScale } from "./travel";
import { workAt } from "../shared/scene-stops";

afterEach(() => {
  disposeScrollEngine();
  vi.unstubAllGlobals();
});

test.each([true, false])("physical scrolling round-trips through Work and Contact (reduced = %s)", reduced => {
  const scale = pageScale(reduced);
  const last = workAt + total - 1;
  for (const stop of [0, workAt - 0.1, workAt, workAt + 0.3, last - 0.2, last, last + 0.1, end]) {
    expect(scale.sight(scale.ground(stop))).toBeCloseTo(stop, 10);
  }
  expect(scale.ground(workAt) - scale.ground(workAt - 1)).toBeCloseTo(1);
  expect(scale.ground(workAt + 1) - scale.ground(workAt)).toBeCloseTo(reduced ? 1 : 1.48);
  expect(scale.ground(last + 1) - scale.ground(last)).toBeCloseTo(1);
});

test("navigation moves the record without tearing text, while a resize resets velocity", () => {
  const viewport = { scrollY: 0, scrollTo({ top }: ScrollToOptions) { viewport.scrollY = top!; } };
  vi.stubGlobal("window", viewport);
  sampleScroll(0, 0, false);
  const initial = scrollJumpCount();
  positionPage(1200, "travel");
  sampleScroll(16, 1 / 60, false);
  expect(scrollJumpCount()).toBeGreaterThan(initial);
  expect(scroll.env).toBeCloseTo(0.22);
  expect(scroll.dir).toBe(1);
  positionPage(400, "travel");
  sampleScroll(32, 1 / 60, false);
  expect(scroll.dir).toBe(-1);
  expect(scroll.env).toBeGreaterThan(0.22);
  positionPage(1600, "resize");
  sampleScroll(48, 1 / 60, false);
  expect(scroll.env).toBe(0);
  expect(scroll.v).toBe(0);
  viewport.scrollY = 2500;
  sampleScroll(64, 1 / 60, true);
  expect(scroll.env).toBe(0);
});
