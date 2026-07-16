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
import { createGlyphBlockDeer, type GlyphBlockDeer, type GlyphBlockDeerState } from "./glyph-block-deer";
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
import { resolveJourneyCopyMotion } from "./journey-copy-motion";
import { isEngineAnimating, pauseScrollEngine, resumeScrollEngine } from "./scroll-engine";
import { createVisualStateLayout } from "./visual-state-layout";

const VISUAL_LAYOUT = createVisualStateLayout(PROJECTS.map((project) => project.visual.kind));
const JOURNEY_COUNT = VISUAL_LAYOUT.journeyStateCount;
const WEBGL_COPY_SELECTOR = [
  "[data-journey-copy] > .meta",
  "[data-journey-copy] > h1",
  "[data-journey-copy] > h2:not([data-dom-glyphs])",
  "[data-journey-copy] > p:not(.meta)",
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
  private readonly morphMatrix = new Matrix4();
  private readonly journeyCopies: readonly HTMLElement[];
  // The footer remains a scroll-revealed DOM rail, while the animal ending has
  // its own timed state machine. Scroll gets us to the scene; it does not own
  // the deer -> wolf morph.
  private readonly footer = document.querySelector<HTMLElement>(".site-footer");
  private readonly ending = new EndingStateMachine();
  private endingReportedKind: EndingStateKind | null = null;
  private endingReportedBucket = -1;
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
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    this.organism = new ThreadOrganism(
      this.camera,
      deerSource,
      { deerShell: false },
    );
    this.geometryScene.add(this.organism.root);
    // Journey state 1 (about) is where the hero metamorphosis lands, so the
    // deer flies its glyphs onto that state's real strand centerlines.
    this.glyphDeer = createGlyphBlockDeer(deerSource, this.organism.strandCenters(1));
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
    timeline.to(this.introChannels, { print: 1, duration: 0.9, ease: "power3.inOut" }, 5.06);
    timeline.call(() => { document.documentElement.dataset.introState = "printing"; }, undefined, 5.06);
    // Sheet lands: a short desktop-only camera kick with one small bounce
    // (render applies it, gated off mobile/reduced) and a matching ambient dust
    // swell. Fast punch in, then back.out overshoots past 0 for a spring settle.
    timeline.to(this.introChannels, { impact: 1, duration: 0.05, ease: "power2.in" }, 5.87);
    timeline.to(this.introChannels, { impact: 0, duration: 0.38, ease: "back.out(2)" }, 5.92);
    // Copy registers only once the sheet has crossed the column, so the ghost
    // stage never plays as dark-on-black.
    timeline.to(this.introChannels, { reveal: 1, duration: 0.6, ease: "power2.out" }, 5.65);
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
    const pixelRatio = Math.min(window.devicePixelRatio || 1, this.mobile ? 1 : 1.35);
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
    // Mobile: the deer lives in the black band under the stacked paper copy
    // block (~384px tall), so it sits lower and smaller than the desktop
    // framing to keep head + antlers inside the band.
    this.deerScale = this.mobile ? 2.7 : 5.45;
    this.deerX = this.mobile ? 0 : 1.15 * this.camera.aspect;
    this.deerY = this.mobile ? -1.12 : -0.12;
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
    this.journeyAnchors = this.journeyNodes.map((node, index) => {
      if (index === 0) return 0;
      if (index === this.journeyNodes.length - 1) return maximum;
      const bounds = node.getBoundingClientRect();
      const center = window.scrollY + bounds.top + bounds.height / 2 - window.innerHeight / 2;
      return clamp(center, 0, maximum);
    });
  }

  private updateCopy(position: number): void {
    if (this.reducedMotion.matches) {
      this.resetCopy();
      return;
    }
    this.journeyCopies.forEach((copy, index) => {
      // The final moment (contact) is anchored at max scroll; its copy resolves
      // on a wider window so it reaches full contrast while still framed
      // (see journey-copy-motion.ts).
      const isFinal = index === this.journeyCopies.length - 1;
      const { opacity, offsetY } = resolveJourneyCopyMotion(position, index, isFinal);
      // The hero copy (index 0) also gates on the intro reveal channel so the
      // ink registers only after the sheet has printed across the column. On
      // mobile the entrance is CSS-staged, not reveal-driven, so it stays full.
      const revealed = index === 0 && !this.mobile
        ? opacity * this.introChannels.reveal
        : opacity;
      const hidden = revealed < 0.08;
      copy.style.opacity = revealed.toFixed(3);
      copy.style.transform = `translate3d(0, ${offsetY.toFixed(2)}px, 0)`;
      copy.style.willChange = revealed > 0.002 && revealed < 0.998
        ? "transform, opacity"
        : "auto";
      copy.style.pointerEvents = hidden ? "none" : "";
    });
  }

  private resetCopy(): void {
    this.journeyCopies.forEach((copy) => {
      copy.style.removeProperty("opacity");
      copy.style.removeProperty("transform");
      copy.style.removeProperty("will-change");
      copy.style.removeProperty("pointer-events");
    });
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
    document.documentElement.style.setProperty("--ending-morph", progress);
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
    this.scrollPosition = this.scrollTarget;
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

    // "THE DIFF" ending: across the final journey segment the scattered contact
    // cloud re-converges into the deer. Once the document is actually at its
    // bottom, a separate timed controller owns the deer -> wolf change so the
    // user never has to hunt for another few pixels of scroll.
    const endingApproach = clamp(statePosition - (this.journeyNodes.length - 2));
    const endingEnabled = !this.mobile
      && !this.reducedMotion.matches
      && !this.diagnosticsFrozen
      && this.caseView.kind !== "case";
    const endingAtBottom = this.isAtDocumentEnd();
    const endingSnapshot = this.ending.update(timestamp, endingAtBottom, endingEnabled);
    this.publishEnding(endingSnapshot);
    this.organism.setContactResolve(smooth(endingApproach / 0.85));

    const motionEnabled = !this.mobile
      && !this.reducedMotion.matches
      && !this.diagnosticsFrozen
      && !document.hidden
      && document.documentElement.dataset.indexOpen !== "true";
    // Ambient drift and the deer's flicker/idle-float/survivor-slide ride one
    // gated clock, frozen alongside the organism's motion so freezeMotion
    // probes read bit-identical frames.
    if (motionEnabled) this.motionTime += delta;
    this.frameState.statePosition = statePosition;
    this.frameState.mobile = this.mobile;
    this.frameState.time = timestamp / 1_000;
    this.frameState.motionEnabled = motionEnabled;
    this.frameState.caseView = this.caseView;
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
    this.organism.root.updateMatrix();
    this.glyphDeer.root.updateMatrix();
    this.morphMatrix
      .copy(this.glyphDeer.root.matrix)
      .invert()
      .multiply(this.organism.root.matrix);
    const morphOn = this.mobile || this.reducedMotion.matches ? 0 : 1;
    const morphFade = clamp((statePosition - 1.02) / 0.3);
    // Reassembly: over the final segment the deer's exit channels (scatter,
    // morph, survivor fade — all saturated to "streamed away" by now) are wound
    // back to their assembled-pose values, so the shed glyphs fly back into the
    // silhouette instead of popping. reassemble is a pure function of
    // endingApproach, so scrolling up scatters them again along the same path;
    // reassembleGate multiplies each saturated channel down to 0 as it arrives.
    const reassemble = smooth(endingApproach);
    const reassembleGate = 1 - reassemble;
    this.glyphDeer.root.visible = this.caseView.kind !== "case"
      && (deerScatter < 0.98 || (morphOn === 1 && morphFade < 1)
        || endingApproach > 0 || endingSnapshot.progress > 0);
    this.deerState.time = this.motionTime;
    this.deerState.intro = this.introChannels.assemble;
    this.deerState.storm = this.introChannels.storm;
    // Storm is a desktop-only opening act; mobile and reduced motion fall back
    // to the legacy per-glyph fly-in (stormOn 0), pulse fringe stays gated on
    // uPrism which is already 0 in those modes.
    this.deerState.stormOn = this.mobile || this.reducedMotion.matches ? 0 : 1;
    this.deerState.pulse = this.introChannels.pulse;
    this.deerState.scatter = deerScatter * reassembleGate;
    this.deerState.morph = smooth((deerScatter - 0.34) / 0.46) * reassembleGate;
    this.deerState.morphOn = morphOn;
    this.deerState.morphFade = morphFade * reassembleGate;
    this.deerState.paper = inversion;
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
