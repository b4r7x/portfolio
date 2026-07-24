import { describe, it, expectTypeOf } from "vitest";
import type { CasePageCapabilities } from "../../../src/cases/controller";
import type {
  CaseHandoffInspection,
  CaseHandoffProgress,
  CaseHandoffProject,
} from "../../../src/cases/handoff";
import type {
  CaseArrivalTransitionRequest,
  CaseTransitionInspection,
  CaseTransitionNodes,
  CaseTransitionResult,
} from "../../../src/cases/transition";
import type {
  EndingControllerInput,
  EndingControllerSnapshot,
} from "../../../src/scene/ending/controller";
import type { IntroStartContext } from "../../../src/scene/intro";
import type {
  JourneyFrame,
  JourneyUpdate,
  JourneyViewport,
} from "../../../src/scene/journey/controller";
import type { AtomicOrbit } from "../../../src/scene/thread/atomic-field";
import type { DeerFragment } from "../../../src/scene/thread/deer-field";

type SpecDeclaredPublicContracts = readonly [
  CasePageCapabilities,
  CaseTransitionResult,
  CaseTransitionNodes,
  CaseArrivalTransitionRequest,
  CaseTransitionInspection,
  CaseHandoffProgress,
  CaseHandoffProject,
  CaseHandoffInspection,
  IntroStartContext,
  JourneyViewport,
  JourneyUpdate,
  JourneyFrame,
  EndingControllerInput,
  EndingControllerSnapshot,
  AtomicOrbit,
  DeerFragment,
];

describe("repository path structure", () => {
  it("exports spec-declared public contracts", () => {
    expectTypeOf<SpecDeclaredPublicContracts>().toExtend<readonly unknown[]>();
  });
});
