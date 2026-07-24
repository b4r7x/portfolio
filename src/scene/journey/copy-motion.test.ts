import { beforeEach, describe, expect, it } from "vitest";
import {
  parseJourneyPage,
  resetJourneyCopyMotion,
  resolveJourneyCopyMotion,
  resolveJourneyPageMotion,
  setJourneyPageWindows,
  setJourneyPinWindows,
} from "./copy-motion";

describe("parseJourneyPage", () => {
  it("accepts the two profile pages", () => {
    expect(parseJourneyPage("statement")).toBe("statement");
    expect(parseJourneyPage("record")).toBe("record");
  });

  it("rejects malformed or missing markup so the mask reads through", () => {
    expect(parseJourneyPage("statment")).toBeNull();
    expect(parseJourneyPage("")).toBeNull();
    expect(parseJourneyPage(undefined)).toBeNull();
    expect(parseJourneyPage(null)).toBeNull();
  });
});

describe("resolveJourneyCopyMotion", () => {
  beforeEach(() => {
    resetJourneyCopyMotion();
    setJourneyPinWindows(new Map());
  });

  it("keeps the active chapter fixed and fully visible", () => {
    expect(resolveJourneyCopyMotion(2, 2)).toEqual({ opacity: 1, offsetY: -0, settling: false });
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

  it("does not carry an in-flight owner latch into a fresh lifecycle", () => {
    expect(resolveJourneyCopyMotion(0, 0, false, 0).opacity).toBe(1);
    resolveJourneyCopyMotion(0.45, 0, false, 1_000);
    const ownerA = resolveJourneyCopyMotion(0.45, 0, false, 1_075);
    expect(ownerA.opacity).toBeGreaterThan(0);
    expect(ownerA.opacity).toBeLessThan(1);
    expect(ownerA.settling).toBe(true);

    resetJourneyCopyMotion();

    expect(resolveJourneyCopyMotion(0.41, 0, false, 1_076)).toEqual({
      opacity: 0,
      offsetY: -24,
      settling: false,
    });
  });

  it("gives the final moment a wider engage window on its own latch", () => {
    expect(resolveJourneyCopyMotion(7.52, 8, true, 0).opacity).toBe(1);
    expect(resolveJourneyCopyMotion(7.52, 8, false, 0).opacity).toBe(0);
    expect(resolveJourneyCopyMotion(7.52, 8, true, 1_000).opacity).toBe(1);
  });

  it("gives project beats a narrower window sized to their sticky pin travel", () => {
    // Index 4 is the first project moment (N5 pinned beat); index 1 is a
    // plain chapter. The same 0.3 distance shows the chapter but not the
    // project — project copy may only exist while its pin holds it still.
    expect(resolveJourneyCopyMotion(4.3, 4, false, 0).opacity).toBe(0);
    expect(resolveJourneyCopyMotion(1.3, 1, false, 0).opacity).toBe(1);
    resolveJourneyCopyMotion(4.18, 4, false, 1_000);
    expect(resolveJourneyCopyMotion(4.18, 4, false, 1_150).opacity).toBe(1);
  });

  it("holds a project latch across its own hysteresis window", () => {
    expect(resolveJourneyCopyMotion(4.2, 4, false, 0).opacity).toBe(1);
    expect(resolveJourneyCopyMotion(4.26, 4, false, 1_000).opacity).toBe(1);
    expect(resolveJourneyCopyMotion(4.3, 4, false, 2_000).opacity).toBe(1);
    expect(resolveJourneyCopyMotion(4.3, 4, false, 2_150).opacity).toBe(0);
  });

  it("gates a registered pin window on the measured pin, not the anchor distance", () => {
    // Asymmetric window as main.ts registers it: the pin starts well before
    // the anchor and ends well after; engaged bounds sit inside released.
    setJourneyPinWindows(new Map([
      [4, { releaseLow: 3.8, engageLow: 3.85, engageHigh: 4.4, releaseHigh: 4.45 }],
    ]));
    // Inside the fallback project distance (0.18 < 0.22) but before the pin.
    expect(resolveJourneyCopyMotion(3.82, 4, false, 0).opacity).toBe(0);
    resolveJourneyCopyMotion(3.9, 4, false, 1_000);
    expect(resolveJourneyCopyMotion(3.9, 4, false, 1_150).opacity).toBe(1);
    // Riding out past the pin end releases even though the plain-chapter
    // window (0.46 > 0.44) only just would.
    resolveJourneyCopyMotion(4.46, 4, false, 2_000);
    expect(resolveJourneyCopyMotion(4.46, 4, false, 2_150).opacity).toBe(0);
  });

  it("holds a registered pin latch across its hysteresis band", () => {
    setJourneyPinWindows(new Map([
      [4, { releaseLow: 3.8, engageLow: 3.85, engageHigh: 4.4, releaseHigh: 4.45 }],
    ]));
    expect(resolveJourneyCopyMotion(4, 4, false, 0).opacity).toBe(1);
    expect(resolveJourneyCopyMotion(4.43, 4, false, 1_000).opacity).toBe(1);

    resetJourneyCopyMotion();
    expect(resolveJourneyCopyMotion(4.43, 4, false, 0).opacity).toBe(0);
  });

  it("engages a zero-low-edge window at position 0 (the hero opens the page)", () => {
    // The hero copy's window opens at the pin start: engageLow 0 and a releaseLow
    // that resolves below zero, so the copy is inked from the very first frame
    // (through the intro lock) and only releases at its own engageHigh.
    setJourneyPinWindows(new Map([
      [0, { releaseLow: -1, engageLow: 0, engageHigh: 0.25, releaseHigh: 0.27 }],
    ]));
    expect(resolveJourneyCopyMotion(0, 0, false, 0).opacity).toBe(1);
    // Riding out past the pin end releases in place.
    resolveJourneyCopyMotion(0.3, 0, false, 1_000);
    expect(resolveJourneyCopyMotion(0.3, 0, false, 1_150).opacity).toBe(0);
  });

  it("nudges a released pin window by at most the pinned exit distance", () => {
    // A registered pin window fades a composition that stands still, so its
    // exit shift is smaller than the plain-chapter 24px — a full-viewport block
    // sliding 24px reads as a jump. Ink it in place, then ride out past the pin.
    setJourneyPinWindows(new Map([
      [4, { releaseLow: 3.8, engageLow: 3.85, engageHigh: 4.4, releaseHigh: 4.45 }],
    ]));
    expect(resolveJourneyCopyMotion(4, 4, false, 0).opacity).toBe(1);
    resolveJourneyCopyMotion(4.46, 4, false, 1_000);
    const mid = resolveJourneyCopyMotion(4.46, 4, false, 1_075);
    expect(mid.opacity).toBeGreaterThan(0);
    expect(mid.opacity).toBeLessThan(1);
    expect(Math.abs(mid.offsetY)).toBeLessThanOrEqual(10);
    // Fully released, the nudge rests at the pinned exit distance, not 24.
    const out = resolveJourneyCopyMotion(4.46, 4, false, 1_150);
    expect(out.opacity).toBe(0);
    expect(Math.abs(out.offsetY)).toBe(10);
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

describe("resolveJourneyPageMotion", () => {
  // The about-hold page windows as main.ts registers them: statement holds
  // the first stretch past the morph beat, the record takes the tail, a
  // copy-free seam between them.
  const aboutPages = new Map([
    ["1:statement", { releaseLow: 0.58, engageLow: 0.6, engageHigh: 0.78, releaseHigh: 0.8 }],
    ["1:record", { releaseLow: 0.84, engageLow: 0.86, engageHigh: 1.3, releaseHigh: 1.32 }],
  ]);

  beforeEach(() => {
    resetJourneyCopyMotion();
    setJourneyPinWindows(new Map());
    setJourneyPageWindows(new Map());
  });

  it("passes through at full ink without a registered window", () => {
    // Desktop, fallback and the pre-ready boot never register page windows;
    // the pages must read as plain parts of the journey body there.
    expect(resolveJourneyPageMotion(1, 1, "statement", 0))
      .toEqual({ opacity: 1, offsetY: 0, settling: false });
  });

  it("gates a page on its registered window with the settle tween", () => {
    setJourneyPageWindows(aboutPages);
    expect(resolveJourneyPageMotion(0.5, 1, "statement", 0).opacity).toBe(0);
    resolveJourneyPageMotion(0.62, 1, "statement", 1_000);
    expect(resolveJourneyPageMotion(0.62, 1, "statement", 1_150).opacity).toBe(1);
    resolveJourneyPageMotion(0.82, 1, "statement", 2_000);
    expect(resolveJourneyPageMotion(0.82, 1, "statement", 2_150).opacity).toBe(0);
  });

  it("latches pages independently of the journey body", () => {
    setJourneyPageWindows(aboutPages);
    expect(resolveJourneyCopyMotion(0.9, 1, false, 0).opacity).toBe(1);
    expect(resolveJourneyPageMotion(0.9, 1, "statement", 0).opacity).toBe(0);
    expect(resolveJourneyPageMotion(0.9, 1, "record", 0).opacity).toBe(1);
  });

  it("never shows both pages together across the hold", () => {
    setJourneyPageWindows(aboutPages);
    for (let step = 0; step <= 140; step += 1) {
      const position = 0.4 + step / 100;
      const now = step * 1_000;
      const statement = resolveJourneyPageMotion(position, 1, "statement", now);
      const record = resolveJourneyPageMotion(position, 1, "record", now);
      expect(statement.opacity > 0 && record.opacity > 0).toBe(false);
    }
  });
});
