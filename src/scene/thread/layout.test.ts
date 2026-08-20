import { afterEach, describe, expect, it, vi } from "vitest";
import { PROJECTS } from "../../shared/projects";
import {
  createVisualStateLayout,
  createVisualStateManifest,
  expandVisualStateValues,
} from "./layout";
import { machineForState } from "./machine-state";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createVisualStateLayout", () => {
  it("adds journey and routed case states for every project", () => {
    const layout = createVisualStateLayout([
      "diffraction",
      "relay",
      "reactor",
      "relay",
    ]);

    expect(layout.journeyStateCount).toBe(9);
    expect(layout.stateCount).toBe(13);
    expect(layout.contactState).toBe(8);
    expect(layout.journeyState(3)).toBe(7);
    expect(layout.caseState(3)).toBe(12);
    expect(layout.projectIndex(7)).toBe(3);
    expect(layout.projectIndex(12)).toBe(3);
  });

  it("rejects a project index outside the data set", () => {
    const layout = createVisualStateLayout(["diffraction"]);

    expect(() => layout.journeyState(1)).toThrow(RangeError);
    expect(() => layout.caseState(-1)).toThrow(RangeError);
  });

  it("expands every visual array when a fourth project is added", () => {
    const manifest = createVisualStateManifest([
      { visual: { kind: "diffraction", phrase: "JOURNEY/A", casePhrase: "CASE/A" } },
      { visual: { kind: "relay", phrase: "JOURNEY/B", casePhrase: "CASE/B" } },
      { visual: { kind: "reactor", phrase: "JOURNEY/C", casePhrase: "CASE/C" } },
      { visual: { kind: "relay", phrase: "JOURNEY/D", casePhrase: "CASE/D" } },
    ]);

    expect(manifest.phrases).toHaveLength(13);
    expect(manifest.phrases[7]).toBe("JOURNEY/D");
    expect(manifest.phrases[12]).toBe("CASE/D");
    expect(manifest.referenceStateIndices).toEqual([
      0, 1, 2, 3, 4, 5, 6, 5, 7, 8, 9, 10, 9,
    ]);
    expect(manifest.mobileScales).toHaveLength(13);
    expect(manifest.mobileScales[7]).toBe(0.36);
    expect(manifest.mobileYOffsets[7]).toBe(-2);
    expect(manifest.transitionStrengths).toEqual([
      0.34, 1, 0.72, 0.82, 0.9, 0.76, 0.62, 0.62,
    ]);
    expect(manifest.statesForKind("relay")).toEqual([5, 10, 7, 12]);
  });

  it("rejects an incomplete reference palette", () => {
    expect(() => expandVisualStateValues(["only-zero"], [0, 2])).toThrow(RangeError);
  });

  it("includes constellation in the production visual manifest", () => {
    const manifest = createVisualStateManifest(PROJECTS);
    const constellationIndex = PROJECTS.findIndex(
      (project) => project.visual.kind === "constellation",
    );
    expect(constellationIndex).toBeGreaterThanOrEqual(0);
    const journeyState = manifest.layout.journeyState(constellationIndex);
    const caseState = manifest.layout.caseState(constellationIndex);
    expect(manifest.referenceStateIndices[journeyState]).toBe(11);
    expect(manifest.referenceStateIndices[caseState]).toBe(12);
    expect(manifest.statesForKind("constellation")).toContain(journeyState);
    expect(manifest.statesForKind("constellation")).toContain(caseState);
  });

  it("seats sedno last in the production visual manifest", () => {
    const manifest = createVisualStateManifest(PROJECTS);
    const sednoIndex = PROJECTS.length - 1;
    expect(PROJECTS[sednoIndex].visual.kind).toBe("sedno");
    const journeyState = manifest.layout.journeyState(sednoIndex);
    const caseState = manifest.layout.caseState(sednoIndex);
    expect(manifest.referenceStateIndices[journeyState]).toBe(13);
    expect(manifest.referenceStateIndices[caseState]).toBe(14);
    expect(manifest.statesForKind("sedno")).toEqual([journeyState, caseState]);
    expect(machineForState(journeyState)).toEqual({ kind: "sedno", focused: false });
    expect(machineForState(caseState)).toEqual({ kind: "sedno", focused: true });
    // Arrival at the spine (reactor -> spine hand-off), then spine -> contact.
    expect(manifest.transitionStrengths[journeyState - 1]).toBe(0.68);
    expect(manifest.transitionStrengths[journeyState]).toBe(0.62);
  });
});
