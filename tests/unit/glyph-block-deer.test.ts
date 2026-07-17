import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import {
  anatomyOrder,
  endingPoseSettle,
  endingReassemble,
} from "../../src/experience/glyph-block-deer";

describe("anatomyOrder", () => {
  it("assembles the crown before the hooves", () => {
    const antlerTip = anatomyOrder(new Vector3(0.2, 0.5, 0), 0.5);
    const chest = anatomyOrder(new Vector3(0, 0, 0), 0.5);
    const hoof = anatomyOrder(new Vector3(-0.1, -0.5, 0), 0.5);
    expect(antlerTip).toBeLessThan(chest);
    expect(chest).toBeLessThan(hoof);
  });

  it("softens the wave with the seed without reordering distant parts", () => {
    const lateCrown = anatomyOrder(new Vector3(0, 0.5, 0), 1);
    const earlyHoof = anatomyOrder(new Vector3(0, -0.5, 0), 0);
    expect(lateCrown).toBeLessThan(earlyHoof);
  });

  it("stays clamped for samples outside the normalized frame", () => {
    expect(anatomyOrder(new Vector3(0, 4, 0), 0)).toBeGreaterThanOrEqual(0);
    expect(anatomyOrder(new Vector3(0, -4, 0), 1)).toBeLessThanOrEqual(1);
  });
});

describe("ending reassembly timeline", () => {
  it("settles the end pose before the mobile build starts", () => {
    expect(endingPoseSettle(0)).toBe(0);
    expect(endingPoseSettle(0.38)).toBe(1);
    // The mobile rain rewind holds until the pose has finished settling, so a
    // half-built deer never slides across the contact copy.
    expect(endingReassemble(0.32, true)).toBe(0);
    expect(endingReassemble(0.38, true)).toBeGreaterThan(0);
  });

  it("desktop condenses across the whole approach, overlapping the erosion", () => {
    expect(endingReassemble(0, false)).toBe(0);
    expect(endingReassemble(0.3, false)).toBeGreaterThan(0.1);
  });

  it("both profiles finish exactly at the document bottom", () => {
    expect(endingReassemble(1, false)).toBe(1);
    expect(endingReassemble(1, true)).toBe(1);
    expect(endingPoseSettle(1)).toBe(1);
  });

  it("is monotonic, so scrubbing back erodes along the same path", () => {
    for (const mobile of [false, true]) {
      let previous = 0;
      for (let step = 0; step <= 40; step += 1) {
        const value = endingReassemble(step / 40, mobile);
        expect(value).toBeGreaterThanOrEqual(previous);
        previous = value;
      }
    }
  });
});
