import { Group, Vector2 } from "three";
import { describe, expect, it } from "vitest";
import type { ThreadFrame } from "./frame-resolution";
import type { MobileDockingLayout } from "./mobile-docking";
import { ThreadPlacement, type ThreadPlacementFrame } from "./placement";
import { MOBILE_SCALES, STATES, WORK_INDEX_BAND_GAP_PX } from "./state-catalog";
import type { FloatTargetTexture } from "../targets";

describe("work-index seat", () => {
  const STRANDS = 1;
  const SAMPLES = 2;
  const VIEWPORT_HEIGHT = 844;
  const DIRECTORY_BOTTOM = 456;
  const STATE_TOP = 2;

  // A target texture whose state-3 rows all sit at hypot(y, z) = STATE_TOP,
  // so the placement's envelope radius is exact and the seat target is
  // derivable in the test.
  function targetTextureStub(): FloatTargetTexture {
    const stateSize = STRANDS * 2 * SAMPLES * 4;
    const data = new Float32Array(stateSize * 4);
    for (let offset = stateSize * 3; offset < stateSize * 4; offset += 4) {
      data[offset + 1] = STATE_TOP;
    }
    return { image: { data } } as unknown as FloatTargetTexture;
  }

  function workBeatFrame(time: number): ThreadFrame {
    return {
      statePosition: 3,
      pointer: new Vector2(),
      mobile: true,
      time,
      motionTime: 0,
      motionEnabled: true,
      caseView: { kind: "index" },
      beatHolds: { about: 0, instrument: 0, work: 1 },
    };
  }

  function workBeatPlacement(): ThreadPlacementFrame {
    const state = STATES[3];
    return {
      from: state,
      to: state,
      fromIndex: 3,
      toIndex: 3,
      mix: 0,
      fromX: state.x,
      fromY: state.y,
      fromScale: state.scale,
      toX: state.x,
      toY: state.y,
      toScale: state.scale,
      fromPosed: false,
      toPosed: false,
      responsiveScale: MOBILE_SCALES[3],
      responsiveX: 0.42,
      loomXDamp: 1,
      motionTime: 0,
      geometryMorph: 0,
      diffWeight: 0,
      relayWeight: 0,
      nukeWeight: 0,
    };
  }

  function seatTarget(root: Group): number {
    const state = STATES[3];
    const halfHeight = Math.tan(((state.cameraFov + 4) * Math.PI) / 360)
      * (state.cameraZ * 1.05);
    const clearPx = DIRECTORY_BOTTOM + WORK_INDEX_BAND_GAP_PX;
    const clearY = (1 - (clearPx / VIEWPORT_HEIGHT) * 2) * halfHeight;
    return clearY - STATE_TOP * root.scale.y;
  }

  function workDocking(): MobileDockingLayout {
    return {
      profileBottom: null,
      instrumentBottom: null,
      workDirectoryBottom: DIRECTORY_BOTTOM,
      viewportHeight: VIEWPORT_HEIGHT,
      caseFrame: null,
      journeyFromState: 3,
      journeyFromFrame: null,
      journeyFromOffset: 0,
      journeyToState: 4,
      journeyToFrame: null,
      journeyToOffset: 0,
      hasSettledWorkStage: true,
    };
  }

  // Regression (2026-08-18): the eased seat used to damp the POSITION, which
  // apply() re-derives from the raw pose every frame, so only one damp step
  // ever survived and the held beat rested ~130px below its seat with the
  // silhouette cut at the fold. The persistent applied offset must converge
  // on the envelope-top-at-clear-line target across a held run of frames.
  it("converges the held work beat onto the clear line under eased motion", () => {
    const root = new Group();
    const placement = new ThreadPlacement(root, targetTextureStub(), STRANDS, SAMPLES);
    const docking = workDocking();
    const placementFrame = workBeatPlacement();
    for (let frameIndex = 0; frameIndex < 240; frameIndex += 1) {
      placement.apply(workBeatFrame(frameIndex / 60), docking, 1, placementFrame);
    }
    expect(root.position.y).toBeCloseTo(seatTarget(root), 3);
  });

  it("seats immediately when motion is disabled", () => {
    const root = new Group();
    const placement = new ThreadPlacement(root, targetTextureStub(), STRANDS, SAMPLES);
    const docking = workDocking();
    const placementFrame = workBeatPlacement();
    const frame: ThreadFrame = { ...workBeatFrame(0), motionEnabled: false };
    placement.apply(frame, docking, 1, placementFrame);
    placement.apply({ ...frame, time: 1 / 60 }, docking, 1, placementFrame);
    expect(root.position.y).toBeCloseTo(seatTarget(root), 5);
  });
});
