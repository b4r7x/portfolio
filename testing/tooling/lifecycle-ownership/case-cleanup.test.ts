import { afterEach, describe, expect, test, vi } from "vitest";
import { CaseController, type CaseControllerOptions } from "../../../src/cases/controller";
import { rollbackCaseConstruction } from "../../../src/cases/controller/construction";
import { CASE_CONTROLLER_OWNER } from "../../../src/cases/controller/view";
import { moduleText } from "./module-source";
import { classMethodBody, expectOrdered } from "./source";
class CaseStyle {
  private readonly values = new Map<string, string>();
  getPropertyValue(name: string): string { return this.values.get(name) ?? ""; }
  getPropertyPriority(): string { return ""; }
  setProperty(name: string, value: string): void { this.values.set(name, value); }
  removeProperty(name: string): string {
    const value = this.getPropertyValue(name);
    this.values.delete(name);
    return value;
  }
}

class CaseClassList {
  contains(): boolean { return false; }
  toggle(): boolean { return false; }
}
class CaseTestElement {
  readonly dataset: Record<string, string> = {};
  readonly style = new CaseStyle();
  readonly classList = new CaseClassList();
  textContent: string | null = null;
  hidden = false;
  inert = false;
  scrollTop = 0;
  clientHeight = 1;
  scrollHeight = 1;
  replaceCount = 0;
  private readonly listeners: {
    readonly type: string;
    readonly callback: EventListenerOrEventListenerObject;
    readonly capture: boolean;
  }[] = [];
  private readonly queries = new Map<string, CaseTestElement | null>();
  private readonly queryLists = new Map<string, CaseTestElement[]>();
  constructor(private readonly onRemove: (type: string) => void = () => {}) {}
  query(selector: string, element: CaseTestElement | null): this {
    this.queries.set(selector, element);
    return this;
  }
  queryList(selector: string, elements: CaseTestElement[]): this {
    this.queryLists.set(selector, elements);
    return this;
  }
  querySelector(selector: string): CaseTestElement | null {
    return this.queries.get(selector) ?? null;
  }
  querySelectorAll(selector: string): CaseTestElement[] {
    return this.queryLists.get(selector) ?? [];
  }
  addEventListener(
    type: string,
    callback: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void {
    const capture = typeof options === "boolean" ? options : options?.capture ?? false;
    const registered = this.listeners.some(
      (entry) => entry.type === type && entry.callback === callback && entry.capture === capture,
    );
    if (!registered) this.listeners.push({ type, callback, capture });
  }
  removeEventListener(
    type: string,
    callback: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void {
    this.onRemove(type);
    const capture = typeof options === "boolean" ? options : options?.capture ?? false;
    const index = this.listeners.findIndex(
      (entry) => entry.type === type && entry.callback === callback && entry.capture === capture,
    );
    if (index !== -1) this.listeners.splice(index, 1);
  }
  listenerCount(): number {
    return this.listeners.length;
  }
  replaceChildren(): void { this.replaceCount += 1; }
}

class CaseTestButton extends CaseTestElement {}
class CaseTestCanvas extends CaseTestElement {}
class CaseTestHeading extends CaseTestElement {}
class CaseTestMediaQuery extends EventTarget implements MediaQueryList {
  readonly matches = false;
  readonly media = "";
  onchange: ((this: MediaQueryList, event: MediaQueryListEvent) => unknown) | null = null;
  addListener(_listener: ((this: MediaQueryList, event: MediaQueryListEvent) => unknown) | null): void {}
  removeListener(_listener: ((this: MediaQueryList, event: MediaQueryListEvent) => unknown) | null): void {}
}

function caseConstructionFixture(constructionError: Error, cleanupError: Error): {
  readonly document: object;
  readonly handoffRoot: CaseTestElement;
  readonly mediaStage: CaseTestElement;
  readonly registryList: CaseTestElement;
  readonly registryNav: CaseTestElement;
  readonly stepList: CaseTestElement;
  readonly stepNav: CaseTestElement;
  readonly railTicks: CaseTestElement;
} {
  const view = new CaseTestElement();
  Object.defineProperty(view, CASE_CONTROLLER_OWNER, {
    configurable: true,
    set(): never { throw constructionError; },
  });
  const handoffRoot = new CaseTestElement((type) => {
    if (type === "click") throw cleanupError;
  });
  const mediaStage = new CaseTestElement();
  const registryList = new CaseTestElement();
  const registryNav = new CaseTestElement();
  const stepList = new CaseTestElement();
  const stepNav = new CaseTestElement();
  const railTicks = new CaseTestElement();
  const ids = new Map<string, CaseTestElement>([
    ["case-view", view], ["case-title", new CaseTestHeading()], ["case-meta", new CaseTestElement()],
    ["case-intro", new CaseTestElement()], ["case-why", new CaseTestElement()], ["case-facts", new CaseTestElement()],
    ["case-media-stage", mediaStage], ["case-media-title", new CaseTestElement()], ["case-media-caption", new CaseTestElement()],
    ["case-fig-caption", new CaseTestElement()], ["case-registry", new CaseTestElement()], ["case-system-title", new CaseTestHeading()],
    ["case-decisions-title", new CaseTestHeading()], ["case-decisions", new CaseTestElement()], ["case-limits", new CaseTestElement()],
    ["case-actions", new CaseTestElement()],
  ]);
  const registry = ids.get("case-registry");
  const system = new CaseTestElement();
  if (registry === undefined) throw new Error("Missing registry fixture.");
  for (const [selector, element] of [
    ["#case-registry-list", registryList], ["#case-registry-detail", new CaseTestElement()], ["#case-registry-name", new CaseTestElement()],
    ["#case-registry-locus", new CaseTestElement()], ["#case-registry-fields", new CaseTestElement()], ["#case-registry-position", new CaseTestElement()],
    ["#case-registry-prev", new CaseTestButton()], ["#case-registry-next", new CaseTestButton()], ["#case-registry-status", new CaseTestElement()],
    ["#case-registry-eyebrow", new CaseTestElement()], ["#case-registry-title", new CaseTestElement()], ["#case-registry-caption", new CaseTestElement()],
    ["#case-registry-nav", registryNav],
  ] as const) registry.query(selector, element);
  for (const [selector, element] of [
    ["#case-steps", stepList], ["#case-step-panel", new CaseTestElement()], ["#case-step-position", new CaseTestElement()],
    ["#case-step-nav", stepNav], ["#case-step-prev", new CaseTestButton()], ["#case-step-next", new CaseTestButton()],
    ["#case-step-status", new CaseTestElement()], ["#case-step-body", new CaseTestElement()], ["#case-step-title", new CaseTestElement()],
    ["#case-step-detail", new CaseTestElement()], ["#case-step-index", new CaseTestElement()],
  ] as const) system.query(selector, element);
  handoffRoot.query("[data-handoff-status]", new CaseTestElement());
  handoffRoot.query("[data-handoff-from]", new CaseTestElement());
  handoffRoot.query("[data-handoff-to]", new CaseTestElement());
  view
    .query("[data-case-drain]", new CaseTestCanvas())
    .queryList("[data-case-paper-edge]", [])
    .query("[data-case-ambient]", new CaseTestCanvas())
    .query(".case-view__hero", new CaseTestElement())
    .query(".case-view__fig-frame", new CaseTestElement())
    .query(".case-view__content", new CaseTestElement())
    .query("[data-case-close]", new CaseTestButton())
    .query("[data-case-orient]", new CaseTestElement())
    .query("[data-case-rail]", new CaseTestElement())
    .query("[data-case-rail-track]", new CaseTestElement())
    .query("[data-case-rail-ticks]", railTicks)
    .query("[data-case-rail-bar]", new CaseTestElement())
    .query('[data-case-section="system"]', system)
    .query("[data-case-handoff]", handoffRoot)
    .query("#case-actions", ids.get("case-actions") ?? null)
    .query("[data-orient-index]", new CaseTestElement())
    .query("[data-orient-label]", new CaseTestElement());
  return {
    document: {
      title: "index title",
      documentElement: new CaseTestElement(),
      getElementById: (id: string) => ids.get(id) ?? null,
      querySelector: (selector: string) => new Map<string, CaseTestElement>([
        ["main", new CaseTestElement()], [".site-footer", new CaseTestElement()],
        [".site-header", new CaseTestElement()], [".skip-link", new CaseTestElement()],
      ]).get(selector) ?? null,
    },
    handoffRoot, mediaStage, registryList, registryNav, stepList, stepNav, railTicks,
  };
}

describe("cross-domain contract ownership", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("case construction releases every owner and preserves its original failure", () => {
    const calls: string[] = [];
    const constructionError = new Error("case construction failed");
    const presentation = {
      dispose(): void {
        calls.push("presentation");
      },
    };
    const shell = {
      dispose(): void {
        calls.push("shell");
        throw new Error("shell cleanup failed");
      },
    };

    const construct = (): never => {
      try {
        rollbackCaseConstruction(constructionError, [
          () => presentation.dispose(),
          () => {
            calls.push("failed child");
            throw new Error("child cleanup failed");
          },
        ]);
      } catch (error: unknown) {
        rollbackCaseConstruction(error, [() => shell.dispose()]);
      }
    };

    let thrown: unknown;
    try {
      construct();
    } catch (error: unknown) {
      thrown = error;
    }
    expect(thrown).toBe(constructionError);
    expect(calls).toEqual(["failed child", "presentation", "shell"]);
  });

  test("later construction failure releases every acquired case owner", () => {
    const constructionError = new Error("owner publication failed");
    const cleanupError = new Error("handoff cleanup failed");
    const fixture = caseConstructionFixture(constructionError, cleanupError);
    const reducedMotion = new CaseTestMediaQuery();
    const cancelledFrames: number[] = [];
    const clearedTimeouts: number[] = [];
    const clearedIntervals: number[] = [];
    vi.stubGlobal("HTMLElement", CaseTestElement);
    vi.stubGlobal("HTMLButtonElement", CaseTestButton);
    vi.stubGlobal("HTMLCanvasElement", CaseTestCanvas);
    vi.stubGlobal("HTMLHeadingElement", CaseTestHeading);
    vi.stubGlobal("document", fixture.document);
    vi.stubGlobal("history", { scrollRestoration: "auto" });
    vi.stubGlobal("cancelAnimationFrame", (frame: number) => cancelledFrames.push(frame));
    vi.stubGlobal("window", {
      matchMedia: () => reducedMotion,
      clearTimeout: (timer: number) => clearedTimeouts.push(timer),
      clearInterval: (timer: number) => clearedIntervals.push(timer),
    });
    const options: CaseControllerOptions = {
      reducedMotion,
      onMotion: () => {},
      pausePageScroll: () => {},
      resumePageScroll: () => {},
      resolveProjectReturnPosition: () => null,
      loadEnhancement: async () => { throw new Error("unreached"); },
    };

    let thrown: unknown;
    try {
      new CaseController(options);
    } catch (error: unknown) {
      thrown = error;
    }

    expect(thrown).toBe(constructionError);
    expect(cancelledFrames.length).toBeGreaterThanOrEqual(2);
    expect(clearedTimeouts.length).toBeGreaterThanOrEqual(2);
    expect(clearedIntervals.length).toBeGreaterThanOrEqual(1);
    expect(fixture.mediaStage.replaceCount).toBe(1);
    expect(fixture.registryList.listenerCount()).toBe(0);
    expect(fixture.registryNav.listenerCount()).toBe(0);
    expect(fixture.stepList.listenerCount()).toBe(0);
    expect(fixture.stepNav.listenerCount()).toBe(0);
    // The rail's ResizeObserver is armed in render(), never at construction:
    // this fixture stubs no such global and the rollback still has to run.
    expect(fixture.railTicks.listenerCount()).toBe(0);
  });

  test("case disposal continues after failure, preserves the first error, and stays idempotent", () => {
    const calls: string[] = [];
    const firstFailure = new Error("transition cleanup failed");
    const disposable = (name: string, failure?: Error): { dispose(): void } => ({
      dispose(): void {
        calls.push(name);
        if (failure !== undefined) throw failure;
      },
    });
    const view = {
      hidden: false,
      dataset: { caseScrolled: "true" },
      setAttribute: (name: string, value: string) => calls.push(`${name}:${value}`),
    };
    const controller = Object.setPrototypeOf({
      disposed: false,
      transactionToken: 0,
      sourceTitle: {},
      restoration: disposable("restoration"),
      transition: disposable("transition", firstFailure),
      listeners: disposable("listeners"),
      input: disposable("input"),
      enhancement: disposable("enhancement"),
      handoff: disposable("handoff"),
      presentation: disposable("presentation"),
      caseMedia: disposable("media"),
      caseContent: disposable("content"),
      pageScrollPaused: true,
      options: { resumePageScroll: () => calls.push("page-scroll") },
      shell: disposable("shell"),
      view,
      scrollRestorationBaseline: "auto",
      documentTitleBaseline: "index title",
    }, CaseController.prototype);
    Reflect.set(view, CASE_CONTROLLER_OWNER, controller);
    vi.stubGlobal("history", { scrollRestoration: "manual" });
    vi.stubGlobal("document", {
      title: "case title",
      documentElement: { dataset: { caseOpen: "true" } },
    });

    expect(() => Reflect.apply(CaseController.prototype.dispose, controller, []))
      .toThrow(firstFailure);
    expect(calls).toEqual([
      "restoration",
      "transition",
      "listeners",
      "input",
      "enhancement",
      "handoff",
      "presentation",
      "media",
      "content",
      "page-scroll",
      "shell",
      "aria-hidden:true",
    ]);
    expect(history.scrollRestoration).toBe("auto");
    expect(document.title).toBe("index title");
    expect(document.documentElement.dataset.caseOpen).toBeUndefined();
    expect(view.hidden).toBe(true);
    expect(view.dataset).toEqual({});
    expect(Reflect.get(view, CASE_CONTROLLER_OWNER)).toBeUndefined();

    Reflect.apply(CaseController.prototype.dispose, controller, []);
    expect(calls).toHaveLength(12);
  });

  test("content owns hunk orientation observers and decodes", () => {
    const content = moduleText("src/cases/content/controller.ts");
    const controller = moduleText("src/cases/controller.ts");
    expect(content).toContain("const renderHunks =");
    expect(content).toContain("let orientObserver: IntersectionObserver | null");
    expect(content).toContain("let hunkObserver: IntersectionObserver | null");
    expect(content).toContain("const stopHunkMotion =");
    expect(content).toContain("const stopSemanticObservers =");
    expect(content).toContain("if (!active || reduced) return;");
    expect(content).toContain("const stopObservers =");
    expect(controller).not.toMatch(/renderHunks|setupOrientObserver|setupHunkObserver|hunkObserver/);
  });

  test("intro and ending controllers alone publish their owned root channels", () => {
    const experience = moduleText("src/scene/experience.ts");
    expect(experience).not.toMatch(/setProperty\("--hero-(?:print|reveal)"/);
    expect(experience).not.toMatch(/dataset\.endingBand|delete document\.documentElement\.dataset\.endingBand/);
    expect(moduleText("src/scene/intro.ts")).toContain('setProperty("--hero-print"');
    expect(moduleText("src/scene/ending/controller.ts")).toContain("dataset.endingBand");
  });

  test("scene loss cancels committed handoff before navigation intent", () => {
    const handoff = moduleText("src/cases/handoff.ts");
    expect(handoff).toMatch(/setSceneAvailable\(value\): void \{[\s\S]*?if \(!value\) reset\(\);/);
    expect(handoff).toContain("tween?.kill()");
    expect(handoff).toContain("options.onProgress(null)");
  });

  test("extracted UI owners symmetrically release transient motion and listeners", () => {
    const hashNavigation = moduleText("src/app/chrome/controller/hash-navigation.ts");
    const card = moduleText("src/app/work/project-card.ts");
    const controller = moduleText("src/cases/controller.ts");
    const listeners = moduleText("src/cases/controller/listeners.ts");
    const presentation = moduleText("src/cases/controller/presentation.ts");
    const registry = moduleText("src/cases/content/registry.ts");
    const steps = moduleText("src/cases/content/system-steps.ts");
    expect(hashNavigation).toMatch(/for \(const gesture[\s\S]*?signal: hashLanding\.signal/);
    expect(card).toContain("openLabel.dataset.caseLabelTrigger = project.slug");
    expect(card).not.toContain('openLabel.addEventListener("click"');
    expect(presentation).toContain("const sourceMetaRolls");
    expect(presentation).toContain("const printTweens");
    expect(presentation).toContain("const stopTransientMotion =");
    expect(presentation).toContain("...tweens.map((tween) => () => tween.kill())");
    expect(presentation).toContain("...rolls.map((roll) => () => roll.dispose())");
    expect(presentation).toContain("completeCaseCleanup([");
    expect(listeners).toContain("currentGeneration !== generation");
    expect(controller).toContain("this.presentation.dispose()");
    expect(registry).toContain("printTween?.kill()");
    expect(registry).toContain("const stopMotion =");
    expect(steps).toContain("for (const animation of carriage) animation.cancel();");
    expect(steps).toContain("if (tick !== null) clearInterval(tick);");
    expect(steps).toContain("const stopMotion =");
  });

  test("case child construction transfers and rolls back presentation ownership", () => {
    const controller = moduleText("src/cases/controller.ts");
    const children = moduleText("src/cases/controller/children.ts");
    expect(controller.match(/createCaseShell\(\{/g)).toHaveLength(1);
    expect(controller.match(/createCasePresentation\(\{/g)).toHaveLength(1);
    expect(children).toContain("readonly presentation: CasePresentationHandle");
    expect(children).toContain("options.presentation.dispose()");
    expect(children).not.toContain("createCasePresentation");
    expect(children).toContain("rollbackCaseConstruction(error");
    expect(controller).toContain("rollbackCaseConstruction(error");
  });

  test("case restore RAFs are cancelled and token guarded", () => {
    const restoration = moduleText("src/cases/controller/location-restoration.ts");
    expect(restoration).toContain("cancelAnimationFrame(outerRaf)");
    expect(restoration).toContain("cancelAnimationFrame(innerRaf)");
    expect(restoration.match(/if \(!options\.isCurrent\(token\)\)/g)).toHaveLength(2);
    expect(restoration).toContain("if (pending?.token !== token) return;");
    expect(restoration).toContain("if (token !== undefined && pendingScrollBehavior?.token !== token) return;");
    const beginTransaction = classMethodBody("src/cases/controller.ts", "CaseController", "beginTransaction");
    expectOrdered(beginTransaction, ["this.transactionToken += 1", "this.restoration.cancel()", "this.transition.cancel()"]);
    const dispose = classMethodBody("src/cases/controller.ts", "CaseController", "dispose");
    expect(dispose.indexOf("this.restoration.dispose()"))
      .toBeLessThan(dispose.indexOf("this.transition.dispose()"));
    expect(restoration).toMatch(/const restore[\s\S]*?cancel\(\);[\s\S]*?pendingScrollBehavior =[\s\S]*?requestAnimationFrame/u);
  });

});
