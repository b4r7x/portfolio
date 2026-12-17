import { afterEach, expect, it, vi } from "vitest";
import { stride, ticks } from "./analysis";
import { createMotion } from "./motion";

afterEach(() => {
  vi.restoreAllMocks();
});

it("interpolates stems while keeping the kick phase discrete and stereo bass independent", () => {
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const { sound, project } = createMotion();
  const data = new Uint8Array(2 * stride);
  data[0] = 255;
  data[6] = data[stride + 6] = 255;
  data[7] = 23;
  data[stride + 7] = 211;
  data[17] = data[stride + 17] = 1;
  data[19] = data[stride + 19] = 255;
  data[20] = data[stride + 20] = 128;
  data[22] = data[stride + 22] = 255;

  project(data, 0, true, false, 0);
  now = 304;
  project(data, 0.5 / ticks, true, false, 0);
  expect(sound.stems[0]).toBeCloseTo(0.83 / 2);
  expect(sound.beat[2]).toBe(1);
  expect(sound.beat[3]).toBeCloseTo(23 / 255);
  expect(sound.phrase[2]).toBeCloseTo(-0.83);
  expect(sound.bassField[0]).toBeCloseTo(1);
  expect(sound.bassField[1]).toBeCloseTo(128 / 255);
  expect(sound.bassField[2]).toBe(0);
  expect(sound.bassField[3]).toBeGreaterThan(0);
});

it("carries a seek across 394 ms and takes the echo from a kick 150 ms earlier", () => {
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const { sound, project, bridge } = createMotion();
  const data = new Uint8Array(10 * stride);
  data[0] = data[12] = 255;
  project(data, 0, true, false, 1);
  now = 304;
  project(data, 0, true, false, 1);
  expect(sound.stems[0]).toBeCloseTo(0.83);
  expect(sound.score[0]).toBe(1);
  expect(sound.phrase[1]).toBe(0);

  bridge();
  now += 16;
  project(data, 0.15, true, false, 1);
  expect(sound.stems[0]).toBeGreaterThan(0);
  expect(sound.stems[0]).toBeLessThan(0.83);
  now += 378;
  project(data, 0.15, true, false, 1);
  expect(sound.stems[0]).toBe(0);
  expect(sound.phrase[1]).toBeCloseTo(0.83);

  project(data, 0.15, true, true, 1);
  for (const channel of Object.values(sound)) expect(channel).toEqual([0, 0, 0, 0]);
});
