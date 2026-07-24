import { clamp, smooth } from "../scalar-math";
import {
  type JourneyPinWindow,
  resetJourneyCopyMotion,
  resolveJourneyCopyMotion,
  resolveJourneyPageMotion,
  setJourneyPageWindows,
  setJourneyPinWindows,
} from "./copy-motion";
import { measureWorkStage, syncWorkBandTop, workBeatStart } from "../../shared/work-stage";

export type JourneyViewport = {
  readonly scrollY: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly maximumScroll: number;
  readonly mobile: boolean;
};
export type JourneyUpdate = {
  readonly scrollPosition: number;
  readonly introReveal: number;
  readonly mobile: boolean;
  readonly reducedMotion: boolean;
};
export type JourneyFrame = Readonly<{
  statePosition: number;
  copySettling: boolean;
  beatHolds: Readonly<{ about: number; instrument: number; work: number }>;
}>;
type JourneyControllerOptions = { readonly nodes: readonly HTMLElement[] };
export type JourneyControllerHandle = {
  measure(viewport: JourneyViewport): void;
  update(input: JourneyUpdate): JourneyFrame;
  reset(): void;
  dispose(): void;
};

const PIN_EDGE = 72;
const HYSTERESIS = 24;
const LOW_INSET = 176;
const HOLD_RUNWAY = 200;
const PIN_SELECTOR = ":scope > .work-intro__copy, :scope > .chapter-copy--profile, :scope > .chapter-copy--instrument, :scope > .chapter-copy--hero, :scope > .contact-runway > .chapter-copy--contact";

function documentOffsetTop(element: HTMLElement): number {
  let top = 0;
  let node: HTMLElement | null = element;
  while (node !== null) {
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return top;
}

export function createJourneyController(options: JourneyControllerOptions): JourneyControllerHandle {
  const copies = options.nodes.map((node) => {
    const copy = node.matches("[data-journey-copy]")
      ? node
      : node.querySelector<HTMLElement>("[data-journey-copy]");
    if (copy === null) throw new Error("Every journey moment needs one copy element.");
    return copy;
  });
  const profileCopy = copies.find((copy) => copy.classList.contains("chapter-copy--profile"));
  const statement = profileCopy?.querySelector<HTMLElement>(".profile-statement") ?? null;
  const record = profileCopy?.querySelector<HTMLElement>(".profile-record") ?? null;
  const profileIndex = profileCopy === undefined ? -1 : copies.indexOf(profileCopy);
  const anchors: number[] = [];
  const holds = new Map<"about" | "instrument" | "work", {
    rampInStart: number;
    engageLow: number;
    releaseHigh: number;
    rampOutEnd: number;
  }>();
  const frame = {
    statePosition: 0,
    copySettling: false,
    beatHolds: { about: 0, instrument: 0, work: 0 },
  };
  let pageWindowsActive = false;
  let disposed = false;

  const positionAt = (scrollY: number, index: number): number => {
    const anchor = anchors[index] ?? 0;
    if (scrollY < anchor) {
      const previous = anchors[index - 1] ?? anchor;
      return index - clamp((anchor - scrollY) / Math.max(1, anchor - previous));
    }
    const next = anchors[index + 1] ?? anchor;
    return index + clamp((scrollY - anchor) / Math.max(1, next - anchor));
  };
  const registerHold = (
    key: "about" | "instrument" | "work",
    low: number,
    high: number,
    index: number,
  ): void => {
    holds.set(key, {
      rampInStart: positionAt(low - HOLD_RUNWAY, index),
      engageLow: positionAt(low, index),
      releaseHigh: positionAt(high, index),
      rampOutEnd: positionAt(high + HOLD_RUNWAY, index),
    });
  };
  const holdWeight = (key: "about" | "instrument" | "work", position: number): number => {
    const window = holds.get(key);
    if (window === undefined) return 0;
    const up = smooth(clamp((position - window.rampInStart) / Math.max(1e-4, window.engageLow - window.rampInStart)));
    const down = 1 - smooth(clamp((position - window.releaseHigh) / Math.max(1e-4, window.rampOutEnd - window.releaseHigh)));
    return Math.min(up, down);
  };
  const clearStyles = (): void => {
    for (const element of [...copies, ...(statement !== null && record !== null ? [statement, record] : [])]) {
      element.style.removeProperty("opacity");
      element.style.removeProperty("transform");
      element.style.removeProperty("will-change");
      element.style.removeProperty("pointer-events");
    }
  };

  return {
    measure(viewport): void {
      if (disposed) return;
      const workStage = measureWorkStage();
      anchors.length = 0;
      options.nodes.forEach((node, index) => {
        if (index === 0) anchors.push(0);
        else if (index === options.nodes.length - 1) anchors.push(viewport.maximumScroll);
        else {
          const beat = workStage?.articles.indexOf(node) ?? -1;
          if (workStage !== null && beat !== -1) {
            anchors.push(clamp(workBeatStart(workStage, beat + 0.5), 0, viewport.maximumScroll));
          } else {
            const bounds = node.getBoundingClientRect();
            const fraction = viewport.mobile && node.id === "about" ? 0.66 : 0.5;
            anchors.push(clamp(viewport.scrollY + bounds.top + bounds.height * fraction - viewport.viewportHeight / 2, 0, viewport.maximumScroll));
          }
        }
      });
      const pinWindows = new Map<number, JourneyPinWindow>();
      const pageWindows = new Map<string, JourneyPinWindow>();
      holds.clear();
      options.nodes.forEach((node, index) => {
        if (workStage?.articles.includes(node) === true) return;
        const body = node.querySelector<HTMLElement>(PIN_SELECTOR);
        if (body === null) return;
        const style = getComputedStyle(body);
        if (style.position !== "sticky") return;
        // The sticky copy travels within its containing block, not the section:
        // the contact copy pins inside .contact-runway (row 1), while every other
        // beat's copy is a direct child, so the parent IS the section.
        const container = body.parentElement ?? node;
        const travel = container.offsetHeight - body.offsetHeight;
        if (travel <= (PIN_EDGE + HYSTERESIS) * 2) return;
        const pinStart = documentOffsetTop(body) - (Number.parseFloat(style.top) || 0);
        const inset = PIN_EDGE + HYSTERESIS;
        const lowInset = body.classList.contains("chapter-copy--profile")
          ? style.display === "grid" ? Math.max(inset, travel * 0.4) : inset
          : body.classList.contains("chapter-copy--hero") ? 0 : LOW_INSET;
        pinWindows.set(index, {
          releaseLow: positionAt(pinStart + lowInset - HYSTERESIS, index),
          engageLow: positionAt(pinStart + lowInset, index),
          engageHigh: positionAt(pinStart + travel - inset, index),
          releaseHigh: positionAt(pinStart + travel - PIN_EDGE, index),
        });
        if (body.classList.contains("chapter-copy--profile")) registerHold("about", pinStart + lowInset, pinStart + travel - PIN_EDGE, index);
        if (body.classList.contains("chapter-copy--instrument")) registerHold("instrument", pinStart + lowInset, pinStart + travel - PIN_EDGE, index);
        if (index === profileIndex && style.display === "grid") {
          pageWindows.set(`${index}:statement`, {
            releaseLow: positionAt(pinStart + lowInset - HYSTERESIS, index),
            engageLow: positionAt(pinStart + lowInset, index),
            engageHigh: positionAt(pinStart + travel * 0.68 - HYSTERESIS, index),
            releaseHigh: positionAt(pinStart + travel * 0.68, index),
          });
          pageWindows.set(`${index}:record`, {
            releaseLow: positionAt(pinStart + travel * 0.74 - HYSTERESIS, index),
            engageLow: positionAt(pinStart + travel * 0.74, index),
            engageHigh: positionAt(pinStart + travel - inset, index),
            releaseHigh: positionAt(pinStart + travel - PIN_EDGE, index),
          });
        }
      });
      if (workStage !== null) {
        const releaseInset = workStage.slice * 0.18;
        const engageInset = releaseInset + HYSTERESIS;
        workStage.articles.forEach((article, beat) => {
          const index = options.nodes.indexOf(article);
          if (index < 0) return;
          const start = workBeatStart(workStage, beat);
          pinWindows.set(index, {
            releaseLow: positionAt(start + releaseInset, index),
            engageLow: positionAt(start + engageInset, index),
            engageHigh: positionAt(start + workStage.slice - engageInset, index),
            releaseHigh: positionAt(start + workStage.slice - releaseInset, index),
          });
          if (beat === 0) registerHold("work", start + engageInset, start + workStage.slice - releaseInset, index);
        });
      }
      setJourneyPinWindows(pinWindows);
      setJourneyPageWindows(pageWindows);
      pageWindowsActive = pageWindows.size > 0;
      syncWorkBandTop(workStage);
    },
    update(input): JourneyFrame {
      let progress = 0;
      for (let index = 1; index < anchors.length; index += 1) {
        if (input.scrollPosition > anchors[index]) continue;
        progress = (index - 1 + clamp((input.scrollPosition - anchors[index - 1]) / Math.max(1, anchors[index] - anchors[index - 1]))) / (anchors.length - 1);
        break;
      }
      if (input.scrollPosition >= (anchors.at(-1) ?? 0)) progress = 1;
      const rawPosition = progress * (options.nodes.length - 1);
      const position = input.reducedMotion ? Math.round(rawPosition) : rawPosition;
      const interactiveIndex = Math.round(position);
      let settling = false;
      if (input.reducedMotion) clearStyles();
      else copies.forEach((copy, index) => {
        const motion = resolveJourneyCopyMotion(position, index, index === copies.length - 1);
        const opacity = index === 0 ? motion.opacity * input.introReveal : motion.opacity;
        settling ||= motion.settling;
        copy.style.opacity = opacity.toFixed(3);
        copy.style.transform = `translate3d(0, ${motion.offsetY.toFixed(2)}px, 0)`;
        copy.style.willChange = opacity > 0.002 && opacity < 0.998 ? "transform, opacity" : "auto";
        const workOwnsPointer = options.nodes[index]?.matches(".work-intro, .project") === true;
        if (!workOwnsPointer) {
          copy.style.pointerEvents = index === interactiveIndex && opacity >= 0.08
            ? "auto"
            : "none";
        }
      });
      if (!input.reducedMotion && pageWindowsActive && statement !== null && record !== null) {
        for (const [page, element] of [["statement", statement], ["record", record]] as const) {
          const motion = resolveJourneyPageMotion(position, profileIndex, page);
          settling ||= motion.settling;
          element.style.opacity = motion.opacity.toFixed(3);
          element.style.transform = `translate3d(0, ${motion.offsetY.toFixed(2)}px, 0)`;
          element.style.willChange = motion.opacity > 0.002 && motion.opacity < 0.998 ? "transform, opacity" : "auto";
          element.style.pointerEvents = motion.opacity < 0.08 ? "none" : "";
        }
      }
      frame.statePosition = position;
      frame.copySettling = settling;
      frame.beatHolds.about = input.mobile ? (pageWindowsActive ? holdWeight("about", position) : Math.round(position) === 1 ? 1 : 0) : 0;
      frame.beatHolds.instrument = input.mobile ? holdWeight("instrument", position) : 0;
      frame.beatHolds.work = input.mobile ? holdWeight("work", position) : 0;
      return frame;
    },
    reset(): void {
      resetJourneyCopyMotion();
      clearStyles();
      anchors.length = 0;
      holds.clear();
      pageWindowsActive = false;
      frame.statePosition = 0;
      frame.copySettling = false;
      frame.beatHolds.about = 0;
      frame.beatHolds.instrument = 0;
      frame.beatHolds.work = 0;
      setJourneyPinWindows(new Map());
      setJourneyPageWindows(new Map());
      syncWorkBandTop(null);
    },
    dispose(): void {
      if (disposed) return;
      this.reset();
      disposed = true;
    },
  };
}
