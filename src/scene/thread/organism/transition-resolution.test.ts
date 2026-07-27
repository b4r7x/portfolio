import { PerspectiveCamera, Vector2 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResolvedThreadFrame, ThreadFrame } from "./frame-resolution";
import type { MobileDockingLayout } from "./mobile-docking";
import { ThreadTransitionResolver } from "./transition-resolution";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("thread transition resolution", () => {
  it("keeps a to-dominant case seed in its measured journey band during the opening flight", () => {
    vi.stubGlobal("window", { innerWidth: 390, innerHeight: 660 });
    const resolver = new ThreadTransitionResolver(new PerspectiveCamera(33, 390 / 660, 0.1, 100), 2, 8);
    const frame: ThreadFrame = {
      statePosition: 4.8,
      pointer: new Vector2(),
      mobile: true,
      time: 0,
      motionTime: 0,
      motionEnabled: true,
      caseView: {
        kind: "case",
        projectIndex: 0,
        progress: 0.31,
        bodyScroll: 0,
        handoff: null,
      },
      beatHolds: { about: 0, instrument: 0, work: 0 },
    };
    const resolved: ResolvedThreadFrame = {
      clampedPosition: 4.8,
      journeyFrom: 4,
      journeyTo: 5,
      motionTime: 0,
    };
    const docking: MobileDockingLayout = {
      profileBottom: null,
      instrumentBottom: null,
      workDirectoryBottom: null,
      viewportHeight: 660,
      caseFrame: null,
      journeyFromState: 4,
      journeyFromFrame: { left: 20, top: 120, width: 350, height: 180 } as DOMRect,
      journeyFromOffset: 120,
      journeyToState: 5,
      journeyToFrame: { left: 20, top: 380, width: 350, height: 180 } as DOMRect,
      journeyToOffset: 380,
      hasSettledWorkStage: true,
    };

    const transition = resolver.resolve(frame, resolved, docking);

    expect(transition.fromIndex).toBe(5);
    // The opening flight departs from the seed's dominant journey state. Its
    // band is the docking layout's `to` slot, not necessarily its `from` slot.
    expect(transition.fromPosed).toBe(true);
  });
});
