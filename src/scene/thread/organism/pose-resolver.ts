import type { PerspectiveCamera } from "three";
import { dockCondense } from "../../constellation/geometry";
import { sampleMachine } from "../../machines/sample";
import type { MachineKind } from "../../machines/contract";
import { LANE_MIN, LANE_SPAN, RETURN_MAX, RETURN_SPAN } from "../../machines/wire-scales";
import { STATES, JOURNEY_MOBILE_FILL, CASE_DOCK_FIT, CASE_MOBILE_FILL, VISUAL_LAYOUT } from "./state-catalog";
import { machineForState } from "../machine-state";

type MachineExtent = {
  readonly centerX: number;
  readonly centerY: number;
  readonly halfX: number;
  readonly halfY: number;
};

function sampledMachineExtent(
  kind: MachineKind,
  focused: boolean,
  strands: number,
  samples: number,
): MachineExtent {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const extend = (x: number, y: number): void => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  };
  for (let strand = 0; strand < strands; strand += 1) {
    for (let sample = 0; sample < samples; sample += 1) {
      const glyph = sampleMachine(kind, focused, strand, sample, strands, samples);
      if (glyph.shade <= 0) continue;
      if (glyph.flow === 1) {
        extend(LANE_MIN, glyph.y);
        extend(LANE_MIN + LANE_SPAN, glyph.y);
      } else if (glyph.flow === 2) {
        extend(RETURN_MAX - RETURN_SPAN, glyph.y);
        extend(RETURN_MAX, glyph.y);
      } else if (glyph.flow === 3) {
        const radius = Math.max(Math.hypot(glyph.x, glyph.y), 0.45);
        extend(-radius, -radius);
        extend(radius, radius);
      } else if (focused && kind === "constellation") {
        const docked = dockCondense(glyph.x, glyph.y);
        extend(docked.x, docked.y);
      } else {
        extend(glyph.x, glyph.y);
      }
    }
  }
  return {
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    halfX: Math.max(0.001, (maxX - minX) / 2),
    halfY: Math.max(0.001, (maxY - minY) / 2),
  };
}

export class ThreadPoseResolver {
  private readonly machineExtents = new Map<string, MachineExtent>();

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly strands: number,
    private readonly samples: number,
  ) {}

  machineExtent(kind: MachineKind, focused: boolean): MachineExtent {
    const key = focused ? `${kind}:focused` : kind;
    const cached = this.machineExtents.get(key);
    if (cached !== undefined) return cached;
    const extent = sampledMachineExtent(kind, focused, this.strands, this.samples);
    this.machineExtents.set(key, extent);
    return extent;
  }

  caseDockPose(
    kind: MachineKind,
    caseState: number,
    mobile: boolean,
    rect: DOMRect | null,
    carrier: { x: number; y: number; scale: number },
  ): { x: number; y: number; scale: number } | null {
    if (rect === null) return null;
    const viewportWidth = Math.max(1, window.innerWidth);
    const viewportHeight = Math.max(1, window.innerHeight);
    const state = STATES[caseState];
    const halfHeight = Math.tan(((state.cameraFov + (mobile ? 4 : 0)) * Math.PI) / 360)
      * (state.cameraZ * (mobile ? 1.05 : 1));
    const halfWidth = halfHeight * this.camera.aspect;
    const extent = this.machineExtent(kind, true);
    const centerXPx = rect.left + rect.width / 2;
    const centerYPx = rect.top + rect.height / 2;
    const dockCenterX = ((centerXPx / viewportWidth) * 2 - 1) * halfWidth;
    const dockCenterY = (1 - (centerYPx / viewportHeight) * 2) * halfHeight;
    const frameHalfWidth = (rect.width / viewportWidth) * halfWidth;
    const frameHalfHeight = (rect.height / viewportHeight) * halfHeight;
    const scale = CASE_DOCK_FIT
      * Math.min(frameHalfWidth / extent.halfX, frameHalfHeight / extent.halfY);
    carrier.x = dockCenterX - extent.centerX * scale;
    carrier.y = dockCenterY - extent.centerY * scale;
    carrier.scale = scale;
    return carrier;
  }

  caseMobilePose(
    kind: MachineKind,
    caseState: number,
    carrier: { x: number; y: number; scale: number },
  ): { x: number; y: number; scale: number } {
    const state = STATES[caseState];
    const halfHeight = Math.tan(((state.cameraFov + 4) * Math.PI) / 360) * (state.cameraZ * 1.05);
    const halfWidth = halfHeight * this.camera.aspect;
    const extent = this.machineExtent(kind, true);
    const scale = CASE_MOBILE_FILL * Math.min(halfWidth / extent.halfX, halfHeight / extent.halfY);
    carrier.x = -extent.centerX * scale;
    carrier.y = -extent.centerY * scale;
    carrier.scale = scale;
    return carrier;
  }

  journeyMobilePose(
    stateIndex: number,
    stageRect: DOMRect | null,
    stageOffsetTop: number,
    hasSettledWorkStage: boolean,
    carrier: { x: number; y: number; scale: number },
  ): { x: number; y: number; scale: number } | null {
    if (!VISUAL_LAYOUT.isProjectJourneyState(stateIndex)) return null;
    const machine = machineForState(stateIndex);
    const projectIndex = VISUAL_LAYOUT.projectIndex(stateIndex);
    if (machine === undefined || projectIndex === null) return null;
    const rect = stageRect;
    if (rect === null) return null;
    if (rect.width < 8 || rect.height < 8) return null;
    const viewportWidth = Math.max(1, window.innerWidth);
    const viewportHeight = Math.max(1, window.innerHeight);
    const state = STATES[stateIndex];
    const halfHeight = Math.tan(((state.cameraFov + 4) * Math.PI) / 360) * (state.cameraZ * 1.05);
    const halfWidth = halfHeight * this.camera.aspect;
    const extent = this.machineExtent(machine.kind, machine.focused);
    const centerXPx = rect.left + rect.width / 2;
    const centerYPx = hasSettledWorkStage
      ? stageOffsetTop + rect.height / 2
      : rect.top + rect.height / 2;
    const bandCenterX = ((centerXPx / viewportWidth) * 2 - 1) * halfWidth;
    const bandCenterY = (1 - (centerYPx / viewportHeight) * 2) * halfHeight;
    const bandHalfWidth = (rect.width / viewportWidth) * halfWidth;
    const bandHalfHeight = (rect.height / viewportHeight) * halfHeight;
    const scale = JOURNEY_MOBILE_FILL
      * Math.min(bandHalfWidth / extent.halfX, bandHalfHeight / extent.halfY);
    carrier.x = bandCenterX - extent.centerX * scale;
    carrier.y = bandCenterY - extent.centerY * scale;
    // The overfilled pose may never rise over the band edge into the copy:
    // pin its top at the band top so the excess crops below the fold.
    const bandTopY = bandCenterY + bandHalfHeight;
    const machineTopY = carrier.y + (extent.centerY + extent.halfY) * scale;
    if (machineTopY > bandTopY) carrier.y -= machineTopY - bandTopY;
    carrier.scale = scale;
    return carrier;
  }
}
