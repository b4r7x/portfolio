import { isUnmodifiedPrimaryClick } from "../../shared/case-route";
import { scrollToPosition } from "../../shared/page-scroll";
import { PROJECTS } from "../../shared/projects";
import {
  measureWorkStage,
  workBeatLanding,
  workBeatOf,
  workBeatStart,
} from "../../shared/work-stage";
import { createBeatScrub } from "./beat-scrub";
import { createWorkDirectory, type WorkReadout } from "./directory";
import { splitWorkHeading } from "./heading";
import { renderProjectCard } from "./project-card";

type ElementBaseline = {
  readonly element: HTMLElement;
  readonly attributes: readonly [string, string][];
  readonly text?: string | null;
};

function captureElement(element: HTMLElement, includeText = false): ElementBaseline {
  return {
    element,
    attributes: Array.from(element.attributes, ({ name, value }) => [name, value]),
    ...(includeText ? { text: element.textContent } : {}),
  };
}

function restoreElement(baseline: ElementBaseline): void {
  for (const { name } of Array.from(baseline.element.attributes)) {
    baseline.element.removeAttribute(name);
  }
  for (const [name, value] of baseline.attributes) baseline.element.setAttribute(name, value);
  if ("text" in baseline) baseline.element.textContent = baseline.text ?? "";
}

function requiredElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing element: #${id}`);
  return element;
}

function closestRow(target: EventTarget | null): HTMLAnchorElement | null {
  if (!(target instanceof Element)) return null;
  return target.closest<HTMLAnchorElement>("[data-directory-project]");
}

function findReadout(): WorkReadout | null {
  const root = document.querySelector<HTMLElement>("[data-work-readout]");
  const glyphs = Array.from(document.querySelectorAll<HTMLElement>("[data-work-glyphs]"));
  const caption = document.querySelector<HTMLElement>("[data-work-caption]");
  if (root === null || glyphs.length === 0 || caption === null) return null;
  return { root, glyphs, caption };
}

function beatLandingFor(slug: string): number | null {
  const geometry = measureWorkStage();
  if (geometry !== null) {
    const beat = workBeatOf(geometry, slug);
    if (beat !== null) return workBeatLanding(geometry, beat);
  }
  const article = document.getElementById(`project-${slug}`);
  if (!(article instanceof HTMLElement)) return null;
  const top = window.scrollY + article.getBoundingClientRect().top;
  return Math.max(0, top - (window.innerHeight - article.offsetHeight) / 2);
}

export function startWorkIndex(): { dispose(): void } {
  const index = requiredElement("project-index");
  const directory = requiredElement("work-directory");
  const intro = index.querySelector<HTMLElement>(".work-intro");
  // Presentational: the heading split is skipped rather than fatal when the
  // markup lacks the title, so it never becomes a new boot dependency.
  const title = index.querySelector<HTMLElement>("h2#work-title");
  const indexChildren = Array.from(index.childNodes);
  const directoryChildren = Array.from(directory.childNodes);
  const readout = findReadout();
  const ownedBaselines = [
    ...(intro === null ? [] : [captureElement(intro)]),
    ...(title === null ? [] : [captureElement(title, true)]),
    ...(readout === null ? [] : [
      captureElement(readout.root),
      ...readout.glyphs.map((glyphs) => captureElement(glyphs, true)),
      captureElement(readout.caption, true),
    ]),
  ];
  const bar = document.createElement("span");
  bar.className = "work-directory__bar";
  bar.setAttribute("aria-hidden", "true");

  const cards = PROJECTS.map(renderProjectCard);
  const articles = cards.map(({ article }) => article);
  const layers = intro === null ? articles : [intro, ...articles];
  directory.replaceChildren(bar, ...cards.map(({ directoryLink }) => directoryLink));
  index.replaceChildren(...layers);
  if (title !== null) splitWorkHeading(title);

  const onDirectoryClick = (event: MouseEvent): void => {
    if (!isUnmodifiedPrimaryClick(event)) return;
    const row = closestRow(event.target);
    const slug = row?.dataset.directoryProject;
    if (row === null || slug === undefined) return;
    const landing = beatLandingFor(slug);
    if (landing === null) return;
    event.preventDefault();
    scrollToPosition(landing);
    // Suppressing native navigation to land on the beat means this handler owns
    // the fragment/history entry the document hash listener would have pushed.
    history.pushState(null, "", row.hash);
  };
  // Regaining OS focus re-dispatches focus on the element that never lost
  // it: the browser fires focus/focusin on the activeElement when the window
  // returns (alt-tab, app switch), and treating that as focus travel glided
  // the page to the focused card's beat from wherever the user had scrolled
  // in the meantime (2026-08-08). Travel is a CHANGE of target, so a repeat
  // of the remembered target is a window refocus and stays inert. A real
  // departure hands focus to another element and clears the memory; a
  // focusout with a null relatedTarget is the window blur itself and keeps
  // it, so the paired return refocus is the one being skipped.
  let indexFocusMemory: Element | null = null;
  const onIndexFocusOut = (event: FocusEvent): void => {
    if (event.relatedTarget !== null) indexFocusMemory = null;
  };
  const onIndexFocus = (event: FocusEvent): void => {
    if (!(event.target instanceof Element)) return;
    if (event.target === indexFocusMemory) return;
    indexFocusMemory = event.target;
    const layer = event.target.closest<HTMLElement>(".project, .work-intro");
    if (layer === null) return;
    const geometry = measureWorkStage();
    if (geometry === null) return;
    const beat = geometry.articles.indexOf(layer);
    if (beat === -1) return;
    const start = workBeatStart(geometry, beat);
    if (window.scrollY >= start && window.scrollY <= start + geometry.slice) return;
    scrollToPosition(workBeatLanding(geometry, beat));
  };

  directory.addEventListener("click", onDirectoryClick);
  index.addEventListener("focusin", onIndexFocus);
  index.addEventListener("focusout", onIndexFocusOut);
  const workDirectory = createWorkDirectory(directory, readout);
  const beatScrub = createBeatScrub(
    layers,
    window.matchMedia("(prefers-reduced-motion: reduce)"),
    // The intro's beat is the directory's entrance clock: the rows' mono
    // columns decode on the same scroll thresholds their opacity ramp rides
    // (2026-08-18 ink-only reveals — decode over translate).
    (root, value) => {
      if (root === intro) workDirectory.enterAt(value);
    },
  );
  // A live WebGL context loss switches the root to "fallback" and drops the
  // pinned-stage grid without emitting a resize. Remeasuring reads the now
  // static layout as null geometry, which releases every inline pointer-events
  // override the scrub pinned on the non-active bodies.
  const onWebglFallback = (): void => beatScrub.remeasure();
  window.addEventListener("b4r7x:webgl-fallback", onWebglFallback);
  let disposed = false;

  return {
    dispose(): void {
      if (disposed) return;
      disposed = true;
      window.removeEventListener("b4r7x:webgl-fallback", onWebglFallback);
      beatScrub.dispose();
      workDirectory.dispose();
      index.removeEventListener("focusout", onIndexFocusOut);
      index.removeEventListener("focusin", onIndexFocus);
      directory.removeEventListener("click", onDirectoryClick);
      index.replaceChildren(...indexChildren);
      directory.replaceChildren(...directoryChildren);
      for (const baseline of ownedBaselines) restoreElement(baseline);
    },
  };
}
