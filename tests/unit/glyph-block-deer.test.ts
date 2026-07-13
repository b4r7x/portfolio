import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { anatomyOrder } from "../../src/experience/glyph-block-deer";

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
