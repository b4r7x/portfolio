import {
  FloatType,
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
import { GPUComputationRenderer, type Variable } from "three/addons/misc/GPUComputationRenderer.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import type { GlyphContourPass } from "./contour-pass";
import type { TrailMode } from "./mode";
import type { PixelTrailDiagnostics } from "../../shared/portfolio-diagnostics";

// Grid simulation adapted from Codrops' MIT-licensed Grid Deformation Effect.
// Attribution and license: THIRD_PARTY_NOTICES.md.
const GRID_SIZE = 27;
const LIGHT_GRID_SIZE = 44;
const RELAXATION = 0.965;
const MOUSE_FADE = 0.95;
const POINTER_STRENGTH = 80;
const INFLUENCE_DISTANCE = 6;
const ENERGY_EPSILON = 0.004;
type GridSize = typeof GRID_SIZE | typeof LIGHT_GRID_SIZE;

const LIGHT_PROFILE = {
  relaxation: 0.96,
  mouseFade: 0.945,
  pointerStrength: 76,
  influenceDistance: 5.2,
  displacementScale: 0.0075,
  shiftScale: 0.0024,
  chromaStrength: 1.6,
} as const;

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

type SimulationUniforms = {
  readonly uMouse: Uniform<Vector2>;
  readonly uDeltaMouse: Uniform<Vector2>;
  readonly uMouseMove: Uniform<number>;
  readonly uRelaxation: Uniform<number>;
  readonly uGridSize: Uniform<number>;
  readonly uDistance: Uniform<number>;
};

type FlowSimulation = {
  readonly renderer: GPUComputationRenderer;
  readonly variable: Variable;
  readonly uniforms: SimulationUniforms;
  readonly initialTexture: Texture;
  readonly initialData: Float32Array;
  readonly gridSize: GridSize;
};

function clamp(value: number, minimum = 0, maximum = 1): number {
  return Math.min(maximum, Math.max(minimum, value));
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const simulationShader = /* glsl */ `
  uniform vec2 uMouse;
  uniform vec2 uDeltaMouse;
  uniform float uMouseMove;
  uniform float uRelaxation;
  uniform float uGridSize;
  uniform float uDistance;

  void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    vec4 color = texture2D(uGrid, uv);
    float distanceFromMouse = distance(uv, uMouse);
    float influence = 1.0 - smoothstep(
      0.0,
      uDistance / uGridSize,
      distanceFromMouse
    );

    color.rg += uDeltaMouse * influence * uMouseMove;
    color.rg *= mix(0.88, uRelaxation, uMouseMove);
    gl_FragColor = color;
  }
`;

const displacementShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tDiffuse;
  uniform sampler2D uGrid;
  uniform vec2 uViewportSize;
  uniform float uDisplacementScale;
  uniform float uShiftScale;
  uniform float uChromaStrength;
  uniform float uTone;
  uniform float uGridResolution;
  uniform float uGridSmoothing;
  varying vec2 vUv;

  vec2 safeUv(vec2 uv) {
    return clamp(uv, vec2(0.001), vec2(0.999));
  }

  vec2 squareUvs(vec2 uv) {
    float viewportAspect = uViewportSize.x / uViewportSize.y;
    vec2 ratio = vec2(
      min(viewportAspect, 1.0),
      min(1.0 / viewportAspect, 1.0)
    );
    return uv * ratio + (1.0 - ratio) * 0.5;
  }

  vec4 sampleDisplacement(vec2 uv) {
    if (uGridSmoothing < 0.5) return texture2D(uGrid, uv);
    vec2 size = vec2(uGridResolution);
    vec2 position = uv * size - 0.5;
    vec2 base = floor(position);
    vec2 blend = fract(position);
    vec2 uv00 = safeUv((base + vec2(0.5, 0.5)) / size);
    vec2 uv10 = safeUv((base + vec2(1.5, 0.5)) / size);
    vec2 uv01 = safeUv((base + vec2(0.5, 1.5)) / size);
    vec2 uv11 = safeUv((base + vec2(1.5, 1.5)) / size);
    vec4 low = mix(texture2D(uGrid, uv00), texture2D(uGrid, uv10), blend.x);
    vec4 high = mix(texture2D(uGrid, uv01), texture2D(uGrid, uv11), blend.x);
    return mix(low, high, blend.y);
  }

  void main() {
    vec4 displacement = sampleDisplacement(squareUvs(vUv));
    vec2 combinedDisplacement = displacement.rg;
    float displacementStrength = clamp(
      length(combinedDisplacement),
      0.0,
      2.0
    );
    vec2 finalUvs = safeUv(
      vUv - combinedDisplacement * uDisplacementScale * 1.65
    );
    vec2 flowShift = combinedDisplacement * uShiftScale * 2.4;
    vec4 spatial = texture2D(tDiffuse, finalUvs);
    vec4 cyanSample = texture2D(
      tDiffuse,
      safeUv(finalUvs + flowShift * 0.25)
    );
    vec4 magentaSample = texture2D(
      tDiffuse,
      safeUv(finalUvs + flowShift * 1.5)
    );
    vec4 yellowSample = texture2D(
      tDiffuse,
      safeUv(finalUvs + flowShift * 2.0)
    );

    float channelHigh = max(
      cyanSample.a,
      max(magentaSample.a, yellowSample.a)
    );
    float channelLow = min(
      cyanSample.a,
      min(magentaSample.a, yellowSample.a)
    );
    float fringe = smoothstep(0.015, 0.18, channelHigh - channelLow)
      * smoothstep(0.08, 0.6, displacementStrength);
    vec3 exclusiveCoverage = max(
      vec3(cyanSample.a, magentaSample.a, yellowSample.a) - channelLow,
      vec3(0.0)
    );
    float coverageTotal = max(
      exclusiveCoverage.r + exclusiveCoverage.g + exclusiveCoverage.b,
      0.0001
    );
    float paperMix = smoothstep(0.45, 0.55, uTone);
    vec3 cyanInk = mix(
      vec3(0.0, 0.78, 0.86),
      vec3(0.0, 0.498, 0.549),
      paperMix
    );
    vec3 magentaInk = mix(
      vec3(0.94, 0.0, 0.58),
      vec3(0.663, 0.0, 0.345),
      paperMix
    );
    vec3 yellowInk = mix(
      vec3(1.0, 0.78, 0.0),
      vec3(0.561, 0.424, 0.0),
      paperMix
    );
    vec3 spectralStraight = (
      cyanInk * exclusiveCoverage.r
      + magentaInk * exclusiveCoverage.g
      + yellowInk * exclusiveCoverage.b
    ) / coverageTotal;
    float strongFringe = fringe * smoothstep(
      1.05,
      1.55,
      displacementStrength
    );
    float chromaMix = pow(strongFringe, 2.8) * 0.95 * uChromaStrength;
    float outputAlpha = spatial.a;
    vec3 neutralStraight = clamp(
      spatial.rgb / max(outputAlpha, 0.0001),
      vec3(0.0),
      vec3(1.0)
    );
    float neutralLuminance = dot(
      neutralStraight,
      vec3(0.2126, 0.7152, 0.0722)
    );
    float spectralLuminance = dot(
      spectralStraight,
      vec3(0.2126, 0.7152, 0.0722)
    );
    vec3 spectralChroma = spectralStraight - vec3(spectralLuminance);
    float chromaMagnitude = max(
      abs(spectralChroma.r),
      max(abs(spectralChroma.g), abs(spectralChroma.b))
    );
    vec3 chromaDirection = spectralChroma / max(chromaMagnitude, 0.0001);
    vec3 prismCenter = vec3(min(neutralLuminance, 0.9));
    vec3 positiveRoom = (1.0 - prismCenter) / max(chromaDirection, vec3(0.0001));
    vec3 negativeRoom = prismCenter / max(-chromaDirection, vec3(0.0001));
    vec3 channelRoom = mix(
      negativeRoom,
      positiveRoom,
      step(vec3(0.0), chromaDirection)
    );
    float prismScale = max(
      0.0,
      min(0.28, min(channelRoom.r, min(channelRoom.g, channelRoom.b)))
    ) * uChromaStrength;
    vec3 prismStraight = prismCenter + chromaDirection * prismScale;
    vec3 outputColor = mix(
      neutralStraight,
      prismStraight,
      chromaMix
    ) * outputAlpha;
    outputColor = clamp(outputColor, vec3(0.0), vec3(outputAlpha));

    gl_FragColor = vec4(outputColor, outputAlpha);
  }
`;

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
    this.displacementPass = new ShaderPass(material);

    const target = new WebGLRenderTarget(1, 1, {
      type: UnsignedByteType,
      format: RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 0,
    });
    target.texture.colorSpace = NoColorSpace;
    target.texture.minFilter = LinearFilter;
    target.texture.magFilter = LinearFilter;
    target.texture.generateMipmaps = false;

    this.composer = new EffectComposer(this.renderer, target);
    const renderPass = new RenderPass(this.scene, this.camera);
    renderPass.clearAlpha = 0;
    this.composer.addPass(renderPass);
    this.composer.addPass(this.displacementPass);
    this.composer.addPass(this.glyphContour);

    const size = this.renderer.getSize(new Vector2());
    this.resize(size.x, size.y, this.renderer.getPixelRatio());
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
      .multiplyScalar(this.profileValue(POINTER_STRENGTH, LIGHT_PROFILE.pointerStrength));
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
      const mouseFade = this.profileValue(MOUSE_FADE, LIGHT_PROFILE.mouseFade);
      const relaxation = this.profileValue(RELAXATION, LIGHT_PROFILE.relaxation);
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
    // Dark tone keeps NEAREST grid sampling: the per-cell blocky displacement
    // is the approved pixelated look (user, 2026-07-13) — transient alpha-mass
    // drift at full energy is accepted and the e2e contract bounds it loosely;
    // decay-to-rest stays strict. Paper keeps bilinear for its finer grid.
    this.uniforms.uGridSmoothing.value = this.tone < 0.5 ? 0 : 1;
    if (this.simulation !== null && this.simulation.gridSize !== gridSize) {
      this.reset();
      this.simulation = this.simulations.get(gridSize) ?? null;
      this.uniforms.uGrid.value = this.simulation === null
        ? null
        : this.simulation.renderer.getCurrentRenderTarget(this.simulation.variable).texture;
      this.hasPointer = false;
    }
    this.uniforms.uDisplacementScale.value = this.profileValue(
      0.006,
      LIGHT_PROFILE.displacementScale,
    );
    this.uniforms.uShiftScale.value = this.profileValue(0.001, LIGHT_PROFILE.shiftScale);
    this.uniforms.uChromaStrength.value = this.profileValue(1, LIGHT_PROFILE.chromaStrength);
    if (this.simulation !== null) {
      this.simulation.uniforms.uDistance.value = this.profileValue(
        INFLUENCE_DISTANCE,
        LIGHT_PROFILE.influenceDistance,
      );
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const simulation of this.simulations.values()) simulation.renderer.dispose();
    this.simulations.clear();
    this.simulation = null;
    this.displacementPass.dispose();
    this.composer.dispose();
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
    const renderer = new GPUComputationRenderer(gridSize, gridSize, this.renderer);
    renderer.setDataType(FloatType);
    const initialTexture = renderer.createTexture();
    const initialData = initialTexture.image.data as Float32Array;
    initialData.fill(0);
    initialTexture.needsUpdate = true;
    const variable = renderer.addVariable("uGrid", simulationShader, initialTexture);
    const uniforms = {
      uMouse: new Uniform(new Vector2()),
      uDeltaMouse: new Uniform(new Vector2()),
      uMouseMove: new Uniform(0),
      uRelaxation: new Uniform(RELAXATION),
      uGridSize: new Uniform(gridSize),
      uDistance: new Uniform(this.profileValue(
        INFLUENCE_DISTANCE,
        LIGHT_PROFILE.influenceDistance,
      )),
    } satisfies SimulationUniforms;
    Object.assign(variable.material.uniforms, uniforms);
    renderer.setVariableDependencies(variable, [variable]);

    const error = renderer.init();
    if (error !== null) {
      renderer.dispose();
      this.simulationUnavailable = true;
      console.warn(`Grid displacement disabled: ${error}`);
      return null;
    }

    this.simulation = { renderer, variable, uniforms, initialTexture, initialData, gridSize };
    this.simulations.set(gridSize, this.simulation);
    this.uniforms.uGrid.value = renderer.getCurrentRenderTarget(variable).texture;
    return this.simulation;
  }

  private resizeComposer(): void {
    const active = this.mode.kind === "interactive";
    this.composer.setPixelRatio(active ? this.pixelRatio : 1);
    this.composer.setSize(active ? this.width : 1, active ? this.height : 1);
  }

  private profileValue(dark: number, light: number): number {
    return dark + (light - dark) * this.tone;
  }

  private reset(): void {
    this.hasPointer = false;
    this.energy = 0;
    const simulation = this.simulation;
    if (simulation === null) return;
    simulation.uniforms.uMouseMove.value = 0;
    simulation.uniforms.uDeltaMouse.value.set(0, 0);
    simulation.initialData.fill(0);
    simulation.initialTexture.needsUpdate = true;
    for (const target of simulation.variable.renderTargets) {
      simulation.renderer.renderTexture(simulation.initialTexture, target);
    }
    this.uniforms.uGrid.value = simulation.renderer
      .getCurrentRenderTarget(simulation.variable)
      .texture;
  }
}
