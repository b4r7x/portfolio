import {
  LANDING_FRACTION,
  measureWorkStage,
  workBeatLanding,
  workBeatStart,
} from "../../../shared/work-stage";
import {
  RAIL_ENTRIES,
  railReadout,
  startSectionRail,
  type SectionRailHandle,
} from "./section-rail";
import { completeCleanup, type PrimaryFailure } from "../cleanup";
import type { MaterialPreviewMode } from "../../../shared/material-preview";

type DisposableHandle = { dispose(): void };

// Mirrors the scene's record page window (its low page engages at travel *
// 0.74) so a #record deep link arrives on the page it names.
const RECORD_PAGE_FRACTION = 0.74;
// The landing clears that split rather than resting on it: a landing on the
// boundary is one subpixel of layout away from the statement page the scene
// shows above it, and the scroller settles on whole pixels.
const RECORD_RELEASE_PX = 24;
// The app-side twin of the scene's pin selector: the sticky body each chapter
// composes inside. Contact composes one level deeper, inside its runway. The
// hero's body is deliberately absent so the hero misses and keeps the document
// top as its landing — #top is also the site-mark and the footer "Back to
// top", the same special case the scene makes for it.
const CHAPTER_PIN_SELECTOR = [
  ":scope > .chapter-copy--profile",
  ":scope > .chapter-copy--instrument",
  ":scope > .contact-runway > .chapter-copy--contact",
].join(", ");

// A section's DOCUMENT-flow top, summed up the offsetParent chain. offsetTop
// is transform-immune (journey transforms never shift it) but NOT sticky-
// immune: Chrome reports a stuck box at its displaced position, so the walk is
// only safe when nothing on the chain is sticky. Chapter sections and their
// runways are plain flow; the sticky bodies inside them are measured from
// that non-sticky container instead (scene/journey/controller.ts pinStart).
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

// Where a sticky body rests `fraction` of the way through the travel its
// plain-flow container gives it: the container's document top, less the
// body's stuck offset, plus that share of the travel (plus `release`, for a
// landing that has to clear a split rather than rest on it). The body's own
// rect is meaningless mid-pin, so the split is derived from the travel — the
// same shape the scene's page windows use. Null when the body is not
// actually travelling (static fallback, no-JS).
function stickyTravelLanding(
  container: HTMLElement,
  body: HTMLElement,
  fraction: number,
  release = 0,
): number | null {
  const travel = container.offsetHeight - body.offsetHeight;
  if (travel <= 1) return null;
  const offset = Number.parseFloat(getComputedStyle(body).top) || 0;
  return documentOffsetTop(container) - offset + travel * fraction + release;
}

// #record is the only addressable copy page — the statement page carries no
// id, so hash navigation can never resolve a destination inside it — hence the
// record fraction is the only one this landing needs. The page is a child of
// the sticky profile copy inside its section.
function copyPageLanding(page: HTMLElement): number | null {
  const body = page.parentElement;
  const section = body?.parentElement ?? null;
  if (body === null || section === null) return null;
  return stickyTravelLanding(section, body, RECORD_PAGE_FRACTION, RECORD_RELEASE_PX);
}

// Chapter fragments land where the composition is composed, not on the
// section edge — the edge is pin travel 0, where the copy is still released.
function pinnedChapterLanding(section: HTMLElement): number | null {
  const body = section.querySelector<HTMLElement>(CHAPTER_PIN_SELECTOR);
  if (body === null) return null;
  if (getComputedStyle(body).position !== "sticky") return null;
  const container = body.parentElement;
  if (container === null) return null;
  return stickyTravelLanding(container, body, LANDING_FRACTION);
}

// The landing for every addressable fragment; null only where the section
// edge is the right rest (the hero, an unknown pin, a body that is not
// travelling), so callers fall back to the destination itself. Four kinds:
// - #ending: the ending has no in-flow box (viewport-pinned header, fixed
//   footer), so its landing IS the document end — the same scalar
//   measureJourney pins the contact anchor to;
// - #record, the copy page: the record split inside the profile pin;
// - #about / #form / #contact chapters: a third into their pin travel;
// - #work and #project-*: a third into the beat — --beat is a pure scroll
//   scrub, so an edge landing is a stable half-printed composition, and this
//   is the dial the work directory uses (app/work/controller.ts
//   beatLandingFor). #work resolves to the intro, beat 0 of the ONE pinned
//   stage; #project-* articles are stage beats themselves; the sticky-travel
//   fallback only serves the static layout.
export function fragmentLanding(destination: HTMLElement): number | null {
  if (destination.classList.contains("ending-header")) {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }
  const page = destination.closest<HTMLElement>("[data-copy-page]");
  if (page !== null) return copyPageLanding(page);
  const host = destination.matches(".project, .work-intro")
    ? destination
    : destination.querySelector<HTMLElement>(".work-intro");
  if (host === null) return pinnedChapterLanding(destination);
  const workStage = measureWorkStage();
  if (workStage !== null) {
    const beat = workStage.articles.indexOf(host);
    if (beat !== -1) return workBeatLanding(workStage, beat);
  }
  const body = host.querySelector<HTMLElement>(".project__body, .work-intro__copy");
  if (body === null) return null;
  return stickyTravelLanding(host, body, LANDING_FRACTION);
}

export type JourneyStateTargets = {
  readonly root: HTMLElement;
  readonly section: HTMLElement;
  readonly mode: HTMLElement;
  readonly indexLinks: readonly HTMLAnchorElement[];
  readonly indexNow: HTMLElement;
  readonly journeyNodes: readonly HTMLElement[];
  // The document content, and the rail's insertion point: the rail is a
  // body-level child that lands in front of it.
  readonly main: HTMLElement;
};

export type JourneyStateHandle = DisposableHandle & {
  remeasureAnchors(): void;
  updateFromScroll(materialModeOverride: MaterialPreviewMode | null): void;
};

// The rail's array index IS the journey index (controller/section-rail.ts), so
// the two counts are one contract: a node without a stop resolves a label off
// the end of the table.
export function validateJourneyNodes(journeyNodes: readonly HTMLElement[]): void {
  if (journeyNodes.length !== RAIL_ENTRIES.length) {
    throw new Error("Rail and node counts differ.");
  }
}

export function startJourneyState(targets: JourneyStateTargets): JourneyStateHandle {
  const { root, section, mode, indexLinks, indexNow, journeyNodes, main } = targets;

  let anchors = measureJourney(journeyNodes);
  let activeIndex = -1;
  let lastModeText: string | null = null;
  let lastIndexNow: string | null = null;
  let lastChromeNamed = false;

  let sectionRail: SectionRailHandle | null = null;
  let disposed = false;
  const remeasureAnchors = (): void => {
    anchors = measureJourney(journeyNodes);
  };

  // ONE measurement drives the readout, the rail tick and the overlay's
  // aria-current — the journey index. That is what keeps the three from
  // disagreeing about where the reader is.
  const updateFromScroll = (override: MaterialPreviewMode | null): void => {
    const nextIndex = closestJourneyIndex(window.scrollY, anchors);
    if (nextIndex !== activeIndex) {
      activeIndex = nextIndex;
      section.textContent = railReadout(nextIndex);
      sectionRail?.setActive(nextIndex);
      const { indexTarget } = RAIL_ENTRIES[nextIndex];
      indexLinks.forEach((link) => {
        if (link.dataset.indexTarget === indexTarget) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    }
    const modeText = override ?? RAIL_ENTRIES[nextIndex].mode;
    if (modeText !== lastModeText) {
      lastModeText = modeText;
      mode.textContent = modeText;
    }
    const indexNowText = `+ ${railReadout(activeIndex)} / ${modeText}`;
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
    completeCleanup([() => sectionRail?.dispose()], primaryFailure);
  };

  try {
    sectionRail = startSectionRail(document.body, main);

    return {
      remeasureAnchors,
      updateFromScroll,
      dispose: () => dispose(),
    };
  } catch (error: unknown) {
    dispose({ error });
    throw error;
  }
}
