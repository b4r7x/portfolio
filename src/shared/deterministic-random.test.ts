import { describe, expect, it } from "vitest";
import { createSeededRandom } from "./deterministic-random";

function draw(seed: number, count: number): number[] {
  const next = createSeededRandom(seed);
  return Array.from({ length: count }, () => next());
}

describe("createSeededRandom", () => {
  it("reproduces the committed mulberry32 vector for seed 1", () => {
    expect(draw(1, 8)).toEqual([
      0.6270739405881613,
      0.002735721180215478,
      0.5274470399599522,
      0.9810509674716741,
      0.9683778982143849,
      0.281103502959013,
      0.6128388606011868,
      0.7207431411370635,
    ]);
  });

  it("reproduces the committed vector for a large 32-bit seed", () => {
    expect(draw(0x9e37_79b9, 8)).toEqual([
      0.3588899802416563,
      0.10590326134115458,
      0.675290479324758,
      0.9179345588199794,
      0.10157715040259063,
      0.30100292386487126,
      0.02499035419896245,
      0.4663846483454108,
    ]);
  });

  it("stays in the unit interval and repeats exactly for a given seed", () => {
    const values = draw(41, 200);
    for (const value of values) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    expect(draw(41, 200)).toEqual(values);
  });
});
