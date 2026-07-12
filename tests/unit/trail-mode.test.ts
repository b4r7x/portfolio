import { describe, expect, it } from "vitest";
import {
  resolveTrailMode,
  type TrailConditions,
} from "../../src/experience/trail-mode";

const INTERACTIVE_CONDITIONS = {
  viewportWidth: 1_440,
  canHover: true,
  hasFinePointer: true,
  reducedMotion: false,
  caseOpen: false,
} satisfies TrailConditions;

describe("resolveTrailMode", () => {
  it("enables the trail only for a fine, hovering desktop pointer", () => {
    expect(resolveTrailMode(INTERACTIVE_CONDITIONS)).toEqual({
      kind: "interactive",
    });
  });

  it.each<readonly [string, TrailConditions]>([
    ["compact viewport", { ...INTERACTIVE_CONDITIONS, viewportWidth: 699 }],
    ["non-hovering input", { ...INTERACTIVE_CONDITIONS, canHover: false }],
    ["coarse pointer", { ...INTERACTIVE_CONDITIONS, hasFinePointer: false }],
    ["reduced motion", { ...INTERACTIVE_CONDITIONS, reducedMotion: true }],
    ["open project case", { ...INTERACTIVE_CONDITIONS, caseOpen: true }],
  ])("uses direct rendering for %s", (_condition, conditions) => {
    expect(resolveTrailMode(conditions)).toEqual({ kind: "direct" });
  });
});
