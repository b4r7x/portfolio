import { gsap } from "gsap";
import {
  bindGlyphRoll,
  createDecode,
  type DecodeHandle,
  type GlyphRollHandle,
} from "../../shared/text-motion";
import {
  formatCmySnap,
  mountTitleGhosts,
  stampTitleFit,
} from "./title";
import { completeCaseCleanup } from "./construction";

export type CasePresentationHandle = {
  renderTitle(name: string): void;
  restampTitle(): void;
  activateMediaStep(index: number, stepCount: number): void;
  printReadout(block: HTMLElement): void;
  decodeMeta(): void;
  rollSourceMeta(node: HTMLElement): void;
  setTransitionProgress(progress: number): void;
  stopTransientMotion(): void;
  dispose(): void;
};

type CasePresentationOptions = {
  readonly title: HTMLHeadingElement;
  readonly meta: HTMLElement;
  readonly mediaStage: HTMLElement;
  readonly reducedMotion: MediaQueryList;
  readonly finePointer: MediaQueryList;
};

export function createCasePresentation(
  options: CasePresentationOptions,
): CasePresentationHandle {
  let metaDecode: DecodeHandle | null = null;
  const sourceMetaRolls = new Map<HTMLElement, GlyphRollHandle[]>();
  const printTweens = new Set<gsap.core.Tween>();
  let disposed = false;

  const stopTransientMotion = (): void => {
    const decode = metaDecode;
    const tweens = Array.from(printTweens);
    const rolls = Array.from(sourceMetaRolls.values()).flat();
    metaDecode = null;
    printTweens.clear();
    sourceMetaRolls.clear();
    completeCaseCleanup([
      () => decode?.stop(),
      ...tweens.map((tween) => () => tween.kill()),
      ...rolls.map((roll) => () => roll.dispose()),
    ]);
  };

  return {
    renderTitle(name): void {
      options.title.textContent = name;
      mountTitleGhosts(options.title, name);
      stampTitleFit(options.title);
    },
    restampTitle(): void {
      stampTitleFit(options.title);
    },
    activateMediaStep(index, stepCount): void {
      const count = Math.max(1, stepCount);
      options.mediaStage.style.setProperty("--active-step", String(index));
      options.mediaStage.style.setProperty("--step-count", String(count));
      options.mediaStage.style.setProperty(
        "--active-position",
        `${(index / Math.max(1, count - 1)) * 100}%`,
      );
    },
    printReadout(block): void {
      let tween: gsap.core.Tween;
      const release = (): void => { printTweens.delete(tween); };
      tween = gsap.fromTo(block, { "--print-y": 0 }, {
        "--print-y": 1,
        duration: 0.3,
        ease: "expo.out",
        overwrite: true,
        onComplete: release,
        onInterrupt: release,
      });
      printTweens.add(tween);
    },
    decodeMeta(): void {
      metaDecode ??= createDecode(options.meta, options.reducedMotion, { windowMs: 240 });
      metaDecode.decodeTo(options.meta.textContent ?? "");
    },
    rollSourceMeta(node): void {
      if (!sourceMetaRolls.has(node)) {
        sourceMetaRolls.set(
          node,
          Array.from(node.querySelectorAll<HTMLElement>("span"), (span) =>
            bindGlyphRoll(span, options.reducedMotion, { pinLabel: false })),
        );
      }
      node.dispatchEvent(new PointerEvent("pointerenter"));
    },
    setTransitionProgress(progress): void {
      options.title.style.setProperty(
        "--case-cmy",
        formatCmySnap(progress, options.reducedMotion.matches, options.finePointer),
      );
    },
    stopTransientMotion,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      stopTransientMotion();
    },
  };
}
