import { describe, expect, test, vi } from "vitest";
import { startSiteChrome } from "./controller";
import { createContactGlyphTitle } from "./contact-title";
import { startCaseScroll } from "./controller/case-scroll";
import { startEndingFooter } from "./controller/ending-footer";
import { startJourneyState, type JourneyStateTargets } from "./controller/journey-state";

class TestStyle {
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

class TestElement {
  readonly dataset: Record<string, string> = {};
  readonly style = new TestStyle();
  textContent: string | null = null;
  open = false;
  scrollTop = 0;
  scrollLeft = 0;
  scrollHeight = 1;
  clientHeight = 1;
  scrollWidth = 1;
  clientWidth = 1;
  offsetTop = 0;
  offsetHeight = 1;
  hidden = false;
  className = "";
  readonly children: TestElement[] = [];
  private readonly attributes = new Map<string, string>();
  private readonly listeners = new Map<string, number>();
  private parent: TestElement | null = null;

  constructor(
    private readonly onListenerAdded: (type: string) => void = () => {},
    private readonly measure: () => object = () => ({
      top: 0,
      bottom: 1,
      left: 0,
      right: 1,
      width: 1,
      height: 1,
    }),
  ) {}

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }

  addEventListener(type: string): void {
    this.listeners.set(type, (this.listeners.get(type) ?? 0) + 1);
    this.onListenerAdded(type);
  }

  removeEventListener(type: string): void {
    const count = this.listeners.get(type) ?? 0;
    if (count <= 1) this.listeners.delete(type);
    else this.listeners.set(type, count - 1);
  }

  listenerCount(type?: string): number {
    if (type !== undefined) return this.listeners.get(type) ?? 0;
    return Array.from(this.listeners.values()).reduce((sum, count) => sum + count, 0);
  }

  getBoundingClientRect(): object {
    return this.measure();
  }

  querySelector(): TestElement | null {
    return null;
  }

  querySelectorAll(): TestElement[] {
    return [];
  }

  append(...children: TestElement[]): void {
    for (const child of children) {
      child.parent = this;
      this.children.push(child);
    }
  }

  remove(): void {
    if (this.parent === null) return;
    const index = this.parent.children.indexOf(this);
    if (index !== -1) this.parent.children.splice(index, 1);
    this.parent = null;
  }
}

describe("startSiteChrome", () => {
  test("does not retain case-scroll ownership when journey cardinality is invalid", () => {
    const caseViewListeners: string[] = [];
    const elements = new Map<string, TestElement>([
      ["[data-chrome-section]", new TestElement()],
      ["[data-chrome-mode]", new TestElement()],
      ["#site-index", new TestElement()],
      ["#site-index > summary", new TestElement()],
      ["[data-index-overlay]", new TestElement()],
      [".site-index__nav", new TestElement()],
      ["[data-index-now]", new TestElement()],
      ["[data-index-note-line]", new TestElement()],
      ["#contact", new TestElement()],
      [".chapter-copy--contact", new TestElement()],
      ["#contact-title", new TestElement()],
      [".site-footer", new TestElement()],
      [".skip-link", new TestElement()],
      ["#content", new TestElement()],
      ["#case-view", new TestElement((type) => caseViewListeners.push(type))],
      [".case-view__content", new TestElement()],
      ["#case-steps", new TestElement()],
      ["#case-registry-list", new TestElement()],
    ]);
    const observerTypes: string[] = [];
    class TestResizeObserver {
      constructor() {
        observerTypes.push("resize");
      }
      observe(): void {}
      disconnect(): void {}
    }
    class TestMutationObserver {
      constructor() {
        observerTypes.push("mutation");
      }
      observe(): void {}
      disconnect(): void {}
    }
    const root = new TestElement();

    vi.stubGlobal("Element", TestElement);
    vi.stubGlobal("HTMLElement", TestElement);
    vi.stubGlobal("HTMLDetailsElement", TestElement);
    vi.stubGlobal("HTMLAnchorElement", TestElement);
    vi.stubGlobal("HTMLHeadingElement", TestElement);
    vi.stubGlobal("HTMLCanvasElement", TestElement);
    vi.stubGlobal("ResizeObserver", TestResizeObserver);
    vi.stubGlobal("MutationObserver", TestMutationObserver);
    vi.stubGlobal("document", {
      documentElement: root,
      querySelector: (selector: string) => elements.get(selector) ?? null,
      querySelectorAll: () => [],
      createElement: () => new TestElement(),
    });
    vi.stubGlobal("window", {
      matchMedia: () => ({ matches: false }),
    });

    try {
      expect(() => startSiteChrome()).toThrowError("Journey state and node counts differ.");
      expect(caseViewListeners).toEqual([]);
      expect(observerTypes).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("rolls back acquired case-scroll resources when a later child fails", () => {
    const caseView = new TestElement();
    const caseContent = new TestElement();
    const steps = new TestElement();
    const registry = new TestElement();
    const elements = new Map<string, TestElement>([
      ["[data-chrome-section]", new TestElement()],
      ["[data-chrome-mode]", new TestElement()],
      ["#site-index", new TestElement()],
      ["#site-index > summary", new TestElement()],
      ["[data-index-overlay]", new TestElement()],
      [".site-index__nav", new TestElement()],
      ["[data-index-now]", new TestElement()],
      ["[data-index-note-line]", new TestElement()],
      ["#contact", new TestElement()],
      [".chapter-copy--contact", new TestElement()],
      ["#contact-title", new TestElement()],
      [".site-footer", new TestElement()],
      [".skip-link", new TestElement()],
      ["#content", new TestElement()],
      ["#case-view", caseView],
      [".case-view__content", caseContent],
      ["#case-steps", steps],
      ["#case-registry-list", registry],
    ]);
    const failure = new Error("journey measurement failed");
    const journeyNodes = Array.from({ length: 9 }, (_, index) =>
      new TestElement(undefined, index === 1 ? () => { throw failure; } : undefined));
    const observers: Array<{ disconnected: boolean }> = [];
    class TestObserver {
      disconnected = false;
      constructor() {
        observers.push(this);
      }
      observe(): void {}
      disconnect(): void {
        this.disconnected = true;
      }
    }
    const root = new TestElement();

    vi.stubGlobal("Element", TestElement);
    vi.stubGlobal("HTMLElement", TestElement);
    vi.stubGlobal("HTMLDetailsElement", TestElement);
    vi.stubGlobal("HTMLAnchorElement", TestElement);
    vi.stubGlobal("HTMLHeadingElement", TestElement);
    vi.stubGlobal("HTMLCanvasElement", TestElement);
    vi.stubGlobal("ResizeObserver", TestObserver);
    vi.stubGlobal("MutationObserver", TestObserver);
    vi.stubGlobal("document", {
      documentElement: root,
      querySelector: (selector: string) => elements.get(selector) ?? null,
      querySelectorAll: (selector: string) => selector === "[data-journey]" ? journeyNodes : [],
      createElement: () => new TestElement(),
    });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });

    try {
      expect(() => startSiteChrome()).toThrow(failure);
      expect(caseView.listenerCount()).toBe(0);
      expect(caseView.children).toEqual([]);
      expect(steps.listenerCount()).toBe(0);
      expect(registry.listenerCount()).toBe(0);
      expect(observers).toHaveLength(4);
      expect(observers.every(({ disconnected }) => disconnected)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("child chrome construction", () => {
  test("validates all case-scroll elements before acquiring resources", () => {
    const caseView = new TestElement();
    const caseContent = new TestElement();
    const steps = new TestElement();
    const elements = new Map<string, TestElement>([
      ["#case-view", caseView],
      [".case-view__content", caseContent],
      ["#case-steps", steps],
    ]);
    let createdElements = 0;
    let createdObservers = 0;

    vi.stubGlobal("Element", TestElement);
    vi.stubGlobal("HTMLElement", TestElement);
    vi.stubGlobal("ResizeObserver", class {
      constructor() { createdObservers += 1; }
    });
    vi.stubGlobal("MutationObserver", class {
      constructor() { createdObservers += 1; }
    });
    vi.stubGlobal("document", {
      querySelector: (selector: string) => elements.get(selector) ?? null,
      createElement: () => {
        createdElements += 1;
        return new TestElement();
      },
    });

    try {
      expect(() => startCaseScroll({ root: new HTMLElement(), onCaseOpenChange: () => {} }))
        .toThrowError("Missing site chrome element: #case-registry-list");
      expect(createdElements).toBe(0);
      expect(createdObservers).toBe(0);
      expect(caseView.listenerCount()).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("rolls back case-scroll resources when observation fails after acquisition", () => {
    const caseView = new TestElement();
    const elements = new Map<string, TestElement>([
      ["#case-view", caseView],
      [".case-view__content", new TestElement()],
      ["#case-steps", new TestElement()],
      ["#case-registry-list", new TestElement()],
    ]);
    let disconnected = false;
    const failure = new Error("observation failed");

    vi.stubGlobal("Element", TestElement);
    vi.stubGlobal("HTMLElement", TestElement);
    vi.stubGlobal("ResizeObserver", class {
      observe(): void { throw failure; }
      disconnect(): void { disconnected = true; }
    });
    vi.stubGlobal("MutationObserver", class {});
    vi.stubGlobal("document", {
      querySelector: (selector: string) => elements.get(selector) ?? null,
      createElement: () => new TestElement(),
    });

    try {
      expect(() => startCaseScroll({ root: new HTMLElement(), onCaseOpenChange: () => {} }))
        .toThrow(failure);
      expect(disconnected).toBe(true);
      expect(caseView.listenerCount()).toBe(0);
      expect(caseView.children).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("validates the footer identity leaf before mutating the title", () => {
    vi.stubGlobal("HTMLElement", TestElement);
    vi.stubGlobal("HTMLHeadingElement", TestElement);
    const root = new HTMLElement();
    const contact = new HTMLElement();
    const contactCopy = new HTMLElement();
    const title = new HTMLHeadingElement();
    const footer = new HTMLElement();
    const identity = new TestElement();
    const elements = new Map<string, TestElement>([
      ["[data-footer-status]", new TestElement()],
      [".site-footer__identity", identity],
    ]);
    let progressListeners = 0;

    vi.stubGlobal("document", {
      querySelector: (selector: string) => elements.get(selector) ?? null,
    });
    vi.stubGlobal("window", {
      addEventListener: () => { progressListeners += 1; },
      matchMedia: () => ({ matches: false }),
    });
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    try {
      expect(() => startEndingFooter({
        root,
        contact,
        contactCopy,
        contactTitle: title,
        footer,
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
      })).toThrowError(
        "Missing site chrome element: .site-footer__identity > span:last-child",
      );
      expect(title.children).toEqual([]);
      expect(progressListeners).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("createContactGlyphTitle", () => {
  test("rewrites glyph styles only when the resolved progress changes", () => {
    let styleWrites = 0;
    const makeStyle = (): Record<string, string> => {
      const store: Record<string, string> = {};
      return new Proxy(store, {
        set(target, property, value) {
          if (typeof property === "string") {
            target[property] = value;
            styleWrites += 1;
          }
          return true;
        },
      });
    };
    class SpanNode {
      className = "";
      textContent: string | null = null;
      readonly style = makeStyle();
      setAttribute(): void {}
      append(): void {}
    }
    vi.stubGlobal("document", {
      createElement: () => new SpanNode(),
      createTextNode: () => ({}),
    });
    const heading = { textContent: "CONTACT", replaceChildren: () => {} };

    try {
      const title = createContactGlyphTitle(heading as unknown as HTMLHeadingElement);
      styleWrites = 0;

      title.setProgress(1, false);
      const afterReveal = styleWrites;
      expect(afterReveal).toBeGreaterThan(0);

      title.setProgress(1, false);
      expect(styleWrites).toBe(afterReveal);

      title.setProgress(0.5, false);
      const afterMove = styleWrites;
      expect(afterMove).toBeGreaterThan(afterReveal);

      title.setProgress(0.5, false);
      expect(styleWrites).toBe(afterMove);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("startJourneyState", () => {
  test("publishes stable chrome text only when its derived value changes", () => {
    let chromeNameWrites = 0;
    const rootDataset = new Proxy<Record<string, string>>({}, {
      set(store, property, value) {
        if (typeof property === "string") {
          store[property] = value;
          chromeNameWrites += 1;
        }
        return true;
      },
      deleteProperty(store, property) {
        if (typeof property === "string" && property in store) {
          delete store[property];
          chromeNameWrites += 1;
        }
        return true;
      },
    });

    class TextTarget {
      writes = 0;
      private value: string | null = null;
      get textContent(): string | null {
        return this.value;
      }
      set textContent(next: string | null) {
        this.value = next;
        this.writes += 1;
      }
    }

    class RailNode {
      className = "";
      textContent: string | null = null;
      readonly style: Record<string, string> = {};
      setAttribute(): void {}
      addEventListener(): void {}
      removeEventListener(): void {}
      append(): void {}
      insertBefore(): void {}
      remove(): void {}
      getBoundingClientRect(): object {
        return { top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 };
      }
    }

    const rectAt = (top: number) => () =>
      ({ top, left: 0, width: 0, height: 0, bottom: top, right: 0 });
    const journeyNodes = [
      { getBoundingClientRect: rectAt(0) },
      { getBoundingClientRect: rectAt(1500) },
      { getBoundingClientRect: rectAt(3000) },
    ];
    const section = new TextTarget();
    const mode = new TextTarget();
    const indexNow = new TextTarget();
    const scrollWindow = { scrollY: 0, innerHeight: 1000 };

    vi.stubGlobal("window", scrollWindow);
    vi.stubGlobal("document", {
      documentElement: { scrollHeight: 3000 },
      body: new RailNode(),
      querySelector: () => null,
      createElement: () => new RailNode(),
    });

    try {
      const handle = startJourneyState({
        root: { dataset: rootDataset },
        section,
        mode,
        contact: { offsetTop: 2500, offsetParent: null },
        indexLinks: [],
        indexNow,
        journeyNodes,
      } as unknown as JourneyStateTargets);

      // Anchors resolve to [0, 1000, 2000]; the top establishes the index state.
      handle.updateFromScroll(null);
      expect([section.writes, mode.writes, indexNow.writes, chromeNameWrites]).toEqual([1, 1, 1, 0]);

      // An identical frame writes nothing.
      handle.updateFromScroll(null);
      expect([section.writes, mode.writes, indexNow.writes, chromeNameWrites]).toEqual([1, 1, 1, 0]);

      // Header threshold crosses within the same anchor: only the name moves.
      scrollWindow.scrollY = 400;
      handle.updateFromScroll(null);
      expect([section.writes, mode.writes, indexNow.writes, chromeNameWrites]).toEqual([1, 1, 1, 1]);

      // Anchor transition rewrites section, mode and summary.
      scrollWindow.scrollY = 1000;
      handle.updateFromScroll(null);
      expect([section.writes, mode.writes, indexNow.writes, chromeNameWrites]).toEqual([2, 2, 2, 1]);

      // Material-mode override at the same anchor rewrites mode and summary only.
      handle.updateFromScroll("wire");
      expect([section.writes, mode.writes, indexNow.writes, chromeNameWrites]).toEqual([2, 3, 3, 1]);

      // Repeating the override writes nothing.
      handle.updateFromScroll("wire");
      expect([section.writes, mode.writes, indexNow.writes, chromeNameWrites]).toEqual([2, 3, 3, 1]);

      handle.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
