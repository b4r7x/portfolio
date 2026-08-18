import {
  BufferGeometry,
  CanvasTexture,
  DataArrayTexture,
  Group,
  LineSegments,
  Mesh,
  Points,
  ShaderMaterial,
  type PerspectiveCamera,
} from "three";
import { clamp } from "../scalar-math";
import type { MaterialPreviewMode } from "../../shared/material-preview";
import type { FloatTargetTexture } from "./targets";
import type { AtomicField } from "./atomic-field";
import type { DeerField } from "./deer-field";
import { MOBILE_CIRCLE_SPREAD, STATE_COUNT } from "./organism/state-catalog";
import {
  resolveThreadFrame,
  type ResolvedThreadFrame,
  type ThreadFrame,
  type ThreadUpdate,
} from "./organism/frame-resolution";
import {
  invalidateMobileDocking,
  measureMobileDocking,
  type MobileDockingLayout,
  type MobileDockingState,
} from "./organism/mobile-docking";
import {
  animateThreadFields,
  type ThreadFieldFrame,
} from "./organism/field-animation";
import type { ThreadPresentation } from "./organism/presentation";
import { createThreadResources } from "./organism/resource-construction";
import { completeCleanup } from "../construction";

export class ThreadOrganism {
  readonly root = new Group();

  private readonly targetTexture: FloatTargetTexture;
  private readonly glyphTargetTexture: DataArrayTexture;
  private readonly atlas: CanvasTexture;
  private readonly surfaceGeometry: BufferGeometry;
  private readonly wireGeometry: BufferGeometry;
  private readonly pointGeometry: BufferGeometry;
  private readonly uniforms;
  private readonly surfaceMaterial: ShaderMaterial;
  private readonly wireMaterial: ShaderMaterial;
  private readonly pointMaterial: ShaderMaterial;
  private readonly surface: Mesh;
  private readonly wire: LineSegments;
  private readonly points: Points;
  private readonly atomicField: AtomicField;
  private readonly deerField: DeerField | null;
  private readonly strands: number;
  private readonly samples: number;
  private intro = 0;
  private disposed = false;
  private readonly resolvedFrame: ResolvedThreadFrame = {
    clampedPosition: 0,
    journeyFrom: 0,
    journeyTo: 0,
    motionTime: 0,
  };
  private readonly dockingState: MobileDockingState = {
    profileCopy: null,
    instrumentCopy: null,
    workDirectory: null,
    caseFrame: null,
    journeyStages: null,
    hasSettledWorkStage: null,
    revision: null,
  };
  private readonly dockingLayout: MobileDockingLayout = {
    profileBottom: null,
    instrumentBottom: null,
    workDirectoryBottom: null,
    viewportHeight: 1,
    caseFrame: null,
    journeyFromState: 0,
    journeyFromFrame: null,
    journeyFromOffset: 0,
    journeyToState: 0,
    journeyToFrame: null,
    journeyToOffset: 0,
    hasSettledWorkStage: false,
  };
  private readonly presentation: ThreadPresentation;
  private readonly fieldFrame: ThreadFieldFrame = {
    deerVisibility: 0,
    deerExplode: 0,
    motionTime: 0,
    atomOpacity: 0,
  };

  constructor(
    private readonly camera: PerspectiveCamera,
    deerSource: Group,
    options?: { deerShell?: boolean },
  ) {
    this.strands = 48;
    this.samples = 128;
    const resources = createThreadResources(
      this.root,
      this.camera,
      deerSource,
      options?.deerShell !== false,
      this.strands,
      this.samples,
      this.fieldFrame,
    );
    this.targetTexture = resources.targetTexture;
    this.glyphTargetTexture = resources.glyphTargetTexture;
    this.atlas = resources.atlas;
    this.surfaceGeometry = resources.surfaceGeometry;
    this.wireGeometry = resources.wireGeometry;
    this.pointGeometry = resources.pointGeometry;
    this.uniforms = resources.uniforms;
    this.surfaceMaterial = resources.surfaceMaterial;
    this.wireMaterial = resources.wireMaterial;
    this.pointMaterial = resources.pointMaterial;
    this.surface = resources.surface;
    this.wire = resources.wire;
    this.points = resources.points;
    this.atomicField = resources.atomicField;
    this.deerField = resources.deerField;
    this.presentation = resources.presentation;
  }

  setIntro(progress: number): void {
    this.intro = clamp(progress);
  }

  setMaterialPreview(mode: MaterialPreviewMode | null): void {
    this.presentation.setMaterialPreview(mode);
  }

  warmup(render: () => void): void {
    const objects = [
      this.surface,
      this.wire,
      this.points,
      this.atomicField.root,
    ];
    if (this.deerField !== null) objects.push(this.deerField.root);
    const snapshots = objects.map((object) => ({ object, visible: object.visible }));
    for (const object of objects) object.visible = true;
    try {
      render();
    } finally {
      for (const { object, visible } of snapshots) object.visible = visible;
    }
  }

  resize(pixelRatio: number, mobile: boolean): void {
    invalidateMobileDocking(this.dockingState);
    // gl_PointSize is the GLYPH's budget — how many device pixels one
    // character gets. It is a CSS-constant size on both breakpoints while the
    // organism itself draws about a third as wide on a phone, so the sprite
    // grid crowds and characters print over their neighbours (2026-08-17: the
    // loom and the work index read as grey noise, the reactor's ring labels
    // filled in solid). The phone spends a fifth of that budget to buy the
    // lattice its spacing back; below roughly 8px the atlas cell stops
    // resolving as a character. The circle mark is sized separately inside
    // the sprite, so it goes far smaller without dragging the glyph with it.
    this.uniforms.uPointSize.value = (mobile ? 8 : 11) * pixelRatio;
    this.uniforms.uCircleSpread.value = mobile ? MOBILE_CIRCLE_SPREAD : 1;
    if (this.deerField !== null) {
      this.deerField.pointMaterial.size = mobile ? 0.026 : 0.032;
      this.deerField.root.scale.setScalar(
        (mobile ? 4.1 : 5.2) * this.deerField.scaleNormalizer,
      );
    }
    for (const orbit of this.atomicField.orbits) {
      orbit.electronMaterial.size = mobile ? 0.095 : 0.12;
    }
  }

  setForegroundTone(tone: number): void {
    this.presentation.setForegroundTone(tone);
  }

  setContactResolve(resolve: number): void {
    this.presentation.setContactResolve(resolve);
  }

  // The strand centerlines of one visual state (midpoint of the two ribbon
  // edge rows per sample), read back from the same CPU data the target
  // texture was built from, in organism-local space. This is the ground
  // truth the deer's metamorphosis flies its glyphs onto; call it once per
  // needed state and cache the result — it allocates the returned buffer.
  strandCenters(state: number): { data: Float32Array; strands: number; samples: number } {
    if (state < 0 || state >= STATE_COUNT) {
      throw new RangeError(`Unsupported visual state: ${state}`);
    }
    const source = this.targetTexture.image.data;
    const rows = this.strands * 2;
    const data = new Float32Array(this.strands * this.samples * 4);
    for (let strand = 0; strand < this.strands; strand += 1) {
      for (let sample = 0; sample < this.samples; sample += 1) {
        const left = ((state * rows + strand * 2) * this.samples + sample) * 4;
        const right = left + this.samples * 4;
        const out = (strand * this.samples + sample) * 4;
        data[out] = (source[left] + source[right]) * 0.5;
        data[out + 1] = (source[left + 1] + source[right + 1]) * 0.5;
        data[out + 2] = (source[left + 2] + source[right + 2]) * 0.5;
        data[out + 3] = 1;
      }
    }
    return { data, strands: this.strands, samples: this.samples };
  }

  update(frame: ThreadFrame): ThreadUpdate {
    resolveThreadFrame(frame, this.resolvedFrame);
    measureMobileDocking(frame, this.resolvedFrame, this.dockingState, this.dockingLayout);
    const update = this.presentation.apply(frame, this.resolvedFrame, this.dockingLayout, this.intro);
    animateThreadFields(frame, this.intro, this.deerField, this.atomicField, this.fieldFrame);
    return update;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const cleanups: Array<() => void> = [() => this.root.clear()];
    if (this.deerField !== null) {
      const geometries = [...this.deerField.geometries];
      const deerField = this.deerField;
      for (let index = geometries.length - 1; index >= 0; index -= 1) {
        const geometry = geometries[index];
        if (geometry !== undefined) cleanups.push(() => geometry.dispose());
      }
      cleanups.push(
        () => deerField.pointMaterial.dispose(),
        () => deerField.wireMaterial.dispose(),
        () => deerField.surfaceMaterial.dispose(),
      );
    }
    for (let index = this.atomicField.orbits.length - 1; index >= 0; index -= 1) {
      const orbit = this.atomicField.orbits[index];
      if (orbit === undefined) continue;
      cleanups.push(
        () => orbit.electronMaterial.dispose(),
        () => orbit.electronGeometry.dispose(),
        () => orbit.ringMaterial.dispose(),
        () => orbit.ringGeometry.dispose(),
      );
    }
    cleanups.push(
      () => this.pointMaterial.dispose(),
      () => this.wireMaterial.dispose(),
      () => this.surfaceMaterial.dispose(),
      () => this.pointGeometry.dispose(),
      () => this.wireGeometry.dispose(),
      () => this.surfaceGeometry.dispose(),
      () => this.atlas.dispose(),
      () => this.glyphTargetTexture.dispose(),
      () => this.targetTexture.dispose(),
    );
    completeCleanup(cleanups);
  }
}
