import {
  FloatType,
  LinearFilter,
  NoColorSpace,
  RGBAFormat,
  ShaderMaterial,
  Uniform,
  UnsignedByteType,
  Vector2,
  Vector4,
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
import type { TrailMode } from "./trail-mode";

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
  relaxation: 0.94,
  mouseFade: 0.91,
  pointerStrength: 54,
  influenceDistance: 4.6,
  displacementScale: 0.0058,
  shiftScale: 0.001_15,
  chromaStrength: 0.58,
} as const;

type DisplacementUniforms = {
  readonly tDiffuse: Uniform<Texture | null>;
  readonly uGrid: Uniform<Texture | null>;
  readonly uViewportSize: Uniform<Vector2>;
  readonly uDisplacementScale: Uniform<number>;
  readonly uShiftScale: Uniform<number>;
  readonly uChromaStrength: Uniform<number>;
  readonly uGridResolution: Uniform<number>;
  readonly uGridSmoothing: Uniform<number>;
  readonly uCopyRect: Uniform<Vector4>;
  readonly uCopyFieldStrength: Uniform<number>;
  readonly uCopyDirection: Uniform<number>;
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

    color.rg += uDeltaMouse * influence;
    color.rg *= min(uRelaxation, uMouseMove);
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
  uniform float uGridResolution;
  uniform float uGridSmoothing;
  uniform vec4 uCopyRect;
  uniform float uCopyFieldStrength;
  uniform float uCopyDirection;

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

  float sampleAlpha(vec2 uv) {
    return texture2D(tDiffuse, safeUv(uv)).a;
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

  float hashCell(vec2 cell) {
    return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
  }

  vec2 copyField(vec2 uv) {
    if (uCopyFieldStrength <= 0.001) return vec2(0.0);
    vec2 ndc = uv * 2.0 - 1.0;
    vec2 center = (uCopyRect.xy + uCopyRect.zw) * 0.5;
    vec2 halfSize = max((uCopyRect.zw - uCopyRect.xy) * 0.5, vec2(0.04));
    vec2 normalized = (ndc - center) / (halfSize + vec2(0.08, 0.1));
    vec2 delta = abs(normalized) - vec2(1.0);
    float signedDistance = length(max(delta, 0.0))
      + min(max(delta.x, delta.y), 0.0);
    float influence = 1.0 - smoothstep(-0.16, 0.42, signedDistance);
    float cellSize = mix(22.0, 12.0, uGridSmoothing);
    vec2 cell = floor(uv * uViewportSize / cellSize);
    float noise = hashCell(cell);
    float flow = uCopyDirection == 0.0 ? 1.0 : uCopyDirection;
    vec2 direction = normalize(vec2((noise - 0.5) * 0.86, flow));
    float stagger = 0.72 + noise * 0.34;
    return direction * stagger * influence * uCopyFieldStrength;
  }

  void main() {
    vec4 displacement = sampleDisplacement(squareUvs(vUv));
    vec2 copyDisplacement = copyField(vUv);
    vec2 combinedDisplacement = displacement.rg + copyDisplacement;
    vec4 source = texture2D(tDiffuse, vUv);
    vec2 finalUvs = safeUv(
      vUv - combinedDisplacement * uDisplacementScale
    );
    vec4 base = texture2D(tDiffuse, finalUvs);

    vec2 flowShift = combinedDisplacement * uShiftScale;
    float displacementStrength = clamp(
      length(combinedDisplacement),
      0.0,
      2.0
    );
    float cyanStrength = 1.0 + displacementStrength * 0.25;
    float magentaStrength = 1.0 + displacementStrength * 1.5;
    float yellowStrength = 1.0 + displacementStrength * 2.0;

    float cyanAlpha = sampleAlpha(
      finalUvs + flowShift * cyanStrength
    );
    float magentaAlpha = sampleAlpha(
      finalUvs
        + vec2(-flowShift.y, flowShift.x) * magentaStrength
    );
    float yellowAlpha = sampleAlpha(
      finalUvs - flowShift * yellowStrength
    );
    float outputAlpha = source.a;

    vec3 cyanLayer = vec3(0.0, 0.78, 0.86) * cyanAlpha;
    vec3 magentaLayer = vec3(0.94, 0.0, 0.58) * magentaAlpha;
    vec3 yellowLayer = vec3(1.0, 0.78, 0.0) * yellowAlpha;
    vec3 spectralColor = 1.0
      - (1.0 - cyanLayer)
      * (1.0 - magentaLayer)
      * (1.0 - yellowLayer);
    spectralColor = mix(base.rgb, spectralColor, uChromaStrength);
    float sharedCoverage = min(cyanAlpha, min(magentaAlpha, yellowAlpha));
    float monochromeCore = max(
      smoothstep(0.01, 0.28, sharedCoverage),
      smoothstep(0.02, 0.22, base.a)
    );
    float channelHigh = max(cyanAlpha, max(magentaAlpha, yellowAlpha));
    float channelLow = min(cyanAlpha, min(magentaAlpha, yellowAlpha));
    float copyPrism = smoothstep(0.015, 0.24, channelHigh - channelLow)
      * smoothstep(0.025, 0.32, length(copyDisplacement))
      * uCopyFieldStrength;
    monochromeCore *= 1.0 - copyPrism * 0.9;
    vec3 displacedColor = mix(spectralColor, base.rgb, monochromeCore);
    float displacedLuminance = dot(
      displacedColor,
      vec3(0.2126, 0.7152, 0.0722)
    );
    vec3 chromaOnly = displacedColor - vec3(displacedLuminance);
    vec3 positiveRoom = (1.0 - source.rgb) / max(chromaOnly, vec3(0.0001));
    vec3 negativeRoom = source.rgb / max(-chromaOnly, vec3(0.0001));
    vec3 channelLimits = mix(
      negativeRoom,
      positiveRoom,
      step(vec3(0.0), chromaOnly)
    );
    float chromaScale = max(
      0.0,
      min(0.45, min(channelLimits.r, min(channelLimits.g, channelLimits.b)))
    );
    vec3 outputColor = source.rgb + chromaOnly * chromaScale;

    if (uCopyFieldStrength <= 0.001) {
      vec2 pointerCell = floor(vUv * uViewportSize / 30.0);
      float cellGate = smoothstep(0.46, 0.78, hashCell(pointerCell));
      float pointerPrism = smoothstep(
        0.025,
        0.14,
        channelHigh - channelLow
      ) * smoothstep(0.1, 0.65, length(displacement.rg)) * cellGate;
      float spectralLuminance = dot(
        spectralColor,
        vec3(0.2126, 0.7152, 0.0722)
      );
      vec3 pointerChroma = spectralColor - vec3(spectralLuminance);
      float pointerChromaMagnitude = max(
        abs(pointerChroma.r),
        max(abs(pointerChroma.g), abs(pointerChroma.b))
      );
      vec3 pointerDirection = pointerChroma / max(pointerChromaMagnitude, 0.0001);
      float safeAlpha = max(outputAlpha, 0.0001);
      vec3 sourceStraight = clamp(source.rgb / safeAlpha, 0.0, 1.0);
      float prismLuminance = min(
        dot(sourceStraight, vec3(0.2126, 0.7152, 0.0722)),
        0.86
      );
      vec3 prismCenter = vec3(prismLuminance);
      vec3 pointerPositiveRoom = (1.0 - prismCenter)
        / max(pointerDirection, vec3(0.0001));
      vec3 pointerNegativeRoom = prismCenter
        / max(-pointerDirection, vec3(0.0001));
      vec3 pointerLimits = mix(
        pointerNegativeRoom,
        pointerPositiveRoom,
        step(vec3(0.0), pointerDirection)
      );
      float pointerScale = max(
        0.0,
        min(
          0.2 * uChromaStrength,
          min(pointerLimits.r, min(pointerLimits.g, pointerLimits.b))
        )
      );
      vec3 pointerStraight = prismCenter + pointerDirection * pointerScale;
      vec3 pointerColor = pointerStraight * outputAlpha;
      outputColor = clamp(
        mix(source.rgb, pointerColor, pointerPrism),
        vec3(0.0),
        vec3(outputAlpha)
      );
    }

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

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    private readonly camera: Camera,
  ) {
    this.uniforms = {
      tDiffuse: new Uniform<Texture | null>(null),
      uGrid: new Uniform<Texture | null>(null),
      uViewportSize: new Uniform(new Vector2(1, 1)),
      uDisplacementScale: new Uniform(0.006),
      uShiftScale: new Uniform(0.001),
      uChromaStrength: new Uniform(1),
      uGridResolution: new Uniform(GRID_SIZE),
      uGridSmoothing: new Uniform(0),
      uCopyRect: new Uniform(new Vector4(-0.2, -0.2, 0.2, 0.2)),
      uCopyFieldStrength: new Uniform(0),
      uCopyDirection: new Uniform(1),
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

    const size = this.renderer.getSize(new Vector2());
    this.resize(size.x, size.y, this.renderer.getPixelRatio());
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pixelRatio = Math.max(0.25, pixelRatio);
    this.uniforms.uViewportSize.value.set(this.width, this.height);
    if (!this.isEnabled()) this.reset();
    this.resizeComposer();
  }

  pointer(xUV: number, yUV: number): void {
    if (!this.isEnabled()) return;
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
    const simulation = this.simulation;
    const copyFieldActive = this.uniforms.uCopyFieldStrength.value > ENERGY_EPSILON;
    if (
      !this.isEnabled()
      || simulation === null
      || (this.energy <= ENERGY_EPSILON && !copyFieldActive)
    ) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.energy > ENERGY_EPSILON) {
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

    if (this.energy <= ENERGY_EPSILON) this.reset();
  }

  hasEnergy(): boolean {
    return this.isEnabled() && (
      this.energy > ENERGY_EPSILON
      || this.uniforms.uCopyFieldStrength.value > ENERGY_EPSILON
    );
  }

  warmup(): void {
    if (!this.isEnabled()) return;
    const tone = this.tone;
    for (const sampleTone of [0, 1] as const) {
      this.setTone(sampleTone);
      const simulation = this.ensureSimulation();
      if (simulation === null) return;
      simulation.renderer.compute();
      this.uniforms.uGrid.value = simulation.renderer
        .getCurrentRenderTarget(simulation.variable)
        .texture;
      this.composer.render(0);
      this.reset();
    }
    this.setTone(tone);
  }

  setMode(mode: TrailMode): void {
    if (this.mode.kind === mode.kind) return;
    this.mode = mode;
    if (this.isEnabled()) this.ensureSimulation();
    else this.reset();
    this.resizeComposer();
  }

  setTone(inversion: number): void {
    this.tone = clamp(inversion);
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

  setCopyField(rect: Vector4, strength: number, direction: number): void {
    this.uniforms.uCopyRect.value.copy(rect);
    this.uniforms.uCopyFieldStrength.value = clamp(strength);
    this.uniforms.uCopyDirection.value = Math.sign(direction);
    if (strength > ENERGY_EPSILON && this.isEnabled()) this.ensureSimulation();
  }

  dispose(): void {
    for (const simulation of this.simulations.values()) simulation.renderer.dispose();
    this.simulations.clear();
    this.simulation = null;
    this.displacementPass.dispose();
    this.composer.dispose();
  }

  private isEnabled(): boolean {
    return this.mode.kind === "interactive" && !this.simulationUnavailable;
  }

  private ensureSimulation(): FlowSimulation | null {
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
    const active = this.isEnabled();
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
