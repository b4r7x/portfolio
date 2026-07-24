import type { PerspectiveCamera, WebGLRenderer } from "three";
import type { GlyphBlockDeer, GlyphBlockDeerState } from "../ending/glyph-deer";
import type { JourneyControllerHandle } from "../journey/controller";
import type { WebGLCopy } from "../journey/webgl-copy";
import type { ThreadOrganism } from "../thread/organism";
import type { GlyphContourPass } from "../trail/contour-pass";
import type { PixelTrailPass } from "../trail/pixel-pass";
import { measureGlyphDeerLayout } from "./layout";

type ExperienceViewportOptions = {
  readonly renderer: WebGLRenderer;
  readonly camera: PerspectiveCamera;
  readonly organism: ThreadOrganism;
  readonly glyphDeer: GlyphBlockDeer;
  readonly deerState: GlyphBlockDeerState;
  readonly glyphContour: GlyphContourPass;
  readonly pixelTrail: PixelTrailPass;
  readonly journeyController: JourneyControllerHandle;
  readonly footer: HTMLElement | null;
  readonly readWebGLCopy: () => WebGLCopy | null;
  readonly syncTrailMode: () => void;
  readonly requestFrame: () => void;
};

export class ExperienceViewport {
  mobile = false;
  deerScale = 3.85;
  deerX = 2.24;
  deerY = 0.05;
  deerEndScale = 3.85;
  deerEndY = 0.05;

  constructor(private readonly options: ExperienceViewportOptions) {}

  readonly resize = (): void => {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    this.mobile = width < 832;
    this.options.syncTrailMode();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, this.mobile ? 2 : 1.35);
    this.options.renderer.setPixelRatio(pixelRatio);
    this.options.renderer.setSize(width, height, false);
    this.options.camera.aspect = width / height;
    this.options.camera.fov = this.mobile ? 33 : 28;
    this.options.camera.updateProjectionMatrix();
    this.options.organism.resize(pixelRatio, this.mobile);
    this.options.glyphContour.resize(width, height, pixelRatio);
    this.options.pixelTrail.resize(width, height, pixelRatio);
    this.options.readWebGLCopy()?.resize();
    this.layoutGlyphDeer();
    this.measureJourney();
    this.options.requestFrame();
  };

  readonly measureJourney = (): void => {
    this.options.journeyController.measure({
      scrollY: window.scrollY,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      maximumScroll: Math.max(1, document.documentElement.scrollHeight - window.innerHeight),
      mobile: this.mobile,
    });
  };

  private layoutGlyphDeer(): void {
    const layout = measureGlyphDeerLayout(this.options.camera, this.mobile, this.options.footer);
    this.deerScale = layout.deerScale;
    this.deerX = layout.deerX;
    this.deerY = layout.deerY;
    this.deerEndScale = layout.deerEndScale;
    this.deerEndY = layout.deerEndY;
    this.options.glyphDeer.root.scale.setScalar(this.deerScale);
    this.options.glyphDeer.root.position.set(this.deerX, this.deerY, 0);
    this.options.deerState.edgeRadius.set(layout.edgeRadiusX, layout.edgeRadiusY);
    window.dispatchEvent(new CustomEvent("b4r7x:ending-band-measure", {
      detail: layout.endingBand,
    }));
  }
}
