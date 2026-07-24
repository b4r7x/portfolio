import { gsap } from "gsap";
import type { CaseTransitionRequest, CaseTransitionResult } from "./request";

const OPEN_DURATION = 1.6;

export type OpenTransitionRuntime = {
  readonly reduced: () => boolean;
  readonly remember: (nodes: readonly (HTMLElement | null)[]) => void;
  readonly run: (
    terminal: number,
    build: (current: gsap.core.Timeline, duration: number, currentToken: number) => void,
    duration: number,
  ) => Promise<CaseTransitionResult>;
  readonly publish: (value: number) => void;
  setLandingTarget(title: HTMLHeadingElement): void;
};

function titleBounds(title: HTMLElement): DOMRect {
  const range = document.createRange();
  range.selectNodeContents(title);
  const bounds = range.getBoundingClientRect();
  return bounds.width > 0 && bounds.height > 0 ? bounds : title.getBoundingClientRect();
}

export function createOpenHandler(runtime: OpenTransitionRuntime) {
  return (request: CaseTransitionRequest): Promise<CaseTransitionResult> => {
    runtime.remember([
      request.sourceTitle,
      request.sourceMeta,
      request.nodes.title,
      request.nodes.meta,
      ...request.nodes.heroPrintNodes,
      ...request.nodes.foldRevealNodes,
      ...request.nodes.journeyCopyNodes,
      ...request.nodes.chromeNodes,
    ]);
    runtime.setLandingTarget(request.nodes.title);
    request.sourceTitle?.style.setProperty("visibility", "hidden");
    if (request.sourceMeta !== null) request.onRollSourceMeta(request.sourceMeta);

    const reduced = runtime.reduced();
    return runtime.run(1, (current, duration) => {
      const { nodes } = request;
      const heroStaged = duration > 0 ? [nodes.meta, ...nodes.heroPrintNodes] : [];
      const exitDelay = new Map<HTMLElement, number>();
      if (duration > 0 && request.anchorRect !== null) {
        const originX = request.anchorRect.left + request.anchorRect.width / 2;
        const originY = request.anchorRect.top + request.anchorRect.height / 2;
        nodes.journeyCopyNodes
          .map((node) => {
            const bounds = node.getBoundingClientRect();
            return {
              node,
              distance: Math.hypot(
                bounds.left + bounds.width / 2 - originX,
                bounds.top + bounds.height / 2 - originY,
              ),
            };
          })
          .sort((a, b) => a.distance - b.distance)
          .forEach(({ node }, rank) => exitDelay.set(node, rank * 0.045));
      }
      const exitSpan = Math.max(0, ...exitDelay.values());
      if (heroStaged.length > 0) gsap.set(heroStaged, { autoAlpha: 0 });
      runtime.publish(0);
      current
        .to({ value: 0 }, {
          value: 1,
          duration: request.immediate ? 0 : duration,
          ease: "none",
          onUpdate() {
            runtime.publish(this.targets()[0]?.value ?? 1);
          },
          onComplete: () => runtime.publish(1),
        }, 0)
        .fromTo(nodes.title, {
          opacity: 0,
          y: reduced ? 0 : 32,
        }, {
          opacity: 1,
          y: 0,
          duration: duration * 0.5,
          ease: "power3.out",
        }, duration * 0.22)
        .fromTo(nodes.foldRevealNodes, {
          autoAlpha: 0,
          y: reduced ? 0 : 24,
        }, {
          autoAlpha: 1,
          y: 0,
          duration: duration * 0.45,
          stagger: duration * 0.035,
          ease: "power3.out",
        }, duration * 0.38)
        .fromTo(nodes.journeyCopyNodes, {
          visibility: "visible",
          filter: "opacity(1)",
        }, {
          filter: "opacity(0)",
          duration: duration * 0.3,
          ease: "power2.out",
          immediateRender: true,
          stagger: (_index: number, target: unknown) =>
            target instanceof HTMLElement ? exitDelay.get(target) ?? 0 : 0,
        }, 0)
        .set(nodes.journeyCopyNodes, { clearProps: "filter,visibility" }, duration * 0.32 + exitSpan)
        .fromTo(nodes.chromeNodes, { autoAlpha: 0 }, {
          autoAlpha: 1,
          duration: duration * 0.3,
          ease: "power2.out",
          immediateRender: true,
        }, duration * 0.62)
        .set(nodes.chromeNodes, { clearProps: "opacity,visibility" }, duration);

      if (duration > 0) {
        nodes.heroPrintNodes.forEach((node, index) => {
          current.call(() => {
            gsap.set(node, { autoAlpha: 1 });
            request.onPrint(node);
          }, [], duration * 0.5 + index * 0.09);
        });
        current.call(() => {
          gsap.set(nodes.meta, { autoAlpha: 1 });
          request.onDecodeMeta();
        }, [], duration * 0.7);
      }
    }, request.immediate ? 0 : OPEN_DURATION);
  };
}

export { titleBounds };
