import { describe, expect, it } from "vitest";
import {
  resolveTrailMode,
  type TrailConditions,
} from "./mode";

const INTERACTIVE_CONDITIONS = {
  viewportWidth: 1_440,
  canHover: true,
  hasFinePointer: true,
  reducedMotion: false,
  interactionBlocked: false,
} satisfies TrailConditions;

describe("resolveTrailMode", () => {
  it("enables the trail only for a fine, hovering desktop pointer", () => {
    expect(resolveTrailMode(INTERACTIVE_CONDITIONS)).toEqual({
      kind: "interactive",
    });
  });

  // The mobile layout rule is `max-width: 52rem` (832px inclusive), so 832 must
  // read as mobile and interactive may only begin one pixel wider at 833.
  it("keeps the inclusive 52rem boundary on direct and turns interactive at 833", () => {
    expect(resolveTrailMode({ ...INTERACTIVE_CONDITIONS, viewportWidth: 831 }))
      .toEqual({ kind: "direct" });
    expect(resolveTrailMode({ ...INTERACTIVE_CONDITIONS, viewportWidth: 832 }))
      .toEqual({ kind: "direct" });
    expect(resolveTrailMode({ ...INTERACTIVE_CONDITIONS, viewportWidth: 833 }))
      .toEqual({ kind: "interactive" });
  });

  it.each<readonly [string, TrailConditions]>([
    ["non-hovering input", { ...INTERACTIVE_CONDITIONS, canHover: false }],
    ["coarse pointer", { ...INTERACTIVE_CONDITIONS, hasFinePointer: false }],
    ["reduced motion", { ...INTERACTIVE_CONDITIONS, reducedMotion: true }],
    // A single policy gate carries every suppression source — an open case, an
    // open index overlay, or a hidden document — so the contract collapses them
    // to one blocked-interaction decision here.
    ["blocked interaction (open case, open index, or hidden document)", {
      ...INTERACTIVE_CONDITIONS,
      interactionBlocked: true,
    }],
  ])("uses direct rendering for %s", (_condition, conditions) => {
    expect(resolveTrailMode(conditions)).toEqual({ kind: "direct" });
  });
});
