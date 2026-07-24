import type { Group } from "three";
import type { FloatTargetTexture } from "../targets";
import { lerp } from "./material-transition";
import {
  MIN_RECORD_BAND_PX,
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
  const clearPx = Math.min(lineBottomPx + 30, viewportHeight - MIN_RECORD_BAND_PX);
  const clearY = (1 - (clearPx / viewportHeight) * 2) * halfHeight;
  return ribbonTop > clearY ? Math.max(push, (ribbonTop - clearY) * weight) : push;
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
    this.root.scale.setScalar(scale);
    if (frame.mobile) {
      const viewportHeight = docking.viewportHeight;
      const halfHeight = Math.tan(((lerp(from.cameraFov, to.cameraFov, mix) + 4) * Math.PI) / 360)
        * (lerp(from.cameraZ, to.cameraZ, mix) * 1.05);
      const envelopeFromIndex = Math.max(fromIndex, 1);
      const ribbonTop = this.root.position.y
        + lerp(this.geometryBounds.stateTop(envelopeFromIndex), this.geometryBounds.stateTop(toIndex), geometryMorph) * scale;
      let push = 0;
      if (frame.beatHolds.about > 0.001) {
        if (docking.profileBottom !== null) {
          push = pushBelow(
            push,
            docking.profileBottom,
            frame.beatHolds.about,
            ribbonTop,
            viewportHeight,
            halfHeight,
          );
        }
      }
      if (frame.beatHolds.instrument > 0.001) {
        if (docking.instrumentBottom !== null) {
          push = pushBelow(
            push,
            docking.instrumentBottom,
            frame.beatHolds.instrument,
            ribbonTop,
            viewportHeight,
            halfHeight,
          );
        }
      }
      this.root.position.y -= push;
      const workWeight = (
        (fromIndex === 3 ? 1 - mix : 0)
        + (toIndex === 3 ? mix : 0)
      ) * frame.beatHolds.work;
      if (workWeight > 0.001) {
        if (docking.workDirectoryBottom !== null) {
          const viewportHeight = docking.viewportHeight;
          const halfHeight = Math.tan(((lerp(from.cameraFov, to.cameraFov, mix) + 4) * Math.PI) / 360)
            * (lerp(from.cameraZ, to.cameraZ, mix) * 1.05);
          const clearY = (1 - ((docking.workDirectoryBottom + WORK_INDEX_BAND_GAP_PX) / viewportHeight) * 2)
            * halfHeight;
          const envelopeTop = lerp(this.geometryBounds.stateTop(fromIndex), this.geometryBounds.stateTop(toIndex), geometryMorph) * scale;
          const targetY = clearY - envelopeTop;
          this.root.position.y += (targetY - this.root.position.y) * workWeight;
        }
      }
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
