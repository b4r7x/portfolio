import type { Group } from "three";
import type { FloatTargetTexture } from "../targets";
import { damp } from "../../scalar-math";
import { lerp } from "./material-transition";
import {
  MOBILE_ACCENT_SCALE,
  MOBILE_ACCENT_STATES,
  MOBILE_SCALES,
  MOBILE_Y_OFFSETS,
  WORK_INDEX_BAND_GAP_PX,
  type ThreadState,
} from "./state-catalog";
import type { ThreadFrame } from "./frame-resolution";
import type { MobileDockingLayout } from "./mobile-docking";
import { ThreadGeometryBounds } from "./geometry-bounds";

function pushBelow(
  push: number,
  lineBottomPx: number,
  weight: number,
  ribbonTop: number,
  viewportHeight: number,
  halfHeight: number,
): number {
  const clearY = (1 - ((lineBottomPx + 30) / viewportHeight) * 2) * halfHeight;
  return ribbonTop > clearY ? Math.max(push, (ribbonTop - clearY) * weight) : push;
}

// Beat holds are keyed to the NATIVE scroll (journey controller), so a
// momentum fling moves the clearance target instantly; applying it raw
// slammed the ribbon down as copy arrived and back up as it left
// (2026-07-27). The applied displacement eases toward its scroll-pure
// target on the wall clock instead — converged at rest, so no drift
// survives a reversal.
const CLEARANCE_EASE = 8;
// Returning upward reads as a dart at the settle rate (2026-07-27); the
// release leg breathes out at half the tempo.
const CLEARANCE_RISE_EASE = 4;
// On short viewports the copy bottom leaves less room than the machine
// envelope needs; the old guaranteed-band floor raised the clear line OVER
// the copy instead (2026-07-27: machine over the directory rows / below the
// fold). These size the machine against the BAND only — how much of the room
// the copy leaves it may claim — shrinking as far as MIN_BAND_FIT to reach it.
// BAND_VISIBLE_SHARE is how much of the envelope must clear the fold for the
// DRAWN figure to seat whole (2026-08-17). stateTop is a rotation-safe outer
// radius — a max over hypot(y, z) — and the rank window discards the sparse
// shell inside it, so the figure that actually inks is about four fifths of
// the envelope. The earlier 0.55 asked for less than the figure and every
// viewport short enough to engage the fit sliced the object at the bottom
// edge mid-body; that arbitrary crop is what made a designed object read as a
// smudge on the phone. The top still clears the copy via the push/seat.
// PROMINENCE is a separate lever and lands after this one (2026-08-17): the
// mobile accent multiplies the FITTED result, because a factor inside the
// scale this fit measures is solved back out — envelopePx below is derived
// from that very scale.
const BAND_MARGIN_PX = 24;
const BAND_VISIBLE_SHARE = 0.8;
const MIN_BAND_FIT = 0.5;
const MAX_BAND_FILL = 1.5;

// A posed side already carries its own footprint lever (JOURNEY_MOBILE_FILL),
// so the accent applies only where the base mobile scale does.
function accentScale(stateIndex: number, posed: boolean): number {
  return posed || !MOBILE_ACCENT_STATES.includes(stateIndex) ? 1 : MOBILE_ACCENT_SCALE;
}

export type ThreadPlacementFrame = {
  from: ThreadState;
  to: ThreadState;
  fromIndex: number;
  toIndex: number;
  mix: number;
  fromX: number;
  fromY: number;
  fromScale: number;
  toX: number;
  toY: number;
  toScale: number;
  fromPosed: boolean;
  toPosed: boolean;
  responsiveScale: number;
  responsiveX: number;
  loomXDamp: number;
  motionTime: number;
  geometryMorph: number;
  diffWeight: number;
  relayWeight: number;
  nukeWeight: number;
};

export class ThreadPlacement {
  private readonly geometryBounds: ThreadGeometryBounds;
  private appliedPush = 0;
  private appliedFit = 1;
  private appliedSeat = 0;
  private lastTime: number | null = null;

  constructor(
    private readonly root: Group,
    targetTexture: FloatTargetTexture,
    strands: number,
    samples: number,
  ) {
    this.geometryBounds = new ThreadGeometryBounds(targetTexture, strands, samples);
  }

  apply(
    frame: ThreadFrame,
    docking: MobileDockingLayout,
    intro: number,
    placement: ThreadPlacementFrame,
  ): void {
    const {
      from,
      to,
      fromIndex,
      toIndex,
      mix,
      fromX,
      fromY,
      fromScale,
      toX,
      toY,
      toScale,
      fromPosed,
      toPosed,
      responsiveScale,
      responsiveX,
      loomXDamp,
      motionTime,
      geometryMorph,
      diffWeight,
      relayWeight,
      nukeWeight,
    } = placement;
    if (fromPosed || toPosed) {
      this.root.position.set(
        lerp(fromPosed ? fromX : fromX * 0.42, toPosed ? toX : toX * 0.42, mix),
        lerp(
          fromPosed ? fromY : fromY + MOBILE_Y_OFFSETS[fromIndex],
          toPosed ? toY : toY + MOBILE_Y_OFFSETS[toIndex],
          mix,
        ),
        0,
      );
    } else {
      this.root.position.set(
        lerp(fromX, toX, mix) * responsiveX * loomXDamp,
        lerp(fromY, toY, mix)
          + (frame.mobile ? lerp(MOBILE_Y_OFFSETS[fromIndex], MOBILE_Y_OFFSETS[toIndex], mix) : 0),
        0,
      );
    }
    const motionScale = frame.motionEnabled
      ? 1 + Math.sin(motionTime * 0.72) * (0.004 + diffWeight * 0.009 + relayWeight * 0.006)
      : 1;
    const scale = (fromPosed || toPosed
      ? lerp(
          fromPosed ? fromScale : fromScale * MOBILE_SCALES[fromIndex],
          toPosed ? toScale : toScale * MOBILE_SCALES[toIndex],
          mix,
        )
      : lerp(fromScale, toScale, mix) * responsiveScale)
      * (0.72 + intro * 0.28)
      * motionScale;
    const delta = this.lastTime === null
      ? 0
      : Math.min(0.05, Math.max(0, frame.time - this.lastTime));
    this.lastTime = frame.time;
    const ease = frame.motionEnabled && delta > 0;
    if (frame.mobile) {
      const viewportHeight = docking.viewportHeight;
      const halfHeight = Math.tan(((lerp(from.cameraFov, to.cameraFov, mix) + 4) * Math.PI) / 360)
        * (lerp(from.cameraZ, to.cameraZ, mix) * 1.05);
      const envelopeFromIndex = Math.max(fromIndex, 1);
      const envelopeUnit = lerp(
        this.geometryBounds.stateTop(envelopeFromIndex),
        this.geometryBounds.stateTop(toIndex),
        geometryMorph,
      );
      const statePresence = (state: number): number =>
        (fromIndex === state ? 1 - mix : 0) + (toIndex === state ? mix : 0);
      // Clearances dissolve WITH the between-beat metamorphosis, never on
      // their own (2026-07-27: the ribbon must hold its band while the text
      // leaves; only the morph may carry it away). The hold weight keeps the
      // band through the copy's whole life; the state presence hands the
      // release to the damped morph mix.
      const aboutWeight = statePresence(1) * frame.beatHolds.about;
      const instrumentWeight = statePresence(2) * frame.beatHolds.instrument;
      const workWeight = statePresence(3) * frame.beatHolds.work;
      // Contain-fit against the strongest active clearance: available band =
      // viewport below the copy bottom minus the edge margin; the envelope
      // (2 * stateTop in world units) must fit it at the hold's weight.
      let fit = 1;
      const envelopePx = (envelopeUnit * scale * viewportHeight) / Math.max(1e-4, halfHeight);
      const considerFit = (bottomPx: number | null, gapPx: number, weight: number): void => {
        if (bottomPx === null || weight <= 0.001 || envelopePx <= 1) return;
        const availablePx = viewportHeight - (bottomPx + gapPx) - BAND_MARGIN_PX;
        const raw = Math.min(
          MAX_BAND_FILL,
          Math.max(MIN_BAND_FIT, availablePx / Math.max(1, envelopePx * BAND_VISIBLE_SHARE)),
        );
        fit = Math.min(fit, 1 - weight * (1 - raw));
      };
      considerFit(docking.profileBottom, 30, aboutWeight);
      considerFit(docking.instrumentBottom, 30, instrumentWeight);
      considerFit(docking.workDirectoryBottom, WORK_INDEX_BAND_GAP_PX, workWeight);
      this.appliedFit = ease
        ? damp(this.appliedFit, fit, fit > this.appliedFit ? CLEARANCE_RISE_EASE : CLEARANCE_EASE, delta)
        : fit;
      const accent = lerp(
        accentScale(fromIndex, fromPosed),
        accentScale(toIndex, toPosed),
        mix,
      );
      const fittedScale = scale * this.appliedFit * accent;
      this.root.scale.setScalar(fittedScale);
      const ribbonTop = this.root.position.y + envelopeUnit * fittedScale;
      let push = 0;
      if (aboutWeight > 0.001) {
        if (docking.profileBottom !== null) {
          push = pushBelow(
            push,
            docking.profileBottom,
            aboutWeight,
            ribbonTop,
            viewportHeight,
            halfHeight,
          );
        }
      }
      if (instrumentWeight > 0.001) {
        if (docking.instrumentBottom !== null) {
          push = pushBelow(
            push,
            docking.instrumentBottom,
            instrumentWeight,
            ribbonTop,
            viewportHeight,
            halfHeight,
          );
        }
      }
      this.appliedPush = ease
        ? damp(this.appliedPush, push, push > this.appliedPush ? CLEARANCE_EASE : CLEARANCE_RISE_EASE, delta)
        : push;
      this.root.position.y -= this.appliedPush;
      // The seat displacement persists across frames like the push and fit
      // (2026-08-18): position.y is re-derived from the raw pose at the top
      // of every apply(), so damping the POSITION toward the seat goal
      // re-took only the first damp step forever and the work-index beat
      // rested at its raw MOBILE_Y_OFFSETS pose — the object centered below
      // the fold and the silhouette cut at the viewport edge (78px past at
      // 390x844). The weight still gates how far the seat may claim the
      // dome, and the eased offset keeps the claim rate wall-clock bound;
      // as the weight releases, the offset target fades to zero with it.
      let seatOffset = 0;
      if (workWeight > 0.001 && docking.workDirectoryBottom !== null) {
        const clearPx = docking.workDirectoryBottom + WORK_INDEX_BAND_GAP_PX;
        const clearY = (1 - (clearPx / viewportHeight) * 2) * halfHeight;
        const envelopeTop = lerp(this.geometryBounds.stateTop(fromIndex), this.geometryBounds.stateTop(toIndex), geometryMorph) * fittedScale;
        seatOffset = (clearY - envelopeTop - this.root.position.y) * workWeight;
      }
      this.appliedSeat = ease
        ? damp(this.appliedSeat, seatOffset, seatOffset > this.appliedSeat ? CLEARANCE_RISE_EASE : CLEARANCE_EASE, delta)
        : seatOffset;
      this.root.position.y += this.appliedSeat;
    } else {
      this.root.scale.setScalar(scale);
      this.appliedPush = 0;
      this.appliedFit = 1;
      this.appliedSeat = 0;
    }
    this.root.rotation.set(
      lerp(from.rotationX, to.rotationX, mix)
        - frame.pointer.y * (frame.mobile ? 0 : 0.004)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.29) * (0.018 + diffWeight * 0.025) : 0)
        + (frame.motionEnabled ? Math.cos(motionTime * 0.23) * relayWeight * 0.015 : 0),
      lerp(from.rotationY, to.rotationY, mix)
        + frame.pointer.x * (frame.mobile ? 0 : 0.007)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.21) * (0.026 + diffWeight * 0.04) : 0)
        + (frame.motionEnabled ? Math.cos(motionTime * 0.31) * relayWeight * 0.02 : 0),
      lerp(from.rotationZ, to.rotationZ, mix)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.18) * 0.012 : 0)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.41) * relayWeight * 0.05 : 0)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.16) * nukeWeight * 0.035 : 0),
    );
  }
}
