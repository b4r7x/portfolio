import { describe, expect, it } from "vitest";
import { CONSTELLATION_CENTROIDS } from "./data";
import {
  CONSTELLATION_GEO,
  dockCondense,
  nodePos,
} from "./geometry";

const CENTROIDS = [...new Map(
  CONSTELLATION_GEO.map((node) => [node.cat, node.centroid]),
).values()];

describe("field centroids", () => {
  it("anchors every node to the shared centroid datum", () => {
    for (const node of CONSTELLATION_GEO) {
      expect(node.centroid).toEqual(CONSTELLATION_CENTROIDS[node.cat]);
    }
  });
});

describe("dockCondense", () => {
  it("pulls each cluster anchor to ~45% spread", () => {
    for (const centroid of CENTROIDS) {
      const docked = dockCondense(centroid.x, centroid.y);
      expect(Math.abs(docked.x - centroid.x * 0.45)).toBeLessThan(0.12);
      expect(Math.abs(docked.y - centroid.y * 0.45)).toBeLessThan(0.12);
    }
  });

  it("translates clusters rigidly so REGISTER offsets survive the dock", () => {
    for (const node of CONSTELLATION_GEO) {
      const register = nodePos(node, true);
      const offsetX = register.x - node.centroid.x;
      const offsetY = register.y - node.centroid.y;
      const dockedNode = dockCondense(register.x, register.y);
      const dockedAnchor = dockCondense(node.centroid.x, node.centroid.y);
      expect(Math.abs(dockedNode.x - dockedAnchor.x - offsetX)).toBeLessThan(0.08);
      expect(Math.abs(dockedNode.y - dockedAnchor.y - offsetY)).toBeLessThan(0.08);
    }
  });

  it("compresses the far field (containment ring) inside the docked layout", () => {
    for (let step = 0; step < 12; step += 1) {
      const angle = (step / 12) * Math.PI * 2;
      const x = Math.cos(angle) * 3.3;
      const y = Math.sin(angle) * 3.3 * 0.92;
      const docked = dockCondense(x, y);
      expect(Math.hypot(docked.x, docked.y)).toBeLessThan(Math.hypot(x, y) * 0.65);
    }
  });
});
