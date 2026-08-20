import type { Group, LineSegments, Mesh, PerspectiveCamera, Points } from "three";
import type { FloatTargetTexture } from "../targets";
import { clamp, smooth } from "../../scalar-math";
import type { MaterialPreviewMode } from "../../../shared/material-preview";
import type { DeerField } from "../deer-field";
import { machineForState } from "../machine-state";
import {
  CASE_MACHINE_BRIGHT,
  LOOM_X_CONTAIN,
  LOOM_X_CONTAIN_MIN,
  LOOM_X_CONTAIN_REF,
  MATERIAL_PREVIEW_PROFILES,
  MOBILE_ACCENT_CIRCLE_DENSITY,
  MOBILE_ACCENT_OPACITY,
  MOBILE_ACCENT_STATES,
  MOBILE_ACCENT_WIRE_DENSITY,
  MOBILE_SCALES,
  REACTOR_JOURNEY_STATES,
  TRANSITION_STRENGTHS,
  VISUAL_KIND_STATES,
  VISUAL_LAYOUT,
  type MaterialProfile,
} from "./state-catalog";
import { lerp, pulse, stage } from "./material-transition";
import type { ResolvedThreadFrame, ThreadFrame, ThreadUpdate } from "./frame-resolution";
import type { MobileDockingLayout } from "./mobile-docking";
import type { ThreadFieldFrame } from "./field-animation";
import { STATES } from "./state-catalog";
import { ThreadPlacement, type ThreadPlacementFrame } from "./placement";
import { CASE_SETTLE, ThreadTransitionResolver } from "./transition-resolution";

export type ThreadPresentationUniforms = {
  uFromLayer: { value: number };
  uToLayer: { value: number };
  uMorph: { value: number };
  uFlow: { value: number };
  uPointScatter: { value: number };
  uMaterialOpacity: { value: number };
  uSurface: { value: number };
  uWire: { value: number };
  uPoints: { value: number };
  uGlyphs: { value: number };
  uDissolve: { value: number };
  uForeground: { value: number };
};

function stateWeight(
  states: readonly number[],
  fromIndex: number,
  toIndex: number,
  mix: number,
): number {
  return (states.includes(fromIndex) ? 1 - mix : 0)
    + (states.includes(toIndex) ? mix : 0);
}

export class ThreadPresentation {
  private readonly transitionResolver: ThreadTransitionResolver;
  private readonly placement: ThreadPlacement;
  private readonly placementFrame: ThreadPlacementFrame = {
    from: STATES[0],
    to: STATES[0],
    fromIndex: 0,
    toIndex: 0,
    mix: 0,
    fromX: 0,
    fromY: 0,
    fromScale: 1,
    toX: 0,
    toY: 0,
    toScale: 1,
    fromPosed: false,
    toPosed: false,
    responsiveScale: 1,
    responsiveX: 1,
    loomXDamp: 1,
    motionTime: 0,
    geometryMorph: 0,
    diffWeight: 0,
    relayWeight: 0,
    nukeWeight: 0,
  };
  private materialPreview: MaterialPreviewMode | null = null;
  private previewMix = 0;
  private readonly previewProfile: { -readonly [K in keyof MaterialProfile]: MaterialProfile[K] } = {
    ...MATERIAL_PREVIEW_PROFILES.wire,
  };
  private lastPreviewTime = 0;
  private contactResolve = 0;

  constructor(
    private readonly camera: PerspectiveCamera,
    root: Group,
    private readonly surface: Mesh,
    private readonly wire: LineSegments,
    private readonly points: Points,
    targetTexture: FloatTargetTexture,
    private readonly deerField: DeerField | null,
    private readonly uniforms: ThreadPresentationUniforms,
    strands: number,
    samples: number,
    private readonly fieldFrame: ThreadFieldFrame,
  ) {
    this.transitionResolver = new ThreadTransitionResolver(camera, strands, samples);
    this.placement = new ThreadPlacement(root, targetTexture, strands, samples);
  }

  setMaterialPreview(mode: MaterialPreviewMode | null): void {
    this.materialPreview = mode;
  }

  setForegroundTone(tone: number): void {
    const foreground = lerp(1, 35 / 255, clamp(tone));
    this.uniforms.uForeground.value = foreground;
    if (this.deerField !== null) {
      this.deerField.surfaceMaterial.uniforms.uForeground.value = foreground;
      this.deerField.wireMaterial.color.setScalar(foreground);
      this.deerField.pointMaterial.color.setScalar(foreground);
    }
  }

  setContactResolve(resolve: number): void {
    this.contactResolve = clamp(resolve);
  }

  apply(
    frame: ThreadFrame,
    resolvedFrame: ResolvedThreadFrame,
    docking: MobileDockingLayout,
    intro: number,
  ): ThreadUpdate {
    const { clampedPosition, journeyFrom, motionTime } = resolvedFrame;
    const {
      caseActive,
      caseProgress,
      travelMode,
      fromIndex,
      toIndex,
      rawMix,
      mix,
      from,
      to,
      fromX,
      fromY,
      fromScale,
      toX,
      toY,
      toScale,
      fromPosed,
      toPosed,
    } = this.transitionResolver.resolve(frame, resolvedFrame, docking);
    const transitionStrength = travelMode
      ? 1
      : fromIndex === toIndex ? 0 : (TRANSITION_STRENGTHS[fromIndex] ?? 0);
    const baseSurface = lerp(from.material.surface, to.material.surface, mix);
    const baseWire = lerp(from.material.wire, to.material.wire, mix);
    const basePoints = lerp(from.material.points, to.material.points, mix);
    const baseGlyphs = lerp(from.material.glyphs, to.material.glyphs, mix);
    const baseDissolve = lerp(from.material.dissolve, to.material.dissolve, mix);
    const betweenProjects = !travelMode
      && VISUAL_LAYOUT.isProjectJourneyState(fromIndex)
      && VISUAL_LAYOUT.isProjectJourneyState(toIndex);
    const surfaceBridge = Math.max(
      from.material.surface * (1 - stage(0.06, 0.26, rawMix)),
      to.material.surface * stage(betweenProjects ? 0.62 : 0.78, betweenProjects ? 0.84 : 0.96, rawMix),
    );
    const wirePulse = machineForState(fromIndex) === undefined
      && machineForState(toIndex) === undefined
      ? pulse(0.1, 0.22, 0.36, 0.5, rawMix) * 0.96
      : 0;
    const wireBridge = Math.max(
      from.material.wire * (1 - stage(0.24, 0.46, rawMix)),
      to.material.wire * stage(betweenProjects ? 0.48 : 0.6, betweenProjects ? 0.72 : 0.86, rawMix),
      wirePulse,
    );
    const pointBridge = Math.max(
      from.material.points * (1 - stage(0.36, 0.58, rawMix)),
      to.material.points * stage(0.5, 0.76, rawMix),
      pulse(0.28, 0.4, 0.54, 0.68, rawMix),
    );
    const glyphBridge = Math.max(
      baseGlyphs,
      pulse(0.4, 0.5, 0.64, 0.76, rawMix),
    );
    const dissolveBridge = Math.max(
      baseDissolve,
      betweenProjects
        ? pulse(0.54, 0.6, 0.65, 0.72, rawMix) * 0.68
        : pulse(0.52, 0.61, 0.7, 0.82, rawMix) * 0.93,
    );
    const surface = lerp(baseSurface, surfaceBridge, transitionStrength);
    const wire = lerp(baseWire, wireBridge, transitionStrength);
    const points = lerp(basePoints, pointBridge, transitionStrength);
    const glyphs = lerp(baseGlyphs, glyphBridge, transitionStrength);
    const dissolve = lerp(baseDissolve, dissolveBridge, transitionStrength);
    const deerTransition = !caseActive && journeyFrom === 0;
    const geometryMorph = travelMode
      ? smooth(rawMix)
      : deerTransition && !frame.mobile
        ? stage(0.26, 0.72, rawMix)
        : lerp(rawMix, stage(0.42, 0.72, rawMix), transitionStrength);
    const pointScatter = pulse(0.34, 0.43, 0.56, 0.67, rawMix)
      * (travelMode ? 0.2 : 0.12)
      * transitionStrength;
    const inversionMix = stage(0.485, 0.515, rawMix);
    const inversion = lerp(from.inverted ? 1 : 0, to.inverted ? 1 : 0, inversionMix);
    const responsiveScale = frame.mobile
      ? lerp(MOBILE_SCALES[fromIndex], MOBILE_SCALES[toIndex], mix)
      : 1;
    const responsiveX = frame.mobile ? 0.42 : 1;
    const loomWeight = (fromIndex === 1 ? 1 - mix : 0) + (toIndex === 1 ? mix : 0);
    const narrowViewport = clamp(
      (LOOM_X_CONTAIN_REF - window.innerWidth)
        / (LOOM_X_CONTAIN_REF - LOOM_X_CONTAIN_MIN),
    );
    const loomXDamp = frame.mobile
      ? 1 - LOOM_X_CONTAIN * narrowViewport * loomWeight
      : 1;
    const narrowMobile = frame.mobile ? narrowViewport : 0;
    const diffWeight = stateWeight(VISUAL_KIND_STATES.diffraction, fromIndex, toIndex, mix);
    const relayWeight = stateWeight(VISUAL_KIND_STATES.relay, fromIndex, toIndex, mix);
    const nukeWeight = stateWeight(VISUAL_KIND_STATES.reactor, fromIndex, toIndex, mix);
    const constellationWeight = stateWeight(VISUAL_KIND_STATES.constellation, fromIndex, toIndex, mix);
    const sednoWeight = stateWeight(VISUAL_KIND_STATES.sedno, fromIndex, toIndex, mix);
    const instrumentWeight = (fromIndex === 2 ? 1 - mix : 0) + (toIndex === 2 ? mix : 0);
    const enteringReactor = !REACTOR_JOURNEY_STATES.includes(fromIndex)
      && REACTOR_JOURNEY_STATES.includes(toIndex);
    const leavingReactor = REACTOR_JOURNEY_STATES.includes(fromIndex)
      && !REACTOR_JOURNEY_STATES.includes(toIndex);
    const nukePresence = travelMode
      ? nukeWeight
      : enteringReactor
        ? stage(0.22, 0.68, rawMix)
        : leavingReactor
          ? 1 - stage(0.72, 0.98, rawMix)
          : nukeWeight;
    const deerExplode = deerTransition ? stage(0.06, 0.9, rawMix) : 1;
    const deerVisibility = deerTransition
      ? (1 - stage(
          lerp(0.58, 0.34, narrowMobile),
          lerp(0.96, 0.62, narrowMobile),
          rawMix,
        )) * intro
      : 0;
    const threadPresence = deerTransition
      ? frame.mobile ? stage(0.34, 0.8, rawMix) : stage(0.3, 0.62, rawMix)
      : 1;
    const arrival = deerTransition
      ? pulse(0.46, 0.66, 0.94, 1, rawMix)
      : 0;
    const previewDelta = this.lastPreviewTime === 0
      ? 0
      : Math.min(0.05, Math.max(0, frame.time - this.lastPreviewTime));
    this.lastPreviewTime = frame.time;
    // Motion gates (reduced motion, hidden document, open index) settle the
    // preview immediately instead of easing it across follow-up frames.
    const previewEase = frame.motionEnabled ? 1 - Math.exp(-previewDelta * 11) : 1;
    const previewTarget = this.materialPreview === null
      ? this.previewProfile
      : MATERIAL_PREVIEW_PROFILES[this.materialPreview];
    const previewMixTarget = this.materialPreview === null ? 0 : 1;
    this.previewProfile.surface = lerp(this.previewProfile.surface, previewTarget.surface, previewEase);
    this.previewProfile.wire = lerp(this.previewProfile.wire, previewTarget.wire, previewEase);
    this.previewProfile.points = lerp(this.previewProfile.points, previewTarget.points, previewEase);
    this.previewProfile.glyphs = lerp(this.previewProfile.glyphs, previewTarget.glyphs, previewEase);
    this.previewProfile.dissolve = lerp(this.previewProfile.dissolve, previewTarget.dissolve, previewEase);
    this.previewMix = lerp(
      this.previewMix,
      previewMixTarget,
      previewEase,
    );
    const previewAnimating = Math.abs(this.previewMix - previewMixTarget) > 0.001
      || Math.abs(this.previewProfile.surface - previewTarget.surface) > 0.001
      || Math.abs(this.previewProfile.wire - previewTarget.wire) > 0.001
      || Math.abs(this.previewProfile.points - previewTarget.points) > 0.001
      || Math.abs(this.previewProfile.glyphs - previewTarget.glyphs) > 0.001
      || Math.abs(this.previewProfile.dissolve - previewTarget.dissolve) > 0.001;
    const previewInfluence = caseActive ? 0 : instrumentWeight * this.previewMix;
    const resolvedSurface = lerp(surface, this.previewProfile.surface, previewInfluence);
    const resolvedWire = lerp(wire, this.previewProfile.wire, previewInfluence);
    const resolvedPoints = lerp(points, this.previewProfile.points, previewInfluence);
    const resolvedGlyphs = lerp(glyphs, this.previewProfile.glyphs, previewInfluence);
    const resolvedDissolve = lerp(dissolve, this.previewProfile.dissolve, previewInfluence);
    // The machine CARRIES the transition (2026-08-06): the old flight quiet
    // (opacity to zero across the travel window) inverts into a mild surge —
    // brightest mid-flight, easing back to the docked level — so the press is
    // never a dark stage while the plate flies.
    const caseFlight = caseActive
      ? stage(0.06, CASE_SETTLE, caseProgress) * (1 - stage(0.78, 0.98, caseProgress))
      : 0;
    const caseMaterialPresence = (caseActive
      ? lerp(1, CASE_MACHINE_BRIGHT, smooth(Math.min(1, caseProgress / CASE_SETTLE)))
      : 1) * (1 + caseFlight * 0.3);
    // No case state is an accent state, so the open flight's own mix retires
    // the damping as the machine leaves the landing composition. Gating on
    // caseActive instead would discharge it in the single frame the press
    // lands — a third of the machine's alpha, in one frame, under the plate.
    const mobileAccent = frame.mobile
      ? stateWeight(MOBILE_ACCENT_STATES, fromIndex, toIndex, mix)
      : 0;
    const materialPresence = caseMaterialPresence
      * lerp(1, MOBILE_ACCENT_OPACITY, mobileAccent)
      * (1 - this.contactResolve);

    this.uniforms.uFromLayer.value = fromIndex;
    this.uniforms.uToLayer.value = toIndex;
    this.uniforms.uMorph.value = geometryMorph;
    this.uniforms.uFlow.value = motionTime * 0.5 + clampedPosition * 2.4;
    // A deep link assembles the machine over the dark case page: the raw
    // intro ramp starts the strokes near-invisible there, so the case floors
    // it — geometry still assembles, but in a legible gray from frame one.
    // An assembled scene (intro 1) is unaffected.
    const caseIntro = caseActive ? 0.6 + intro * 0.4 : intro;
    // A material value is a rank ceiling and uDissolve the matching floor, and
    // ranks are a per-vertex hash, so the window between the two IS the
    // surviving strand count. The accent thins that window rather than the
    // ceiling: cutting the raw threshold would erase a dissolve-heavy beat
    // (the work index sits at 0.46) outright.
    const thinned = (material: number, density: number): number =>
      lerp(material, resolvedDissolve + (material - resolvedDissolve) * density, mobileAccent);
    const glyphsValue = Math.max(resolvedGlyphs, arrival * 0.92);
    const surfaceValue = resolvedSurface * caseIntro * threadPresence;
    const wireValue = thinned(clamp(resolvedWire + arrival * 0.4), MOBILE_ACCENT_WIRE_DENSITY)
      * caseIntro * threadPresence;
    const pointsValue = thinned(
      clamp(resolvedPoints + arrival * 0.8),
      lerp(MOBILE_ACCENT_CIRCLE_DENSITY, 1, clamp(glyphsValue)),
    ) * caseIntro * threadPresence;
    this.uniforms.uPointScatter.value = pointScatter;
    this.uniforms.uSurface.value = surfaceValue;
    this.uniforms.uWire.value = wireValue;
    this.uniforms.uPoints.value = pointsValue;
    this.uniforms.uMaterialOpacity.value = materialPresence;
    this.uniforms.uGlyphs.value = glyphsValue;
    this.uniforms.uDissolve.value = resolvedDissolve;
    this.setForegroundTone(inversion);

    this.surface.visible = surfaceValue > 0.002;
    this.wire.visible = wireValue > 0.002;
    this.points.visible = pointsValue > 0.002;

    const placement = this.placementFrame;
    placement.from = from;
    placement.to = to;
    placement.fromIndex = fromIndex;
    placement.toIndex = toIndex;
    placement.mix = mix;
    placement.fromX = fromX;
    placement.fromY = fromY;
    placement.fromScale = fromScale;
    placement.toX = toX;
    placement.toY = toY;
    placement.toScale = toScale;
    placement.fromPosed = fromPosed;
    placement.toPosed = toPosed;
    placement.responsiveScale = responsiveScale;
    placement.responsiveX = responsiveX;
    placement.loomXDamp = loomXDamp;
    placement.motionTime = motionTime;
    placement.geometryMorph = geometryMorph;
    placement.diffWeight = diffWeight;
    placement.relayWeight = relayWeight;
    placement.nukeWeight = nukeWeight;
    this.placement.apply(frame, docking, intro, placement);


    this.fieldFrame.deerVisibility = deerVisibility;
    this.fieldFrame.deerExplode = deerExplode;
    this.fieldFrame.motionTime = motionTime;
    this.fieldFrame.atomOpacity = nukePresence * intro * materialPresence;

    this.camera.position.z = lerp(from.cameraZ, to.cameraZ, mix) * (frame.mobile ? 1.05 : 1);
    const cameraFov = lerp(from.cameraFov, to.cameraFov, mix) + (frame.mobile ? 4 : 0);
    // Gate on the camera itself, never a private mirror (2026-08-17): every
    // resize reseats the fov to the viewport's 28/33 base before the deer
    // layout reads it, and a mirror still holding the state fov answers
    // "already applied", so that base survived every frame after the first
    // resize. The dock and band poses map world to pixels through
    // STATES[].cameraFov, so the machine rendered ~18% oversized and drifted
    // radially off the fig frame it was seated in.
    if (Math.abs(cameraFov - this.camera.fov) > 0.01) {
      this.camera.fov = cameraFov;
      this.camera.updateProjectionMatrix();
    }
    return {
      inversion,
      animate: previewAnimating || (
        frame.motionEnabled && (
          deerVisibility > 0.002
          || instrumentWeight > 0.04
          || diffWeight > 0.04
          || relayWeight > 0.04
          || constellationWeight > 0.04
          || sednoWeight > 0.04
          || nukePresence > 0.04
        )
      ),
    };
  }

}
