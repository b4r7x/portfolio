import {
  Box3,
  BufferGeometry,
  Group,
  InstancedBufferAttribute,
  Mesh,
  Vector3,
} from "three";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createSeededRandom } from "../../../shared/deterministic-random";

export const END_DELETION_FRACTION = 0.22;
export const END_ADDITION_FRACTION = 0.16;
export const END_CLASS_TRAVEL = 0;
export const END_CLASS_DELETION = 1;
export const END_CLASS_ADDITION = 2;
// 240 deg yaw. At 225 the head sat too close to frontal and the muzzle
// foreshortened into a blob; 240 is the near-profile where the muzzle, jaw
// notch and both ears all separate, the flat neck cut stays edge-on and the
// snout aims left, back toward where the deer stood. (Yaw sweep evidence:
// .nuke/shots/wolf-yaw-fine.png.)
const WOLF_YAW = 4.19;
export const WOLF_MODEL_URL = "3d/wolf_head.glb";
// Fixed seed for the wolf surface sampler so the target assignment is identical
// on every load, matching the deer cloud's deterministic contract.
export const WOLF_SURFACE_SEED = 0x776f_6c66;
export function sampleWolfTargets(source: Group, count: number): Vector3[] {
  source.updateMatrixWorld(true);
  const geometries: BufferGeometry[] = [];
  source.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const cloned = object.geometry.clone();
    cloned.applyMatrix4(object.matrixWorld);
    const nonIndexed = cloned.getIndex() !== null ? cloned.toNonIndexed() : cloned;
    const position = nonIndexed.getAttribute("position");
    if (position !== undefined) {
      const positionOnly = new BufferGeometry();
      positionOnly.setAttribute("position", position.clone());
      geometries.push(positionOnly);
    }
    if (nonIndexed !== cloned) nonIndexed.dispose();
    cloned.dispose();
  });
  const merged = geometries.length > 0 ? mergeGeometries(geometries, false) : null;
  for (const geometry of geometries) geometry.dispose();
  if (merged === null) throw new Error("Wolf source has no sampleable faces.");

  const sampler = new MeshSurfaceSampler(new Mesh(merged))
    .setRandomGenerator(createSeededRandom(WOLF_SURFACE_SEED))
    .build();
  const raw = new Float32Array(count * 3);
  const point = new Vector3();
  const bounds = new Box3();
  for (let i = 0; i < count; i += 1) {
    sampler.sample(point);
    raw[i * 3] = point.x;
    raw[i * 3 + 1] = point.y;
    raw[i * 3 + 2] = point.z;
    bounds.expandByPoint(point);
  }
  merged.dispose();

  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const span = Math.max(size.x, size.y);
  // 0.88 of the deer frame, nudged down: at 1.0 the ear tips clipped the top
  // of the 1440x900 viewport, and the ears carry the silhouette read.
  const scale = (span > 0 ? 1 / span : 1) * 0.88;
  const cos = Math.cos(WOLF_YAW);
  const sin = Math.sin(WOLF_YAW);
  const targets: Vector3[] = [];
  for (let i = 0; i < count; i += 1) {
    const x = (raw[i * 3] - center.x) * scale;
    const y = (raw[i * 3 + 1] - center.y) * scale - 0.03;
    const z = (raw[i * 3 + 2] - center.z) * scale;
    targets.push(new Vector3(x * cos + z * sin, y, -x * sin + z * cos));
  }
  return targets;
}

// Pair every traveler's deer point with a wolf target and hand the additions
// the remaining wolf points. Travelers are matched by a shared (y desc, x) sort
// so nearby deer maps to nearby wolf — a directed sheet, not crossing soup.
// Returns the centroid of every point that lands on the wolf, for the breath.
export function assignWolfTargets(
  wolfTargets: Float32Array,
  wolfTargetAttr: InstancedBufferAttribute,
  deerPositions: readonly Vector3[],
  endClasses: Float32Array,
  wolfPoints: readonly Vector3[],
): Vector3 {
  const travelers: number[] = [];
  const additions: number[] = [];
  for (let i = 0; i < endClasses.length; i += 1) {
    if (endClasses[i] === END_CLASS_TRAVEL) travelers.push(i);
    else if (endClasses[i] === END_CLASS_ADDITION) additions.push(i);
  }
  const deerKey = (i: number): number => deerPositions[i].y * 1000 - deerPositions[i].x;
  const wolfKey = (p: Vector3): number => p.y * 1000 - p.x;
  travelers.sort((a, b) => deerKey(b) - deerKey(a));
  const nTravel = Math.min(travelers.length, wolfPoints.length);
  const travelWolf = wolfPoints.slice(0, nTravel).sort((a, b) => wolfKey(b) - wolfKey(a));
  const addWolf = wolfPoints.slice(nTravel);

  const write = (i: number, p: Vector3): void => {
    wolfTargets[i * 3] = p.x;
    wolfTargets[i * 3 + 1] = p.y;
    wolfTargets[i * 3 + 2] = p.z;
  };
  for (let k = 0; k < nTravel; k += 1) {
    write(travelers[k], travelWolf[k]);
  }
  for (let k = 0; k < additions.length; k += 1) {
    const fallback = nTravel > 0 ? travelWolf[k % nTravel] : undefined;
    const p = addWolf[k] ?? fallback;
    if (p !== undefined) write(additions[k], p);
  }
  wolfTargetAttr.needsUpdate = true;

  const centroid = new Vector3();
  const landed = travelers.length + additions.length;
  for (const i of travelers.concat(additions)) {
    centroid.x += wolfTargets[i * 3];
    centroid.y += wolfTargets[i * 3 + 1];
    centroid.z += wolfTargets[i * 3 + 2];
  }
  if (landed > 0) centroid.multiplyScalar(1 / landed);
  return centroid;
}
