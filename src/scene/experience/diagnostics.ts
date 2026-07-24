import { Color, Vector4, type PerspectiveCamera, type Scene, type WebGLRenderer } from "three";
import type { PortfolioDiagnostics } from "../../shared/portfolio-diagnostics";
import { installSceneDiagnostics } from "../diagnostics";
import type { ThreadOrganism } from "../thread/organism";
import type { GlyphContourPass } from "../trail/contour-pass";
import type { PixelTrailPass } from "../trail/pixel-pass";

type ExperienceDiagnosticsOptions = {
  readonly renderer: WebGLRenderer;
  readonly glyphContour: GlyphContourPass;
  readonly pixelTrail: PixelTrailPass;
  readonly copyScene: Scene;
  readonly camera: PerspectiveCamera;
  readonly organism: ThreadOrganism;
  readonly freezeAtViewport: () => void;
  readonly stopIntro: () => void;
  readonly resetPointer: () => void;
  readonly requestFrame: () => void;
  readonly readScroll: () => Readonly<{ target: number; position: number }>;
  readonly readStatePosition: () => number;
};

export class ExperienceDiagnostics {
  frozen = false;
  toneOverride: 0 | 1 | null = null;
  private uninstall: (() => void) | null = null;

  constructor(private readonly options: ExperienceDiagnosticsOptions) {}

  install(enabled: boolean): void {
    if (!enabled) return;
    const diagnostics: PortfolioDiagnostics = {
      freezeMotion: (value) => {
        this.frozen = value;
        if (value) {
          this.options.stopIntro();
          this.options.resetPointer();
          this.options.freezeAtViewport();
        }
        this.options.requestFrame();
      },
      setThemePreview: (tone) => {
        this.toneOverride = tone === null ? null : tone === "dark" ? 0 : 1;
        this.options.requestFrame();
      },
      setGlyphContourDebugMode: (mode) => {
        this.options.glyphContour.setDebugMode(mode);
        this.options.requestFrame();
      },
      getGlyphContourDiagnostics: () => this.options.glyphContour.getDiagnostics(),
      readGlyphMaskDiagnostics: () => this.options.glyphContour.readMaskDiagnostics(),
      getPixelTrailDiagnostics: () => this.options.pixelTrail.getDiagnostics(),
      getRendererTextureCount: () => this.options.renderer.info.memory.textures,
      probeGlyphRendererStateRestoration: () => this.probeRendererStateRestoration(),
      requestFrame: this.options.requestFrame,
      readScrollSmoothing: this.options.readScroll,
      readOrganismPose: () => ({
        statePosition: this.options.readStatePosition(),
        x: this.options.organism.root.position.x,
        y: this.options.organism.root.position.y,
        scale: this.options.organism.root.scale.x,
        cameraZ: this.options.camera.position.z,
        cameraFov: this.options.camera.fov,
      }),
    };
    this.uninstall = installSceneDiagnostics({ target: window, enabled, diagnostics });
  }

  dispose(): void {
    this.uninstall?.();
    this.uninstall = null;
  }

  private probeRendererStateRestoration(): boolean {
    const renderer = this.options.renderer;
    const originalTarget = renderer.getRenderTarget();
    const originalAutoClear = renderer.autoClear;
    const originalClearColor = renderer.getClearColor(new Color());
    const originalClearAlpha = renderer.getClearAlpha();
    const originalViewport = renderer.getViewport(new Vector4());
    const originalScissor = renderer.getScissor(new Vector4());
    const originalScissorTest = renderer.getScissorTest();
    const expectedClearColor = new Color(0x123456);
    const expectedViewport = new Vector4(3, 5, 101, 103);
    const expectedScissor = new Vector4(7, 11, 83, 89);

    try {
      renderer.setRenderTarget(null);
      renderer.autoClear = false;
      renderer.setClearColor(expectedClearColor, 0.37);
      renderer.setViewport(expectedViewport);
      renderer.setScissor(expectedScissor);
      renderer.setScissorTest(true);
      this.options.glyphContour.renderMask(this.options.copyScene, this.options.camera);
      return renderer.getRenderTarget() === null
        && renderer.autoClear === false
        && renderer.getClearColor(new Color()).equals(expectedClearColor)
        && renderer.getClearAlpha() === 0.37
        && renderer.getViewport(new Vector4()).equals(expectedViewport)
        && renderer.getScissor(new Vector4()).equals(expectedScissor)
        && renderer.getScissorTest();
    } finally {
      renderer.setRenderTarget(originalTarget);
      renderer.setClearColor(originalClearColor, originalClearAlpha);
      renderer.setViewport(originalViewport);
      renderer.setScissor(originalScissor);
      renderer.setScissorTest(originalScissorTest);
      renderer.autoClear = originalAutoClear;
    }
  }
}
