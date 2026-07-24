import {
  LinearFilter,
  NoColorSpace,
  RGBAFormat,
  ShaderMaterial,
  Uniform,
  UnsignedByteType,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import type { GlyphContourPass } from "./contour-pass";
import type { TrailMode } from "./mode";
import type { PixelTrailDiagnostics } from "../../shared/portfolio-diagnostics";
import { displacementShader, vertexShader } from "./pixel-material";
import {
  ENERGY_EPSILON,
  GRID_SIZE,
  INFLUENCE_DISTANCE,
  LIGHT_GRID_SIZE,
  LIGHT_PROFILE,
  MOUSE_FADE,
  POINTER_STRENGTH,
  RELAXATION,
  createFlowSimulation,
  profileValue,
  resetFlowSimulation,
  type FlowSimulation,
  type GridSize,
} from "./pixel-pool";
import { completeCleanup, ConstructionScope } from "../construction";
import { clamp } from "../scalar-math";

// Grid simulation adapted from Codrops' MIT-licensed Grid Deformation Effect.
// Attribution and license: THIRD_PARTY_NOTICES.md.

type DisplacementUniforms = {
  readonly tDiffuse: Uniform<Texture | null>;
  readonly uGrid: Uniform<Texture | null>;
  readonly uViewportSize: Uniform<Vector2>;
  readonly uDisplacementScale: Uniform<number>;
  readonly uShiftScale: Uniform<number>;
  readonly uChromaStrength: Uniform<number>;
  readonly uTone: Uniform<number>;
  readonly uGridResolution: Uniform<number>;
  readonly uGridSmoothing: Uniform<number>;
};

export class PixelTrailPass {
  private readonly composer: EffectComposer;
  private readonly displacementPass: ShaderPass;
  private readonly uniforms: DisplacementUniforms;
  private width = 1;
  private height = 1;
  private pixelRatio = 1;
  private mode: TrailMode = { kind: "direct" };
  private simulation: FlowSimulation | null = null;
  private readonly simulations = new Map<GridSize, FlowSimulation>();
  private simulationUnavailable = false;
  private lastPointer = new Vector2();
  private hasPointer = false;
  private energy = 0;
  private tone = 0;
  private disposed = false;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    private readonly camera: Camera,
    private readonly glyphContour: GlyphContourPass,
  ) {
    const scope = new ConstructionScope();
    try {
      this.uniforms = {
        tDiffuse: new Uniform<Texture | null>(null),
        uGrid: new Uniform<Texture | null>(null),
        uViewportSize: new Uniform(new Vector2(1, 1)),
        uDisplacementScale: new Uniform(0.006),
        uShiftScale: new Uniform(0.001),
        uChromaStrength: new Uniform(1),
        uTone: new Uniform(0),
        uGridResolution: new Uniform(GRID_SIZE),
        uGridSmoothing: new Uniform(0),
      };

      const material = new ShaderMaterial({
        name: "CodropsGridDisplacementPass",
        uniforms: this.uniforms,
        vertexShader,
        fragmentShader: displacementShader,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });
      let materialOwned = true;
      scope.defer(() => {
        if (materialOwned) material.dispose();
      });
      this.displacementPass = new ShaderPass(material);
      materialOwned = false;
      scope.defer(() => this.displacementPass.dispose());

      const target = new WebGLRenderTarget(1, 1, {
        type: UnsignedByteType,
        format: RGBAFormat,
        depthBuffer: true,
        stencilBuffer: false,
        samples: 0,
      });
      let targetOwned = true;
      scope.defer(() => {
        if (targetOwned) target.dispose();
      });
      target.texture.colorSpace = NoColorSpace;
      target.texture.minFilter = LinearFilter;
      target.texture.magFilter = LinearFilter;
      target.texture.generateMipmaps = false;

      this.composer = new EffectComposer(this.renderer, target);
      targetOwned = false;
      scope.defer(() => this.composer.dispose());
      const renderPass = new RenderPass(this.scene, this.camera);
      renderPass.clearAlpha = 0;
      this.composer.addPass(renderPass);
      this.composer.addPass(this.displacementPass);
      this.composer.addPass(this.glyphContour);

      const size = this.renderer.getSize(new Vector2());
      this.resize(size.x, size.y, this.renderer.getPixelRatio());
      scope.release();
    } catch (error: unknown) {
      scope.rollback();
      throw error;
    }
  }

  resize(width: number, height: number, pixelRatio: number): void {
    if (this.disposed) return;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pixelRatio = Math.max(0.25, pixelRatio);
    this.uniforms.uViewportSize.value.set(this.width, this.height);
    if (!this.isPointerEnabled()) this.reset();
    this.resizeComposer();
  }

  pointer(xUV: number, yUV: number): void {
    if (this.disposed) return;
    if (!this.isPointerEnabled()) return;
    const simulation = this.ensureSimulation();
    if (simulation === null) return;

    const next = new Vector2(clamp(xUV), clamp(yUV));
    if (!this.hasPointer) {
      this.hasPointer = true;
      this.lastPointer.copy(next);
      simulation.uniforms.uMouse.value.copy(next);
      return;
    }

    simulation.uniforms.uDeltaMouse.value
      .subVectors(next, this.lastPointer)
      .multiplyScalar(this.toneProfile(POINTER_STRENGTH, LIGHT_PROFILE.pointerStrength));
    simulation.uniforms.uMouse.value.copy(next);
    simulation.uniforms.uMouseMove.value = 1;
    this.lastPointer.copy(next);
    this.energy = 1;
  }

  render(delta: number): void {
    if (this.disposed) return;
    const simulation = this.simulation;
    const pointerActive = this.isPointerEnabled()
      && simulation !== null
      && this.energy > ENERGY_EPSILON;
    this.displacementPass.enabled = pointerActive;
    if (!pointerActive && !this.glyphContour.enabled) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (pointerActive && simulation !== null) {
      const frames = clamp(delta, 0, 0.05) * 60;
      const mouseFade = this.toneProfile(MOUSE_FADE, LIGHT_PROFILE.mouseFade);
      const relaxation = this.toneProfile(RELAXATION, LIGHT_PROFILE.relaxation);
      simulation.uniforms.uMouseMove.value *= Math.pow(mouseFade, frames);
      simulation.uniforms.uDeltaMouse.value.multiplyScalar(Math.pow(relaxation, frames));
      simulation.uniforms.uRelaxation.value = Math.pow(relaxation, frames);
      simulation.renderer.compute();
      this.uniforms.uGrid.value = simulation.renderer
        .getCurrentRenderTarget(simulation.variable)
        .texture;
      this.energy *= Math.pow(mouseFade, frames);
    }
    this.composer.render(delta);

    if (pointerActive && this.energy <= ENERGY_EPSILON) this.reset();
  }

  hasEnergy(): boolean {
    return this.isPointerEnabled() && this.energy > ENERGY_EPSILON;
  }

  getDiagnostics(): PixelTrailDiagnostics {
    return {
      energy: this.energy,
      pointerEnabled: this.isPointerEnabled(),
      simulationReady: this.simulation !== null,
      displacementPassEnabled: this.displacementPass.enabled,
    };
  }

  warmup(): void {
    if (this.disposed) return;
    if (this.mode.kind !== "interactive") return;
    const tone = this.tone;
    for (const sampleTone of [0, 1] as const) {
      this.setTone(sampleTone);
      const simulation = this.ensureSimulation();
      if (simulation === null) break;
      simulation.renderer.compute();
      this.uniforms.uGrid.value = simulation.renderer
        .getCurrentRenderTarget(simulation.variable)
        .texture;
      this.displacementPass.enabled = true;
      this.composer.render(0);
      this.reset();
    }
    this.setTone(tone);
    this.displacementPass.enabled = false;
    this.composer.render(0);
  }

  setMode(mode: TrailMode): void {
    if (this.disposed) return;
    if (this.mode.kind === mode.kind) return;
    this.mode = mode;
    if (this.isPointerEnabled()) this.ensureSimulation();
    else this.reset();
    this.resizeComposer();
  }

  setTone(inversion: number): void {
    if (this.disposed) return;
    this.tone = clamp(inversion);
    this.uniforms.uTone.value = this.tone;
    const gridSize = this.tone < 0.5 ? GRID_SIZE : LIGHT_GRID_SIZE;
    this.uniforms.uGridResolution.value = gridSize;
    this.uniforms.uGridSmoothing.value = this.tone < 0.5 ? 0 : 1;
    if (this.simulation !== null && this.simulation.gridSize !== gridSize) {
      this.reset();
      this.simulation = this.simulations.get(gridSize) ?? null;
      this.uniforms.uGrid.value = this.simulation === null
        ? null
        : this.simulation.renderer.getCurrentRenderTarget(this.simulation.variable).texture;
      this.hasPointer = false;
    }
    this.uniforms.uDisplacementScale.value = this.toneProfile(
      0.006,
      LIGHT_PROFILE.displacementScale,
    );
    this.uniforms.uShiftScale.value = this.toneProfile(0.001, LIGHT_PROFILE.shiftScale);
    this.uniforms.uChromaStrength.value = this.toneProfile(1, LIGHT_PROFILE.chromaStrength);
    if (this.simulation !== null) {
      this.simulation.uniforms.uDistance.value = this.toneProfile(
        INFLUENCE_DISTANCE,
        LIGHT_PROFILE.influenceDistance,
      );
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const simulations = [...this.simulations.values()];
    this.simulations.clear();
    this.simulation = null;
    completeCleanup([
      ...simulations.map((simulation) => () => simulation.renderer.dispose()),
      () => this.displacementPass.dispose(),
      () => this.composer.dispose(),
    ]);
  }

  private isPointerEnabled(): boolean {
    return !this.disposed && this.mode.kind === "interactive" && !this.simulationUnavailable;
  }

  private ensureSimulation(): FlowSimulation | null {
    if (this.disposed) return null;
    if (this.simulation !== null) return this.simulation;
    if (this.simulationUnavailable) return null;

    const gridSize = this.tone < 0.5 ? GRID_SIZE : LIGHT_GRID_SIZE;
    const cached = this.simulations.get(gridSize);
    if (cached !== undefined) {
      this.simulation = cached;
      this.uniforms.uGrid.value = cached.renderer.getCurrentRenderTarget(cached.variable).texture;
      return cached;
    }
    const created = createFlowSimulation(this.renderer, gridSize, this.tone);
    if (created === null) {
      this.simulationUnavailable = true;
      return null;
    }
    this.simulation = created;
    this.simulations.set(gridSize, created);
    this.uniforms.uGrid.value = created.renderer.getCurrentRenderTarget(created.variable).texture;
    return created;
  }

  private resizeComposer(): void {
    const active = this.mode.kind === "interactive";
    this.composer.setPixelRatio(active ? this.pixelRatio : 1);
    this.composer.setSize(active ? this.width : 1, active ? this.height : 1);
  }

  private toneProfile(dark: number, light: number): number {
    return profileValue(dark, light, this.tone);
  }

  private reset(): void {
    this.hasPointer = false;
    this.energy = 0;
    const simulation = this.simulation;
    if (simulation === null) return;
    resetFlowSimulation(simulation);
    this.uniforms.uGrid.value = simulation.renderer
      .getCurrentRenderTarget(simulation.variable)
      .texture;
  }
}
