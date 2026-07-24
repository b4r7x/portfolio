import { beforeEach, describe, expect, test, vi } from "vitest";
import { MaterialInstrument } from "./material-instrument";

class MockNode {}
class MockElement extends MockNode {}

type ListenerMap = Map<string, EventListener>;

function makeButton(mode: string) {
  const button = Object.create(MockElement.prototype) as {
    type: string;
    dataset: { materialMode: string };
    setAttribute: ReturnType<typeof vi.fn>;
    closest: (selector: string) => unknown;
  };
  Object.assign(button, {
    type: "button",
    dataset: { materialMode: mode },
    setAttribute: vi.fn(),
    closest(selector: string) {
      return selector === "[data-material-mode]" ? button : null;
    },
  });
  return button;
}

function instrumentDom() {
  const section = { className: "chapter--xray" } as unknown as Element;
  const controlListeners: ListenerMap = new Map();
  const buttons = ["solid", "wire", "points", "glyphs"].map((mode) => makeButton(mode));
  const controls = {
    className: "material-switcher",
    addEventListener: vi.fn((type: string, listener: EventListener) => {
      controlListeners.set(type, listener);
    }),
    removeEventListener: vi.fn(),
    contains: (node: unknown) => buttons.some((button) => button === node),
  };
  const status = {
    dataset: { materialStatus: "" },
    textContent: "Auto / scroll-controlled",
  };

  vi.stubGlobal("Node", MockNode);
  vi.stubGlobal("Element", MockElement);
  vi.stubGlobal("document", {
    querySelector(selector: string) {
      if (selector === ".chapter--xray") return section;
      if (selector === ".material-switcher") return controls;
      if (selector === "[data-material-status]") return status;
      return null;
    },
    querySelectorAll(selector: string) {
      if (selector === "[data-material-mode]") return buttons;
      return [];
    },
  });
  vi.stubGlobal("window", {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  });

  let observerCallback: IntersectionObserverCallback = () => {};
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe = observe;
      disconnect = disconnect;
      constructor(callback: IntersectionObserverCallback) {
        observerCallback = callback;
      }
    },
  );

  const emitIntersection = (isIntersecting: boolean, intersectionRatio: number): void => {
    observerCallback(
      [{ target: section, isIntersecting, intersectionRatio }] as unknown as IntersectionObserverEntry[],
      {} as IntersectionObserver,
    );
  };
  const showSection = (): void => emitIntersection(true, 0.5);
  const hideSection = (): void => emitIntersection(false, 0);

  return { controls, controlListeners, status, buttons, observe, disconnect, showSection, hideSection };
}

describe("MaterialInstrument", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  test("start and dispose are symmetric for control listeners", () => {
    const { controls, observe, disconnect } = instrumentDom();
    const instrument = new MaterialInstrument({ onChange: () => {} });
    instrument.start();
    instrument.dispose();

    expect(controls.addEventListener).toHaveBeenCalled();
    expect(controls.removeEventListener).toHaveBeenCalled();
    expect(observe).toHaveBeenCalled();
    expect(disconnect).toHaveBeenCalled();
  });

  test("Escape clears a locked material mode", () => {
    const { controlListeners, status, buttons, showSection } = instrumentDom();
    const changes: Array<string | null> = [];
    const instrument = new MaterialInstrument({ onChange: (mode) => changes.push(mode) });
    instrument.start();
    showSection();

    controlListeners.get("click")?.({ target: buttons[0] } as unknown as MouseEvent);
    controlListeners.get("keydown")?.({ key: "Escape" } as KeyboardEvent);

    expect(status.textContent).toBe("Auto / scroll-controlled");
    expect(buttons[0]?.setAttribute).toHaveBeenCalledWith("aria-pressed", "false");
    expect(changes.at(-1)).toBeNull();
  });

  test("restores the locked material after the section departs and re-enters", () => {
    const { controlListeners, status, buttons, showSection, hideSection } = instrumentDom();
    const changes: Array<string | null> = [];
    const instrument = new MaterialInstrument({ onChange: (mode) => changes.push(mode) });
    instrument.start();
    showSection();
    controlListeners.get("click")?.({ target: buttons[0] } as unknown as MouseEvent);
    expect(status.textContent).toBe("solid / locked");

    hideSection();
    expect(changes.at(-1)).toBeNull();
    expect(status.textContent).toBe("Auto / scroll-controlled");

    showSection();
    expect(changes.at(-1)).toBe("solid");
    expect(status.textContent).toBe("solid / locked");
    expect(buttons[0]?.setAttribute).toHaveBeenCalledWith("aria-pressed", "true");
  });

  test("keeps the keyboard preview when focus moves between material controls", () => {
    const { controlListeners, status, buttons, showSection } = instrumentDom();
    const changes: Array<string | null> = [];
    const instrument = new MaterialInstrument({ onChange: (mode) => changes.push(mode) });
    instrument.start();
    showSection();

    controlListeners.get("focusin")?.({ target: buttons[1] } as unknown as FocusEvent);
    expect(status.textContent).toBe("wire / preview");
    expect(changes.at(-1)).toBe("wire");

    const settledChanges = changes.length;
    controlListeners.get("focusout")?.({
      target: buttons[1],
      relatedTarget: buttons[2],
    } as unknown as FocusEvent);
    expect(status.textContent).toBe("wire / preview");
    expect(changes.length).toBe(settledChanges);

    controlListeners.get("focusout")?.({
      target: buttons[2],
      relatedTarget: null,
    } as unknown as FocusEvent);
    expect(status.textContent).toBe("Auto / scroll-controlled");
    expect(changes.at(-1)).toBeNull();
  });

  test("publishes wire, points, and glyph preview modes", () => {
    const { controlListeners, showSection } = instrumentDom();
    const changes: string[] = [];
    const instrument = new MaterialInstrument({
      onChange: (mode) => {
        if (mode !== null) changes.push(mode);
      },
    });
    instrument.start();
    showSection();
    for (const mode of ["wire", "points", "glyphs"] as const) {
      controlListeners.get("pointerover")?.({
        target: makeButton(mode),
      } as unknown as PointerEvent);
    }
    expect(changes).toEqual(["wire", "points", "glyphs"]);
  });
});
