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
import type { TrailMode } from "./mode";
import type {
  GlyphContourDebugMode,
  GlyphContourDiagnostics,
  GlyphMaskDiagnostics,
} from "../../shared/portfolio-diagnostics";
import {
  CHANNEL_SHIFT_CSS_PX,
  CONTOUR_RADIUS_CSS_PX,
  DARK_BASE_STRENGTH,
  DARK_SCROLL_BOOST,
  DEBUG_MODE_VALUES,
  PAPER_STRENGTH_FACTOR,
  fragmentShader,
  vertexShader,
} from "./contour-material";
import { clamp } from "../scalar-math";

export type GlyphContourState = {
  readonly tone: number;
  readonly energy: number;
  readonly direction: number;
};

type GlyphContourUniforms = {
  readonly tDiffuse: Uniform<Texture | null>;
  readonly uGlyphMask: Uniform<Texture | null>;
  readonly uTexelSize: Uniform<Vector2>;
  readonly uContourRadiusPx: Uniform<number>;
  readonly uChannelShiftPx: Uniform<number>;
  readonly uStrength: Uniform<number>;
  readonly uTone: Uniform<number>;
  readonly uEnergy: Uniform<number>;
  readonly uDirection: Uniform<number>;
  readonly uDebugMode: Uniform<number>;
};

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
      uTone: new Uniform(0),
      uEnergy: new Uniform(0),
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
    this.glyphUniforms.uTone.value = clamp(tone);
    this.glyphUniforms.uEnergy.value = clamp(energy);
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
