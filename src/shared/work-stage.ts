// ONE pinned work stage (2026-07-17, user-directed fourth pass on the
// projects section): the work-intro header and the four project articles are
// grid-stacked over the full height of one tall .project-index container,
// and every layer's sticky body pins at its hang line for the WHOLE
// container travel — so scroll across the container is purely a time axis.
// Copy compositions appear, stand and dissolve in place through the shared
// journey fade, and nothing composed ever rides a sticky release: the intro
// is beat 0 of the same axis (its old private 150svh pin released exactly at
// the intro→stage seam, the last visible ride in the section). (The stage is
// the stack of always-pinned bodies, not a sticky wrapper: a sticky
// ancestor would open a stacking context and isolate the copy's difference
// blend — the .work-intro__copy lesson.) This module is the single owner of
// the time-axis geometry; scene/experience.ts (journey anchors + measured
// copy windows), app/chrome/controller.ts (section ticks),
// app/work/controller.ts (--beat scrub, directory dial-in) and
// cases/controller.ts (close/handoff landings) all
// read the same measurement. Null means the pinned layout is inactive
// (no-JS, WebGL fallback, reduced motion) and the layers are plain
// stacked sections again.

import { PROJECTS } from "./projects";

type WorkStageGeometry = {
  readonly container: HTMLElement;
  readonly articles: readonly HTMLElement[];
  readonly pinStart: number;
  readonly travel: number;
  readonly slice: number;
};

// Below this the container is not actually travelling under a pinned stage
// (static fallback layout, where the articles stack in normal flow and the
// container is barely taller than one viewport per article).
const MIN_TRAVEL_PX = 96;
// Directory rows and case close/handoff land a third into the beat's slice:
// title and lede resolved, facts still arriving under the scrub. The chrome's
// chapter-pin and static-fallback landings (app/chrome/controller/
// journey-state.ts) rest on the same dial, a third into their sticky travel.
export const LANDING_FRACTION = 0.35;
// Breathing seam between the tallest copy stack and the mobile band (1.5rem).
const BAND_SEAM_PX = 24;

export function measureWorkStage(): WorkStageGeometry | null {
  const container = document.querySelector<HTMLElement>(".project-index");
  if (container === null) return null;
  // Beat 0 is the work-intro; the project articles follow in document order.
  const articles = Array.from(
    container.querySelectorAll<HTMLElement>(":scope > .work-intro, :scope > .project"),
  );
  const first = articles[0];
  if (first === undefined) return null;
  // The pinned layout is readable from the boxes themselves: grid-stacked
  // layers each span the FULL container, while the static fallback stacks
  // them in flow at roughly a viewport apiece.
  if (first.offsetHeight < container.offsetHeight - 1) return null;
  // The axis ends when the container bottom meets the viewport bottom; every
  // body's own sticky travel is longer than this, so the compositions stand
  // still across the entire axis.
  const travel = container.offsetHeight - Math.max(1, window.innerHeight);
  if (travel < MIN_TRAVEL_PX) return null;
  return {
    container,
    articles,
    pinStart: window.scrollY + container.getBoundingClientRect().top,
    travel,
    slice: travel / articles.length,
  };
}

export function workBeatStart(geometry: WorkStageGeometry, beat: number): number {
  return geometry.pinStart + geometry.slice * beat;
}

export function workBeatLanding(geometry: WorkStageGeometry, beat: number): number {
  return workBeatStart(geometry, beat) + geometry.slice * LANDING_FRACTION;
}

export function workBeatOf(
  geometry: WorkStageGeometry,
  slug: string,
): number | null {
  const beat = geometry.articles.findIndex(
    (article) => article.dataset.project === slug,
  );
  return beat === -1 ? null : beat;
}

export function resolveProjectReturnPosition(projectIndex: number): number | null {
  const project = PROJECTS[projectIndex];
  if (project === undefined) return null;
  const geometry = measureWorkStage();
  if (geometry === null) return null;
  const beat = workBeatOf(geometry, project.slug);
  return beat === null ? null : workBeatLanding(geometry, beat);
}

// The mobile machine band is ONE slot shared by all four beats — each body's
// .project__stage takes identical absolute geometry inside its pinned body,
// with the top edge cleared past the TALLEST copy stack — so the machine
// never jumps vertically at a beat boundary. Content height is measured (the
// hero-band precedent) instead of guessed, in transform-immune offset
// geometry (offsetParent is the positioned body) so a mid-fade 24px copy
// shift never skews it. CSS floors the band height at 5rem — the record-band
// 80px minimum (2026-07-27, user-directed, reversing 2026-07-17's "degrade
// the seam, not the machine" 11rem): on short viewports the actions links
// win over machine size, so the band shrinks rather than rise over the copy.
export function syncWorkBandTop(geometry: WorkStageGeometry | null): void {
  if (geometry === null) {
    document.querySelector<HTMLElement>(".project-index")
      ?.style.removeProperty("--work-band-top");
    return;
  }
  let bottom = 0;
  for (const article of geometry.articles) {
    const actions = article.querySelector<HTMLElement>(".project__actions");
    if (actions === null) continue;
    bottom = Math.max(bottom, actions.offsetTop + actions.offsetHeight);
  }
  if (bottom > 0) {
    geometry.container.style.setProperty(
      "--work-band-top",
      `${Math.round(bottom + BAND_SEAM_PX)}px`,
    );
  }
}
