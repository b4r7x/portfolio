import { beforeEach, describe, expect, it } from "vitest";
import {
  resetJourneyCopyMotion,
  resolveJourneyCopyMotion,
} from "../../src/experience/journey-copy-motion";

describe("resolveJourneyCopyMotion", () => {
  beforeEach(() => {
    resetJourneyCopyMotion();
  });

  it("keeps the active chapter fixed and fully visible", () => {
    expect(resolveJourneyCopyMotion(2, 2)).toEqual({ opacity: 1, offsetY: -0 });
  });

  it("clears outgoing and incoming copy around a theme transition", () => {
    const outgoing = resolveJourneyCopyMotion(0.5, 0);
    const incoming = resolveJourneyCopyMotion(0.5, 1);

    expect(outgoing.opacity).toBe(0);
    expect(outgoing.offsetY).toBe(-24);
    expect(incoming.opacity).toBe(0);
    expect(incoming.offsetY).toBe(24);
  });

  it("tweens fully out within 150ms of a release crossing, regardless of resting position", () => {
    expect(resolveJourneyCopyMotion(0, 0, false, 0).opacity).toBe(1);
    expect(resolveJourneyCopyMotion(0.45, 0, false, 1_000).opacity).toBe(1);

    const mid = resolveJourneyCopyMotion(0.45, 0, false, 1_075);
    expect(mid.opacity).toBeGreaterThan(0);
    expect(mid.opacity).toBeLessThan(1);
    expect(mid.offsetY).toBeLessThan(0);

    expect(resolveJourneyCopyMotion(0.45, 0, false, 1_150).opacity).toBe(0);
  });

  it("holds the latched state across the hysteresis window", () => {
    expect(resolveJourneyCopyMotion(0, 0, false, 0).opacity).toBe(1);
    expect(resolveJourneyCopyMotion(0.41, 0, false, 1_000).opacity).toBe(1);

    resetJourneyCopyMotion();
    expect(resolveJourneyCopyMotion(0.41, 0, false, 0).opacity).toBe(0);
  });

  it("re-latches from the displayed value on scroll reversal without a pop", () => {
    resolveJourneyCopyMotion(0, 0, false, 0);
    resolveJourneyCopyMotion(0.45, 0, false, 1_000);
    const beforeReversal = resolveJourneyCopyMotion(0.45, 0, false, 1_075).opacity;

    const atReversal = resolveJourneyCopyMotion(0.2, 0, false, 1_075).opacity;
    expect(atReversal).toBeCloseTo(beforeReversal, 10);
    expect(resolveJourneyCopyMotion(0.2, 0, false, 1_225).opacity).toBe(1);
  });

  it("gives the final moment a wider engage window on its own latch", () => {
    expect(resolveJourneyCopyMotion(7.52, 8, true, 0).opacity).toBe(1);
    expect(resolveJourneyCopyMotion(7.52, 8, false, 0).opacity).toBe(0);
    expect(resolveJourneyCopyMotion(7.52, 8, true, 1_000).opacity).toBe(1);
  });

  it("never shows adjacent chapters together while scrubbing", () => {
    for (let step = 0; step <= 100; step += 1) {
      const position = step / 100;
      const now = step * 1_000;
      const outgoing = resolveJourneyCopyMotion(position, 0, false, now);
      const incoming = resolveJourneyCopyMotion(position, 1, false, now);
      expect(outgoing.opacity > 0 && incoming.opacity > 0).toBe(false);
    }
  });
});
