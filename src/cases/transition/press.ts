/// <reference types="gsap" />

// One print grammar for both arrivals: the open and the handoff settlement lay
// the case down the same way (controller/view.ts keeps the one reveal
// decomposition for exactly this reason) and differ only in their clocks, so
// every tuned number arrives as a parameter here.

export type FoldReveal = {
  readonly at: number;
  readonly register: number;
  readonly delayOf: (index: number, target: unknown) => number;
};

// The fold cuts in whole and its register pass collapses (user-directed
// 2026-08-06 — every travelling reveal rejected): no positional travel, no
// sweeping edge, only the CMY plate shadows (--press) converging.
export function revealFold(
  current: gsap.core.Timeline,
  nodes: readonly HTMLElement[],
  phase: FoldReveal,
): void {
  current
    .set(nodes, { autoAlpha: 1, stagger: phase.delayOf }, phase.at)
    .to(nodes, {
      "--press": 0,
      duration: phase.register,
      ease: "power3.out",
      stagger: phase.delayOf,
    }, phase.at);
}

export type HeroPrint = {
  readonly at: number;
  readonly step: number;
  readonly register: number;
  readonly onPrint: (node: HTMLElement) => void;
};

// The hero blocks' register pass rides a proxy object: printReadout tweens the
// node itself with overwrite:true, which would kill a --press tween aimed at
// the node.
export function printHeroBlocks(
  current: gsap.core.Timeline,
  nodes: readonly HTMLElement[],
  phase: HeroPrint,
): void {
  nodes.forEach((node, index) => {
    const at = phase.at + index * phase.step;
    const plate = { misregister: 1 };
    current
      .set(node, { autoAlpha: 1 }, at)
      .call(() => phase.onPrint(node), [], at)
      .to(plate, {
        misregister: 0,
        duration: phase.register,
        ease: "power3.out",
        onUpdate: () => {
          node.style.setProperty("--press", plate.misregister.toFixed(3));
        },
      }, at);
  });
}
