import { gsap } from "gsap";
import {
  PROJECTS,
  type CaseRegistry,
  type PortfolioProject,
  type ProjectSlug,
  type RegistryEntry,
  type TraceMedia,
} from "./data";
import {
  buildProjectUrl,
  createCaseEntry,
  createIndexEntry,
  isProjectSlug,
  isUnmodifiedPrimaryClick,
  parseHistoryState,
  parseRoute,
} from "./case-routing";
import { CaseAmbient } from "./case-ambient";
import { GlyphDrain, PAPER_EDGE_HEIGHT, paintPaperEdge } from "./case-drain";
import { bindGlyphRoll, createDecode, type DecodeHandle } from "./chrome-motion";
import { attach as attachMediaDevelop, type MediaDevelopHandle } from "./media-develop";
import { pauseScrollEngine, resumeScrollEngine } from "./scroll-engine";
import { measureWorkStage, workBeatLanding, workBeatOf } from "./work-stage";

type CaseMotion = {
  readonly projectIndex: number;
  readonly progress: number;
  // 0 while the hero (with the fig.01 instrument) is in view, ramping to 1 as
  // the case body scrolls past it — dims the background machine so body copy
  // loses the faint glyph noise while the fig.01 region stays bright at rest.
  readonly bodyScroll: number;
  // Next-case handoff: while a handoff is live these drive the case→case
  // machine morph (thread-organism). Absent when no handoff is running.
  readonly handoffTo?: number;
  readonly handoffProgress?: number;
};

type HandoffState = "idle" | "armed" | "committed" | "sprung";

type CaseControllerOptions = {
  readonly reducedMotion: MediaQueryList;
  readonly onMotion: (motion: CaseMotion) => void;
};

type BackgroundInertState = {
  readonly main: boolean;
  readonly footer: boolean;
  readonly header: boolean;
  readonly skipLink: boolean;
};

type Project = PortfolioProject;

// `registry` is present on only some projects; `as const satisfies` drops the
// optional key from the members that omit it, so read it through an `in` guard.
// Window-chrome title for the media instrument frame (W5b): the real asset
// path, home-relative, so the label never drifts from what actually ships.
function assetWindowTitle(src: string): string {
  const base = import.meta.env.BASE_URL;
  return `~/${src.startsWith(base) ? src.slice(base.length) : src}`;
}

function projectRegistry(project: Project): CaseRegistry | undefined {
  return "registry" in project ? project.registry : undefined;
}

const CASE_REVEAL_SELECTOR = ".case-view__reveal:not([data-case-close])";

// The title FLIP runs over this sub-window of the (linear) transition progress,
// matching the title tween below (duration*0.08 … duration*0.80). The coverage
// ink samples the drain at the FLIP-interpolated title centre over the same
// window, so it needs no per-frame layout read.
const FLIP_START = 0.08;
const FLIP_END = 0.8;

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
const OPEN_DURATION = 1.6;
const CLOSE_DURATION = 0.92;
const DRAIN_WINDOW = 0.65;
const DRAIN_EXIT_START = 0.7;
const DRAIN_EXIT_END = 0.94;

// Hover-intent delay before the case shell pre-builds for a project row; a
// keyboard focus pre-builds immediately.
const PREPARE_HOVER_MS = 120;

// Over-scroll handoff tuning (machine-handoff spec §2): raw wheel/touch delta
// accumulates only at the true scroller bottom with rubber-band resistance;
// crossing the threshold commits, releasing below it always springs back.
// 2026-07-17 (user: the commit came too fast): threshold 340 → 600 raises the
// integrated wheel travel to ~870 raw px (~8 sustained notches, was ~4-5), so
// a casual momentum tail arms and springs back instead of committing.
const HANDOFF_THRESHOLD_PX = 600;
// Inertia tails at the scroller bottom stay below this band and never arm the
// trailer — arming requires real over-scroll intent (A2 §4).
const HANDOFF_DEADZONE_PX = 90;
const HANDOFF_ARM_BAND = 0.3;
// The longer pull spends several discrete wheel notches; notch mice pause
// 150-200ms between clicks, so the uncommitted-arm spring-back waits a beat
// longer before firing.
const HANDOFF_RELEASE_MS = 240;
// Touch drags carry no wheel-style delta multiplication and stop dead at
// finger lift (no momentum reaches touchmove), so raw finger travel is scaled
// up to keep the commit reachable in one drag — just over half the screen
// (~460px on 390x844; a third before the 2026-07-17 budget raise).
const HANDOFF_TOUCH_SCALE = 1.9;
// The machine morph occupies this sub-window of the handoff scalar; the arm
// band below it is chrome-only (rail re-type, diff header, meter).
const HANDOFF_MORPH_START = 0.3;
const HANDOFF_MORPH_END = 0.85;

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function expoInOut(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x < 0.5
    ? Math.pow(2, 20 * x - 10) / 2
    : (2 - Math.pow(2, -20 * x + 10)) / 2;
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
// pattern as main.ts's glyph-contour hook; the e2e transition gates read it.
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
  private readonly drainCanvas = requiredDescendant(this.view, "[data-case-drain]", HTMLCanvasElement);
  private readonly drain = new GlyphDrain(this.drainCanvas);
  // The decisions band's static edge strips (#10), painted in resizeDrain.
  private readonly paperEdges = Array.from(
    this.view.querySelectorAll<HTMLCanvasElement>("[data-case-paper-edge]"),
  );
  private readonly ambient = new CaseAmbient(
    requiredDescendant(this.view, "[data-case-ambient]", HTMLCanvasElement),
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
  private readonly orientIndex = requiredDescendant(this.orient, "[data-orient-index]", HTMLElement);
  private readonly orientLabel = requiredDescendant(this.orient, "[data-orient-label]", HTMLElement);
  private readonly registrySection = requiredElement("case-registry", HTMLElement);
  private readonly registryEyebrow = requiredElement("case-registry-eyebrow", HTMLElement);
  private readonly registryTitle = requiredElement("case-registry-title", HTMLElement);
  private readonly registryList = requiredElement("case-registry-list", HTMLElement);
  private readonly registryDetail = requiredElement("case-registry-detail", HTMLElement);
  private readonly registryLocus = requiredElement("case-registry-locus", HTMLElement);
  private readonly registryFields = requiredElement("case-registry-fields", HTMLElement);
  private readonly registryCaption = requiredElement("case-registry-caption", HTMLElement);
  private readonly registryNav = requiredElement("case-registry-nav", HTMLElement);
  private readonly registryPosition = requiredElement("case-registry-position", HTMLElement);
  private readonly registryPrev = requiredElement("case-registry-prev", HTMLButtonElement);
  private readonly registryNext = requiredElement("case-registry-next", HTMLButtonElement);
  private readonly registryStatus = requiredElement("case-registry-status", HTMLElement);
  private readonly steps = requiredElement("case-steps", HTMLElement);
  private readonly stepPanel = requiredElement("case-step-panel", HTMLElement);
  private readonly stepPosition = requiredElement("case-step-position", HTMLElement);
  private readonly stepNav = requiredElement("case-step-nav", HTMLElement);
  private readonly stepPrev = requiredElement("case-step-prev", HTMLButtonElement);
  private readonly stepNext = requiredElement("case-step-next", HTMLButtonElement);
  private readonly stepStatus = requiredElement("case-step-status", HTMLElement);
  private readonly stepBody = requiredElement("case-step-body", HTMLElement);
  private readonly stepTitle = requiredElement("case-step-title", HTMLElement);
  private readonly stepDetail = requiredElement("case-step-detail", HTMLElement);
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
  private drainSize = { width: 0, height: 0, dpr: 0 };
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
  // Mirrors the .case-view__ambient display:none breakpoint.
  private readonly ambientNarrow = window.matchMedia("(max-width: 52rem)");
  private activeProject: ProjectSlug | null = null;
  private returnY = 0;
  private timeline: gsap.core.Timeline | null = null;
  private activeVideo: HTMLVideoElement | null = null;
  private mediaDevelop: MediaDevelopHandle | null = null;
  private mediaDevelopObserver: IntersectionObserver | null = null;
  private sourceTitle: HTMLElement | null = null;
  private backgroundInertState: BackgroundInertState | null = null;
  private activeRegistry: readonly RegistryEntry[] = [];
  private activeStepIndex = 0;
  private activeRegistryIndex = 0;
  private systemMapDispose: (() => void) | null = null;
  private orientObserver: IntersectionObserver | null = null;
  private terminusObserver: IntersectionObserver | null = null;
  // Hunk typeset (#7): a one-shot IO stamps data-hunk-live as each divider
  // enters the case scroller; the label decodes and the hairline draws in CSS.
  private hunkObserver: IntersectionObserver | null = null;
  private hunkDecodes: DecodeHandle[] = [];
  // Readout print (#4): the bay panels' mono lines glyph-settle through these.
  private registryDecodes: DecodeHandle[] = [];
  private stepDecode: DecodeHandle | null = null;
  // Case-file entrance: the instrument line decodes as the FLIP lands.
  private metaDecode: DecodeHandle | null = null;
  // Index rows whose meta spans already carry a glyph roll (bound at first open).
  private readonly rolledMetas = new WeakSet<HTMLElement>();
  private scrolled = false;
  private readonly handoffRoot = requiredDescendant(this.view, "[data-case-handoff]", HTMLElement);
  private readonly handoffFrom = requiredDescendant(this.handoffRoot, "[data-handoff-from]", HTMLElement);
  private readonly handoffToLine = requiredDescendant(this.handoffRoot, "[data-handoff-to]", HTMLElement);
  private readonly handoffStatus = requiredDescendant(this.handoffRoot, "[data-handoff-status]", HTMLElement);
  private handoffState: HandoffState = "idle";
  private readonly handoffTransitions: string[] = [];
  private handoffOverscroll = 0;
  private readonly handoffP = { value: 0 };
  private handoffTween: gsap.core.Tween | null = null;
  private handoffReleaseTimer = 0;
  private handoffToIndex: number | null = null;
  private handoffMorph = 0;
  private handoffApplied = false;
  private handoffQuietFocus = true;
  private handoffSettling = false;
  private handoffScramble = 0;
  private handoffTouchY: number | null = null;
  private webglDown = false;
  // Slug whose case shell (everything but the media stage) is already built in
  // the hidden view — hover-intent/focus pre-builds it so open() skips the
  // populate work that used to run as a long task on the click frame.
  private prepared: ProjectSlug | null = null;
  private prepareTimer = 0;
  // Deferred media activation, set by renderMedia: the cold build creates DOM
  // only; running this promotes it (poster/preload/autoplay, image src, system
  // map loop, develop shader) — media loads at open, never at pre-build.
  private mediaWarmup: (() => void) | null = null;
  // The ending's diff header paints through the transparent case view (fixed,
  // z-below the dialog) when a case opens at the document end; hidden together
  // with the footer while the background is inert.
  private readonly endingDiff = document.querySelector<HTMLElement>(".ending-diff");

  constructor(private readonly options: CaseControllerOptions) {}

  start(): void {
    history.scrollRestoration = "manual";
    document.addEventListener("click", this.handleDocumentClick);
    window.addEventListener("popstate", this.handlePopState);
    window.addEventListener("resize", this.handleResize, { passive: true });
    this.closeButton.addEventListener("click", this.handleCloseClick);
    this.view.addEventListener("keydown", this.handleDialogKeydown);
    this.view.addEventListener("scroll", this.handleViewScroll, { passive: true });
    this.steps.addEventListener("click", this.handleStepClick);
    this.steps.addEventListener("keydown", this.handleStepKeydown);
    this.stepNav.addEventListener("click", this.handleStepNav);
    this.registryList.addEventListener("click", this.handleRegistryClick);
    this.registryList.addEventListener("keydown", this.handleRegistryKeydown);
    this.registryNav.addEventListener("click", this.handleRegistryNav);
    // Case-shell pre-build on hover-intent / keyboard focus of a project row.
    document.addEventListener("pointerover", this.handleTriggerIntent, { passive: true });
    document.addEventListener("pointerout", this.handleTriggerIntentEnd, { passive: true });
    document.addEventListener("focusin", this.handleTriggerIntent);
    // Over-scroll handoff: raw deltas, non-passive so the accumulation can own
    // the wheel at the scroller bottom. Reduced motion returns before any
    // preventDefault (spec §5), so native scroll stays untouched there.
    this.view.addEventListener("wheel", this.handleHandoffWheel, { passive: false });
    this.view.addEventListener("touchstart", this.handleHandoffTouchStart, { passive: true });
    this.view.addEventListener("touchmove", this.handleHandoffTouchMove, { passive: false });
    this.view.addEventListener("touchend", this.handleHandoffTouchEnd, { passive: true });
    this.handoffRoot.addEventListener("click", this.handleHandoffTap);
    window.addEventListener("b4r7x:webgl-fallback", this.handleWebglFallback);
    // Re-stamp the title fit once the display face is in (no-op pre-populate).
    void document.fonts.ready.then(this.stampTitleFit);
    // Test hook: the state machine contract (spring-back never navigates,
    // commit navigates) is asserted through these in case-studies.spec.ts.
    (window as unknown as { __caseHandoff?: unknown }).__caseHandoff = {
      state: () => this.handoffState,
      transitions: () => [...this.handoffTransitions],
    };
    if (caseTransitionDiagnosticsRequested()) {
      (window as unknown as { __caseTransition?: unknown }).__caseTransition = {
        progress: () => this.progress.value,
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
          this.drain.coverageAt(x, y, clamp01(this.progress.value / DRAIN_WINDOW)),
        drainAlphaAt: (x: number, y: number) => this.drain.alphaAt(x, y),
        // Evidence scripts scrub the live open/close timeline through this.
        timeline: () => this.timeline,
      };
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

  dispose(): void {
    this.timeline?.kill();
    document.removeEventListener("click", this.handleDocumentClick);
    window.removeEventListener("popstate", this.handlePopState);
    window.removeEventListener("resize", this.handleResize);
    this.drain.dispose();
    this.ambient.dispose();
    this.closeButton.removeEventListener("click", this.handleCloseClick);
    this.view.removeEventListener("keydown", this.handleDialogKeydown);
    this.view.removeEventListener("scroll", this.handleViewScroll);
    this.steps.removeEventListener("click", this.handleStepClick);
    this.steps.removeEventListener("keydown", this.handleStepKeydown);
    this.stepNav.removeEventListener("click", this.handleStepNav);
    this.registryList.removeEventListener("click", this.handleRegistryClick);
    this.registryList.removeEventListener("keydown", this.handleRegistryKeydown);
    this.registryNav.removeEventListener("click", this.handleRegistryNav);
    window.clearTimeout(this.prepareTimer);
    document.removeEventListener("pointerover", this.handleTriggerIntent);
    document.removeEventListener("pointerout", this.handleTriggerIntentEnd);
    document.removeEventListener("focusin", this.handleTriggerIntent);
    this.view.removeEventListener("wheel", this.handleHandoffWheel);
    this.view.removeEventListener("touchstart", this.handleHandoffTouchStart);
    this.view.removeEventListener("touchmove", this.handleHandoffTouchMove);
    this.view.removeEventListener("touchend", this.handleHandoffTouchEnd);
    this.handoffRoot.removeEventListener("click", this.handleHandoffTap);
    window.removeEventListener("b4r7x:webgl-fallback", this.handleWebglFallback);
    delete (window as unknown as { __caseTransition?: unknown }).__caseTransition;
    this.clearHandoff();
    this.releaseMedia();
    this.setBackgroundInert(false);
    this.sourceTitle?.style.removeProperty("visibility");
    this.sourceTitle = null;
  }

  private readonly handleDocumentClick = (event: MouseEvent): void => {
    if (!isUnmodifiedPrimaryClick(event)) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const trigger = target.closest<HTMLAnchorElement>("[data-case-trigger]");
    if (trigger === null) return;
    const slug = trigger.dataset.caseTrigger;
    const route = parseRoute(new URL(trigger.href));
    if (route.kind !== "case" || route.project !== slug) return;

    // The NEXT CASE row runs the handoff choreography timeline-driven (same
    // scalar as the over-scroll path). Reduced motion returns WITHOUT
    // preventDefault — the row stays a plain link and navigates natively
    // (spec §5). WebGL-down falls through to the standard open (fallback
    // ladder), keeping every existing contract.
    if (trigger.classList.contains("case-view__next-link") && this.activeProject !== null && !this.view.hidden) {
      if (this.options.reducedMotion.matches) return;
      if (!this.webglDown && this.handoffState !== "committed") {
        event.preventDefault();
        // event.detail === 0 marks a keyboard-activated click: keep the
        // designed focus ring on the settled title for that path.
        this.commitHandoff(event.detail !== 0);
        return;
      }
      if (this.handoffState === "committed") {
        event.preventDefault();
        return;
      }
    }

    event.preventDefault();
    const savedY = window.scrollY;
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
    if (this.handoffState === "committed") return;
    if (this.handoffState !== "idle") this.clearHandoff();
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
      if (this.handoffState === "armed") {
        this.springBackHandoff();
        return;
      }
      if (this.handoffState === "committed") return;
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

  private readonly handleStepClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>("[data-case-step]");
    if (button === null) return;
    const index = Number(button.dataset.caseStep);
    if (!Number.isInteger(index)) return;
    this.activateStep(index, false);
  };

  private readonly handleStepKeydown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || target.dataset.caseStep === undefined) return;
    const buttons = Array.from(this.steps.querySelectorAll<HTMLButtonElement>("[data-case-step]"));
    if (buttons.length === 0) return;
    const current = buttons.indexOf(target);
    let next = current;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (current + 1) % buttons.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (current - 1 + buttons.length) % buttons.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    else return;

    event.preventDefault();
    buttons[next]?.focus();
    this.activateStep(next, false);
  };

  // Bay-nav stepper (mobile arrows): clamps at the ends via aria-disabled —
  // the tablist's own keyboard wrap above stays untouched. The visible readout
  // decodes mid-flight, so the announcement lives on a separate status node
  // written only here (no double-speak with the focused tab's name).
  private readonly handleStepNav = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>("[data-step-nav]");
    if (button === null || button.getAttribute("aria-disabled") === "true") return;
    const slug = this.activeProject;
    if (slug === null) return;
    const system = getProject(slug).system;
    const next = this.activeStepIndex + (button.dataset.stepNav === "next" ? 1 : -1);
    if (next < 0 || next >= system.length) return;
    this.activateStep(next, false);
    this.stepStatus.textContent = `Stage ${next + 1} of ${system.length}: ${system[next]?.title ?? ""}`;
  };

  private open(
    slug: ProjectSlug,
    returnY: number,
    trigger: HTMLAnchorElement | null,
    immediate: boolean,
  ): void {
    const project = getProject(slug);
    this.timeline?.kill();
    if (this.handoffState !== "idle" || this.handoffToIndex !== null) this.clearHandoff();
    this.activeProject = slug;
    this.returnY = returnY;
    if (this.prepared !== slug) this.populate(project);
    // Drain origin = the clicked row centre, measured before the background is
    // made inert (R5). A keyboard/deep-link open has no trigger and keeps the
    // drain's viewport-centre default.
    const triggerBounds = trigger?.getBoundingClientRect() ?? null;
    this.view.hidden = false;
    this.view.setAttribute("aria-hidden", "false");
    this.view.scrollTop = 0;
    this.scrolled = false;
    this.bodyScroll = 0;
    this.view.dataset.caseScrolled = "false";
    this.view.dataset.caseTerminus = "false";
    document.documentElement.dataset.caseOpen = "true";
    // Freezes in-flight wheel inertia the moment the case opens (else the
    // background glides during the drain transition); the case body itself
    // stays a native scroller via data-lenis-prevent.
    pauseScrollEngine();
    this.setBackgroundInert(true);
    this.resizeDrain();
    // main.ts publishes --page-bg (inversion-scaled) every rendered frame and
    // the WebGL-down fallback pins it to #000, so the computed value IS the
    // live inversion under the case at open.
    this.darkOrigin = readDarkOrigin();
    this.drain.setDarkOrigin(this.darkOrigin);
    // 2D dust behind the hero (case-ambient.ts): desktop fine-pointer only;
    // deliberately NOT gated on webglDown — with the machine down this layer
    // is the case's fallback atmosphere.
    if (this.finePointer.matches && !this.ambientNarrow.matches) {
      this.ambient.setScrollTop(0);
      // Reduced motion renders one static frame instead of the drift loop.
      this.ambient.start(this.options.reducedMotion.matches);
    }
    if (triggerBounds !== null) {
      this.drain.setOrigin(
        triggerBounds.left + triggerBounds.width / 2,
        triggerBounds.top + triggerBounds.height / 2,
      );
    }
    // Focus lands on the case title (the FLIP's destination) rather than the
    // close button; the Tab trap, Escape, and restore-to-trigger contracts are
    // unchanged (2026-07-15: closeButton open-focus contract moved in
    // case-studies.spec.ts to the title). Deep-link opens (immediate) focus the
    // title as an announcement, not a keyboard gesture — the quiet-focus class
    // suppresses the designed ring for that one path only.
    this.title.classList.toggle("case-view__title-focus-quiet", immediate);
    this.title.focus({ preventScroll: true });
    document.title = `${project.name} — b4r7x`;
    this.attachMedia(project);
    this.warmMedia();
    this.startMedia();

    const duration = this.options.reducedMotion.matches || immediate ? 0 : OPEN_DURATION;
    gsap.set(this.title, { clearProps: "transform,opacity,visibility" });
    const sourceTitle = trigger?.querySelector<HTMLElement>("h3") ?? null;
    this.sourceTitle?.style.removeProperty("visibility");
    this.sourceTitle = sourceTitle;
    const titleStart = this.titleTransform(sourceTitle);
    // Capture the FLIP centres while the source title is still visible and the
    // target title carries no transform (clearProps ran above).
    const targetBounds = this.textBounds(this.title);
    const sourceBounds = sourceTitle !== null ? this.textBounds(sourceTitle) : targetBounds;
    this.flipCentre = {
      srcX: sourceBounds.left + sourceBounds.width / 2,
      srcY: sourceBounds.top + sourceBounds.height / 2,
      tgtX: targetBounds.left + targetBounds.width / 2,
      tgtY: targetBounds.top + targetBounds.height / 2,
    };
    this.sourceTitle?.style.setProperty("visibility", "hidden");
    const copy = Array.from(this.content.querySelectorAll<HTMLElement>(CASE_REVEAL_SELECTOR));
    // Case-file entrance grammar: the hero copy arrives in the case's own
    // language — the instrument line decodes as the FLIP lands, the intro and
    // facts print behind the --print-y sweep — so only the below-fold sections
    // keep the plain fade. Duration 0 (reduced motion, deep link) resolves
    // everything instantly through the plain path.
    const heroPrint = duration > 0
      ? [this.intro, this.why, this.facts].filter((element) => !element.hidden)
      : [];
    const heroStaged = duration > 0 ? [this.meta, ...heroPrint] : [];
    const foldCopy = copy.filter((element) => !heroStaged.includes(element));
    if (heroStaged.length > 0) gsap.set(heroStaged, { autoAlpha: 0 });
    // The html[data-case-open] rule snaps the landing copy to visibility:hidden
    // the moment the case opens; ride the same timeline instead so it fades with
    // the wipe. The fade lives on `filter` (not opacity — main.ts updateCopy owns
    // inline opacity every rendered frame) with an inline visibility override for
    // the window; both are cleared right after so the rule owns the steady state.
    const journeyCopy = Array.from(
      document.querySelectorAll<HTMLElement>("main [data-journey-copy]"),
    );
    // Radial index exit: sibling copy groups fall in distance order from the
    // clicked row (45ms per rank, same filter fade) — the drain's front passing
    // through the DOM copy. Trigger-less opens keep the single fade.
    const exitDelay = new Map<HTMLElement, number>();
    if (duration > 0 && triggerBounds !== null) {
      const originX = triggerBounds.left + triggerBounds.width / 2;
      const originY = triggerBounds.top + triggerBounds.height / 2;
      journeyCopy
        .map((element) => {
          const bounds = element.getBoundingClientRect();
          return {
            element,
            distance: Math.hypot(
              bounds.left + bounds.width / 2 - originX,
              bounds.top + bounds.height / 2 - originY,
            ),
          };
        })
        .sort((a, b) => a.distance - b.distance)
        .forEach(({ element }, rank) => exitDelay.set(element, rank * 0.045));
    }
    const exitSpan = Math.max(0, ...exitDelay.values());
    // The clicked row acknowledges the event: its meta spans glyph-roll once
    // as the name lifts out (bindGlyphRoll listens on the parent meta line, so
    // one synthetic pointerenter plays all three).
    if (duration > 0 && trigger !== null) {
      const rowMeta = trigger.querySelector<HTMLElement>(".project__meta");
      if (rowMeta !== null) {
        if (!this.rolledMetas.has(rowMeta)) {
          this.rolledMetas.add(rowMeta);
          for (const span of rowMeta.querySelectorAll<HTMLElement>("span")) {
            bindGlyphRoll(span, this.options.reducedMotion, { pinLabel: false });
          }
        }
        rowMeta.dispatchEvent(new PointerEvent("pointerenter"));
      }
    }
    // The three simultaneous choreographies are all pure functions of `progress`:
    // the drain wipe + the machine's quiet resolve (via emitMotion → setCaseMotion)
    // are stepped in handleTransitionUpdate; the title FLIP and copy reveal are
    // authored tweens on the same timeline. The drain completes its wipe by
    // DRAIN_WINDOW and un-resolves over DRAIN_EXIT so the settled machine
    // fades in on the black page behind it (renderDrainFrame).
    this.progress.value = 0;
    this.renderDrainFrame();
    this.timeline = gsap.timeline({ defaults: { overwrite: "auto" } });
    this.timeline
      // Linear progress so the drain wipe + machine travel play out steadily over
      // the whole duration (an eased scalar would flash the wipe through its
      // visible band in a few frames). The title FLIP keeps its own expo.inOut
      // sub-window below (the preserved 0.08…0.80 landing contract).
      .to(this.progress, {
        value: 1,
        duration,
        ease: "none",
        onUpdate: this.handleTransitionUpdate,
        onComplete: this.handleTransitionUpdate,
      }, 0)
      .fromTo(this.title, {
        ...titleStart,
        autoAlpha: immediate ? 0 : 1,
        transformOrigin: "0 0",
      }, {
        x: 0,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        autoAlpha: 1,
        duration: duration * 0.72,
        ease: "expo.inOut",
      }, duration * 0.08)
      .fromTo(foldCopy, {
        autoAlpha: 0,
        y: this.options.reducedMotion.matches ? 0 : 24,
      }, {
        autoAlpha: 1,
        y: 0,
        duration: duration * 0.45,
        stagger: duration * 0.035,
        ease: "power3.out",
      }, duration * 0.38)
      .fromTo(journeyCopy, {
        visibility: "visible",
        filter: "opacity(1)",
      }, {
        filter: "opacity(0)",
        duration: duration * 0.3,
        ease: "power2.out",
        immediateRender: true,
        stagger: (_index: number, target: unknown) =>
          exitDelay.get(target as HTMLElement) ?? 0,
      }, 0)
      .set(journeyCopy, { clearProps: "filter,visibility" }, duration * 0.32 + exitSpan)
      // The fixed chrome (close button, orientation readout) is not part of the
      // copy stagger; give it its own progress-driven fade so it never pops in
      // fully formed at t=0 over the still-fading landing header.
      .fromTo([this.closeButton, this.orient], {
        autoAlpha: 0,
      }, {
        autoAlpha: 1,
        duration: duration * 0.3,
        ease: "power2.out",
        immediateRender: true,
      }, duration * 0.62)
      // Hand the chrome back to CSS at settle so scroll-driven rules (the
      // orient fade at the footer terminus) are not shadowed by inline opacity.
      .set([this.closeButton, this.orient], { clearProps: "opacity,visibility" }, duration);
    if (duration > 0) {
      // Intro, why and facts print top-to-bottom behind the sweep rule while
      // the drain wipe settles; the instrument line decodes as the FLIP lands.
      heroPrint.forEach((block, index) => {
        this.timeline?.call(() => {
          gsap.set(block, { autoAlpha: 1 });
          this.printReadout(block);
        }, [], duration * 0.5 + index * 0.09);
      });
      this.timeline.call(() => {
        gsap.set(this.meta, { autoAlpha: 1 });
        this.metaDecode ??= createDecode(this.meta, this.options.reducedMotion, { windowMs: 240 });
        this.metaDecode.decodeTo(this.meta.textContent ?? "");
      }, [], duration * 0.7);
    }
  }

  private close(returnY: number, focusProject: ProjectSlug | null): void {
    if (this.activeProject === null) {
      this.restoreLocation(returnY, null);
      resumeScrollEngine();
      return;
    }

    this.timeline?.kill();
    if (this.handoffState !== "idle" || this.handoffToIndex !== null) this.clearHandoff();
    this.activeVideo?.pause();
    const duration = this.options.reducedMotion.matches ? 0 : CLOSE_DURATION;
    const target = focusProject === null ? null : this.findTrigger(focusProject);
    const animationTarget = target !== null && this.isInViewport(target) ? target : null;
    const targetTitle = animationTarget?.querySelector<HTMLElement>("h3") ?? null;
    const titleEnd = this.titleTransform(targetTitle);
    const copy = this.content.querySelectorAll<HTMLElement>(CASE_REVEAL_SELECTOR);
    const journeyCopy = Array.from(
      document.querySelectorAll<HTMLElement>("main [data-journey-copy]"),
    );
    // Close is `progress` played backward = the exact reverse film of the open
    // (the drain render is a pure function of progress; the origin is kept from
    // the open so the wipe retreats to where it grew). The title FLIPs back to
    // the destination trigger.
    this.timeline = gsap.timeline({
      defaults: { overwrite: "auto" },
      onComplete: () => {
        this.view.hidden = true;
        this.view.setAttribute("aria-hidden", "true");
        delete document.documentElement.dataset.caseOpen;
        gsap.set(journeyCopy, { clearProps: "filter,visibility" });
        this.setBackgroundInert(false);
        this.releaseMedia();
        this.ambient.stop();
        this.drain.clear();
        this.activeProject = null;
        this.sourceTitle?.style.removeProperty("visibility");
        this.sourceTitle = null;
        document.title = "b4r7x — Bartek Wojtczak";
        // restoreLocation's native scrollTo lands first; Lenis hard-syncs to
        // external native scrolls, so resuming after it can never jump.
        this.restoreLocation(returnY, target);
        resumeScrollEngine();
      },
    });
    this.timeline
      // Linear (reverse of the open) so the drain retreat reads steadily.
      .to(this.progress, {
        value: 0,
        duration,
        ease: "none",
        onUpdate: this.handleTransitionUpdate,
      }, 0)
      .to(copy, {
        autoAlpha: 0,
        y: this.options.reducedMotion.matches ? 0 : 14,
        duration: duration * 0.3,
        ease: "power2.in",
      }, 0)
      .to(this.title, {
        ...titleEnd,
        // With an in-viewport FLIP target the ghost lands exactly on the real
        // row title, so it must arrive at full opacity for a seamless swap;
        // without a target it fades down instead of vanishing mid-air.
        autoAlpha: targetTitle === null ? 0.2 : 1,
        duration: duration * 0.78,
        ease: "expo.inOut",
      }, 0)
      .fromTo(journeyCopy, {
        visibility: "visible",
        filter: "opacity(0)",
      }, {
        filter: "opacity(1)",
        duration: duration * 0.45,
        ease: "power2.out",
        immediateRender: true,
      }, duration * 0.5)
      .to([this.closeButton, this.orient], {
        autoAlpha: 0,
        duration: duration * 0.22,
        ease: "power2.in",
      }, 0);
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
    // The why line (#2) is mined from each project's own repo (data.ts cites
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

    this.renderRegistry(project);
    this.renderSteps(project);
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
    this.renderFooter(project);
    this.refreshHandoffChrome(project);
    this.renderHunks(project);
    this.setupOrientObserver();
    this.setupHunkObserver();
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

  // The media stage attaches at open, never at pre-build. activateStep re-runs
  // so the freshly built [data-trace-step] nodes and step panel pick up the
  // selection that renderSteps armed while the stage was still empty.
  private attachMedia(project: Project): void {
    this.releaseMediaStage();
    this.renderMedia(project);
    this.activateStep(0, true);
  }

  // Deferred one frame so the develop-shader attach (a WebGL compile) never
  // rides the click task — the media section sits below the fold at open, so
  // nothing observable moves. A close/re-open in between is safe: release
  // nulls the warmup and a newer open simply installs a fresh one.
  private warmMedia(): void {
    requestAnimationFrame(() => {
      this.mediaWarmup?.();
      this.mediaWarmup = null;
    });
  }

  // Diff-hunk section dividers: every present content section is numbered
  // `@@ NN / MM label` in document order (open grammar — the hairline is the
  // closing delimiter), so the case reads as an ordered
  // patch. Hidden sections (the findings registry on tiny-spec) drop out of the
  // count. Each section also carries its own `NN / MM · label` for the fixed
  // orientation readout.
  private renderHunks(project: Project): void {
    const registry = projectRegistry(project);
    // Filter on the hunk's OWN section (only the findings registry ever hides),
    // not any ancestor — during populate the whole `.case-view` is still hidden.
    const hunks = Array.from(
      this.content.querySelectorAll<HTMLElement>("[data-case-hunk]"),
    ).filter((hunk) => {
      const section = hunk.closest<HTMLElement>("[data-case-section]");
      return section !== null && !section.hidden;
    });
    const total = hunks.length;
    hunks.forEach((hunk, index) => {
      let label = hunk.dataset.hunkLabel ?? "";
      if (hunk.dataset.hunkLabel === "findings" && registry?.kind === "skills") {
        label = "registry";
      }
      if (hunk.dataset.hunkLabel === "demo") {
        label = project.media.kind === "video" ? "demo"
          : project.media.kind === "trace" ? "map"
          : project.media.kind === "chart" ? "chart"
          : "mark";
      }
      const nn = String(index + 1).padStart(2, "0");
      const mm = String(total).padStart(2, "0");
      hunk.textContent = `@@ ${nn} / ${mm} ${label}`;
      const section = hunk.closest<HTMLElement>("[data-case-section]");
      section?.setAttribute("data-orient-index", `${nn} / ${mm}`);
      section?.setAttribute("data-orient-label", label);
    });
    const hero = this.content.querySelector<HTMLElement>('[data-case-section="hero"]');
    hero?.setAttribute("data-orient-index", `00 / ${String(total).padStart(2, "0")}`);
    hero?.setAttribute("data-orient-label", "case file");
    this.setOrient("hero");
  }

  private setOrient(section: string): void {
    const target = this.content.querySelector<HTMLElement>(
      `[data-case-section="${section}"]`,
    );
    if (target === null) return;
    this.orientIndex.textContent = target.dataset.orientIndex ?? "";
    this.orientLabel.textContent = target.dataset.orientLabel ?? "";
  }

  private setupOrientObserver(): void {
    this.orientObserver?.disconnect();
    const sections = Array.from(
      this.content.querySelectorAll<HTMLElement>("[data-case-section]"),
    ).filter((section) => !section.hidden);
    // A thin band near the top third of the scroll container marks the "current"
    // section, the standard scroll-spy trick, so the readout tracks reading
    // position without flapping.
    this.orientObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const key = (entry.target as HTMLElement).dataset.caseSection;
          if (key !== undefined) this.setOrient(key);
        }
      },
      { root: this.view, rootMargin: "-30% 0px -60% 0px", threshold: 0 },
    );
    for (const section of sections) this.orientObserver.observe(section);

    // The orient readout is redundant once the footer (the terminus) is on
    // screen, and its bottom-right corner is exactly where the footer links
    // land — fade it out instead of letting the two collide.
    this.terminusObserver?.disconnect();
    this.terminusObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        this.view.dataset.caseTerminus = entry.isIntersecting ? "true" : "false";
      }
    }, { root: this.view, threshold: 0 });
    this.terminusObserver.observe(this.actions);
  }

  private renderFooter(project: Project): void {
    const rail = document.createElement("p");
    rail.className = "case-view__footer-rail";
    rail.setAttribute("aria-hidden", "true");
    rail.textContent = `case ${project.slug}..${project.year}  ·  @@ end of file`;

    const children: Node[] = [rail];

    const note = projectRegistry(project)?.note;
    if (note !== undefined) {
      const install = document.createElement("div");
      install.className = "case-view__install";
      const label = document.createElement("span");
      label.className = "case-view__install-label";
      label.textContent = "Install";
      const code = document.createElement("code");
      code.className = "case-view__install-code";
      code.textContent = note;
      install.append(label, code);
      children.push(install);
    }

    const links = document.createElement("div");
    links.className = "case-view__footer-links";

    if (project.href === null) {
      const state = document.createElement("p");
      state.className = "case-view__source-state";
      state.textContent = "Private work in progress / source not published";
      links.append(state);
    } else {
      const source = document.createElement("a");
      source.className = "case-view__source-link";
      source.href = project.href;
      source.target = "_blank";
      source.rel = "noreferrer";
      // The one innerHTML write in the app: a static literal, no injection —
      // and the finding registry above names it on purpose. Keep it honest.
      source.innerHTML = "<span>View source</span><span aria-hidden=\"true\">&#8599;</span>";
      links.append(source);
    }

    const nextSlug = this.nextSlug(project.slug);
    const next = document.createElement("a");
    next.className = "case-view__next-link";
    next.href = buildProjectUrl(nextSlug).toString();
    next.dataset.caseTrigger = nextSlug;
    const nextLabel = document.createElement("span");
    nextLabel.className = "case-view__next-label";
    nextLabel.textContent = "Next case";
    const nextName = document.createElement("span");
    nextName.className = "case-view__next-name";
    nextName.textContent = getProject(nextSlug).name;
    const nextMark = document.createElement("span");
    nextMark.className = "case-view__next-mark";
    nextMark.setAttribute("aria-hidden", "true");
    nextMark.textContent = "→";
    next.append(nextLabel, nextName, nextMark);
    links.append(next);

    children.push(links);
    this.actions.replaceChildren(...children);
  }

  private nextSlug(slug: ProjectSlug): ProjectSlug {
    return PROJECTS[(projectIndex(slug) + 1) % PROJECTS.length].slug;
  }

  private renderMedia(project: Project): void {
    const media = project.media;
    this.mediaTitle.textContent =
      media.kind === "video" ? assetWindowTitle(media.sources[0].src)
        : media.kind === "mark" || media.kind === "chart" ? assetWindowTitle(media.src)
        : `~/${project.slug}/system.map / live`;
    this.mediaCaption.replaceChildren(document.createTextNode(media.caption));
    this.mediaCaption.dataset.mediaKind = media.kind;

    if (media.kind === "video") {
      const frame = document.createElement("div");
      frame.className = "case-view__video-frame";
      // Mount point the Phase C ASCII->dither->pixels develop shader can attach
      // to over the real video without another DOM restructure.
      frame.dataset.mediaDevelop = "";
      const video = document.createElement("video");
      video.className = "case-view__video";
      video.defaultMuted = true;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      // Cold build: preload=none + no autoplay/poster means attaching the
      // sources fetches nothing; warmMedia promotes all three at open.
      video.preload = "none";
      video.setAttribute("aria-label", media.alt);
      for (const sourceData of media.sources) {
        const source = document.createElement("source");
        source.src = sourceData.src;
        source.type = sourceData.type;
        video.append(source);
      }
      this.mediaWarmup = () => {
        video.poster = media.poster;
        video.preload = "metadata";
        video.autoplay = !this.options.reducedMotion.matches;
        this.mountDevelop(frame, video);
      };

      const toggle = document.createElement("button");
      toggle.className = "case-view__media-toggle";
      toggle.type = "button";
      const updateToggle = (): void => {
        toggle.textContent = video.paused ? "Play demo" : "Pause demo";
        toggle.setAttribute("aria-pressed", String(!video.paused));
      };
      toggle.addEventListener("click", () => {
        if (video.paused) void video.play();
        else video.pause();
      });
      video.addEventListener("play", updateToggle);
      video.addEventListener("pause", updateToggle);
      updateToggle();
      frame.append(video, toggle);
      this.mediaStage.replaceChildren(frame);
      this.activeVideo = video;
      // Live caption readout (#8): a right-aligned mono timecode runs behind
      // the ●REC dot; empty until metadata carries a real duration. The toggle
      // button stays the accessible play state — this is instrument chrome.
      const timecode = document.createElement("span");
      timecode.className = "case-view__media-timecode";
      timecode.setAttribute("aria-hidden", "true");
      const stamp = (seconds: number): string => {
        const whole = Math.floor(seconds);
        return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
      };
      const renderTimecode = (): void => {
        if (!Number.isFinite(video.duration) || video.duration <= 0) return;
        const running = `t=${stamp(video.currentTime)} / ${stamp(video.duration)}`;
        timecode.textContent = video.paused ? `${running} · paused` : running;
      };
      video.addEventListener("loadedmetadata", renderTimecode);
      video.addEventListener("timeupdate", renderTimecode);
      video.addEventListener("play", renderTimecode);
      video.addEventListener("pause", renderTimecode);
      this.mediaCaption.append(timecode);
      return;
    }

    if (media.kind === "mark" || media.kind === "chart") {
      const frame = document.createElement("div");
      // The chart (#9b) shares the mark's develop-image grammar but gets its
      // own frame class: height-fit, so the map's edge labels are never
      // cropped by the stage the way the mark's forced square would crop them.
      frame.className = media.kind === "chart"
        ? "case-view__chart-frame"
        : "case-view__mark-frame";
      // The develop canvas must cover exactly the image's box (the frame is a
      // full-bleed grid that centres a smaller image), so the shader mounts on
      // a shrink-wrapped wrapper rather than the frame itself.
      const wrap = document.createElement("div");
      wrap.className = "case-view__mark-wrap";
      const image = document.createElement("img");
      image.className = media.kind === "chart" ? "case-view__chart" : "case-view__mark";
      image.alt = media.alt;
      wrap.append(image);
      frame.append(wrap);
      this.mediaStage.replaceChildren(frame);
      this.mediaWarmup = () => {
        image.src = media.src;
        this.mountDevelop(wrap, image);
      };
      return;
    }

    this.renderSystemMap(project, media.map);
  }

  // Phase C media instrument: on first scroll-into-view the media develops once
  // (ascii → dither → clean pixels, ~900ms), then the native element plays; a
  // fine-pointer hover re-asciifies through a local lens. Reduced motion and
  // coarse pointers get real pixels immediately (the canvas never shows). If
  // WebGL2 is unavailable the native element underneath is already the ground
  // truth, so the effect is simply skipped.
  private mountDevelop(frame: HTMLElement, source: HTMLVideoElement | HTMLImageElement): void {
    let media: MediaDevelopHandle;
    try {
      media = attachMediaDevelop(frame, source, {
        theme: "black",
        reducedMotion: this.options.reducedMotion.matches || !this.finePointer.matches,
      });
    } catch {
      return;
    }
    this.mediaDevelop = media;

    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        // develop() resumes video playback for the reveal; an explicit user
        // pause (the toggle) must survive it — the effect then resolves the
        // frozen frame, same as the static-image path.
        const wasPaused = source instanceof HTMLVideoElement && source.paused;
        media.develop();
        if (wasPaused) source.pause();
        io.disconnect();
        this.mediaDevelopObserver = null;
      }
    }, { threshold: 0.55 });
    io.observe(frame);
    this.mediaDevelopObserver = io;

    if (this.finePointer.matches) {
      frame.addEventListener("pointermove", (event: PointerEvent) => {
        if (event.pointerType === "touch") return;
        const bounds = frame.getBoundingClientRect();
        media.setLens(event.clientX - bounds.left, event.clientY - bounds.top);
      });
      frame.addEventListener("pointerleave", () => media.clearLens());
      // The hover lens existed but was undiscoverable (#8): name it in the
      // caption bar, only where it actually works (fine pointer, motion on).
      if (!this.options.reducedMotion.matches) {
        const lens = document.createElement("span");
        lens.className = "case-view__media-lens";
        lens.setAttribute("aria-hidden", "true");
        lens.textContent = "/ lens";
        this.mediaCaption.append(lens);
      }
    }
  }

  private renderSystemMap(project: Project, map: TraceMedia["map"]): void {
    const NS = "http://www.w3.org/2000/svg";
    const el = (
      name: string,
      attrs: Record<string, string>,
      text?: string,
    ): SVGElement => {
      const node = document.createElementNS(NS, name);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const stepName = (index: number): string => {
      const step = project.system[index];
      if (step === undefined) return String(index + 1);
      return step.label.split("/").at(-1)?.trim() ?? step.label;
    };
    const planY = 170;
    const implY = 380;
    const x = (index: number): number => 120 + (760 * index) / 5;
    const laneY = (index: number): number =>
      map.implementerSteps.includes(index) ? implY : planY;

    const svg = el("svg", {
      viewBox: "0 0 1000 540",
      class: "case-view__map",
      role: "img",
      preserveAspectRatio: "xMidYMid meet",
      "aria-label": `System map for ${project.name}: plan, brief, build, validate, retry and review.`,
    });

    // Escalation loops high above the flow; retry bulges below the build lane.
    svg.append(
      el("path", { class: "case-view__map-rail case-view__map-rail--escalate", d: "M728 380 C 728 66 424 66 424 170" }),
      el("path", { class: "case-view__map-rail case-view__map-rail--retry", d: "M728 380 C 700 476 604 476 576 380" }),
      el("path", { class: "case-view__map-flow", d: "M120 170 H500 V380 H804 V170 H880" }),
    );

    // Rails, gates and actor labels — all real tiny-spec vocabulary.
    svg.append(
      el("text", { class: "case-view__map-actor", x: "120", y: "70", "text-anchor": "start" }, map.plannerLabel),
      el("text", { class: "case-view__map-actor", x: "652", y: "452", "text-anchor": "middle" }, map.implementerLabel),
      el("text", { class: "case-view__map-label case-view__map-label--brief", x: "500", y: "288", "text-anchor": "middle" }, map.brief),
      el("text", { class: "case-view__map-label", x: "806", y: "280", "text-anchor": "middle" }, map.evidence),
      el("text", { class: "case-view__map-label case-view__map-label--escalate", x: "576", y: "52", "text-anchor": "middle" }, map.escalate),
      el("text", { class: "case-view__map-label case-view__map-label--retry", x: "652", y: "500", "text-anchor": "middle" }, map.retry),
    );
    map.gates.forEach((gate, gateIndex) => {
      svg.append(el(
        "text",
        { class: "case-view__map-gate", x: "728", y: String(292 + gateIndex * 22), "text-anchor": "middle" },
        gate,
      ));
    });

    project.system.forEach((_step, index) => {
      const group = el("g", {
        class: "case-view__map-node",
        "data-trace-step": String(index),
        transform: `translate(${x(index)} ${laneY(index)})`,
      });
      group.append(
        el("circle", { class: "case-view__map-node-ring", r: "27" }),
        el("text", { class: "case-view__map-node-index", y: "5", "text-anchor": "middle" }, String(index + 1).padStart(2, "0")),
        el(
          "text",
          { class: "case-view__map-node-name", y: laneY(index) === planY ? "-42" : "54", "text-anchor": "middle" },
          stepName(index),
        ),
      );
      svg.append(group);
    });

    const token = el("g", { class: "case-view__map-token", "aria-hidden": "true" });
    token.append(
      el("rect", { class: "case-view__map-token-body", x: "-32", y: "-14", width: "64", height: "28", rx: "3" }),
      el("text", { class: "case-view__map-token-label", y: "4", "text-anchor": "middle" }, "brief"),
    );
    svg.append(token);

    this.mediaStage.replaceChildren(svg);
    const flow = svg.querySelector<SVGPathElement>(".case-view__map-flow");
    if (flow !== null) {
      this.mediaWarmup = () => this.startSystemMap(flow, token as SVGGElement);
    }
  }

  private startSystemMap(flow: SVGPathElement, token: SVGGElement): void {
    const length = flow.getTotalLength();
    const place = (fraction: number): void => {
      const point = flow.getPointAtLength(fraction * length);
      token.setAttribute("transform", `translate(${point.x} ${point.y})`);
    };
    if (this.options.reducedMotion.matches) {
      place(0);
      return;
    }
    const period = 7_600;
    let start: number | null = null;
    let request = 0;
    const tick = (now: number): void => {
      start ??= now;
      place(((now - start) % period) / period);
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    this.systemMapDispose = (): void => cancelAnimationFrame(request);
  }

  private renderSteps(project: Project): void {
    const buttons = project.system.map((step, index) => {
      const button = document.createElement("button");
      button.className = "case-view__step";
      button.type = "button";
      button.id = `case-step-${index}`;
      button.dataset.caseStep = String(index);
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", "case-step-panel");
      const [numText = "", keyText = ""] = step.label.split("/").map((part) => part.trim());
      const num = document.createElement("span");
      num.className = "case-view__step-num";
      num.textContent = numText;
      const title = document.createElement("span");
      title.className = "case-view__step-title";
      title.textContent = step.title;
      const key = document.createElement("span");
      key.className = "case-view__step-key";
      key.textContent = keyText;
      // DOM order num, key, title keeps the "01 DIFF" head line intact when
      // the ≤48rem cards fall back to block flow; the desktop grid places the
      // key back on the right edge.
      button.append(num, key, title);
      return button;
    });
    this.steps.replaceChildren(...buttons);
    // Repopulation keeps the strip's old scroll offset (same chip widths), so
    // a previously swiped strip would reopen with the active first chip
    // off-screen; the recenter can't run against the hidden view.
    this.steps.scrollLeft = 0;
    this.activateStep(0, true);
  }

  private activateStep(index: number, initial: boolean): void {
    const slug = this.activeProject;
    if (slug === null) return;
    const project = getProject(slug);
    const step = project.system[index];
    if (step === undefined) return;
    const buttons = Array.from(this.steps.querySelectorAll<HTMLButtonElement>("[data-case-step]"));
    for (const [buttonIndex, button] of buttons.entries()) {
      const selected = buttonIndex === index;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    this.stepPanel.setAttribute("aria-labelledby", `case-step-${index}`);
    this.stepPosition.textContent = `${String(index + 1).padStart(2, "0")} / ${String(project.system.length).padStart(2, "0")}`;
    this.stepTitle.textContent = step.title;
    this.stepDetail.textContent = step.detail;
    this.mediaStage.querySelectorAll<HTMLElement>("[data-trace-step]").forEach((node) => {
      node.classList.toggle("is-active", Number(node.dataset.traceStep) === index);
    });
    this.mediaStage.style.setProperty("--active-step", String(index));
    this.mediaStage.style.setProperty("--step-count", String(project.system.length));
    const denominator = Math.max(1, project.system.length - 1);
    this.mediaStage.style.setProperty("--active-position", `${(index / denominator) * 100}%`);

    this.activeStepIndex = index;
    this.stepPrev.setAttribute("aria-disabled", String(index === 0));
    this.stepNext.setAttribute("aria-disabled", String(index === project.system.length - 1));
    // Every non-initial activation (arrow, tap, keyboard) recenters the active
    // tab in the mobile strip; populate runs against the hidden view.
    if (!initial) this.recenterStripChip(this.steps, buttons[index]);

    if (initial || this.options.reducedMotion.matches) return;
    // Readout print (#4): the mono position glyph-settles while the body
    // prints top-to-bottom behind the 1px sweep — same physics as the
    // registry detail, replacing the stock fade-up.
    this.stepDecode ??= createDecode(this.stepPosition, this.options.reducedMotion, {
      windowMs: 160,
    });
    this.stepDecode.decodeTo(this.stepPosition.textContent ?? "");
    this.printReadout(this.stepBody);
  }

  // Mobile strip recentering: scrollIntoView(inline "nearest") targets a
  // right-edge alignment that is not a `scroll-snap-align: start` position, so
  // the strip's proximity snap dragged the stepped-to chip ~20px back out of
  // view wherever the strip width is not a chip-width multiple (500px-wide
  // viewports). Scrolling the strip itself to the chip's own snap offset gives
  // the snap nothing to correct; a chip already clear stays put, and the
  // desktop lists (no horizontal overflow) fall out at the first guard.
  // Keyboard activations focus the tab first, so the block axis stays covered.
  // The strip's scroll-padding is the single clearance contract: it holds the
  // snap offset past the 2.25rem edge-fade masks, and this recenter reads it
  // back so a stepped-to chip never lands with glyphs under a fade. Fades only
  // exist away from the hard ends (data-at-start/at-end), so the guard relaxes
  // to the true edge there.
  private recenterStripChip(strip: HTMLElement, chip: HTMLElement | undefined): void {
    if (chip === undefined || strip.scrollWidth <= strip.clientWidth) return;
    const inset = parseFloat(getComputedStyle(strip).scrollPaddingLeft) || 0;
    const limit = strip.scrollWidth - strip.clientWidth;
    const stripBounds = strip.getBoundingClientRect();
    const chipBounds = chip.getBoundingClientRect();
    const clearLeft = stripBounds.left + (strip.scrollLeft <= 1 ? 0 : inset);
    const clearRight = stripBounds.right - (strip.scrollLeft >= limit - 1 ? 0 : inset);
    if (chipBounds.left >= clearLeft && chipBounds.right <= clearRight) return;
    strip.scrollTo({
      left: strip.scrollLeft + (chipBounds.left - stripBounds.left) - inset,
      behavior: this.options.reducedMotion.matches ? "auto" : "smooth",
    });
  }

  // One print pass for a bay panel body: --print-y drives the CSS clip and the
  // sweep rule (styles.css, readout print). 300ms structural token.
  private printReadout(block: HTMLElement): void {
    gsap.fromTo(block, { "--print-y": 0 }, {
      "--print-y": 1,
      duration: 0.3,
      ease: "expo.out",
      overwrite: true,
    });
  }

  private renderRegistry(project: Project): void {
    const registry = projectRegistry(project);
    if (registry === undefined) {
      this.registrySection.hidden = true;
      this.registryList.replaceChildren();
      this.registryFields.replaceChildren();
      this.registryLocus.textContent = "";
      this.activeRegistry = [];
      return;
    }

    this.registrySection.hidden = false;
    this.registrySection.dataset.registryKind = registry.kind;
    this.registryEyebrow.textContent = registry.eyebrow;
    this.registryTitle.textContent = registry.heading;
    this.registryCaption.textContent = registry.caption;
    this.activeRegistry = registry.entries;

    this.registryList.replaceChildren(...registry.entries.map((entry, index) => {
      const button = document.createElement("button");
      button.className = "case-view__registry-row";
      button.type = "button";
      button.id = `case-registry-row-${index}`;
      button.dataset.registryRow = String(index);
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", "case-registry-detail");
      const tag = document.createElement("span");
      tag.className = "case-view__registry-tag";
      tag.textContent = entry.tag;
      const head = document.createElement("span");
      head.className = "case-view__registry-head";
      head.textContent = entry.head;
      const title = document.createElement("span");
      title.className = "case-view__registry-title-line";
      title.textContent = entry.title;
      const locus = document.createElement("span");
      locus.className = "case-view__registry-loc";
      locus.textContent = entry.locus;
      // Roll target (#4): the file:line reads as being looked up on row hover.
      // The rolled span is aria-hidden with a visually-hidden twin, so the
      // row's accessible name never moves while glyphs are in flight.
      locus.setAttribute("aria-hidden", "true");
      const locusName = document.createElement("span");
      locusName.className = "visually-hidden";
      locusName.textContent = entry.locus;
      button.append(tag, head, title, locus, locusName);
      bindGlyphRoll(locus, this.options.reducedMotion, {
        pinLabel: false,
        resolveAtMs: 150,
        stepMs: 8,
        runMs: 470,
      });
      return button;
    }));
    // Same as renderSteps: drop any scroll offset carried over from the
    // previously open project's strip.
    this.registryList.scrollLeft = 0;

    this.activateRegistryEntry(0, true);
  }

  private activateRegistryEntry(index: number, initial: boolean): void {
    const entry = this.activeRegistry[index];
    if (entry === undefined) return;
    const buttons = Array.from(
      this.registryList.querySelectorAll<HTMLButtonElement>("[data-registry-row]"),
    );
    for (const [buttonIndex, button] of buttons.entries()) {
      const selected = buttonIndex === index;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    this.registryDetail.setAttribute("aria-labelledby", `case-registry-row-${index}`);
    // Measured before the title bar is rebuilt: the FLIP source is the clicked
    // row's tag chip, still at rest in the list.
    const sourceTag = initial
      ? null
      : buttons[index]?.querySelector<HTMLElement>(".case-view__registry-tag") ?? null;
    const sourceBounds = sourceTag?.getBoundingClientRect() ?? null;
    // A chip scrolled out of the mobile strip must not launch a viewport-wide
    // streak — the tag flight only runs from an on-screen source.
    const flipBounds = sourceBounds !== null
      && sourceBounds.right > 0
      && sourceBounds.left < window.innerWidth
      ? sourceBounds
      : null;
    const chip = document.createElement("span");
    chip.className = "case-view__registry-locus-tag";
    chip.textContent = entry.tag;
    const locusHead = document.createElement("span");
    locusHead.className = "case-view__registry-locus-head";
    locusHead.textContent = entry.head;
    const locusPath = document.createElement("span");
    locusPath.className = "case-view__registry-locus-path";
    locusPath.textContent = entry.locus;
    this.registryLocus.replaceChildren(chip, locusHead, locusPath);
    this.registryFields.replaceChildren(...entry.fields.map((field) => {
      const block = document.createElement("div");
      block.className = "case-view__registry-field";
      const label = document.createElement("p");
      label.className = "case-view__registry-field-label";
      label.textContent = field.label;
      const body = document.createElement("p");
      body.className = "case-view__registry-field-body";
      body.textContent = field.body;
      block.append(label, body);
      return block;
    }));

    this.activeRegistryIndex = index;
    const total = this.activeRegistry.length;
    const position = `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
    this.registryPosition.textContent = position;
    this.registryPrev.setAttribute("aria-disabled", String(index === 0));
    this.registryNext.setAttribute("aria-disabled", String(index === total - 1));
    // Same recentering contract as activateStep: non-initial only — populate
    // runs against the hidden view.
    if (!initial) this.recenterStripChip(this.registryList, buttons[index]);

    if (initial || this.options.reducedMotion.matches) return;
    // Object continuity (#4): the tag chip FLIPs from the selected row into
    // the panel title bar — transform-only on the 160ms ink token.
    if (flipBounds !== null) {
      const chipBounds = chip.getBoundingClientRect();
      gsap.fromTo(chip, {
        x: flipBounds.left - chipBounds.left,
        y: flipBounds.top - chipBounds.top,
      }, {
        x: 0,
        y: 0,
        duration: 0.16,
        ease: "power2.out",
        overwrite: true,
      });
    }
    // Readout print (#4): mono title-bar lines glyph-settle, the fields print
    // behind the sweep rule — replacing the stock fade-up.
    for (const decode of this.registryDecodes) decode.stop();
    this.registryDecodes = [
      createDecode(locusHead, this.options.reducedMotion, { windowMs: 160 }),
      createDecode(locusPath, this.options.reducedMotion, { windowMs: 160 }),
      createDecode(this.registryPosition, this.options.reducedMotion, { windowMs: 160 }),
    ];
    this.registryDecodes[0]?.decodeTo(entry.head);
    this.registryDecodes[1]?.decodeTo(entry.locus);
    // Explicit target (never textContent): the stop() above settles the old
    // decode by rewriting the element to its previous text.
    this.registryDecodes[2]?.decodeTo(position);
    this.printReadout(this.registryFields);
  }

  private readonly handleRegistryClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>("[data-registry-row]");
    if (button === null) return;
    const index = Number(button.dataset.registryRow);
    if (!Number.isInteger(index)) return;
    this.activateRegistryEntry(index, false);
  };

  private readonly handleRegistryKeydown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || target.dataset.registryRow === undefined) return;
    const buttons = Array.from(
      this.registryList.querySelectorAll<HTMLButtonElement>("[data-registry-row]"),
    );
    if (buttons.length === 0) return;
    const current = buttons.indexOf(target);
    let next = current;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (current + 1) % buttons.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (current - 1 + buttons.length) % buttons.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    else return;

    event.preventDefault();
    buttons[next]?.focus();
    this.activateRegistryEntry(next, false);
  };

  // Mirror of handleStepNav — the one bay-nav instrument driving the registry.
  private readonly handleRegistryNav = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>("[data-registry-nav]");
    if (button === null || button.getAttribute("aria-disabled") === "true") return;
    const entries = this.activeRegistry;
    const next = this.activeRegistryIndex + (button.dataset.registryNav === "next" ? 1 : -1);
    if (next < 0 || next >= entries.length) return;
    this.activateRegistryEntry(next, false);
    this.registryStatus.textContent = `Entry ${next + 1} of ${entries.length}: ${entries[next]?.head ?? ""}`;
  };

  private readonly handleViewScroll = (): void => {
    const scrollTop = this.view.scrollTop;
    this.ambient.setScrollTop(scrollTop);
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

  private startMedia(): void {
    const video = this.activeVideo;
    if (video === null || this.options.reducedMotion.matches) return;
    void video.play().catch(() => {
      video.pause();
    });
  }

  private releaseMedia(): void {
    this.orientObserver?.disconnect();
    this.orientObserver = null;
    this.terminusObserver?.disconnect();
    this.terminusObserver = null;
    this.resetHunkTypeset();
    for (const decode of this.registryDecodes) decode.stop();
    this.registryDecodes = [];
    this.stepDecode?.stop();
    this.metaDecode?.stop();
    this.releaseMediaStage();
    this.prepared = null;
  }

  // #7 reset: runs at close (via the close-complete releaseMedia) and before
  // every populate, so each case open re-typesets its hunks on scroll and the
  // settled labels are always the exact final text.
  private resetHunkTypeset(): void {
    this.hunkObserver?.disconnect();
    this.hunkObserver = null;
    for (const decode of this.hunkDecodes) decode.stop();
    this.hunkDecodes = [];
    for (const hunk of this.content.querySelectorAll<HTMLElement>("[data-case-hunk]")) {
      delete hunk.dataset.hunkLive;
    }
  }

  // Hunk headers typeset on arrival (#7): a one-shot IO stamps data-hunk-live
  // the first time a divider enters the case scroller — the label resolves
  // through the shared decode while CSS draws the hairline to meet it. Safe on
  // the hidden pre-built view (no intersections until the dialog shows).
  // Reduced motion never arms: the labels stay static and CSS keeps the
  // hairlines at full width.
  private setupHunkObserver(): void {
    if (this.options.reducedMotion.matches) return;
    const hunks = Array.from(
      this.content.querySelectorAll<HTMLElement>("[data-case-hunk]"),
    ).filter((hunk) => {
      const section = hunk.closest<HTMLElement>("[data-case-section]");
      return section !== null && !section.hidden;
    });
    this.hunkObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const hunk = entry.target as HTMLElement;
        this.hunkObserver?.unobserve(hunk);
        hunk.dataset.hunkLive = "true";
        const decode = createDecode(hunk, this.options.reducedMotion, { windowMs: 240 });
        this.hunkDecodes.push(decode);
        decode.decodeTo(hunk.textContent ?? "");
      }
    }, { root: this.view, threshold: 0 });
    for (const hunk of hunks) this.hunkObserver.observe(hunk);
  }

  private releaseMediaStage(): void {
    this.systemMapDispose?.();
    this.systemMapDispose = null;
    this.mediaDevelopObserver?.disconnect();
    this.mediaDevelopObserver = null;
    this.mediaDevelop?.destroy();
    this.mediaDevelop = null;
    this.mediaWarmup = null;
    const video = this.activeVideo;
    if (video !== null) {
      video.pause();
      video.querySelectorAll("source").forEach((source) => source.removeAttribute("src"));
      video.load();
    }
    this.activeVideo = null;
    this.mediaStage.replaceChildren();
  }

  // ---- Next-case over-scroll handoff (machine-handoff spec) ----------------
  // idle → armed (over-scroll at the true bottom) → committed | sprung → idle.
  // One scalar handoffP drives everything: ARM 0–0.30 is chrome-only (diff
  // header, meter, rail re-type), MORPH 0.30–0.85 drives the machine travel
  // (emitted as handoffProgress), SETTLE at 1 swaps to the next case.

  private readonly handleWebglFallback = (): void => {
    this.webglDown = true;
  };

  private setHandoffState(next: HandoffState): void {
    if (next === this.handoffState) return;
    const transition = `${this.handoffState}→${next}`;
    this.handoffState = next;
    this.handoffTransitions.push(transition);
    console.log(`[handoff] ${transition}`);
  }

  private handoffEligible(): boolean {
    return this.activeProject !== null
      && !this.view.hidden
      && !this.options.reducedMotion.matches
      && !this.handoffSettling;
  }

  private atScrollBottom(): boolean {
    return this.view.scrollTop + this.view.clientHeight >= this.view.scrollHeight - 1;
  }

  private readonly handleHandoffWheel = (event: WheelEvent): void => {
    // Reduced motion: return before preventDefault — the wheel stays native
    // and inert at the bottom (spec §5).
    if (!this.handoffEligible()) return;
    if (this.handoffState === "committed") {
      event.preventDefault();
      return;
    }
    if (!this.atScrollBottom()) return;
    if (event.deltaY <= 0 && this.handoffState !== "armed") return;
    event.preventDefault();
    this.accumulateHandoff(event.deltaY);
  };

  private readonly handleHandoffTouchStart = (event: TouchEvent): void => {
    this.handoffTouchY = event.touches[0]?.clientY ?? null;
  };

  private readonly handleHandoffTouchMove = (event: TouchEvent): void => {
    if (!this.handoffEligible() || this.handoffTouchY === null) return;
    if (this.handoffState === "committed") {
      event.preventDefault();
      return;
    }
    const y = event.touches[0]?.clientY ?? this.handoffTouchY;
    const delta = this.handoffTouchY - y;
    this.handoffTouchY = y;
    if (!this.atScrollBottom()) return;
    if (delta <= 0 && this.handoffState !== "armed") return;
    event.preventDefault();
    this.accumulateHandoff(delta * HANDOFF_TOUCH_SCALE);
  };

  private readonly handleHandoffTouchEnd = (): void => {
    this.handoffTouchY = null;
    if (this.handoffState === "armed") this.springBackHandoff();
  };

  // Coarse pointer shortcut: a tap on the trailer forwards to the adjacent
  // NEXT CASE link, which re-enters handleDocumentClick and commits the same
  // morph timeline as a completed drag. The trailer stays aria-hidden;
  // keyboard/AT users already have the fully labeled next-case link.
  private readonly handleHandoffTap = (): void => {
    if (this.finePointer.matches) return;
    if (this.activeProject === null || this.view.hidden) return;
    this.actions.querySelector<HTMLAnchorElement>(".case-view__next-link")?.click();
  };

  // Rest status may only promise what the profile can deliver: reduced motion
  // keeps the next-case row a plain link; touch pulls (or taps the trailer);
  // wheel keeps scrolling.
  private handoffRestStatus(): string {
    if (this.options.reducedMotion.matches) return "unstaged change · open next case to apply";
    if (!this.finePointer.matches) return "unstaged change · pull to apply";
    return "unstaged change · keep scrolling to apply";
  }

  private accumulateHandoff(delta: number): void {
    const resist = 1 + (this.handoffOverscroll / HANDOFF_THRESHOLD_PX) * 0.9;
    this.handoffOverscroll = Math.max(0, this.handoffOverscroll + delta / resist);
    if (this.handoffState === "idle" || this.handoffState === "sprung") {
      // Deadband: sub-intent inertia decays back to zero without ever arming —
      // the trailer holds its rest presence (scalar 0).
      if (this.handoffOverscroll <= HANDOFF_DEADZONE_PX) {
        window.clearTimeout(this.handoffReleaseTimer);
        this.handoffReleaseTimer = window.setTimeout(() => {
          if (this.handoffState === "idle" || this.handoffState === "sprung") {
            this.handoffOverscroll = 0;
          }
        }, HANDOFF_RELEASE_MS);
        return;
      }
      const active = this.activeProject;
      if (active === null) return;
      this.handoffTween?.kill();
      this.handoffToIndex = projectIndex(this.nextSlug(active));
      this.setHandoffState("armed");
    }
    if (this.handoffOverscroll >= HANDOFF_THRESHOLD_PX) {
      this.commitHandoff(true);
      return;
    }
    this.applyHandoff(
      clamp01(
        (this.handoffOverscroll - HANDOFF_DEADZONE_PX)
          / (HANDOFF_THRESHOLD_PX - HANDOFF_DEADZONE_PX),
      ) * HANDOFF_ARM_BAND,
    );
    window.clearTimeout(this.handoffReleaseTimer);
    this.handoffReleaseTimer = window.setTimeout(() => {
      // A resting finger holds the arm — touch springs back on touchend.
      if (this.handoffState === "armed" && this.handoffTouchY === null) this.springBackHandoff();
    }, HANDOFF_RELEASE_MS);
  }

  // The trailer's git header is filled at populate so the always-visible
  // end-of-file signature is truthful from first paint — the gesture only
  // energizes it via the --case-handoff scalar. Nothing mounts or unmounts,
  // so scrollHeight is constant through the whole arm/spring cycle.
  private refreshHandoffChrome(project: Project): void {
    const next = this.nextSlug(project.slug);
    this.handoffFrom.textContent = `--- a/${project.slug}`;
    this.handoffToLine.textContent = `+++ b/${next}`;
    this.handoffStatus.textContent = this.handoffRestStatus();
    this.handoffApplied = false;
  }

  private springBackHandoff(): void {
    window.clearTimeout(this.handoffReleaseTimer);
    this.setHandoffState("sprung");
    this.handoffTween?.kill();
    this.handoffTween = gsap.to(this.handoffP, {
      value: 0,
      duration: 0.55,
      ease: "elastic.out(1, 0.55)",
      onUpdate: () => this.applyHandoff(this.handoffP.value),
      onComplete: () => {
        this.handoffOverscroll = 0;
        this.handoffToIndex = null;
        this.setHandoffState("idle");
      },
    });
  }

  private commitHandoff(quietFocus: boolean): void {
    const active = this.activeProject;
    if (active === null || this.handoffState === "committed") return;
    window.clearTimeout(this.handoffReleaseTimer);
    // The next-link click path arrives without an arm gesture; the trailer
    // text is already truthful from populate.
    if (this.handoffToIndex === null) this.handoffToIndex = projectIndex(this.nextSlug(active));
    this.setHandoffState("committed");
    this.handoffQuietFocus = quietFocus;
    const next = this.nextSlug(active);
    const nextProject = getProject(next);
    this.startRailScramble(`case ${next}..${nextProject.year} / ${nextProject.status}`);
    this.handoffTween?.kill();
    this.handoffTween = gsap.to(this.handoffP, {
      value: 1,
      duration: 1.5,
      ease: "power2.inOut",
      onUpdate: () => this.applyHandoff(this.handoffP.value),
      onComplete: () => this.settleHandoff(next),
    });
  }

  // Every visual of the handoff is a pure function of p; DOM writes are
  // band-guarded (content opacity only inside its fade window, status text
  // only across the hysteresis edges) so the footer is not repainted per frame.
  private applyHandoff(p: number): void {
    this.handoffP.value = p;
    this.handoffRoot.style.setProperty("--case-handoff", p.toFixed(3));
    const fade = 1 - smoothstep(HANDOFF_MORPH_START, 0.72, p);
    if (fade < 1) this.content.style.opacity = fade.toFixed(3);
    else this.content.style.removeProperty("opacity");
    // Status hysteresis (on 0.90 / off 0.82) + the restrained CMY snap window.
    if (!this.handoffApplied && p >= 0.9) {
      this.handoffApplied = true;
      this.handoffStatus.textContent = "patch applied cleanly";
    } else if (this.handoffApplied && p < 0.82) {
      this.handoffApplied = false;
      this.handoffStatus.textContent = this.handoffRestStatus();
    }
    this.handoffRoot.classList.toggle("is-apply", p >= 0.8 && p <= 0.9);
    this.handoffMorph = this.webglDown
      ? 0
      : smoothstep(HANDOFF_MORPH_START, HANDOFF_MORPH_END, p);
    this.emitMotion();
  }

  // Decorative stochastic re-type of the case instrument line toward the next
  // case id — intentionally not a pure function of p (the drain-flicker
  // grammar).
  private startRailScramble(target: string): void {
    const glyphs = "#</>*=+:-.";
    window.clearInterval(this.handoffScramble);
    let reveal = 0;
    this.handoffScramble = window.setInterval(() => {
      reveal = Math.min(target.length, reveal + 1 + Math.floor(Math.random() * 2));
      const scrambled = target
        .slice(reveal)
        .replace(/[^\s]/g, () => glyphs[Math.floor(Math.random() * glyphs.length)] ?? "#");
      this.meta.textContent = target.slice(0, reveal) + scrambled;
      if (reveal >= target.length) window.clearInterval(this.handoffScramble);
    }, 46);
  }

  // SETTLE: the actual case swap. History mirrors a next-link click exactly;
  // the shared progress scalar STAYS at 1 (no drain replay, no machine
  // rewind) and the handoff stays live at morph=1: the already-morphed
  // machine sits docked in case B's fig.01 frame as the new hero assembles,
  // while bodyScroll tweens 1→0 so the mobile ghost's dim releases without a
  // step.
  private settleHandoff(slug: ProjectSlug): void {
    window.clearInterval(this.handoffScramble);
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
    this.timeline?.kill();
    this.activeProject = slug;
    this.populate(project);
    this.attachMedia(project);
    this.warmMedia();
    this.startMedia();
    document.title = `${project.name} — b4r7x`;
    this.handoffSettling = true;
    this.view.scrollTop = 0;
    this.ambient.setScrollTop(0);
    this.scrolled = false;
    this.view.dataset.caseScrolled = "false";
    this.view.dataset.caseTerminus = "false";
    this.title.classList.toggle("case-view__title-focus-quiet", this.handoffQuietFocus);
    this.title.focus({ preventScroll: true });
    gsap.set(this.title, { clearProps: "transform,opacity,visibility" });
    const targetBounds = this.textBounds(this.title);
    const titleStart = sourceBounds !== null
      ? {
          x: sourceBounds.left - targetBounds.left,
          y: sourceBounds.top - targetBounds.top,
          scaleX: sourceBounds.width / Math.max(1, targetBounds.width),
          scaleY: sourceBounds.height / Math.max(1, targetBounds.height),
        }
      : { x: 0, y: 18, scaleX: 0.88, scaleY: 0.88 };
    const copy = this.content.querySelectorAll<HTMLElement>(CASE_REVEAL_SELECTOR);
    const scroll = { value: this.bodyScroll };
    const duration = 0.9;
    this.timeline = gsap.timeline({
      defaults: { overwrite: "auto" },
      onComplete: () => {
        this.handoffSettling = false;
        this.clearHandoff();
        this.emitMotion();
      },
    });
    this.timeline
      .set(this.content, { clearProps: "opacity" }, 0)
      .fromTo(this.title, {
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
      .fromTo(copy, {
        autoAlpha: 0,
        y: 24,
      }, {
        autoAlpha: 1,
        y: 0,
        duration: duration * 0.5,
        stagger: duration * 0.04,
        ease: "power3.out",
      }, duration * 0.2)
      .fromTo([this.closeButton, this.orient], {
        autoAlpha: 0,
      }, {
        autoAlpha: 1,
        duration: duration * 0.3,
        ease: "power2.out",
        immediateRender: true,
      }, duration * 0.5)
      .set([this.closeButton, this.orient], { clearProps: "opacity,visibility" }, duration)
      .to(scroll, {
        value: 0,
        duration,
        ease: "power3.inOut",
        onUpdate: () => {
          this.bodyScroll = scroll.value;
          this.emitMotion();
        },
      }, 0);
  }

  private clearHandoff(): void {
    window.clearTimeout(this.handoffReleaseTimer);
    window.clearInterval(this.handoffScramble);
    this.handoffTween?.kill();
    this.handoffTween = null;
    this.handoffP.value = 0;
    this.handoffOverscroll = 0;
    this.handoffToIndex = null;
    this.handoffMorph = 0;
    this.handoffApplied = false;
    this.handoffRoot.classList.remove("is-apply");
    this.handoffRoot.style.setProperty("--case-handoff", "0");
    this.handoffStatus.textContent = this.handoffRestStatus();
    this.content.style.removeProperty("opacity");
    this.setHandoffState("idle");
  }

  private readonly emitMotion = (): void => {
    const project = this.activeProject;
    if (project === null) return;
    this.options.onMotion({
      projectIndex: projectIndex(project),
      progress: this.progress.value,
      bodyScroll: this.bodyScroll,
      ...(this.handoffToIndex !== null
        ? { handoffTo: this.handoffToIndex, handoffProgress: this.handoffMorph }
        : {}),
    });
  };

  private readonly handleTransitionUpdate = (): void => {
    this.emitMotion();
    this.renderDrainFrame();
    // Dust materializes exactly as the drain lifts, and the (reverse-played)
    // close fades it back out symmetrically.
    this.view.style.setProperty(
      "--case-ambient",
      smoothstep(DRAIN_EXIT_START, DRAIN_EXIT_END, this.progress.value).toFixed(3),
    );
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
    this.resizeDrain();
    this.renderDrainFrame();
  };

  private resizeDrain(): void {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (
      this.drainSize.width === width
      && this.drainSize.height === height
      && this.drainSize.dpr === dpr
    ) {
      return;
    }
    this.drainSize = { width, height, dpr };
    this.drain.resize(width, height, dpr);
    this.ambient.resize(width, height, dpr);
    // fig.01 exclusion rect, stored in content coordinates and offset by the
    // scroll position inside the ambient's frame loop (no per-frame layout
    // read). The frame's geometry only changes with the viewport.
    const fig = this.figFrame.getBoundingClientRect();
    this.ambient.setExclusion(fig.left, fig.top + this.view.scrollTop, fig.width, fig.height);
    // The decisions band's glyph-cell edges (#10) are frozen drain frames:
    // repainted only when the viewport changes, never per scroll or per frame.
    for (const edge of this.paperEdges) {
      edge.style.height = `${PAPER_EDGE_HEIGHT}px`;
      const bounds = edge.getBoundingClientRect();
      paintPaperEdge(
        edge,
        bounds.width > 0 ? bounds.width : width,
        dpr,
        edge.dataset.casePaperEdge === "top" ? "down" : "up",
      );
    }
  }

  // The drain is a pure function of `progress`, compressed so its wipe
  // completes at DRAIN_WINDOW; a second origin-outward wipe over DRAIN_EXIT
  // then un-resolves the cells (solid -> glyph band -> transparent) so the
  // black page shows through in the drain's own grammar, not a canvas fade —
  // and the machine (on the WebGL canvas behind the case view) resolves
  // quietly there, already at rest in its case pose (thread-organism N10).
  // Symmetric, so close reverses it: the cells re-resolve from the far
  // corners back toward the origin before retreating.
  private renderDrainFrame(): void {
    const p = this.progress.value;
    const wipe = clamp01(p / DRAIN_WINDOW);
    const exit = clamp01((p - DRAIN_EXIT_START) / (DRAIN_EXIT_END - DRAIN_EXIT_START));
    this.drain.render(wipe, exit, performance.now());
    // Title ink follows the theme under it (the §6 coverage-driven fallback).
    // The drain is transparent where the wipe has not yet arrived, so a
    // mix-blend-mode:difference title reads light-on-paper there; drive the
    // colour from the drain coverage at the FLIP-moving title centre instead —
    // ink on paper, white once the drain has passed. Same result at settle
    // (coverage 1 → white on the black page). The centre is interpolated from
    // the FLIP endpoints (no per-frame layout read).
    const e = expoInOut(clamp01((p - FLIP_START) / (FLIP_END - FLIP_START)));
    const coverage = this.drain.coverageAt(
      lerp(this.flipCentre.srcX, this.flipCentre.tgtX, e),
      lerp(this.flipCentre.srcY, this.flipCentre.tgtY, e),
      wipe,
    );
    // A dark origin starts (and stays) white — there is no paper under the
    // flight for ink to read against.
    const ink = Math.round(lerp(this.darkOrigin ? 255 : 35, 255, coverage));
    this.title.style.color = `rgb(${ink}, ${ink}, ${ink})`;
  }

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

  private restoreLocation(returnY: number, target: HTMLAnchorElement | null): void {
    const root = document.documentElement;
    const previousScrollBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo({ left: 0, top: returnY, behavior: "auto" });

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.style.scrollBehavior = previousScrollBehavior;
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
    const geometry = measureWorkStage();
    if (geometry !== null) {
      const beat = workBeatOf(geometry, slug);
      if (beat !== null) return Math.max(0, workBeatLanding(geometry, beat));
    }
    const project = document.querySelector<HTMLElement>(`[data-project="${slug}"]`);
    if (project === null) return 0;
    const bounds = project.getBoundingClientRect();
    const documentTop = window.scrollY + bounds.top;
    return Math.max(0, documentTop - (window.innerHeight - bounds.height) / 2);
  }

  private isInViewport(element: HTMLElement): boolean {
    const bounds = element.getBoundingClientRect();
    return bounds.bottom > 0
      && bounds.top < window.innerHeight
      && bounds.right > 0
      && bounds.left < window.innerWidth;
  }

  private titleTransform(source: HTMLElement | null): {
    readonly x: number;
    readonly y: number;
    readonly scaleX: number;
    readonly scaleY: number;
  } {
    if (source === null) return { x: 0, y: 18, scaleX: 0.88, scaleY: 0.88 };
    const sourceBounds = this.textBounds(source);
    const targetBounds = this.textBounds(this.title);
    return {
      x: sourceBounds.left - targetBounds.left,
      y: sourceBounds.top - targetBounds.top,
      scaleX: sourceBounds.width / Math.max(1, targetBounds.width),
      scaleY: sourceBounds.height / Math.max(1, targetBounds.height),
    };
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
