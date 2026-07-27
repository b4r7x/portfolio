import { PROJECTS } from "../../../shared/projects";
import { scrollToPosition } from "../../../shared/page-scroll";
import { measureWorkStage, workBeatLanding, workBeatStart } from "../../../shared/work-stage";
import { createScrollRail } from "../scroll-rail";
import { completeCleanup, type PrimaryFailure } from "../cleanup";
import type { MaterialPreviewMode } from "../../../shared/material-preview";

type DisposableHandle = { dispose(): void };

type IndexTarget = "top" | "about" | "work" | "contact";

type ChromeState = {
  readonly section: string;
  readonly mode: string;
  readonly indexTarget: IndexTarget;
};

const JOURNEY_STATES = [
  { section: "index", mode: "glyphs", indexTarget: "top" },
  { section: "about", mode: "solid", indexTarget: "about" },
  { section: "form", mode: "wire", indexTarget: "about" },
  { section: "work", mode: "points", indexTarget: "work" },
  ...PROJECTS.map((project) => ({
    section: project.name,
    mode: project.visual.chromeMode,
    indexTarget: "work" as const,
  })),
  { section: "contact", mode: "glyphs", indexTarget: "contact" },
] satisfies readonly ChromeState[];

// A section's DOCUMENT-flow top, summed up the offsetParent chain. offsetTop
// is transform-immune (journey transforms never shift it) but NOT sticky-
// immune: Chrome reports a stuck box at its displaced position, so the walk is
// only safe when nothing on the chain is sticky. The contact section's chain
// is plain flow; sticky bodies themselves are measured from their non-sticky
// container instead (scene/journey/controller.ts pinStart).
function documentOffsetTop(element: HTMLElement): number {
  let top = 0;
  let node: HTMLElement | null = element;
  while (node !== null) {
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return top;
}

function measureJourney(nodes: readonly HTMLElement[]): readonly number[] {
  const maximum = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  // ONE pinned work stage: the grid-stacked project articles all read the
  // same container box, so their anchors live on the container's time axis —
  // the same rule as scene/experience.ts measureJourney.
  const workStage = measureWorkStage();
  return nodes.map((node, index) => {
    if (index === 0) return 0;
    if (index === nodes.length - 1) return maximum;
    if (workStage !== null) {
      const beat = workStage.articles.indexOf(node);
      if (beat !== -1) {
        return Math.min(maximum, Math.max(0, workBeatStart(workStage, beat + 0.5)));
      }
    }
    const bounds = node.getBoundingClientRect();
    const center = window.scrollY + bounds.top + bounds.height / 2 - window.innerHeight / 2;
    return Math.min(maximum, Math.max(0, center));
  });
}

function closestJourneyIndex(scrollY: number, anchors: readonly number[]): number {
  let closestIndex = 0;
  let closestDistance = Number.POSITIVE_INFINITY;
  anchors.forEach((anchor, index) => {
    const distance = Math.abs(anchor - scrollY);
    if (distance >= closestDistance) return;
    closestIndex = index;
    closestDistance = distance;
  });
  return closestIndex;
}

// Beat sections rest wherever a landing puts them: --beat is a pure scroll
// scrub, so an edge landing is a stable half-printed composition. Land a
// third into the beat instead — the same dial the work directory uses
// (app/work/controller.ts beatLandingFor). #work resolves to the intro, beat 0 of
// the ONE pinned stage; #project-* articles are stage beats themselves. The
// private sticky-travel math below only serves the static fallback layout.
export function beatLanding(destination: HTMLElement): number | null {
  const host = destination.matches(".project, .work-intro")
    ? destination
    : destination.querySelector<HTMLElement>(".work-intro");
  if (host === null) return null;
  const workStage = measureWorkStage();
  if (workStage !== null) {
    const beat = workStage.articles.indexOf(host);
    if (beat !== -1) return workBeatLanding(workStage, beat);
  }
  const body = host.querySelector<HTMLElement>(".project__body, .work-intro__copy");
  if (body === null) return null;
  const offset = Number.parseFloat(getComputedStyle(body).top) || 0;
  const travel = host.offsetHeight - body.offsetHeight;
  if (travel <= 1) return null;
  return window.scrollY + host.getBoundingClientRect().top - offset + travel * 0.35;
}

export type JourneyStateTargets = {
  readonly root: HTMLElement;
  readonly section: HTMLElement;
  readonly mode: HTMLElement;
  readonly contact: HTMLElement;
  readonly indexLinks: readonly HTMLAnchorElement[];
  readonly indexNow: HTMLElement;
  readonly journeyNodes: readonly HTMLElement[];
};

export type JourneyStateHandle = DisposableHandle & {
  remeasureAnchors(): void;
  updateFromScroll(materialModeOverride: MaterialPreviewMode | null): void;
  updateRootRail(): void;
};

export function validateJourneyNodes(journeyNodes: readonly HTMLElement[]): void {
  if (journeyNodes.length !== JOURNEY_STATES.length) {
    throw new Error("Journey state and node counts differ.");
  }
}

export function startJourneyState(targets: JourneyStateTargets): JourneyStateHandle {
  const { root, section, mode, contact, indexLinks, indexNow, journeyNodes } = targets;

  let anchors = measureJourney(journeyNodes);
  let activeIndex = -1;
  let lastModeText: string | null = null;
  let lastIndexNow: string | null = null;
  let lastChromeNamed = false;

  const scrollLimit = (): number =>
    Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  let rootRail: ReturnType<typeof createScrollRail> | null = null;
  let disposed = false;
  const syncRootTicks = (): void => {
    const limit = scrollLimit();
    const ratios = anchors.map((anchor) => anchor / limit);
    // The contact anchor is pinned to max scroll for the journey math (see
    // measureJourney); the rail tick instead marks where the contact section
    // begins in the document, read from transform-immune offset geometry.
    ratios[ratios.length - 1] = documentOffsetTop(contact) / limit;
    rootRail?.setTicks(ratios);
  };
  const remeasureAnchors = (): void => {
    anchors = measureJourney(journeyNodes);
    syncRootTicks();
  };

  const updateFromScroll = (override: MaterialPreviewMode | null): void => {
    const nextIndex = closestJourneyIndex(window.scrollY, anchors);
    if (nextIndex !== activeIndex) {
      activeIndex = nextIndex;
      const state = JOURNEY_STATES[nextIndex];
      section.textContent = state.section;
      indexLinks.forEach((link) => {
        if (link.dataset.indexTarget === state.indexTarget) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    }
    const journeyMode = JOURNEY_STATES[nextIndex].mode;
    const modeText = override ?? journeyMode;
    if (modeText !== lastModeText) {
      lastModeText = modeText;
      mode.textContent = modeText;
    }
    const indexNowText = `+ ${JOURNEY_STATES[nextIndex].section} / ${modeText}`;
    if (indexNowText !== lastIndexNow) {
      lastIndexNow = indexNowText;
      indexNow.textContent = indexNowText;
    }

    const chromeNamed = window.scrollY > window.innerHeight * 0.32;
    if (chromeNamed !== lastChromeNamed) {
      lastChromeNamed = chromeNamed;
      if (chromeNamed) {
        root.dataset.chromeName = "human";
      } else {
        delete root.dataset.chromeName;
      }
    }
  };

  const dispose = (primaryFailure?: PrimaryFailure): void => {
    if (disposed) {
      if (primaryFailure !== undefined) throw primaryFailure.error;
      return;
    }
    disposed = true;
    completeCleanup([() => rootRail?.dispose()], primaryFailure);
  };

  try {
    rootRail = createScrollRail(document.body, "root", {
      getScroll: () => window.scrollY,
      getLimit: scrollLimit,
      getHeight: () => window.innerHeight,
      setScroll: (top) => scrollToPosition(top, { immediate: true }),
    });
    syncRootTicks();

    return {
      remeasureAnchors,
      updateFromScroll,
      updateRootRail: () => rootRail?.update(),
      dispose: () => dispose(),
    };
  } catch (error: unknown) {
    dispose({ error });
    throw error;
  }
}
