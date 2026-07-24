import { describe, expect, it } from "vitest";
import { Group, Mesh, PlaneGeometry } from "three";
import { DEER_SURFACE_SEED } from "./mesh";
import { WOLF_SURFACE_SEED, sampleWolfTargets } from "./wolf-targets";

function wolfTestSource(): Group {
  const group = new Group();
  group.add(new Mesh(new PlaneGeometry(2, 2)));
  return group;
}

describe("sampleWolfTargets", () => {
  it("samples wolf targets from the fixed wolf seed", () => {
    const first = sampleWolfTargets(wolfTestSource(), 8).map((point) => point.toArray());
    const second = sampleWolfTargets(wolfTestSource(), 8).map((point) => point.toArray());

    // The fixed seed removes Math.random, so a fresh run is byte-identical.
    expect(second).toEqual(first);
    // Committed golden vector for the first assigned wolf target.
    expect(first[0]).toEqual([0.007034743014892495, 0.19330257458640615, -0.01221864621350665]);
  });

  it("uses a distinct seed from the deer surface sampler", () => {
    expect(WOLF_SURFACE_SEED).not.toBe(DEER_SURFACE_SEED);
  });
});
