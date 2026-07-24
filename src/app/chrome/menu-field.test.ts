import { describe, expect, test, vi } from "vitest";
import { MAX_FIELD_CELLS, resolveFieldGrid, startMenuField } from "./menu-field";

class EventOwner {
  private readonly listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();

  constructor(private readonly onAdd: (type: string) => void = () => {}) {}

  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    const listeners = this.listeners.get(type) ?? new Set<EventListenerOrEventListenerObject>();
    listeners.add(listener);
    this.listeners.set(type, listeners);
    this.onAdd(type);
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    this.listeners.get(type)?.delete(listener);
  }

  // Fires every listener still registered for the type and reports how many ran,
  // so a teardown that removed a wrong-identity callback leaves an observable one.
  dispatch(type: string, event: Event): number {
    const listeners = this.listeners.get(type);
    if (listeners === undefined) return 0;
    for (const listener of listeners) {
      if (typeof listener === "function") listener(event);
      else listener.handleEvent(event);
    }
    return listeners.size;
  }
}

class FakeStyle {
  width = "";
  height = "";
}

class FakeElement extends EventOwner {
  readonly dataset: Record<string, string> = {};
  readonly style = new FakeStyle();
  readonly attributes: Array<{ readonly name: string; readonly value: string }> = [];
  width = 0;
  height = 0;

  getBoundingClientRect(): { readonly width: number; readonly height: number } {
    return { width: 100, height: 100 };
  }

  removeAttribute(name: string): void {
    const index = this.attributes.findIndex((attribute) => attribute.name === name);
    if (index !== -1) this.attributes.splice(index, 1);
  }

  setAttribute(name: string, value: string): void {
    this.removeAttribute(name);
    this.attributes.push({ name, value });
  }
}

class FakeObserver {
  disconnected = false;

  observe(): void {}

  disconnect(): void {
    this.disconnected = true;
  }
}

function createMediaQueryList(owner: EventOwner): MediaQueryList {
  return {
    matches: false,
    media: "",
    onchange: null,
    // Production drives the field through the modern listener API only.
    addListener: () => {},
    removeListener: () => {},
    addEventListener: (type: string, listener: EventListenerOrEventListenerObject | null): void => {
      if (listener) owner.addEventListener(type, listener);
    },
    removeEventListener: (type: string, listener: EventListenerOrEventListenerObject | null): void => {
      if (listener) owner.removeEventListener(type, listener);
    },
    dispatchEvent: () => true,
  };
}

function setReadonlyProperty(target: object, property: string, value: unknown): void {
  Object.defineProperty(target, property, { configurable: true, value });
}

describe("resolveFieldGrid", () => {
  test("renders the intended density on typical desktop viewports", () => {
    expect(resolveFieldGrid(1440, 900)).toEqual({ cellWidth: 11, cellHeight: 15, fontSize: 9 });
    expect(resolveFieldGrid(700, 900)).toEqual({ cellWidth: 10, cellHeight: 14, fontSize: 8 });
  });

  test("holds the grid within the cell budget on ultrawide and 4K overlays", () => {
    // The field loop steps from cell/2 across the extent, so this is the exact
    // per-frame cell count that each source-field pass runs over.
    const cellCount = (extent: number, cell: number): number => Math.ceil((extent - cell / 2) / cell);
    for (const [width, height] of [[3840, 2160], [5120, 1440]] as const) {
      const grid = resolveFieldGrid(width, height);
      const cells = cellCount(width, grid.cellWidth) * cellCount(height, grid.cellHeight);
      expect(cells).toBeLessThanOrEqual(MAX_FIELD_CELLS);
    }
  });
});

describe("startMenuField", () => {
  test("leaves no live field effects when a final setup step fails", () => {
    const failure = new Error("desktop motion listener failed");
    const root = new FakeElement();
    const overlay = new FakeElement();
    const canvas = new FakeElement();
    const context = { setTransform: () => {}, clearRect: () => {}, fillText: () => {} };
    const documentOwner = new EventOwner();
    const reducedMotionOwner = new EventOwner();
    const desktopMotionOwner = new EventOwner((type) => {
      if (type === "change") throw failure;
    });
    const observers: FakeObserver[] = [];
    class Observer extends FakeObserver {
      constructor() {
        super();
        observers.push(this);
      }
    }

    setReadonlyProperty(overlay, "querySelector", (selector: string) =>
      selector === "[data-index-field]" ? canvas : null);
    setReadonlyProperty(canvas, "getContext", () => context);
    vi.stubGlobal("MutationObserver", Observer);
    vi.stubGlobal("ResizeObserver", Observer);
    vi.stubGlobal("document", Object.assign(documentOwner, {
      documentElement: root,
      hidden: false,
    }));
    let mediaQuery = 0;
    vi.stubGlobal("window", {
      devicePixelRatio: 1,
      matchMedia: () => mediaQuery++ === 0
        ? createMediaQueryList(reducedMotionOwner)
        : createMediaQueryList(desktopMotionOwner),
    });

    try {
      expect(() => startMenuField(overlay as unknown as HTMLElement)).toThrow(failure);
      expect(observers).toHaveLength(2);
      expect(observers.every((observer) => observer.disconnected)).toBe(true);
      // Dispatching each registered event after the aborted setup fires nothing:
      // cleanup removed the exact callbacks it added, so no field listener leaks.
      expect(overlay.dispatch("pointermove", new Event("pointermove"))).toBe(0);
      expect(overlay.dispatch("pointerleave", new Event("pointerleave"))).toBe(0);
      expect(documentOwner.dispatch("visibilitychange", new Event("visibilitychange"))).toBe(0);
      expect(reducedMotionOwner.dispatch("change", new Event("change"))).toBe(0);
      expect(desktopMotionOwner.dispatch("change", new Event("change"))).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
