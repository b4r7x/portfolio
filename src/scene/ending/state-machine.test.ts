import { describe, expect, it } from "vitest";
import {
  ENDING_MORPH_MS,
  ENDING_RETURN_MS,
  ENDING_WAIT_MS,
  EndingStateMachine,
} from "./state-machine";

describe("EndingStateMachine", () => {
  it("waits at the bottom before starting the morph", () => {
    const ending = new EndingStateMachine();

    expect(ending.update(0, true, true)).toMatchObject({ kind: "waiting", progress: 0 });
    expect(ending.update(ENDING_WAIT_MS - 1, true, true)).toMatchObject({
      kind: "waiting",
      progress: 0,
    });
    expect(ending.update(ENDING_WAIT_MS, true, true)).toMatchObject({
      kind: "morphing",
      progress: 0,
    });
  });

  it("settles on the wolf after the timed morph", () => {
    const ending = new EndingStateMachine();

    ending.update(0, true, true);
    const morphStart = ENDING_WAIT_MS;
    expect(ending.update(morphStart + ENDING_MORPH_MS / 2, true, true).progress)
      .toBeGreaterThan(0.4);
    expect(ending.update(morphStart + ENDING_MORPH_MS, true, true)).toMatchObject({
      kind: "wolf",
      progress: 1,
      needsFrame: false,
    });
  });

  it("returns smoothly to the deer when the user leaves the bottom", () => {
    const ending = new EndingStateMachine();

    ending.update(0, true, true);
    const midMorph = ENDING_WAIT_MS + ENDING_MORPH_MS / 2;
    const beforeInterrupt = ending.update(midMorph, true, true).progress;
    const returning = ending.update(midMorph + 1, false, true);

    expect(returning.kind).toBe("returning");
    expect(returning.progress).toBeCloseTo(beforeInterrupt, 2);
    expect(ending.update(midMorph + ENDING_RETURN_MS + 10, false, true)).toMatchObject({
      kind: "away",
      progress: 0,
    });
  });

  it("restarts the morph when the footer is re-entered during the return", () => {
    const ending = new EndingStateMachine();

    ending.update(0, true, true);
    const midMorph = ENDING_WAIT_MS + ENDING_MORPH_MS / 2;
    ending.update(midMorph, true, true);
    ending.update(midMorph + 1, false, true);

    // Re-enter the footer while the return is still animating.
    expect(ending.update(midMorph + 10, true, true).kind).toBe("returning");

    // Once the return completes with the user still at the bottom, the machine
    // resumes its dwell (with a pending frame) instead of stranding at idle.
    expect(ending.update(midMorph + ENDING_RETURN_MS + 20, true, true)).toMatchObject({
      kind: "waiting",
      progress: 0,
      needsFrame: true,
    });

    // The dwell leads back into the morph with no further input event.
    expect(ending.update(midMorph + ENDING_RETURN_MS + 20 + ENDING_WAIT_MS, true, true))
      .toMatchObject({ kind: "morphing" });
  });

  it("resets to the deer when motion is disabled", () => {
    const ending = new EndingStateMachine();

    ending.update(0, true, true);
    ending.update(ENDING_WAIT_MS, true, true);
    expect(ending.update(ENDING_WAIT_MS + 200, true, false)).toMatchObject({
      kind: "away",
      progress: 0,
      needsFrame: false,
    });
  });

  it("resets an active morph when visibility changes", () => {
    const ending = new EndingStateMachine();
    ending.update(0, true, true);
    ending.update(ENDING_WAIT_MS + ENDING_MORPH_MS / 2, true, true);
    ending.onVisibilityChange();
    expect(ending.update(ENDING_WAIT_MS + 1, true, true)).toMatchObject({
      kind: "waiting",
      progress: 0,
    });
  });

  it("independent ending state machines never share lifecycle state", () => {
    const first = new EndingStateMachine();
    const second = new EndingStateMachine();

    first.update(0, true, true);
    expect(first.update(ENDING_WAIT_MS + ENDING_MORPH_MS, true, true)).toMatchObject({
      kind: "wolf",
      progress: 1,
    });
    expect(second.update(ENDING_WAIT_MS + ENDING_MORPH_MS, false, true)).toMatchObject({
      kind: "away",
      progress: 0,
    });

    first.reset();
    second.update(0, true, true);
    expect(second.update(ENDING_WAIT_MS, true, true)).toMatchObject({
      kind: "morphing",
      progress: 0,
    });
    expect(first.update(ENDING_WAIT_MS, false, true)).toMatchObject({
      kind: "away",
      progress: 0,
    });
  });
});
