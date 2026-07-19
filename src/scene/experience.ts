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
import { PROJECTS } from "../shared/projects";
import {
  GlyphContourPass,
} from "./trail/contour-pass";
import { createJourneyController, type JourneyControllerHandle } from "./journey/controller";
import { PixelTrailPass } from "./trail/pixel-pass";
import {
  resolveTrailMode,
  type TrailMode,
} from "./trail/mode";
import { WebGLCopy } from "./journey/webgl-copy";
import {
  createGlyphBlockDeer,
  endingPoseSettle,
  endingReassemble,
  type GlyphBlockDeer,
  type GlyphBlockDeerState,
} from "./ending/glyph-deer";
import { createHeroAmbientField, type HeroAmbientField, type HeroAmbientFieldState } from "./ambient-field";
import { createEndingController } from "./ending/controller";
import { installSceneDiagnostics } from "./diagnostics";
import { createIntroController, type IntroChannels } from "./intro";
import {
  ThreadOrganism,
} from "./thread/organism";
import type { MaterialPreviewMode } from "./material-preview";
import type { CaseMotion } from "../shared/case-motion";
import type { PortfolioDiagnostics } from "../shared/portfolio-diagnostics";
import { clamp, damp, smooth } from "./scalar-math";
import {
  acquireScrollLock,
  isEngineAnimating,
  type PageScrollLock,
} from "../shared/page-scroll";
import { createVisualStateLayout } from "./thread/layout";

const VISUAL_LAYOUT = createVisualStateLayout(PROJECTS.map((project) => project.visual.kind));
const JOURNEY_COUNT = VISUAL_LAYOUT.journeyStateCount;
const WEBGL_COPY_MARKER_OWNER = Symbol.for("b4r7x.webgl-copy-marker-owner");
let experienceStartSignal: AbortSignal | null = null;

export function setExperienceStartSignal(signal: AbortSignal): () => void {
  experienceStartSignal = signal;
  return () => {
    if (experienceStartSignal === signal) experienceStartSignal = null;
  };
}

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

function glyphContourDiagnosticsRequested(): boolean {
  return new URLSearchParams(window.location.search).get("diagnostics") === "glyph-contour";
}

function getElement<T extends HTMLElement>(id: string, type: abstract new (...args: never[]) => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`Missing element: #${id}`);
  return element;
}

function getJourneyNodes(): readonly HTMLElement[] {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-journey]"));
  if (nodes.length !== JOURNEY_COUNT) {
    throw new Error(`Expected ${JOURNEY_COUNT} journey moments, received ${nodes.length}.`);
  }
  return nodes;
}

export class Experience {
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
  private readonly introChannels: IntroChannels = {
    storm: 0,
    assemble: 0,
    pulse: 0,
    print: 0,
    reveal: 0,
    impact: 0,
  };
  private introScrollLock: PageScrollLock | null = null;
  private readonly introController = createIntroController({
    root: document.documentElement,
    inputTarget: window,
    reducedMotion: this.reducedMotion,
    channels: this.introChannels,
    readStartContext: () => ({
      mobile: this.mobile,
      scrollY: window.scrollY,
      viewportHeight: window.innerHeight,
      caseOpen: document.documentElement.dataset.caseOpen === "true"
        || new URLSearchParams(window.location.search).get("project") !== null,
      domAlreadySettled: document.documentElement.dataset.introState === "settled",
    }),
    pausePageScroll: () => {
      this.introScrollLock ??= acquireScrollLock();
    },
    resumePageScroll: () => {
      this.introScrollLock?.release();
      this.introScrollLock = null;
    },
    requestFrame: () => this.requestRender(),
  });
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
  private readonly journeyController: JourneyControllerHandle;
  // The footer remains a scroll-revealed DOM rail, while the animal ending has
  // its own timed state machine. Scroll gets us to the scene; it does not own
  // the deer -> wolf morph.
  private readonly footer = document.querySelector<HTMLElement>(".site-footer");
  private readonly endingController = createEndingController({
    documentRoot: document.documentElement,
    footer: this.footer,
    eventTarget: window,
  });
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
  private uninstallSceneDiagnostics: (() => void) | null = null;
  private readonly webglCopyMarkerBaselines = new Map<HTMLElement, string | null>();
  private diagnosticToneOverride: 0 | 1 | null = null;
  private caseView: CaseMotion = { kind: "index" };
  private trailMode: TrailMode = { kind: "direct" };
  private loaderTween: gsap.core.Tween | null = null;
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
    this.journeyController = createJourneyController({ nodes: journeyNodes });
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
      { onWolfAssetStateChange: () => this.requestRender() },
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
    const signal = experienceStartSignal ?? new AbortController().signal;
    const journeyNodes = getJourneyNodes();
    let experience: Experience | undefined;
    try {
      const deer = await new GLTFLoader().loadAsync(
        `${import.meta.env.BASE_URL}3d/deer-particles.glb`,
      );
      signal.throwIfAborted();
      experience = new Experience(journeyNodes, deer.scene);
      await experience.prepareWebGLCopy();
      signal.throwIfAborted();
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
      signal.throwIfAborted();
      experience.introController.start();
      signal.throwIfAborted();
      experience.activate();
      signal.throwIfAborted();
      experience.installDiagnostics();
      signal.throwIfAborted();
      document.documentElement.dataset.experienceReady = "true";
      // The ready flip activates the pinned work-stage layout; anchors and
      // pin windows measured during construction saw the static fallback
      // boxes. The synthetic resize re-measures every consumer (this
      // experience and site-chrome) — the pageshow pattern in bootstrap.ts.
      window.dispatchEvent(new Event("resize"));
      signal.throwIfAborted();
      startedExperience.loaderTween = gsap.to(startedExperience.loader, {
        autoAlpha: 0,
        duration: startedExperience.reducedMotion.matches ? 0.01 : 0.8,
        ease: "power2.out",
        onComplete: () => { startedExperience.loaderTween = null; },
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
    this.loaderTween?.kill();
    this.loaderTween = null;
    this.endingController.dispose();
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
    this.introController.dispose();
    this.journeyController.dispose();
    this.webglCopy?.dispose();
    this.webglCopy = null;
    this.restoreWebGLCopyMarkers();
    delete document.documentElement.dataset.webglCopyReady;
    this.glyphDeer.dispose();
    this.ambientField.dispose();
    this.organism.dispose();
    this.pixelTrail.dispose();
    this.glyphContour.dispose();
    this.renderer.dispose();
  }

  setCaseMotion(motion: CaseMotion): void {
    this.caseView = motion.kind === "index"
      ? motion
      : {
          kind: "case",
          projectIndex: this.caseProjectIndex(motion.projectIndex),
          progress: clamp(motion.progress),
          bodyScroll: clamp(motion.bodyScroll),
          handoff: motion.handoff === null
            ? null
            : {
                toProjectIndex: this.caseProjectIndex(motion.handoff.toProjectIndex),
                progress: clamp(motion.handoff.progress),
              },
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

  private readonly handleScroll = (): void => {
    const maximum = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    this.scrollTarget = clamp(window.scrollY, 0, maximum);
    if (this.scrollTarget > 8) this.introController.dispose();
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
      this.introController.dispose();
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
    this.introController.dispose();
    this.journeyController.reset();
    this.uninstallDiagnostics();
    this.glyphContour.setMode({ kind: "direct" });
    this.webglCopy?.dispose();
    this.webglCopy = null;
    this.restoreWebGLCopyMarkers();
    delete document.documentElement.dataset.webglCopyReady;
    this.canvas.hidden = true;
    window.dispatchEvent(new Event("b4r7x:webgl-fallback"));
  };

  private readonly handleVisibilityChange = (): void => {
    this.endingController.onVisibilityChange(document.hidden, performance.now());
    this.syncTrailMode();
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
      window.dispatchEvent(new CustomEvent("b4r7x:ending-band-measure", {
        detail: `${Math.round(stageCenter - stagePx / 2)},${Math.round(stageCenter + stagePx / 2)}`,
      }));
    } else {
      this.deerScale = 5.45;
      this.deerX = 1.15 * this.camera.aspect;
      this.deerY = -0.12;
      this.deerEndScale = this.deerScale;
      this.deerEndY = this.deerY;
      window.dispatchEvent(new CustomEvent("b4r7x:ending-band-measure", { detail: null }));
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
    this.journeyController.measure({
      scrollY: window.scrollY,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      maximumScroll: Math.max(1, document.documentElement.scrollHeight - window.innerHeight),
      mobile: this.mobile,
    });
  }

  private isAtDocumentEnd(): boolean {
    const maximum = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    return this.scrollTarget >= maximum - 2;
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
    const journeyFrame = this.journeyController.update({
      scrollPosition: this.scrollPosition,
      introReveal: this.introChannels.reveal,
      mobile: this.mobile,
      reducedMotion: this.reducedMotion.matches,
    });
    const statePosition = journeyFrame.statePosition;

    // "THE DIFF" ending: across the final journey segment the nuke machine's
    // glyphs re-converge into the deer. Once the document is actually at its
    // bottom, a separate timed controller owns the deer -> wolf change so the
    // user never has to hunt for another few pixels of scroll.
    const endingApproach = clamp(statePosition - (this.journeyNodes.length - 2));
    const endingEnabled = !this.reducedMotion.matches
      && !this.diagnosticsFrozen
      && this.caseView.kind !== "case";
    const endingAtBottom = this.isAtDocumentEnd();
    const endingSnapshot = this.endingController.update({
      now: timestamp,
      atDocumentEnd: endingAtBottom,
      enabled: endingEnabled,
      wolfAsset: this.glyphDeer.wolfAssetState,
    });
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
    holds.about = journeyFrame.beatHolds.about;
    holds.instrument = journeyFrame.beatHolds.instrument;
    holds.work = journeyFrame.beatHolds.work;
    this.organism.setIntro(this.introChannels.assemble);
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
      || endingSnapshot.needsFrame
      || this.pixelTrail.hasEnergy()
      || this.scrollPrismEnergy > 0.004
      || this.scrollPosition !== this.scrollTarget
      || journeyFrame.copySettling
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
    for (const element of elements) {
      this.webglCopyMarkerBaselines.set(element, element.getAttribute("data-webgl-copy"));
      Reflect.set(element, WEBGL_COPY_MARKER_OWNER, this);
      element.dataset.webglCopy = "";
    }
    this.webglCopy = await WebGLCopy.create({
      scene: this.copyScene,
      camera: this.camera,
      elements,
    });
    document.documentElement.dataset.webglCopyReady = "true";
  }

  private restoreWebGLCopyMarkers(): void {
    for (const [element, baseline] of this.webglCopyMarkerBaselines) {
      if (Reflect.get(element, WEBGL_COPY_MARKER_OWNER) !== this) continue;
      Reflect.deleteProperty(element, WEBGL_COPY_MARKER_OWNER);
      if (baseline === null) element.removeAttribute("data-webgl-copy");
      else element.setAttribute("data-webgl-copy", baseline);
    }
    this.webglCopyMarkerBaselines.clear();
  }

  private syncTrailMode(): void {
    const mode = resolveTrailMode({
      viewportWidth: window.innerWidth,
      canHover: this.hoverPointer.matches,
      hasFinePointer: this.finePointer.matches,
      reducedMotion: this.reducedMotion.matches,
      caseOpen: this.caseView.kind === "case" || document.hidden,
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
    const diagnostics: PortfolioDiagnostics = {
      freezeMotion: (value) => {
        this.diagnosticsFrozen = value;
        if (value) {
          this.introController.dispose();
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
    this.uninstallSceneDiagnostics = installSceneDiagnostics({
      target: window,
      enabled: glyphContourDiagnosticsRequested(),
      diagnostics,
    });
  }

  private uninstallDiagnostics(): void {
    this.uninstallSceneDiagnostics?.();
    this.uninstallSceneDiagnostics = null;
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
