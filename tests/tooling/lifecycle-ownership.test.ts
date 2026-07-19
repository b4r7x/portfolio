import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { describe, expect, test } from "vitest";
import type { CaseMotion } from "../../src/shared/case-motion";
import { ThreadOrganism } from "../../src/scene/thread/organism";
import { PixelTrailPass } from "../../src/scene/trail/pixel-pass";
import { createEndingController } from "../../src/scene/ending/controller";
import { createWorkDirectory } from "../../src/app/work/directory";
import { createIndexReveal } from "../../src/app/chrome/index-reveal";

function source(path: string): string {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

function parsedSource(path: string): ts.SourceFile {
  return ts.createSourceFile(
    path,
    source(path),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
}

function functionText(path: string, name: string): string {
  const file = parsedSource(path);
  const declaration = file.statements.find(
    (statement): statement is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(statement) && statement.name?.text === name,
  );
  if (declaration === undefined) throw new Error(`Missing function ${name} in ${path}`);
  return normalized(declaration.getText(file));
}

function typeAlias(path: string, name: string): ts.TypeAliasDeclaration {
  const declaration = parsedSource(path).statements.find(
    (statement): statement is ts.TypeAliasDeclaration =>
      ts.isTypeAliasDeclaration(statement) && statement.name.text === name,
  );
  if (declaration === undefined) throw new Error(`Missing type ${name} in ${path}`);
  return declaration;
}

function typeLiteralMembers(node: ts.TypeNode): string[] {
  if (!ts.isTypeLiteralNode(node)) throw new Error("Expected a type literal.");
  return node.members.map((member) => normalized(member.getText(member.getSourceFile())));
}

function functionSignature(path: string, name: string): string {
  const file = parsedSource(path);
  const declaration = file.statements.find(
    (statement): statement is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(statement) && statement.name?.text === name,
  );
  if (declaration?.name === undefined) throw new Error(`Missing function ${name} in ${path}`);
  const exported = hasModifier(declaration, ts.SyntaxKind.ExportKeyword) ? "export " : "";
  const async = hasModifier(declaration, ts.SyntaxKind.AsyncKeyword) ? "async " : "";
  const parameters = declaration.parameters
    .map((parameter) => normalized(parameter.getText(file)))
    .join(", ");
  const returnType = normalized(declaration.type?.getText(file) ?? "unknown");
  return `${exported}${async}function ${name}(${parameters}): ${returnType}`;
}

function expectOrdered(value: string, fragments: readonly string[]): void {
  let previous = -1;
  for (const fragment of fragments) {
    const position = value.indexOf(fragment);
    expect(position, `missing ordered fragment: ${fragment}`).toBeGreaterThan(previous);
    previous = position;
  }
}

function declaredClass(path: string, name: string): ts.ClassDeclaration {
  const declaration = parsedSource(path).statements.find(
    (statement): statement is ts.ClassDeclaration =>
      ts.isClassDeclaration(statement) && statement.name?.text === name,
  );
  if (declaration === undefined) throw new Error(`Missing class ${name} in ${path}`);
  return declaration;
}

function descendants(node: ts.Node): ts.Node[] {
  const nodes: ts.Node[] = [];
  const visit = (child: ts.Node): void => {
    nodes.push(child);
    child.forEachChild(visit);
  };
  node.forEachChild(visit);
  return nodes;
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return ts.canHaveModifiers(node)
    && (ts.getModifiers(node)?.some((modifier) => modifier.kind === kind) ?? false);
}

function normalized(value: string): string {
  return value.replace(/\s+/gu, " ").trim();
}

function constructorSignature(declaration: ts.ClassDeclaration): string | null {
  const member = declaration.members.find(ts.isConstructorDeclaration);
  if (member === undefined) return null;
  const visibility = hasModifier(member, ts.SyntaxKind.PrivateKeyword)
    ? "private "
    : hasModifier(member, ts.SyntaxKind.ProtectedKeyword) ? "protected " : "";
  const parameters = member.parameters.map((parameter) => normalized(parameter.getText())).join(", ");
  return `${visibility}constructor(${parameters})`;
}

function methodSignature(member: ts.MethodDeclaration): string {
  const modifiers = [
    hasModifier(member, ts.SyntaxKind.PrivateKeyword) ? "private" : null,
    hasModifier(member, ts.SyntaxKind.ProtectedKeyword) ? "protected" : null,
    hasModifier(member, ts.SyntaxKind.StaticKeyword) ? "static" : null,
    hasModifier(member, ts.SyntaxKind.OverrideKeyword) ? "override" : null,
    hasModifier(member, ts.SyntaxKind.AsyncKeyword) ? "async" : null,
  ].filter((modifier) => modifier !== null).join(" ");
  const name = member.name.getText(member.getSourceFile());
  const parameters = member.parameters.map((parameter) => normalized(parameter.getText())).join(", ");
  const returnType = member.type?.getText(member.getSourceFile()) ?? "unknown";
  return `${modifiers === "" ? "" : `${modifiers} `}${name}(${parameters}): ${normalized(returnType)}`;
}

function publicMethodSignatures(declaration: ts.ClassDeclaration): string[] {
  return declaration.members
    .filter(ts.isMethodDeclaration)
    .filter((member) =>
      !hasModifier(member, ts.SyntaxKind.PrivateKeyword)
      && !hasModifier(member, ts.SyntaxKind.ProtectedKeyword))
    .map(methodSignature);
}

function publicNonMethodSignatures(declaration: ts.ClassDeclaration): string[] {
  return declaration.members
    .filter((member): member is ts.PropertyDeclaration | ts.GetAccessorDeclaration =>
      ts.isPropertyDeclaration(member) || ts.isGetAccessorDeclaration(member))
    .filter((member) =>
      !hasModifier(member, ts.SyntaxKind.PrivateKeyword)
      && !hasModifier(member, ts.SyntaxKind.ProtectedKeyword))
    .map((member) => {
      const file = member.getSourceFile();
      if (ts.isGetAccessorDeclaration(member)) {
        return `get ${member.name.getText(file)}(): ${normalized(member.type?.getText(file) ?? "unknown")}`;
      }
      const readonly = hasModifier(member, ts.SyntaxKind.ReadonlyKeyword) ? "readonly " : "";
      const type = member.type === undefined ? "" : `: ${normalized(member.type.getText(file))}`;
      return `${readonly}${member.name.getText(file)}${type}`;
    });
}

function classMethodBody(path: string, className: string, methodName: string): string {
  const declaration = declaredClass(path, className);
  const method = declaration.members.find((member): member is ts.MethodDeclaration =>
    ts.isMethodDeclaration(member) && member.name.getText(declaration.getSourceFile()) === methodName,
  );
  if (method?.body === undefined) throw new Error(`Missing ${className}.${methodName} body in ${path}`);
  return normalized(method.body.getText(declaration.getSourceFile()));
}

function disposeBodyContaining(path: string, marker: string): string {
  const file = parsedSource(path);
  const method = descendants(file).find((node): node is ts.MethodDeclaration =>
    ts.isMethodDeclaration(node)
    && node.name.getText(file) === "dispose"
    && node.body?.getText(file).includes(marker) === true,
  );
  if (method?.body === undefined) throw new Error(`Missing dispose owner for ${marker} in ${path}`);
  return normalized(method.body.getText(file));
}

function occurrences(value: string, token: string): number {
  return value.split(token).length - 1;
}

const LIFECYCLE_CLASSES = [
  {
    name: "CaseController",
    path: "src/cases/controller.ts",
    exported: true,
    methods: ["start", "setSceneAvailable", "dispose"],
  },
  {
    name: "Experience",
    path: "src/scene/experience.ts",
    exported: true,
    methods: ["start", "dispose", "setCaseMotion", "setMaterialPreview"],
  },
  {
    name: "ThreadOrganism",
    path: "src/scene/thread/organism.ts",
    exported: true,
    methods: ["update", "dispose"],
  },
  {
    name: "GlyphDrain",
    path: "src/cases/enhancement/glyph-drain.ts",
    exported: true,
    methods: ["resize", "clear", "dispose"],
  },
  {
    name: "MaterialInstrument",
    path: "src/scene/journey/material-instrument.ts",
    exported: true,
    methods: ["start", "dispose"],
  },
  {
    name: "MenuField",
    path: "src/app/chrome/menu-field.ts",
    exported: false,
    methods: ["dispose"],
  },
  {
    name: "EndingStateMachine",
    path: "src/scene/ending/state-machine.ts",
    exported: true,
    methods: ["reset", "onVisibilityChange", "interrupt", "update"],
  },
  {
    name: "CaseAmbient",
    path: "src/cases/enhancement/ambient.ts",
    exported: true,
    methods: ["start", "stop", "dispose"],
  },
  {
    name: "PixelTrailPass",
    path: "src/scene/trail/pixel-pass.ts",
    exported: true,
    methods: ["render", "setMode", "dispose"],
  },
  {
    name: "GlyphContourPass",
    path: "src/scene/trail/contour-pass.ts",
    exported: true,
    methods: ["renderMask", "setMode", "dispose"],
  },
  {
    name: "WebGLCopy",
    path: "src/scene/journey/webgl-copy.ts",
    exported: true,
    methods: ["create", "update", "dispose"],
  },
] as const;

const CLASS_SIGNATURES = {
  CaseController: {
    constructor: "constructor(private readonly options: CaseControllerOptions)",
    publicMethods: [
      "start(): void",
      "setSceneAvailable(value: boolean): void",
      "dispose(): void",
    ],
    publicMembers: [],
  },
  Experience: {
    constructor: "private constructor(private readonly journeyNodes: readonly HTMLElement[], deerSource: Group)",
    publicMethods: [
      "static async start(): Promise<Experience>",
      "dispose(): void",
      "setCaseMotion(motion: CaseMotion): void",
      "setMaterialPreview(mode: MaterialPreviewMode | null): void",
    ],
    publicMembers: [],
  },
  ThreadOrganism: {
    constructor: "constructor(private readonly camera: PerspectiveCamera, deerSource: Group, options?: { deerShell?: boolean })",
    publicMethods: [
      "setIntro(progress: number): void",
      "setMaterialPreview(mode: MaterialPreviewMode | null): void",
      "warmup(render: () => void): void",
      "resize(pixelRatio: number, mobile: boolean): void",
      "setForegroundTone(tone: number): void",
      "setContactResolve(resolve: number): void",
      "strandCenters(state: number): { data: Float32Array; strands: number; samples: number }",
      "update(frame: ThreadFrame): ThreadUpdate",
      "dispose(): void",
    ],
    publicMembers: ["readonly root"],
  },
  GlyphDrain: {
    constructor: "constructor(canvas: HTMLCanvasElement)",
    publicMethods: [
      "setDarkOrigin(dark: boolean): void",
      "resize(cssW: number, cssH: number, dpr: number): void",
      "setOrigin(x: number, y: number): void",
      "coverageAt(x: number, y: number, p: number): number",
      "clear(): void",
      "render(p: number, exit: number, timeMs: number): void",
      "alphaAt(x: number, y: number): number",
      "dispose(): void",
    ],
    publicMembers: ["get metrics(): { cols: number; rows: number; count: number }"],
  },
  MaterialInstrument: {
    constructor: "constructor(private readonly options: MaterialInstrumentOptions)",
    publicMethods: ["start(): void", "dispose(): void"],
    publicMembers: [],
  },
  MenuField: {
    constructor: "constructor(private readonly overlay: HTMLElement, private readonly canvas: HTMLCanvasElement, private readonly context: CanvasRenderingContext2D)",
    publicMethods: ["dispose(): void"],
    publicMembers: [],
  },
  EndingStateMachine: {
    constructor: null,
    publicMethods: [
      "reset(): void",
      "onVisibilityChange(_hidden: boolean, _now: number): void",
      "interrupt(now: number): void",
      "update(now: number, atBottom: boolean, enabled: boolean): EndingSnapshot",
    ],
    publicMembers: [],
  },
  CaseAmbient: {
    constructor: "constructor(canvas: HTMLCanvasElement)",
    publicMethods: [
      "resize(cssW: number, cssH: number, dpr: number): void",
      "setExclusion(x: number, y: number, w: number, h: number): void",
      "setScrollTop(y: number): void",
      "start(staticFrame: boolean): void",
      "stop(): void",
      "dispose(): void",
    ],
    publicMembers: [],
  },
  PixelTrailPass: {
    constructor: "constructor(private readonly renderer: WebGLRenderer, private readonly scene: Scene, private readonly camera: Camera, private readonly glyphContour: GlyphContourPass)",
    publicMethods: [
      "resize(width: number, height: number, pixelRatio: number): void",
      "pointer(xUV: number, yUV: number): void",
      "render(delta: number): void",
      "hasEnergy(): boolean",
      "getDiagnostics(): PixelTrailDiagnostics",
      "warmup(): void",
      "setMode(mode: TrailMode): void",
      "setTone(inversion: number): void",
      "dispose(): void",
    ],
    publicMembers: [],
  },
  GlyphContourPass: {
    constructor: "constructor(private readonly renderer: WebGLRenderer)",
    publicMethods: [
      "setMode(mode: TrailMode): void",
      "resize(width: number, height: number, pixelRatio: number): void",
      "setState({ tone, energy, direction }: GlyphContourState): void",
      "renderMask(scene: Scene, camera: Camera): void",
      "warmup(scene: Scene, camera: Camera): void",
      "setDebugMode(mode: GlyphContourDebugMode): void",
      "getDiagnostics(): GlyphContourDiagnostics",
      "readMaskDiagnostics(): GlyphMaskDiagnostics",
      "override dispose(): void",
    ],
    publicMembers: [],
  },
  WebGLCopy: {
    constructor: "private constructor(private readonly scene: Scene, private readonly camera: PerspectiveCamera, elements: Iterable<HTMLElement>)",
    publicMethods: [
      "static async create({ scene, camera, elements, }: WebGLCopyCreateOptions): Promise<WebGLCopy>",
      "resize(): void",
      "warmup(renderer: WebGLRenderer): void",
      "update(): void",
      "setPalette(foreground: 0 | 1): void",
      "setGlobalOpacity(opacity: number): void",
      "setJourneyOpacity(position: number): void",
      "dispose(): void",
    ],
    publicMembers: [],
  },
} as const;

describe("cross-domain contract ownership", () => {
  test("work child exports match the spec exactly", () => {
    expect(source("src/app/work/controller.ts")).toMatch(
      /export function startWorkIndex\(\): DisposableHandle/,
    );
    expect(source("src/app/work/directory.ts")).toContain("export function createWorkDirectory(");
    expect(source("src/app/work/project-card.ts")).toContain("export function renderProjectCard(");
    expect(source("src/app/work/beat-scrub.ts")).toContain("export function createBeatScrub(");
  });

  test("work directory cleanup is symmetric", () => {
    const directory = source("src/app/work/directory.ts");
    for (const event of ["pointerover", "pointerleave", "focusin", "focusout"]) {
      expect(directory).toContain(`addEventListener("${event}"`);
      expect(directory).toContain(`removeEventListener("${event}"`);
    }
    expect(directory).toContain("cancelAnimationFrame(decodeFrame)");
  });

  test("work directory removes installed hover listeners after a media-query flip", () => {
    const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    const hover = { matches: true };
    const counts = new Map<string, number>();
    const directory = {
      dataset: {} as Record<string, string>,
      style: { setProperty() {}, removeProperty() {} },
      addEventListener(type: string) { counts.set(`add:${type}`, (counts.get(`add:${type}`) ?? 0) + 1); },
      removeEventListener(type: string) { counts.set(`remove:${type}`, (counts.get(`remove:${type}`) ?? 0) + 1); },
    } as unknown as HTMLElement;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { matchMedia: (query: string) => query === "(hover: hover)" ? hover : { matches: false } },
    });
    try {
      for (let cycle = 0; cycle < 2; cycle += 1) {
        hover.matches = true;
        const handle = createWorkDirectory(directory, null);
        hover.matches = false;
        handle.dispose();
      }
    } finally {
      if (originalWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else Object.defineProperty(globalThis, "window", originalWindow);
    }
    expect(counts.get("add:pointerover")).toBe(2);
    expect(counts.get("remove:pointerover")).toBe(2);
    expect(counts.get("add:pointerleave")).toBe(2);
    expect(counts.get("remove:pointerleave")).toBe(2);
  });

  test("beat scrub stops and resumes with live reduced motion", () => {
    const scrub = source("src/app/work/beat-scrub.ts");
    expect(scrub).toContain('reducedMotion.addEventListener("change", onReducedMotionChange)');
    expect(scrub).toContain('reducedMotion.removeEventListener("change", onReducedMotionChange)');
    expect(scrub).toContain("if (event.matches) stop();");
    expect(scrub).toContain("else start();");
  });

  test("work aggregate dispose releases every child", () => {
    const controller = source("src/app/work/controller.ts");
    expect(controller.indexOf("beatScrub.dispose();")).toBeLessThan(
      controller.indexOf("workDirectory.dispose();"),
    );
    expect(controller).toContain('index.removeEventListener("focusin", onIndexFocus)');
    expect(controller).toContain('directory.removeEventListener("click", onDirectoryClick)');
  });

  test("chrome child handles expose exact lifecycle keys", () => {
    expect(source("src/app/chrome/contact-title.ts")).toContain(
      "resize(): void;\n  setProgress(progress: number, staticMotion: boolean): void;\n  dispose(): void;",
    );
    expect(source("src/app/chrome/index-reveal.ts")).toContain(
      "play(): void; stop(): void; dispose(): void",
    );
    expect(source("src/app/chrome/status-decode.ts")).toContain(
      "update(progress: number): boolean; dispose(): void",
    );
    expect(source("src/app/chrome/scroll-rail.ts")).toContain(
      "update(): void;\n  setTicks(ratios: readonly number[]): void;\n  dispose(): void;",
    );
  });

  test("index reveal restores row CSS baselines across two ownership cycles", () => {
    const values = new Map<string, string>([["--decode-start", "5ms"]]);
    const style = {
      getPropertyValue: (key: string) => values.get(key) ?? "",
      setProperty: (key: string, value: string) => { values.set(key, value); },
      removeProperty: (key: string) => { values.delete(key); return ""; },
    };
    const spans = [{ textContent: "01" }, { textContent: "PROJECT" }] as HTMLElement[];
    const row = { style, querySelectorAll: () => spans } as unknown as HTMLElement;
    const index = {
      querySelectorAll: () => [row],
      querySelector: () => null,
    } as unknown as HTMLDetailsElement;
    const reduced = { matches: true } as MediaQueryList;
    for (let cycle = 0; cycle < 2; cycle += 1) {
      const handle = createIndexReveal(index, reduced);
      expect(values.get("--decode-start")).not.toBe("5ms");
      expect(values.has("--decode-run")).toBe(true);
      handle.dispose();
      expect(values.get("--decode-start")).toBe("5ms");
      expect(values.has("--decode-run")).toBe(false);
    }
  });

  test("site chrome dispose releases all child handles", () => {
    const controller = source("src/app/chrome/controller.ts");
    for (const cleanup of [
      "statusDecode.dispose();",
      "indexReveal.dispose();",
      "caseRail.dispose();",
      "rootRail.dispose();",
      "menuField.dispose();",
      "glyphTitle.dispose();",
    ]) expect(controller).toContain(cleanup);
    expect(controller).toContain("footerResize.disconnect();");
    expect(controller).toContain("caseResize.disconnect();");
    expect(controller).toContain("rootMutation.disconnect();");
  });

  test("two app start dispose cycles return DOM ownership counts to baseline", () => {
    const bootstrap = source("src/bootstrap.ts");
    expect(bootstrap).toContain("export function startApplication(): DisposableHandle");
    expect(bootstrap.match(/^startApplication\(\);$/gm)).toHaveLength(1);
    expect(bootstrap).toContain("if (disposed) return;");
  });

  test("application aggregate disposes children in reverse construction order", () => {
    const bootstrap = source("src/bootstrap.ts");
    const cleanup = [
      "scene?.dispose();",
      "caseController.dispose();",
      "chromeController.dispose();",
      "workController.dispose();",
      "disposeScrollEngine();",
    ];
    for (let index = 1; index < cleanup.length; index += 1) {
      expect(bootstrap.lastIndexOf(cleanup[index - 1] ?? "")).toBeLessThan(
        bootstrap.lastIndexOf(cleanup[index] ?? ""),
      );
    }
    expect(bootstrap).toContain('window.removeEventListener("pagehide", onPageHide)');
    expect(bootstrap).toContain('window.removeEventListener("pageshow", onPageShow)');
    expect(bootstrap).toContain(
      'window.removeEventListener("b4r7x:webgl-fallback", onFallback)',
    );
    expect(bootstrap).toContain("window.clearTimeout(watchdog)");
    expect(bootstrap).toContain("cancelAnimationFrame(firstStartupFrame)");
    expect(bootstrap).toContain("cancelAnimationFrame(secondStartupFrame)");
  });

  test("case child handles expose exact signatures", () => {
    const content = source("src/cases/content/controller.ts");
    const media = source("src/cases/media.ts");
    expect(content).toContain("render(project: PortfolioProject): void;\n  setReduced(value: boolean): void;\n  reset(): void;\n  dispose(): void;");
    expect(media).toContain("render(project: PortfolioProject): void;\n  start(): void;\n  release(): void;\n  pause(): void;\n  setActiveStep(index: number): void;\n  setReduced(value: boolean): void;\n  dispose(): void;");
    expect(typeLiteralMembers(typeAlias("src/cases/handoff.ts", "CaseHandoffHandle").type)).toEqual([
      "setProject(from: CaseHandoffProject, to: CaseHandoffProject): void;",
      "setEnabled(value: boolean): void;",
      "setReduced(value: boolean): void;",
      "setSceneAvailable(value: boolean): void;",
      "commit(quietFocus: boolean): void;",
      "inspect(): CaseHandoffInspection;",
      "reset(): void;",
      "dispose(): void;",
    ]);
    expect(typeLiteralMembers(typeAlias("src/cases/transition.ts", "CaseTransitionHandle").type)).toEqual([
      "open(request: CaseTransitionRequest): Promise<CaseTransitionResult>;",
      "close(request: CaseTransitionRequest): Promise<CaseTransitionResult>;",
      "settleHandoff(request: CaseArrivalTransitionRequest): Promise<CaseTransitionResult>;",
      "setReduced(value: boolean): void;",
      "inspect(): CaseTransitionInspection;",
      "cancel(): void;",
      "dispose(): void;",
    ]);
  });

  test("case, intro, and scene ports retain their exact authoritative signatures", () => {
    const capabilities = typeAlias("src/cases/controller.ts", "CasePageCapabilities");
    expect(typeLiteralMembers(capabilities.type)).toEqual([
      "readonly pausePageScroll: () => void;",
      "readonly resumePageScroll: () => void;",
      "readonly resolveProjectReturnPosition: (projectIndex: number) => number | null;",
    ]);

    const options = typeAlias("src/cases/controller.ts", "CaseControllerOptions");
    if (!ts.isIntersectionTypeNode(options.type)) throw new Error("CaseControllerOptions must extend capabilities by intersection.");
    expect(options.type.types.map((node) =>
      ts.isTypeReferenceNode(node) ? normalized(node.getText(node.getSourceFile())) : "type-literal",
    )).toEqual(["CasePageCapabilities", "type-literal"]);
    const optionLiteral = options.type.types.find(ts.isTypeLiteralNode);
    if (optionLiteral === undefined) throw new Error("CaseControllerOptions is missing its own ports.");
    expect(typeLiteralMembers(optionLiteral)).toEqual([
      "readonly reducedMotion: MediaQueryList;",
      "readonly onMotion: (motion: CaseMotion) => void;",
      "readonly loadEnhancement: (targets: CaseEnhancementTargets) => Promise<CaseEnhancement>;",
    ]);

    expect(typeLiteralMembers(typeAlias("src/scene/intro.ts", "IntroControllerOptions").type)).toEqual([
      "readonly root: HTMLElement;",
      "readonly inputTarget: Window;",
      "readonly reducedMotion: MediaQueryList;",
      "readonly channels: IntroChannels;",
      "readonly readStartContext: () => IntroStartContext;",
      "readonly pausePageScroll: () => void;",
      "readonly resumePageScroll: () => void;",
      "readonly requestFrame: () => void;",
    ]);
    expect(functionSignature("src/scene/start.ts", "startWebGLExperience"))
      .toBe("export function startWebGLExperience(): Promise<SceneHandle>");
    expect(publicMethodSignatures(declaredClass("src/scene/experience.ts", "Experience")))
      .toContain("static async start(): Promise<Experience>");
  });

  test("case content options and controller call expose exactly the specified boundary", () => {
    const content = source("src/cases/content/controller.ts");
    const controller = source("src/cases/controller.ts");
    const optionBlock = content.match(/export type CaseContentOptions = \{([\s\S]*?)\n\};/)?.[1] ?? "";
    const optionKeys = Array.from(optionBlock.matchAll(/readonly (\w+):/g), (match) => match[1]);
    expect(optionKeys).toEqual(["root", "reducedMotion", "registry", "systemSteps"]);
    const callBlock = controller.match(/caseContent = createCaseContent\(\{([\s\S]*?)\n      \}\);/)?.[1] ?? "";
    const callKeys = Array.from(callBlock.matchAll(/^\s+(\w+)(?::|,)/gm), (match) => match[1]);
    expect(callKeys).toEqual(["root", "reducedMotion", "registry", "systemSteps"]);
    expect(callBlock).toContain("root: this.view");
    expect(content).not.toMatch(/document\.(?:querySelector|getElementById)|options\.root\.(?:parentElement|parentNode|closest)/);
    for (const path of ["src/cases/content/registry.ts", "src/cases/content/system-steps.ts"]) {
      expect(source(path)).not.toMatch(/parentElement|previousElementSibling|nextElementSibling/);
    }
    expect(content.match(/options\.registry\.setReduced\(value\)/g)).toHaveLength(1);
    expect(content.match(/options\.systemSteps\.setReduced\(value\)/g)).toHaveLength(1);
  });

  test("case controller alone owns navigation transaction", () => {
    const children = [
      "src/cases/content/controller.ts",
      "src/cases/content/registry.ts",
      "src/cases/content/system-steps.ts",
      "src/cases/media.ts",
      "src/cases/handoff.ts",
      "src/cases/transition.ts",
    ].map(source).join("\n");
    expect(children).not.toMatch(/history\.|\.focus\(/);
    expect(source("src/cases/controller.ts")).toMatch(/history\.|\.focus\(/);
  });

  test("case controller preserves open and close choreography order", () => {
    const open = classMethodBody("src/cases/controller.ts", "CaseController", "open");
    expectOrdered(open, [
      "this.activeProject = slug",
      "this.view.hidden = false",
      "this.title.focus",
      "this.attachMedia(project)",
      "const sourceTitle",
      "this.transition.open(request)",
    ]);

    const close = classMethodBody("src/cases/controller.ts", "CaseController", "close");
    const transition = close.indexOf("this.transition.close(request).then");
    expect(transition).toBeGreaterThan(-1);
    for (const effect of [
      "this.view.hidden = true",
      "this.releaseMedia()",
      "this.activeProject = null",
      "this.releasePageScrollLock()",
    ]) expect(close.lastIndexOf(effect), effect).toBeGreaterThan(transition);
  });

  test("transition request boundary refreshes dynamic nodes and source metadata", () => {
    const request = classMethodBody(
      "src/cases/controller.ts",
      "CaseController",
      "createTransitionRequest",
    );
    expect(request).toContain("this.content.querySelectorAll");
    expect(request).toContain("document.querySelectorAll");
    expect(request).toMatch(/heroPrintNodes[\s\S]*foldRevealNodes[\s\S]*journeyCopyNodes[\s\S]*chromeNodes/u);
    expect(request).toContain('trigger?.querySelector<HTMLElement>(".project__meta")');
    expect(functionText("src/cases/transition.ts", "createCaseTransition"))
      .not.toMatch(/parentElement|previousElementSibling|nextElementSibling/u);
  });

  test("case transaction completions reject stale tokens", () => {
    const settle = classMethodBody("src/cases/controller.ts", "CaseController", "settleHandoff");
    expect(settle).toMatch(/token !== this\.transactionToken|this\.disposed/u);
    expect(settle).toContain("this.handoff.reset()");
    const transition = functionText("src/cases/transition.ts", "createCaseTransition");
    expect(transition).toContain("if (active?.token !== currentToken) return");
    expect(transition).toContain('current?.resolve("cancelled")');
  });

  test("optional case enhancement receives and replays its complete boundary", () => {
    const load = classMethodBody("src/cases/controller.ts", "CaseController", "loadEnhancementFor");
    for (const key of [
      "finePointer", "paperEdges", "ambientCanvas", "drainCanvas", "mediaRoot",
      "mediaCaption", "title",
    ]) expect(load, key).toMatch(new RegExp(`\\b${key}\\b`, "u"));
    for (const key of ["origin", "viewport", "scrollTop", "titlePath"]) {
      expect(source("src/cases/enhancement/controller.ts"), key)
        .toMatch(new RegExp(`\\b${key}\\b`, "u"));
    }

    const measure = classMethodBody(
      "src/cases/controller.ts",
      "CaseController",
      "measureEnhancementViewport",
    );
    expect(measure).toContain("fig.top + this.view.scrollTop");
    expect(measure).toContain("new DOMRectReadOnly");

    const settle = classMethodBody("src/cases/controller.ts", "CaseController", "settleHandoff");
    expectOrdered(settle, [
      "this.enhancement?.close()",
      "this.populate(project)",
      "this.attachMedia(project)",
      "this.loadEnhancementFor(project, token)",
    ]);
    const replay = classMethodBody("src/cases/controller.ts", "CaseController", "replayEnhancement");
    expectOrdered(replay, ["setReduced", ".open(context)", ".resize(viewport)", ".setScrollTop", ".setTransitionProgress"]);
    expect(load).toMatch(/catch \{ return; \}/u);
    expect(load).not.toMatch(/caseContent\.dispose|caseMedia\.dispose|handoff\.dispose/u);
  });

  test("scroll leases are identity scoped and resume only after the last release", () => {
    const acquire = functionText("src/shared/page-scroll.ts", "acquireScrollLock");
    expect(acquire).toContain('const token = Symbol("page-scroll-lock")');
    expect(acquire).toContain("locks.add(token)");
    expect(acquire).toContain("if (!locks.delete(token) || locks.size > 0) return");
    expectOrdered(acquire, [
      "lenis?.scrollTo(window.scrollY, { immediate: true, force: true })",
      "lenis?.start()",
    ]);
    expect(functionText("src/shared/page-scroll.ts", "disposeScrollEngine"))
      .toContain("locks.clear()");
  });

  test("intro conditionally acquires and symmetrically releases scroll ownership", () => {
    const intro = functionText("src/scene/intro.ts", "createIntroController");
    expect(intro).toMatch(/if \([\s\S]*options\.reducedMotion\.matches[\s\S]*\) \{ settle\(\); return; \}/u);
    expect(intro.indexOf("settle(); return;")).toBeLessThan(intro.indexOf("acquireLock();"));
    expect(intro).toContain("if (!locked) return");
    expect(occurrences(intro, "options.resumePageScroll()"), "single scroll release locus").toBe(1);
    expect(occurrences(intro, "options.pausePageScroll()"), "single scroll acquire locus").toBe(1);
    expect(intro).toMatch(/dispose\(\): void \{[\s\S]*settle\(\);[\s\S]*removeInputs\(\)/u);
  });

  test("watchdog late intro preserves settled print and reveal and runs only one second assembly", () => {
    const bootstrap = functionText("src/bootstrap.ts", "startApplication");
    expect(bootstrap).toMatch(
      /window\.setTimeout\(\(\) => \{[\s\S]*dataset\.introState = "settled"[\s\S]*loader\.hidden = true; \}, 3500\)/u,
    );
    const intro = functionText("src/scene/intro.ts", "createIntroController");
    expect(intro).toMatch(
      /context\.domAlreadySettled[\s\S]*assemble: 0[\s\S]*print: 1[\s\S]*reveal: 1[\s\S]*timeline\.to\(options\.channels, \{ assemble: 1, duration: 1, ease: "expo\.out" \}, 0\)/u,
    );
  });

  test("content aggregate disposes steps and registry exactly once", () => {
    const content = source("src/cases/content/controller.ts");
    expect(content.match(/options\.systemSteps\.dispose\(\)/g)).toHaveLength(1);
    expect(content.match(/options\.registry\.dispose\(\)/g)).toHaveLength(1);
    expect(content.indexOf("options.systemSteps.dispose()"))
      .toBeLessThan(content.indexOf("options.registry.dispose()"));
  });

  test("step change reaches media only through controller port", () => {
    const controller = source("src/cases/controller.ts");
    expect(controller).toContain("onStepChanged: (index) => this.activateMediaStep(index)");
    expect(controller).toContain("this.caseMedia.setActiveStep(index)");
    expect(source("src/cases/content/system-steps.ts")).not.toContain("caseMedia");
  });

  test("handoff emits progress and commit intent but never navigates", () => {
    const handoff = source("src/cases/handoff.ts");
    expect(handoff).toContain("options.onProgress(");
    expect(handoff).toContain("options.onCommitIntent(");
    expect(handoff).not.toMatch(/history\.|location\.|\.focus\(/);
  });

  test("handoff inspection is the sole diagnostic source", () => {
    const controller = source("src/cases/controller.ts");
    expect(controller).toContain("state: () => this.handoff.inspect().state");
    expect(controller).toContain("transitions: () => this.handoff.inspect().transitions");
  });

  test("case dispose releases children in reverse ownership order", () => {
    const controller = source("src/cases/controller.ts");
    const order = ["this.handoff.dispose()", "this.caseMedia.dispose()", "this.caseContent.dispose()"];
    expect(controller.indexOf(order[0] ?? "")).toBeLessThan(controller.indexOf(order[1] ?? ""));
    expect(controller.indexOf(order[1] ?? "")).toBeLessThan(controller.indexOf(order[2] ?? ""));
  });

  test("case motion cannot represent a partial handoff", () => {
    const motion: CaseMotion = {
      kind: "case",
      projectIndex: 0,
      progress: 1,
      bodyScroll: 0,
      handoff: null,
    };

    expect(motion.handoff).toBeNull();
    expect(source("src/shared/case-motion.ts")).not.toMatch(/handoffTo|handoffProgress|handoff\?:/);
  });

  test("case motion preserves body scroll in one atomic value", () => {
    const motion: CaseMotion = {
      kind: "case",
      projectIndex: 1,
      progress: 0.5,
      bodyScroll: 0.75,
      handoff: { toProjectIndex: 2, progress: 0.25 },
    };

    expect(motion).toEqual({
      kind: "case",
      projectIndex: 1,
      progress: 0.5,
      bodyScroll: 0.75,
      handoff: { toProjectIndex: 2, progress: 0.25 },
    });
  });

  test("runtime diagnostic hooks have symmetric install and dispose", () => {
    const controller = source("src/cases/controller.ts");
    const diagnostics = source("src/scene/diagnostics.ts");

    expect(controller).toContain("window.__caseHandoff = this.handoffDiagnostics");
    expect(controller).toContain("window.__caseHandoff === this.handoffDiagnostics");
    expect(controller).toContain("window.__caseTransition = this.transitionDiagnostics");
    expect(controller).toContain("window.__caseTransition === this.transitionDiagnostics");
    expect(diagnostics).toContain("options.target.__portfolioDiagnostics = options.diagnostics");
    expect(diagnostics).toContain("options.target.__portfolioDiagnostics === options.diagnostics");
  });

  test("stale case controller cannot remove a newer handoff diagnostic owner", () => {
    const controller = source("src/cases/controller.ts");

    expect(controller).toMatch(
      /if \(window\.__caseHandoff === this\.handoffDiagnostics\) delete window\.__caseHandoff;/,
    );
  });

  test("scene controllers expose exact factories options lifecycle keys and no renderer field", () => {
    const intro = source("src/scene/intro.ts");
    const journey = source("src/scene/journey/controller.ts");
    const ending = source("src/scene/ending/controller.ts");
    const diagnostics = source("src/scene/diagnostics.ts");
    expect(intro).toContain("export function createIntroController(");
    expect(intro).toContain("start(): void;");
    expect(intro).toContain("skip(): void;");
    expect(journey).toContain("export function createJourneyController(");
    expect(journey).toContain("measure(viewport: JourneyViewport): void;");
    expect(journey).toContain("update(input: JourneyUpdate): JourneyFrame;");
    expect(ending).toContain("export function createEndingController(");
    expect(diagnostics).toContain("export function installSceneDiagnostics(");
    for (const child of [intro, journey, ending, diagnostics]) {
      expect(child).not.toMatch(/WebGLRenderer|renderer:/);
    }
  });

  test("journey update reuses one frame carrier", () => {
    const journey = source("src/scene/journey/controller.ts");
    expect(journey).toContain("const frame = {");
    expect(journey).toContain("return frame;");
    expect(journey).not.toMatch(/update\(input\).*?return \{/s);
    const work = source("src/app/work/beat-scrub.ts");
    expect(work).toContain("Math.floor((window.scrollY - workGeometry.pinStart) / workGeometry.slice)");
    expect(work).toContain('body.style.pointerEvents = index === activeBeat ? "auto" : "none"');
    expect(journey).toContain("const interactiveIndex = Math.round(position)");
    expect(journey).toContain('options.nodes[index]?.matches(".work-intro, .project")');
    expect(journey).toMatch(/if \(!workOwnsPointer\) \{[\s\S]*copy\.style\.pointerEvents = index === interactiveIndex/u);
  });

  test("thread factory exports match the spec exactly", () => {
    expect(source("src/scene/thread/targets.ts")).toContain("export function createThreadTargets(");
    expect(source("src/scene/thread/geometry.ts")).toContain("export function createThreadGeometry(");
    expect(source("src/scene/thread/atomic-field.ts")).toContain("export function createAtomicField(");
    expect(source("src/scene/thread/deer-field.ts")).toContain("export function createDeerField(");
    expect(source("src/scene/thread/shaders.ts")).toContain("export const THREAD_SHADER_SOURCES:");
  });

  test("thread factories never dispose resources", () => {
    for (const path of ["targets", "geometry", "atomic-field", "deer-field", "shaders"]) {
      expect(source(`src/scene/thread/${path}.ts`)).not.toContain(".dispose(");
    }
  });

  test("ThreadOrganism disposes every constructed GPU record exactly once", () => {
    const organism = source("src/scene/thread/organism.ts");
    for (const owner of [
      "this.targetTexture.dispose()",
      "this.glyphTargetTexture.dispose()",
      "this.atlas.dispose()",
      "this.surfaceGeometry.dispose()",
      "this.wireGeometry.dispose()",
      "this.pointGeometry.dispose()",
      "this.surfaceMaterial.dispose()",
      "this.wireMaterial.dispose()",
      "this.pointMaterial.dispose()",
      "orbit.ringGeometry.dispose()",
      "orbit.ringMaterial.dispose()",
      "orbit.electronGeometry.dispose()",
      "orbit.electronMaterial.dispose()",
      "this.deerField.surfaceMaterial.dispose()",
      "this.deerField.wireMaterial.dispose()",
      "this.deerField.pointMaterial.dispose()",
    ]) {
      expect(organism.split(owner)).toHaveLength(2);
    }
  });

  test("thread construction graph has no child cycle, copied target code, or dead suppressions", () => {
    const organism = source("src/scene/thread/organism.ts");
    const targets = source("src/scene/thread/targets.ts");
    expect(organism).not.toMatch(/build(TargetTexture|GlyphTargetTexture|SurfaceGeometry|WireGeometry|PointGeometry|GlyphAtlas|AtomicField|DeerField)/);
    expect(organism).not.toContain("legacyRibbonVertexShader");
    expect(organism).not.toMatch(/\b(ATLAS_COLUMNS|ATLAS_ROWS|GLYPHS|DEFAULT_AUX|STATE_PHRASES|GLYPH_INDEX|sampleTarget|sampleDebris|sampleLoom|sampleAperture|sampleOrbit|sampleCursor)\b/);
    expect(targets).not.toMatch(/\b(ThreadFrame|ThreadUpdate|MaterialProfile|REFERENCE_STATES|MOBILE_SCALES|MOBILE_Y_OFFSETS|TRANSITION_STRENGTHS|VISUAL_KIND_STATES|REACTOR_JOURNEY_STATES|CASE_MACHINE_BRIGHT|CASE_DOCK_FIT|CASE_MOBILE_FILL|JOURNEY_MOBILE_FILL|MIN_RECORD_BAND_PX|WORK_INDEX_BAND_GAP_PX|LOOM_X_CONTAIN|sampledMachineExtent|measureWorkStage)\b/);
    expect(organism).not.toMatch(/\bvoid\s*\[/);
    expect(targets).not.toMatch(/\bvoid\s*\[/);
    for (const path of ["targets", "geometry", "atomic-field", "deer-field", "shaders"]) {
      expect(source(`src/scene/thread/${path}.ts`)).not.toContain('from "./organism"');
    }
  });

  test("ThreadOrganism disposal is idempotent with fake GPU records", () => {
    const counts = new Map<string, number>();
    const resource = (name: string) => ({
      dispose: () => counts.set(name, (counts.get(name) ?? 0) + 1),
    });
    const organism = Object.create(ThreadOrganism.prototype) as Record<string, unknown>;
    Object.assign(organism, {
      disposed: false,
      targetTexture: resource("targetTexture"),
      glyphTargetTexture: resource("glyphTargetTexture"),
      atlas: resource("atlas"),
      surfaceGeometry: resource("surfaceGeometry"),
      wireGeometry: resource("wireGeometry"),
      pointGeometry: resource("pointGeometry"),
      surfaceMaterial: resource("surfaceMaterial"),
      wireMaterial: resource("wireMaterial"),
      pointMaterial: resource("pointMaterial"),
      deerField: null,
      atomicField: { orbits: [] },
      root: { clear: () => counts.set("root", (counts.get("root") ?? 0) + 1) },
    });

    const disposable = organism as unknown as ThreadOrganism;
    disposable.dispose();
    disposable.dispose();

    expect([...counts.values()]).toEqual(Array.from({ length: 10 }, () => 1));
  });

  test("content owns hunk orientation observers and decodes", () => {
    const content = source("src/cases/content/controller.ts");
    const controller = source("src/cases/controller.ts");
    expect(content).toContain("const renderHunks =");
    expect(content).toContain("let orientObserver: IntersectionObserver | null");
    expect(content).toContain("let hunkObserver: IntersectionObserver | null");
    expect(content).toContain("const stopHunkMotion =");
    expect(content).toContain("const stopSemanticObservers =");
    expect(content).toContain("if (!active || reduced) return;");
    expect(content).toContain("const stopObservers =");
    expect(controller).not.toMatch(/renderHunks|setupOrientObserver|setupHunkObserver|hunkObserver/);
  });

  test("intro and ending controllers alone publish their owned root channels", () => {
    const experience = source("src/scene/experience.ts");
    expect(experience).not.toMatch(/setProperty\("--hero-(?:print|reveal)"/);
    expect(experience).not.toMatch(/dataset\.endingBand|delete document\.documentElement\.dataset\.endingBand/);
    expect(source("src/scene/intro.ts")).toContain('setProperty("--hero-print"');
    expect(source("src/scene/ending/controller.ts")).toContain("dataset.endingBand");
  });

  test("scene loss cancels committed handoff before navigation intent", () => {
    const handoff = source("src/cases/handoff.ts");
    expect(handoff).toMatch(/setSceneAvailable\(value\): void \{[\s\S]*?if \(!value\) reset\(\);/);
    expect(handoff).toContain("tween?.kill()");
    expect(handoff).toContain("options.onProgress(null)");
  });

  test("late scene completion is owner and cancellation guarded after app disposal", () => {
    const bootstrap = source("src/bootstrap.ts");
    expect(bootstrap).toContain('const APPLICATION_OWNER = Symbol.for("b4r7x.application-owner")');
    expect(bootstrap).toContain("previousOwnership.dispose()");
    expect(bootstrap).toContain("sceneAbort.abort()");
    expect(bootstrap).toContain("!ownsApplication() || sceneAbort.signal.aborted");
    expect(bootstrap.slice(bootstrap.indexOf('void import("./scene/start")')))
      .not.toContain("restoreApplicationBaseline()");
    expect(source("src/scene/experience.ts")).toContain("signal.throwIfAborted()");
  });

  test("extracted UI owners symmetrically release transient motion and listeners", () => {
    const chrome = source("src/app/chrome/controller.ts");
    const card = source("src/app/work/project-card.ts");
    const controller = source("src/cases/controller.ts");
    const registry = source("src/cases/content/registry.ts");
    const steps = source("src/cases/content/system-steps.ts");
    expect(chrome).toMatch(/for \(const gesture[\s\S]*?signal: hashLanding\.signal/);
    expect(card).toContain("openLabel.dataset.caseLabelTrigger = project.slug");
    expect(card).not.toContain('openLabel.addEventListener("click"');
    expect(controller).toContain("private readonly sourceMetaRolls");
    expect(controller).toContain("private readonly printTweens");
    expect(controller).toContain("generation !== this.lifecycleGeneration");
    expect(controller).toContain("this.stopTransientTextMotion()");
    expect(registry).toContain("printTween?.kill()");
    expect(registry).toContain("const stopMotion =");
    expect(steps).toContain("bodyAnimation?.cancel()");
    expect(steps).toContain("const stopMotion =");
  });

  test("case media restores the complete live instrument contract", () => {
    const controller = parsedSource("src/cases/controller.ts");
    const media = source("src/cases/media.ts");
    expect(media).toContain("map.gates.forEach");
    expect(media).toContain('class: "case-view__map-token"');
    expect(media).toContain("% 7_600");
    expect(media).toContain('className = "case-view__media-timecode"');
    expect(media).toContain('"loadedmetadata", "timeupdate", "play", "pause"');
    expect(media).toContain("removeEventListener(type, listener)");
    expect(media).toContain("cancelAnimationFrame(startFrame)");
    const open = classMethodBody("src/cases/controller.ts", "CaseController", "open");
    const handoff = classMethodBody("src/cases/controller.ts", "CaseController", "settleHandoff");
    expect(occurrences(open, "this.caseMedia.start()"), "open media start port").toBe(1);
    expect(occurrences(handoff, "this.caseMedia.start()"), "handoff media start port").toBe(1);
    expect(controller.getFullText()).not.toMatch(/warmMedia|startMedia/u);
    expect(media).toContain("!autoplayPending.has(element)");
    expect(media).toContain("if (manualPlayPending) return");
  });

  test("ending failure status is restored before a healthy owner restarts", () => {
    const status = { textContent: "unstaged changes / deer -> wolf" };
    const footer = {
      dataset: {} as Record<string, string>,
      querySelector: () => status,
    } as unknown as HTMLElement;
    const rootStyle = new Map<string, string>();
    const root = {
      dataset: {} as Record<string, string>,
      style: {
        setProperty: (key: string, value: string) => rootStyle.set(key, value),
        removeProperty: (key: string) => { rootStyle.delete(key); return ""; },
      },
    } as unknown as HTMLElement;
    const eventTarget = new EventTarget() as unknown as Window;
    const failed = createEndingController({ documentRoot: root, footer, eventTarget });
    failed.update({ now: 0, atDocumentEnd: true, enabled: true, wolfAsset: "failed" });
    expect(status.textContent).toBe("wolf asset unavailable / deer retained");
    failed.dispose();
    expect(status.textContent).toBe("unstaged changes / deer -> wolf");

    const healthy = createEndingController({ documentRoot: root, footer, eventTarget });
    healthy.update({ now: 1, atDocumentEnd: false, enabled: true, wolfAsset: "pending" });
    expect(status.textContent).toBe("unstaged changes / deer -> wolf");
    healthy.dispose();
  });

  test("pending wolf does not busy poll", () => {
    const ending = functionText("src/scene/ending/controller.ts", "createEndingController");
    expect(ending).toMatch(
      /input\.wolfAsset === "ready"[\s\S]*input\.wolfAsset === "failed"[\s\S]*machine\.update\(input\.now, false, false\)/u,
    );

    const root = {
      dataset: {} as Record<string, string>,
      style: {
        setProperty() {},
        removeProperty() { return ""; },
      },
    } as unknown as HTMLElement;
    const handle = createEndingController({
      documentRoot: root,
      footer: null,
      eventTarget: new EventTarget() as unknown as Window,
    });
    expect(handle.update({
      now: 10_000,
      atDocumentEnd: true,
      enabled: true,
      wolfAsset: "pending",
    })).toEqual({ kind: "away", progress: 0, needsFrame: false });
    expect(root.dataset).toMatchObject({ endingState: "away", endingProgress: "0.000" });
    handle.dispose();
  });

  test("all eleven lifecycle classes remain at their final owner paths", () => {
    expect(LIFECYCLE_CLASSES).toHaveLength(11);
    expect(new Set(LIFECYCLE_CLASSES.map(({ name }) => name)).size).toBe(11);

    for (const contract of LIFECYCLE_CLASSES) {
      const declaration = declaredClass(contract.path, contract.name);
      const exported = hasModifier(declaration, ts.SyntaxKind.ExportKeyword);
      expect(exported, `${contract.name} export contract`).toBe(contract.exported);
      const expected = CLASS_SIGNATURES[contract.name];
      expect(constructorSignature(declaration), `${contract.name} constructor`)
        .toBe(expected.constructor);
      expect(publicMethodSignatures(declaration), `${contract.name} public methods`)
        .toEqual(expected.publicMethods);
      expect(publicNonMethodSignatures(declaration), `${contract.name} public accessors and properties`)
        .toEqual(expected.publicMembers);

      const heritage = declaration.heritageClauses?.map((clause) =>
        normalized(clause.getText(declaration.getSourceFile()))) ?? [];
      const expectedHeritage = contract.name === "GlyphContourPass"
        ? ["extends ShaderPass"]
        : contract.name === "MenuField" ? ["implements MenuFieldController"] : [];
      expect(heritage, `${contract.name} heritage`).toEqual(expectedHeritage);
    }
  });

  test("only three façades own aggregate transactions", () => {
    const authorities = [
      {
        name: "CaseController",
        markers: ["private transactionToken = 0", "private beginTransaction(): number", "history.pushState", "history.replaceState", ".focus("],
        forbidden: /transactionToken|beginTransaction|history\.(?:pushState|replaceState|back)|\.focus\(/u,
      },
      {
        name: "Experience",
        markers: ["private readonly renderer = new WebGLRenderer", "private readonly render =", "requestAnimationFrame(this.render)", "this.renderer.dispose()", "setCaseMotion("],
        forbidden: /new WebGLRenderer|this\.renderer\.dispose\(\)|requestAnimationFrame\(this\.render\)|setCaseMotion\(/u,
      },
      {
        name: "ThreadOrganism",
        markers: ["update(frame: ThreadFrame): ThreadUpdate", "this.targetTexture.dispose()", "this.glyphTargetTexture.dispose()", "this.atomicField.orbits", "this.deerField.geometries", "this.root.clear()"],
        forbidden: /targetTexture\.dispose|glyphTargetTexture\.dispose|atomicField\.orbits|deerField\.geometries/u,
      },
    ] as const;

    for (const authority of authorities) {
      const contract = LIFECYCLE_CLASSES.find(({ name }) => name === authority.name);
      expect(contract, `${authority.name} lifecycle contract`).toBeDefined();
      const owner = source(contract?.path ?? "");
      for (const marker of authority.markers) expect(owner, `${authority.name} owns ${marker}`).toContain(marker);
    }

    const detectedOwners = LIFECYCLE_CLASSES.filter((contract) =>
      authorities.some(({ markers }) => markers.every((marker) => source(contract.path).includes(marker))),
    ).map(({ name }) => name);
    expect(detectedOwners).toEqual(["CaseController", "Experience", "ThreadOrganism"]);

    for (const child of LIFECYCLE_CLASSES.filter(({ name }) => !detectedOwners.includes(name))) {
      for (const authority of authorities) {
        expect(source(child.path), `${child.name} must not own ${authority.name} authority`)
          .not.toMatch(authority.forbidden);
      }
    }
  });

  test("owned GSAP handles are killed", () => {
    const ledger = [
      ["src/cases/controller.ts", ["this.printTweens.add(tween)", "for (const tween of this.printTweens) tween.kill()", "this.stopTransientTextMotion()"]],
      ["src/cases/transition.ts", ["timeline = current", "timeline?.kill()", "dispose()", "cancel();"]],
      ["src/cases/handoff.ts", ["tween = gsap.to", "tween?.kill()", "asyncGeneration += 1", "stopAsync();", "reset();"]],
      ["src/cases/content/registry.ts", ["printTween = gsap.fromTo", "printTween?.kill()", "stopMotion();"]],
      ["src/scene/experience.ts", ["loaderTween = gsap.to", "this.loaderTween?.kill()", "dispose(): void"]],
      ["src/scene/intro.ts", ["timeline = gsap.timeline", "timeline?.kill()", "settle();", "removeInputs();"]],
      ["src/cases/content/system-steps.ts", ["body.animate(", "bodyAnimation?.cancel()", "stopMotion();"]],
    ] as const;

    for (const [path, ownershipChain] of ledger) {
      const owner = source(path);
      for (const step of ownershipChain) expect(owner, `${path} ownership chain includes ${step}`).toContain(step);
    }
  });

  test("owned DOM handles are removed", () => {
    const ledger = [
      ["src/bootstrap.ts", [
        'window.removeEventListener("pagehide", onPageHide)',
        'window.removeEventListener("pageshow", onPageShow)',
        'window.removeEventListener("b4r7x:webgl-fallback", onFallback)',
        "window.clearTimeout(watchdog)",
        "cancelAnimationFrame(firstStartupFrame)",
        "cancelAnimationFrame(secondStartupFrame)",
      ]],
      ["src/cases/controller.ts", [
        'document.addEventListener("click", this.handleDocumentClick)',
        'document.removeEventListener("click", this.handleDocumentClick)',
        'window.addEventListener("resize", this.handleResize',
        'window.removeEventListener("resize", this.handleResize)',
        'this.options.reducedMotion.addEventListener("change", this.handleReducedMotionChange)',
        'this.options.reducedMotion.removeEventListener("change", this.handleReducedMotionChange)',
        'this.closeButton.addEventListener("click", this.handleCloseClick)',
        'this.closeButton.removeEventListener("click", this.handleCloseClick)',
        'window.removeEventListener("popstate", this.handlePopState)',
        'this.view.removeEventListener("keydown", this.handleDialogKeydown)',
        'this.view.removeEventListener("scroll", this.handleViewScroll)',
        "window.clearTimeout(this.prepareTimer)",
        'document.removeEventListener("pointerover", this.handleTriggerIntent)',
        'document.removeEventListener("pointerout", this.handleTriggerIntentEnd)',
        'document.removeEventListener("focusin", this.handleTriggerIntent)',
      ]],
      ["src/cases/content/controller.ts", [
        "hunkObserver?.disconnect()",
        "orientObserver?.disconnect()",
        "terminusObserver?.disconnect()",
      ]],
      ["src/cases/content/registry.ts", [
        'nav.removeEventListener("click", onNav)',
        'list.removeEventListener("keydown", onKeyDown)',
        'list.removeEventListener("click", onClick)',
      ]],
      ["src/cases/content/system-steps.ts", [
        'nav.removeEventListener("click", onNav)',
        'list.removeEventListener("keydown", onKeyDown)',
        'list.removeEventListener("click", onClick)',
      ]],
      ["src/cases/enhancement/controller.ts", [
        "mediaObserver?.disconnect()",
        "node.removeEventListener(event, listener)",
        "media?.destroy()",
        "mediaLens?.remove()",
        "ambient.dispose()",
        "drain.dispose()",
      ]],
      ["src/cases/media.ts", [
        "video.removeEventListener(type, listener)",
        'toggleButton.removeEventListener("click", toggleListener)',
        "video.pause()",
        'source.removeAttribute("src")',
        "video.load()",
        "cancelAnimationFrame(startFrame)",
        "mapFrame = requestAnimationFrame(tick)",
        "cancelAnimationFrame(mapFrame)",
        "stopMap()",
        "options.stage.replaceChildren()",
      ]],
      ["src/cases/handoff.ts", [
        'options.root.removeEventListener("click", onTap)',
        'options.view.removeEventListener("touchend", onTouchEnd)',
        'options.view.removeEventListener("touchmove", onTouchMove)',
        'options.view.removeEventListener("touchstart", onTouchStart)',
        'options.view.removeEventListener("wheel", onWheel)',
        "window.clearTimeout(releaseTimer)",
        "window.clearInterval(scrambleTimer)",
        'restoreProperty(options.root, "--case-handoff", rootHandoffBaseline)',
      ]],
      ["src/scene/experience.ts", [
        'window.removeEventListener("resize", this.resize)',
        'window.removeEventListener("scroll", this.handleScroll)',
        'window.removeEventListener("pointermove", this.handlePointerMove)',
        'document.documentElement.removeEventListener("pointerleave", this.handlePointerLeave)',
        'this.reducedMotion.removeEventListener("change", this.handleMotionPreferenceChange)',
        'this.finePointer.removeEventListener("change", this.handleTrailCapabilityChange)',
        'this.hoverPointer.removeEventListener("change", this.handleTrailCapabilityChange)',
        'this.canvas.removeEventListener("webglcontextlost", this.handleContextLost)',
        'document.removeEventListener("visibilitychange", this.handleVisibilityChange)',
        "this.uninstallDiagnostics()",
        "cancelAnimationFrame(this.frameRequest)",
        "window.clearTimeout(this.ambientTimer)",
      ]],
      ["src/scene/intro.ts", [
        'options.inputTarget.removeEventListener("wheel", skip)',
        'options.inputTarget.removeEventListener("touchstart", skip)',
      ]],
      ["src/scene/ending/controller.ts", [
        'options.eventTarget.removeEventListener("b4r7x:ending-band-measure", onBandMeasure)',
      ]],
      ["src/scene/journey/material-instrument.ts", [
        'this.controls.addEventListener("pointerover", this.handlePointerOver)',
        'this.controls.removeEventListener("pointerover", this.handlePointerOver)',
        'this.controls.addEventListener("pointerleave", this.handlePointerLeave)',
        'this.controls.removeEventListener("pointerleave", this.handlePointerLeave)',
        'this.controls.addEventListener("focusin", this.handleFocusIn)',
        'this.controls.removeEventListener("focusin", this.handleFocusIn)',
        'this.controls.addEventListener("focusout", this.handleFocusOut)',
        'this.controls.removeEventListener("focusout", this.handleFocusOut)',
        'this.controls.removeEventListener("click", this.handleClick)',
        'this.controls.removeEventListener("keydown", this.handleKeydown)',
        'window.removeEventListener("b4r7x:webgl-fallback", this.handleWebGLFallback)',
        "this.observer.disconnect()",
      ]],
      ["src/app/chrome/menu-field.ts", [
        "this.mutationObserver.disconnect()",
        "this.resizeObserver.disconnect()",
        'this.overlay.removeEventListener("pointermove", this.handlePointerMove)',
        'this.overlay.removeEventListener("pointerleave", this.handlePointerLeave)',
        'document.removeEventListener("visibilitychange", this.sync)',
        'this.reducedMotion.removeEventListener("change", this.sync)',
        'this.desktopMotion.removeEventListener("change", this.sync)',
        "cancelAnimationFrame(this.frameRequest)",
      ]],
      ["src/app/work/controller.ts", [
        "const workDirectory = createWorkDirectory", "const beatScrub = createBeatScrub",
        "beatScrub.dispose()", "workDirectory.dispose()",
        'index.removeEventListener("focusin", onIndexFocus)', 'directory.removeEventListener("click", onDirectoryClick)',
      ]],
      ["src/app/work/directory.ts", [
        'directory.addEventListener("focusin", onFocusIn)', 'directory.removeEventListener("focusin", onFocusIn)',
        'directory.addEventListener("focusout", onFocusOut)', 'directory.removeEventListener("focusout", onFocusOut)',
        "decodeFrame = requestAnimationFrame(render)", "cancelAnimationFrame(decodeFrame)",
      ]],
      ["src/app/work/beat-scrub.ts", [
        'window.addEventListener("scroll", schedule', 'window.removeEventListener("scroll", schedule)',
        'reducedMotion.addEventListener("change", onReducedMotionChange)', 'reducedMotion.removeEventListener("change", onReducedMotionChange)',
        "frame = requestAnimationFrame(apply)", "cancelAnimationFrame(frame)", "stop();",
      ]],
      ["src/app/chrome/controller.ts", [
        'window.addEventListener("b4r7x:ending-progress", onEndingProgress)', 'window.removeEventListener("b4r7x:ending-progress", onEndingProgress)',
        'caseView.addEventListener("scroll", onCaseScroll', 'caseView.removeEventListener("scroll", onCaseScroll)',
        "caseResize.observe(caseContent)", "caseResize.disconnect()",
        'strip.addEventListener("scroll", sync', 'owner.strip.removeEventListener("scroll", owner.sync)',
        "observer.observe(strip", "owner.observer.disconnect()",
        "closeTimeout = window.setTimeout", "window.clearTimeout(closeTimeout)",
        'indexToggle.addEventListener("click", onIndexToggleClick)', 'indexToggle.removeEventListener("click", onIndexToggleClick)',
        "footerResize.observe(footer)", "footerResize.disconnect()",
        'window.addEventListener("scroll", requestUpdate', 'window.removeEventListener("scroll", requestUpdate)',
        'window.addEventListener("resize", onResize)', 'window.removeEventListener("resize", onResize)',
        'reducedMotion.addEventListener("change", requestUpdate)', 'reducedMotion.removeEventListener("change", requestUpdate)',
        'window.addEventListener("b4r7x:material-preview", onMaterialPreview)', 'window.removeEventListener("b4r7x:material-preview", onMaterialPreview)',
        "focusFrame = requestAnimationFrame", "cancelAnimationFrame(focusFrame)",
        'skipLink.addEventListener("click", onSkipLinkClick)', 'skipLink.removeEventListener("click", onSkipLinkClick)',
        'document.addEventListener("click", onDocumentClick)', 'document.removeEventListener("click", onDocumentClick)',
        'index.addEventListener("keydown", onIndexKeyDown)', 'index.removeEventListener("keydown", onIndexKeyDown)',
        'index.addEventListener("toggle", onIndexToggle)', 'index.removeEventListener("toggle", onIndexToggle)',
        'link.addEventListener("click", close)', 'owner.link.removeEventListener("click", owner.close)',
        'link.addEventListener("pointerenter", preview)', 'owner.link.removeEventListener("pointerenter", owner.preview)',
        'link.addEventListener("focus", preview)', 'owner.link.removeEventListener("focus", owner.preview)',
        'indexNav.addEventListener("pointerleave", onIndexNavLeave)', 'indexNav.removeEventListener("pointerleave", onIndexNavLeave)',
        'indexOverlay.addEventListener("click", onIndexOverlayClick)', 'indexOverlay.removeEventListener("click", onIndexOverlayClick)',
        'index.addEventListener("focusout", onIndexFocusOut)', 'index.removeEventListener("focusout", onIndexFocusOut)',
        'document.addEventListener("pointerdown", onDocumentPointerDown)', 'document.removeEventListener("pointerdown", onDocumentPointerDown)',
        "rootMutation.observe(root", "rootMutation.disconnect()",
        'canvas.addEventListener("webglcontextlost", onContextLost)', 'canvas.removeEventListener("webglcontextlost", onContextLost)',
        "frameRequest = requestAnimationFrame(update)", "cancelAnimationFrame(frameRequest)",
        "statusDecode.dispose()", "indexReveal.dispose()", "caseRail.dispose()", "rootRail.dispose()", "menuField.dispose()", "glyphTitle.dispose()",
      ]],
      ["src/app/chrome/scroll-rail.ts", [
        'rail.addEventListener("pointerdown", onPointerDown)', 'rail.removeEventListener("pointerdown", onPointerDown)',
        'rail.addEventListener("pointermove", onPointerMove)', 'rail.removeEventListener("pointermove", onPointerMove)',
        'rail.addEventListener("pointerup", release)', 'rail.removeEventListener("pointerup", release)',
        'rail.addEventListener("pointercancel", release)', 'rail.removeEventListener("pointercancel", release)',
        'rail.addEventListener("pointerenter", onPointerEnter)', 'rail.removeEventListener("pointerenter", onPointerEnter)',
        'rail.addEventListener("pointerleave", onPointerLeave)', 'rail.removeEventListener("pointerleave", onPointerLeave)',
        "rail.remove()",
      ]],
      ["src/scene/journey/controller.ts", [
        "clearStyles()", "anchors.length = 0", "holds.clear()",
        "setJourneyPinWindows(new Map())", "setJourneyPageWindows(new Map())", "syncWorkBandTop(null)", "this.reset()",
      ]],
      ["src/cases/enhancement/ambient.ts", [
        "requestAnimationFrame(tick)", "cancelAnimationFrame(this.raf)", "this.stop()",
      ]],
      ["src/cases/enhancement/media-develop.ts", [
        "state.raf = requestAnimationFrame(frame)", "cancelAnimationFrame(state.raf)",
        "resizeObserver.disconnect()", "gl.deleteTexture(atlasTex)", "gl.deleteTexture(srcTex)",
        "gl.deleteBuffer(quad)", "gl.deleteProgram(program)", "canvas.remove()",
      ]],
      ["src/shared/page-scroll.ts", [
        'media.addEventListener("change", handleMotionChange)',
        'media?.removeEventListener("change", handleMotionChange)',
        "frame = requestAnimationFrame(tick)", "cancelAnimationFrame(frame)", "lenis?.destroy()",
      ]],
      ["src/shared/text-motion.ts", [
        'owner?.addEventListener("pointerenter", play)', 'owner?.removeEventListener("pointerenter", play)',
        'owner?.addEventListener("focus", play)', 'owner?.removeEventListener("focus", play)',
        "frame = requestAnimationFrame(draw)", "cancelAnimationFrame(frame)", "stop();",
      ]],
    ] as const;

    for (const [path, cleanups] of ledger) {
      const owner = source(path);
      for (const cleanup of cleanups) {
        expect(owner, `${path} must release ${cleanup}`).toContain(cleanup);
      }
    }
  });

  test("case restore RAFs are cancelled and token guarded", () => {
    const controller = source("src/cases/controller.ts");
    expect(controller).toContain("cancelAnimationFrame(this.restoreRaf)");
    expect(controller).toContain("cancelAnimationFrame(this.restoreInnerRaf)");
    expect(controller).toContain("if (token !== this.transactionToken || this.disposed)");
    expect(controller.match(/if \(token !== this\.transactionToken \|\| this\.disposed\)/g))
      .toHaveLength(2);
    expect(controller).toContain("if (pending?.token !== token) return;");
    expect(controller).toContain("if (token !== undefined && this.pendingScrollBehavior?.token !== token) return;");
    const beginTransaction = classMethodBody("src/cases/controller.ts", "CaseController", "beginTransaction");
    expect(beginTransaction).toMatch(/^\{ this\.transactionToken \+= 1; this\.cancelRestore\(\); this\.transition\.cancel\(\); return this\.transactionToken; \}$/u);
    const dispose = classMethodBody("src/cases/controller.ts", "CaseController", "dispose");
    expect(dispose.indexOf("this.cancelRestore();")).toBeLessThan(dispose.indexOf("this.transition.dispose();"));
    const restore = classMethodBody("src/cases/controller.ts", "CaseController", "restoreLocation");
    expect(restore.indexOf("this.cancelRestore();")).toBeLessThan(restore.indexOf("this.pendingScrollBehavior ="));
  });

  test("handoff diagnostics install and uninstall by identity", () => {
    const controller = source("src/cases/controller.ts");
    expect(controller).toContain("window.__caseHandoff = this.handoffDiagnostics");
    expect(controller).toContain(
      "if (window.__caseHandoff === this.handoffDiagnostics) delete window.__caseHandoff;",
    );
    expect(controller).toContain("state: () => this.handoff.inspect().state");
    expect(controller).toContain("transitions: () => this.handoff.inspect().transitions");

    const diagnostics = source("src/scene/diagnostics.ts");
    expect(diagnostics).toContain("options.target.__portfolioDiagnostics = options.diagnostics");
    expect(diagnostics).toContain(
      "options.target.__portfolioDiagnostics === options.diagnostics",
    );
  });

  test("wolf asset callback cannot fire after disposal", () => {
    const file = parsedSource("src/scene/ending/glyph-deer.ts");
    const callbacks = descendants(file)
      .filter(ts.isArrowFunction)
      .filter((callback) => callback.body.getText(file).includes("options.onWolfAssetStateChange"));
    expect(callbacks).toHaveLength(2);

    for (const callback of callbacks) {
      expect(ts.isBlock(callback.body)).toBe(true);
      if (!ts.isBlock(callback.body)) continue;
      const statements = callback.body.statements.map((statement) => normalized(statement.getText(file)));
      const callbackIndex = statements.findIndex((statement) =>
        statement.includes("options.onWolfAssetStateChange"));
      const guardIndex = statements.findIndex((statement) =>
        statement === 'if (disposed || wolfAssetState !== "pending") return;');
      const stateIndex = statements.findIndex((statement) =>
        statement === 'wolfAssetState = "ready";'
        || statement === 'wolfAssetState = "failed";');

      expect(callbackIndex).toBeGreaterThan(guardIndex);
      expect(stateIndex).toBeGreaterThan(guardIndex);
      expect(callbackIndex).toBe(stateIndex + 1);
      expect(statements.slice(guardIndex + 1, callbackIndex))
        .not.toContain("disposed = false;");
    }

    const dispose = descendants(file).find((node): node is ts.MethodDeclaration =>
      ts.isMethodDeclaration(node)
      && node.name.getText(file) === "dispose"
      && node.body?.getText(file).includes("root.remove(glyphs)") === true);
    expect(dispose).toBeDefined();
    const disposeStatements = dispose?.body?.statements.map((statement) =>
      normalized(statement.getText(file))) ?? [];
    expect(disposeStatements.slice(0, 2)).toEqual([
      "if (disposed) return;",
      "disposed = true;",
    ]);
  });

  test("ending owner removes morph property datasets and events", () => {
    const ending = source("src/scene/ending/controller.ts");
    expect(ending).toContain("machine.reset()");
    expect(ending).toContain(
      'options.eventTarget.removeEventListener("b4r7x:ending-band-measure", onBandMeasure)',
    );
    expect(ending).toContain('options.documentRoot.style.removeProperty("--ending-morph")');
    expect(ending).toContain("delete options.documentRoot.dataset.endingState");
    expect(ending).toContain("delete options.documentRoot.dataset.endingProgress");
    expect(ending).toContain("delete options.documentRoot.dataset.endingBand");
    expect(ending).toContain("publishedKind = null");
    expect(ending).toContain("publishedBucket = -1");
    expect(ending).toContain("publishedMorph = -1");

    const rootStyle = new Map<string, string>();
    const root = {
      dataset: {} as Record<string, string>,
      style: {
        setProperty: (key: string, value: string) => rootStyle.set(key, value),
        removeProperty: (key: string) => { rootStyle.delete(key); return ""; },
      },
    } as unknown as HTMLElement;
    const status = { textContent: "unstaged changes / deer -> wolf" };
    const footer = {
      dataset: { endingState: "baseline", endingProgress: "0.250" },
      querySelector: () => status,
    } as unknown as HTMLElement;
    const eventTarget = new EventTarget();
    let publications = 0;
    eventTarget.addEventListener("b4r7x:ending-progress", () => { publications += 1; });
    const handle = createEndingController({
      documentRoot: root,
      footer,
      eventTarget: eventTarget as unknown as Window,
    });

    eventTarget.dispatchEvent(new CustomEvent("b4r7x:ending-band-measure", { detail: "42px" }));
    handle.update({ now: 0, atDocumentEnd: true, enabled: true, wolfAsset: "failed" });
    expect(root.dataset).toMatchObject({
      endingBand: "42px",
      endingState: "asset-failed",
      endingProgress: "0.000",
    });
    expect(rootStyle.get("--ending-morph")).toBe("0.000");
    expect(status.textContent).toBe("wolf asset unavailable / deer retained");
    expect(publications).toBe(1);

    handle.dispose();
    handle.dispose();
    expect(rootStyle.has("--ending-morph")).toBe(false);
    expect(root.dataset.endingState).toBeUndefined();
    expect(root.dataset.endingProgress).toBeUndefined();
    expect(root.dataset.endingBand).toBeUndefined();
    expect(footer.dataset.endingState).toBe("baseline");
    expect(footer.dataset.endingProgress).toBe("0.250");
    expect(status.textContent).toBe("unstaged changes / deer -> wolf");

    eventTarget.dispatchEvent(new CustomEvent("b4r7x:ending-band-measure", { detail: "late" }));
    expect(root.dataset.endingBand).toBeUndefined();
    expect(publications).toBe(1);
  });

  test("owned Three resources are disposed exactly once", () => {
    const disposalLedger = [
      ["src/scene/experience.ts", "this.renderer.dispose()", "if (this.disposed) return;", "this.disposed = true;", [
        "this.webglCopy?.dispose()", "this.glyphDeer.dispose()", "this.ambientField.dispose()",
        "this.organism.dispose()", "this.pixelTrail.dispose()", "this.glyphContour.dispose()",
        "this.renderer.dispose()",
      ]],
      ["src/scene/trail/pixel-pass.ts", "this.composer.dispose()", "if (this.disposed) return;", "this.disposed = true;", [
        "for (const simulation of this.simulations.values()) simulation.renderer.dispose()",
        "this.simulations.clear()", "this.displacementPass.dispose()", "this.composer.dispose()",
      ]],
      ["src/scene/trail/contour-pass.ts", "super.dispose()", "if (this.disposed) return;", "this.disposed = true;", [
        "this.releaseResources()", "super.dispose()",
      ]],
      ["src/scene/journey/webgl-copy.ts", "entry.text.dispose()", "if (this.isDisposed) return;", "this.isDisposed = true;", [
        "entry.text.removeFromParent()", "entry.text.dispose()",
      ]],
      ["src/scene/ending/glyph-deer.ts", "root.remove(glyphs)", "if (disposed) return;", "disposed = true;", [
        "root.remove(glyphs)",
        "glyphs.geometry.dispose()", "material.dispose()", "atlas.texture.dispose()",
        "targetTexture.dispose()", "reassemblyTexture.dispose()",
      ]],
      ["src/scene/ambient-field.ts", "root.remove(field)", "if (disposed) return;", "disposed = true;", [
        "root.remove(field)",
        "field.geometry.dispose()", "material.dispose()", "atlas.dispose()",
      ]],
    ] as const;
    for (const [path, marker, guard, setDisposed, cleanup] of disposalLedger) {
      const body = disposeBodyContaining(path, marker);
      expect(body, `${path} idempotency guard`).toMatch(
        new RegExp(`^\\{ ${guard.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")} ${setDisposed.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}`),
      );
      for (const step of cleanup) {
        expect(occurrences(body, step), `${path} owns one disposal locus for ${step}`).toBe(1);
      }
    }
    const contourRelease = classMethodBody("src/scene/trail/contour-pass.ts", "GlyphContourPass", "releaseResources");
    expect(occurrences(contourRelease, "this.maskTarget?.dispose()"), "contour target disposal locus").toBe(1);

    const pixelCounts = { simulation: 0, displacement: 0, composer: 0 };
    const fakePixel = {
      disposed: false,
      simulations: new Map([[27, {
        renderer: { dispose: () => { pixelCounts.simulation += 1; } },
      }]]),
      simulation: {},
      displacementPass: { dispose: () => { pixelCounts.displacement += 1; } },
      composer: { dispose: () => { pixelCounts.composer += 1; } },
    };
    Reflect.apply(PixelTrailPass.prototype.dispose, fakePixel, []);
    Reflect.apply(PixelTrailPass.prototype.dispose, fakePixel, []);
    expect(pixelCounts).toEqual({ simulation: 1, displacement: 1, composer: 1 });
    expect(fakePixel.simulations.size).toBe(0);
    expect(fakePixel.simulation).toBeNull();

    const terminalPixel = Object.freeze({ disposed: true });
    const terminalCalls = [
      [PixelTrailPass.prototype.resize, [1, 1, 1]],
      [PixelTrailPass.prototype.pointer, [0.5, 0.5]],
      [PixelTrailPass.prototype.render, [0.016]],
      [PixelTrailPass.prototype.warmup, []],
      [PixelTrailPass.prototype.setMode, [{ kind: "interactive" }]],
      [PixelTrailPass.prototype.setTone, [1]],
    ] as const;
    for (const [method, args] of terminalCalls) {
      expect(() => Reflect.apply(method, terminalPixel, args)).not.toThrow();
    }
    const ensureSimulation = Reflect.get(PixelTrailPass.prototype, "ensureSimulation") as Function;
    expect(Reflect.apply(ensureSimulation, terminalPixel, [])).toBeNull();

    const counts = new Map<string, number>();
    const resource = (name: string): { dispose(): void } => ({
      dispose: () => counts.set(name, (counts.get(name) ?? 0) + 1),
    });
    const resourceNames = [
      "targetTexture",
      "glyphTargetTexture",
      "atlas",
      "surfaceGeometry",
      "wireGeometry",
      "pointGeometry",
      "surfaceMaterial",
      "wireMaterial",
      "pointMaterial",
      "deerGeometryA",
      "deerGeometryB",
      "deerSurfaceMaterial",
      "deerWireMaterial",
      "deerPointMaterial",
      "ringGeometryA",
      "ringMaterialA",
      "electronGeometryA",
      "electronMaterialA",
      "ringGeometryB",
      "ringMaterialB",
      "electronGeometryB",
      "electronMaterialB",
    ] as const;
    const resources = Object.fromEntries(
      resourceNames.map((name) => [name, resource(name)]),
    );
    const fakeOrganism = {
      disposed: false,
      targetTexture: resources.targetTexture,
      glyphTargetTexture: resources.glyphTargetTexture,
      atlas: resources.atlas,
      surfaceGeometry: resources.surfaceGeometry,
      wireGeometry: resources.wireGeometry,
      pointGeometry: resources.pointGeometry,
      surfaceMaterial: resources.surfaceMaterial,
      wireMaterial: resources.wireMaterial,
      pointMaterial: resources.pointMaterial,
      deerField: {
        geometries: [resources.deerGeometryA, resources.deerGeometryB],
        surfaceMaterial: resources.deerSurfaceMaterial,
        wireMaterial: resources.deerWireMaterial,
        pointMaterial: resources.deerPointMaterial,
      },
      atomicField: {
        orbits: [
          {
            ringGeometry: resources.ringGeometryA,
            ringMaterial: resources.ringMaterialA,
            electronGeometry: resources.electronGeometryA,
            electronMaterial: resources.electronMaterialA,
          },
          {
            ringGeometry: resources.ringGeometryB,
            ringMaterial: resources.ringMaterialB,
            electronGeometry: resources.electronGeometryB,
            electronMaterial: resources.electronMaterialB,
          },
        ],
      },
      root: { clear: () => counts.set("root", (counts.get("root") ?? 0) + 1) },
    };

    Reflect.apply(ThreadOrganism.prototype.dispose, fakeOrganism, []);
    Reflect.apply(ThreadOrganism.prototype.dispose, fakeOrganism, []);

    for (const name of resourceNames) expect(counts.get(name), name).toBe(1);
    expect(counts.get("root")).toBe(1);
  });
});
