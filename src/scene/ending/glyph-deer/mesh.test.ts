import { describe, expect, it } from "vitest";
import { Group, Mesh, PlaneGeometry, Vector3 } from "three";
import { anatomyOrder, sampleSurface } from "./mesh";

function deerTestSource(): Group {
  const group = new Group();
  group.add(new Mesh(new PlaneGeometry(2, 2)));
  return group;
}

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

describe("sampleSurface", () => {
  it("samples deer surface from the fixed deer seed", () => {
    const first = sampleSurface(deerTestSource()).positions.map((point) => point.toArray());
    const second = sampleSurface(deerTestSource()).positions.map((point) => point.toArray());

    // The fixed seed removes Math.random, so a fresh run is byte-identical.
    expect(second).toEqual(first);
    // Committed golden vector for the first sampled deer position.
    expect(first[0]).toEqual([-0.3774916105903685, 0.4907384607940912, 0]);
  });
});
