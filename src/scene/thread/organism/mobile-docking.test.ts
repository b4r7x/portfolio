import { Vector2 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveThreadFrame, type ResolvedThreadFrame, type ThreadFrame } from "./frame-resolution";
import {
  invalidateMobileDocking,
  measureMobileDocking,
  type MobileDockingLayout,
  type MobileDockingState,
} from "./mobile-docking";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("mobile docking measurement", () => {
  it("measures the active endpoints once and reuses the layout until scroll, viewport, or endpoints change", () => {
    const stageReads = [0, 0, 0, 0];
    const stages = stageReads.map((_, index) => ({
      offsetTop: 240,
      getBoundingClientRect: () => {
        stageReads[index] += 1;
        return { left: 20, top: 240, width: 350, height: 180 };
      },
    }));
    let workStageReads = 0;
    const workStage = {
      offsetHeight: 4_000,
      querySelectorAll: () => [{ offsetHeight: 4_000 }],
      getBoundingClientRect: () => {
        workStageReads += 1;
        return { top: 0 };
      },
    };
    const windowStub = { innerHeight: 844, scrollY: 0 };
    vi.stubGlobal("window", windowStub);
    vi.stubGlobal("document", {
      querySelectorAll: () => stages,
      querySelector: (selector: string) => selector === ".project-index" ? workStage : null,
    });
    const frame: ThreadFrame = {
      statePosition: 4.4,
      pointer: new Vector2(),
      mobile: true,
      time: 0,
      motionTime: 0,
      motionEnabled: true,
      caseView: { kind: "index" },
      beatHolds: { about: 0, instrument: 0, work: 0 },
    };
    const resolved: ResolvedThreadFrame = {
      clampedPosition: 0,
      journeyFrom: 0,
      journeyTo: 0,
      motionTime: 0,
    };
    const state: MobileDockingState = {
      profileCopy: null,
      instrumentCopy: null,
      workDirectory: null,
      caseFrame: null,
      journeyStages: null,
      hasSettledWorkStage: null,
      revision: null,
    };
    const layout: MobileDockingLayout = {
      profileBottom: null,
      instrumentBottom: null,
      workDirectoryBottom: null,
      viewportHeight: 1,
      caseFrame: null,
      journeyFromState: 0,
      journeyFromFrame: null,
      journeyFromOffset: 0,
      journeyToState: 0,
      journeyToFrame: null,
      journeyToOffset: 0,
      hasSettledWorkStage: false,
    };

    resolveThreadFrame(frame, resolved);
    measureMobileDocking(frame, resolved, state, layout);

    expect(stageReads).toEqual([1, 1, 0, 0]);
    expect(workStageReads).toBe(1);
    expect(layout.journeyFromState).toBe(4);
    expect(layout.journeyToState).toBe(5);

    // An ambient frame with identical geometry inputs reuses the layout.
    measureMobileDocking(frame, resolved, state, layout);
    expect(stageReads).toEqual([1, 1, 0, 0]);
    expect(workStageReads).toBe(1);

    // Scrolling moves viewport-relative rects, so the endpoints re-measure.
    windowStub.scrollY = 80;
    measureMobileDocking(frame, resolved, state, layout);
    expect(stageReads).toEqual([2, 2, 0, 0]);

    // A viewport change re-measures.
    windowStub.innerHeight = 900;
    measureMobileDocking(frame, resolved, state, layout);
    expect(stageReads).toEqual([3, 3, 0, 0]);

    // New active endpoints read their own stages.
    const advanced: ThreadFrame = { ...frame, statePosition: 5.4 };
    resolveThreadFrame(advanced, resolved);
    measureMobileDocking(advanced, resolved, state, layout);
    expect(stageReads).toEqual([3, 4, 1, 0]);
    expect(layout.journeyFromState).toBe(5);
    expect(layout.journeyToState).toBe(6);
  });

  it("keeps the journey band measured while the case view owns the mobile pose", () => {
    let caseFrameReads = 0;
    let workStageReads = 0;
    const stageReads = [0, 0, 0, 0];
    const stages = stageReads.map((_, index) => ({
      offsetTop: 240,
      getBoundingClientRect: () => {
        stageReads[index] += 1;
        return { left: 20, top: 240, width: 350, height: 180 };
      },
    }));
    const caseFrame = {
      getBoundingClientRect: () => {
        caseFrameReads += 1;
        return { width: 350, height: 180 };
      },
    };
    const workStage = {
      offsetHeight: 4_000,
      querySelectorAll: () => [{ offsetHeight: 4_000 }],
      getBoundingClientRect: () => {
        workStageReads += 1;
        return { top: 0 };
      },
    };
    const copy = (bottom: number) => ({ getBoundingClientRect: () => ({ height: 120, bottom }) });
    vi.stubGlobal("window", { innerHeight: 844, scrollY: 0 });
    vi.stubGlobal("document", {
      querySelectorAll: (selector: string) => selector === ".project__stage" ? stages : [],
      querySelector: (selector: string) => {
        if (selector === ".case-view__fig-frame") return caseFrame;
        if (selector === ".project-index") return workStage;
        if (selector === ".chapter-copy--profile") return copy(500);
        if (selector === ".chapter-copy--instrument") return copy(520);
        if (selector === "#work-directory") return copy(540);
        return null;
      },
    });
    const frame: ThreadFrame = {
      statePosition: 4.4,
      pointer: new Vector2(),
      mobile: true,
      time: 0,
      motionTime: 0,
      motionEnabled: true,
      caseView: {
        kind: "case",
        projectIndex: 0,
        progress: 1,
        bodyScroll: 0,
        handoff: null,
      },
      beatHolds: { about: 1, instrument: 1, work: 1 },
    };
    const resolved: ResolvedThreadFrame = {
      clampedPosition: 0,
      journeyFrom: 0,
      journeyTo: 0,
      motionTime: 0,
    };
    const state: MobileDockingState = {
      profileCopy: null,
      instrumentCopy: null,
      workDirectory: null,
      caseFrame: null,
      journeyStages: null,
      hasSettledWorkStage: null,
      revision: null,
    };
    const layout: MobileDockingLayout = {
      profileBottom: null,
      instrumentBottom: null,
      workDirectoryBottom: null,
      viewportHeight: 1,
      caseFrame: null,
      journeyFromState: 0,
      journeyFromFrame: null,
      journeyFromOffset: 0,
      journeyToState: 0,
      journeyToFrame: null,
      journeyToOffset: 0,
      hasSettledWorkStage: false,
    };

    resolveThreadFrame(frame, resolved);
    measureMobileDocking(frame, resolved, state, layout);

    expect(layout.caseFrame).not.toBeNull();
    expect(layout.hasSettledWorkStage).toBe(true);
    // The case-open flight departs from the band the beat rested in, so the
    // band and its copy clearances stay measured for as long as the holds do.
    expect(layout.journeyFromState).toBe(4);
    expect(layout.journeyFromFrame?.top).toBe(240);
    expect(layout.journeyToState).toBe(5);
    expect(layout.journeyToFrame?.top).toBe(240);
    expect(layout.profileBottom).toBe(500);
    expect(layout.instrumentBottom).toBe(520);
    expect(layout.workDirectoryBottom).toBe(540);
    expect(stageReads).toEqual([1, 1, 0, 0]);

    // An identical case frame reuses the measured layout entirely.
    measureMobileDocking(frame, resolved, state, layout);
    expect(caseFrameReads).toBe(1);
    expect(stageReads).toEqual([1, 1, 0, 0]);

    // Scrolling the case body re-measures the docked geometry, not the
    // memoized work stage.
    const scrolled: ThreadFrame = {
      ...frame,
      caseView: { kind: "case", projectIndex: 0, progress: 1, bodyScroll: 120, handoff: null },
    };
    measureMobileDocking(scrolled, resolved, state, layout);
    expect(caseFrameReads).toBe(2);
    expect(stageReads).toEqual([2, 2, 0, 0]);
    expect(workStageReads).toBe(1);
  });

  it("requeries docked nodes after invalidation so a relaid-out mobile layout docks against fresh geometry", () => {
    const generations = {
      first: {
        stages: [
          { offsetTop: 240, getBoundingClientRect: () => ({ left: 20, top: 240, width: 350, height: 180, bottom: 420 }) },
          { offsetTop: 900, getBoundingClientRect: () => ({ left: 20, top: 900, width: 350, height: 180, bottom: 1_080 }) },
        ],
        profile: { getBoundingClientRect: () => ({ height: 120, bottom: 500 }) },
        workStage: null as unknown,
      },
      second: {
        stages: [
          { offsetTop: 60, getBoundingClientRect: () => ({ left: 8, top: 60, width: 380, height: 220, bottom: 280 }) },
          { offsetTop: 300, getBoundingClientRect: () => ({ left: 8, top: 300, width: 380, height: 220, bottom: 520 }) },
        ],
        profile: { getBoundingClientRect: () => ({ height: 140, bottom: 300 }) },
        workStage: {
          offsetHeight: 4_000,
          querySelectorAll: () => [{ offsetHeight: 4_000 }],
          getBoundingClientRect: () => ({ top: 0 }),
        } as unknown,
      },
    };
    let generation = generations.first;
    vi.stubGlobal("window", { innerHeight: 844, scrollY: 0 });
    vi.stubGlobal("document", {
      querySelectorAll: (selector: string) =>
        selector === ".project__stage" ? generation.stages : [],
      querySelector: (selector: string) => {
        if (selector === ".chapter-copy--profile") return generation.profile;
        if (selector === ".project-index") return generation.workStage;
        return null;
      },
    });
    const frame: ThreadFrame = {
      statePosition: 4.4,
      pointer: new Vector2(),
      mobile: true,
      time: 0,
      motionTime: 0,
      motionEnabled: true,
      caseView: { kind: "index" },
      beatHolds: { about: 1, instrument: 0, work: 0 },
    };
    const resolved: ResolvedThreadFrame = {
      clampedPosition: 0,
      journeyFrom: 0,
      journeyTo: 0,
      motionTime: 0,
    };
    const state: MobileDockingState = {
      profileCopy: null,
      instrumentCopy: null,
      workDirectory: null,
      caseFrame: null,
      journeyStages: null,
      hasSettledWorkStage: null,
      revision: null,
    };
    const layout: MobileDockingLayout = {
      profileBottom: null,
      instrumentBottom: null,
      workDirectoryBottom: null,
      viewportHeight: 1,
      caseFrame: null,
      journeyFromState: 0,
      journeyFromFrame: null,
      journeyFromOffset: 0,
      journeyToState: 0,
      journeyToFrame: null,
      journeyToOffset: 0,
      hasSettledWorkStage: false,
    };

    resolveThreadFrame(frame, resolved);

    // Generation 1 seeds the docking cache.
    measureMobileDocking(frame, resolved, state, layout);
    expect(layout.journeyFromFrame?.top).toBe(240);
    expect(layout.journeyToFrame?.top).toBe(900);
    expect(layout.profileBottom).toBe(500);
    expect(layout.hasSettledWorkStage).toBe(false);

    // The layout is rebuilt with new nodes, but without invalidation the cached
    // generation-1 references and settled flag survive.
    generation = generations.second;
    measureMobileDocking(frame, resolved, state, layout);
    expect(layout.journeyFromFrame?.top).toBe(240);
    expect(layout.profileBottom).toBe(500);
    expect(layout.hasSettledWorkStage).toBe(false);

    // Invalidation drops every cached reference; the next frame requeries the
    // live generation-2 geometry and re-derives the settled flag.
    invalidateMobileDocking(state);
    measureMobileDocking(frame, resolved, state, layout);
    expect(layout.journeyFromFrame?.top).toBe(60);
    expect(layout.journeyToFrame?.top).toBe(300);
    expect(layout.profileBottom).toBe(300);
    expect(layout.hasSettledWorkStage).toBe(true);
  });
});
