import {
  Color,
  Matrix4,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector4,
  WebGLRenderer,
  type Group,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { gsap } from "gsap";
import { PROJECTS } from "./data";
import {
  GlyphContourPass,
  type GlyphContourDebugMode,
  type GlyphContourDiagnostics,
  type GlyphMaskDiagnostics,
} from "./glyph-contour-pass";
import { MaterialInstrument } from "./material-instrument";
import { PixelTrailPass, type PixelTrailDiagnostics } from "./pixel-trail-pass";
import {
  resolveTrailMode,
  type TrailMode,
} from "./trail-mode";
import { WebGLCopy } from "./webgl-copy";
import {
  createGlyphBlockDeer,
  endingPoseSettle,
  endingReassemble,
  type GlyphBlockDeer,
  type GlyphBlockDeerState,
} from "./glyph-block-deer";
import { createHeroAmbientField, type HeroAmbientField, type HeroAmbientFieldState } from "./hero-ambient-field";
import {
  EndingStateMachine,
  type EndingSnapshot,
  type EndingStateKind,
} from "./ending-state";
import {
  ThreadOrganism,
  type MaterialPreviewMode,
  type ThreadCaseView,
} from "./thread-organism";
import { clamp, damp, smooth } from "./math";
import {
  type JourneyPinWindow,
  resolveJourneyCopyMotion,
  resolveJourneyPageMotion,
  setJourneyPageWindows,
  setJourneyPinWindows,
} from "./journey-copy-motion";
import { isEngineAnimating, pauseScrollEngine, resumeScrollEngine } from "./scroll-engine";
import { createVisualStateLayout } from "./visual-state-layout";
import { measureWorkStage, syncWorkBandTop, workBeatStart } from "./work-stage";

const VISUAL_LAYOUT = createVisualStateLayout(PROJECTS.map((project) => project.visual.kind));
const JOURNEY_COUNT = VISUAL_LAYOUT.journeyStateCount;
const WEBGL_COPY_SELECTOR = [
  "[data-journey-copy] > .meta",
  "[data-journey-copy] > h1",
  "[data-journey-copy] > h2:not([data-dom-glyphs])",
  "[data-journey-copy] > p:not(.meta)",
  // The about statement wrapper (one stage, two pages) breaks the
  // direct-child match above for its children — mirror them explicitly.
  ".profile-statement > .meta",
  ".profile-statement > h2:not([data-dom-glyphs])",
  ".profile-statement > p:not(.meta)",
  ".project__meta > span",
  ".project__open > h3",
  ".project__open > .project__description",
  ".profile-facts dt",
  ".profile-facts dd",
  ".project__preview-facts dt",
  ".project__preview-facts dd",
  ".project__open-label",
  ".project__actions > .project__link",
].join(",");

// Paper-panel base colour; the page background is this scaled by inversion.
const PAGE_PAPER_R = 241;
const PAGE_PAPER_G = 240;
const PAGE_PAPER_B = 235;

// Pinned-beat engage windows (reveal unification, 2026-07-17): the index
// copy may only fade while its sticky body is pinned, so the window lives
// inside the measured pin travel. The release edge keeps this much scroll of
// pinned runway for the 150ms settle to finish on a stationary block; engage
// sits one hysteresis band further in.
const PIN_EDGE_PX = 72;
const PIN_HYSTERESIS_PX = 24;
// Low-edge runway (2026-07-18, upward-exit fix): a beat's LOW edge un-pins
// INTO the viewport, so copy still fading there is seen riding down — unlike
// the HIGH edge, which exits off the top of the frame. The 150ms settle needs
// ~150px of pinned runway below the release edge to finish in place on an
// upward flick, so the generic low inset runs deeper than the plain edge inset
// (176 − PIN_HYSTERESIS_PX = 152px of runway, where 96 − 24 = 72px was outrun).
const PIN_LOW_INSET_PX = 176;
const PINNED_BEAT_COPY_SELECTOR =
  ":scope > .work-intro__copy, :scope > .chapter-copy--profile, :scope > .chapter-copy--instrument, :scope > .chapter-copy--hero";
// Mobile about beat (user-directed 2026-07-17): the deer→organism morph plays
// on the pinned stage, so the first fraction of the about pin travel is a
// copy-free morph beat — the copy engages only past this inset and the
// remaining hold still spans well over a viewport of scroll. The about body
// is sticky only ≤52rem; on desktop it never registers a pin window.
// 0.40 (2026-07-17 fourth pass, one stage/two pages): the split copy box is
// ~270px shorter, so the pin travel grew — 0.40 of the longer travel keeps
// the same absolute morph runway the 0.46 hold had.
const ABOUT_MORPH_HOLD = 0.4;
// One stage, two pages (≤52rem): the statement page holds from the morph
// hold to ABOUT_STATEMENT_RELEASE, then a copy-free seam hands off to the
// record at ABOUT_RECORD_ENGAGE. The record is the denser read and takes the
// longer tail (morph 0→0.40, statement 0.40→0.68, seam 0.68→0.74, record
// 0.74→release). The statement hold must contain the statePosition-1 crossing
// (measured ~0.589-0.605 of travel) with ≥1.2 sweep-stride margin at 390x844
// AND 390x664 (the stillness contract's binding viewport) so the stillness
// sweep finds a constant-ink pair across the segment boundary.
const ABOUT_STATEMENT_RELEASE = 0.68;
const ABOUT_RECORD_ENGAGE = 0.74;
// Contact runway (≤52rem, where the copy is sticky): "Still here?" holds off
// until the reactor→cursor-cloud erosion has visibly consumed the machine —
// the copy used to print ~350px past the work seam, over a still-solid
// trefoil.
const CONTACT_COPY_HOLD = 0.45;
// Work-stage beats (ONE pinned stage, 2026-07-17): the bodies stand still
// for the whole container travel, so these insets exist to keep adjacent
// windows disjoint in TIME — outgoing copy fully gone, a copy-free machine
// beat, then incoming copy — since the compositions now share one place.
// 0.18 of a slice per release edge leaves a ~36%-of-slice machine solo
// between beats.
const WORK_BEAT_INSET = 0.18;
// Beat-hold dock ramp (2026-07-18, user-directed "nie lubimy skakania", SE
// pass): each mobile beat's organism clamp ramps in on SCROLL across this
// runway ENDING at the beat's copy-engage edge — so the pose docks before any
// copy inks and never steps at ink time — and ramps back out symmetrically
// past the release edge. Measured in scroll px, converted to position units
// per beat (measureJourney) so the ramp geometry tracks section/copy heights.
const BEAT_HOLD_RUNWAY_PX = 200;

type PortfolioDiagnostics = {
  freezeMotion(value: boolean): void;
  setThemePreview(tone: "dark" | "paper" | null): void;
  setGlyphContourDebugMode(mode: GlyphContourDebugMode): void;
  getGlyphContourDiagnostics(): GlyphContourDiagnostics;
  readGlyphMaskDiagnostics(): GlyphMaskDiagnostics;
  getPixelTrailDiagnostics(): PixelTrailDiagnostics;
  getRendererTextureCount(): number;
  probeGlyphRendererStateRestoration(): boolean;
  requestFrame(): void;
  readScrollSmoothing(): { readonly target: number; readonly position: number };
  readOrganismPose(): {
    readonly statePosition: number;
    readonly x: number;
    readonly y: number;
    readonly scale: number;
    readonly cameraZ: number;
    readonly cameraFov: number;
  };
};

declare global {
  interface Window {
    __portfolioDiagnostics?: PortfolioDiagnostics;
  }
}

function glyphContourDiagnosticsRequested(): boolean {
  return new URLSearchParams(window.location.search).get("diagnostics") === "glyph-contour";
}

function getElement<T extends HTMLElement>(id: string, type: abstract new (...args: never[]) => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`Missing element: #${id}`);
  return element;
}

function getJourneyProgress(scrollPosition: number, anchors: readonly number[]): number {
  if (anchors.length < 2) return 0;
  for (let index = 1; index < anchors.length; index += 1) {
    const next = anchors[index];
    if (scrollPosition > next) continue;
    const previous = anchors[index - 1];
    const mix = clamp((scrollPosition - previous) / Math.max(1, next - previous));
    return (index - 1 + mix) / (anchors.length - 1);
  }
  return 1;
}

function getJourneyNodes(): readonly HTMLElement[] {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-journey]"));
  if (nodes.length !== JOURNEY_COUNT) {
    throw new Error(`Expected ${JOURNEY_COUNT} journey moments, received ${nodes.length}.`);
  }
  return nodes;
}

// A body's DOCUMENT-flow top, summed up the offsetParent chain. offsetTop is
// the static/flow position — sticky pinning and transforms never shift it — so
// this is the un-pin point a sticky body returns to, and it reads correctly at
// any scroll (unlike getBoundingClientRect, which reports the STUCK position
// while the body is currently pinned). Same transform-immune offset idiom as
// work-stage.ts syncWorkBandTop.
function documentOffsetTop(element: HTMLElement): number {
  let top = 0;
  let node: HTMLElement | null = element;
  while (node !== null) {
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return top;
}

class Experience {
  private readonly canvas = getElement("experience-canvas", HTMLCanvasElement);
  private readonly loader = getElement("loader", HTMLElement);
  private readonly renderer = new WebGLRenderer({
    canvas: this.canvas,
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
    powerPreference: "high-performance",
  });
  private readonly geometryScene = new Scene();
  private readonly copyScene = new Scene();
  private readonly camera = new PerspectiveCamera(28, 1, 0.1, 100);
  private readonly pointer = new Vector2();
  private readonly pointerTarget = new Vector2();
  private readonly reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly finePointer = window.matchMedia("(pointer: fine)");
  private readonly hoverPointer = window.matchMedia("(hover: hover)");
  // Print-run intro (2026-07-14): one reused channels object drives the GSAP
  // run-through in runIntro. `assemble` carries the old single intro tween's
  // role (organism.setIntro / webglCopy opacity / deer uIntro); render() reads
  // these every frame and is the single writer of --hero-print / --hero-reveal.
  private readonly introChannels = { storm: 0, assemble: 0, pulse: 0, print: 0, reveal: 0, impact: 0 };
  private introTimeline: gsap.core.Timeline | null = null;
  private introFastForwarded = false;
  private readonly organism: ThreadOrganism;
  private readonly glyphDeer: GlyphBlockDeer;
  private readonly ambientField: HeroAmbientField;
  private motionTime = 0;
  private readonly glyphContour: GlyphContourPass;
  private readonly pixelTrail: PixelTrailPass;
  private webglCopy: WebGLCopy | null = null;
  private deerScale = 3.85;
  private deerX = 2.24;
  private deerY = 0.05;
  // Mobile ending pose: the hero band parks the animal in the lower third,
  // behind the footer links, so the footer approach lifts it into the empty
  // band under the pinned diff header (blended by reassemble in render()).
  private deerEndScale = 3.85;
  private deerEndY = 0.05;
  private readonly morphMatrix = new Matrix4();
  private readonly journeyCopies: readonly HTMLElement[];
  // One stage, two pages: the about hold's statement/record page elements
  // and whether their sub-windows are registered (mobile overlay engaged).
  private readonly profilePages: {
    index: number;
    statement: HTMLElement;
    record: HTMLElement;
  } | null;
  private pageWindowsActive = false;
  // Per-beat dock-ramp windows in POSITION units (about / instrument / work),
  // rebuilt by measureJourney from each beat's measured pin travel. A beat's
  // hold weight (beatHoldWeight) ramps 0→1 up to engageLow and back to 0 past
  // releaseHigh; render() gates the whole thing by profile so desktop stays 0.
  private readonly beatHoldWindows = new Map<
    "about" | "instrument" | "work",
    { rampInStart: number; engageLow: number; releaseHigh: number; rampOutEnd: number }
  >();
  // The footer remains a scroll-revealed DOM rail, while the animal ending has
  // its own timed state machine. Scroll gets us to the scene; it does not own
  // the deer -> wolf morph.
  private readonly footer = document.querySelector<HTMLElement>(".site-footer");
  private readonly ending = new EndingStateMachine();
  private endingReportedKind: EndingStateKind | null = null;
  private endingReportedBucket = -1;
  private publishedEndingMorph = -1;
  private journeyAnchors: readonly number[] = [];
  private scrollPosition = 0;
  private scrollTarget = 0;
  private previousScrollPosition = 0;
  private scrollPrismEnergy = 0;
  private scrollPrismDirection = 1;
  private lastTimestamp = performance.now();
  private frameRequest: number | null = null;
  private ambientTimer: number | null = null;
  private active = false;
  private disposed = false;
  private mobile = false;
  private diagnosticsFrozen = false;
  private diagnosticToneOverride: 0 | 1 | null = null;
  private caseView: ThreadCaseView = { kind: "index" };
  private copySettling = false;
  private trailMode: TrailMode = { kind: "direct" };
  // Reused per-frame carriers: render() mutates these instead of allocating a
  // fresh object each frame (contract 6). The consumers read them synchronously
  // and never retain the reference.
  private readonly frameState = {
    statePosition: 0,
    pointer: this.pointer,
    mobile: false,
    time: 0,
    motionEnabled: false,
    caseView: this.caseView,
    // Per-beat dock-hold weights, mutated each frame (contract 6: no per-frame
    // allocation). Ramp geometry lives in beatHoldWindows; render() writes the
    // three weights before organism.update reads them.
    beatHolds: { about: 0, instrument: 0, work: 0 },
  };
  private readonly deerState: GlyphBlockDeerState = {
    time: 0,
    intro: 0,
    storm: 0,
    stormOn: 0,
    pulse: 0,
    edgeRadius: new Vector2(1.6, 1.2),
    scatter: 0,
    morph: 0,
    morphOn: 0,
    morphMatrix: this.morphMatrix,
    morphFade: 0,
    reassemble: 0,
    paper: 0,
    prism: 0,
    splitX: 0,
  };
  private readonly ambientState: HeroAmbientFieldState = {
    time: 0,
    intro: 0,
    fade: 0,
    land: 0,
    paper: 0,
    splitX: 0,
  };
  private readonly contourState = { tone: 0, energy: 0, direction: 1 };

  private constructor(
    private readonly journeyNodes: readonly HTMLElement[],
    deerSource: Group,
  ) {
    this.journeyCopies = journeyNodes.map((node) => {
      const copy = node.matches("[data-journey-copy]")
        ? node
        : node.querySelector<HTMLElement>("[data-journey-copy]");
      if (copy === null) throw new Error("Every journey moment needs one copy element.");
      return copy;
    });
    const profileCopy = this.journeyCopies.find(
      (copy) => copy.classList.contains("chapter-copy--profile"),
    );
    const profileStatement = profileCopy?.querySelector<HTMLElement>(".profile-statement");
    const profileRecord = profileCopy?.querySelector<HTMLElement>(".profile-record");
    this.profilePages = profileCopy != null && profileStatement != null && profileRecord != null
      ? {
          index: this.journeyCopies.indexOf(profileCopy),
          statement: profileStatement,
          record: profileRecord,
        }
      : null;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    this.organism = new ThreadOrganism(
      this.camera,
      deerSource,
      { deerShell: false },
    );
    this.geometryScene.add(this.organism.root);
    // Journey state 1 (about) is where the hero metamorphosis lands, so the
    // deer flies its glyphs onto that state's real strand centerlines. The
    // footer reassembly flies them back FROM the last project machine's
    // strands — the nuke trefoil the viewer watches erode — so the ending
    // reads trefoil -> glyph stream -> deer, one material (2026-07-16 night,
    // user-directed N7; supersedes the contact-cloud source).
    this.glyphDeer = createGlyphBlockDeer(
      deerSource,
      this.organism.strandCenters(1),
      this.organism.strandCenters(VISUAL_LAYOUT.journeyState(PROJECTS.length - 1)),
    );
    this.geometryScene.add(this.glyphDeer.root);
    this.ambientField = createHeroAmbientField(this.camera);
    this.geometryScene.add(this.ambientField.root);
    this.glyphContour = new GlyphContourPass(this.renderer);
    this.pixelTrail = new PixelTrailPass(
      this.renderer,
      this.geometryScene,
      this.camera,
      this.glyphContour,
    );
    this.bindEvents();
    this.resize();
    this.handleScroll();
    // A restored scroll (pageshow, deep link) must not glide the follower in
    // from 0 through every intermediate journey state on the first frame.
    this.scrollPosition = this.scrollTarget;
    this.previousScrollPosition = this.scrollTarget;
  }

  static async start(): Promise<Experience> {
    const journeyNodes = getJourneyNodes();
    let experience: Experience | undefined;
    try {
      const deer = await new GLTFLoader().loadAsync(
        `${import.meta.env.BASE_URL}3d/deer-particles.glb`,
      );
      experience = new Experience(journeyNodes, deer.scene);
      await experience.prepareWebGLCopy();
      experience.webglCopy?.warmup(experience.renderer);
      experience.glyphContour.warmup(experience.copyScene, experience.camera);
      const startedExperience = experience;
      startedExperience.organism.warmup(() => {
        startedExperience.renderer.render(
          startedExperience.geometryScene,
          startedExperience.camera,
        );
        startedExperience.pixelTrail.warmup();
      });
      experience.runIntro();
      experience.activate();
      experience.installDiagnostics();
      document.documentElement.dataset.experienceReady = "true";
      // The ready flip activates the pinned work-stage layout; anchors and
      // pin windows measured during construction saw the static fallback
      // boxes. The synthetic resize re-measures every consumer (this
      // experience and site-chrome) — the pageshow pattern in bootstrap.ts.
      window.dispatchEvent(new Event("resize"));
      gsap.to(experience.loader, {
        autoAlpha: 0,
        duration: experience.reducedMotion.matches ? 0.01 : 0.8,
        ease: "power2.out",
      });
      return experience;
    } catch (error: unknown) {
      experience?.dispose();
      throw error;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.active = false;
    this.ending.reset();
    if (this.frameRequest !== null) cancelAnimationFrame(this.frameRequest);
    this.frameRequest = null;
    if (this.ambientTimer !== null) window.clearTimeout(this.ambientTimer);
    this.ambientTimer = null;
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("scroll", this.handleScroll);
    window.removeEventListener("pointermove", this.handlePointerMove);
    document.documentElement.removeEventListener("pointerleave", this.handlePointerLeave);
    this.reducedMotion.removeEventListener("change", this.handleMotionPreferenceChange);
    this.finePointer.removeEventListener("change", this.handleTrailCapabilityChange);
    this.hoverPointer.removeEventListener("change", this.handleTrailCapabilityChange);
    this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    this.uninstallDiagnostics();
    this.settleIntro();
    // settleIntro already releases the intro scroll lock; restore defensively in
    // case teardown ever runs a path that leaves the run mid-flight.
    document.documentElement.style.removeProperty("overflow");
    this.resetCopy();
    this.webglCopy?.dispose();
    this.webglCopy = null;
    delete document.documentElement.dataset.webglCopyReady;
    this.glyphDeer.dispose();
    this.ambientField.dispose();
    this.organism.dispose();
    this.pixelTrail.dispose();
    this.glyphContour.dispose();
    this.renderer.dispose();
  }

  setCaseMotion(
    projectIndex: number,
    progress: number,
    bodyScroll: number,
    handoffTo?: number,
    handoffProgress?: number,
  ): void {
    const checkedIndex = this.caseProjectIndex(projectIndex);
    this.caseView = progress <= 0
      ? { kind: "index" }
      : {
          kind: "case",
          projectIndex: checkedIndex,
          progress: clamp(progress),
          bodyScroll: clamp(bodyScroll),
          // Next-case handoff (Phase C part 2): drives the case→case machine
          // travel in thread-organism; absent/0 means no handoff.
          handoff: handoffTo !== undefined && handoffProgress !== undefined && handoffProgress > 0
            ? { toProjectIndex: this.caseProjectIndex(handoffTo), progress: clamp(handoffProgress) }
            : null,
        };
    this.syncTrailMode();
    this.requestRender();
  }

  setMaterialPreview(mode: MaterialPreviewMode | null): void {
    this.organism.setMaterialPreview(mode);
    this.requestRender();
  }

  private bindEvents(): void {
    window.addEventListener("resize", this.resize, { passive: true });
    window.addEventListener("scroll", this.handleScroll, { passive: true });
    window.addEventListener("pointermove", this.handlePointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", this.handlePointerLeave);
    this.reducedMotion.addEventListener("change", this.handleMotionPreferenceChange);
    this.finePointer.addEventListener("change", this.handleTrailCapabilityChange);
    this.hoverPointer.addEventListener("change", this.handleTrailCapabilityChange);
    this.canvas.addEventListener("webglcontextlost", this.handleContextLost);
    document.addEventListener("visibilitychange", this.handleVisibilityChange);
  }

  private activate(): void {
    this.active = true;
    this.lastTimestamp = performance.now();
    this.requestRender();
  }

  private runIntro(): void {
    // Every abort converges on the settled frame: reduced motion, an already
    // scrolled page, a deep-linked case, or the bootstrap watchdog having
    // declared the static hero readable before WebGL arrived.
    const deepLinkedCase = document.documentElement.dataset.caseOpen === "true"
      || new URLSearchParams(window.location.search).get("project") !== null;
    if (
      this.reducedMotion.matches
      || window.scrollY > window.innerHeight * 0.2
      || deepLinkedCase
    ) {
      this.settleIntro();
      return;
    }

    const advanceAssemble = (): void => {
      this.organism.setIntro(this.introChannels.assemble);
      this.webglCopy?.setGlobalOpacity(this.introChannels.assemble);
      this.requestRender();
    };

    // Late arrival: the watchdog already settled the DOM, so only the deer
    // needs to assemble — storm jumps in, no print/reveal restaging.
    if (document.documentElement.dataset.introState === "settled") {
      this.introChannels.storm = 1;
      this.introChannels.assemble = 0;
      this.introChannels.pulse = 0;
      this.introChannels.print = 1;
      this.introChannels.reveal = 1;
      this.introChannels.impact = 0;
      this.organism.setIntro(0);
      this.webglCopy?.setGlobalOpacity(0);
      document.documentElement.style.setProperty("--hero-print", "1");
      document.documentElement.style.setProperty("--hero-reveal", "1");
      this.lockIntroScroll();
      const lateTimeline = gsap.timeline({
        onUpdate: advanceAssemble,
        onComplete: () => this.settleIntro(),
      });
      lateTimeline.to(this.introChannels, { assemble: 1, duration: 1, ease: "expo.out" }, 0);
      this.introTimeline = lateTimeline;
      return;
    }

    // Full run-through. --hero-print must read 0 before data-experience-ready
    // flips (the panel is print-gated on that attribute) so the paper prints in
    // from the seam instead of popping to full width.
    this.introChannels.storm = 0;
    this.introChannels.assemble = 0;
    this.introChannels.pulse = 0;
    this.introChannels.print = 0;
    this.introChannels.reveal = 0;
    this.introChannels.impact = 0;
    this.organism.setIntro(0);
    this.webglCopy?.setGlobalOpacity(0);
    document.documentElement.style.setProperty("--hero-print", "0");
    document.documentElement.style.setProperty("--hero-reveal", "0");
    document.documentElement.dataset.introState = "storm";
    this.lockIntroScroll();
    const timeline = gsap.timeline({
      onUpdate: advanceAssemble,
      onComplete: () => this.settleIntro(),
    });
    // Pacing (user note 2026-07-14, fourth pass: the slow per-glyph transform is
    // right, but the dead air AROUND it dragged). The storm solo is shortened
    // (dur 1.35) and the assembly wave starts almost immediately (@0.85) so
    // characters begin flowing into the deer as soon as the frame fills; the
    // wave itself stays slow and watchable (sine.inOut, 3.6s, deer shader keeps
    // the wide 0.62 window + driver-scale). Then the hold is trimmed to a beat
    // and the registration pulse + sheet are pulled right in. Scroll-locked
    // throughout; an impatient wheel/touch fast-forwards 4x. Grammar intact:
    // storm -> assemble -> hold -> pulse -> sheet -> copy -> cues/header.
    // Timeline ends ~6.3s (CSS staging tail lands ~7.1s), down from 7.65s.
    timeline.set(this.introChannels, { storm: 0, assemble: 0, pulse: 0, print: 0, reveal: 0, impact: 0 }, 0);
    timeline.to(this.introChannels, { storm: 1, duration: 1.35, ease: "power2.out" }, 0);
    timeline.to(this.introChannels, { assemble: 1, duration: 3.6, ease: "sine.inOut" }, 0.85);
    timeline.to(this.introChannels, { pulse: 1, duration: 0.2, ease: "sine.in" }, 4.6);
    timeline.to(this.introChannels, { pulse: 0, duration: 0.26, ease: "sine.out" }, 4.8);
    // Mobile has no printed sheet (.hero-panel is display:none), so the desktop
    // sheet-crossing gap is dead air there — print and reveal pull in right after
    // the deer assembles instead of waiting on a paper that never shows.
    const printAt = this.mobile ? 4.75 : 5.06;
    const revealAt = this.mobile ? 4.95 : 5.65;
    timeline.to(this.introChannels, { print: 1, duration: 0.9, ease: "power3.inOut" }, printAt);
    timeline.call(() => { document.documentElement.dataset.introState = "printing"; }, undefined, printAt);
    // Sheet lands: a short desktop-only camera kick with one small bounce
    // (render applies it, gated off mobile/reduced) and a matching ambient dust
    // swell. Fast punch in, then back.out overshoots past 0 for a spring settle.
    timeline.to(this.introChannels, { impact: 1, duration: 0.05, ease: "power2.in" }, 5.87);
    timeline.to(this.introChannels, { impact: 0, duration: 0.38, ease: "back.out(2)" }, 5.92);
    // Copy registers only once the sheet has crossed the column, so the ghost
    // stage never plays as dark-on-black.
    timeline.to(this.introChannels, { reveal: 1, duration: 0.6, ease: "power2.out" }, revealAt);
    this.introTimeline = timeline;
  }

  // The intro owns the scroll (user note 2026-07-14): the page is locked while
  // the run-through plays, and the first impatient wheel/touch fast-forwards
  // the timeline instead of skipping it. settleIntro is the single unlock
  // point, so every abort path (reduced motion, fallback, dispose, completion)
  // releases the page.
  private lockIntroScroll(): void {
    document.documentElement.style.overflow = "hidden";
    // overflow:hidden blocks user scrolling but not programmatic writes, and
    // Lenis scrolls programmatically — a stopped engine also preventDefaults
    // wheel, so the first impatient tick fast-forwards instead of scrolling.
    pauseScrollEngine();
    window.addEventListener("wheel", this.handleIntroSkip, { passive: true });
    window.addEventListener("touchstart", this.handleIntroSkip, { passive: true });
  }

  private readonly handleIntroSkip = (): void => {
    if (this.introFastForwarded) return;
    if (this.introTimeline?.isActive() === true) {
      this.introTimeline.timeScale(4);
      this.introFastForwarded = true;
    }
  };

  // Collapses the intro to its finished frame. Every abort path routes here so
  // the static hero is fully readable: channels settled, --hero-print/-reveal
  // at 1, and data-intro-state flipped to the CSS "settled" staging.
  private settleIntro(): void {
    this.introTimeline?.kill();
    this.introTimeline = null;
    document.documentElement.style.removeProperty("overflow");
    // A deep-linked case settles the intro while it owns the page (and the
    // engine pause); its close path does the resume instead.
    if (document.documentElement.dataset.caseOpen !== "true") resumeScrollEngine();
    window.removeEventListener("wheel", this.handleIntroSkip);
    window.removeEventListener("touchstart", this.handleIntroSkip);
    this.introChannels.storm = 1;
    this.introChannels.assemble = 1;
    this.introChannels.pulse = 0;
    this.introChannels.print = 1;
    this.introChannels.reveal = 1;
    this.introChannels.impact = 0;
    this.camera.position.y = 0;
    this.organism.setIntro(1);
    this.webglCopy?.setGlobalOpacity(1);
    document.documentElement.style.setProperty("--hero-print", "1");
    document.documentElement.style.setProperty("--hero-reveal", "1");
    document.documentElement.dataset.introState = "settled";
  }

  private readonly handleScroll = (): void => {
    const maximum = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    this.scrollTarget = clamp(window.scrollY, 0, maximum);
    // overflow:hidden blocks user scrolling but not programmatic scrolls —
    // an anchor click in the header can still move the locked page mid-intro.
    // Any real displacement ends the show and hands the page over settled.
    if (this.scrollTarget > 8 && this.introTimeline?.isActive() === true) {
      this.settleIntro();
    }
    this.requestRender();
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (this.trailMode.kind !== "interactive") return;
    this.pointerTarget.set(
      (event.clientX / window.innerWidth) * 2 - 1,
      -((event.clientY / window.innerHeight) * 2 - 1),
    );
    this.pixelTrail.pointer(
      event.clientX / window.innerWidth,
      1 - event.clientY / window.innerHeight,
    );
    this.requestRender();
  };

  private readonly handlePointerLeave = (): void => {
    this.pointerTarget.set(0, 0);
    this.requestRender();
  };

  private readonly handleMotionPreferenceChange = (): void => {
    if (this.reducedMotion.matches) {
      this.settleIntro();
      this.pointer.set(0, 0);
      this.pointerTarget.set(0, 0);
    }
    this.syncTrailMode();
    // The preference flips the work section between the pinned stage and the
    // static fallback layout — the journey anchors move with it.
    this.measureJourney();
    this.requestRender();
  };

  private readonly handleTrailCapabilityChange = (): void => {
    this.syncTrailMode();
    this.requestRender();
  };

  private readonly handleContextLost = (): void => {
    this.active = false;
    if (this.frameRequest !== null) cancelAnimationFrame(this.frameRequest);
    this.frameRequest = null;
    document.documentElement.dataset.experienceReady = "fallback";
    document.documentElement.style.setProperty("--page-bg", "#000");
    document.documentElement.style.setProperty("--page-fg", "#fff");
    this.settleIntro();
    this.resetCopy();
    this.uninstallDiagnostics();
    this.glyphContour.setMode({ kind: "direct" });
    this.webglCopy?.dispose();
    this.webglCopy = null;
    delete document.documentElement.dataset.webglCopyReady;
    this.canvas.hidden = true;
    window.dispatchEvent(new Event("b4r7x:webgl-fallback"));
  };

  private readonly handleVisibilityChange = (): void => {
    if (!document.hidden) this.requestRender();
  };

  private readonly resize = (): void => {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    // 832px = the CSS 52rem breakpoint where the hero stacks; keep the WebGL
    // mobile framing on the same side of the line as the layout (2026-07-14).
    this.mobile = width < 832;
    this.syncTrailMode();
    // Mobile renders at up to 2x: the machines are full-band compositions
    // there now (W2) and the 1x cap left their glyph sprites as mush on 3x
    // phones. The point/line workload holds this budget.
    const pixelRatio = Math.min(window.devicePixelRatio || 1, this.mobile ? 2 : 1.35);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.fov = this.mobile ? 33 : 28;
    this.camera.updateProjectionMatrix();
    this.organism.resize(pixelRatio, this.mobile);
    this.glyphContour.resize(width, height, pixelRatio);
    this.pixelTrail.resize(width, height, pixelRatio);
    this.webglCopy?.resize();
    this.layoutGlyphDeer();
    this.measureJourney();
    this.requestRender();
  };

  private layoutGlyphDeer(): void {
    // Desktop (user-approved 2026-07-14 hero redesign; supersedes the
    // 3.85 / 1.54*aspect / 0.05 right-panel framing): a cropped bust that
    // fills the black panel — antlers near the top edge, legs bleeding past the
    // bottom — instead of a right-half illustration. World width scales with
    // aspect, so the offset must too or the deer drifts on wide screens.
    // Mobile (W2; one-ground 2026-07-17): the deer contain-fits the band
    // under the stacked hero copy, measured from the copy's height —
    // the old fixed -1.12 offset parked most of the deer behind the copy,
    // leaving a crown sliver that read as noise at the fold. Copy and deer
    // now share one black ground, but the band still starts below the copy
    // so geometry never crosses the readout. The copy pins (position:sticky,
    // top:0) on a section at document offset 0, so a scroll-time bounding rect
    // would track the pin; its at-rest bottom is just its own height.
    if (this.mobile) {
      const heroCopy = document.querySelector<HTMLElement>(".chapter-copy--hero");
      const height = Math.max(1, window.innerHeight);
      const copyBottom = heroCopy === null
        ? height * 0.6
        : heroCopy.offsetHeight;
      const bandTop = clamp(copyBottom, 0, height * 0.85);
      const bandHeight = height - bandTop;
      // Mirror the render-time mobile camera modifiers on the hero state
      // (organism update(): cameraZ 10.6 * 1.05, fov 33 + 4).
      const halfH = Math.tan((37 * Math.PI) / 360) * (10.6 * 1.05);
      const worldPerPx = (2 * halfH) / height;
      this.deerScale = bandHeight * 0.92 * worldPerPx;
      this.deerX = 0;
      this.deerY = (1 - ((bandTop + bandHeight / 2) / height) * 2) * halfH;
      // THE DIFF ending: the reassembled deer / wolf is the footer's
      // signature, so it owns the whole clear stage between the pinned diff
      // header and the colophon trailer, measured live like the hero band
      // above (offset* geometry, so the header's reveal translate and the
      // colophon stagger never skew it). The old fixed 19-46svh band parked
      // the animal small in the upper middle with a ~24svh void over the
      // trailer on 390x844. 1.5rem breathing seams on both edges; the
      // near-square deer frame also caps at 0.92 viewport width so antlers
      // never bleed off a 390px screen. tests/e2e/ending.spec.ts reads the
      // published data-ending-band — the frame the animal actually spans.
      const width = Math.max(1, window.innerWidth);
      const header = document.querySelector<HTMLElement>(".ending-header");
      const colophon = document.querySelector<HTMLElement>(".site-footer__identity");
      const seam = 24;
      const stageTop = header === null
        ? height * 0.19
        : header.offsetTop + header.offsetHeight + seam;
      const stageBottom = colophon === null || this.footer === null
        ? height * 0.46
        : height - this.footer.offsetHeight + colophon.offsetTop - seam;
      const stagePx = Math.min(stageBottom - stageTop, width * 0.92);
      const stageCenter = (stageTop + stageBottom) / 2;
      this.deerEndScale = stagePx * worldPerPx;
      this.deerEndY = (1 - (stageCenter / height) * 2) * halfH;
      document.documentElement.dataset.endingBand =
        `${Math.round(stageCenter - stagePx / 2)},${Math.round(stageCenter + stagePx / 2)}`;
    } else {
      this.deerScale = 5.45;
      this.deerX = 1.15 * this.camera.aspect;
      this.deerY = -0.12;
      this.deerEndScale = this.deerScale;
      this.deerEndY = this.deerY;
      delete document.documentElement.dataset.endingBand;
    }
    this.glyphDeer.root.scale.setScalar(this.deerScale);
    this.glyphDeer.root.position.set(this.deerX, this.deerY, 0);
    // Storm spawn ellipse: the viewport half-extents at the deer's plane,
    // re-expressed in deer-local units from the deer's own center, padded so
    // every spawn point starts outside the frustum. The organism holds the
    // hero camera at z = 10.6; resize-time fov is the stable input here.
    const halfH = Math.tan((this.camera.fov * Math.PI) / 360) * 10.6;
    const halfW = halfH * this.camera.aspect;
    this.deerState.edgeRadius.set(
      ((halfW + Math.abs(this.deerX)) / this.deerScale) * 1.25,
      ((halfH + Math.abs(this.deerY)) / this.deerScale) * 1.25,
    );
  }

  private measureJourney(): void {
    const maximum = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    // ONE pinned work stage: the grid-stacked project articles all read the
    // same container box, so their anchors live on the container's time axis
    // instead — beat i is exact at the center of its slice of the travel.
    const workStage = measureWorkStage();
    this.journeyAnchors = this.journeyNodes.map((node, index) => {
      if (index === 0) return 0;
      if (index === this.journeyNodes.length - 1) return maximum;
      if (workStage !== null) {
        const beat = workStage.articles.indexOf(node);
        if (beat !== -1) {
          return clamp(workBeatStart(workStage, beat + 0.5), 0, maximum);
        }
      }
      const bounds = node.getBoundingClientRect();
      // Mobile stretches the deer→organism metamorphosis: the about anchor
      // sits deeper in the 300svh pin (0.66 of the section instead of its
      // center), so statePosition 0→1 spans ~2.7 viewports of scroll and
      // every morph window — scatter, attract, organism ink-in, dissolve —
      // stretches with it, staying in lockstep (all are statePosition-keyed).
      // Bounds honored: the paper flip (~0.515) still completes well before
      // the about center (hero-intro contract) and statePosition 1 stays
      // inside the pin travel (glyph-contour boundary contract).
      const anchorFraction = this.mobile && node.id === "about" ? 0.66 : 0.5;
      const center = window.scrollY + bounds.top + bounds.height * anchorFraction
        - window.innerHeight / 2;
      return clamp(center, 0, maximum);
    });
    // Pinned beats fade in place, never mid-ride: the anchor-distance windows
    // do not know where the sticky pin actually starts and ends (that moves
    // with section heights, copy heights and the viewport), so each beat's
    // window is measured from its real pin travel — same geometry as
    // project-index.ts wireBeatScrub — and registered in position units.
    // Stage-covered nodes (the intro rides the container's time axis as beat
    // 0 now) get their windows from the work-stage loop below instead.
    const pinWindows = new Map<number, JourneyPinWindow>();
    const pageWindows = new Map<string, JourneyPinWindow>();
    this.beatHoldWindows.clear();
    this.journeyNodes.forEach((node, index) => {
      if (workStage !== null && workStage.articles.includes(node)) return;
      const body = node.querySelector<HTMLElement>(PINNED_BEAT_COPY_SELECTOR);
      if (body === null) return;
      const bodyStyle = getComputedStyle(body);
      // A body that does not pin has no stationary travel to measure — the
      // about copy matches the selector but is only sticky ≤52rem.
      if (bodyStyle.position !== "sticky") return;
      const travel = node.offsetHeight - body.offsetHeight;
      if (travel <= (PIN_EDGE_PX + PIN_HYSTERESIS_PX) * 2) return;
      const stickyTop = Number.parseFloat(bodyStyle.top) || 0;
      // Pin start is the BODY's own flow top minus its sticky offset — not the
      // section's top edge. The sticky body sits below the section's 6rem top
      // padding, so measuring the section rect placed the window ~96px below
      // the real un-pin point and the LOW-edge release fired after the body had
      // already begun to ride. offsetTop is immune to the current pin state.
      const pinStart = documentOffsetTop(body) - stickyTop;
      const inset = PIN_EDGE_PX + PIN_HYSTERESIS_PX;
      // The about beat's MOBILE overlay opens with a copy-free stretch of pin
      // travel where the deer→organism morph owns the stage; its copy engages
      // past that hold. That hold is mobile grammar — gated on the overlay's
      // grid display (the same CSS truth the page windows below use); desktop
      // already shows the whole morph in frame, so its pinned about takes the
      // plain inset. The hero opens the page: its window opens at the pin start
      // (lowInset 0), engaged from scroll 0 through the intro lock until its
      // own engageHigh.
      const lowInset = body.classList.contains("chapter-copy--profile")
        ? bodyStyle.display === "grid"
          ? Math.max(inset, travel * ABOUT_MORPH_HOLD)
          : inset
        : body.classList.contains("chapter-copy--hero")
          ? 0
          : PIN_LOW_INSET_PX;
      pinWindows.set(index, {
        releaseLow: this.journeyPositionAt(pinStart + lowInset - PIN_HYSTERESIS_PX, index),
        engageLow: this.journeyPositionAt(pinStart + lowInset, index),
        engageHigh: this.journeyPositionAt(pinStart + travel - inset, index),
        releaseHigh: this.journeyPositionAt(pinStart + travel - PIN_EDGE_PX, index),
      });
      // Dock-hold ramp for the about / instrument beats: it spans the whole
      // hold (engage edge → release edge, so the about plateau covers the
      // statement page, the seam and the record page as one line). render()
      // gates by profile; the window carries whatever geometry the current
      // composition has (the mobile morph-hold engage on grid, the plain
      // inset on desktop, where the weight is never read).
      if (body.classList.contains("chapter-copy--profile")) {
        this.registerBeatHold("about", pinStart + lowInset, pinStart + travel - PIN_EDGE_PX, index);
      } else if (body.classList.contains("chapter-copy--instrument")) {
        this.registerBeatHold("instrument", pinStart + lowInset, pinStart + travel - PIN_EDGE_PX, index);
      }
      // One stage, two pages: when the mobile overlay is engaged (the grid
      // display is the CSS truth for ≤52rem + live experience + motion),
      // the statement and record get alternating sub-windows of the same
      // pin travel — statement from the morph hold, record after a
      // copy-free seam, both under the journey-level window above.
      if (this.profilePages !== null
        && index === this.profilePages.index
        && bodyStyle.display === "grid") {
        const statementRelease = travel * ABOUT_STATEMENT_RELEASE;
        const recordEngage = travel * ABOUT_RECORD_ENGAGE;
        pageWindows.set(`${index}:statement`, {
          releaseLow: this.journeyPositionAt(pinStart + lowInset - PIN_HYSTERESIS_PX, index),
          engageLow: this.journeyPositionAt(pinStart + lowInset, index),
          engageHigh: this.journeyPositionAt(pinStart + statementRelease - PIN_HYSTERESIS_PX, index),
          releaseHigh: this.journeyPositionAt(pinStart + statementRelease, index),
        });
        pageWindows.set(`${index}:record`, {
          releaseLow: this.journeyPositionAt(pinStart + recordEngage - PIN_HYSTERESIS_PX, index),
          engageLow: this.journeyPositionAt(pinStart + recordEngage, index),
          engageHigh: this.journeyPositionAt(pinStart + travel - inset, index),
          releaseHigh: this.journeyPositionAt(pinStart + travel - PIN_EDGE_PX, index),
        });
      }
    });
    // Work-stage beats: the bodies stand still across the whole axis, so
    // each window sits strictly inside its slice — the insets keep adjacent
    // windows disjoint in time (the compositions share one place now) and
    // keep the first/last window inside the section, so entry and exit ride
    // only ever moves invisible copy.
    if (workStage !== null) {
      const releaseInset = workStage.slice * WORK_BEAT_INSET;
      const engageInset = releaseInset + PIN_HYSTERESIS_PX;
      workStage.articles.forEach((article, beat) => {
        const index = this.journeyNodes.indexOf(article);
        if (index === -1) return;
        const start = workBeatStart(workStage, beat);
        pinWindows.set(index, {
          releaseLow: this.journeyPositionAt(start + releaseInset, index),
          engageLow: this.journeyPositionAt(start + engageInset, index),
          engageHigh: this.journeyPositionAt(start + workStage.slice - engageInset, index),
          releaseHigh: this.journeyPositionAt(start + workStage.slice - releaseInset, index),
        });
        // Beat 0 is the work-index directory (state 3): its dock hold ramps in
        // across the beat entry so the orbit reveals into view before it
        // settles under the directory band.
        if (beat === 0) {
          this.registerBeatHold(
            "work",
            start + engageInset,
            start + workStage.slice - releaseInset,
            index,
          );
        }
      });
    }
    // Contact (≤52rem): the copy is sticky inside the runway wrapper — the
    // section's first grid row — so its pin window is the wrapper's travel,
    // same geometry as the loop above. Desktop never matches (the copy stays
    // position:relative there) and keeps the fallback final window.
    const contactRunway = this.journeyNodes.at(-1)
      ?.querySelector<HTMLElement>(":scope > .contact-runway");
    const contactCopy = contactRunway
      ?.querySelector<HTMLElement>(".chapter-copy--contact");
    if (contactRunway != null && contactCopy != null) {
      const copyStyle = getComputedStyle(contactCopy);
      const travel = contactRunway.offsetHeight - contactCopy.offsetHeight;
      if (copyStyle.position === "sticky"
        && travel > (PIN_EDGE_PX + PIN_HYSTERESIS_PX) * 2) {
        const index = this.journeyNodes.length - 1;
        const pinStart = window.scrollY + contactRunway.getBoundingClientRect().top
          - (Number.parseFloat(copyStyle.top) || 0);
        const inset = PIN_EDGE_PX + PIN_HYSTERESIS_PX;
        // The runway opens with a copy-free stretch (the ABOUT_MORPH_HOLD
        // grammar): the reactor's erosion toward the contact cloud owns the
        // seam, and "Still here?" only prints once the machine has mostly
        // dissolved — engaging at the old pin edge put full-ink copy over a
        // still-solid trefoil.
        const lowInset = Math.max(inset, travel * CONTACT_COPY_HOLD);
        pinWindows.set(index, {
          releaseLow: this.journeyPositionAt(pinStart + lowInset - PIN_HYSTERESIS_PX, index),
          engageLow: this.journeyPositionAt(pinStart + lowInset, index),
          engageHigh: this.journeyPositionAt(pinStart + travel - inset, index),
          releaseHigh: this.journeyPositionAt(pinStart + travel - PIN_EDGE_PX, index),
        });
      }
    }
    setJourneyPinWindows(pinWindows);
    setJourneyPageWindows(pageWindows);
    this.pageWindowsActive = pageWindows.size > 0;
    syncWorkBandTop(workStage);
  }

  // Inverse of getJourneyProgress around one anchor: a scroll offset mapped
  // into the piecewise-linear position scale, capped at the neighbor anchors.
  private journeyPositionAt(scrollY: number, index: number): number {
    const anchor = this.journeyAnchors[index] ?? 0;
    if (scrollY < anchor) {
      const previous = this.journeyAnchors[index - 1] ?? anchor;
      return index - clamp((anchor - scrollY) / Math.max(1, anchor - previous));
    }
    const next = this.journeyAnchors[index + 1] ?? anchor;
    return index + clamp((scrollY - anchor) / Math.max(1, next - anchor));
  }

  // Store a beat's dock-ramp window: 0→1 across the runway ending at the copy
  // engage edge, 1 through the hold, 1→0 across the symmetric release runway.
  // engageLow/releaseHigh are the beat's own copy-engage / release scroll
  // offsets (the same edges its pin window is built from).
  private registerBeatHold(
    key: "about" | "instrument" | "work",
    engageLowScroll: number,
    releaseHighScroll: number,
    index: number,
  ): void {
    this.beatHoldWindows.set(key, {
      rampInStart: this.journeyPositionAt(engageLowScroll - BEAT_HOLD_RUNWAY_PX, index),
      engageLow: this.journeyPositionAt(engageLowScroll, index),
      releaseHigh: this.journeyPositionAt(releaseHighScroll, index),
      rampOutEnd: this.journeyPositionAt(releaseHighScroll + BEAT_HOLD_RUNWAY_PX, index),
    });
  }

  // A beat's dock hold weight at the current position — a smooth trapezoid
  // that plateaus at 1 through the whole hold. Missing window ⇒ 0 (desktop /
  // no mobile pin).
  private beatHoldWeight(key: "about" | "instrument" | "work", position: number): number {
    const window = this.beatHoldWindows.get(key);
    if (window === undefined) return 0;
    const rampUp = smooth(
      clamp((position - window.rampInStart) / Math.max(1e-4, window.engageLow - window.rampInStart)),
    );
    const rampDown = 1 - smooth(
      clamp((position - window.releaseHigh) / Math.max(1e-4, window.rampOutEnd - window.releaseHigh)),
    );
    return Math.min(rampUp, rampDown);
  }

  private updateCopy(position: number): void {
    if (this.reducedMotion.matches) {
      this.copySettling = false;
      this.resetCopy();
      return;
    }
    let settling = false;
    this.journeyCopies.forEach((copy, index) => {
      // The final moment (contact) is anchored at max scroll; its copy resolves
      // on a wider window so it reaches full contrast while still framed
      // (see journey-copy-motion.ts).
      const isFinal = index === this.journeyCopies.length - 1;
      const motion = resolveJourneyCopyMotion(position, index, isFinal);
      const { opacity, offsetY } = motion;
      // The hero copy (index 0) also gates on the intro reveal channel so the
      // ink registers only after the deer has assembled — mobile has no printed
      // sheet, so the reveal simply lands earlier there. Both profiles hold the
      // copy dark until reveal ramps, keeping the storm/assembly first.
      const revealed = index === 0
        ? opacity * this.introChannels.reveal
        : opacity;
      const hidden = revealed < 0.08;
      const midFlight = revealed > 0.002 && revealed < 0.998;
      settling ||= motion.settling;
      copy.style.opacity = revealed.toFixed(3);
      copy.style.transform = `translate3d(0, ${offsetY.toFixed(2)}px, 0)`;
      copy.style.willChange = midFlight ? "transform, opacity" : "auto";
      copy.style.pointerEvents = hidden ? "none" : "";
    });
    // One stage, two pages: the about pages resolve their own sub-windows
    // under the journey-level gate above. With no registered windows (desktop,
    // or a resize out of the overlay) the inline channel is removed so the
    // pages read as plain parts of the body again.
    if (this.profilePages !== null) {
      const { index, statement, record } = this.profilePages;
      if (this.pageWindowsActive) {
        for (const [page, element] of [
          ["statement", statement],
          ["record", record],
        ] as const) {
          const motion = resolveJourneyPageMotion(position, index, page);
          const midFlight = motion.opacity > 0.002 && motion.opacity < 0.998;
          settling ||= motion.settling;
          element.style.opacity = motion.opacity.toFixed(3);
          element.style.transform = `translate3d(0, ${motion.offsetY.toFixed(2)}px, 0)`;
          element.style.willChange = midFlight ? "transform, opacity" : "auto";
          element.style.pointerEvents = motion.opacity < 0.08 ? "none" : "";
        }
      } else if (statement.style.opacity !== "") {
        for (const element of [statement, record]) {
          element.style.removeProperty("opacity");
          element.style.removeProperty("transform");
          element.style.removeProperty("will-change");
          element.style.removeProperty("pointer-events");
        }
      }
    }
    // The latch settle is a 150ms wall-clock tween: a programmatic jump that
    // lands and rests in a single frame (skip link, scrollIntoView, tests)
    // used to freeze every mid-flight copy at its first written value because
    // nothing pumped another render. render() keeps a frame scheduled while
    // any group is mid-settle; binary rest values end the pump on their own.
    this.copySettling = settling;
  }

  private resetCopy(): void {
    this.journeyCopies.forEach((copy) => {
      copy.style.removeProperty("opacity");
      copy.style.removeProperty("transform");
      copy.style.removeProperty("will-change");
      copy.style.removeProperty("pointer-events");
    });
    if (this.profilePages !== null) {
      for (const element of [this.profilePages.statement, this.profilePages.record]) {
        element.style.removeProperty("opacity");
        element.style.removeProperty("transform");
        element.style.removeProperty("will-change");
        element.style.removeProperty("pointer-events");
      }
    }
  }

  private isAtDocumentEnd(): boolean {
    const maximum = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    return this.scrollTarget >= maximum - 2;
  }

  private publishEnding(snapshot: EndingSnapshot): void {
    const statusBucket = snapshot.progress >= 0.82
      ? 2
      : snapshot.progress < 0.62 ? 0 : 1;
    if (
      snapshot.kind === this.endingReportedKind
      && statusBucket === this.endingReportedBucket
    ) {
      return;
    }
    this.endingReportedKind = snapshot.kind;
    this.endingReportedBucket = statusBucket;
    const progress = snapshot.progress.toFixed(3);
    document.documentElement.dataset.endingState = snapshot.kind;
    document.documentElement.dataset.endingProgress = progress;
    if (this.footer !== null) {
      this.footer.dataset.endingState = snapshot.kind;
      this.footer.dataset.endingProgress = progress;
    }
    window.dispatchEvent(new CustomEvent("b4r7x:ending-progress", {
      detail: { kind: snapshot.kind, progress: snapshot.progress },
    }));
  }

  private requestRender(): void {
    if (!this.active || this.disposed || this.frameRequest !== null) return;
    if (this.ambientTimer !== null) {
      window.clearTimeout(this.ambientTimer);
      this.ambientTimer = null;
    }
    this.frameRequest = requestAnimationFrame(this.render);
  }

  private scheduleAmbientRender(): void {
    if (this.disposed || !this.active || this.ambientTimer !== null || document.hidden) return;
    this.ambientTimer = window.setTimeout(() => {
      this.ambientTimer = null;
      this.requestRender();
    }, 16);
  }

  private readonly render = (timestamp: number): void => {
    this.frameRequest = null;
    const delta = Math.min(0.05, Math.max(0.001, (timestamp - this.lastTimestamp) / 1_000));
    this.lastTimestamp = timestamp;
    // The scroll engine's raf (queued a frame earlier) runs before this
    // callback and writes a newer scrollTop; the native scroll event feeding
    // handleScroll only lands next frame. Re-reading here removes that
    // one-frame lag between the DOM paint and the WebGL/CSS-var choreography.
    const maximum = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    this.scrollTarget = clamp(window.scrollY, 0, maximum);
    // Touch scroll is native (the scroll engine smooths wheel only), so the
    // scrollY sampled here arrives in uneven 25-50ms steps on phone-class
    // CPUs — 0.03-0.09 journey units per frame during a flick, wider than the
    // ~0.1 material bridge pulses, so the metamorphosis played as flashes.
    // Mobile therefore consumes a damped follower (tau ~83ms; time-based, so
    // a hitchy frame never doubles the visual step) and needsImmediateFrame
    // below keeps the loop hot until it settles. Response 12 measured on
    // captured 390x844 touch traces: velocity jerk 0.205->0.104 (4x CPU)
    // and 0.620->0.181 (fast flick) state/s per frame, settle tail ~440ms,
    // peak lag 0.21 state units at 4000px/s — a critically damped spring at
    // the same lag budget measured no smoother. Jumps past 1.5 viewports are
    // teleports (skip link, case restore), not scrolling. Desktop stays raw:
    // Lenis already eases wheel input there and double-smoothing would lag
    // it. Reduced motion stays raw too — no new motion.
    const smoothTouch = this.mobile && !this.reducedMotion.matches && !this.diagnosticsFrozen;
    this.scrollPosition = !smoothTouch
      || Math.abs(this.scrollTarget - this.scrollPosition) > window.innerHeight * 1.5
      ? this.scrollTarget
      : damp(this.scrollPosition, this.scrollTarget, 12, delta);
    if (Math.abs(this.scrollTarget - this.scrollPosition) < 0.25) {
      this.scrollPosition = this.scrollTarget;
    }
    const scrollDelta = this.scrollPosition - this.previousScrollPosition;
    this.previousScrollPosition = this.scrollPosition;
    // Deltas past half a viewport in one frame are teleports (index nav
    // jumps), not scrolling — they would pin the trail at full energy for
    // ~1.5s over the landing view.
    const scrollImpulse = Math.abs(scrollDelta);
    if (scrollImpulse > 0.1 && scrollImpulse < window.innerHeight * 0.5) {
      this.scrollPrismDirection = Math.sign(scrollDelta);
      this.scrollPrismEnergy = Math.max(
        this.scrollPrismEnergy,
        clamp(scrollImpulse / Math.max(1, window.innerHeight) * 7),
      );
    } else {
      this.scrollPrismEnergy *= Math.exp(-delta * 7.5);
    }
    this.pointer.x = damp(this.pointer.x, this.pointerTarget.x, 7, delta);
    this.pointer.y = damp(this.pointer.y, this.pointerTarget.y, 7, delta);
    const journey = getJourneyProgress(this.scrollPosition, this.journeyAnchors);
    const rawStatePosition = journey * (this.journeyNodes.length - 1);
    const statePosition = this.reducedMotion.matches
      ? Math.round(rawStatePosition)
      : rawStatePosition;
    this.updateCopy(statePosition);

    // "THE DIFF" ending: across the final journey segment the nuke machine's
    // glyphs re-converge into the deer. Once the document is actually at its
    // bottom, a separate timed controller owns the deer -> wolf change so the
    // user never has to hunt for another few pixels of scroll.
    const endingApproach = clamp(statePosition - (this.journeyNodes.length - 2));
    const endingEnabled = !this.reducedMotion.matches
      && !this.diagnosticsFrozen
      && this.caseView.kind !== "case";
    const endingAtBottom = this.isAtDocumentEnd();
    const endingSnapshot = this.ending.update(timestamp, endingAtBottom, endingEnabled);
    this.publishEnding(endingSnapshot);
    // The diff header's morph meter and ignite ride this scalar; unlike the
    // bucketed dataset/event publish above it must fill continuously, so it
    // is written per frame (guarded, so idle frames never touch style).
    if (endingSnapshot.progress !== this.publishedEndingMorph) {
      this.publishedEndingMorph = endingSnapshot.progress;
      document.documentElement.style.setProperty(
        "--ending-morph",
        endingSnapshot.progress.toFixed(3),
      );
    }
    // The machine's erosion completes at 0.62 of the approach: fully dissolved
    // before its geometry blend smears trefoil -> contact cloud (rawMix 0.42+)
    // and before the theme flip at 0.5, so the seam never shows a half-morphed
    // gray smear — the visible organism is only ever the eroding trefoil, and
    // past the flip the dark stage belongs to the condensing deer.
    this.organism.setContactResolve(smooth(endingApproach / 0.62));

    // Split motion gating (W2): the machines' semantic animation plays on
    // touch too — only the pointer prism/tilt stays desktop-only (trailMode
    // and the per-axis pointer gates already handle that). Reduced motion
    // still freezes everything.
    const motionEnabled = !this.reducedMotion.matches
      && !this.diagnosticsFrozen
      && !document.hidden
      && document.documentElement.dataset.indexOpen !== "true";
    // Ambient drift and the deer's flicker/idle-float/survivor-slide ride one
    // gated clock, frozen alongside the organism's motion so freezeMotion
    // probes read bit-identical frames. Mobile case pages run it at half
    // rate — one quiet ambient motion that must not distract from reading.
    if (motionEnabled) {
      this.motionTime += delta
        * (this.mobile && this.caseView.kind === "case" ? 0.5 : 1);
    }
    this.frameState.statePosition = statePosition;
    this.frameState.mobile = this.mobile;
    this.frameState.time = timestamp / 1_000;
    this.frameState.motionEnabled = motionEnabled;
    this.frameState.caseView = this.caseView;
    // Per-beat dock holds (gated by profile so desktop keeps weights 0). The
    // about hold falls back to a full static clamp when its mobile overlay is
    // NOT engaged (reduced motion / no-JS stack the two pages, and a 0 weight
    // would leave the ribbon behind the stacked copy) — but only AT the about
    // state: the motion weight is position-gated by beatHoldWeight, so the
    // fallback must gate on the rounded state too, or a full weight would fire
    // the about clamp everywhere (it dragged the docked case machine down under
    // reduced motion). Instrument and work are mobile-only compositions whose
    // windows already read 0 away from their beats, so 0 off-mobile is the
    // correct no-op.
    const holds = this.frameState.beatHolds;
    holds.about = this.mobile
      ? (this.pageWindowsActive
          ? this.beatHoldWeight("about", statePosition)
          : (Math.round(statePosition) === 1 ? 1 : 0))
      : 0;
    holds.instrument = this.mobile ? this.beatHoldWeight("instrument", statePosition) : 0;
    holds.work = this.mobile ? this.beatHoldWeight("work", statePosition) : 0;
    const threadUpdate = this.organism.update(this.frameState);
    const inversion = this.diagnosticToneOverride ?? threadUpdate.inversion;
    if (this.diagnosticToneOverride !== null) this.organism.setForegroundTone(inversion);
    // Intro dolly: organism.update writes camera.position.z every frame, so the
    // pull-in is applied on top of it and fades out as assemble reaches 1.
    this.camera.position.z += (1 - this.introChannels.assemble) * 1.15;
    // Sheet-landing impact: a small camera dip with a spring bounce. organism
    // only rewrites camera.position.z each frame, so y is set absolutely from
    // the impact channel (base 0) rather than accumulated. Desktop only — mobile
    // reframes the deer and reduced motion aborts to the settled frame, matching
    // the storm/pulse gate.
    if (!this.mobile && !this.reducedMotion.matches) {
      this.camera.position.y = -this.introChannels.impact * 0.02;
    }

    const backgroundR = Math.round(inversion * PAGE_PAPER_R);
    const backgroundG = Math.round(inversion * PAGE_PAPER_G);
    const backgroundB = Math.round(inversion * PAGE_PAPER_B);
    const onDark = inversion < 0.5;
    document.documentElement.style.setProperty(
      "--page-bg",
      `rgb(${backgroundR} ${backgroundG} ${backgroundB})`,
    );
    document.documentElement.style.setProperty(
      "--page-fg",
      onDark ? "rgb(255 255 255)" : "rgb(35 35 35)",
    );
    // The split line must land full-bleed when the inversion stage (0.44-0.56
    // in thread-organism) finishes, so the panel never fades over black.
    const heroExit = clamp(statePosition / 0.56);
    document.documentElement.style.setProperty("--hero-exit", heroExit.toFixed(4));
    document.documentElement.style.setProperty(
      "--hero-veil",
      clamp((statePosition - 0.62) / 0.18).toFixed(4),
    );
    // The intro run-through owns these; render() is their single writer so the
    // panel print and the ghost/copy reveal stay in lockstep with the channels.
    document.documentElement.style.setProperty("--hero-print", this.introChannels.print.toFixed(4));
    document.documentElement.style.setProperty("--hero-reveal", this.introChannels.reveal.toFixed(4));
    // Registration frame: the corner crop-marks fade in as the specimen finishes
    // assembling, snap at the pulse, and fade out as the sheet prints over them.
    document.documentElement.style.setProperty("--hero-pulse", this.introChannels.pulse.toFixed(4));
    document.documentElement.style.setProperty(
      "--hero-register",
      clamp(this.introChannels.assemble * (1 - this.introChannels.print)).toFixed(4),
    );
    // Boundary phases: while the page bg is still pure black the paper panel
    // rides ABOVE the canvas with mix-blend-mode: difference, so everything
    // crossing the split renders as ink. Once the organism starts flipping the
    // page tone, difference(paper, paper) would collapse to black — the panel
    // drops back to its opaque under-canvas form and uSplitX takes over the
    // boundary ink; over a still-black page both phases draw the same frame.
    const heroDifference = !this.mobile && statePosition < 0.44 && inversion <= 0.002;
    const heroBlend = heroDifference ? "difference" : "normal";
    if (document.documentElement.dataset.heroBlend !== heroBlend) {
      document.documentElement.dataset.heroBlend = heroBlend;
    }
    this.contourState.tone = inversion;
    this.contourState.energy = this.scrollPrismEnergy;
    this.contourState.direction = this.scrollPrismDirection;
    this.glyphContour.setState(this.contourState);
    if (this.trailMode.kind === "interactive") {
      this.webglCopy?.setPalette(onDark ? 1 : 0);
      this.webglCopy?.setJourneyOpacity(statePosition);
      this.webglCopy?.setGlobalOpacity(this.introChannels.assemble);
      this.webglCopy?.update();
      this.glyphContour.renderMask(this.copyScene, this.camera);
    }

    const deerScatter = clamp(statePosition);
    // Normal phase only: the panel sits under the canvas and glyphs crossing
    // the split line flip to dark ink per fragment. The uniform tracks the
    // panel edge (38vw, printed in and scaled by the exit) in framebuffer
    // pixels; during the difference phase the CSS blend already inverts the
    // glyphs, so the shader must leave them light (uSplitX = 0) or they
    // double-invert to ghosts; once the veil takes over the global inversion is
    // already 1, so dropping to 0 is invisible and later dark sections keep
    // light glyphs. 1.6316 = 100/38 - 1, so at heroExit 1 / print 1 the edge
    // reaches the full viewport width exactly as the panel lands full-bleed.
    const splitX = this.mobile || heroDifference || statePosition >= 0.62
      ? 0
      : 0.38 * this.introChannels.print * (1 + heroExit * 1.6316) * this.canvas.width;
    // The metamorphosis attractor: shed glyphs stream onto the organism's
    // real about-state strands (uMorphTargets, sampled once at startup);
    // uMorphMatrix re-expresses those organism-local points in deer space
    // every frame — updateMatrix here because the renderer only refreshes
    // world matrices after the uniforms are already bound. A survivor
    // fraction of glyphs stays woven into the ribbon past the handoff and
    // fades over the next stretch of scroll (uMorphFade), so the deer's
    // characters visibly become the organism instead of dissolving beside
    // it; the deer root therefore stays visible until they are gone.
    // Reassembly: over the final segment each glyph winds its own exit
    // channels (scatter, survivor fade — saturated to "streamed away" by now)
    // back to the assembled pose, crown first, inside the shader's staggered
    // uReassemble windows — a positional build spread across the whole
    // approach, not a gate that pops the set in at once. Pure functions of
    // endingApproach (endingReassemble / endingPoseSettle), so scrolling up
    // scatters them again along the same path. Mobile waits for the pose lift
    // below before building, so glyphs only ever materialize at the settled
    // stage instead of sliding up with a half-built animal.
    const reassemble = endingReassemble(endingApproach, this.mobile);
    // Mobile ending reframe: the approach lifts the animal from the hero band
    // pose into the footer's clear band (layoutGlyphDeer) on an early-settling
    // curve, so the frame is in place before glyph mass appears and the deer /
    // wolf never forms behind the footer links. Desktop end pose equals the
    // hero pose, so this is a no-op there.
    const poseSettle = endingPoseSettle(endingApproach);
    this.glyphDeer.root.scale.setScalar(
      this.deerScale + (this.deerEndScale - this.deerScale) * poseSettle,
    );
    this.glyphDeer.root.position.y =
      this.deerY + (this.deerEndY - this.deerY) * poseSettle;
    this.organism.root.updateMatrix();
    this.glyphDeer.root.updateMatrix();
    this.morphMatrix
      .copy(this.glyphDeer.root.matrix)
      .invert()
      .multiply(this.organism.root.matrix);
    // Mobile runs the glyph-stream morph too (2026-07-17: the deer must
    // visibly become the element on the held about stage) — except the
    // ending, whose mobile rewind-rain reassembly is tuned around the plain
    // fall; the flip there is invisible because morphFade saturates to 1
    // long before the last segment. Reduced motion never morphs.
    const morphOn = this.reducedMotion.matches
      || (this.mobile && (endingApproach > 0 || endingSnapshot.progress > 0))
      ? 0
      : 1;
    const morphFade = clamp((statePosition - 1.02) / 0.3);
    this.glyphDeer.root.visible = this.caseView.kind !== "case"
      && (deerScatter < 0.98 || (morphOn === 1 && morphFade < 1)
        || endingApproach > 0 || endingSnapshot.progress > 0);
    this.deerState.time = this.motionTime;
    this.deerState.intro = this.introChannels.assemble;
    this.deerState.storm = this.introChannels.storm;
    // Storm is the opening act on both profiles; only reduced motion falls back
    // to the legacy per-glyph fly-in (stormOn 0). Pulse fringe stays gated on
    // uPrism which is already 0 in that mode.
    this.deerState.stormOn = this.reducedMotion.matches ? 0 : 1;
    this.deerState.pulse = this.introChannels.pulse;
    this.deerState.scatter = deerScatter;
    this.deerState.morph = smooth((deerScatter - 0.34) / 0.46);
    this.deerState.morphOn = morphOn;
    this.deerState.morphFade = morphFade;
    this.deerState.reassemble = reassemble;
    // Over the ending the deer's ink snaps with the theme flip instead of
    // lerping through it: mix(light, dark, 0.5) equals the mid-flip page gray,
    // so a smooth ramp made the half-built deer vanish into the background for
    // the width of the flip. Elsewhere the smooth inversion stands.
    this.deerState.paper = endingApproach > 0 ? (inversion >= 0.5 ? 1 : 0) : inversion;
    this.deerState.prism = this.trailMode.kind === "interactive" ? 1 : 0;
    this.deerState.splitX = splitX;
    // The timed ending starts only after the deer has landed at the document
    // bottom. setWolfMorph remains a safe no-op until the wolf GLB loads.
    this.glyphDeer.setWolfMorph(endingSnapshot.progress);
    this.glyphDeer.update(this.deerState);

    // The hero's air thins out as the metamorphosis takes the stage and is
    // fully gone before the paper transition probes the canvas (~0.55).
    const ambientFade = 1 - smooth((statePosition - 0.2) / 0.3);
    this.ambientField.root.visible = this.caseView.kind !== "case" && ambientFade > 0.001;
    this.ambientState.time = this.motionTime;
    this.ambientState.intro = Math.max(this.introChannels.storm * 0.8, this.introChannels.assemble);
    this.ambientState.fade = ambientFade;
    // The dust swell is part of the desktop press run only, gated like the storm
    // so mobile and reduced motion keep the plain field.
    this.ambientState.land = this.mobile || this.reducedMotion.matches ? 0 : this.introChannels.impact;
    this.ambientState.paper = inversion;
    this.ambientState.splitX = splitX;
    this.ambientField.update(this.ambientState);

    this.pixelTrail.setTone(inversion);
    this.pixelTrail.render(delta);

    const pointerMoving = this.pointer.distanceToSquared(this.pointerTarget) > 0.000_001;
    const needsImmediateFrame = pointerMoving
      || this.introTimeline?.isActive() === true
      || endingSnapshot.needsFrame
      || this.pixelTrail.hasEnergy()
      || this.scrollPrismEnergy > 0.004
      || this.scrollPosition !== this.scrollTarget
      || this.copySettling
      || isEngineAnimating();
    if (!this.reducedMotion.matches && needsImmediateFrame) {
      this.requestRender();
    } else if (threadUpdate.animate) {
      this.scheduleAmbientRender();
    }
  };

  private caseProjectIndex(value: number): number {
    if (Number.isInteger(value) && value >= 0 && value < PROJECTS.length) return value;
    throw new RangeError(`Unsupported project index: ${value}`);
  }

  private async prepareWebGLCopy(): Promise<void> {
    const elements = Array.from(document.querySelectorAll<HTMLElement>(WEBGL_COPY_SELECTOR));
    for (const element of elements) element.dataset.webglCopy = "";
    this.webglCopy = await WebGLCopy.create({
      scene: this.copyScene,
      camera: this.camera,
      elements,
    });
    document.documentElement.dataset.webglCopyReady = "true";
  }

  private syncTrailMode(): void {
    const mode = resolveTrailMode({
      viewportWidth: window.innerWidth,
      canHover: this.hoverPointer.matches,
      hasFinePointer: this.finePointer.matches,
      reducedMotion: this.reducedMotion.matches,
      caseOpen: this.caseView.kind === "case",
    });
    this.trailMode = mode;
    this.glyphContour.setMode(mode);
    this.pixelTrail.setMode(mode);
    document.documentElement.dataset.trailMode = mode.kind;
    if (mode.kind === "direct") {
      this.pointer.set(0, 0);
      this.pointerTarget.set(0, 0);
    }
  }

  private installDiagnostics(): void {
    if (!glyphContourDiagnosticsRequested()) return;
    window.__portfolioDiagnostics = {
      freezeMotion: (value) => {
        this.diagnosticsFrozen = value;
        if (value) {
          this.settleIntro();
          this.pointer.set(0, 0);
          this.pointerTarget.set(0, 0);
          const maximum = Math.max(
            1,
            document.documentElement.scrollHeight - window.innerHeight,
          );
          this.scrollTarget = clamp(window.scrollY, 0, maximum);
          this.scrollPosition = this.scrollTarget;
          this.previousScrollPosition = this.scrollTarget;
          this.scrollPrismEnergy = 0;
        }
        this.requestRender();
      },
      setThemePreview: (tone) => {
        this.diagnosticToneOverride = tone === null ? null : tone === "dark" ? 0 : 1;
        this.requestRender();
      },
      setGlyphContourDebugMode: (mode) => {
        this.glyphContour.setDebugMode(mode);
        this.requestRender();
      },
      getGlyphContourDiagnostics: () => this.glyphContour.getDiagnostics(),
      readGlyphMaskDiagnostics: () => this.glyphContour.readMaskDiagnostics(),
      getPixelTrailDiagnostics: () => this.pixelTrail.getDiagnostics(),
      getRendererTextureCount: () => this.renderer.info.memory.textures,
      probeGlyphRendererStateRestoration: () => this.probeGlyphRendererStateRestoration(),
      requestFrame: () => this.requestRender(),
      // The touch scroll follower's observable pair: specs assert the
      // consumed position trails the raw target smoothly instead of stepping.
      readScrollSmoothing: () => ({
        target: this.scrollTarget,
        position: this.scrollPosition,
      }),
      readOrganismPose: () => ({
        statePosition: this.frameState.statePosition,
        x: this.organism.root.position.x,
        y: this.organism.root.position.y,
        scale: this.organism.root.scale.x,
        cameraZ: this.camera.position.z,
        cameraFov: this.camera.fov,
      }),
    };
  }

  private uninstallDiagnostics(): void {
    if (!glyphContourDiagnosticsRequested()) return;
    delete window.__portfolioDiagnostics;
  }

  private probeGlyphRendererStateRestoration(): boolean {
    const originalTarget = this.renderer.getRenderTarget();
    const originalAutoClear = this.renderer.autoClear;
    const originalClearColor = this.renderer.getClearColor(new Color());
    const originalClearAlpha = this.renderer.getClearAlpha();
    const originalViewport = this.renderer.getViewport(new Vector4());
    const originalScissor = this.renderer.getScissor(new Vector4());
    const originalScissorTest = this.renderer.getScissorTest();
    const expectedClearColor = new Color(0x123456);
    const expectedViewport = new Vector4(3, 5, 101, 103);
    const expectedScissor = new Vector4(7, 11, 83, 89);

    try {
      this.renderer.setRenderTarget(null);
      this.renderer.autoClear = false;
      this.renderer.setClearColor(expectedClearColor, 0.37);
      this.renderer.setViewport(expectedViewport);
      this.renderer.setScissor(expectedScissor);
      this.renderer.setScissorTest(true);
      this.glyphContour.renderMask(this.copyScene, this.camera);

      return this.renderer.getRenderTarget() === null
        && this.renderer.autoClear === false
        && this.renderer.getClearColor(new Color()).equals(expectedClearColor)
        && this.renderer.getClearAlpha() === 0.37
        && this.renderer.getViewport(new Vector4()).equals(expectedViewport)
        && this.renderer.getScissor(new Vector4()).equals(expectedScissor)
        && this.renderer.getScissorTest();
    } finally {
      this.renderer.setRenderTarget(originalTarget);
      this.renderer.setClearColor(originalClearColor, originalClearAlpha);
      this.renderer.setViewport(originalViewport);
      this.renderer.setScissor(originalScissor);
      this.renderer.setScissorTest(originalScissorTest);
      this.renderer.autoClear = originalAutoClear;
    }
  }

}

export type WebGLExperience = {
  setCaseMotion(
    projectIndex: number,
    progress: number,
    bodyScroll: number,
    handoffTo?: number,
    handoffProgress?: number,
  ): void;
  dispose(): void;
};

export async function startWebGLExperience(): Promise<WebGLExperience> {
  let experience: Experience | null = null;
  let instrument: MaterialInstrument | null = null;
  try {
    await document.fonts.ready;
    experience = await Experience.start();
    instrument = new MaterialInstrument({
      onChange: (mode) => experience?.setMaterialPreview(mode),
    });
    instrument.start();
    return {
      setCaseMotion(projectIndex, progress, bodyScroll, handoffTo, handoffProgress) {
        experience?.setCaseMotion(projectIndex, progress, bodyScroll, handoffTo, handoffProgress);
      },
      dispose() {
        instrument?.dispose();
        experience?.dispose();
        instrument = null;
        experience = null;
      },
    };
  } catch (error: unknown) {
    instrument?.dispose();
    experience?.dispose();
    throw error;
  }
}
