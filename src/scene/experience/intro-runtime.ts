import type { IntroStartContext } from "../intro";
import { createIntroController, type IntroChannels } from "../intro";
import { acquireScrollLock, type PageScrollLock } from "../../shared/page-scroll";

export class ExperienceIntro {
  readonly channels: IntroChannels = {
    storm: 0,
    assemble: 0,
    pulse: 0,
    print: 0,
    reveal: 0,
    impact: 0,
  };
  readonly controller;
  private scrollLock: PageScrollLock | null = null;

  constructor(
    reducedMotion: MediaQueryList,
    readStartContext: () => IntroStartContext,
    requestFrame: () => void,
  ) {
    this.controller = createIntroController({
      root: document.documentElement,
      inputTarget: window,
      reducedMotion,
      channels: this.channels,
      readStartContext,
      pausePageScroll: () => {
        this.scrollLock ??= acquireScrollLock();
      },
      resumePageScroll: () => {
        this.scrollLock?.release();
        this.scrollLock = null;
      },
      requestFrame,
    });
  }
}
