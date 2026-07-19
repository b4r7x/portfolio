import { gsap } from "gsap";
import {
  PROJECTS,
  type PortfolioProject,
  type ProjectSlug,
} from "../shared/projects";
import {
  buildProjectUrl,
  createCaseEntry,
  createIndexEntry,
  isProjectSlug,
  isUnmodifiedPrimaryClick,
  parseHistoryState,
  parseRoute,
} from "./routing";
import {
  bindGlyphRoll,
  createDecode,
  type DecodeHandle,
  type GlyphRollHandle,
} from "../shared/text-motion";
import {
  createCaseTransition,
  type CaseTransitionHandle,
  type CaseTransitionRequest,
} from "./transition";
import type {
  CaseEnhancement,
  CaseEnhancementOpenContext,
  CaseEnhancementTargets,
  CaseEnhancementViewport,
} from "./enhancement/controller";
import type { CaseMotion } from "../shared/case-motion";
import { createCaseContent, type CaseContentHandle } from "./content/controller";
import { createCaseRegistry } from "./content/registry";
import { createSystemSteps } from "./content/system-steps";
import { createCaseHandoff, type CaseHandoffHandle } from "./handoff";
import { createCaseMedia, type CaseMediaHandle } from "./media";
import type {
  CaseHandoffDiagnostics,
  CaseTransitionDiagnostics,
} from "../shared/portfolio-diagnostics";

export type CasePageCapabilities = {
  readonly pausePageScroll: () => void;
  readonly resumePageScroll: () => void;
  readonly resolveProjectReturnPosition: (projectIndex: number) => number | null;
};

export type CaseControllerOptions = CasePageCapabilities & {
  readonly reducedMotion: MediaQueryList;
  readonly onMotion: (motion: CaseMotion) => void;
  readonly loadEnhancement: (targets: CaseEnhancementTargets) => Promise<CaseEnhancement>;
};

type BackgroundInertState = {
  readonly main: boolean;
  readonly footer: boolean;
  readonly header: boolean;
  readonly skipLink: boolean;
};

type Project = PortfolioProject;

const CASE_REVEAL_SELECTOR = ".case-view__reveal:not([data-case-close])";
const CASE_CONTROLLER_OWNER = Symbol.for("b4r7x.case-controller-owner");

// The title FLIP runs over this sub-window of the (linear) transition progress,
// matching the title tween below (duration*0.08 … duration*0.80). The coverage
// ink samples the drain at the FLIP-interpolated title centre over the same
// window, so it needs no per-frame layout read.
// CMY snap at the FLIP landing (§6): a bell on the title's three ghost twins
// (the hero's ghost grammar), peaking just before the name strikes its slot.
const CMY_CENTRE = 0.76;
const CMY_WIDTH = 0.06;

// Open choreography (simplified 2026-07-16 night, user-directed N10): the
// drain wipe is compressed into the front of the transition (it completes at
// DRAIN_WINDOW of progress), then it leaves in its own grammar (W4c): a second
// origin-outward wipe over the DRAIN_EXIT window un-resolves cells solid ->
// glyph band -> transparent, so the settled black page shows through without a
// whole-canvas fade. The machine is NOT staged mid-flight — thread-organism
// fades it out as the wipe starts, travels it unseen, and resolves it quietly
// at rest in the case background as the drain exit uncovers the page. The
// inversion beneath completes well inside the wipe (thread-organism's travel
// now ends at progress 0.75), so the exit never uncovers a paper-toned page
// mid-wipe.

// Hover-intent delay before the case shell pre-builds for a project row; a
// keyboard focus pre-builds immediately.
const PREPARE_HOVER_MS = 120;

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

// Whether the live page under the case is dark right now, read from the
// computed --page-bg (rgb components or #000; an unparsable value means the
// paper default).
function readDarkOrigin(): boolean {
  const bg = getComputedStyle(document.documentElement).getPropertyValue("--page-bg");
  const channels = bg.match(/\d+(?:\.\d+)?/g);
  if (channels === null || channels.length === 0) return false;
  const sum = channels.reduce((total, channel) => total + Number(channel), 0);
  return sum / channels.length < 128;
}

// Transition diagnostics (W4c), gated behind the same ?diagnostics query
// pattern as scene/experience.ts's glyph-contour hook; the e2e transition gates read it.
function caseTransitionDiagnosticsRequested(): boolean {
  return new URLSearchParams(window.location.search).get("diagnostics") === "case-transition";
}

function requiredElement<T extends HTMLElement>(
  id: string,
  type: abstract new (...args: never[]) => T,
): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`Missing element: #${id}`);
  return element;
}

function requiredDescendant<T extends HTMLElement>(
  root: ParentNode,
  selector: string,
  type: abstract new (...args: never[]) => T,
): T {
  const element = root.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing element: ${selector}`);
  return element;
}

function getProject(slug: ProjectSlug): Project {
  const project = PROJECTS.find((candidate) => candidate.slug === slug);
  if (project === undefined) throw new Error(`Unknown project: ${slug}`);
  return project;
}

function projectIndex(slug: ProjectSlug): number {
  const index = PROJECTS.findIndex((project) => project.slug === slug);
  if (index < 0) throw new Error(`Unknown project: ${slug}`);
  return index;
}

function indexUrl(): URL {
  const url = new URL(window.location.href);
  url.searchParams.delete("project");
  return url;
}

export class CaseController {
  private readonly view = requiredElement("case-view", HTMLElement);
  private readonly documentTitleBaseline = document.title;
  private readonly scrollRestorationBaseline = history.scrollRestoration;
  private readonly drainCanvas = requiredDescendant(this.view, "[data-case-drain]", HTMLCanvasElement);
  // The decisions band's static edge strips are owned by the optional enhancement.
  private readonly paperEdges = Array.from(
    this.view.querySelectorAll<HTMLCanvasElement>("[data-case-paper-edge]"),
  );
  private readonly ambientCanvas = requiredDescendant(
    this.view,
    "[data-case-ambient]",
    HTMLCanvasElement,
  );
  private readonly hero = requiredDescendant(this.view, ".case-view__hero", HTMLElement);
  private readonly figFrame = requiredDescendant(this.view, ".case-view__fig-frame", HTMLElement);
  private readonly content = requiredDescendant(this.view, ".case-view__content", HTMLElement);
  private readonly closeButton = requiredDescendant(this.view, "[data-case-close]", HTMLButtonElement);
  private readonly title = requiredElement("case-title", HTMLHeadingElement);
  private readonly meta = requiredElement("case-meta", HTMLElement);
  private readonly intro = requiredElement("case-intro", HTMLElement);
  private readonly why = requiredElement("case-why", HTMLElement);
  private readonly facts = requiredElement("case-facts", HTMLElement);
  private readonly mediaStage = requiredElement("case-media-stage", HTMLElement);
  private readonly mediaTitle = requiredElement("case-media-title", HTMLElement);
  private readonly mediaCaption = requiredElement("case-media-caption", HTMLElement);
  private readonly figCaption = requiredElement("case-fig-caption", HTMLElement);
  private readonly orient = requiredDescendant(this.view, "[data-case-orient]", HTMLElement);
  private readonly registrySection = requiredElement("case-registry", HTMLElement);
  private readonly systemSection = requiredDescendant(this.view, '[data-case-section="system"]', HTMLElement);
  private readonly systemTitle = requiredElement("case-system-title", HTMLHeadingElement);
  private readonly decisionsTitle = requiredElement("case-decisions-title", HTMLHeadingElement);
  private readonly decisions = requiredElement("case-decisions", HTMLElement);
  private readonly limits = requiredElement("case-limits", HTMLElement);
  private readonly actions = requiredElement("case-actions", HTMLElement);
  private readonly pageMain = requiredDescendant(document, "main", HTMLElement);
  private readonly pageFooter = requiredDescendant(document, ".site-footer", HTMLElement);
  private readonly pageHeader = requiredDescendant(document, ".site-header", HTMLElement);
  private readonly skipLink = requiredDescendant(document, ".skip-link", HTMLElement);
  private readonly progress = { value: 0 };
  private bodyScroll = 0;
  private enhancementViewport: CaseEnhancementViewport | null = null;
  private enhancementOpenContext: CaseEnhancementOpenContext | null = null;
  private enhancement: CaseEnhancement | null = null;
  private enhancementLoadToken = 0;
  private disposed = false;
  private transactionToken = 0;
  private restoreRaf = 0;
  private restoreInnerRaf = 0;
  private pendingScrollBehavior: Readonly<{
    root: HTMLElement;
    value: string;
    token: number;
  }> | null = null;
  // Live page theme sampled at open: a dark origin (e.g. tiny-spec's journey
  // state) flips the drain to its light-glyph variant and keeps the FLIP title
  // white for the whole flight — dark cells and rgb(35,35,35) ink on a black
  // page would make the signature silently no-op. Close reuses the same origin
  // palette, so the reverse film stays symmetric.
  private darkOrigin = false;
  // Source/target centres of the title FLIP, measured once per open, so the
  // coverage-ink sample interpolates the moving title centre without a layout
  // read each frame.
  private flipCentre = { srcX: 0, srcY: 0, tgtX: 0, tgtY: 0 };
  private readonly finePointer = window.matchMedia("(pointer: fine)");
  private activeProject: ProjectSlug | null = null;
  private returnY = 0;
  private readonly transition: CaseTransitionHandle;
  private readonly caseContent: CaseContentHandle;
  private readonly handoff: CaseHandoffHandle;
  private readonly caseMedia: CaseMediaHandle;
  private sourceTitle: HTMLElement | null = null;
  private backgroundInertState: BackgroundInertState | null = null;
  // Readout print (#4): the bay panels' mono lines glyph-settle through these.
  // Case-file entrance: the instrument line decodes as the FLIP lands.
  private metaDecode: DecodeHandle | null = null;
  // Index rows whose meta spans already carry a glyph roll (bound at first open).
  private readonly sourceMetaRolls = new Map<HTMLElement, GlyphRollHandle[]>();
  private readonly printTweens = new Set<gsap.core.Tween>();
  private lifecycleGeneration = 0;
  private scrolled = false;
  private readonly handoffRoot = requiredDescendant(this.view, "[data-case-handoff]", HTMLElement);
  private readonly handoffStatus = requiredDescendant(this.handoffRoot, "[data-handoff-status]", HTMLElement);
  private handoffDestinationIndex: number | null = null;
  private handoffMorph = 0;
  private handoffSettling = false;
  private handoffDiagnostics: CaseHandoffDiagnostics | null = null;
  private transitionDiagnostics: CaseTransitionDiagnostics | null = null;
  // Slug whose case shell (everything but the media stage) is already built in
  // the hidden view — hover-intent/focus pre-builds it so open() skips the
  // populate work that used to run as a long task on the click frame.
  private prepared: ProjectSlug | null = null;
  private prepareTimer = 0;
  // Deferred media activation keeps the cold build free of network work.
  // only; running this promotes it (poster/preload/autoplay, image src, system
  // map loop, develop shader) — media loads at open, never at pre-build.
  // The ending's diff header paints through the transparent case view (fixed,
  // z-below the dialog) when a case opens at the document end; hidden together
  // with the footer while the background is inert.
  private readonly endingDiff = document.querySelector<HTMLElement>(".ending-diff");
  private pageScrollPaused = false;

  constructor(private readonly options: CaseControllerOptions) {
    let transition: CaseTransitionHandle | null = null;
    let registry: ReturnType<typeof createCaseRegistry> | null = null;
    let systemSteps: ReturnType<typeof createSystemSteps> | null = null;
    let caseContent: CaseContentHandle | null = null;
    let caseMedia: CaseMediaHandle | null = null;
    let handoff: CaseHandoffHandle | null = null;
    try {
      transition = createCaseTransition({
        onProgress: (progress) => {
          this.progress.value = progress;
          this.handleTransitionUpdate();
        },
      });
      transition.setReduced(options.reducedMotion.matches);
      registry = createCaseRegistry({
        root: this.registrySection,
        reducedMotion: options.reducedMotion,
        moveFocus: (target) => target.focus(),
      });
      systemSteps = createSystemSteps({
        root: this.systemSection,
        reducedMotion: options.reducedMotion,
        moveFocus: (target) => target.focus(),
        onStepChanged: (index) => this.activateMediaStep(index),
      });
      caseContent = createCaseContent({
        root: this.view,
        reducedMotion: options.reducedMotion,
        registry,
        systemSteps,
      });
      caseMedia = createCaseMedia({
        stage: this.mediaStage,
        title: this.mediaTitle,
        caption: this.mediaCaption,
        reducedMotion: options.reducedMotion,
      });
      handoff = createCaseHandoff({
        view: this.view,
        root: this.handoffRoot,
        content: this.content,
        status: this.handoffStatus,
        meta: this.meta,
        reducedMotion: options.reducedMotion,
        finePointer: this.finePointer,
        onProgress: (progress) => {
          this.handoffDestinationIndex = progress?.toProjectIndex ?? null;
          this.handoffMorph = progress?.progress ?? 0;
          this.emitMotion();
        },
        onCommitIntent: (toProjectIndex, quietFocus) => {
          const project = PROJECTS[toProjectIndex];
          if (project !== undefined) this.settleHandoff(project.slug, quietFocus);
        },
      });
    } catch (error: unknown) {
      handoff?.dispose();
      caseMedia?.dispose();
      if (caseContent !== null) caseContent.dispose();
      else {
        systemSteps?.dispose();
        registry?.dispose();
      }
      transition?.dispose();
      throw error;
    }
    this.transition = transition;
    this.caseContent = caseContent;
    this.caseMedia = caseMedia;
    this.handoff = handoff;
    Reflect.set(this.view, CASE_CONTROLLER_OWNER, this);
  }

  start(): void {
    history.scrollRestoration = "manual";
    document.addEventListener("click", this.handleDocumentClick);
    window.addEventListener("popstate", this.handlePopState);
    window.addEventListener("resize", this.handleResize, { passive: true });
    this.options.reducedMotion.addEventListener("change", this.handleReducedMotionChange);
    this.closeButton.addEventListener("click", this.handleCloseClick);
    this.view.addEventListener("keydown", this.handleDialogKeydown);
    this.view.addEventListener("scroll", this.handleViewScroll, { passive: true });
    // Case-shell pre-build on hover-intent / keyboard focus of a project row.
    document.addEventListener("pointerover", this.handleTriggerIntent, { passive: true });
    document.addEventListener("pointerout", this.handleTriggerIntentEnd, { passive: true });
    document.addEventListener("focusin", this.handleTriggerIntent);
    // Over-scroll handoff: raw deltas, non-passive so the accumulation can own
    // the wheel at the scroller bottom. Reduced motion returns before any
    // preventDefault (spec §5), so native scroll stays untouched there.
    // Re-stamp the title fit once the display face is in (no-op pre-populate).
    const generation = this.lifecycleGeneration;
    void document.fonts.ready.then(() => {
      if (this.disposed || generation !== this.lifecycleGeneration) return;
      this.stampTitleFit();
    });
    // Test hook: the state machine contract (spring-back never navigates,
    // commit navigates) is asserted through these in case-studies.spec.ts.
    this.handoffDiagnostics = {
      state: () => this.handoff.inspect().state,
      transitions: () => this.handoff.inspect().transitions,
    };
    window.__caseHandoff = this.handoffDiagnostics;
    if (caseTransitionDiagnosticsRequested()) {
      this.transitionDiagnostics = {
        progress: () => this.transition.inspect().progress,
        // Distance between the settled title's text centre and the FLIP target
        // centre captured at open — the spec's ≤1px landing gate.
        flipLandingError: () => {
          const bounds = this.textBounds(this.title);
          return Math.hypot(
            bounds.left + bounds.width / 2 - this.flipCentre.tgtX,
            bounds.top + bounds.height / 2 - this.flipCentre.tgtY,
          );
        },
        drainCoverageAt: (x: number, y: number) =>
          this.enhancement?.inspect().coverageAt(x, y) ?? 0,
        drainAlphaAt: (x: number, y: number) =>
          this.enhancement?.inspect().alphaAt(x, y) ?? 0,
        // Evidence scripts scrub the live open/close timeline through this.
        timeline: () => this.transition.inspect().timeline,
      };
      window.__caseTransition = this.transitionDiagnostics;
    }

    const route = parseRoute(new URL(window.location.href));
    if (route.kind === "index") {
      const current = parseHistoryState(history.state);
      if (current?.kind !== "index") {
        history.replaceState(createIndexEntry({ scrollY: window.scrollY }), "", indexUrl());
      }
      return;
    }

    const trigger = this.findTrigger(route.project);
    const targetY = trigger === null
      ? this.projectScrollPosition(route.project)
      : window.scrollY;
    const state = createCaseEntry({
      project: route.project,
      returnY: targetY,
      source: "direct",
    });
    history.replaceState(state, "", window.location.href);
    this.open(route.project, targetY, null, true);
  }

  setSceneAvailable(value: boolean): void {
    this.handoff.setSceneAvailable(value);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.lifecycleGeneration += 1;
    this.transactionToken += 1;
    this.enhancementLoadToken += 1;
    this.cancelRestore();
    this.transition.dispose();
    document.removeEventListener("click", this.handleDocumentClick);
    window.removeEventListener("popstate", this.handlePopState);
    window.removeEventListener("resize", this.handleResize);
    this.options.reducedMotion.removeEventListener("change", this.handleReducedMotionChange);
    this.enhancement?.dispose();
    this.enhancement = null;
    this.closeButton.removeEventListener("click", this.handleCloseClick);
    this.view.removeEventListener("keydown", this.handleDialogKeydown);
    this.view.removeEventListener("scroll", this.handleViewScroll);
    window.clearTimeout(this.prepareTimer);
    document.removeEventListener("pointerover", this.handleTriggerIntent);
    document.removeEventListener("pointerout", this.handleTriggerIntentEnd);
    document.removeEventListener("focusin", this.handleTriggerIntent);
    if (window.__caseTransition === this.transitionDiagnostics) delete window.__caseTransition;
    if (window.__caseHandoff === this.handoffDiagnostics) delete window.__caseHandoff;
    this.transitionDiagnostics = null;
    this.handoffDiagnostics = null;
    this.handoff.dispose();
    this.stopTransientTextMotion();
    this.caseMedia.dispose();
    this.caseContent.dispose();
    this.releaseMedia();
    this.releasePageScrollLock();
    this.setBackgroundInert(false);
    this.sourceTitle = null;
    if (Reflect.get(this.view, CASE_CONTROLLER_OWNER) === this) {
      history.scrollRestoration = this.scrollRestorationBaseline;
      Reflect.deleteProperty(this.view, CASE_CONTROLLER_OWNER);
      this.view.hidden = true;
      this.view.setAttribute("aria-hidden", "true");
      delete this.view.dataset.caseScrolled;
      delete this.view.dataset.caseTerminus;
      delete document.documentElement.dataset.caseOpen;
      document.title = this.documentTitleBaseline;
    }
  }

  private readonly handleReducedMotionChange = (): void => {
    const reduced = this.options.reducedMotion.matches;
    this.transition.setReduced(reduced);
    this.caseContent.setReduced(reduced);
    this.caseMedia.setReduced(reduced);
    this.handoff.setReduced(reduced);
    this.enhancement?.setReduced(reduced);
    if (reduced) {
      this.stopTransientTextMotion();
      return;
    }
    if (this.activeProject !== null) {
      this.caseMedia.start();
    }
  };

  private readonly handleDocumentClick = (event: MouseEvent): void => {
    if (!isUnmodifiedPrimaryClick(event)) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const trigger = target.closest<HTMLAnchorElement>("[data-case-trigger], [data-case-label-trigger]");
    if (trigger === null) return;
    const slug = trigger.dataset.caseTrigger ?? trigger.dataset.caseLabelTrigger;
    const route = parseRoute(new URL(trigger.href));
    if (route.kind !== "case" || route.project !== slug) return;

    // The NEXT CASE row runs the handoff choreography timeline-driven (same
    // scalar as the over-scroll path). Reduced motion returns WITHOUT
    // preventDefault — the row stays a plain link and navigates natively
    // (spec §5). WebGL-down falls through to the standard open (fallback
    // ladder), keeping every existing contract.
    if (trigger.classList.contains("case-view__next-link") && this.activeProject !== null && !this.view.hidden) {
      if (this.options.reducedMotion.matches) return;
      // event.detail === 0 marks a keyboard-activated click: keep the
      // designed focus ring on the settled title for that path.
      this.handoff.commit(event.detail !== 0);
      if (this.handoff.inspect().state === "committed") {
        event.preventDefault();
        return;
      }
    }

    event.preventDefault();
    const savedY = this.activeProject === null ? window.scrollY : this.returnY;
    history.replaceState(
      createIndexEntry({ scrollY: savedY, focusProject: route.project }),
      "",
      indexUrl(),
    );
    history.pushState(
      createCaseEntry({ project: route.project, returnY: savedY, source: "pushed" }),
      "",
      buildProjectUrl(route.project),
    );
    this.open(route.project, savedY, trigger, false);
  };

  // Pre-build the case shell for the row under the pointer (after a short
  // intent delay) or the focused row (immediately, for keyboard users), so the
  // eventual click only flips visibility and starts timelines. Guarded to the
  // closed state — the next-case link inside an open case is also a
  // [data-case-trigger] and must never re-populate the live dialog.
  private readonly handleTriggerIntent = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const trigger = target.closest<HTMLAnchorElement>("[data-case-trigger]");
    if (trigger === null) return;
    const slug = trigger.dataset.caseTrigger;
    if (!isProjectSlug(slug)) return;
    window.clearTimeout(this.prepareTimer);
    if (event.type === "focusin") {
      this.prePopulate(slug);
      return;
    }
    this.prepareTimer = window.setTimeout(() => this.prePopulate(slug), PREPARE_HOVER_MS);
  };

  private readonly handleTriggerIntentEnd = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const trigger = target.closest("[data-case-trigger]");
    if (trigger === null) return;
    // pointerout also fires when moving between a trigger's descendants; only
    // a true exit cancels the pending pre-build.
    const related = (event as PointerEvent).relatedTarget;
    if (related instanceof Node && trigger.contains(related)) return;
    window.clearTimeout(this.prepareTimer);
  };

  private prePopulate(slug: ProjectSlug): void {
    if (this.activeProject !== null || !this.view.hidden) return;
    if (this.prepared === slug) return;
    this.populate(getProject(slug));
  }

  private readonly handleCloseClick = (): void => {
    // Committed plays to settle (spec R2); an armed handoff yields to close.
    if (this.handoff.inspect().state === "committed") return;
    if (this.handoff.inspect().state !== "idle") this.handoff.reset();
    const state = parseHistoryState(history.state);
    if (state?.kind === "case" && state.source === "pushed") {
      history.back();
      return;
    }

    const project = this.activeProject;
    const destinationY = project === null ? this.returnY : this.projectScrollPosition(project);
    history.replaceState(
      createIndexEntry({ scrollY: destinationY, focusProject: project }),
      "",
      indexUrl(),
    );
    this.close(destinationY, project);
  };

  private readonly handlePopState = (): void => {
    const route = parseRoute(new URL(window.location.href));
    const state = parseHistoryState(history.state);
    if (route.kind === "case") {
      const returnY = state?.kind === "case"
        ? state.returnY
        : this.projectScrollPosition(route.project);
      this.open(route.project, returnY, this.findTrigger(route.project), false);
      return;
    }

    const returnY = state?.kind === "index" ? state.scrollY : this.returnY;
    const focusProject = state?.kind === "index" ? state.focusProject : this.activeProject;
    this.close(returnY, focusProject);
  };

  private readonly handleDialogKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      // Escape while armed springs back (spec §2); mid-morph it is a no-op
      // (spec R2: committed plays to settle).
      if (this.handoff.inspect().state === "armed") {
        this.handoff.reset();
        return;
      }
      if (this.handoff.inspect().state === "committed") return;
      this.handleCloseClick();
      return;
    }
    if (event.key !== "Tab") return;

    const focusable = Array.from(
      this.view.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
    ).filter((element) => element.getClientRects().length > 0 && !element.inert);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (first === undefined || last === undefined) return;
    const active = document.activeElement;

    if (event.shiftKey && (active === first || !this.view.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !this.view.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  private open(
    slug: ProjectSlug,
    returnY: number,
    trigger: HTMLAnchorElement | null,
    immediate: boolean,
  ): void {
    const project = getProject(slug);
    const token = this.beginTransaction();
    this.handoff.reset();
    this.activeProject = slug;
    this.returnY = returnY;
    if (this.prepared !== slug) this.populate(project);
    const triggerBounds = trigger?.getBoundingClientRect() ?? null;
    this.view.hidden = false;
    this.view.setAttribute("aria-hidden", "false");
    this.caseContent.render(project);
    this.view.scrollTop = 0;
    this.scrolled = false;
    this.bodyScroll = 0;
    this.view.dataset.caseScrolled = "false";
    this.view.dataset.caseTerminus = "false";
    document.documentElement.dataset.caseOpen = "true";
    if (!this.pageScrollPaused) {
      this.pageScrollPaused = true;
      this.options.pausePageScroll();
    }
    this.setBackgroundInert(true);
    this.darkOrigin = readDarkOrigin();
    this.title.classList.toggle("case-view__title-focus-quiet", immediate);
    this.title.focus({ preventScroll: true });
    document.title = `${project.name} — b4r7x`;
    this.attachMedia(project);
    this.caseMedia.start();

    gsap.set(this.title, { clearProps: "transform,opacity,visibility" });
    const sourceTitle = trigger?.querySelector<HTMLElement>("h3") ?? null;
    this.sourceTitle?.style.removeProperty("visibility");
    this.sourceTitle = sourceTitle;
    const targetBounds = this.textBounds(this.title);
    this.flipCentre = {
      srcX: targetBounds.left + targetBounds.width / 2,
      srcY: targetBounds.top + targetBounds.height / 2,
      tgtX: targetBounds.left + targetBounds.width / 2,
      tgtY: targetBounds.top + targetBounds.height / 2,
    };
    const origin = triggerBounds === null ? null : {
      x: triggerBounds.left + triggerBounds.width / 2,
      y: triggerBounds.top + triggerBounds.height / 2,
    };
    const viewport = this.measureEnhancementViewport();
    this.enhancementViewport = viewport;
    this.enhancementOpenContext = {
      project,
      origin,
      darkOrigin: this.darkOrigin,
      titlePath: {
        from: { x: this.flipCentre.srcX, y: this.flipCentre.srcY },
        to: { x: this.flipCentre.tgtX, y: this.flipCentre.tgtY },
      },
      viewport,
      scrollTop: 0,
    };
    void this.loadEnhancementFor(project, token);

    const request = this.createTransitionRequest(triggerBounds, immediate, sourceTitle, trigger);
    void this.transition.open(request).then((result) => {
      if (result !== "completed" || token !== this.transactionToken || this.disposed) return;
      this.progress.value = 1;
      this.emitMotion();
    });
  }

  private close(returnY: number, focusProject: ProjectSlug | null): void {
    const token = this.beginTransaction();
    if (this.activeProject === null) {
      this.restoreLocation(returnY, null, token);
      this.releasePageScrollLock();
      return;
    }

    this.handoff.reset();
    const target = focusProject === null ? null : this.findTrigger(focusProject);
    const journeyCopy = Array.from(
      document.querySelectorAll<HTMLElement>("main [data-journey-copy]"),
    );
    const request = this.createTransitionRequest(null, false, this.sourceTitle, null);
    this.caseMedia.pause();
    void this.transition.close(request).then((result) => {
      if (result !== "completed" || token !== this.transactionToken || this.disposed) return;
      this.view.hidden = true;
      this.view.setAttribute("aria-hidden", "true");
      delete document.documentElement.dataset.caseOpen;
      gsap.set(journeyCopy, { clearProps: "filter,visibility" });
      this.setBackgroundInert(false);
      this.enhancement?.close();
      this.releaseMedia();
      this.activeProject = null;
      this.caseContent.reset();
      this.sourceTitle?.style.removeProperty("visibility");
      this.sourceTitle = null;
      document.title = "b4r7x — Bartek Wojtczak";
      this.restoreLocation(returnY, target, token);
      this.releasePageScrollLock();
    });
  }

  private releasePageScrollLock(): void {
    if (!this.pageScrollPaused) return;
    this.pageScrollPaused = false;
    this.options.resumePageScroll();
  }

  private beginTransaction(): number {
    this.transactionToken += 1;
    this.cancelRestore();
    this.transition.cancel();
    return this.transactionToken;
  }

  private createTransitionRequest(
    anchorRect: DOMRectReadOnly | null,
    immediate: boolean,
    sourceTitle: HTMLElement | null,
    trigger: HTMLAnchorElement | null,
  ): CaseTransitionRequest {
    const heroPrintNodes = [this.intro, this.why, this.facts].filter((node) => !node.hidden);
    const revealNodes = Array.from(
      this.content.querySelectorAll<HTMLElement>(CASE_REVEAL_SELECTOR),
    );
    const foldRevealNodes = revealNodes.filter((node) => !heroPrintNodes.includes(node));
    const journeyCopyNodes = Array.from(
      document.querySelectorAll<HTMLElement>("main [data-journey-copy]"),
    );
    const sourceMeta = trigger?.querySelector<HTMLElement>(".project__meta") ?? null;

    return {
      anchorRect,
      immediate: immediate || this.options.reducedMotion.matches,
      sourceTitle,
      sourceMeta,
      nodes: {
        title: this.title,
        meta: this.meta,
        heroPrintNodes,
        foldRevealNodes,
        journeyCopyNodes,
        chromeNodes: [this.closeButton, this.orient],
      },
      onPrint: (node) => this.printReadout(node),
      onDecodeMeta: () => {
        this.metaDecode ??= createDecode(this.meta, this.options.reducedMotion, { windowMs: 240 });
        this.metaDecode.decodeTo(this.meta.textContent ?? "");
      },
      onRollSourceMeta: (node) => {
        if (!this.sourceMetaRolls.has(node)) {
          this.sourceMetaRolls.set(
            node,
            Array.from(node.querySelectorAll<HTMLElement>("span"), (span) =>
              bindGlyphRoll(span, this.options.reducedMotion, { pinLabel: false })),
          );
        }
        node.dispatchEvent(new PointerEvent("pointerenter"));
      },
    };
  }

  private measureEnhancementViewport(): CaseEnhancementViewport {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const fig = this.figFrame.getBoundingClientRect();
    return {
      width,
      height,
      dpr,
      exclusion: new DOMRectReadOnly(
        fig.left,
        fig.top + this.view.scrollTop,
        fig.width,
        fig.height,
      ),
    };
  }

  private async loadEnhancementFor(project: Project, transactionToken: number): Promise<void> {
    const context = this.enhancementOpenContext;
    const viewport = this.enhancementViewport;
    if (context === null || viewport === null) return;
    if (this.enhancement !== null) {
      this.replayEnhancement(this.enhancement, context, viewport);
      return;
    }
    const loadToken = ++this.enhancementLoadToken;
    let loaded: CaseEnhancement;
    try {
      loaded = await this.options.loadEnhancement({
        view: this.view,
        ambientCanvas: this.ambientCanvas,
        drainCanvas: this.drainCanvas,
        paperEdges: this.paperEdges,
        mediaRoot: this.mediaStage,
        mediaCaption: this.mediaCaption,
        title: this.title,
        finePointer: this.finePointer,
      });
    } catch {
      return;
    }
    if (
      this.disposed
      || loadToken !== this.enhancementLoadToken
      || transactionToken !== this.transactionToken
      || this.activeProject !== project.slug
    ) {
      loaded.dispose();
      return;
    }
    this.enhancement = loaded;
    this.replayEnhancement(loaded, context, viewport);
  }

  private replayEnhancement(
    enhancement: CaseEnhancement,
    context: CaseEnhancementOpenContext,
    viewport: CaseEnhancementViewport,
  ): void {
    enhancement.setReduced(this.options.reducedMotion.matches);
    enhancement.open(context);
    enhancement.resize(viewport);
    enhancement.setScrollTop(this.view.scrollTop);
    enhancement.setTransitionProgress(this.progress.value);
  }

  // Builds the case shell — every section EXCEPT the media stage, which
  // attachMedia adds at open (the on-demand media contract counts even a cold
  // <video> as media presence, so the pre-build must not create one). Safe to
  // run against the hidden view: the observers see no intersections until the
  // dialog shows, and activateStep's early return (activeProject is null
  // during a pre-build) is repaired by attachMedia at open.
  private populate(project: Project): void {
    this.releaseMedia();
    // One instrument line (#3): the old rail/meta duo said the year twice.
    this.meta.textContent = `case ${project.slug}..${project.year} / ${project.status}`;
    this.figCaption.textContent = `fig. 01 / ${project.visual.chromeMode} / live`;
    this.title.textContent = project.name;
    this.mountTitleGhosts(project.name);
    this.stampTitleFit();
    this.intro.textContent = project.intro;
    // The why line (#2) is mined from each project's own repo (shared/projects.ts cites
    // sources); a project without one simply keeps the slot collapsed.
    const why = "why" in project ? project.why : undefined;
    this.why.textContent = why ?? "";
    this.why.hidden = why === undefined;
    this.systemTitle.textContent =
      ("systemHeading" in project ? project.systemHeading : undefined) ?? "How it moves.";
    this.decisionsTitle.textContent =
      ("decisionsHeading" in project ? project.decisionsHeading : undefined)
        ?? "Why it is shaped this way.";
    this.facts.replaceChildren(...project.facts.map(([term, value]) => {
      const row = document.createElement("div");
      row.className = "case-view__fact";
      const name = document.createElement("dt");
      name.textContent = term;
      const description = document.createElement("dd");
      description.textContent = value;
      row.append(name, description);
      return row;
    }));

    this.caseContent.render(project);
    this.decisions.replaceChildren(...project.decisions.map((decision, index) => {
      const article = document.createElement("article");
      article.className = "case-view__decision";
      const position = document.createElement("p");
      position.textContent = String(index + 1).padStart(2, "0");
      const title = document.createElement("h4");
      title.textContent = decision.title;
      const detail = document.createElement("p");
      detail.textContent = decision.detail;
      article.append(position, title, detail);
      return article;
    }));
    this.limits.textContent = project.limits;
    const currentIndex = projectIndex(project.slug);
    const nextProject = PROJECTS[(currentIndex + 1) % PROJECTS.length];
    if (nextProject !== undefined) {
      this.handoff.setProject(
        { project, projectIndex: currentIndex },
        { project: nextProject, projectIndex: (currentIndex + 1) % PROJECTS.length },
      );
      this.handoff.setEnabled(true);
    }
    this.prepared = project.slug;
  }

  // Fit-the-field title (#3): the CSS rule sizes the h2 as field-width /
  // --title-em, where --title-em is the name's measured ink width in em
  // (tracking included) — so every name terminates at the bay seam. Measured
  // on a hidden probe under document.body (laid out even while the pre-built
  // view is hidden) through a Range — the same ink metric the seam is judged
  // by; the previous canvas measure understated it ~0.6%, enough to overrun
  // the seam at 2560. If the display face is not loaded yet (deep-link boot),
  // the CSS fallback ratio holds and the fonts.ready hook in start() re-stamps
  // once.
  private readonly stampTitleFit = (): void => {
    const name = this.title.textContent ?? "";
    if (name.length === 0) return;
    const style = getComputedStyle(this.title);
    // The title's tracking as an em ratio (computed px over computed px), so a
    // retune of the .case-view h2 letter-spacing cannot drift the stamp;
    // "normal" parses NaN → 0.
    const tracking = parseFloat(style.letterSpacing) / parseFloat(style.fontSize) || 0;
    const probe = document.createElement("span");
    probe.style.position = "fixed";
    probe.style.visibility = "hidden";
    probe.style.whiteSpace = "pre";
    probe.style.font = `${style.fontWeight} 250px ${style.fontFamily}`;
    probe.style.letterSpacing = `${tracking}em`;
    probe.textContent = name;
    document.body.append(probe);
    const range = document.createRange();
    range.selectNodeContents(probe);
    const advance = range.getBoundingClientRect().width / 250;
    probe.remove();
    this.title.style.setProperty("--title-em", advance.toFixed(4));
  };

  // CMY snap ghosts (§6): three aria-hidden twins of the name stacked under
  // the crisp h2 in the hero's ghost grammar, flashed apart by --case-cmy
  // around the FLIP landing. The name renders via ::before content so the
  // title's textContent stays the pure project name (the dialog label and the
  // e2e title assertions read it). Rebuilt every populate (textContent wipes
  // them).
  private mountTitleGhosts(name: string): void {
    for (const channel of ["c", "m", "y"]) {
      const ghost = document.createElement("span");
      ghost.className = `case-view__title-ghost case-view__title-ghost--${channel}`;
      ghost.setAttribute("aria-hidden", "true");
      ghost.dataset.text = name;
      this.title.append(ghost);
    }
  }

  // The media stage attaches at open, never during pre-build.
  private attachMedia(project: Project): void {
    this.caseMedia.render(project);
    this.activateMediaStep(0);
  }

  private activateMediaStep(index: number): void {
    this.caseMedia.setActiveStep(index);
    this.mediaStage.style.setProperty("--active-step", String(index));
    const count = Math.max(1, getProject(this.activeProject ?? PROJECTS[0].slug).system.length);
    this.mediaStage.style.setProperty("--step-count", String(count));
    this.mediaStage.style.setProperty("--active-position", `${(index / Math.max(1, count - 1)) * 100}%`);
  }

  private printReadout(block: HTMLElement): void {
    let tween: gsap.core.Tween;
    const release = (): void => { this.printTweens.delete(tween); };
    tween = gsap.fromTo(block, { "--print-y": 0 }, {
      "--print-y": 1,
      duration: 0.3,
      ease: "expo.out",
      overwrite: true,
      onComplete: release,
      onInterrupt: release,
    });
    this.printTweens.add(tween);
  }

  private stopTransientTextMotion(): void {
    this.metaDecode?.stop();
    this.metaDecode = null;
    for (const tween of this.printTweens) tween.kill();
    this.printTweens.clear();
    for (const rolls of this.sourceMetaRolls.values()) {
      for (const roll of rolls) roll.dispose();
    }
    this.sourceMetaRolls.clear();
  }

  private readonly handleViewScroll = (): void => {
    const scrollTop = this.view.scrollTop;
    this.enhancement?.setScrollTop(scrollTop);
    // The settle timeline owns bodyScroll (easing case B's hero state in);
    // the scrollTop-0 event from the swap must not stomp it.
    if (this.handoffSettling) return;
    const scrolled = scrollTop > 24;
    if (scrolled !== this.scrolled) {
      this.scrolled = scrolled;
      this.view.dataset.caseScrolled = scrolled ? "true" : "false";
    }
    // bodyScroll dims the mobile ghost machine as the hero scrolls away; on
    // desktop the machine rides out of view with the fig.01 frame, measured
    // from the live rect — so every scroll event asks for a render.
    const span = Math.max(1, this.hero.offsetHeight * 0.7);
    this.bodyScroll = clamp01(scrollTop / span);
    this.emitMotion();
  };

  private releaseMedia(): void {
    this.stopTransientTextMotion();
    this.releaseMediaStage();
    this.prepared = null;
  }

  private releaseMediaStage(): void {
    this.caseMedia.release();
  }

  // ---- Next-case over-scroll handoff (machine-handoff spec) ----------------
  // idle → armed (over-scroll at the true bottom) → committed | sprung → idle.
  // One scalar handoffP drives everything: ARM 0–0.30 is chrome-only (diff
  // header, meter, rail re-type), MORPH 0.30–0.85 drives the machine travel
  // (emitted as the handoff's progress), SETTLE at 1 swaps to the next case.

  private settleHandoff(slug: ProjectSlug, quietFocus: boolean): void {
    const token = this.beginTransaction();
    const project = getProject(slug);
    history.replaceState(
      createIndexEntry({ scrollY: this.returnY, focusProject: slug }),
      "",
      indexUrl(),
    );
    history.pushState(
      createCaseEntry({ project: slug, returnY: this.returnY, source: "pushed" }),
      "",
      buildProjectUrl(slug),
    );
    const nameElement = this.actions.querySelector<HTMLElement>(".case-view__next-name");
    const sourceBounds = nameElement !== null ? this.textBounds(nameElement) : null;
    this.enhancement?.close();
    this.activeProject = slug;
    this.populate(project);
    this.attachMedia(project);
    this.caseMedia.start();
    document.title = `${project.name} — b4r7x`;
    this.handoffSettling = true;
    this.view.scrollTop = 0;
    this.scrolled = false;
    this.view.dataset.caseScrolled = "false";
    this.view.dataset.caseTerminus = "false";
    this.title.classList.toggle("case-view__title-focus-quiet", quietFocus);
    this.title.focus({ preventScroll: true });
    gsap.set(this.title, { clearProps: "transform,opacity,visibility" });
    const targetBounds = this.textBounds(this.title);
    this.flipCentre = {
      srcX: targetBounds.left + targetBounds.width / 2,
      srcY: targetBounds.top + targetBounds.height / 2,
      tgtX: targetBounds.left + targetBounds.width / 2,
      tgtY: targetBounds.top + targetBounds.height / 2,
    };
    const viewport = this.measureEnhancementViewport();
    this.enhancementViewport = viewport;
    this.enhancementOpenContext = {
      project,
      origin: null,
      darkOrigin: this.darkOrigin,
      titlePath: {
        from: { x: this.flipCentre.srcX, y: this.flipCentre.srcY },
        to: { x: this.flipCentre.tgtX, y: this.flipCentre.tgtY },
      },
      viewport,
      scrollTop: 0,
    };
    void this.loadEnhancementFor(project, token);
    const copy = Array.from(this.content.querySelectorAll<HTMLElement>(CASE_REVEAL_SELECTOR));
    void this.transition.settleHandoff({
      sourceTitleRect: sourceBounds,
      initialBodyScroll: this.bodyScroll,
      nodes: {
        content: this.content,
        title: this.title,
        revealNodes: copy,
        chromeNodes: [this.closeButton, this.orient],
      },
      onBodyScroll: (value) => {
        this.bodyScroll = value;
        this.emitMotion();
      },
    }).then((result) => {
      if (result !== "completed" || token !== this.transactionToken || this.disposed) return;
      this.handoffSettling = false;
      this.handoff.reset();
      this.emitMotion();
    });
  }

  private readonly emitMotion = (): void => {
    const project = this.activeProject;
    if (project === null) return;
    if (this.progress.value <= 0) {
      this.options.onMotion({ kind: "index" });
      return;
    }
    this.options.onMotion({
      kind: "case",
      projectIndex: projectIndex(project),
      progress: this.progress.value,
      bodyScroll: this.bodyScroll,
      handoff: this.handoffDestinationIndex === null
        ? null
        : { toProjectIndex: this.handoffDestinationIndex, progress: this.handoffMorph },
    });
  };

  private readonly handleTransitionUpdate = (): void => {
    this.emitMotion();
    this.enhancement?.setTransitionProgress(this.progress.value);
    // CMY snap (§6): a restrained bell on the title's ghost twins around the
    // FLIP landing — a pure function of progress, so the close replays the
    // reverse film. Off under reduced motion and on coarse pointers (the
    // hard-no list); duration-0 opens jump p straight to 1, where the bell is
    // already zero.
    const t = (this.progress.value - CMY_CENTRE) / CMY_WIDTH;
    const snap = this.options.reducedMotion.matches || !this.finePointer.matches
      ? 0
      : Math.exp(-t * t);
    this.title.style.setProperty("--case-cmy", snap < 0.01 ? "0" : snap.toFixed(3));
  };

  private readonly handleResize = (): void => {
    if (this.view.hidden) return;
    const viewport = this.measureEnhancementViewport();
    this.enhancementViewport = viewport;
    this.enhancement?.resize(viewport);
  };

  private setBackgroundInert(inert: boolean): void {
    if (inert) {
      this.backgroundInertState ??= {
        main: this.pageMain.inert,
        footer: this.pageFooter.inert,
        header: this.pageHeader.inert,
        skipLink: this.skipLink.inert,
      };
      this.pageMain.inert = true;
      this.pageFooter.inert = true;
      this.pageHeader.inert = true;
      this.skipLink.inert = true;
      // The revealed footer and the ending's diff header are fixed elements
      // stacked under the transparent case view; on a case opened at the
      // document end they paint straight through the settled black page
      // (data-ending-visible is scroll-driven and the document is frozen while
      // a case is open). Hidden with the same lifecycle as the inert flip.
      this.pageFooter.style.visibility = "hidden";
      this.endingDiff?.style.setProperty("visibility", "hidden");
      return;
    }

    const state = this.backgroundInertState;
    if (state === null) return;
    this.pageMain.inert = state.main;
    this.pageFooter.inert = state.footer;
    this.pageHeader.inert = state.header;
    this.skipLink.inert = state.skipLink;
    this.pageFooter.style.removeProperty("visibility");
    this.endingDiff?.style.removeProperty("visibility");
    this.backgroundInertState = null;
  }

  private cancelRestore(token?: number): void {
    if (token !== undefined && this.pendingScrollBehavior?.token !== token) return;
    cancelAnimationFrame(this.restoreRaf);
    cancelAnimationFrame(this.restoreInnerRaf);
    this.restoreRaf = 0;
    this.restoreInnerRaf = 0;
    const pending = this.pendingScrollBehavior;
    this.pendingScrollBehavior = null;
    if (pending !== null) pending.root.style.scrollBehavior = pending.value;
  }

  private restoreLocation(
    returnY: number,
    target: HTMLAnchorElement | null,
    token: number,
  ): void {
    this.cancelRestore();
    const root = document.documentElement;
    const previousScrollBehavior = root.style.scrollBehavior;
    this.pendingScrollBehavior = { root, value: previousScrollBehavior, token };
    root.style.scrollBehavior = "auto";
    window.scrollTo({ left: 0, top: returnY, behavior: "auto" });

    this.restoreRaf = requestAnimationFrame(() => {
      if (token !== this.transactionToken || this.disposed) {
        this.cancelRestore(token);
        return;
      }
      this.restoreRaf = 0;
      this.restoreInnerRaf = requestAnimationFrame(() => {
        if (token !== this.transactionToken || this.disposed) {
          this.cancelRestore(token);
          return;
        }
        this.restoreInnerRaf = 0;
        const pending = this.pendingScrollBehavior;
        if (pending?.token !== token) return;
        this.pendingScrollBehavior = null;
        pending.root.style.scrollBehavior = pending.value;
        if (target !== null) {
          const copy = target.closest<HTMLElement>("[data-journey-copy]");
          if (copy !== null) {
            copy.inert = false;
            copy.style.removeProperty("pointer-events");
          }
          target.focus({ preventScroll: true });
        }
      });
    });
  }

  private findTrigger(slug: ProjectSlug): HTMLAnchorElement | null {
    return document.querySelector<HTMLAnchorElement>(`[data-case-trigger="${slug}"]`);
  }

  private projectScrollPosition(slug: ProjectSlug): number {
    // The beats live on the pinned work stage's time axis: land a third into
    // the slice (the directory dial-in grammar) so the restored copy is
    // engaged. The static fallback layout centers the article instead.
    const returnPosition = this.options.resolveProjectReturnPosition(projectIndex(slug));
    if (returnPosition !== null) return Math.max(0, returnPosition);
    const project = document.querySelector<HTMLElement>(`[data-project="${slug}"]`);
    if (project === null) return 0;
    const bounds = project.getBoundingClientRect();
    const documentTop = window.scrollY + bounds.top;
    return Math.max(0, documentTop - (window.innerHeight - bounds.height) / 2);
  }

  private textBounds(element: HTMLElement): DOMRect {
    const range = document.createRange();
    range.selectNodeContents(element);
    const bounds = range.getBoundingClientRect();
    return bounds.width > 0 && bounds.height > 0
      ? bounds
      : element.getBoundingClientRect();
  }
}
