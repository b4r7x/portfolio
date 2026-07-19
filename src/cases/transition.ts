import { gsap } from "gsap";

const OPEN_DURATION = 1.6;
const CLOSE_DURATION = 0.92;
const ARRIVAL_DURATION = 0.9;

export type CaseTransitionRequest = {
  readonly anchorRect: DOMRectReadOnly | null;
  readonly immediate: boolean;
  readonly sourceTitle: HTMLElement | null;
  readonly sourceMeta: HTMLElement | null;
  readonly nodes: CaseTransitionNodes;
  readonly onPrint: (node: HTMLElement) => void;
  readonly onDecodeMeta: () => void;
  readonly onRollSourceMeta: (node: HTMLElement) => void;
};

export type CaseTransitionResult = "completed" | "cancelled";

export type CaseTransitionTargets = {
  readonly onProgress: (progress: number) => void;
};

export type CaseTransitionNodes = {
  readonly title: HTMLHeadingElement;
  readonly meta: HTMLElement;
  readonly heroPrintNodes: readonly HTMLElement[];
  readonly foldRevealNodes: readonly HTMLElement[];
  readonly journeyCopyNodes: readonly HTMLElement[];
  readonly chromeNodes: readonly HTMLElement[];
};

export type CaseArrivalTransitionRequest = {
  readonly sourceTitleRect: DOMRectReadOnly | null;
  readonly initialBodyScroll: number;
  readonly nodes: Readonly<{
    content: HTMLElement;
    title: HTMLHeadingElement;
    revealNodes: readonly HTMLElement[];
    chromeNodes: readonly HTMLElement[];
  }>;
  readonly onBodyScroll: (value: number) => void;
};

export type CaseTransitionInspection = {
  readonly progress: number;
  readonly landingError: number;
  readonly timeline: gsap.core.Timeline | null;
};

export type CaseTransitionHandle = {
  open(request: CaseTransitionRequest): Promise<CaseTransitionResult>;
  close(request: CaseTransitionRequest): Promise<CaseTransitionResult>;
  settleHandoff(request: CaseArrivalTransitionRequest): Promise<CaseTransitionResult>;
  setReduced(value: boolean): void;
  inspect(): CaseTransitionInspection;
  cancel(): void;
  dispose(): void;
};

type ActiveTransition = {
  readonly token: number;
  readonly terminal: number;
  readonly resolve: (result: CaseTransitionResult) => void;
};

function titleBounds(title: HTMLElement): DOMRect {
  const range = document.createRange();
  range.selectNodeContents(title);
  const bounds = range.getBoundingClientRect();
  return bounds.width > 0 && bounds.height > 0 ? bounds : title.getBoundingClientRect();
}

export function createCaseTransition(targets: CaseTransitionTargets): CaseTransitionHandle {
  let timeline: gsap.core.Timeline | null = null;
  let active: ActiveTransition | null = null;
  let token = 0;
  let reduced = false;
  let disposed = false;
  let progress = 0;
  let landingTarget: DOMRectReadOnly | null = null;
  let landingTitle: HTMLHeadingElement | null = null;
  const styleBaselines = new Map<HTMLElement, string | null>();

  const remember = (nodes: readonly (HTMLElement | null)[]): void => {
    for (const node of nodes) {
      if (node !== null && !styleBaselines.has(node)) {
        styleBaselines.set(node, node.getAttribute("style"));
      }
    }
  };

  const rollback = (): void => {
    cancel();
    for (const [node, style] of styleBaselines) {
      if (style === null) node.removeAttribute("style");
      else node.setAttribute("style", style);
    }
    styleBaselines.clear();
    publish(0);
  };

  const publish = (value: number): void => {
    progress = Math.min(1, Math.max(0, value));
    targets.onProgress(progress);
  };

  const finish = (currentToken: number, result: CaseTransitionResult): void => {
    if (active?.token !== currentToken) return;
    const current = active;
    active = null;
    timeline = null;
    current.resolve(result);
  };

  const cancel = (): void => {
    token += 1;
    timeline?.kill();
    timeline = null;
    const current = active;
    active = null;
    current?.resolve("cancelled");
  };

  const run = (
    terminal: number,
    build: (current: gsap.core.Timeline, duration: number, currentToken: number) => void,
    duration: number,
  ): Promise<CaseTransitionResult> => {
    cancel();
    if (disposed) return Promise.resolve("cancelled");
    const currentToken = ++token;

    return new Promise((resolve) => {
      active = { token: currentToken, terminal, resolve };
      const current = gsap.timeline({
        defaults: { overwrite: "auto" },
        onComplete: () => finish(currentToken, "completed"),
      });
      timeline = current;
      build(current, reduced ? 0 : duration, currentToken);
    });
  };

  const open = (request: CaseTransitionRequest): Promise<CaseTransitionResult> => {
    remember([
      request.sourceTitle,
      request.sourceMeta,
      request.nodes.title,
      request.nodes.meta,
      ...request.nodes.heroPrintNodes,
      ...request.nodes.foldRevealNodes,
      ...request.nodes.journeyCopyNodes,
      ...request.nodes.chromeNodes,
    ]);
    landingTitle = request.nodes.title;
    landingTarget = titleBounds(request.nodes.title);
    request.sourceTitle?.style.setProperty("visibility", "hidden");
    if (request.sourceMeta !== null) request.onRollSourceMeta(request.sourceMeta);

    return run(1, (current, duration) => {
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
      publish(0);
      current
        .to({ value: 0 }, {
          value: 1,
          duration: request.immediate ? 0 : duration,
          ease: "none",
          onUpdate() {
            publish(this.targets()[0]?.value ?? 1);
          },
          onComplete: () => publish(1),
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

  const close = (request: CaseTransitionRequest): Promise<CaseTransitionResult> =>
    (remember([
      request.sourceTitle,
      request.nodes.title,
      ...request.nodes.foldRevealNodes,
      ...request.nodes.journeyCopyNodes,
      ...request.nodes.chromeNodes,
    ]), run(0, (current, duration) => {
      current
        .to({ value: progress }, {
          value: 0,
          duration,
          ease: "none",
          onUpdate() {
            publish(this.targets()[0]?.value ?? 0);
          },
          onComplete: () => publish(0),
        }, 0)
        .to(request.nodes.foldRevealNodes, {
          autoAlpha: 0,
          y: reduced ? 0 : 14,
          duration: duration * 0.3,
          ease: "power2.in",
        }, 0)
        .to(request.nodes.title, {
          autoAlpha: 0,
          y: reduced ? 0 : 14,
          duration: duration * 0.35,
          ease: "power2.in",
        }, 0)
        .call(() => request.sourceTitle?.style.removeProperty("visibility"), [], duration * 0.4)
        .fromTo(request.nodes.journeyCopyNodes, {
          visibility: "visible",
          filter: "opacity(0)",
        }, {
          filter: "opacity(1)",
          duration: duration * 0.45,
          ease: "power2.out",
          immediateRender: true,
        }, duration * 0.5)
        .to(request.nodes.chromeNodes, {
          autoAlpha: 0,
          duration: duration * 0.22,
          ease: "power2.in",
        }, 0);
    }, CLOSE_DURATION));

  const settleHandoff = (request: CaseArrivalTransitionRequest): Promise<CaseTransitionResult> =>
    (remember([
      request.nodes.content,
      request.nodes.title,
      ...request.nodes.revealNodes,
      ...request.nodes.chromeNodes,
    ]), run(1, (current, duration) => {
      const targetBounds = titleBounds(request.nodes.title);
      const sourceBounds = request.sourceTitleRect;
      const titleStart = sourceBounds !== null
        ? {
            x: sourceBounds.left - targetBounds.left,
            y: sourceBounds.top - targetBounds.top,
            scaleX: sourceBounds.width / Math.max(1, targetBounds.width),
            scaleY: sourceBounds.height / Math.max(1, targetBounds.height),
          }
        : { x: 0, y: 18, scaleX: 0.88, scaleY: 0.88 };
      const scroll = { value: request.initialBodyScroll };
      current
        .set(request.nodes.content, { clearProps: "opacity" }, 0)
        .fromTo(request.nodes.title, {
          ...titleStart,
          autoAlpha: 1,
          transformOrigin: "0 0",
        }, {
          x: 0,
          y: 0,
          scaleX: 1,
          scaleY: 1,
          duration: duration * 0.72,
          ease: "expo.inOut",
        }, 0)
        .fromTo(request.nodes.revealNodes, { autoAlpha: 0, y: 24 }, {
          autoAlpha: 1,
          y: 0,
          duration: duration * 0.5,
          stagger: duration * 0.04,
          ease: "power3.out",
        }, duration * 0.2)
        .fromTo(request.nodes.chromeNodes, { autoAlpha: 0 }, {
          autoAlpha: 1,
          duration: duration * 0.3,
          ease: "power2.out",
          immediateRender: true,
        }, duration * 0.5)
        .set(request.nodes.chromeNodes, { clearProps: "opacity,visibility" }, duration)
        .to(scroll, {
          value: 0,
          duration,
          ease: "power3.inOut",
          onUpdate: () => request.onBodyScroll(scroll.value),
          onComplete: () => request.onBodyScroll(0),
        }, 0);
    }, ARRIVAL_DURATION));

  return {
    open,
    close,
    settleHandoff,
    setReduced(value) {
      reduced = value;
      if (!value || active === null) return;
      const current = active;
      timeline?.progress(1);
      timeline?.kill();
      timeline = null;
      publish(current.terminal);
      if (active?.token === current.token) {
        active = null;
        current.resolve("completed");
      }
    },
    inspect() {
      let landingError = 0;
      if (landingTarget !== null && landingTitle !== null) {
        const bounds = titleBounds(landingTitle);
        landingError = Math.hypot(
          bounds.left + bounds.width / 2 - (landingTarget.left + landingTarget.width / 2),
          bounds.top + bounds.height / 2 - (landingTarget.top + landingTarget.height / 2),
        );
      }
      return { progress, landingError, timeline };
    },
    cancel,
    dispose() {
      if (disposed) return;
      disposed = true;
      rollback();
      landingTitle = null;
      landingTarget = null;
    },
  };
}
