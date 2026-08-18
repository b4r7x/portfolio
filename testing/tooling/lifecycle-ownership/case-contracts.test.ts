import ts from "typescript";
import { describe, expect, test } from "vitest";
import type { CaseMotion } from "../../../src/shared/case-motion";
import { moduleText } from "./module-source";
import {
  classMethodBody,
  declaredClass,
  expectOrdered,
  functionSignature,
  functionText,
  normalized,
  publicMethodSignatures,
  typeAlias,
  typeLiteralMembers,
} from "./source";

describe("cross-domain contract ownership", () => {
  test("case child handles expose exact signatures", () => {
    expect(typeLiteralMembers(typeAlias("src/cases/content/controller.ts", "CaseContentHandle").type)).toEqual([
      "render(project: PortfolioProject): void;",
      "setReduced(value: boolean): void;",
      "handleScroll(scrollTop: number): void;",
      // The orient readout has one writer. The open's title flight borrows it
      // through this pair instead of racing the section observer per frame.
      "holdOrient(index: string, label: string): void;",
      "releaseOrient(): void;",
      "reset(): void;",
      "dispose(): void;",
    ]);
    expect(typeLiteralMembers(typeAlias("src/cases/media/controller.ts", "CaseMediaHandle").type)).toEqual([
      "render(project: PortfolioProject): void;",
      "start(): void;",
      "release(): void;",
      "pause(): void;",
      "setActiveStep(index: number): void;",
      "setReduced(value: boolean): void;",
      "dispose(): void;",
    ]);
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
    expect(typeLiteralMembers(typeAlias("src/cases/transition/request.ts", "CaseTransitionHandle").type)).toEqual([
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
    const content = moduleText("src/cases/content/controller.ts");
    const controller = moduleText("src/cases/controller/children.ts");
    const optionBlock = content.match(/export type CaseContentOptions = \{([\s\S]*?)\n\};/)?.[1] ?? "";
    const optionKeys = Array.from(optionBlock.matchAll(/readonly (\w+):/g), (match) => match[1]);
    expect(optionKeys).toEqual(["root", "reducedMotion", "registry", "systemSteps", "rail"]);
    const callBlock = controller.match(/content = createCaseContent\(\{([\s\S]*?)\n    \}\);/)?.[1] ?? "";
    const callKeys = Array.from(callBlock.matchAll(/^\s+(\w+)(?::|,)/gm), (match) => match[1]);
    expect(callKeys).toEqual(["root", "reducedMotion", "registry", "systemSteps", "rail"]);
    expect(callBlock).toContain("root: elements.view");
    expect(content).not.toMatch(/document\.(?:querySelector|getElementById)|options\.root\.(?:parentElement|parentNode|closest)/);
    for (const path of ["src/cases/content/registry.ts", "src/cases/content/system-steps.ts"]) {
      expect(moduleText(path)).not.toMatch(/parentElement|previousElementSibling|nextElementSibling/);
    }
    expect(content.match(/options\.registry\.setReduced\(value\)/g)).toHaveLength(1);
    expect(content.match(/options\.systemSteps\.setReduced\(value\)/g)).toHaveLength(1);
  });

  test("case controller alone owns navigation transaction", () => {
    const children = [
      "src/cases/content/controller.ts",
      "src/cases/content/rail.ts",
      "src/cases/content/registry.ts",
      "src/cases/content/system-steps.ts",
      "src/cases/media.ts",
      "src/cases/handoff.ts",
      "src/cases/transition.ts",
    ].map(moduleText).join("\n");
    expect(children).not.toMatch(/history\.|\.focus\(/);
    expect(moduleText("src/cases/controller.ts")).toMatch(/history\.|\.focus\(/);
  });

  test("case controller preserves open and close choreography order", () => {
    // The FLIP source rects are measured BEFORE the view unhides (2026-08-06):
    // data-case-open puts overflow:hidden on the root, which unsticks every
    // pinned landing body and displaces the clicked card by whole beats, so a
    // capture after the unhide flies from the wrong origin. That ordering is
    // the invariant — the rest of the sequence follows it.
    const open = classMethodBody("src/cases/controller.ts", "CaseController", "open");
    expectOrdered(open, [
      "this.activeProject = slug",
      "const sourceTitle",
      "this.view.hidden = false",
      "this.title.focus",
      "this.projectPresentation.attachMedia(project)",
      "this.transition.open(request)",
    ]);

    const close = classMethodBody("src/cases/controller.ts", "CaseController", "close");
    const transition = close.indexOf("this.transition.close(request).then");
    expect(transition).toBeGreaterThan(-1);
    for (const effect of [
      "this.view.hidden = true",
      "this.projectPresentation.releaseMedia()",
      "this.activeProject = null",
      "this.releasePageScrollLock()",
    ]) expect(close.lastIndexOf(effect), effect).toBeGreaterThan(transition);
  });

  test("transition request boundary refreshes dynamic nodes and source metadata", () => {
    const request = functionText(
      "src/cases/controller/transition-request.ts",
      "createCaseTransitionRequest",
    );
    // The reveal split lives in ONE seam both the open request and the
    // handoff settlement build from; the fresh-per-call DOM query moved
    // there with it.
    expect(request).toContain("splitCaseRevealNodes(elements)");
    expect(functionText("src/cases/controller/view.ts", "splitCaseRevealNodes"))
      .toContain("elements.content.querySelectorAll");
    expect(request).toContain("document.querySelectorAll");
    expect(request).toMatch(/heroPrintNodes[\s\S]*foldRevealNodes[\s\S]*journeyCopyNodes[\s\S]*chromeNodes/u);
    expect(request).toMatch(/options\.trigger\s+\?\.querySelector<HTMLElement>\("\.project__meta"\)/u);
    expect(functionText("src/cases/transition.ts", "createCaseTransition"))
      .not.toMatch(/parentElement|previousElementSibling|nextElementSibling/u);
  });

  test("case transaction completions reject stale tokens", () => {
    const settle = classMethodBody("src/cases/controller.ts", "CaseController", "settleHandoff");
    expect(settle).toContain("token === this.transactionToken && !this.disposed");
    // The swap itself is a deferred completion — fired from inside the cut's
    // hold — so it carries its own stale-token rejection.
    const swap = classMethodBody("src/cases/controller.ts", "CaseController", "performHandoffSwap");
    expect(swap).toContain("token !== this.transactionToken || this.disposed");
    // The handoff reset lives in the covered swap and ONLY there: a
    // completion-time reset aborted any next-case commit started during the
    // release (the reset bumps the module's async generation).
    const settlement = functionText("src/cases/controller/handoff-settlement.ts", "settleCaseHandoff");
    expect(settlement).not.toContain("options.handoff.reset()");
    expect(swap).toContain("this.handoff.reset()");
    const transition = functionText("src/cases/transition.ts", "createCaseTransition");
    expect(transition).toContain("if (active?.token !== currentToken) return");
    expect(transition).toContain('current?.resolve("cancelled")');
  });

  test("optional case enhancement receives and replays its complete boundary", () => {
    const load = moduleText("src/cases/controller/enhancement-lifecycle.ts");
    for (const key of [
      "finePointer", "paperEdges", "ambientCanvas", "drainCanvas", "mediaRoot",
      "mediaCaption", "title",
    ]) expect(load, key).toMatch(new RegExp(`\\b${key}\\b`, "u"));
    for (const key of ["origin", "viewport", "scrollTop", "titlePath"]) {
      expect(moduleText("src/cases/controller/project-presentation.ts"), key)
        .toMatch(new RegExp(`\\b${key}\\b`, "u"));
    }

    const measure = functionText("src/cases/controller/enhancement.ts", "measureEnhancementViewport");
    expect(measure).toContain("fig.top + view.scrollTop");
    expect(measure).toContain("new DOMRectReadOnly");

    const swap = classMethodBody("src/cases/controller.ts", "CaseController", "performHandoffSwap");
    expectOrdered(swap, [
      "this.enhancement.close()",
      "this.projectPresentation.render(project)",
      "this.projectPresentation.attachMedia(project)",
      "this.enhancement.open(project, context, token)",
    ]);
    const replay = moduleText("src/cases/controller/enhancement-lifecycle.ts");
    expect(replay).toMatch(/target\.setReduced[\s\S]*?target\.open\(context\)[\s\S]*?target\.resize\(pendingViewport\)[\s\S]*?target\.setScrollTop[\s\S]*?target\.setTransitionProgress/u);
    expect(load).toMatch(/catch \{\s+return;\s+\}/u);
    expect(load).not.toMatch(/caseContent\.dispose|caseMedia\.dispose|handoff\.dispose/u);
  });

  test("step change reaches media only through controller port", () => {
    const controller = moduleText("src/cases/controller/children.ts");
    const presentation = moduleText("src/cases/controller/presentation.ts");
    expect(controller).toMatch(/onStepChanged: \(index\) => \{[\s\S]*?createdMedia\.setActiveStep\(index\)[\s\S]*?presentation\.activateMediaStep/u);
    expect(controller).toContain("createdMedia.setActiveStep(index)");
    expect(presentation).not.toContain("caseMedia");
    expect(moduleText("src/cases/content/system-steps.ts")).not.toContain("caseMedia");
  });

  test("handoff emits progress and commit intent but never navigates", () => {
    const handoff = moduleText("src/cases/handoff.ts");
    expect(handoff).toContain("options.onProgress(");
    expect(handoff).toContain("options.onCommitIntent(");
    expect(handoff).not.toMatch(/history\.|location\.|\.focus\(/);
  });

  test("case dispose releases children in reverse ownership order", () => {
    const dispose = classMethodBody("src/cases/controller.ts", "CaseController", "dispose");
    const order = ["this.handoff.dispose()", "this.caseMedia.dispose()", "this.caseContent.dispose()"];
    expect(dispose.indexOf(order[0] ?? "")).toBeLessThan(dispose.indexOf(order[1] ?? ""));
    expect(dispose.indexOf(order[1] ?? "")).toBeLessThan(dispose.indexOf(order[2] ?? ""));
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
    expect(moduleText("src/shared/case-motion.ts")).not.toMatch(/handoffTo|handoffProgress|handoff\?:/);
  });

  test("case transition ownership boundary does not discover document-global roots (source-anchor)", () => {
    const transitionSource = moduleText("src/cases/transition.ts");
    expect(transitionSource).not.toMatch(/document\.(?:querySelector|getElementById)\s*\(/);
  });
});
