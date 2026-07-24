import { Vector2 } from "three";
import { describe, expect, it } from "vitest";
import { resolveThreadFrame, type ResolvedThreadFrame, type ThreadFrame } from "./frame-resolution";

describe("thread frame resolution", () => {
  it("keeps the animated pose clock continuous across a motion gate", () => {
    const resolved: ResolvedThreadFrame = {
      clampedPosition: 0,
      journeyFrom: 0,
      journeyTo: 0,
      motionTime: 0,
    };
    const base = {
      statePosition: 4.4,
      pointer: new Vector2(),
      mobile: false,
      caseView: { kind: "index" },
      beatHolds: { about: 0, instrument: 0, work: 0 },
    } satisfies Partial<ThreadFrame>;

    // Running: the pause-aware clock drives the pose, not absolute RAF time.
    resolveThreadFrame({ ...base, time: 10, motionTime: 3.2, motionEnabled: true }, resolved);
    expect(resolved.motionTime).toBe(3.2);

    // Gated (reduced motion, hidden document, open index): the pose clock
    // holds its phase instead of snapping to zero.
    resolveThreadFrame({ ...base, time: 12, motionTime: 3.2, motionEnabled: false }, resolved);
    expect(resolved.motionTime).toBe(3.2);

    // Resumed: the pose continues from the held phase, not from wall clock.
    resolveThreadFrame({ ...base, time: 14, motionTime: 3.25, motionEnabled: true }, resolved);
    expect(resolved.motionTime).toBe(3.25);
  });
});
