import { afterEach, describe, expect, test } from "vitest";
import { createBeatScrub } from "./beat-scrub";
import { createWorkDirectory, type WorkReadout } from "./directory";

// The unit runs under vitest's node environment (no DOM), so the directory,
// its rows, the readout and the two MediaQueryLists are hand-stubbed. The
// stubs model only the surface the directory touches: an event registry, a
// dataset/classList, and MQLs that can emit a live `change`.

type Listener = (event: unknown) => void;

class MockNode {}

class MockElement extends MockNode {
  dataset: Record<string, string> = {};
  textContent = "";
  offsetTop = 0;
  offsetHeight = 0;
  readonly style = { setProperty(): void {}, removeProperty(): void {} };
  private readonly classes = new Set<string>();
  private readonly listeners = new Map<string, Set<Listener>>();
  readonly classList = {
    add: (name: string): void => void this.classes.add(name),
    remove: (name: string): void => void this.classes.delete(name),
    contains: (name: string): boolean => this.classes.has(name),
  };

  addEventListener(type: string, fn: Listener): void {
    const set = this.listeners.get(type) ?? new Set<Listener>();
    set.add(fn);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, fn: Listener): void {
    this.listeners.get(type)?.delete(fn);
  }

  dispatch(type: string, event: unknown): void {
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn(event);
  }

  contains(): boolean {
    return false;
  }

  closest(selector: string): MockElement | null {
    return selector === "[data-directory-project]" && this.dataset.directoryProject !== undefined
      ? this
      : null;
  }
}

class MockMediaQuery {
  private readonly listeners = new Set<Listener>();

  constructor(public matches: boolean) {}

  addEventListener(_type: "change", fn: Listener): void {
    this.listeners.add(fn);
  }

  removeEventListener(_type: "change", fn: Listener): void {
    this.listeners.delete(fn);
  }

  emit(matches: boolean): void {
    this.matches = matches;
    for (const fn of [...this.listeners]) fn({ matches });
  }
}

function createRow(phrase: string): MockElement {
  const row = new MockElement();
  row.dataset.directoryProject = phrase;
  row.dataset.readoutPhrase = phrase;
  row.dataset.readoutCaption = `${phrase} caption`;
  return row;
}

const savedGlobals = new Map<string, PropertyDescriptor | undefined>();

function installGlobal(key: string, value: unknown): void {
  savedGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
}

function setupEnvironment(options: { hover: boolean; reducedMotion: boolean }): {
  directory: MockElement;
  readout: WorkReadout;
  glyphText: () => string;
  hover: MockMediaQuery;
  reduced: MockMediaQuery;
  setActiveElement: (element: MockElement | null) => void;
  runFrame: (now: number) => void;
} {
  const hover = new MockMediaQuery(options.hover);
  const reduced = new MockMediaQuery(options.reducedMotion);
  const activeElement = { current: null as MockElement | null };
  let queue: Array<{ id: number; fn: (now: number) => void }> = [];
  let nextId = 0;

  installGlobal("Element", MockElement);
  installGlobal("Node", MockNode);
  installGlobal("window", {
    matchMedia: (query: string): MockMediaQuery =>
      query === "(hover: hover)"
        ? hover
        : query === "(prefers-reduced-motion: reduce)"
          ? reduced
          : new MockMediaQuery(false),
  });
  installGlobal("document", {
    get activeElement(): MockElement | null {
      return activeElement.current;
    },
  });
  installGlobal("requestAnimationFrame", (fn: (now: number) => void): number => {
    nextId += 1;
    queue.push({ id: nextId, fn });
    return nextId;
  });
  installGlobal("cancelAnimationFrame", (id: number): void => {
    queue = queue.filter((entry) => entry.id !== id);
  });

  const directory = new MockElement();
  const glyph = new MockElement();
  const readout: WorkReadout = {
    root: new MockElement() as unknown as HTMLElement,
    glyphs: [glyph as unknown as HTMLElement],
    caption: new MockElement() as unknown as HTMLElement,
  };

  return {
    directory,
    readout,
    glyphText: () => glyph.textContent,
    hover,
    reduced,
    setActiveElement: (element) => {
      activeElement.current = element;
    },
    runFrame: (now) => {
      const pending = queue;
      queue = [];
      for (const entry of pending) entry.fn(now);
    },
  };
}

afterEach(() => {
  for (const [key, descriptor] of savedGlobals) {
    if (descriptor === undefined) delete (globalThis as Record<string, unknown>)[key];
    else Object.defineProperty(globalThis, key, descriptor);
  }
  savedGlobals.clear();
});

describe("work directory", () => {
  test("a live reduced-motion change settles the decode to its resolved phrase", () => {
    const env = setupEnvironment({ hover: true, reducedMotion: false });
    const row = createRow("diffgazer");
    const handle = createWorkDirectory(env.directory as unknown as HTMLElement, env.readout);

    // Keyboard focus activates the row and starts the scrambling decode.
    env.setActiveElement(row);
    env.directory.dispatch("focusin", { target: row });
    env.runFrame(60);
    // The decode alphabet has no letters, so a scrambled frame can never read
    // as the phrase while it is still resolving.
    expect(env.glyphText()).not.toBe("diffgazer");

    // Enabling reduced motion mid-decode settles the readout immediately.
    env.reduced.emit(true);
    expect(env.glyphText()).toBe("diffgazer");

    // A frame that was still queued must not repaint scrambled glyphs.
    env.runFrame(200);
    expect(env.glyphText()).toBe("diffgazer");

    handle.dispose();
  });

  test("losing hover capability stops pointer activation", () => {
    const env = setupEnvironment({ hover: true, reducedMotion: false });
    const row = createRow("agent-skills");
    const handle = createWorkDirectory(env.directory as unknown as HTMLElement, env.readout);

    env.directory.dispatch("pointerover", { target: row });
    expect(env.directory.dataset.active).toBe("true");

    // A hybrid/device-mode switch drops the fine-pointer capability.
    env.hover.emit(false);
    expect(env.directory.dataset.active).toBeUndefined();

    // A later pointerover can no longer activate anything.
    env.directory.dispatch("pointerover", { target: row });
    expect(env.directory.dataset.active).toBeUndefined();

    handle.dispose();
  });

  test("losing hover capability preserves a keyboard-focused row", () => {
    const env = setupEnvironment({ hover: true, reducedMotion: false });
    const row = createRow("splitbrief");
    const handle = createWorkDirectory(env.directory as unknown as HTMLElement, env.readout);

    env.setActiveElement(row);
    env.directory.dispatch("focusin", { target: row });
    expect(env.directory.dataset.active).toBe("true");

    // The focused row still owns the selection after hover is lost.
    env.hover.emit(false);
    expect(env.directory.dataset.active).toBe("true");

    handle.dispose();
  });
});

// A pinned work stage grants pointer-events only to the active beat's body so
// the sticky directory cannot intercept the other cards' case-trigger clicks
// (src/app/work/beat-scrub.ts). These stubs model that stage: a container the
// scrub measures, articles whose height reports whether the pinned grid or the
// static fallback layout is live, and bodies that record their pointer-events.

type PointerStyle = {
  pointerEvents: string;
  setProperty(name: string, value: string): void;
  removeProperty(name: string): void;
};

function createPointerStyle(): PointerStyle {
  const style: PointerStyle = {
    pointerEvents: "",
    setProperty(): void {},
    removeProperty(name: string): void {
      if (name === "pointer-events") style.pointerEvents = "";
    },
  };
  return style;
}

class StageBody {
  readonly style = createPointerStyle();
}

class StageArticle {
  readonly style = createPointerStyle();
  readonly body = new StageBody();

  constructor(public offsetHeight: number) {}

  querySelector(selector: string): StageBody | null {
    return selector.includes(".project__body") ? this.body : null;
  }
}

class StageContainer {
  offsetHeight = 4000;

  constructor(private readonly articles: readonly StageArticle[]) {}

  querySelectorAll(): readonly StageArticle[] {
    return this.articles;
  }

  getBoundingClientRect(): { top: number } {
    return { top: 0 };
  }
}

function setupBeatScrubStage(): {
  articles: StageArticle[];
  bodies: StageBody[];
  reduced: MockMediaQuery;
  collapseToFallback: () => void;
} {
  const articles = [4000, 4000, 4000].map((height) => new StageArticle(height));
  const container = new StageContainer(articles);
  const reduced = new MockMediaQuery(false);

  installGlobal("document", {
    querySelector: (selector: string): StageContainer | null =>
      selector === ".project-index" ? container : null,
  });
  installGlobal("window", {
    scrollY: 0,
    innerHeight: 800,
    addEventListener(): void {},
    removeEventListener(): void {},
  });
  installGlobal("requestAnimationFrame", (): number => 1);
  installGlobal("cancelAnimationFrame", (): void => {});

  return {
    articles,
    bodies: articles.map((article) => article.body),
    reduced,
    collapseToFallback: () => {
      // The static fallback stacks the articles at roughly a viewport apiece, so
      // the first article is no longer as tall as the whole container — the read
      // measureWorkStage() uses to report the pinned layout as inactive (null).
      articles[0].offsetHeight = 900;
    },
  };
}

describe("work beat scrub", () => {
  test("the webgl-fallback remeasure the work controller drives releases the pinned pointer ownership", () => {
    const stage = setupBeatScrubStage();
    const handle = createBeatScrub(
      stage.articles as unknown as HTMLElement[],
      stage.reduced as unknown as MediaQueryList,
    );

    // Live pinned stage: only the active beat's body accepts hits so the sticky
    // directory cannot intercept the other cards' case-trigger clicks.
    expect(stage.bodies[0].style.pointerEvents).toBe("auto");
    expect(stage.bodies[1].style.pointerEvents).toBe("none");
    expect(stage.bodies[2].style.pointerEvents).toBe("none");

    // A WebGL context loss drops the pinned grid to the static fallback layout
    // without emitting a resize, so the work controller answers
    // b4r7x:webgl-fallback by calling the handle's remeasure() (see the
    // onWebglFallback consumer in app/work/controller.ts). Re-reading the
    // now-null geometry must release every inline pointer override so all
    // project cards are clickable again.
    stage.collapseToFallback();
    handle.remeasure();

    expect(stage.bodies[0].style.pointerEvents).toBe("");
    expect(stage.bodies[1].style.pointerEvents).toBe("");
    expect(stage.bodies[2].style.pointerEvents).toBe("");

    handle.dispose();
  });

  test("re-grants the active body after a case close strips its inline ownership", () => {
    const stage = setupBeatScrubStage();
    const handle = createBeatScrub(
      stage.articles as unknown as HTMLElement[],
      stage.reduced as unknown as MediaQueryList,
    );
    expect(stage.bodies[0].style.pointerEvents).toBe("auto");

    // Closing a case restores captured inline styles on the same nodes, which
    // wipes the grant while the owning beat has not changed. The next sync
    // must notice the missing grant instead of trusting its cached owner.
    stage.bodies[0].style.pointerEvents = "";
    handle.remeasure();

    expect(stage.bodies[0].style.pointerEvents).toBe("auto");
    expect(stage.bodies[1].style.pointerEvents).toBe("none");

    handle.dispose();
  });
});
