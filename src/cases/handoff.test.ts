import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PortfolioProject } from "../shared/projects";
import { createCaseHandoff, type CaseHandoffOptions, type CaseHandoffProgress, type CaseHandoffProject } from "./handoff";
import { createCaseEnhancementLifecycle } from "./controller/enhancement-lifecycle";
import type { CaseEnhancement, CaseEnhancementOpenContext } from "./enhancement/contract";
import type { CaseViewElements } from "./controller/view";

type Handler = (event: unknown) => void;

function styleStub() {
  const props = new Map<string, { value: string; priority: string }>();
  return {
    opacity: "",
    getPropertyValue: (name: string) => props.get(name)?.value ?? "",
    getPropertyPriority: (name: string) => props.get(name)?.priority ?? "",
    setProperty: (name: string, value: string, priority = "") => {
      props.set(name, { value, priority });
    },
    removeProperty: (name: string) => props.delete(name),
  };
}

function classListStub() {
  const set = new Set<string>();
  return {
    contains: (token: string) => set.has(token),
    toggle: (token: string, force?: boolean) => {
      const next = force ?? !set.has(token);
      if (next) set.add(token);
      else set.delete(token);
      return next;
    },
  };
}

function project(slug: string): PortfolioProject {
  return { slug, name: slug, year: 2026, status: "current" } as unknown as PortfolioProject;
}

function handoffProject(slug: string, index: number): CaseHandoffProject {
  return { project: project(slug), projectIndex: index };
}

function createHarness(commitIntent = vi.fn()) {
  const viewListeners = new Map<string, Handler>();
  const rootListeners = new Map<string, Handler>();
  const fromLine = { textContent: "" };
  const toLine = { textContent: "" };
  const view = {
    style: styleStub(),
    scrollTop: 0,
    clientHeight: 0,
    scrollHeight: 0,
    hidden: false,
    addEventListener: (type: string, handler: Handler) => viewListeners.set(type, handler),
    removeEventListener: (type: string) => viewListeners.delete(type),
  };
  const root = {
    style: styleStub(),
    classList: classListStub(),
    querySelector: (selector: string) =>
      selector.includes("from") ? fromLine : selector.includes("to") ? toLine : null,
    addEventListener: (type: string, handler: Handler) => rootListeners.set(type, handler),
    removeEventListener: (type: string) => rootListeners.delete(type),
  };
  const meta = { textContent: "case meta baseline" };
  const progress: CaseHandoffProgress[] = [];
  const handoff = createCaseHandoff({
    view,
    root,
    content: { style: styleStub() },
    status: { textContent: "" },
    meta,
    reducedMotion: { matches: false },
    finePointer: { matches: true },
    onProgress: (value: CaseHandoffProgress) => progress.push(value),
    onCommitIntent: commitIntent,
  } as unknown as CaseHandoffOptions);
  const fire = (map: Map<string, Handler>, type: string, event: Record<string, unknown>): void => {
    const handler = map.get(type);
    if (handler === undefined) throw new Error(`No handler registered for ${type}`);
    handler(event);
  };
  return {
    handoff,
    meta,
    progress,
    wheel: (deltaY: number, preventDefault = vi.fn()) => {
      fire(viewListeners, "wheel", { deltaY, preventDefault });
      return preventDefault;
    },
    touchStart: (clientY: number) => fire(viewListeners, "touchstart", { touches: [{ clientY }] }),
    touchMove: (clientY: number, preventDefault = vi.fn()) => {
      fire(viewListeners, "touchmove", { touches: [{ clientY }], preventDefault });
      return preventDefault;
    },
    touchCancel: () => fire(viewListeners, "touchcancel", {}),
    enable: () => {
      handoff.setEnabled(true);
      handoff.setSceneAvailable(true);
      handoff.setProject(handoffProject("diffgazer", 0), handoffProject("splitbrief", 1));
    },
  };
}

function armBelowThreshold(harness: ReturnType<typeof createHarness>): void {
  harness.enable();
  harness.wheel(360);
  expect(harness.handoff.inspect().state).toBe("armed");
}

describe("case handoff interaction", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", {
      setTimeout: (fn: () => void, ms?: number) => setTimeout(fn, ms),
      clearTimeout: (id: number) => clearTimeout(id),
      setInterval: (fn: () => void, ms?: number) => setInterval(fn, ms),
      clearInterval: (id: number) => clearInterval(id),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("springs an armed over-scroll back to idle when the touch is cancelled", () => {
    const harness = createHarness();
    harness.enable();
    harness.touchStart(500);
    harness.touchMove(300);
    expect(harness.handoff.inspect().state).toBe("armed");

    harness.touchCancel();

    expect(harness.handoff.inspect().state).toBe("sprung");
    expect(harness.handoff.inspect().transitions).toContain("armed→sprung");
    harness.handoff.dispose();
  });

  it("settles an armed over-scroll back down once the release window elapses", () => {
    const harness = createHarness();
    armBelowThreshold(harness);

    vi.advanceTimersByTime(300);

    expect(harness.handoff.inspect().transitions).toContain("armed→sprung");
    harness.handoff.dispose();
  });

  it("locks wheel and touch input once the handoff has committed", () => {
    const harness = createHarness();
    harness.enable();
    harness.handoff.commit(true);
    expect(harness.handoff.inspect().state).toBe("committed");

    const wheelPrevented = harness.wheel(500);
    harness.touchStart(500);
    const touchPrevented = harness.touchMove(120);

    expect(wheelPrevented).toHaveBeenCalledTimes(1);
    expect(touchPrevented).toHaveBeenCalledTimes(1);
    expect(harness.handoff.inspect().state).toBe("committed");
    expect(harness.handoff.inspect().transitions).not.toContain("committed→armed");
    harness.handoff.dispose();
  });

  it("cannot re-enter the handoff after it is disabled by a close", () => {
    const harness = createHarness();
    harness.enable();
    harness.wheel(360);
    expect(harness.handoff.inspect().state).toBe("armed");

    harness.handoff.setEnabled(false);
    const prevented = harness.wheel(800);

    expect(prevented).not.toHaveBeenCalled();
    expect(harness.handoff.inspect().state).toBe("idle");
    harness.handoff.dispose();
  });

  it("keeps its transition history bounded under repeated arm and reset cycles", () => {
    const harness = createHarness();
    harness.enable();
    for (let cycle = 0; cycle < 120; cycle += 1) {
      harness.handoff.setSceneAvailable(true);
      harness.wheel(360);
      harness.handoff.setSceneAvailable(false);
    }

    const { transitions } = harness.handoff.inspect();
    expect(transitions.length).toBeGreaterThan(0);
    expect(transitions.length).toBeLessThanOrEqual(64);
    expect(transitions.at(-1)).toBe("armed→idle");
    harness.handoff.dispose();
  });
});

describe("enhancement load coalescing", () => {
  function fakeEnhancement(): CaseEnhancement {
    return {
      open: vi.fn(),
      resize: vi.fn(),
      setReduced: vi.fn(),
      setScrollTop: vi.fn(),
      setTransitionProgress: vi.fn(),
      close: vi.fn(),
      dispose: vi.fn(),
      inspect: vi.fn(),
    } as unknown as CaseEnhancement;
  }

  const elements = {
    view: {},
    ambientCanvas: {},
    drainCanvas: {},
    paperEdges: [],
    mediaStage: {},
    mediaCaption: {},
    title: {},
  } as unknown as CaseViewElements;

  const context = (): CaseEnhancementOpenContext =>
    ({ viewport: { width: 100, height: 100 } }) as unknown as CaseEnhancementOpenContext;

  const flush = async (): Promise<void> => {
    for (let turn = 0; turn < 8; turn += 1) await Promise.resolve();
  };

  it("shares one instance load across concurrent opens and replays only the newest", async () => {
    const instance = fakeEnhancement();
    const load = vi.fn(() => Promise.resolve(instance));
    let currentToken = 2;
    const lifecycle = createCaseEnhancementLifecycle({
      elements,
      finePointer: { matches: true } as unknown as MediaQueryList,
      load,
      isCurrent: (_project, token) => token === currentToken,
      readReduced: () => false,
      readScrollTop: () => 0,
      readTransitionProgress: () => 0,
    });

    const stale = context();
    const newest = context();
    lifecycle.open(project("diffgazer"), stale, 1);
    lifecycle.open(project("splitbrief"), newest, 2);
    await flush();

    expect(load).toHaveBeenCalledTimes(1);
    expect(instance.open).toHaveBeenCalledTimes(1);
    expect(instance.open).toHaveBeenCalledWith(newest);
    expect(instance.dispose).not.toHaveBeenCalled();

    currentToken = 3;
    lifecycle.open(project("splitbrief"), context(), 3);
    await flush();

    expect(load).toHaveBeenCalledTimes(1);
    expect(instance.open).toHaveBeenCalledTimes(2);
    lifecycle.dispose();
  });
});
