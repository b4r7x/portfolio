import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { resetJourneyCopyMotion } from "./copy-motion";
import { createJourneyController } from "./controller";

function styleBag() {
  return {
    opacity: "",
    transform: "",
    clipPath: "",
    willChange: "",
    pointerEvents: "",
    removeProperty(name: string) {
      if (name === "opacity") this.opacity = "";
      if (name === "transform") this.transform = "";
      if (name === "clip-path") this.clipPath = "";
      if (name === "will-change") this.willChange = "";
      if (name === "pointer-events") this.pointerEvents = "";
    },
  };
}

function plainNode() {
  const copy = {
    classList: { contains: () => false },
    style: styleBag(),
    matches: () => false,
    querySelector: () => null,
  };
  return {
    id: "",
    matches: () => false,
    querySelector: (selector: string) =>
      selector.includes("data-journey-copy") ? copy : null,
    getBoundingClientRect: () => ({
      top: 0, height: 240, width: 320, left: 0, right: 320, bottom: 240,
    }),
  } as unknown as HTMLElement;
}

function copyElement(className = "") {
  const style = {
    opacity: "",
    transform: "",
    clipPath: "",
    willChange: "",
    pointerEvents: "",
    removeProperty(name: string) {
      if (name === "opacity") this.opacity = "";
      if (name === "transform") this.transform = "";
      if (name === "clip-path") this.clipPath = "";
      if (name === "will-change") this.willChange = "";
      if (name === "pointer-events") this.pointerEvents = "";
    },
  };
  return {
    classList: { contains: (name: string) => name === className },
    style,
    children: [],
    // The live ride guard reads the body rect each frame; mirror the inline
    // transform the controller wrote so a parked fixture reports zero drift.
    getBoundingClientRect() {
      const match = /, (-?[\d.]+)px/.exec(style.transform);
      return { top: match === null ? 0 : Number(match[1]) };
    },
    matches: () => false,
    querySelector: () => null,
  } as unknown as HTMLElement;
}

function journeyNode(copy: HTMLElement, id = "") {
  return {
    id,
    offsetHeight: 480,
    matches: (selector: string) => selector === ".work-intro, .project" ? false : false,
    querySelector: (selector: string) =>
      selector.includes("data-journey-copy") ? copy : null,
    getBoundingClientRect: () => ({
      top: 120,
      height: 240,
      width: 320,
      left: 0,
      right: 320,
      bottom: 360,
    }),
  } as unknown as HTMLElement;
}

describe("createJourneyController", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { querySelector: () => null });
    vi.stubGlobal("getComputedStyle", () => ({ position: "static" }));
  });

  // 2026-08-18: restore in cleanup, not at a test's tail — a tail restore is
  // skipped when an assertion throws, and a leaked frozen performance clock
  // turns one failure into a cascade across the rest of the file.
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("reduced motion snaps state position to integer beats", () => {
    const nodes = [journeyNode(copyElement()), journeyNode(copyElement()), journeyNode(copyElement())];
    const handle = createJourneyController({ nodes });
    handle.measure({
      scrollY: 500,
      viewportWidth: 1_280,
      viewportHeight: 800,
      maximumScroll: 6_000,
      mobile: false,
    });

    const frame = handle.update({
      scrollPosition: 2_500,
      introReveal: 1,
      mobile: false,
      reducedMotion: true,
    });

    expect(Number.isInteger(frame.statePosition)).toBe(true);
    expect(frame.copySettling).toBe(false);
  });

  test("clears journey copy styles when reduced motion becomes active mid-scroll", () => {
    const copy = copyElement();
    const nodes = [journeyNode(copy), journeyNode(copyElement())];
    const handle = createJourneyController({ nodes });
    handle.measure({
      scrollY: 400,
      viewportWidth: 1_280,
      viewportHeight: 800,
      maximumScroll: 4_000,
      mobile: false,
    });
    handle.update({
      scrollPosition: 900,
      introReveal: 1,
      mobile: false,
      reducedMotion: false,
    });
    expect(copy.style.opacity).not.toBe("");
    handle.update({
      scrollPosition: 900,
      introReveal: 1,
      mobile: false,
      reducedMotion: true,
    });
    expect(copy.style.opacity).toBe("");
    expect(copy.style.transform).toBe("");
  });

  test("reset and dispose clear published frame and ignore later measure", () => {
    const nodes = [journeyNode(copyElement())];
    const handle = createJourneyController({ nodes });
    handle.measure({
      scrollY: 0,
      viewportWidth: 800,
      viewportHeight: 600,
      maximumScroll: 1_000,
      mobile: false,
    });
    handle.update({
      scrollPosition: 200,
      introReveal: 0.5,
      mobile: false,
      reducedMotion: false,
    });

    handle.reset();
    const afterReset = handle.update({
      scrollPosition: 0,
      introReveal: 1,
      mobile: false,
      reducedMotion: false,
    });
    expect(afterReset).toMatchObject({
      statePosition: 0,
      copySettling: false,
      beatHolds: { about: 0, instrument: 0, work: 0 },
    });

    handle.dispose();
    handle.measure({
      scrollY: 0,
      viewportWidth: 800,
      viewportHeight: 600,
      maximumScroll: 1_000,
      mobile: false,
    });
    const afterDispose = handle.update({
      scrollPosition: 900,
      introReveal: 1,
      mobile: false,
      reducedMotion: false,
    });
    expect(afterDispose.statePosition).toBe(0);
  });

  test("registers the mobile profile pages and hands the about hold between statement and record", () => {
    class CascadeElement {
      style = styleBag();
      children: CascadeElement[] = [];
      classList = { contains: () => false };
      dataset: Record<string, string | undefined> = {};
      querySelector(): null {
        return null;
      }
    }
    vi.stubGlobal("HTMLElement", CascadeElement);
    const statementRow = new CascadeElement();
    const statement = new CascadeElement();
    statement.children.push(statementRow);
    const recordRow = new CascadeElement();
    const record = new CascadeElement();
    record.children.push(recordRow);
    const profileStyle = styleBag();
    const profileCopy = {
      classList: { contains: (name: string) => name === "chapter-copy--profile" },
      style: profileStyle,
      offsetHeight: 800,
      // A stuck body reports its DISPLACED offsetTop (Chrome); the pin must be
      // derived from the container's flow geometry, never from this value.
      offsetTop: 999_999,
      parentElement: {
        offsetHeight: 4_000,
        clientHeight: 4_000,
        getBoundingClientRect: () => ({ top: 1_500 }),
      },
      getBoundingClientRect() {
        const match = /, (-?[\d.]+)px/.exec(profileStyle.transform);
        return { top: match === null ? 0 : Number(match[1]) };
      },
      matches: () => false,
      querySelector: (selector: string) => {
        if (selector === ".profile-statement") return statement;
        if (selector === ".profile-record") return record;
        return null;
      },
    } as unknown as HTMLElement;
    const profileNode = {
      id: "profile",
      matches: () => false,
      querySelector: (selector: string) =>
        selector.includes("data-journey-copy") || selector.includes("chapter-copy--profile")
          ? profileCopy
          : null,
      getBoundingClientRect: () => ({
        top: 1_500, height: 800, width: 320, left: 0, right: 320, bottom: 2_300,
      }),
    } as unknown as HTMLElement;

    vi.stubGlobal("getComputedStyle", () => ({
      position: "sticky", display: "grid", top: "0px", paddingTop: "0px",
    }));

    // scrollY 500 + container rect top 1500 = pin flow top 2000: the window
    // math below only holds if measure() reads the container, not the body.
    const handle = createJourneyController({ nodes: [plainNode(), profileNode, plainNode()] });
    handle.measure({
      scrollY: 500,
      viewportWidth: 500,
      viewportHeight: 800,
      maximumScroll: 6_000,
      mobile: true,
    });

    let chaseClock = 0;
    const observe = (scrollPosition: number, mobile: boolean) => {
      resetJourneyCopyMotion();
      // The cascaded ink chases its target on the frame clock; step it until
      // the chase has converged so assertions read the settled state.
      let frame = handle.update({
        scrollPosition, nowMs: chaseClock, introReveal: 1, mobile, reducedMotion: false,
      });
      for (let step = 0; step < 60; step += 1) {
        chaseClock += 50;
        frame = handle.update({
          scrollPosition, nowMs: chaseClock, introReveal: 1, mobile, reducedMotion: false,
        });
      }
      return frame;
    };

    // Inside the statement sub-window: statement is inked and interactive, the
    // record page is dark and inert, and the mobile about hold is engaged.
    const atStatement = observe(3_700, true);
    expect(statement.style.opacity).toBe("1.000");
    expect(record.style.opacity).toBe("0.000");
    expect(statement.style.pointerEvents).not.toBe("none");
    expect(record.style.pointerEvents).toBe("none");
    expect(atStatement.beatHolds.about).toBeGreaterThan(0);
    expect(recordRow.style.opacity).not.toBe("");
    // Rows stagger by ink alone (2026-08-18, no-slide law): no transform or
    // mask is ever written for a profile crossing to strand.
    expect(recordRow.style.transform).toBe("");
    expect(recordRow.style.clipPath).toBe("");

    // Scrolling into the record sub-window swaps the visible page.
    const atRecord = observe(4_700, true);
    expect(statement.style.opacity).toBe("0.000");
    expect(record.style.opacity).toBe("1.000");
    expect(atRecord.beatHolds.about).toBeGreaterThan(0);

    // Below the measured hold window the about hold has released.
    expect(observe(2_200, true).beatHolds.about).toBe(0);

    // The desktop path clears mobile-only row effects and never publishes the
    // mobile about hold.
    expect(observe(3_700, false).beatHolds.about).toBe(0);
    expect(statementRow.style.opacity).toBe("");
    expect(statementRow.style.transform).toBe("");
    expect(statementRow.style.clipPath).toBe("");
    expect(recordRow.style.opacity).toBe("");
    expect(recordRow.style.transform).toBe("");
    expect(recordRow.style.clipPath).toBe("");
  });

  test("crossing the viewport seam re-derives the profile pages instead of stranding their mobile ink", () => {
    class CascadeElement {
      style = styleBag();
      children: CascadeElement[] = [];
      classList = { contains: () => false };
      dataset: Record<string, string | undefined> = {};
      querySelector(): null {
        return null;
      }
    }
    vi.stubGlobal("HTMLElement", CascadeElement);
    const statement = new CascadeElement();
    statement.children.push(new CascadeElement());
    const record = new CascadeElement();
    record.children.push(new CascadeElement());
    const profileStyle = styleBag();
    const profileCopy = {
      classList: { contains: (name: string) => name === "chapter-copy--profile" },
      style: profileStyle,
      offsetHeight: 800,
      parentElement: {
        offsetHeight: 4_000,
        clientHeight: 4_000,
        getBoundingClientRect: () => ({ top: 1_500 }),
      },
      getBoundingClientRect() {
        const match = /, (-?[\d.]+)px/.exec(profileStyle.transform);
        return { top: match === null ? 0 : Number(match[1]) };
      },
      matches: () => false,
      querySelector: (selector: string) => {
        if (selector === ".profile-statement") return statement;
        if (selector === ".profile-record") return record;
        return null;
      },
    } as unknown as HTMLElement;
    const profileNode = {
      id: "profile",
      matches: () => false,
      querySelector: (selector: string) =>
        selector.includes("data-journey-copy") || selector.includes("chapter-copy--profile")
          ? profileCopy
          : null,
      getBoundingClientRect: () => ({
        top: 1_500, height: 800, width: 320, left: 0, right: 320, bottom: 2_300,
      }),
    } as unknown as HTMLElement;
    // The page sub-windows only exist on the mobile profile: the grid overlay
    // that creates them is mobile-only CSS, so the seam crossing swaps display.
    let display = "grid";
    vi.stubGlobal("getComputedStyle", () => ({
      position: "sticky", display, top: "0px", paddingTop: "0px",
    }));

    const handle = createJourneyController({ nodes: [plainNode(), profileNode, plainNode()] });
    const measure = (mobile: boolean) => {
      display = mobile ? "grid" : "block";
      handle.measure({
        scrollY: 500,
        viewportWidth: mobile ? 390 : 1_440,
        viewportHeight: mobile ? 844 : 900,
        maximumScroll: 6_000,
        mobile,
      });
    };
    let chaseClock = 0;
    const observe = (scrollPosition: number, mobile: boolean) => {
      resetJourneyCopyMotion();
      for (let step = 0; step <= 60; step += 1) {
        handle.update({
          scrollPosition, nowMs: chaseClock, introReveal: 1, mobile, reducedMotion: false,
        });
        chaseClock += 50;
      }
    };

    // Mobile at the hero: both pages are outside their sub-windows, so the
    // page writer inks them dark — the exact frames a resize then strands.
    measure(true);
    observe(0, true);
    expect(statement.style.opacity).toBe("0.000");
    expect(record.style.opacity).toBe("0.000");

    // Crossing to desktop re-measures the sub-windows away; the dead writer
    // must hand the pages back to the stylesheet or the about copy keeps the
    // mobile frames' opacity 0 forever, at every scroll position.
    measure(false);
    observe(0, false);
    expect(statement.style.opacity).toBe("");
    expect(statement.style.transform).toBe("");
    expect(statement.style.willChange).toBe("");
    expect(statement.style.pointerEvents).toBe("");
    expect(record.style.opacity).toBe("");
    // The journey gate above the pages keeps its own writer on desktop.
    expect(profileCopy.style.opacity).not.toBe("");

    // Back across the seam the pages re-derive from the fresh windows: inside
    // the statement sub-window the statement inks and the record stays dark.
    measure(true);
    observe(3_700, true);
    expect(statement.style.opacity).toBe("1.000");
    expect(record.style.opacity).toBe("0.000");

    // And the second crossing to desktop releases them again.
    measure(false);
    observe(3_700, false);
    expect(statement.style.opacity).toBe("");
    expect(record.style.opacity).toBe("");
  });

  test("crossing the viewport seam drops the live guard of a body pinned on one profile only", () => {
    // The hero copy is sticky on mobile and static on desktop, so a seam
    // crossing removes it from the measured pin set mid-session. Its live
    // displacement factor is a per-frame reading, not a latch: one left at 0
    // by the mobile pin must not keep multiplying the desktop hero to nothing.
    const heroStyle = styleBag();
    let displaced = false;
    const heroCopy = {
      classList: { contains: (name: string) => name === "chapter-copy--hero" },
      style: heroStyle,
      offsetHeight: 400,
      parentElement: {
        offsetHeight: 2_000,
        clientHeight: 2_000,
        getBoundingClientRect: () => ({ top: 0 }),
      },
      children: [],
      // A stuck body rides once the pin releases: report a large sticky
      // displacement while the mobile phase is scrolled past the hero.
      getBoundingClientRect: () => ({ top: displaced ? 400 : 0 }),
      matches: () => false,
      querySelector: () => null,
    } as unknown as HTMLElement;
    const heroNode = {
      id: "hero",
      matches: () => false,
      querySelector: (selector: string) =>
        selector.includes("data-journey-copy") || selector.includes("chapter-copy--hero")
          ? heroCopy
          : null,
      getBoundingClientRect: () => ({
        top: 0, height: 2_000, width: 390, left: 0, right: 390, bottom: 2_000,
      }),
    } as unknown as HTMLElement;
    let position = "sticky";
    vi.stubGlobal("getComputedStyle", () => ({
      position, display: "block", top: "0px", paddingTop: "0px",
    }));

    const handle = createJourneyController({ nodes: [heroNode, plainNode(), plainNode()] });
    const measure = (mobile: boolean) => {
      position = mobile ? "sticky" : "static";
      handle.measure({
        scrollY: 0,
        viewportWidth: mobile ? 390 : 1_440,
        viewportHeight: mobile ? 844 : 900,
        maximumScroll: 6_000,
        mobile,
      });
    };

    // Mobile, scrolled past the hero with the released body riding: the live
    // guard reads the displacement and holds the hero dark.
    measure(true);
    resetJourneyCopyMotion();
    displaced = true;
    handle.update({ scrollPosition: 3_000, introReveal: 1, mobile: true, reducedMotion: false });
    expect(heroCopy.style.opacity).toBe("0.000");

    // Crossing to desktop un-pins the hero. Back at the top it must re-derive
    // to full ink — a stale guard multiplied it to 0.000 at every position.
    measure(false);
    resetJourneyCopyMotion();
    handle.update({ scrollPosition: 0, introReveal: 1, mobile: false, reducedMotion: false });
    expect(heroCopy.style.opacity).toBe("1.000");
  });

  test("delays contact copy through the first 45% of its runway travel on mobile", () => {
    const runway = {
      offsetHeight: 2_400,
      clientHeight: 2_400,
      getBoundingClientRect: () => ({ top: 3_000 }),
    };
    const contactStyle = styleBag();
    const contactCopy = {
      classList: { contains: (name: string) => name === "chapter-copy--contact" },
      style: contactStyle,
      offsetHeight: 400,
      parentElement: runway,
      children: [],
      getBoundingClientRect() {
        const match = /, (-?[\d.]+)px/.exec(contactStyle.transform);
        return { top: match === null ? 0 : Number(match[1]) };
      },
      matches: () => false,
      querySelector: () => null,
    } as unknown as HTMLElement;
    const contactNode = {
      id: "contact",
      matches: () => false,
      querySelector: (selector: string) =>
        selector.includes("data-journey-copy") || selector.includes("chapter-copy--contact")
          ? contactCopy
          : null,
      getBoundingClientRect: () => ({
        top: 3_000, height: 3_000, width: 320, left: 0, right: 320, bottom: 6_000,
      }),
    } as unknown as HTMLElement;

    vi.stubGlobal("getComputedStyle", (element: unknown) =>
      element === runway
        ? { paddingTop: "100px" }
        : { position: "sticky", display: "block", top: "0px", paddingTop: "0px" });

    // Runway flow top 3100 (rect 3000 + 100px padding), travel 2000, so the
    // mobile copy engages at 3100 + 2000 * 0.45 = 4000.
    const handle = createJourneyController({ nodes: [plainNode(), contactNode] });
    handle.measure({
      scrollY: 0,
      viewportWidth: 500,
      viewportHeight: 800,
      maximumScroll: 6_000,
      mobile: true,
    });

    let chaseClock = 0;
    const observe = (scrollPosition: number) => {
      resetJourneyCopyMotion();
      handle.update({
        scrollPosition, nowMs: chaseClock, introReveal: 1, mobile: true, reducedMotion: false,
      });
      for (let step = 0; step < 60; step += 1) {
        chaseClock += 50;
        handle.update({
          scrollPosition, nowMs: chaseClock, introReveal: 1, mobile: true, reducedMotion: false,
        });
      }
      return contactCopy.style.opacity;
    };

    // Well past the desktop inset engage (3276) but still inside the mobile hold.
    expect(observe(3_400)).toBe("0.000");
    // Past 45% of travel measured from the rect alone (3900): the container's
    // content top includes its padding, so the copy is still dark here.
    expect(observe(3_950)).toBe("0.000");
    expect(observe(4_100)).toBe("1.000");
    // Ride guard: a fling that lands past the travel end mid-tween (no latch
    // reset between frames) must still read fully dark — the wall-clock fade
    // may not outlive the park and ride up with the released body.
    handle.update({ scrollPosition: 5_100, introReveal: 1, mobile: true, reducedMotion: false });
    expect(contactCopy.style.opacity).toBe("0.000");
    // The high edge is unchanged: released past pinStart + travel - inset.
    expect(observe(5_200)).toBe("0.000");
  });

  test("engages contact copy at the fixed desktop inset", () => {
    const runway = {
      offsetHeight: 2_400,
      clientHeight: 2_400,
      getBoundingClientRect: () => ({ top: 3_000 }),
    };
    const contactStyle = styleBag();
    const contactCopy = {
      classList: { contains: (name: string) => name === "chapter-copy--contact" },
      style: contactStyle,
      offsetHeight: 400,
      parentElement: runway,
      children: [],
      getBoundingClientRect() {
        const match = /, (-?[\d.]+)px/.exec(contactStyle.transform);
        return { top: match === null ? 0 : Number(match[1]) };
      },
      matches: () => false,
      querySelector: () => null,
    } as unknown as HTMLElement;
    const contactNode = {
      id: "contact",
      matches: () => false,
      querySelector: (selector: string) =>
        selector.includes("data-journey-copy") || selector.includes("chapter-copy--contact")
          ? contactCopy
          : null,
      getBoundingClientRect: () => ({
        top: 3_000, height: 3_000, width: 320, left: 0, right: 320, bottom: 6_000,
      }),
    } as unknown as HTMLElement;

    vi.stubGlobal("getComputedStyle", (element: unknown) =>
      element === runway
        ? { paddingTop: "100px" }
        : { position: "sticky", display: "block", top: "0px", paddingTop: "0px" });
    const handle = createJourneyController({ nodes: [plainNode(), contactNode] });
    handle.measure({
      scrollY: 0,
      viewportWidth: 1_280,
      viewportHeight: 800,
      maximumScroll: 6_000,
      mobile: false,
    });

    // Legacy desktop behavior uses the fixed 176px inset: pin starts at
    // 3_100, so the copy becomes visible at exactly 3_276.
    resetJourneyCopyMotion();
    handle.update({ scrollPosition: 3_275, introReveal: 1, mobile: false, reducedMotion: false });
    expect(contactCopy.style.opacity).toBe("0.000");
    resetJourneyCopyMotion();
    handle.update({ scrollPosition: 3_276, introReveal: 1, mobile: false, reducedMotion: false });
    expect(contactCopy.style.opacity).toBe("1.000");
  });

  test("mobile copy leaves row by row in reading order by ink alone", () => {
    class CascadeElement {
      style = styleBag();
      children: CascadeElement[] = [];
      classList = { contains: () => false };
      dataset: Record<string, string | undefined> = {};
      querySelector(): null {
        return null;
      }
    }
    vi.stubGlobal("HTMLElement", CascadeElement);
    // The gate latch reads performance.now() directly, so a synchronous frame
    // loop resolves it in zero elapsed time and no crossing ever tweens. Drive
    // the same clock the chase gets.
    let clock = 0;
    vi.stubGlobal("performance", { now: () => clock });
    const rows = [new CascadeElement(), new CascadeElement(), new CascadeElement(), new CascadeElement()];
    const heroCopy = {
      classList: { contains: (name: string) => name === "chapter-copy--hero" },
      style: styleBag(),
      children: rows,
      getBoundingClientRect: () => ({ top: 0 }),
      matches: () => false,
      querySelector: () => null,
    } as unknown as HTMLElement;
    const heroNode = {
      id: "hero",
      matches: () => false,
      querySelector: (selector: string) =>
        selector.includes("data-journey-copy") ? heroCopy : null,
      getBoundingClientRect: () => ({
        top: 0, height: 240, width: 320, left: 0, right: 320, bottom: 240,
      }),
    } as unknown as HTMLElement;

    const handle = createJourneyController({ nodes: [plainNode(), heroNode, plainNode()] });
    handle.measure({
      scrollY: 500,
      viewportWidth: 390,
      viewportHeight: 800,
      maximumScroll: 6_000,
      mobile: true,
    });

    const step = (scrollPosition: number, frames = 1) => {
      for (let index = 0; index < frames; index += 1) {
        clock += 16;
        handle.update({
          scrollPosition, nowMs: clock, introReveal: 1, mobile: true, reducedMotion: false,
        });
      }
      return rows.map((row) => ({ ...row.style }));
    };
    const gate = () => Number(heroCopy.style.opacity || "1");
    const inked = (style: { opacity: string }) => Number(style.opacity || "1");
    const standing = (style: { transform: string; clipPath: string }) =>
      style.transform === "" && style.clipPath === "";

    // Anchors resolve to [0, 220, 6000]; scroll 220 is the beat's own anchor,
    // 3000 clears its 0.44 hysteresis edge. Arrive at the beat rather than
    // starting inside it: a held block prints solid without its ink ever
    // arriving — the chase is an exponential approach and the live ride guard
    // trims it further — and a hold that reads as full is where a departure
    // begins.
    resetJourneyCopyMotion();
    step(3_000, 4);
    step(220, 40);
    expect(gate()).toBeLessThan(0.999);
    expect(rows.every((row) => inked(row.style) >= 0.999)).toBe(true);
    expect(rows.every((row) => standing(row.style))).toBe(true);

    // Released past the 0.44 hysteresis edge. Ride the whole departure frame by
    // frame, keeping the frame where the block is roughly half gone — the moment
    // the whole cascade is on screen at once — and the frame each row finished
    // leaving on.
    const gone = rows.map(() => -1);
    let latest = step(3_000);
    let midExit = latest;
    let midGate = gate();
    for (let frame = 0; frame < 120 && gone[2] < 0; frame += 1) {
      latest = step(3_000);
      expect(latest.every(standing)).toBe(true);
      if (midGate > 0.45) {
        midExit = latest;
        midGate = gate();
      }
      latest.forEach((style, index) => {
        if (gone[index] < 0 && inked(style) <= 0) gone[index] = frame;
      });
    }
    expect(midGate).toBeLessThan(0.45);
    // Reading order out: the first row is already darker than the last, which is
    // still whole. The reverse (the entry stagger replayed backwards) emptied the
    // block from the bottom up and left the kicker alone on the page.
    expect(inked(midExit[0])).toBeLessThan(inked(midExit[3]));
    expect(inked(midExit[1])).toBeLessThan(inked(midExit[2]));
    // No-slide law (2026-08-18): the departure is ink alone — no frame may
    // write a row transform or mask, mid-exit included.
    expect(midExit.every(standing)).toBe(true);
    expect(latest.every(standing)).toBe(true);
    // Paced to be seen: consecutive rows finish leaving at least four 16ms
    // frames apart — the ~50ms a stagger needs to read as a sequence rather
    // than a blink, rounded up to whole frames. The gaps are ln(pk / pk+1) over
    // the exit's time constant, so they say nothing about where the exit began
    // or how far the guard trimmed the hold; the constant this replaced cut the
    // first gap to three frames. Counting rows mid-fade could not stand in for
    // this — at a matched gate the row inks are identical at any tempo. The last
    // row has no finishing frame (its ink approaches zero) so the run stops at
    // row 03.
    expect(gone[1] - gone[0]).toBeGreaterThanOrEqual(4);
    expect(gone[2] - gone[1]).toBeGreaterThanOrEqual(4);

    // Scrolling back mid-exit re-inks the block where it stands: the departure
    // owns the row order until the block settles again. Re-deciding per frame
    // swapped it the instant the target turned upward — the rows that had
    // gone came back and the ones still printing vanished.
    let previous = latest;
    for (let frame = 0; frame < 24; frame += 1) {
      const current = step(220);
      // The reversal re-inks rows where they stand: still zero travel, and
      // the departure's row order holds until the block settles again.
      expect(current.every(standing)).toBe(true);
      expect(inked(current[0])).toBeLessThanOrEqual(inked(current[3]));
      current.forEach((style, index) => {
        expect(Math.abs(inked(style) - inked(previous[index]))).toBeLessThan(0.3);
      });
      previous = current;
    }
  });

  test("ramps the non-grid mobile about fallback smoothly around beat 1", () => {
    const nodes = [plainNode(), plainNode(), plainNode()];
    const handle = createJourneyController({ nodes });
    // Anchors resolve to [0, 220, 6000]: position 1 sits at scroll 220 and
    // positions above 1 map through the 5780px tail segment.
    handle.measure({
      scrollY: 500,
      viewportWidth: 390,
      viewportHeight: 800,
      maximumScroll: 6_000,
      mobile: true,
    });

    const aboutAt = (scrollPosition: number, mobile = true) =>
      handle.update({ scrollPosition, introReveal: 1, mobile, reducedMotion: false })
        .beatHolds.about;

    expect(aboutAt(88)).toBe(0); // position 0.4 — outside the window
    expect(aboutAt(132)).toBeCloseTo(0.5, 5); // position 0.6 — mid ramp-in
    expect(aboutAt(220)).toBe(1); // position 1 — full hold
    expect(aboutAt(2_532)).toBeCloseTo(0.5, 5); // position 1.4 — mid ramp-out
    expect(aboutAt(3_688)).toBe(0); // position 1.6 — released
    // Desktop never publishes the fallback hold.
    expect(aboutAt(220, false)).toBe(0);
  });

  test("copy ink and beat holds follow the native position, statePosition keeps the damped chase", () => {
    const nodes = [plainNode(), plainNode(), plainNode()];
    const handle = createJourneyController({ nodes });
    // Anchors resolve to [0, 220, 6000] as in the fallback ramp test.
    handle.measure({
      scrollY: 500,
      viewportWidth: 390,
      viewportHeight: 800,
      maximumScroll: 6_000,
      mobile: true,
    });
    // Mid-fling: the finger (native) is already at beat 1 while the damped
    // scene chase still reads the hero. Ink and holds must not wait for the
    // chase — that lag is the full-ink ride the split exists to prevent.
    resetJourneyCopyMotion();
    const frame = handle.update({
      scrollPosition: 0,
      copyScrollPosition: 220,
      introReveal: 1,
      mobile: true,
      reducedMotion: false,
    });
    expect(frame.statePosition).toBe(0);
    expect(frame.copyPosition).toBe(1);
    const heroCopy = nodes[0].querySelector<HTMLElement>("[data-journey-copy]");
    const aboutCopy = nodes[1].querySelector<HTMLElement>("[data-journey-copy]");
    expect(heroCopy?.style.opacity).toBe("0.000");
    expect(aboutCopy?.style.opacity).toBe("1.000");
    expect(frame.beatHolds.about).toBe(1);
    // Without a native position both agree (unit-test and desktop callers).
    resetJourneyCopyMotion();
    const merged = handle.update({
      scrollPosition: 220,
      introReveal: 1,
      mobile: true,
      reducedMotion: false,
    });
    expect(merged.statePosition).toBe(1);
    expect(merged.copyPosition).toBe(1);
  });
});
