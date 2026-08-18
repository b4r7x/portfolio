import {
  CanvasTexture,
  DataArrayTexture,
  DoubleSide,
  GLSL3,
  LineSegments,
  Mesh,
  Points,
  ShaderMaterial,
  type BufferGeometry,
  type Group,
  type PerspectiveCamera,
} from "three";
import { createAtomicField, type AtomicField } from "../atomic-field";
import { createDeerField, type DeerField } from "../deer-field";
import { createThreadGeometry } from "../geometry";
import { THREAD_SHADER_SOURCES } from "../shaders";
import { createThreadTargets, type FloatTargetTexture } from "../targets";
import type { ThreadFieldFrame } from "./field-animation";
import { ThreadPresentation, type ThreadPresentationUniforms } from "./presentation";
import { ConstructionResources } from "../../construction";

type ThreadResources = {
  readonly targetTexture: FloatTargetTexture;
  readonly glyphTargetTexture: DataArrayTexture;
  readonly atlas: CanvasTexture;
  readonly surfaceGeometry: BufferGeometry;
  readonly wireGeometry: BufferGeometry;
  readonly pointGeometry: BufferGeometry;
  readonly uniforms: ThreadPresentationUniforms & {
    uTargets: { value: DataArrayTexture };
    uGlyphTargets: { value: DataArrayTexture };
    uAtlas: { value: CanvasTexture };
    uPointSize: { value: number };
    uCircleSpread: { value: number };
  };
  readonly surfaceMaterial: ShaderMaterial;
  readonly wireMaterial: ShaderMaterial;
  readonly pointMaterial: ShaderMaterial;
  readonly surface: Mesh;
  readonly wire: LineSegments;
  readonly points: Points;
  readonly atomicField: AtomicField;
  readonly deerField: DeerField | null;
  readonly presentation: ThreadPresentation;
};

export function createThreadResources(
  root: Group,
  camera: PerspectiveCamera,
  deerSource: Group,
  deerShell: boolean,
  strands: number,
  samples: number,
  fieldFrame: ThreadFieldFrame,
): ThreadResources {
  const resources = new ConstructionResources();
  try {
    const targets = createThreadTargets(strands, samples);
    resources.own(targets.targetTexture);
    resources.own(targets.glyphTargetTexture);
    resources.own(targets.atlas);
    const geometry = createThreadGeometry(strands, samples);
    resources.own(geometry.surfaceGeometry);
    resources.own(geometry.wireGeometry);
    resources.own(geometry.pointGeometry);
    const uniforms = {
      uTargets: { value: targets.targetTexture },
      uGlyphTargets: { value: targets.glyphTargetTexture },
      uAtlas: { value: targets.atlas },
      uFromLayer: { value: 0 },
      uToLayer: { value: 0 },
      uMorph: { value: 0 },
      uFlow: { value: 0 },
      uPointScatter: { value: 0 },
      uMaterialOpacity: { value: 1 },
      uSurface: { value: 0 },
      uWire: { value: 0 },
      uPoints: { value: 0 },
      uGlyphs: { value: 1 },
      uCircleSpread: { value: 1 },
      uDissolve: { value: 0 },
      uForeground: { value: 1 },
      uPointSize: { value: 11 },
    };
    const surfaceMaterial = resources.own(new ShaderMaterial({
      uniforms,
      vertexShader: THREAD_SHADER_SOURCES.ribbonVertex,
      fragmentShader: THREAD_SHADER_SOURCES.surfaceFragment,
      glslVersion: GLSL3,
      transparent: true,
      depthTest: true,
      depthWrite: true,
      side: DoubleSide,
      toneMapped: false,
    }));
    const wireMaterial = resources.own(new ShaderMaterial({
      uniforms,
      vertexShader: THREAD_SHADER_SOURCES.wireVertex,
      fragmentShader: THREAD_SHADER_SOURCES.wireFragment,
      glslVersion: GLSL3,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    }));
    const pointMaterial = resources.own(new ShaderMaterial({
      uniforms,
      vertexShader: THREAD_SHADER_SOURCES.pointVertex,
      fragmentShader: THREAD_SHADER_SOURCES.pointFragment,
      glslVersion: GLSL3,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    }));
    const surface = new Mesh(geometry.surfaceGeometry, surfaceMaterial);
    const wire = new LineSegments(geometry.wireGeometry, wireMaterial);
    const points = new Points(geometry.pointGeometry, pointMaterial);
    const atomicField = createAtomicField();
    for (const orbit of atomicField.orbits) {
      resources.own(orbit.ringGeometry);
      resources.own(orbit.ringMaterial);
      resources.own(orbit.electronGeometry);
      resources.own(orbit.electronMaterial);
    }
    const deerField = deerShell ? createDeerField(deerSource) : null;
    if (deerField !== null) {
      resources.own(deerField.surfaceMaterial);
      resources.own(deerField.wireMaterial);
      resources.own(deerField.pointMaterial);
      for (const geometryResource of deerField.geometries) resources.own(geometryResource);
    }
    const presentation = new ThreadPresentation(
      camera,
      root,
      surface,
      wire,
      points,
      targets.targetTexture,
      deerField,
      uniforms,
      strands,
      samples,
      fieldFrame,
    );
    surface.frustumCulled = false;
    wire.frustumCulled = false;
    points.frustumCulled = false;
    surface.renderOrder = 0;
    wire.renderOrder = 1;
    points.renderOrder = 2;
    root.add(surface, wire, points, atomicField.root);
    if (deerField !== null) root.add(deerField.root);
    resources.release();
    return {
      ...targets,
      ...geometry,
      uniforms,
      surfaceMaterial,
      wireMaterial,
      pointMaterial,
      surface,
      wire,
      points,
      atomicField,
      deerField,
      presentation,
    };
  } catch (error) {
    try {
      root.clear();
    } catch {
      // Resource rollback must preserve the construction failure.
    }
    resources.rollback();
    throw error;
  }
}
