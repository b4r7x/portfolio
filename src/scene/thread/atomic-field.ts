import { BufferAttribute, BufferGeometry, Group, LineBasicMaterial, LineLoop, Points, PointsMaterial } from "three";
import { ConstructionResources } from "../construction";
const TAU = Math.PI * 2;
export type AtomicOrbit = {
  readonly group: Group;
  readonly ringGeometry: BufferGeometry;
  readonly ringMaterial: LineBasicMaterial;
  readonly electronGeometry: BufferGeometry;
  readonly electronMaterial: PointsMaterial;
  readonly electron: Points;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly speed: number;
  readonly phase: number;
  readonly rotationX: number;
  readonly rotationY: number;
  readonly rotationZ: number;
};

export type AtomicField = {
  readonly root: Group;
  readonly orbits: readonly AtomicOrbit[];
};

export function createAtomicField(): AtomicField {
  const root = new Group();
  // Matched to the dotted glyph orbit of the reactor machine so the moving
  // electrons ride the ellipse the glyphs draw.
  const definitions = [
    { radiusX: 3.55, radiusY: 1.15, speed: 0.62, phase: 0.2, x: 0, y: 0, z: -0.42 },
    { radiusX: 3.55, radiusY: 1.21, speed: -0.48, phase: 2.4, x: 0, y: 0, z: -0.47 },
    { radiusX: 3.55, radiusY: 1.27, speed: 0.39, phase: 4.1, x: 0, y: 0, z: -0.52 },
  ] as const;
  const segmentCount = 112;
  const resources = new ConstructionResources();
  const orbits: AtomicOrbit[] = [];
  try {
    definitions.forEach((definition, orbitIndex) => {
      const ringGeometry = resources.own(new BufferGeometry());
      const ringPositions = new Float32Array(segmentCount * 3);
      for (let index = 0; index < segmentCount; index += 1) {
        const angle = index / segmentCount * TAU;
        const offset = index * 3;
        ringPositions[offset] = Math.cos(angle) * definition.radiusX;
        ringPositions[offset + 1] = Math.sin(angle) * definition.radiusY;
        ringPositions[offset + 2] = Math.sin(angle * 3 + orbitIndex) * 0.035;
      }
      ringGeometry.setAttribute("position", new BufferAttribute(ringPositions, 3));
      const ringMaterial = resources.own(new LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthTest: true,
        depthWrite: false,
        toneMapped: false,
      }));
      const ring = new LineLoop(ringGeometry, ringMaterial);
      ring.renderOrder = 3;

      const electronGeometry = resources.own(new BufferGeometry());
      const electronPositions = new Float32Array([
        0, 0, 0,
        0.055, 0.018, 0.01,
        -0.05, 0.022, -0.012,
        0.02, -0.052, 0.018,
        -0.018, 0.048, -0.02,
      ]);
      electronGeometry.setAttribute("position", new BufferAttribute(electronPositions, 3));
      const electronMaterial = resources.own(new PointsMaterial({
        color: 0xffffff,
        size: 0.12,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0,
        depthTest: true,
        depthWrite: false,
        toneMapped: false,
      }));
      const electron = new Points(electronGeometry, electronMaterial);
      electron.renderOrder = 4;
      const group = new Group();
      group.rotation.set(definition.x, definition.y, definition.z);
      group.add(ring, electron);
      root.add(group);
      orbits.push({
        group,
        ringGeometry,
        ringMaterial,
        electronGeometry,
        electronMaterial,
        electron,
        radiusX: definition.radiusX,
        radiusY: definition.radiusY,
        speed: definition.speed,
        phase: definition.phase,
        rotationX: definition.x,
        rotationY: definition.y,
        rotationZ: definition.z,
      });
    });
    root.visible = false;
    resources.release();
    return { root, orbits };
  } catch (error) {
    root.clear();
    resources.rollback();
    throw error;
  }
}
