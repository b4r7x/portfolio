import { afterEach, expect, test, vi } from "vitest";
import { interference } from "./interference";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function timeline() {
  vi.stubGlobal("document", { hidden: false, documentElement: { dataset: { ready: "true" } } });
  vi.stubGlobal("innerWidth", 1440);
  vi.stubGlobal("innerHeight", 900);
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  const draw = interference();
  let time = 0;
  return (frames: number, quiet = true, scene = 7) => {
    const samples = [];
    for (let i = 0; i < frames; i++) {
      const { idlePhase } = draw(time, scene, quiet, 600, 450, 1);
      samples.push(idlePhase[0]);
      time += 1 / 120;
    }
    return samples;
  };
}

test("activity delays idle glitches and then fades an existing one within a tenth of a second", () => {
  const draw = timeline();
  expect(Math.max(...draw(480, false))).toBe(0);
  expect(Math.max(...draw(220))).toBe(0);
  expect(Math.max(...draw(50))).toBeGreaterThan(0.9);
  const interrupted = draw(14, false);
  expect(interrupted[0]).toBeGreaterThan(0);
  expect(interrupted.at(-1)).toBe(0);
});

test("a new scene clears the old glitch immediately and waits for the camera to settle", () => {
  const draw = timeline();
  expect(draw(270).at(-1)).toBeGreaterThan(0.9);
  expect(Math.max(...draw(175, true, 2))).toBe(0);
  expect(Math.max(...draw(120, true, 2))).toBeGreaterThan(0);
});
