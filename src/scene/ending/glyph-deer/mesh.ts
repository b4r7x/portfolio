import {
  Box3,
  BufferGeometry,
  DataTexture,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  NearestFilter,
  NoColorSpace,
  PlaneGeometry,
  Quaternion,
  RGBAFormat,
  ShaderMaterial,
  Vector3,
} from "three";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";
import { ATLAS_GRID } from "./atlas";
import {
  END_ADDITION_FRACTION,
  END_CLASS_ADDITION,
  END_CLASS_DELETION,
  END_CLASS_TRAVEL,
  END_DELETION_FRACTION,
} from "./wolf-targets";
import { ConstructionScope, constructWithRollback } from "../../construction";
import { createSeededRandom } from "../../../shared/deterministic-random";

// The bundled @types/three (0.178) lags the runtime, which exposes
// setRandomGenerator on MeshSurfaceSampler. Augment the declaration so the
// fixed seed installs through the documented API instead of a cast.
declare module "three/addons/math/MeshSurfaceSampler.js" {
  interface MeshSurfaceSampler {
    setRandomGenerator(random: () => number): this;
  }
}

const GLYPH_COUNT = 3000;
const ANATOMY_ALTITUDE_WEIGHT = 0.7;
const ANATOMY_SEED_WEIGHT = 0.3;
// Fixed seed for the deer surface sampler so the glyph cloud starts from the
// same points on every load, matching the documented deterministic contract.
export const DEER_SURFACE_SEED = 0x6465_6572;

export type StrandTargets = {
  readonly data: Float32Array;
  readonly strands: number;
  readonly samples: number;
};

type GlyphBuild = {
  readonly mesh: InstancedMesh;
  readonly endClasses: Float32Array;
  readonly wolfTargets: Float32Array;
  readonly wolfTargetAttr: InstancedBufferAttribute;
};
export function anatomyOrder(position: Vector3, seed: number): number {
  const altitude = Math.min(1, Math.max(0, position.y + 0.5));
  const order = ANATOMY_ALTITUDE_WEIGHT * (1 - altitude) + ANATOMY_SEED_WEIGHT * seed;
  return Math.min(1, Math.max(0, order));
}
export function createTargetTexture(targets: StrandTargets): DataTexture {
  return constructWithRollback((scope) => {
    const texture = scope.acquire(() => new DataTexture(
      targets.data,
      targets.samples,
      targets.strands,
      RGBAFormat,
      FloatType,
    ), (owned) => owned.dispose());
    texture.colorSpace = NoColorSpace;
    texture.minFilter = NearestFilter;
    texture.magFilter = NearestFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    return texture;
  });
}
function triangleCount(geometry: BufferGeometry): number {
  const index = geometry.getIndex();
  if (index !== null) return index.count / 3;
  const position = geometry.getAttribute("position");
  return position === undefined ? 0 : position.count / 3;
}

// Clone every mesh cell into the source's own frame with its world matrix
// baked in, so the fractured deer is reassembled as one point set.
function collectDeerGeometries(source: Group): BufferGeometry[] {
  source.updateMatrixWorld(true);
  const geometries: BufferGeometry[] = [];
  source.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    geometries.push(geometry);
  });
  return geometries;
}

type SurfaceSamples = {
  readonly positions: readonly Vector3[];
  readonly normals: readonly Vector3[];
};

export function sampleSurface(source: Group): SurfaceSamples {
  const geometries = collectDeerGeometries(source);
  const faced = geometries.filter((geometry) => triangleCount(geometry) > 0);
  const cleanup = new ConstructionScope();
  for (const geometry of geometries) cleanup.defer(() => geometry.dispose());
  try {
    const totalTriangles = faced.reduce((sum, geometry) => sum + triangleCount(geometry), 0);
    if (totalTriangles === 0) throw new Error("Deer source has no sampleable faces.");

    // Union bounding box across the cells, then normalize to height 1.0 centered
    // at the origin. Uniform scale + translation keeps the sampled normals valid.
    const bounds = new Box3();
    for (const geometry of faced) {
      geometry.computeBoundingBox();
      if (geometry.boundingBox !== null) bounds.union(geometry.boundingBox);
    }
    const size = bounds.getSize(new Vector3());
    const center = bounds.getCenter(new Vector3());
    const scale = size.y > 0 ? 1 / size.y : 1;

    const positions: Vector3[] = [];
    const normals: Vector3[] = [];
    const point = new Vector3();
    const normal = new Vector3();
    const random = createSeededRandom(DEER_SURFACE_SEED);
    for (const geometry of faced) {
      const count = Math.max(4, Math.round((GLYPH_COUNT * triangleCount(geometry)) / totalTriangles));
      const sampler = new MeshSurfaceSampler(new Mesh(geometry))
        .setRandomGenerator(random)
        .build();
      for (let i = 0; i < count; i += 1) {
        sampler.sample(point, normal);
        positions.push(point.clone().sub(center).multiplyScalar(scale));
        normals.push(normal.clone().normalize());
      }
    }
    return { positions, normals };
  } finally {
    cleanup.rollback();
  }
}

export function buildGlyphs(
  material: ShaderMaterial,
  { positions, normals }: SurfaceSamples,
): GlyphBuild {
  return constructWithRollback((scope) => {
    const count = positions.length;
    const geometry = scope.acquire(
      () => new PlaneGeometry(1, 1),
      (owned) => owned.dispose(),
    );
    const mesh = new InstancedMesh(geometry, material, count);
    // Glyphs fly beyond the source bounds during intro and fall.
    mesh.frustumCulled = false;

    const cells = new Float32Array(count * 2);
    const shades = new Float32Array(count);
    const falls = new Float32Array(count);
    const random = createSeededRandom(23);
    const matrix = new Matrix4();
    const orientation = new Quaternion();
    const tilt = new Quaternion();
    const roll = new Quaternion();
    const scale = new Vector3();
    const axisZ = new Vector3(0, 0, 1);
    const light = new Vector3(0.35, 0.55, 1).normalize();
    for (let i = 0; i < count; i += 1) {
      // Camera-facing type with a subtle tilt toward the surface normal, plus a
      // small roll so the field does not read as a rigid grid.
      tilt.setFromUnitVectors(axisZ, normals[i]);
      orientation.identity().slerp(tilt, 0.22);
      const sizeRoll = random();
      const anchor = sizeRoll < 0.05;
      const base = anchor ? 0.062 : sizeRoll < 0.3 ? 0.038 : 0.023;
      roll.setFromAxisAngle(axisZ, (random() * 2 - 1) * (anchor ? 0.12 : 0.3));
      orientation.multiply(roll);
      const edge = base * (0.85 + random() * 0.3);
      scale.set(edge, edge, 1);
      matrix.compose(positions[i], orientation, scale);
      mesh.setMatrixAt(i, matrix);
      cells[i * 2] = Math.floor(random() * ATLAS_GRID);
      cells[i * 2 + 1] = Math.floor(random() * ATLAS_GRID);
      const lambert = Math.max(0, normals[i].dot(light));
      shades[i] = Math.min(1, (0.45 + 0.55 * lambert) * (0.85 + random() * 0.3));
      // Release order for the fall: mostly height, softened by chance.
      const altitude = Math.min(1, Math.max(0, positions[i].y + 0.5));
      falls[i] = Math.min(1, 0.62 * altitude + 0.38 * random());
    }

    const directions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const dirRandom = createSeededRandom(137);
    const direction = new Vector3();
    for (let i = 0; i < count; i += 1) {
      direction.set(dirRandom() * 2 - 1, dirRandom() * 2 - 1, dirRandom() * 2 - 1).normalize();
      directions[i * 3] = direction.x;
      directions[i * 3 + 1] = direction.y;
      directions[i * 3 + 2] = direction.z;
      seeds[i] = dirRandom();
    }

    const anatomies = new Float32Array(count);
    const printOrders = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      anatomies[i] = anatomyOrder(positions[i], seeds[i]);
      // Print-head order: normalized horizontal position in the deer frame, so
      // the storm's assembly wavefront sweeps left -> right across the specimen.
      printOrders[i] = Math.min(1, Math.max(0, positions[i].x * 0.8 + 0.5));
    }

    // Ending diff roles, drawn once from seeded streams so the partition and the
    // per-glyph stagger are identical on every load and reverse exactly with the
    // morph. aWolfTarget starts at the deer position — a no-op until the wolf GLB
    // resolves and fills the travelers and additions.
    // aEnd packs (class, stagger) into one attribute slot. The vertex-attribute
    // budget is tight — instanceMatrix alone costs four — so the ending adds only
    // two slots (aWolfTarget + aEnd), staying under the 16-attribute floor.
    const endClasses = new Float32Array(count);
    const ends = new Float32Array(count * 2);
    const wolfTargets = new Float32Array(count * 3);
    const classRandom = createSeededRandom(917);
    const staggerRandom = createSeededRandom(2311);
    for (let i = 0; i < count; i += 1) {
      const roll = classRandom();
      const endClass =
        roll < END_DELETION_FRACTION
          ? END_CLASS_DELETION
          : roll < END_DELETION_FRACTION + END_ADDITION_FRACTION
            ? END_CLASS_ADDITION
            : END_CLASS_TRAVEL;
      endClasses[i] = endClass;
      ends[i * 2] = endClass;
      ends[i * 2 + 1] = staggerRandom();
      wolfTargets[i * 3] = positions[i].x;
      wolfTargets[i * 3 + 1] = positions[i].y;
      wolfTargets[i * 3 + 2] = positions[i].z;
    }
    const wolfTargetAttr = new InstancedBufferAttribute(wolfTargets, 3);

    geometry.setAttribute("aCell", new InstancedBufferAttribute(cells, 2));
    geometry.setAttribute("aShade", new InstancedBufferAttribute(shades, 1));
    geometry.setAttribute("aFall", new InstancedBufferAttribute(falls, 1));
    geometry.setAttribute("aDir", new InstancedBufferAttribute(directions, 3));
    geometry.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 1));
    geometry.setAttribute("aAnatomy", new InstancedBufferAttribute(anatomies, 1));
    geometry.setAttribute("aPrintX", new InstancedBufferAttribute(printOrders, 1));
    geometry.setAttribute("aWolfTarget", wolfTargetAttr);
    geometry.setAttribute("aEnd", new InstancedBufferAttribute(ends, 2));
    return { mesh, endClasses, wolfTargets, wolfTargetAttr };
  });
}
