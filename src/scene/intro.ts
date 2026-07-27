import { gsap } from "gsap";

export type IntroChannels = {
  storm: number;
  assemble: number;
  pulse: number;
  print: number;
  reveal: number;
  impact: number;
};
export type IntroStartContext = {
  readonly mobile: boolean;
  readonly scrollY: number;
  readonly viewportHeight: number;
  readonly caseOpen: boolean;
  readonly domAlreadySettled: boolean;
};
export type IntroControllerOptions = {
  readonly root: HTMLElement;
  readonly inputTarget: Window;
  readonly reducedMotion: MediaQueryList;
  readonly channels: IntroChannels;
  readonly readStartContext: () => IntroStartContext;
  readonly pausePageScroll: () => void;
  readonly resumePageScroll: () => void;
  readonly requestFrame: () => void;
};
export type IntroControllerHandle = {
  start(): void;
  skip(): void;
  ownsScrollLock(): boolean;
  dispose(): void;
};

export function createIntroController(options: IntroControllerOptions): IntroControllerHandle {
  let timeline: gsap.core.Timeline | null = null;
  let locked = false;
  let fastForwarded = false;
  let disposed = false;

  const writeDom = (print: number, reveal: number): void => {
    options.root.style.setProperty("--hero-print", String(print));
    options.root.style.setProperty("--hero-reveal", String(reveal));
  };
  const publishFrame = (): void => {
    writeDom(options.channels.print, options.channels.reveal);
    options.requestFrame();
  };
  const preventTouchScroll = (event: Event): void => {
    event.preventDefault();
  };
  const removeInputs = (): void => {
    options.inputTarget.removeEventListener("wheel", skip);
    options.inputTarget.removeEventListener("touchstart", skip);
    options.inputTarget.removeEventListener("touchmove", preventTouchScroll);
  };
  const releaseLock = (): void => {
    if (!locked) return;
    locked = false;
    options.root.style.removeProperty("overflow");
    options.root.style.removeProperty("touch-action");
    removeInputs();
    options.resumePageScroll();
  };
  const settle = (): void => {
    timeline?.kill();
    timeline = null;
    Object.assign(options.channels, {
      storm: 1,
      assemble: 1,
      pulse: 0,
      print: 1,
      reveal: 1,
      impact: 0,
    });
    writeDom(1, 1);
    options.root.dataset.introState = "settled";
    releaseLock();
    options.requestFrame();
  };
  const acquireLock = (): void => {
    if (locked) return;
    locked = true;
    // overflow:hidden plus a stopped Lenis engine (syncTouch: false) still
    // leaves iOS free to pan the document natively; only a non-passive
    // touchmove preventDefault and inline touch-action: none actually pin
    // the viewport for the run.
    options.root.style.overflow = "hidden";
    options.root.style.touchAction = "none";
    options.pausePageScroll();
    options.inputTarget.addEventListener("wheel", skip, { passive: true });
    options.inputTarget.addEventListener("touchstart", skip, { passive: true });
    options.inputTarget.addEventListener("touchmove", preventTouchScroll, { passive: false });
  };
  function skip(): void {
    if (disposed || fastForwarded || timeline === null) return;
    fastForwarded = true;
    timeline.timeScale(4);
  }

  return {
    start(): void {
      if (disposed) return;
      const context = options.readStartContext();
      if (
        options.reducedMotion.matches
        || context.scrollY > context.viewportHeight * 0.2
        || context.caseOpen
      ) {
        settle();
        return;
      }
      fastForwarded = false;
      if (context.domAlreadySettled) {
        Object.assign(options.channels, {
          storm: 1,
          assemble: 0,
          pulse: 0,
          print: 1,
          reveal: 1,
          impact: 0,
        });
        writeDom(1, 1);
        acquireLock();
        timeline = gsap.timeline({ onUpdate: publishFrame, onComplete: settle });
        timeline.to(options.channels, { assemble: 1, duration: 1, ease: "expo.out" }, 0);
        return;
      }
      Object.assign(options.channels, {
        storm: 0,
        assemble: 0,
        pulse: 0,
        print: 0,
        reveal: 0,
        impact: 0,
      });
      writeDom(0, 0);
      options.root.dataset.introState = "storm";
      acquireLock();
      const printAt = context.mobile ? 4.75 : 5.06;
      const revealAt = context.mobile ? 4.95 : 5.65;
      timeline = gsap.timeline({ onUpdate: publishFrame, onComplete: settle });
      timeline.set(options.channels, { storm: 0, assemble: 0, pulse: 0, print: 0, reveal: 0, impact: 0 }, 0);
      timeline.to(options.channels, { storm: 1, duration: 1.35, ease: "power2.out" }, 0);
      timeline.to(options.channels, { assemble: 1, duration: 3.6, ease: "sine.inOut" }, 0.85);
      timeline.to(options.channels, { pulse: 1, duration: 0.2, ease: "sine.in" }, 4.6);
      timeline.to(options.channels, { pulse: 0, duration: 0.26, ease: "sine.out" }, 4.8);
      timeline.to(options.channels, { print: 1, duration: 0.9, ease: "power3.inOut" }, printAt);
      timeline.call(() => { options.root.dataset.introState = "printing"; }, undefined, printAt);
      timeline.to(options.channels, { impact: 1, duration: 0.05, ease: "power2.in" }, 5.87);
      timeline.to(options.channels, { impact: 0, duration: 0.38, ease: "back.out(2)" }, 5.92);
      timeline.to(options.channels, { reveal: 1, duration: 0.6, ease: "power2.out" }, revealAt);
    },
    skip,
    ownsScrollLock: (): boolean => locked,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      settle();
      removeInputs();
    },
  };
}
