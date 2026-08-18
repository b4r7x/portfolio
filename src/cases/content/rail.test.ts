import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCaseRail, type CaseRailHandle } from "./rail";

type Handler = (event: unknown) => void;

// Key, label, offsetTop and the orient stamp content/controller.ts writes: the
// hero opens the file at 00, each hunk carries its own NN, and the footer is
// the trailer's `@@`.
const SECTIONS = [
  ["hero", "case file", 0, "00 / 05"],
  ["demo", "demo", 800, "01 / 05"],
  ["findings", "findings", 1600, "02 / 05"],
  ["system", "system", 2400, "03 / 05"],
  ["decisions", "decisions", 3200, "04 / 05"],
  ["limits", "limits", 4000, "05 / 05"],
  // The end of the file sits close enough to the bottom that its band anchor
  // clamps to the scroll limit — the real geometry, and the reason the rail
  // reports arrivals at all.
  ["footer", "end of file", 5700, "@@"],
] as const;

const CONTENT_TOP = 100;
const VIEW_HEIGHT = 900;
const SCROLL_HEIGHT = 6000;
const SCROLL_PADDING = 72;
const BAR_HEIGHT = 35;
const TICK_STEP = 40;
const TICK_HEIGHT = 20;

class TestElement {
  readonly dataset: Record<string, string> = {};
  private readonly attributes = new Map<string, string>();
  className = "";
  type = "";
  textContent = "";
  hidden = false;
  offsetTop = 0;
  offsetHeight = 0;
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  removeAttribute(name: string): void { this.attributes.delete(name); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  closest(selector: string): TestElement | null {
    return selector === "[data-case-rail-target]" && this.dataset.caseRailTarget !== undefined
      ? this
      : null;
  }
}

class TicksElement extends TestElement {
  children: TestElement[] = [];
  readonly listeners = new Map<string, Handler>();
  replaceChildren(...nodes: TestElement[]): void {
    this.children = nodes;
    // Geometry lands when the container takes the stops, exactly as it does in
    // the document — the rail measures straight after the swap.
    nodes.forEach((node, index) => {
      node.offsetTop = index * TICK_STEP;
      node.offsetHeight = TICK_HEIGHT;
    });
  }
  addEventListener(type: string, handler: Handler): void { this.listeners.set(type, handler); }
  removeEventListener(type: string): void { this.listeners.delete(type); }
}

class BarStyle {
  readonly writes: string[] = [];
  private value = "";
  get transform(): string { return this.value; }
  set transform(next: string) {
    this.value = next;
    this.writes.push(next);
  }
  removeProperty(name: string): void { if (name === "transform") this.value = ""; }
}

function createHarness(hiddenKeys: readonly string[] = []) {
  const sections = SECTIONS.map(([key, label, offsetTop, orientIndex]) => {
    const section = new TestElement();
    section.dataset.caseSection = key;
    section.dataset.orientLabel = label;
    section.dataset.orientIndex = orientIndex;
    section.offsetTop = offsetTop;
    section.hidden = hiddenKeys.includes(key);
    return section;
  });
  const ticks = new TicksElement();
  const bar = new TestElement();
  bar.offsetHeight = BAR_HEIGHT;
  const barStyle = new BarStyle();
  const track = { clientHeight: 400 };
  const reducedMotion = { matches: false };
  const scrolls: { top: number; behavior: string }[] = [];
  const view = {
    hidden: false,
    scrollTop: 0,
    clientHeight: VIEW_HEIGHT,
    scrollHeight: SCROLL_HEIGHT,
    querySelectorAll: () => sections,
    scrollTo: (options: { top: number; behavior: string }) => scrolls.push(options),
  };
  const rail: CaseRailHandle = createCaseRail({
    view,
    content: { offsetTop: CONTENT_TOP },
    ticks,
    track,
    bar: { offsetHeight: BAR_HEIGHT, style: barStyle },
    reducedMotion,
  } as unknown as Parameters<typeof createCaseRail>[0]);
  return {
    rail,
    ticks,
    view,
    barStyle,
    reducedMotion,
    scrolls,
    labels: (): string[] => ticks.children.map((child) => child.textContent),
    current: (): string[] => ticks.children
      .filter((child) => child.getAttribute("aria-current") !== null)
      .map((child) => child.dataset.caseRailTarget ?? ""),
    click: (key: string): void => {
      const button = ticks.children.find((child) => child.dataset.caseRailTarget === key);
      ticks.listeners.get("click")?.({ target: button });
    },
  };
}

describe("case route rail", () => {
  const relayouts: Array<() => void> = [];

  beforeEach(() => {
    relayouts.length = 0;
    vi.stubGlobal("Element", TestElement);
    vi.stubGlobal("document", { createElement: () => new TestElement() });
    vi.stubGlobal("getComputedStyle", () => ({ scrollPaddingTop: `${SCROLL_PADDING}px` }));
    vi.stubGlobal("ResizeObserver", class {
      constructor(callback: () => void) { relayouts.push(callback); }
      observe(): void {}
      disconnect(): void {}
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("builds one stop per visible section, in document order", () => {
    const harness = createHarness(["findings"]);
    harness.rail.render();

    expect(harness.labels()).toEqual([
      "case file", "demo", "system", "decisions", "limits", "end of file",
    ]);
    expect(harness.ticks.children.map((child) => child.dataset.caseRailTarget))
      .toEqual(["hero", "demo", "system", "decisions", "limits", "footer"]);
    harness.rail.dispose();
  });

  it("marks every stop with the section's own gutter number", () => {
    const harness = createHarness();
    harness.rail.render();

    // The compact rest state prints this mark alone, so a repeated one would
    // leave two stops indistinguishable — the NN half is unique per section
    // where the whole NN / MM pair is not.
    expect(harness.ticks.children.map((child) => child.dataset.caseRailMark))
      .toEqual(["00", "01", "02", "03", "04", "05", "@@"]);
    harness.rail.dispose();
  });

  it("lights the hero stop on the first paint", () => {
    const harness = createHarness();
    harness.rail.setActive("hero");
    harness.rail.render();

    expect(harness.current()).toEqual(["hero"]);
    harness.rail.dispose();
  });

  it("moves the lit stop and never leaves two lit", () => {
    const harness = createHarness();
    harness.rail.setActive("hero");
    harness.rail.render();

    harness.rail.setActive("system");

    expect(harness.current()).toEqual(["system"]);
    harness.rail.dispose();
  });

  it("scrolls the case scroller to a clicked stop, instantly under reduced motion", () => {
    const harness = createHarness();
    harness.rail.render();

    harness.click("system");
    expect(harness.scrolls).toEqual([
      { top: CONTENT_TOP + 2400 - SCROLL_PADDING, behavior: "smooth" },
    ]);

    // The live query, not setReduced: a preference flipped after the case
    // opened never reaches setReduced (content/rail.ts onClick), so the click
    // reads the query itself.
    harness.reducedMotion.matches = true;
    harness.click("system");
    expect(harness.scrolls[1]).toEqual({
      top: CONTENT_TOP + 2400 - SCROLL_PADDING,
      behavior: "auto",
    });
    harness.rail.dispose();
  });

  it("rides the bar from the first stop to the last without redundant writes", () => {
    const harness = createHarness();
    harness.rail.render();
    const firstY = TICK_HEIGHT / 2 - BAR_HEIGHT / 2;
    const lastY = (SECTIONS.length - 1) * TICK_STEP + TICK_HEIGHT / 2 - BAR_HEIGHT / 2;
    expect(harness.barStyle.transform).toBe(`translate3d(0, ${firstY}px, 0)`);

    const positions: number[] = [];
    for (let scrollTop = 0; scrollTop <= 5100; scrollTop += 50) {
      harness.rail.handleScroll(scrollTop);
      positions.push(Number(/translate3d\(0, (-?[\d.]+)px/u.exec(harness.barStyle.transform)?.[1]));
    }
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(positions[0]).toBe(firstY);
    expect(positions[positions.length - 1]).toBe(lastY);

    const writes = harness.barStyle.writes.length;
    harness.rail.handleScroll(5100);
    expect(harness.barStyle.writes).toHaveLength(writes);
    harness.rail.dispose();
  });

  it("reports each stop the bar arrives at, including the unobservable last one", () => {
    const harness = createHarness();
    harness.rail.render();

    // The anchors are the observer's own band, so every arrival below the end
    // of the file is reported at the scroll position the observer fires at. The
    // measure pass leaves its own arrival unbanked, so the first scroll after a
    // render hands back the stop the bar is parked on.
    expect(harness.rail.handleScroll(539)).toBe("hero");
    expect(harness.rail.handleScroll(539)).toBeNull();
    expect(harness.rail.handleScroll(540)).toBe("demo");
    expect(harness.rail.handleScroll(600)).toBeNull();
    expect(harness.rail.handleScroll(5098)).toBe("limits");
    expect(harness.rail.handleScroll(5099)).toBe("footer");
    expect(harness.rail.handleScroll(0)).toBe("hero");
    harness.rail.dispose();
  });

  it("reaches the end of the file from a fractional maximum scroll", () => {
    const harness = createHarness();
    harness.rail.render();

    // scrollTop is fractional where scrollHeight and clientHeight are rounded:
    // on a fractional zoom the scroller bottoms out under the integer limit by
    // less than a pixel, and the last stop still has to light there.
    expect(harness.rail.handleScroll(SCROLL_HEIGHT - VIEW_HEIGHT - 0.5)).toBe("footer");
    harness.rail.dispose();
  });

  it("hands the parked stop back after a relayout", () => {
    const harness = createHarness();
    harness.rail.render();
    expect(harness.rail.handleScroll(5100)).toBe("footer");

    // A late media load grows the content under a parked bar. The measure the
    // resize observer runs repaints the bar, and the arrival that repaint
    // produces has to reach the content controller — otherwise its terminus
    // latch stays pinned to a stop the bar may have left.
    harness.view.scrollTop = 5100;
    for (const relayout of relayouts) relayout();

    expect(harness.rail.handleScroll(5100)).toBe("footer");
    harness.rail.dispose();
  });

  it("arms no content observer behind a hidden view", () => {
    const harness = createHarness();
    harness.view.hidden = true;

    // The hover prefetch renders a case while it is closed; arming there would
    // re-attach on every close what reset() had just dropped.
    harness.rail.render();
    expect(relayouts).toHaveLength(0);

    harness.view.hidden = false;
    harness.rail.render();

    expect(relayouts).toHaveLength(1);
    harness.rail.dispose();
  });

  it("releases the click listener once, idempotently", () => {
    const harness = createHarness();
    harness.rail.render();
    expect(harness.ticks.listeners.size).toBe(1);

    harness.rail.dispose();
    harness.rail.dispose();

    expect(harness.ticks.listeners.size).toBe(0);
  });
});
