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
      // Settle before release, as two steps rather than one chained call: a
      // print carries the block's own opacity, so a tween stopped where it
      // stands would strand a hero paragraph half faded for the rest of the
      // case — nothing re-runs the print. Jumping
      // it to the end is also what the live reduced-motion switch owes the
      // reader: the registered state, instantly. The kills stay their own
      // guarded steps so a throw while settling one tween can never cost every
      // handle after it its release.
      ...tweens.map((tween) => () => { tween.progress(1); }),
      ...tweens.map((tween) => () => tween.kill()),
      ...rolls.map((roll) => () => roll.dispose()),
    ]);
  };

  return {
    // One text node, not a per-glyph span run (restored 2026-08-17, user
    // verdict on the entrance): the transitions reveal the whole name by
    // opacity, so nothing needs a per-glyph seat, and the single node keeps
    // kerning live and #case-title reading as the pure project name with no
    // aria-label shim.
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
    // The hero blocks arrive by ink, not by an edge (2026-08-17, the wipe
    // became a fade — the fourth surface to lose a travelling reveal, after the
    // registry plate, the system lane underline and the landing rail plate).
    // The block used to be drawn in top-to-bottom behind a sweep rule riding a
    // --print-y clip; that line raced the reader's own eye down copy they were
    // already reading. Fading up in place — no rise either (creative direction:
    // ink-only reveals — docs/portfolio-creative-direction.md) — keeps the
    // register pass (--press) as the only thing the reader tracks, and the
    // duration/ease are the wipe's own, so the arrival's rhythm against the
    // blades is unchanged.
    printReadout(block): void {
      let tween: gsap.core.Tween;
      const release = (): void => { printTweens.delete(tween); };
      tween = gsap.fromTo(block, { opacity: 0 }, {
        opacity: 1,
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
        formatCmySnap(progress, options.reducedMotion.matches),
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
