import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { gsap } from "gsap";
import type { Group } from "three";
import type { TrailMode } from "./trail/mode";
import { createEndingController, type EndingControllerHandle } from "./ending/controller";
import type { MaterialPreviewMode } from "../shared/material-preview";
import type { CaseMotion } from "../shared/case-motion";
import { PROJECTS, type ProjectSlug } from "../shared/projects";
import { deepLinkedProject } from "../shared/case-route";
import { damp } from "./scalar-math";
import { isEngineAnimating } from "../shared/page-scroll";
import { resolveEndingChoreography } from "./experience/ending-choreography";
import { applyFramePublication } from "./experience/frame-publication";
import { applyTrailFrame, synchronizeTrailMode } from "./experience/trail-state";
import { ExperienceDiagnostics } from "./experience/diagnostics";
import { ExperienceEvents } from "./experience/events";
import { ExperienceScrollState } from "./experience/scroll-state";
import { ExperienceViewport } from "./experience/viewport";
import { ExperienceRenderContext } from "./experience/render-context";
import { normalizeCaseMotion } from "./experience/case-motion";
import { ExperienceIntro } from "./experience/intro-runtime";
import { completeExperienceDisposal } from "./experience/disposal-plan";
import { ConstructionScope } from "./construction";
import { getExperienceElement, getExperienceStartSignal, getJourneyNodes, glyphContourDiagnosticsRequested } from "./experience/startup";
import { WebGLCopyPreparation } from "./experience/webgl-copy-preparation";
export { setExperienceStartSignal } from "./experience/startup";

// Acquire the deer geometry through an abort-aware fetch so a cancelled start
// rejects immediately and cancels the request, instead of blocking its
// replacement until a stalled loader settles.
async function loadDeerScene(signal: AbortSignal): Promise<Group> {
  const url = `${import.meta.env.BASE_URL}3d/deer-particles.glb`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Deer asset request failed: ${response.status}`);
  const data = await response.arrayBuffer();
  signal.throwIfAborted();
  const gltf = await new GLTFLoader().parseAsync(data, url.slice(0, url.lastIndexOf("/") + 1));
  return gltf.scene;
}

export class Experience {
  private readonly canvas = getExperienceElement("experience-canvas", HTMLCanvasElement);
  private readonly loader = getExperienceElement("loader", HTMLElement);
  private readonly reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly finePointer = window.matchMedia("(pointer: fine)");
  private readonly hoverPointer = window.matchMedia("(hover: hover)");
  private readonly intro: ExperienceIntro;
  private readonly context: ExperienceRenderContext;
  private readonly viewport: ExperienceViewport;
  private readonly events: ExperienceEvents;
  private readonly diagnostics: ExperienceDiagnostics;
  private readonly scroll = new ExperienceScrollState();
  private motionTime = 0;
  private readonly webglCopy: WebGLCopyPreparation;
  private lastTimestamp = performance.now();
  private frameRequest: number | null = null;
  private ambientTimer: number | null = null;
  private active = false;
  private readonly footer = document.querySelector<HTMLElement>(".site-footer");
  private readonly endingController: EndingControllerHandle;
  private disposed = false;
  private readonly startupProject = deepLinkedProject();
  // A deep link boots the scene under an already-open case, but the real case
  // motion only arrives after `start()` resolves — until then the machine
  // assembled into the INDEX state: journey pose, ink-on-paper foreground, an
  // unreadable black-on-black intro over the dark case page. Seed the docked
  // case state from the URL so the assembly is the case entrance itself.
  private caseView: CaseMotion = Experience.initialCaseMotion(this.startupProject);
  private static initialCaseMotion(project: ProjectSlug | null): CaseMotion {
    if (project === null) return { kind: "index" };
    const projectIndex = PROJECTS.findIndex((candidate) => candidate.slug === project);
    return { kind: "case", projectIndex, progress: 1, bodyScroll: 0, handoff: null };
  }
  private trailMode: TrailMode = { kind: "direct" };
  // A direct case URL opens its case before the scene finishes starting, but the
  // real case motion only arrives after `start()` resolves. Until that handoff,
  // this gates the trail to direct so the deep link never warms an interactive
  // mask it is about to release. Cleared on the first `setCaseMotion`.
  private caseRouteAtStartup = document.documentElement.dataset.caseOpen === "true"
    || this.startupProject !== null;
  private fallback = false;
  private loaderTween: gsap.core.Tween | null = null;
  private constructor(private readonly journeyNodes: readonly HTMLElement[], deerSource: Group) {
    const scope = new ConstructionScope();
    try {
      this.endingController = scope.acquire(() => createEndingController({
        documentRoot: document.documentElement,
        footer: this.footer,
        eventTarget: window,
      }), (owned) => owned.dispose());
      this.intro = scope.acquire(() => new ExperienceIntro(
        this.reducedMotion,
        () => ({
          mobile: this.viewport.mobile,
          scrollY: window.scrollY,
          viewportHeight: window.innerHeight,
          caseOpen: document.documentElement.dataset.caseOpen === "true"
            || deepLinkedProject() !== null,
          domAlreadySettled: document.documentElement.dataset.introState === "settled",
        }),
        () => this.requestRender(),
      ), (owned) => owned.controller.dispose());
      this.context = scope.acquire(() => new ExperienceRenderContext(
        this.canvas,
        journeyNodes,
        deerSource,
        this.caseView,
        () => this.requestRender(),
      ), (owned) => owned.dispose());
      scope.defer(() => this.context.journeyController.dispose());
      this.webglCopy = new WebGLCopyPreparation({
        owner: this,
        scene: this.context.copyScene,
        camera: this.context.camera,
        renderer: this.context.renderer,
        requestRender: () => this.requestRender(),
      });
      this.viewport = new ExperienceViewport({
        renderer: this.context.renderer,
        camera: this.context.camera,
        organism: this.context.organism,
        glyphDeer: this.context.glyphDeer,
        deerState: this.context.deerState,
        glyphContour: this.context.glyphContour,
        pixelTrail: this.context.pixelTrail,
        journeyController: this.context.journeyController,
        footer: this.footer,
        readWebGLCopy: () => this.webglCopy.value,
        syncTrailMode: () => this.syncTrailMode(),
        requestFrame: () => this.requestRender(),
      });
      this.diagnostics = new ExperienceDiagnostics({
        renderer: this.context.renderer,
        glyphContour: this.context.glyphContour,
        pixelTrail: this.context.pixelTrail,
        copyScene: this.context.copyScene,
        camera: this.context.camera,
        organism: this.context.organism,
        freezeAtViewport: () => this.scroll.freezeAtViewport(),
        stopIntro: () => this.intro.controller.dispose(),
        resetPointer: () => {
          this.context.pointer.set(0, 0);
          this.context.pointerTarget.set(0, 0);
        },
        requestFrame: () => this.requestRender(),
        readScroll: () => ({
          target: this.scroll.target,
          position: this.scroll.position,
        }),
        readStatePosition: () => this.context.frameState.statePosition,
      });
      this.events = scope.acquire(() => {
        const events = new ExperienceEvents({
          canvas: this.canvas,
          reducedMotion: this.reducedMotion,
          finePointer: this.finePointer,
          hoverPointer: this.hoverPointer,
          introController: this.intro.controller,
          endingController: this.endingController,
          pointer: this.context.pointer,
          pointerTarget: this.context.pointerTarget,
          pixelTrail: this.context.pixelTrail,
          readTrailMode: () => this.trailMode,
          setScrollTarget: () => this.scroll.readTarget(),
          resize: this.viewport.resize,
          measureJourney: this.viewport.measureJourney,
          syncTrailMode: () => this.syncTrailMode(),
          requestFrame: () => this.requestRender(),
          loseContext: this.handleContextLost,
        });
        events.bind();
        return events;
      }, (owned) => owned.dispose());
      this.viewport.resize();
      this.scroll.readTarget();
      this.scroll.settleAtTarget();
      scope.release();
    } catch (error: unknown) {
      scope.rollback();
      throw error;
    }
  }
  static async start(): Promise<Experience> {
    const signal = getExperienceStartSignal();
    const journeyNodes = getJourneyNodes();
    const scope = new ConstructionScope();
    try {
      const deerScene = await loadDeerScene(signal);
      signal.throwIfAborted();
      const experience = new Experience(journeyNodes, deerScene);
      scope.defer(() => experience.dispose());
      experience.context.glyphContour.warmup(experience.context.copyScene, experience.context.camera);
      experience.context.organism.warmup(() => {
        experience.context.renderer.render(
          experience.context.geometryScene,
          experience.context.camera,
        );
        experience.context.pixelTrail.warmup();
      });
      signal.throwIfAborted();
      experience.intro.controller.start();
      signal.throwIfAborted();
      experience.active = true;
      experience.lastTimestamp = performance.now();
      experience.requestRender();
      signal.throwIfAborted();
      experience.diagnostics.install(glyphContourDiagnosticsRequested());
      signal.throwIfAborted();
      document.documentElement.dataset.experienceReady = "true";
      scope.defer(() => { delete document.documentElement.dataset.experienceReady; });
      window.dispatchEvent(new Event("resize"));
      signal.throwIfAborted();
      experience.loaderTween = gsap.to(experience.loader, {
        autoAlpha: 0,
        // Under a deep-linked case the assembly IS the entrance — the long
        // loader fade sat over it and read as a dead black screen.
        duration: experience.reducedMotion.matches
          ? 0.01
          : experience.caseRouteAtStartup ? 0.3 : 0.8,
        ease: "power2.out",
        onComplete: () => { experience.loaderTween = null; },
      });
      experience.webglCopy.start();
      scope.release();
      return experience;
    } catch (error: unknown) {
      scope.rollback();
      throw error;
    }
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const loaderTween = this.loaderTween;
    this.loaderTween = null;
    this.active = false;
    const frameRequest = this.frameRequest;
    this.frameRequest = null;
    const ambientTimer = this.ambientTimer;
    this.ambientTimer = null;
    completeExperienceDisposal({
      loaderTween,
      frameRequest,
      ambientTimer,
      endingController: this.endingController,
      events: this.events,
      diagnostics: this.diagnostics,
      introController: this.intro.controller,
      journeyController: this.context.journeyController,
      disposeWebGLCopy: () => this.webglCopy.dispose(),
      restoreWebGLCopyMarkers: () => this.webglCopy.restoreMarkers(),
      clearWebGLCopyReady: () => this.webglCopy.clearReady(),
      context: this.context,
    });
  }
  setCaseMotion(motion: CaseMotion): void {
    this.caseRouteAtStartup = false;
    this.caseView = normalizeCaseMotion(motion);
    this.syncTrailMode();
    this.requestRender();
  }
  ownsIntroScrollLock(): boolean {
    return this.intro.controller.ownsScrollLock();
  }
  setMaterialPreview(mode: MaterialPreviewMode | null): void {
    this.context.organism.setMaterialPreview(mode);
    this.requestRender();
  }
  private readonly handleContextLost = (): void => {
    if (this.fallback) return;
    this.fallback = true;
    this.active = false;
    if (this.frameRequest !== null) cancelAnimationFrame(this.frameRequest);
    this.frameRequest = null;
    if (this.ambientTimer !== null) {
      window.clearTimeout(this.ambientTimer);
      this.ambientTimer = null;
    }
    document.documentElement.dataset.experienceReady = "fallback";
    document.documentElement.style.setProperty("--page-bg", "#000");
    document.documentElement.style.setProperty("--page-fg", "#fff");
    this.intro.controller.dispose();
    this.context.journeyController.reset();
    this.diagnostics.dispose();
    // The fallback is terminal: silence the event owner and drop the trail to a
    // published direct state with cleared pointers, so no later visibility or
    // pointer-capability change can revive interactive GPU work on the dead
    // renderer.
    this.events.dispose();
    this.trailMode = { kind: "direct" };
    this.context.glyphContour.setMode({ kind: "direct" });
    this.context.pixelTrail.setMode({ kind: "direct" });
    this.context.pointer.set(0, 0);
    this.context.pointerTarget.set(0, 0);
    document.documentElement.dataset.trailMode = "direct";
    this.webglCopy.dispose();
    this.webglCopy.restoreMarkers();
    this.webglCopy.clearReady();
    // Clear the app-chrome material override so a preview locked before the loss
    // stops overriding the scroll-owned journey mode for the rest of the session.
    window.dispatchEvent(new CustomEvent("b4r7x:material-preview", { detail: null }));
    this.canvas.hidden = true;
    window.dispatchEvent(new Event("b4r7x:webgl-fallback"));
  };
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
    const smoothTouch = this.viewport.mobile
      && !this.reducedMotion.matches
      && !this.diagnostics.frozen;
    this.scroll.advance(delta, smoothTouch);
    const { pointer, pointerTarget } = this.context;
    pointer.x = damp(pointer.x, pointerTarget.x, 7, delta);
    pointer.y = damp(pointer.y, pointerTarget.y, 7, delta);
    const journeyFrame = this.context.journeyController.update({
      scrollPosition: this.scroll.position,
      copyScrollPosition: this.scroll.target,
      nowMs: timestamp,
      introReveal: this.intro.channels.reveal,
      mobile: this.viewport.mobile,
      reducedMotion: this.reducedMotion.matches,
    });
    const statePosition = journeyFrame.statePosition;
    const caseDocked = this.caseView.kind === "case";
    resolveEndingChoreography(
      this.endingController,
      this.context.glyphDeer,
      this.context.organism,
      timestamp,
      statePosition,
      this.journeyNodes.length - 2,
      this.scroll.isAtDocumentEnd(),
      {
        enabled: !this.reducedMotion.matches && !this.diagnostics.frozen && !caseDocked,
        caseDocked,
        mobile: this.viewport.mobile,
      },
      this.context.endingChoreography,
    );
    const motionEnabled = !this.reducedMotion.matches
      && !this.diagnostics.frozen
      && !document.hidden
      && document.documentElement.dataset.indexOpen !== "true";
    if (motionEnabled) {
      this.motionTime += delta
        * (this.viewport.mobile && this.caseView.kind === "case" ? 0.5 : 1);
    }
    const { frameState } = this.context;
    frameState.statePosition = statePosition;
    frameState.mobile = this.viewport.mobile;
    frameState.time = timestamp / 1_000;
    frameState.motionTime = this.motionTime;
    frameState.motionEnabled = motionEnabled;
    frameState.caseView = this.caseView;
    const holds = frameState.beatHolds;
    holds.about = journeyFrame.beatHolds.about;
    holds.instrument = journeyFrame.beatHolds.instrument;
    holds.work = journeyFrame.beatHolds.work;
    this.context.organism.setIntro(this.intro.channels.assemble);
    const threadUpdate = this.context.organism.update(frameState);
    const inversion = this.diagnostics.toneOverride ?? threadUpdate.inversion;
    if (this.diagnostics.toneOverride !== null) {
      this.context.organism.setForegroundTone(inversion);
    }
    this.context.camera.position.z += (1 - this.intro.channels.assemble) * 1.15;
    if (!this.viewport.mobile && !this.reducedMotion.matches) {
      this.context.camera.position.y = -this.intro.channels.impact * 0.02;
    }
    applyFramePublication(
      document.documentElement,
      statePosition,
      journeyFrame.copyPosition,
      inversion,
      this.viewport.mobile,
      this.intro.channels,
      this.trailMode.kind === "interactive",
      journeyFrame.copySettling,
      this.webglCopy.value,
      this.context.glyphContour,
      this.context.copyScene,
      this.context.camera,
      this.context.framePublication,
    );
    applyTrailFrame(
      statePosition,
      this.motionTime,
      delta,
      inversion,
      this.viewport.mobile,
      this.reducedMotion.matches,
      this.caseView,
      this.trailMode.kind === "interactive",
      this.canvas.width,
      this.intro.channels,
      this.context.endingChoreography,
      this.context.framePublication,
      this.viewport.deerScale,
      this.viewport.deerEndScale,
      this.viewport.deerY,
      this.viewport.deerEndY,
      this.context.organism,
      this.context.glyphDeer,
      this.context.morphMatrix,
      this.context.deerState,
      this.context.ambientField,
      this.context.ambientState,
      this.context.glyphContour,
      this.context.contourState,
      this.scroll.energy,
      this.scroll.direction,
      this.context.pixelTrail,
    );
    const pointerMoving = pointer.distanceToSquared(pointerTarget) > 0.000_001;
    const needsImmediateFrame = pointerMoving
      || this.context.endingChoreography.needsFrame
      || this.context.pixelTrail.hasEnergy()
      || this.scroll.energy > 0.004
      || this.scroll.position !== this.scroll.target
      || journeyFrame.copySettling
      || isEngineAnimating();
    if (!this.reducedMotion.matches && needsImmediateFrame) {
      this.requestRender();
    } else if (threadUpdate.animate) {
      this.scheduleAmbientRender();
    }
  };
  private syncTrailMode(): void {
    if (this.fallback) return;
    const previousKind = this.trailMode.kind;
    this.trailMode = synchronizeTrailMode({
      viewportWidth: window.innerWidth,
      canHover: this.hoverPointer.matches,
      hasFinePointer: this.finePointer.matches,
      reducedMotion: this.reducedMotion.matches,
      interactionBlocked: this.caseView.kind === "case"
        || this.caseRouteAtStartup
        || document.hidden
        || document.documentElement.dataset.indexOpen === "true",
      contourPass: this.context.glyphContour,
      pixelTrail: this.context.pixelTrail,
      pointer: this.context.pointer,
      pointerTarget: this.context.pointerTarget,
    });
    if (this.trailMode.kind === "interactive" && previousKind !== "interactive") {
      // The contour mask target is released while direct, so force the next
      // frame to rebuild the mask rather than reuse a snapshot for a freed
      // target.
      this.context.framePublication.copyState = undefined;
    }
  }
}
