import { describe, expect, test, vi } from "vitest";
import { startEndingFooter } from "./ending-footer";

class FakeStyle {
  [property: string]: unknown;
  private readonly values = new Map<string, string>();

  getPropertyValue(property: string): string {
    return this.values.get(property) ?? "";
  }

  getPropertyPriority(): string {
    return "";
  }

  setProperty(property: string, value: string): void {
    this.values.set(property, value);
  }

  removeProperty(property: string): string {
    const value = this.values.get(property) ?? "";
    this.values.delete(property);
    return value;
  }
}

class FakeElement {
  readonly dataset: Record<string, string> = {};
  readonly style = new FakeStyle();
  textContent: string | null = null;
  className = "";
  inert = false;
  offsetHeight = 100;
  scrollHeight = 2_000;
  parentElement: FakeElement | null = null;
  private readonly attributeValues = new Map<string, string>();
  private readonly listeners = new Map<string, Array<() => void>>();
  private closestTarget: FakeElement | null = null;

  constructor(
    private readonly measure: () => object = () => ({
      top: 0,
      bottom: 100,
      left: 0,
      right: 100,
      width: 100,
      height: 100,
    }),
  ) {}

  getAttribute(name: string): string | null {
    return this.attributeValues.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attributeValues.set(name, value);
  }

  removeAttribute(name: string): void {
    this.attributeValues.delete(name);
  }

  hasAttribute(name: string): boolean {
    return this.attributeValues.has(name);
  }

  getBoundingClientRect(): object {
    return this.measure();
  }

  querySelector(): FakeElement | null {
    return null;
  }

  querySelectorAll(): FakeElement[] {
    return [];
  }

  closest(): FakeElement | null {
    return this.closestTarget;
  }

  setClosest(target: FakeElement): void {
    this.closestTarget = target;
  }

  addEventListener(type: string, listener: () => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  removeEventListener(type: string, listener: () => void): void {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((entry) => entry !== listener));
  }

  dispatch(type: string): number {
    const listeners = this.listeners.get(type) ?? [];
    for (const listener of listeners) listener();
    return listeners.length;
  }

  replaceChildren(): void {}

  append(): void {}
}

const ACTION_TEXTS = ["Email", "GitHub", "Back to top"] as const;

type Fixture = {
  readonly handle: ReturnType<typeof startEndingFooter>;
  readonly root: FakeElement;
  readonly anchors: readonly FakeElement[];
  readonly labels: readonly FakeElement[];
  readonly contactCopy: FakeElement;
  readonly contactTitle: FakeElement;
  readonly titleGlyphs: () => readonly FakeElement[];
  readonly inkObserved: () => void;
  readonly runFrames: (timestamp: number) => number;
  readonly setCopyBounds: (top: number, bottom: number) => void;
};

function startFixture(): Fixture {
  const root = new FakeElement();
  let copyTop = 0;
  let copyBottom = 400;
  const contactCopy = new FakeElement(() => ({ top: copyTop, bottom: copyBottom, left: 0, right: 100, width: 100, height: 100 }));
  // The scene holds the copy's ink at 0 until its pin window inks it.
  contactCopy.style.setProperty("opacity", "0");
  const contactTitle = new FakeElement();
  contactTitle.textContent = "Contact";
  const created: FakeElement[] = [];
  const inkObservers: Array<() => void> = [];
  const footer = new FakeElement();
  const footerStatus = new FakeElement();
  footerStatus.textContent = "unstaged changes / deer -> wolf";
  const identityLine = new FakeElement();
  const identitySpan = new FakeElement();
  identitySpan.textContent = "b4r7x / 2026";
  identityLine.querySelector = () => identitySpan;
  const anchors = ACTION_TEXTS.map(() => new FakeElement());
  const labels = ACTION_TEXTS.map((text, index) => {
    const label = new FakeElement();
    label.textContent = text;
    label.setClosest(anchors[index]);
    label.parentElement = anchors[index] ?? null;
    return label;
  });
  const frames: FrameRequestCallback[] = [];
  let clock = 0;

  vi.stubGlobal("document", {
    documentElement: root,
    querySelector: (selector: string) => {
      if (selector === "[data-footer-status]") return footerStatus;
      if (selector === ".site-footer__identity") return identityLine;
      return null;
    },
    querySelectorAll: (selector: string) =>
      selector === ".site-footer__actions a > span:first-child" ? labels : [],
    createElement: () => {
      const element = new FakeElement();
      created.push(element);
      return element;
    },
    createTextNode: () => ({}),
    createRange: () => ({
      setStart: () => {},
      setEnd: () => {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }),
    }),
  });
  vi.stubGlobal("window", {
    innerHeight: 800,
    scrollY: 1_900,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("performance", { now: () => clock });
  vi.stubGlobal("MutationObserver", class {
    constructor(callback: () => void) {
      inkObservers.push(callback);
    }
    observe(): void {}
    disconnect(): void {}
  });
  const reducedMotion = {
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as MediaQueryList;

  const handle = startEndingFooter({
    root: root as unknown as HTMLElement,
    contactCopy: contactCopy as unknown as HTMLElement,
    contactTitle: contactTitle as unknown as HTMLHeadingElement,
    footer: footer as unknown as HTMLElement,
    reducedMotion,
    chromeBaseline: {
      rootEndingApplied: null,
      rootEndingVisible: null,
      rootEndingProgress: { value: "", priority: "" },
      footerInert: null,
      footerRevealed: null,
      footerProgress: null,
      footerProgressStyle: { value: "", priority: "" },
    },
  });

  return {
    handle,
    root,
    anchors,
    labels,
    contactCopy,
    contactTitle,
    titleGlyphs: () => created.filter((element) => element.className === "glyph-title__glyph"),
    inkObserved: () => { for (const callback of inkObservers) callback(); },
    runFrames: (timestamp: number): number => {
      clock = timestamp;
      const queued = frames.splice(0);
      for (const draw of queued) draw(timestamp);
      return queued.length;
    },
    setCopyBounds: (top: number, bottom: number) => {
      copyTop = top;
      copyBottom = bottom;
    },
  };
}

describe("startEndingFooter action-label decode", () => {
  test("decodes the action labels on the reveal edge without flapping their accessible names", () => {
    try {
      const { handle, root, anchors, labels, runFrames, setCopyBounds } = startFixture();

      // The accessible names are pinned at startup, before any scramble runs.
      expect(anchors.map((anchor) => anchor.getAttribute("aria-label"))).toEqual([...ACTION_TEXTS]);

      setCopyBounds(-110, -10);
      handle.updateFromScroll();
      expect(root.dataset.endingVisible).toBe("true");

      // Mid-decode the visible text is scrambled — same length, never the
      // resting word — while the accessible name stays the pinned text.
      const drawn = runFrames(60);
      expect(drawn).toBe(ACTION_TEXTS.length);
      labels.forEach((label, index) => {
        expect(label.textContent).not.toBe(ACTION_TEXTS[index]);
        expect(label.textContent).toHaveLength(ACTION_TEXTS[index].length);
      });
      expect(anchors.map((anchor) => anchor.getAttribute("aria-label"))).toEqual([...ACTION_TEXTS]);

      // The decode settles on exactly the resting text.
      runFrames(5_000);
      expect(labels.map((label) => label.textContent)).toEqual([...ACTION_TEXTS]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("re-entry stops a mid-flight decode and dispose restores the installed names", () => {
    try {
      const { handle, root, anchors, labels, runFrames, setCopyBounds } = startFixture();

      setCopyBounds(-110, -10);
      handle.updateFromScroll();
      runFrames(60);
      expect(labels[0]?.textContent).not.toBe(ACTION_TEXTS[0]);

      // Scrolling back above the edge settles the labels at once — no scramble
      // may keep running over a hidden footer.
      setCopyBounds(0, 400);
      handle.updateFromScroll();
      expect(root.dataset.endingVisible).toBeUndefined();
      expect(labels.map((label) => label.textContent)).toEqual([...ACTION_TEXTS]);

      // Dispose removes only the names this module installed.
      handle.dispose();
      expect(anchors.map((anchor) => anchor.hasAttribute("aria-label"))).toEqual([false, false, false]);
      expect(labels.map((label) => label.textContent)).toEqual([...ACTION_TEXTS]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("startEndingFooter footer-label ownership", () => {
  test("hover cannot roll a label until its reveal decode has settled, then rolls and stops cleanly", () => {
    try {
      const { handle, anchors, labels, runFrames, setCopyBounds } = startFixture();
      const anchor = anchors[0];
      const label = labels[0];
      if (anchor === undefined || label === undefined) throw new Error("fixture rows missing");

      // Nothing listens for hover before the footer has revealed.
      expect(anchor.dispatch("pointerenter")).toBe(0);

      setCopyBounds(-110, -10);
      handle.updateFromScroll();
      runFrames(60);
      // Mid-decode the label has no roll bound: a hover leaves the decode as
      // the only writer.
      expect(anchor.dispatch("pointerenter")).toBe(0);
      expect(runFrames(120)).toBe(ACTION_TEXTS.length);

      runFrames(5_000);
      expect(label.textContent).toBe(ACTION_TEXTS[0]);
      // Settled: the roll is bound and owns hover from here on.
      expect(anchor.dispatch("pointerenter")).toBe(1);
      runFrames(5_040);
      expect(label.textContent).not.toBe(ACTION_TEXTS[0]);
      expect(label.textContent).toHaveLength(ACTION_TEXTS[0].length);
      runFrames(6_000);
      expect(label.textContent).toBe(ACTION_TEXTS[0]);
      expect(anchor.getAttribute("aria-label")).toBe(ACTION_TEXTS[0]);

      // A second reveal unbinds the roll before its decode runs again.
      setCopyBounds(0, 400);
      handle.updateFromScroll();
      setCopyBounds(-110, -10);
      handle.updateFromScroll();
      expect(anchor.dispatch("pointerenter")).toBe(0);
      runFrames(6_060);
      expect(label.textContent).not.toBe(ACTION_TEXTS[0]);
      runFrames(12_000);
      expect(label.textContent).toBe(ACTION_TEXTS[0]);
      expect(anchor.dispatch("pointerenter")).toBe(1);

      handle.dispose();
      expect(anchor.dispatch("pointerenter")).toBe(0);
      expect(label.textContent).toBe(ACTION_TEXTS[0]);
      expect(anchor.hasAttribute("aria-label")).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("startEndingFooter contact title", () => {
  test("decodes the title when the scene inks the copy in view, not when the chapter enters", () => {
    try {
      const { handle, contactCopy, contactTitle, titleGlyphs, inkObserved, runFrames } = startFixture();
      const glyphs = titleGlyphs();
      const text = (): string => glyphs.map((glyph) => glyph.textContent).join("");
      expect(text()).toBe("Contact");

      // In view but held invisible by the scene: the glyphs wait hidden.
      handle.updateFromScroll();
      expect(glyphs.every((glyph) => glyph.style.opacity === "0")).toBe(true);
      expect(runFrames(10)).toBe(0);

      // The scene inks the copy: the observer starts the fade + decode.
      contactCopy.style.setProperty("opacity", "0.400");
      inkObserved();
      runFrames(20);
      expect(text()).not.toBe("Contact");
      expect(text()).toHaveLength("Contact".length);
      runFrames(2_000);
      expect(text()).toBe("Contact");
      expect(glyphs.every((glyph) => glyph.style.opacity === "1")).toBe(true);

      // The mobile row cascade holds the h2 itself at 0: that hides the title
      // again on its letters, and handing the row back to the stylesheet
      // (no inline opacity) re-enters it.
      contactTitle.style.setProperty("opacity", "0");
      inkObserved();
      expect(text()).toBe("Contact");
      expect(glyphs.every((glyph) => glyph.style.opacity === "0")).toBe(true);
      contactTitle.style.removeProperty("opacity");
      inkObserved();
      runFrames(3_000);
      expect(text()).not.toBe("Contact");
      runFrames(6_000);
      expect(text()).toBe("Contact");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("a copy inked by the stylesheet only enters once it is inside the viewport", () => {
    try {
      const { handle, contactCopy, titleGlyphs, runFrames, setCopyBounds } = startFixture();
      const glyphs = titleGlyphs();
      contactCopy.style.removeProperty("opacity");

      setCopyBounds(1_200, 1_600);
      handle.updateFromScroll();
      expect(glyphs.every((glyph) => glyph.style.opacity === "0")).toBe(true);
      expect(runFrames(10)).toBe(0);

      setCopyBounds(600, 1_000);
      handle.updateFromScroll();
      runFrames(20);
      expect(glyphs.map((glyph) => glyph.textContent).join("")).not.toBe("Contact");

      // Context loss lands the title whole at once.
      handle.onContextLost();
      expect(glyphs.map((glyph) => glyph.textContent).join("")).toBe("Contact");
      expect(glyphs.every((glyph) => glyph.style.opacity === "1")).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
