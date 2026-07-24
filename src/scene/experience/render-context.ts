import {
  Matrix4,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
  type Group,
} from "three";
import { PROJECTS } from "../../shared/projects";
import type { CaseMotion } from "../../shared/case-motion";
import { createHeroAmbientField, type HeroAmbientFieldState } from "../ambient-field";
import { createGlyphBlockDeer, type GlyphBlockDeerState } from "../ending/glyph-deer";
import { createJourneyController } from "../journey/controller";
import { ThreadOrganism } from "../thread/organism";
import { createVisualStateLayout } from "../thread/layout";
import { GlyphContourPass } from "../trail/contour-pass";
import { PixelTrailPass } from "../trail/pixel-pass";
import type { EndingChoreography } from "./ending-choreography";
import type { FramePublication } from "./frame-publication";
import { completeCleanup, constructWithRollback } from "../construction";

export const VISUAL_LAYOUT = createVisualStateLayout(PROJECTS.map((project) => project.visual.kind));

function createRenderResources(
  canvas: HTMLCanvasElement,
  journeyNodes: readonly HTMLElement[],
  deerSource: Group,
  initialCaseView: CaseMotion,
  requestFrame: () => void,
) {
  return constructWithRollback((scope) => {
    const geometryScene = new Scene();
    const copyScene = new Scene();
    const camera = new PerspectiveCamera(28, 1, 0.1, 100);
    const pointer = new Vector2();
    const pointerTarget = new Vector2();
    const morphMatrix = new Matrix4();
    const renderer = scope.acquire(() => new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
    }), (owned) => owned.dispose());
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    const journeyController = scope.acquire(
      () => createJourneyController({ nodes: journeyNodes }),
      (owned) => owned.dispose(),
    );
    const organism = scope.acquire(
      () => new ThreadOrganism(camera, deerSource, { deerShell: false }),
      (owned) => owned.dispose(),
    );
    geometryScene.add(organism.root);
    const glyphDeer = scope.acquire(() => createGlyphBlockDeer(
      deerSource,
      organism.strandCenters(1),
      organism.strandCenters(VISUAL_LAYOUT.journeyState(PROJECTS.length - 1)),
      { onWolfAssetStateChange: requestFrame },
    ), (owned) => owned.dispose());
    geometryScene.add(glyphDeer.root);
    const ambientField = scope.acquire(
      () => createHeroAmbientField(camera),
      (owned) => owned.dispose(),
    );
    geometryScene.add(ambientField.root);
    const glyphContour = scope.acquire(
      () => new GlyphContourPass(renderer),
      (owned) => owned.dispose(),
    );
    const pixelTrail = scope.acquire(
      () => new PixelTrailPass(renderer, geometryScene, camera, glyphContour),
      (owned) => owned.dispose(),
    );
    const frameState = {
      statePosition: 0,
      pointer,
      mobile: false,
      time: 0,
      motionTime: 0,
      motionEnabled: false,
      caseView: initialCaseView,
      beatHolds: { about: 0, instrument: 0, work: 0 },
    };
    const deerState: GlyphBlockDeerState = {
      time: 0,
      intro: 0,
      storm: 0,
      stormOn: 0,
      pulse: 0,
      edgeRadius: new Vector2(1.6, 1.2),
      scatter: 0,
      morph: 0,
      morphOn: 0,
      morphMatrix,
      morphFade: 0,
      reassemble: 0,
      paper: 0,
      prism: 0,
      splitX: 0,
    };
    return {
      renderer, geometryScene, copyScene, camera, pointer, pointerTarget, organism,
      glyphDeer, ambientField, glyphContour, pixelTrail, morphMatrix, journeyController,
      frameState, deerState,
    };
  });
}

type RenderResources = ReturnType<typeof createRenderResources>;

export class ExperienceRenderContext {
  readonly renderer: RenderResources["renderer"];
  readonly geometryScene: RenderResources["geometryScene"];
  readonly copyScene: RenderResources["copyScene"];
  readonly camera: RenderResources["camera"];
  readonly pointer: RenderResources["pointer"];
  readonly pointerTarget: RenderResources["pointerTarget"];
  readonly organism: RenderResources["organism"];
  readonly glyphDeer: RenderResources["glyphDeer"];
  readonly ambientField: RenderResources["ambientField"];
  readonly glyphContour: RenderResources["glyphContour"];
  readonly pixelTrail: RenderResources["pixelTrail"];
  readonly morphMatrix: RenderResources["morphMatrix"];
  readonly journeyController: RenderResources["journeyController"];
  readonly frameState: RenderResources["frameState"];
  readonly deerState: RenderResources["deerState"];
  readonly ambientState: HeroAmbientFieldState = {
    time: 0,
    intro: 0,
    fade: 0,
    land: 0,
    paper: 0,
    splitX: 0,
  };
  readonly contourState = { tone: 0, energy: 0, direction: 1 };
  readonly endingChoreography: EndingChoreography = {
    approach: 0,
    progress: 0,
    needsFrame: false,
    reassemble: 0,
    poseSettle: 0,
  };
  readonly framePublication: FramePublication = { heroExit: 0, heroDifference: false };

  constructor(
    canvas: HTMLCanvasElement,
    journeyNodes: readonly HTMLElement[],
    deerSource: Group,
    initialCaseView: CaseMotion,
    requestFrame: () => void,
  ) {
    const resources = createRenderResources(
      canvas,
      journeyNodes,
      deerSource,
      initialCaseView,
      requestFrame,
    );
    this.renderer = resources.renderer;
    this.geometryScene = resources.geometryScene;
    this.copyScene = resources.copyScene;
    this.camera = resources.camera;
    this.pointer = resources.pointer;
    this.pointerTarget = resources.pointerTarget;
    this.organism = resources.organism;
    this.glyphDeer = resources.glyphDeer;
    this.ambientField = resources.ambientField;
    this.glyphContour = resources.glyphContour;
    this.pixelTrail = resources.pixelTrail;
    this.morphMatrix = resources.morphMatrix;
    this.journeyController = resources.journeyController;
    this.frameState = resources.frameState;
    this.deerState = resources.deerState;
  }

  dispose(): void {
    completeCleanup([
      () => this.pixelTrail.dispose(),
      () => this.glyphContour.dispose(),
      () => this.ambientField.dispose(),
      () => this.glyphDeer.dispose(),
      () => this.organism.dispose(),
      () => this.renderer.dispose(),
    ]);
  }
}
