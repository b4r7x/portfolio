import type { Matrix4, Vector2 } from "three";
import type { CaseMotion } from "../../shared/case-motion";
import type { IntroChannels } from "../intro";
import type { GlyphBlockDeer, GlyphBlockDeerState } from "../ending/glyph-deer";
import type { HeroAmbientField, HeroAmbientFieldState } from "../ambient-field";
import type { GlyphContourPass, GlyphContourState } from "../trail/contour-pass";
import type { PixelTrailPass } from "../trail/pixel-pass";
import { resolveTrailMode, type TrailMode } from "../trail/mode";
import type { ThreadOrganism } from "../thread/organism";
import { clamp, smooth } from "../scalar-math";
import type { EndingChoreography } from "./ending-choreography";
import type { FramePublication } from "./frame-publication";

type MutableContourState = { -readonly [Key in keyof GlyphContourState]: GlyphContourState[Key] };

type TrailModeOptions = {
  readonly viewportWidth: number;
  readonly canHover: boolean;
  readonly hasFinePointer: boolean;
  readonly reducedMotion: boolean;
  readonly interactionBlocked: boolean;
  readonly contourPass: GlyphContourPass;
  readonly pixelTrail: PixelTrailPass;
  readonly pointer: Vector2;
  readonly pointerTarget: Vector2;
};

export function synchronizeTrailMode(options: TrailModeOptions): TrailMode {
  const mode = resolveTrailMode(options);
  options.contourPass.setMode(mode);
  options.pixelTrail.setMode(mode);
  if (document.documentElement.dataset.trailMode !== mode.kind) {
    document.documentElement.dataset.trailMode = mode.kind;
  }
  if (mode.kind === "direct") {
    options.pointer.set(0, 0);
    options.pointerTarget.set(0, 0);
  }
  return mode;
}

export function applyTrailFrame(
  statePosition: number,
  motionTime: number,
  delta: number,
  inversion: number,
  mobile: boolean,
  reducedMotion: boolean,
  caseView: CaseMotion,
  interactiveTrail: boolean,
  canvasWidth: number,
  intro: IntroChannels,
  ending: EndingChoreography,
  publication: FramePublication,
  deerScale: number,
  deerEndScale: number,
  deerY: number,
  deerEndY: number,
  organism: ThreadOrganism,
  glyphDeer: GlyphBlockDeer,
  morphMatrix: Matrix4,
  deerState: GlyphBlockDeerState,
  ambientField: HeroAmbientField,
  ambientState: HeroAmbientFieldState,
  contourPass: GlyphContourPass,
  contourState: MutableContourState,
  scrollEnergy: number,
  scrollDirection: number,
  pixelTrail: PixelTrailPass,
): void {
  contourState.tone = inversion;
  contourState.energy = scrollEnergy;
  contourState.direction = scrollDirection;
  contourPass.setState(contourState);

  const deerScatter = clamp(statePosition);
  const splitX = mobile || publication.heroDifference || statePosition >= 0.62
    ? 0
    : 0.38 * intro.print * (1 + publication.heroExit * 1.6316) * canvasWidth;
  glyphDeer.root.scale.setScalar(deerScale + (deerEndScale - deerScale) * ending.poseSettle);
  glyphDeer.root.position.y = deerY + (deerEndY - deerY) * ending.poseSettle;
  organism.root.updateMatrix();
  glyphDeer.root.updateMatrix();
  morphMatrix.copy(glyphDeer.root.matrix).invert().multiply(organism.root.matrix);
  const morphOn = reducedMotion || (mobile && (ending.approach > 0 || ending.progress > 0)) ? 0 : 1;
  const morphFade = clamp((statePosition - 1.02) / 0.3);
  glyphDeer.root.visible = caseView.kind !== "case"
    && (deerScatter < 0.98 || (morphOn === 1 && morphFade < 1)
      || ending.approach > 0 || ending.progress > 0);
  deerState.time = motionTime;
  deerState.intro = intro.assemble;
  deerState.storm = intro.storm;
  deerState.stormOn = reducedMotion ? 0 : 1;
  deerState.pulse = intro.pulse;
  deerState.scatter = deerScatter;
  deerState.morph = smooth((deerScatter - 0.34) / 0.46);
  deerState.morphOn = morphOn;
  deerState.morphFade = morphFade;
  deerState.reassemble = ending.reassemble;
  deerState.paper = ending.approach > 0 ? (inversion >= 0.5 ? 1 : 0) : inversion;
  deerState.prism = interactiveTrail ? 1 : 0;
  deerState.splitX = splitX;
  glyphDeer.setWolfMorph(ending.progress);
  glyphDeer.update(deerState);

  const ambientFade = 1 - smooth((statePosition - 0.2) / 0.3);
  ambientField.root.visible = caseView.kind !== "case" && ambientFade > 0.001;
  ambientState.time = motionTime;
  ambientState.intro = Math.max(intro.storm * 0.8, intro.assemble);
  ambientState.fade = ambientFade;
  ambientState.land = mobile || reducedMotion ? 0 : intro.impact;
  ambientState.paper = inversion;
  ambientState.splitX = splitX;
  ambientField.update(ambientState);
  pixelTrail.setTone(inversion);
  pixelTrail.render(delta);
}
