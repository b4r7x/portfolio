import type { PortfolioProject } from "../../shared/projects";

// The resolve direction a paper edge dissolves toward. The DOM carries the
// orientation as a dataset string; this closed union is the parsed form.
export type PaperEdgeDirection = "down" | "up";

type CasePaperEdge = {
  readonly canvas: HTMLCanvasElement;
  readonly direction: PaperEdgeDirection;
};

// Parse a `data-case-paper-edge` value at the shell boundary. Unknown values
// resolve to null rather than silently selecting the opposite direction.
export function parsePaperEdgeDirection(orientation: string | undefined): PaperEdgeDirection | null {
  if (orientation === "top") return "down";
  if (orientation === "bottom") return "up";
  return null;
}

export type CaseEnhancementTargets = {
  readonly view: HTMLElement;
  readonly ambientCanvas: HTMLCanvasElement;
  readonly drainCanvas: HTMLCanvasElement;
  readonly paperEdges: readonly CasePaperEdge[];
  readonly mediaRoot: HTMLElement;
  readonly mediaCaption: HTMLElement;
  readonly title: HTMLHeadingElement;
  readonly finePointer: MediaQueryList;
};

export type CaseEnhancementViewport = {
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly exclusion: DOMRectReadOnly | null;
};

export type CaseEnhancementOpenContext = {
  readonly project: PortfolioProject;
  readonly origin: Readonly<{ x: number; y: number }> | null;
  readonly darkOrigin: boolean;
  readonly titlePath: Readonly<{
    readonly from: Readonly<{ x: number; y: number }>;
    readonly to: Readonly<{ x: number; y: number }>;
  }>;
  readonly viewport: CaseEnhancementViewport;
  readonly scrollTop: number;
};

type CaseEnhancementDiagnostics = {
  readonly progress: number;
  coverageAt(x: number, y: number): number;
  alphaAt(x: number, y: number): number;
};

export type CaseEnhancement = {
  open(context: CaseEnhancementOpenContext): void;
  resize(viewport: CaseEnhancementViewport): void;
  setScrollTop(scrollTop: number): void;
  setTransitionProgress(progress: number): void;
  inspect(): CaseEnhancementDiagnostics;
  close(): void;
  setReduced(value: boolean): void;
  dispose(): void;
};

const CASE_ENHANCEMENT_METHODS = [
  "open",
  "resize",
  "setScrollTop",
  "setTransitionProgress",
  "inspect",
  "close",
  "setReduced",
  "dispose",
] as const satisfies readonly (keyof CaseEnhancement)[];

export function isCaseEnhancement(value: unknown): value is CaseEnhancement {
  return typeof value === "object"
    && value !== null
    && CASE_ENHANCEMENT_METHODS.every((method) => typeof Reflect.get(value, method) === "function");
}
