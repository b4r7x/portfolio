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

export type PixelTrailDiagnostics = {
  readonly energy: number;
  readonly pointerEnabled: boolean;
  readonly simulationReady: boolean;
  readonly displacementPassEnabled: boolean;
};

export type PortfolioDiagnostics = {
  freezeMotion(value: boolean): void;
  setThemePreview(tone: "dark" | "paper" | null): void;
  setGlyphContourDebugMode(mode: GlyphContourDebugMode): void;
  getGlyphContourDiagnostics(): GlyphContourDiagnostics;
  readGlyphMaskDiagnostics(): GlyphMaskDiagnostics;
  getPixelTrailDiagnostics(): PixelTrailDiagnostics;
  getRendererTextureCount(): number;
  probeGlyphRendererStateRestoration(): boolean;
  requestFrame(): void;
  readScrollSmoothing(): Readonly<{ target: number; position: number }>;
  readOrganismPose(): Readonly<{
    statePosition: number;
    x: number;
    y: number;
    scale: number;
    cameraZ: number;
    cameraFov: number;
  }>;
};

export type CaseTransitionDiagnostics = {
  progress(): number;
  flipLandingError(): number;
  drainCoverageAt(x: number, y: number): number;
  drainAlphaAt(x: number, y: number): number;
  timeline(): gsap.core.Timeline | null;
};

export type CaseHandoffDiagnostics = {
  state(): "idle" | "armed" | "committed" | "sprung";
  transitions(): readonly string[];
};

declare global {
  interface Window {
    __portfolioDiagnostics?: PortfolioDiagnostics;
    __caseTransition?: CaseTransitionDiagnostics;
    __caseHandoff?: CaseHandoffDiagnostics;
  }
}
