import {
  Color,
  NearestFilter,
  NoBlending,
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
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import type { TrailMode } from "./trail-mode";

const CONTOUR_RADIUS_CSS_PX = 4;
const CHANNEL_SHIFT_CSS_PX = 1.5;
const DARK_BASE_STRENGTH = 0.18;
const DARK_SCROLL_BOOST = 0.28;
const PAPER_STRENGTH_FACTOR = 0.5;

const DEBUG_MODE_VALUES = {
  composite: 0,
  bypass: 1,
  mask: 2,
  contour: 3,
} as const satisfies Readonly<Record<GlyphContourDebugMode, number>>;

export type GlyphContourState = {
  readonly tone: number;
  readonly energy: number;
  readonly direction: number;
};

export type GlyphContourDebugMode = "composite" | "bypass" | "mask" | "contour";

export type GlyphContourDiagnostics = {
  readonly enabled: boolean;
  readonly resourcesAllocated: boolean;
  readonly targetWidth: number;
  readonly targetHeight: number;
  readonly allocationCount: number;
  readonly resizeCount: number;
  readonly maskRenderCount: number;
  readonly targetId: number;
  readonly strength: number;
};

export type GlyphMaskDiagnostics = {
  readonly maximumAlpha: number;
  readonly coveredPixels: number;
};

type GlyphContourUniforms = {
  readonly tDiffuse: Uniform<Texture | null>;
  readonly uGlyphMask: Uniform<Texture | null>;
  readonly uTexelSize: Uniform<Vector2>;
  readonly uContourRadiusPx: Uniform<number>;
  readonly uChannelShiftPx: Uniform<number>;
  readonly uStrength: Uniform<number>;
  readonly uDirection: Uniform<number>;
  readonly uDebugMode: Uniform<number>;
};

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tDiffuse;
  uniform sampler2D uGlyphMask;
  uniform vec2 uTexelSize;
  uniform float uContourRadiusPx;
  uniform float uChannelShiftPx;
  uniform float uStrength;
  uniform float uDirection;
  uniform float uDebugMode;

  varying vec2 vUv;

  const float MASK_EPSILON = 0.00392156862745;
  const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

  vec2 safeUv(vec2 uv) {
    return clamp(uv, vec2(0.001), vec2(0.999));
  }

  float glyphAlpha(vec2 uv) {
    return texture2D(uGlyphMask, safeUv(uv)).a;
  }

  float geometryAlpha(vec2 uv) {
    return texture2D(tDiffuse, safeUv(uv)).a;
  }

  void trackMask(
    vec2 offset,
    inout float sampledAlpha,
    inout vec2 winningOffset
  ) {
    float alpha = glyphAlpha(vUv + offset * uTexelSize);
    if (alpha > sampledAlpha) {
      sampledAlpha = alpha;
      winningOffset = offset;
    }
  }

  void main() {
    vec4 source = texture2D(tDiffuse, vUv);
    float centerAlpha = glyphAlpha(vUv);
    float sampledAlpha = centerAlpha;
    vec2 winningOffset = vec2(0.0);
    float halfRadius = uContourRadiusPx * 0.5;
    float fullRadius = uContourRadiusPx;

    trackMask(vec2(1.0, 0.0) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.70710678, 0.70710678) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.0, 1.0) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.70710678, 0.70710678) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-1.0, 0.0) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.70710678, -0.70710678) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.0, -1.0) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.70710678, -0.70710678) * halfRadius, sampledAlpha, winningOffset);

    trackMask(vec2(1.0, 0.0) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.92387953, 0.38268343) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.70710678, 0.70710678) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.38268343, 0.92387953) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.0, 1.0) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.38268343, 0.92387953) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.70710678, 0.70710678) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.92387953, 0.38268343) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-1.0, 0.0) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.92387953, -0.38268343) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.70710678, -0.70710678) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.38268343, -0.92387953) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.0, -1.0) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.38268343, -0.92387953) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.70710678, -0.70710678) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.92387953, -0.38268343) * fullRadius, sampledAlpha, winningOffset);

    float glyphCoreCoverage = smoothstep(MASK_EPSILON, 0.26, centerAlpha);
    float dilatedCoverage = smoothstep(MASK_EPSILON, 0.26, sampledAlpha);
    float contour = dilatedCoverage * (1.0 - glyphCoreCoverage);
    float support = step(MASK_EPSILON, contour);

    if (uDebugMode > 1.5 && uDebugMode < 2.5) {
      gl_FragColor = vec4(vec3(centerAlpha), centerAlpha);
      return;
    }
    if (uDebugMode > 2.5) {
      gl_FragColor = vec4(vec3(support), support);
      return;
    }
    if (uDebugMode > 0.5 || support < 0.5 || source.a <= MASK_EPSILON) {
      gl_FragColor = source;
      return;
    }

    vec2 normal = normalize(winningOffset + vec2(0.0001));
    float direction = uDirection == 0.0 ? 1.0 : uDirection;
    vec2 tangent = vec2(-normal.y, normal.x) * direction;
    vec2 shift = uTexelSize * uChannelShiftPx;
    float cyanAlpha = geometryAlpha(vUv + normal * shift);
    float magentaAlpha = geometryAlpha(vUv + tangent * shift);
    float yellowAlpha = geometryAlpha(vUv - normal * shift);

    vec3 cyanLayer = vec3(0.0, 0.78, 0.86) * cyanAlpha;
    vec3 magentaLayer = vec3(0.94, 0.0, 0.58) * magentaAlpha;
    vec3 yellowLayer = vec3(1.0, 0.78, 0.0) * yellowAlpha;
    vec3 spectral = 1.0
      - (1.0 - cyanLayer)
      * (1.0 - magentaLayer)
      * (1.0 - yellowLayer);
    vec3 chroma = spectral - vec3(dot(spectral, LUMA));
    float magnitude = max(abs(chroma.r), max(abs(chroma.g), abs(chroma.b)));
    vec3 chromaDirection = chroma / max(magnitude, 0.0001);

    vec3 sourceStraight = clamp(source.rgb / source.a, 0.0, 1.0);
    vec3 positiveRoom = (1.0 - sourceStraight) / max(chromaDirection, vec3(0.0001));
    vec3 negativeRoom = sourceStraight / max(-chromaDirection, vec3(0.0001));
    vec3 channelLimits = mix(
      negativeRoom,
      positiveRoom,
      step(vec3(0.0), chromaDirection)
    );
    float chromaScale = max(
      0.0,
      min(
        uStrength * contour,
        min(channelLimits.r, min(channelLimits.g, channelLimits.b))
      )
    );
    vec3 outputStraight = clamp(
      sourceStraight + chromaDirection * chromaScale,
      0.0,
      1.0
    );
    gl_FragColor = vec4(outputStraight * source.a, source.a);
  }
`;

export class GlyphContourPass extends ShaderPass {
  private readonly glyphUniforms: GlyphContourUniforms;
  private readonly savedClearColor = new Color();
  private readonly savedViewport = new Vector4();
  private readonly savedScissor = new Vector4();
  private mode: TrailMode = { kind: "direct" };
  private maskTarget: WebGLRenderTarget | null = null;
  private targetWidth = 1;
  private targetHeight = 1;
  private allocationCount = 0;
  private resizeCount = 0;
  private maskRenderCount = 0;
  private disposed = false;

  constructor(private readonly renderer: WebGLRenderer) {
    const uniforms = {
      tDiffuse: new Uniform<Texture | null>(null),
      uGlyphMask: new Uniform<Texture | null>(null),
      uTexelSize: new Uniform(new Vector2(1, 1)),
      uContourRadiusPx: new Uniform(CONTOUR_RADIUS_CSS_PX),
      uChannelShiftPx: new Uniform(CHANNEL_SHIFT_CSS_PX),
      uStrength: new Uniform(DARK_BASE_STRENGTH),
      uDirection: new Uniform(1),
      uDebugMode: new Uniform(DEBUG_MODE_VALUES.composite),
    } satisfies GlyphContourUniforms;
    super(new ShaderMaterial({
      name: "GlyphContourPass",
      uniforms,
      vertexShader,
      fragmentShader,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }));
    this.glyphUniforms = uniforms;
    this.enabled = false;
  }

  setMode(mode: TrailMode): void {
    if (this.disposed || this.mode.kind === mode.kind) return;
    this.mode = mode;
    this.enabled = mode.kind === "interactive";
    if (!this.enabled) this.releaseResources();
  }

  resize(width: number, height: number, pixelRatio: number): void {
    if (this.disposed) return;
    const nextPixelRatio = Math.max(0.25, pixelRatio);
    const nextWidth = Math.max(1, Math.round(width * nextPixelRatio));
    const nextHeight = Math.max(1, Math.round(height * nextPixelRatio));
    const changed = nextWidth !== this.targetWidth || nextHeight !== this.targetHeight;
    this.targetWidth = nextWidth;
    this.targetHeight = nextHeight;
    this.glyphUniforms.uTexelSize.value.set(1 / nextWidth, 1 / nextHeight);
    this.glyphUniforms.uContourRadiusPx.value = CONTOUR_RADIUS_CSS_PX * nextPixelRatio;
    this.glyphUniforms.uChannelShiftPx.value = CHANNEL_SHIFT_CSS_PX * nextPixelRatio;
    if (!changed || this.maskTarget === null) return;
    this.maskTarget.setSize(nextWidth, nextHeight);
    this.resizeCount += 1;
  }

  setState({ tone, energy, direction }: GlyphContourState): void {
    const darkStrength = DARK_BASE_STRENGTH + clamp(energy) * DARK_SCROLL_BOOST;
    const toneStrength = 1 + (PAPER_STRENGTH_FACTOR - 1) * clamp(tone);
    this.glyphUniforms.uStrength.value = darkStrength * toneStrength;
    this.glyphUniforms.uDirection.value = Math.sign(direction);
  }

  renderMask(scene: Scene, camera: Camera): void {
    const target = this.ensureResources();
    if (target === null) return;

    const previousTarget = this.renderer.getRenderTarget();
    const previousAutoClear = this.renderer.autoClear;
    this.renderer.getClearColor(this.savedClearColor);
    const previousClearAlpha = this.renderer.getClearAlpha();
    this.renderer.getViewport(this.savedViewport);
    this.renderer.getScissor(this.savedScissor);
    const previousScissorTest = this.renderer.getScissorTest();

    try {
      this.renderer.autoClear = false;
      this.renderer.setRenderTarget(target);
      this.renderer.setViewport(0, 0, this.targetWidth, this.targetHeight);
      this.renderer.setScissorTest(false);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear(true, false, false);
      this.renderer.render(scene, camera);
      this.maskRenderCount += 1;
    } finally {
      this.renderer.setRenderTarget(previousTarget);
      this.renderer.setClearColor(this.savedClearColor, previousClearAlpha);
      this.renderer.setViewport(this.savedViewport);
      this.renderer.setScissor(this.savedScissor);
      this.renderer.setScissorTest(previousScissorTest);
      this.renderer.autoClear = previousAutoClear;
    }
  }

  warmup(scene: Scene, camera: Camera): void {
    if (!this.enabled) return;
    this.renderMask(scene, camera);
  }

  setDebugMode(mode: GlyphContourDebugMode): void {
    this.glyphUniforms.uDebugMode.value = DEBUG_MODE_VALUES[mode];
  }

  getDiagnostics(): GlyphContourDiagnostics {
    return {
      enabled: this.enabled,
      resourcesAllocated: this.maskTarget !== null,
      targetWidth: this.maskTarget?.width ?? 0,
      targetHeight: this.maskTarget?.height ?? 0,
      allocationCount: this.allocationCount,
      resizeCount: this.resizeCount,
      maskRenderCount: this.maskRenderCount,
      targetId: this.maskTarget === null ? 0 : this.allocationCount,
      strength: this.glyphUniforms.uStrength.value,
    };
  }

  readMaskDiagnostics(): GlyphMaskDiagnostics {
    const target = this.maskTarget;
    if (target === null) return { maximumAlpha: 0, coveredPixels: 0 };
    const pixels = new Uint8Array(target.width * target.height * 4);
    this.renderer.readRenderTargetPixels(
      target,
      0,
      0,
      target.width,
      target.height,
      pixels,
    );
    let maximumAlpha = 0;
    let coveredPixels = 0;
    for (let offset = 3; offset < pixels.length; offset += 4) {
      const alpha = pixels[offset];
      maximumAlpha = Math.max(maximumAlpha, alpha);
      if (alpha > 0) coveredPixels += 1;
    }
    return { maximumAlpha, coveredPixels };
  }

  override dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.releaseResources();
    super.dispose();
  }

  private ensureResources(): WebGLRenderTarget | null {
    if (this.disposed || !this.enabled) return null;
    if (this.maskTarget !== null) return this.maskTarget;

    const target = new WebGLRenderTarget(this.targetWidth, this.targetHeight, {
      type: UnsignedByteType,
      format: RGBAFormat,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: false,
      stencilBuffer: false,
      samples: 0,
    });
    target.texture.name = "GlyphContour.mask";
    target.texture.colorSpace = NoColorSpace;
    target.texture.generateMipmaps = false;
    this.maskTarget = target;
    this.glyphUniforms.uGlyphMask.value = target.texture;
    this.allocationCount += 1;
    return target;
  }

  private releaseResources(): void {
    this.maskTarget?.dispose();
    this.maskTarget = null;
    this.glyphUniforms.uGlyphMask.value = null;
  }
}
