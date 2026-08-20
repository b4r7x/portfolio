import { describe, expect, test, vi } from "vitest";
import { startSiteChrome } from "../controller";
import { startIndexMenu } from "./index-menu";
import { startJourneyState } from "./journey-state";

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

const listenerCounts = new WeakMap<object, Map<string, number>>();

class EventOwner {
  private readonly listeners = new Map<string, number>();

  constructor(private readonly onAdd: (type: string) => void = () => {}) {
    listenerCounts.set(this, this.listeners);
  }

  addEventListener(type: string): void {
    this.onAdd(type);
    this.listeners.set(type, (this.listeners.get(type) ?? 0) + 1);
  }

  removeEventListener(type: string): void {
    const count = this.listeners.get(type) ?? 0;
    if (count <= 1) this.listeners.delete(type);
    else this.listeners.set(type, count - 1);
  }
}

function listenerCount(owner: object): number {
  const listeners = listenerCounts.get(owner);
  return listeners === undefined
    ? 0
    : Array.from(listeners.values()).reduce((sum, count) => sum + count, 0);
}

function createMediaQueryList(matches: boolean): MediaQueryList {
  const owner = new EventOwner();
  return {
    matches,
    media: "",
    onchange: null,
    addListener: () => owner.addEventListener("change"),
    removeListener: () => owner.removeEventListener("change"),
    addEventListener: (type: string) => owner.addEventListener(type),
    removeEventListener: (type: string) => owner.removeEventListener(type),
    dispatchEvent: () => true,
  };
}

class FakeElement extends EventOwner {
  readonly dataset: Record<string, string> = {};
  readonly style = new FakeStyle();
  readonly children: FakeElement[] = [];
  readonly attributes: Array<{ readonly name: string; readonly value: string }> = [];
  textContent: string | null = null;
  parentElement: FakeElement | null = null;
  offsetParent: FakeElement | null = null;
  open = false;
  hidden = false;
  scrollTop = 0;
  scrollLeft = 0;
  scrollHeight = 1;
  scrollWidth = 1;
  clientHeight = 1;
  clientWidth = 1;
  offsetTop = 0;
  offsetHeight = 1;
  width = 0;
  height = 0;
  className = "";
  private readonly attributeValues = new Map<string, string>();

  constructor(
    onAdd?: (type: string) => void,
    private readonly measure: () => object = () => ({
      top: 0,
      bottom: 100,
      left: 0,
      right: 100,
      width: 100,
      height: 100,
    }),
    private readonly onRemove: () => void = () => {},
  ) {
    super(onAdd);
  }

  querySelector(): FakeElement | null {
    return null;
  }

  querySelectorAll(): FakeElement[] {
    return [];
  }

  closest(): FakeElement | null {
    return null;
  }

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

  append(...children: FakeElement[]): void {
    for (const child of children) {
      child.parentElement = this;
      this.children.push(child);
    }
  }

  insertBefore(child: FakeElement, before: FakeElement): void {
    child.parentElement = this;
    const index = this.children.indexOf(before);
    this.children.splice(index === -1 ? this.children.length : index, 0, child);
  }

  remove(): void {
    if (this.parentElement !== null) {
      const index = this.parentElement.children.indexOf(this);
      if (index !== -1) this.parentElement.children.splice(index, 1);
      this.parentElement = null;
    }
    this.onRemove();
  }

  focus(): void {}
}

class FakeObserver {
  disconnected = false;

  observe(): void {}

  disconnect(): void {
    this.disconnected = true;
  }
}

function installElementGlobals(): void {
  vi.stubGlobal("Element", FakeElement);
  vi.stubGlobal("Node", FakeElement);
  vi.stubGlobal("HTMLElement", FakeElement);
  vi.stubGlobal("HTMLDetailsElement", FakeElement);
  vi.stubGlobal("HTMLAnchorElement", FakeElement);
  vi.stubGlobal("HTMLHeadingElement", FakeElement);
  vi.stubGlobal("HTMLCanvasElement", FakeElement);
}

function setReadonlyProperty(target: object, property: string, value: unknown): void {
  Object.defineProperty(target, property, { configurable: true, value });
}

describe("chrome construction atomicity", () => {
  test("removes the section rail when its media binding fails", () => {
    installElementGlobals();
    const failure = new Error("rail media binding failed");
    const body = new FakeElement();
    const rail = new FakeElement();
    const created = [rail];
    const root = new HTMLElement();
    setReadonlyProperty(root, "scrollHeight", 2_000);
    const nodes = Array.from({ length: 10 }, () => new HTMLElement());
    const documentOwner = new EventOwner();

    vi.stubGlobal("document", Object.assign(documentOwner, {
      body,
      documentElement: root,
      createElement: () => created.shift() ?? new FakeElement(),
      querySelector: () => null,
    }));
    vi.stubGlobal("window", {
      innerHeight: 800,
      scrollY: 0,
      matchMedia: () => ({
        matches: false,
        addEventListener: () => { throw failure; },
        removeEventListener: () => {},
      }),
    });

    try {
      expect(() => startJourneyState({
        root,
        section: new HTMLElement(),
        mode: new HTMLElement(),
        indexLinks: [],
        indexNow: new HTMLElement(),
        journeyNodes: nodes,
        main: new HTMLElement(),
      })).toThrow(failure);
      // The rail is inserted before the media listener is bound, so a failed
      // binding must leave nothing of it on the host.
      expect(body.children).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("releases menu resources when the final listener acquisition fails", () => {
    installElementGlobals();
    const failure = new Error("pointer listener failed");
    const root = new HTMLElement();
    const overlay = new HTMLElement();
    const context = { setTransform: () => {}, clearRect: () => {}, fillText: () => {} };
    const canvas = new HTMLCanvasElement();
    setReadonlyProperty(canvas, "getContext", () => context);
    setReadonlyProperty(overlay, "querySelector", (selector: string) =>
      selector === "[data-index-field]" ? canvas : null);
    const index = new HTMLDetailsElement();
    const row = new HTMLAnchorElement();
    const spans = [new HTMLElement(), new HTMLElement()];
    spans[0].textContent = "01";
    spans[1].textContent = "WORK";
    row.style.setProperty("--decode-start", "7ms");
    setReadonlyProperty(
      row,
      "querySelectorAll",
      (selector: string) => selector === "span" ? spans : [],
    );
    setReadonlyProperty(index, "querySelectorAll", (selector: string) =>
      selector === ".site-index__nav a" ? [row] : []);
    const glyphOwner = new HTMLElement();
    const glyph = new HTMLElement();
    glyph.textContent = "ABOUT";
    setReadonlyProperty(glyph, "parentElement", glyphOwner);
    setReadonlyProperty(glyph, "closest", () => glyphOwner);
    const documentOwner = new EventOwner((type) => {
      if (type === "pointerdown") throw failure;
    });
    const observers: FakeObserver[] = [];
    class Observer extends FakeObserver {
      constructor() {
        super();
        observers.push(this);
      }
    }
    const reducedMotion = createMediaQueryList(false);
    const desktopMotion = createMediaQueryList(false);
    const queryAll = (selector: string): HTMLElement[] =>
      selector === ".site-index__nav a > span:last-child" ? [glyph] : [];

    vi.stubGlobal("MutationObserver", Observer);
    vi.stubGlobal("ResizeObserver", Observer);
    vi.stubGlobal("document", Object.assign(documentOwner, {
      documentElement: root,
      hidden: false,
      querySelector: (selector: string) => selector === "[data-index-overlay]" ? overlay : null,
      querySelectorAll: queryAll,
    }));
    let mediaQuery = 0;
    vi.stubGlobal("window", {
      devicePixelRatio: 1,
      matchMedia: () => mediaQuery++ === 0 ? reducedMotion : desktopMotion,
      clearTimeout: () => {},
      setTimeout: () => 1,
    });

    try {
      expect(() => startIndexMenu({
        root,
        index,
        indexToggle: new HTMLElement(),
        indexOverlay: overlay,
        indexNav: new HTMLElement(),
        indexNote: new HTMLElement(),
        reducedMotion,
        indexLinks: [],
        indexBaseline: { open: false, closing: undefined, rootOpen: undefined, ariaExpanded: null },
        indexLinkBaselines: [],
        indexNoteText: null,
      })).toThrow(failure);
      expect(observers).toHaveLength(2);
      expect(observers.every((observer) => observer.disconnected)).toBe(true);
      expect(listenerCount(overlay)).toBe(0);
      expect(listenerCount(glyphOwner)).toBe(0);
      expect(listenerCount(documentOwner)).toBe(0);
      expect(row.style.getPropertyValue("--decode-start")).toBe("7ms");
      expect(row.style.getPropertyValue("--decode-run")).toBe("");
      expect(glyphOwner.hasAttribute("aria-label")).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("continues site rollback after cleanup throws and rethrows the startup failure", () => {
    installElementGlobals();
    const startupFailure = new Error("journey measurement failed");
    const cleanupFailure = new Error("rail removal failed");
    const section = new FakeElement();
    section.textContent = "baseline";
    const body = new FakeElement();
    const rootRail = new FakeElement();
    const caseRail = new FakeElement(undefined, undefined, () => {
      section.textContent = "dirty";
      throw cleanupFailure;
    });
    const created = [caseRail, new FakeElement(), new FakeElement(), new FakeElement(), rootRail];
    const caseView = new FakeElement();
    const elements = new Map<string, FakeElement>([
      ["[data-chrome-section]", section],
      ["[data-chrome-mode]", new FakeElement()],
      ["#site-index", new FakeElement()],
      ["#site-index > summary", new FakeElement()],
      ["[data-index-overlay]", new FakeElement()],
      [".site-index__nav", new FakeElement()],
      ["[data-index-now]", new FakeElement()],
      ["[data-index-note-line]", new FakeElement()],
      ["#contact", new FakeElement()],
      [".chapter-copy--contact", new FakeElement()],
      ["#contact-title", new FakeElement()],
      [".site-footer", new FakeElement()],
      [".skip-link", new FakeElement()],
      ["#content", new FakeElement()],
      ["#case-view", caseView],
      [".case-view__content", new FakeElement()],
      ["#case-steps", new FakeElement()],
      ["#case-registry-list", new FakeElement()],
    ]);
    const journeyNodes = Array.from({ length: 10 }, (_, index) => new FakeElement(
      undefined,
      index === 1 ? () => { throw startupFailure; } : undefined,
    ));
    const documentOwner = new EventOwner();
    const reducedMotion = Object.assign(new EventOwner(), { matches: false });

    vi.stubGlobal("ResizeObserver", FakeObserver);
    vi.stubGlobal("MutationObserver", FakeObserver);
    vi.stubGlobal("document", Object.assign(documentOwner, {
      body,
      documentElement: new FakeElement(),
      querySelector: (selector: string) => elements.get(selector) ?? null,
      querySelectorAll: (selector: string) => selector === "[data-journey]" ? journeyNodes : [],
      createElement: () => created.shift() ?? new FakeElement(),
    }));
    vi.stubGlobal("window", { matchMedia: () => reducedMotion, innerHeight: 800, scrollY: 0 });

    try {
      expect(() => startSiteChrome()).toThrow(startupFailure);
      expect(section.textContent).toBe("baseline");
      expect(listenerCount(caseView)).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("close mirrors data-index-closing on the root for the field canvas and clears it on finish and dispose", () => {
    installElementGlobals();
    const root = new FakeElement();
    const index = new FakeElement();
    const overlay = new FakeElement();
    const reducedMotion = createMediaQueryList(false);
    const desktopMotion = createMediaQueryList(false);
    const timerCallbacks: (() => void)[] = [];
    let timerDelay = 0;
    let clearedTimer = false;

    vi.stubGlobal("MutationObserver", FakeObserver);
    vi.stubGlobal("ResizeObserver", FakeObserver);
    vi.stubGlobal("document", Object.assign(new EventOwner(), {
      documentElement: root,
      hidden: false,
      querySelector: (selector: string) => selector === "[data-index-overlay]" ? overlay : null,
      querySelectorAll: () => [],
    }));
    let mediaQuery = 0;
    vi.stubGlobal("window", {
      devicePixelRatio: 1,
      matchMedia: () => mediaQuery++ === 0 ? reducedMotion : desktopMotion,
      setTimeout: (callback: () => void, delay: number) => {
        timerCallbacks.push(callback);
        timerDelay = delay;
        return 7;
      },
      clearTimeout: () => {
        clearedTimer = true;
      },
    });

    try {
      const handle = startIndexMenu({
        root: root as unknown as HTMLElement,
        index: index as unknown as HTMLDetailsElement,
        indexToggle: new FakeElement() as unknown as HTMLElement,
        indexOverlay: overlay as unknown as HTMLElement,
        indexNav: new FakeElement() as unknown as HTMLElement,
        indexNote: new FakeElement() as unknown as HTMLElement,
        reducedMotion,
        indexLinks: [],
        indexBaseline: { open: false, closing: undefined, rootOpen: undefined, ariaExpanded: null },
        indexLinkBaselines: [],
        indexNoteText: null,
      });

      index.open = true;
      handle.close(false);
      expect(index.dataset.closing).toBe("true");
      expect(root.dataset.indexClosing).toBe("true");
      expect(timerDelay).toBe(340);

      timerCallbacks.shift()?.();
      expect(index.dataset.closing).toBeUndefined();
      expect(root.dataset.indexClosing).toBeUndefined();
      expect(index.open).toBe(false);

      index.open = true;
      handle.close(false);
      expect(root.dataset.indexClosing).toBe("true");
      handle.dispose();
      expect(root.dataset.indexClosing).toBeUndefined();
      expect(clearedTimer).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
