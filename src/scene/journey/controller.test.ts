import { beforeEach, describe, expect, test, vi } from "vitest";
import { resetJourneyCopyMotion } from "./copy-motion";
import { createJourneyController } from "./controller";

function styleBag() {
  return {
    opacity: "",
    transform: "",
    willChange: "",
    pointerEvents: "",
    removeProperty(name: string) {
      if (name === "opacity") this.opacity = "";
      if (name === "transform") this.transform = "";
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
    willChange: "",
    pointerEvents: "",
    removeProperty(name: string) {
      if (name === "opacity") this.opacity = "";
      if (name === "transform") this.transform = "";
      if (name === "will-change") this.willChange = "";
      if (name === "pointer-events") this.pointerEvents = "";
    },
  };
  return {
    classList: { contains: (name: string) => name === className },
    style,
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
    const statement = { style: styleBag() } as unknown as HTMLElement;
    const record = { style: styleBag() } as unknown as HTMLElement;
    const profileCopy = {
      classList: { contains: (name: string) => name === "chapter-copy--profile" },
      style: styleBag(),
      offsetHeight: 800,
      offsetTop: 2_000,
      offsetParent: null,
      parentElement: { offsetHeight: 4_000 },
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
        top: 2_000, height: 800, width: 320, left: 0, right: 320, bottom: 2_800,
      }),
    } as unknown as HTMLElement;

    vi.stubGlobal("getComputedStyle", () => ({ position: "sticky", display: "grid", top: "0px" }));

    const handle = createJourneyController({ nodes: [plainNode(), profileNode, plainNode()] });
    handle.measure({
      scrollY: 0,
      viewportWidth: 500,
      viewportHeight: 800,
      maximumScroll: 6_000,
      mobile: true,
    });

    const observe = (scrollPosition: number, mobile: boolean) => {
      resetJourneyCopyMotion();
      return handle.update({ scrollPosition, introReveal: 1, mobile, reducedMotion: false });
    };

    // Inside the statement sub-window: statement is inked and interactive, the
    // record page is dark and inert, and the mobile about hold is engaged.
    const atStatement = observe(3_700, true);
    expect(statement.style.opacity).toBe("1.000");
    expect(record.style.opacity).toBe("0.000");
    expect(statement.style.pointerEvents).not.toBe("none");
    expect(record.style.pointerEvents).toBe("none");
    expect(atStatement.beatHolds.about).toBeGreaterThan(0);

    // Scrolling into the record sub-window swaps the visible page.
    const atRecord = observe(4_700, true);
    expect(statement.style.opacity).toBe("0.000");
    expect(record.style.opacity).toBe("1.000");
    expect(atRecord.beatHolds.about).toBeGreaterThan(0);

    // Below the measured hold window the about hold has released.
    expect(observe(2_200, true).beatHolds.about).toBe(0);

    // The desktop path never publishes the mobile about hold.
    expect(observe(3_700, false).beatHolds.about).toBe(0);
  });
});
