import { describe, expect, test } from "vitest";
import { advanceTear, createTearEnvelope } from "./tear-envelope";

function scrolling(hz: number) {
  const envelope = createTearEnvelope();
  let tick = 0;
  return (velocity: number, wheelQuiet: number | null = null) =>
    advanceTear(envelope, { velocity, wheelQuiet, now: tick++ / hz, delta: 1 / hz });
}

describe("scrolling type", () => {
  test("the split is bounded and has the same attack and release at 60 and 120 Hz", () => {
    const run = (hz: number) => {
      const sample = scrolling(hz);
      const accelerating = Array.from({ length: hz / 2 }, () => sample(-6000));
      const coasting = Array.from({ length: hz / 2 }, () => sample(-1000));
      const resting = Array.from({ length: hz * 2 }, () => sample(0));
      const peak = accelerating.at(-1)!;
      expect(peak.amount).toBeGreaterThan(0.39);
      expect(peak.amount).toBeLessThanOrEqual(0.4);
      expect(peak.direction).toBeLessThan(0);
      expect(resting.at(-1)?.amount).toBe(0);
      expect(resting.every(frame => frame.snap === 0)).toBe(true);
      return coasting.at(-1)!.amount;
    };
    expect(run(120)).toBeCloseTo(run(60), 8);
  });

  test("a hard stop snaps the text to glyphs and fades over half a second", () => {
    const sample = scrolling(120);
    for (let i = 0; i < 20; i++) sample(6000);
    const stop = Array.from({ length: 61 }, () => sample(0));
    expect(stop[0].snap).toBe(1);
    expect(stop[30].snap).toBeCloseTo(0.25);
    expect(stop[60].snap).toBe(0);
  });

  test("a wheel fling snaps once after 100 ms of silence while the page is still gliding", () => {
    for (const hz of [60, 120]) {
      const sample = scrolling(hz);
      for (let i = 0; i < hz / 6; i++) sample(5000, 0);
      const glide = Array.from({ length: hz }, (_, i) => sample(3000, (i + 1) / hz));
      expect(glide.findIndex(frame => frame.snap === 1)).toBe(hz / 10 - 1);
      expect(glide.filter((frame, i) => frame.snap > (glide[i - 1]?.snap ?? 0))).toHaveLength(1);
      expect(glide.at(-1)?.snap).toBe(0);
    }
  });

  test("small wheel pulses, engine travel without input and source changes never trigger a snap", () => {
    const sample = scrolling(60);
    // Each wheel notch extends the target before the engine advances one
    // tenth of the remaining distance. Short speed peaks overlap.
    let remaining = 0;
    for (let i = 0; i < 90; i++) {
      if (i % 7 === 0) remaining += 240;
      const step = remaining * 0.1;
      remaining -= step;
      expect(sample(step * 60, (i % 7) / 60).snap).toBe(0);
    }
    for (let i = 0; i < 30; i++) expect(sample(6000, Infinity).snap).toBe(0);
    sample(6000, 0);
    expect(sample(0).snap).toBe(0);
    sample(6000);
    expect(sample(0, 0.1).snap).toBe(0);
  });
});
