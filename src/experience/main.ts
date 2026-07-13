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
  ThreadOrganism,
  type MaterialPreviewMode,
  type ThreadCaseView,
} from "./thread-organism";
import { clamp, damp, smooth } from "./math";
import { resolveJourneyCopyMotion } from "./journey-copy-motion";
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
  ".contact-links > .text-link",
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
  private readonly intro = { value: 0 };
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
    gsap.killTweensOf(this.intro);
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

  setCaseMotion(projectIndex: number, progress: number): void {
    const checkedIndex = this.caseProjectIndex(projectIndex);
    this.caseView = progress <= 0
      ? { kind: "index" }
      : { kind: "case", projectIndex: checkedIndex, progress: clamp(progress) };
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
    this.intro.value = this.reducedMotion.matches ? 1 : 0;
    this.organism.setIntro(this.intro.value);
    this.webglCopy?.setGlobalOpacity(this.intro.value);
    if (this.reducedMotion.matches) return;
    gsap.to(this.intro, {
      value: 1,
      duration: 2.4,
      ease: "expo.inOut",
      onUpdate: () => {
        this.organism.setIntro(this.intro.value);
        this.webglCopy?.setGlobalOpacity(this.intro.value);
        this.requestRender();
      },
    });
  }

  private readonly handleScroll = (): void => {
    const maximum = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    this.scrollTarget = clamp(window.scrollY, 0, maximum);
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
      gsap.killTweensOf(this.intro);
      this.intro.value = 1;
      this.organism.setIntro(1);
      this.pointer.set(0, 0);
      this.pointerTarget.set(0, 0);
      this.webglCopy?.setGlobalOpacity(1);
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
    this.mobile = width < 700;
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
    // Desktop: the deer owns the right black panel of the 50/50 split hero,
    // centered in the right half (~75% viewport at z = 0). World width scales
    // with aspect, so the offset must too or the deer drifts on wide screens.
    // 1.54 (not 1.4) because the GLB is asymmetric around its origin: the
    // dense head/body mass hangs left of the antler spread, so the bbox
    // center misleads. Measured luminance centroid lands on ~75vw at both
    // 1440x900 and 1720x900 with this k.
    // Mobile: the deer lives in the black band under the stacked paper copy
    // block (~384px tall), so it sits lower and smaller than the desktop
    // right-panel framing to keep head + antlers inside the band.
    this.deerScale = this.mobile ? 2.7 : 3.85;
    this.deerX = this.mobile ? 0 : 1.54 * this.camera.aspect;
    this.deerY = this.mobile ? -1.12 : 0.05;
    this.glyphDeer.root.scale.setScalar(this.deerScale);
    this.glyphDeer.root.position.set(this.deerX, this.deerY, 0);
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
      const hidden = opacity < 0.08;
      copy.style.opacity = opacity.toFixed(3);
      copy.style.transform = `translate3d(0, ${offsetY.toFixed(2)}px, 0)`;
      copy.style.willChange = opacity > 0.002 && opacity < 0.998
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
      this.webglCopy?.setGlobalOpacity(this.intro.value);
      this.webglCopy?.update();
      this.glyphContour.renderMask(this.copyScene, this.camera);
    }

    const deerScatter = clamp(statePosition);
    // Normal phase only: the panel sits under the canvas and glyphs crossing
    // the split line flip to dark ink per fragment. The uniform tracks the
    // panel edge (50vw scaled by the exit) in framebuffer pixels; during the
    // difference phase the CSS blend already inverts the glyphs, so the shader
    // must leave them light (uSplitX = 0) or they double-invert to ghosts;
    // once the veil takes over the global inversion is already 1, so dropping
    // to 0 is invisible and later dark sections keep light glyphs.
    const splitX = this.mobile || heroDifference || statePosition >= 0.62
      ? 0
      : 0.5 * (1 + heroExit) * this.canvas.width;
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
    this.glyphDeer.root.visible = this.caseView.kind !== "case"
      && (deerScatter < 0.98 || (morphOn === 1 && morphFade < 1));
    this.deerState.time = this.motionTime;
    this.deerState.intro = this.intro.value;
    this.deerState.scatter = deerScatter;
    this.deerState.morph = smooth((deerScatter - 0.34) / 0.46);
    this.deerState.morphOn = morphOn;
    this.deerState.morphFade = morphFade;
    this.deerState.paper = inversion;
    this.deerState.prism = this.trailMode.kind === "interactive" ? 1 : 0;
    this.deerState.splitX = splitX;
    this.glyphDeer.update(this.deerState);

    // The hero's air thins out as the metamorphosis takes the stage and is
    // fully gone before the paper transition probes the canvas (~0.55).
    const ambientFade = 1 - smooth((statePosition - 0.2) / 0.3);
    this.ambientField.root.visible = this.caseView.kind !== "case" && ambientFade > 0.001;
    this.ambientState.time = this.motionTime;
    this.ambientState.intro = this.intro.value;
    this.ambientState.fade = ambientFade;
    this.ambientState.paper = inversion;
    this.ambientState.splitX = splitX;
    this.ambientField.update(this.ambientState);

    this.pixelTrail.setTone(inversion);
    this.pixelTrail.render(delta);

    const pointerMoving = this.pointer.distanceToSquared(this.pointerTarget) > 0.000_001;
    const needsImmediateFrame = pointerMoving
      || this.intro.value < 0.999
      || this.pixelTrail.hasEnergy()
      || this.scrollPrismEnergy > 0.004;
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
          gsap.killTweensOf(this.intro);
          this.intro.value = 1;
          this.organism.setIntro(1);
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
  setCaseMotion(projectIndex: number, progress: number): void;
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
      setCaseMotion(projectIndex, progress) {
        experience?.setCaseMotion(projectIndex, progress);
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
