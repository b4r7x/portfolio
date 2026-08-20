import type { ProjectVisualKind } from "../../shared/projects";

export const STATIC_JOURNEY_STATE_COUNT = 4;

const BASE_JOURNEY_PHRASES = [
  "{B4R7X/THREAD/}",
  "SOURCE/BUILD/OPEN/",
  "SOLID/WIRE/POINT/",
  "SELECTED/WORK/",
] as const;
const CONTACT_PHRASE = "EMAIL/GITHUB/_/";

const JOURNEY_REFERENCE_STATE = {
  diffraction: 4,
  relay: 5,
  reactor: 6,
  constellation: 11,
  sedno: 13,
} as const satisfies Readonly<Record<ProjectVisualKind, number>>;

const CASE_REFERENCE_STATE = {
  diffraction: 8,
  relay: 9,
  reactor: 10,
  constellation: 12,
  sedno: 14,
} as const satisfies Readonly<Record<ProjectVisualKind, number>>;

const CONTACT_REFERENCE_STATE = 7;
// REFERENCE_MOBILE_SCALES/Y_OFFSETS are indexed by visual state and act only as
// the no-DOM fallback used while a section's reserved band is unmeasurable (SSR
// or mid-boot). On mobile the live organism measures each band and seats the
// machine against it: journey machine rows (4/5/6/11/13) are supplied by
// journeyMobilePose, case rows (8/9/10/12/14) by caseMobilePose, and work index
// (state 3) is seated a measured gap (WORK_INDEX_BAND_GAP_PX) under the live
// directory rect. Keep every row: the indices are shared across the journey,
// contact, and case states.
const REFERENCE_MOBILE_SCALES = [0.84, 0.52, 0.52, 1.15, 0.44, 0.36, 0.48, 0.8, 0.52, 0.4, 0.5, 0.38, 0.42, 0.38, 0.42] as const;
const REFERENCE_MOBILE_Y_OFFSETS = [0, -1.55, -1.82, -3.32, -1.72, -2, -2.1, 0, 0, 0, 0, -2, 0, -2, 0] as const;
const BASE_TRANSITION_STRENGTHS = [0.34, 1, 0.72] as const;
// The reactor-adjacent segments -- arrival at the reactor (4th project
// entry), the reactor -> spine hand-off, and the closing spine -> contact
// segment -- run their wire/point bridge at reduced strength so the
// metamorphosis stays legible while the section's copy and actions are on
// screen.
const PROJECT_TRANSITION_STRENGTHS = [0.82, 0.9, 0.76, 0.62, 0.68] as const;
const CONTACT_TRANSITION_STRENGTH = 0.62;

type VisualStateLayout = {
  readonly kinds: readonly ProjectVisualKind[];
  readonly contactState: number;
  readonly journeyStateCount: number;
  readonly stateCount: number;
  journeyState(projectIndex: number): number;
  caseState(projectIndex: number): number;
  projectIndex(state: number): number | null;
  isProjectJourneyState(state: number): boolean;
};

type VisualProject = {
  readonly visual: {
    readonly kind: ProjectVisualKind;
    readonly phrase: string;
    readonly casePhrase: string;
  };
};

type VisualStateManifest = {
  readonly layout: VisualStateLayout;
  readonly phrases: readonly string[];
  readonly referenceStateIndices: readonly number[];
  readonly mobileScales: readonly number[];
  readonly mobileYOffsets: readonly number[];
  readonly transitionStrengths: readonly number[];
  statesForKind(kind: ProjectVisualKind): readonly number[];
};

function checkedProjectIndex(index: number, count: number): number {
  if (!Number.isInteger(index) || index < 0 || index >= count) {
    throw new RangeError(`Unsupported project index: ${index}`);
  }
  return index;
}

export function createVisualStateLayout(
  kinds: readonly ProjectVisualKind[],
): VisualStateLayout {
  const contactState = STATIC_JOURNEY_STATE_COUNT + kinds.length;
  const journeyStateCount = contactState + 1;
  const stateCount = journeyStateCount + kinds.length;

  return {
    kinds,
    contactState,
    journeyStateCount,
    stateCount,
    journeyState(projectIndex) {
      return STATIC_JOURNEY_STATE_COUNT + checkedProjectIndex(projectIndex, kinds.length);
    },
    caseState(projectIndex) {
      return journeyStateCount + checkedProjectIndex(projectIndex, kinds.length);
    },
    projectIndex(state) {
      if (state >= STATIC_JOURNEY_STATE_COUNT && state < contactState) {
        return state - STATIC_JOURNEY_STATE_COUNT;
      }
      if (state >= journeyStateCount && state < stateCount) {
        return state - journeyStateCount;
      }
      return null;
    },
    isProjectJourneyState(state) {
      return state >= STATIC_JOURNEY_STATE_COUNT && state < contactState;
    },
  };
}

export function expandVisualStateValues<T>(
  referenceValues: readonly T[],
  referenceStateIndices: readonly number[],
): readonly T[] {
  return referenceStateIndices.map((referenceState) => {
    const value = referenceValues[referenceState];
    if (value === undefined) {
      throw new RangeError(`Missing reference visual state: ${referenceState}`);
    }
    return value;
  });
}

export function createVisualStateManifest(
  projects: readonly VisualProject[],
): VisualStateManifest {
  const layout = createVisualStateLayout(projects.map((project) => project.visual.kind));
  const referenceStateIndices = [
    0,
    1,
    2,
    3,
    ...projects.map((project) => JOURNEY_REFERENCE_STATE[project.visual.kind]),
    CONTACT_REFERENCE_STATE,
    ...projects.map((project) => CASE_REFERENCE_STATE[project.visual.kind]),
  ];
  const statesByKind: Record<ProjectVisualKind, number[]> = {
    diffraction: [],
    relay: [],
    reactor: [],
    constellation: [],
    sedno: [],
  };

  projects.forEach((project, projectIndex) => {
    statesByKind[project.visual.kind].push(
      layout.journeyState(projectIndex),
      layout.caseState(projectIndex),
    );
  });

  return {
    layout,
    phrases: [
      ...BASE_JOURNEY_PHRASES,
      ...projects.map((project) => project.visual.phrase),
      CONTACT_PHRASE,
      ...projects.map((project) => project.visual.casePhrase),
    ],
    referenceStateIndices,
    mobileScales: expandVisualStateValues(
      REFERENCE_MOBILE_SCALES,
      referenceStateIndices,
    ),
    mobileYOffsets: expandVisualStateValues(
      REFERENCE_MOBILE_Y_OFFSETS,
      referenceStateIndices,
    ),
    transitionStrengths: [
      ...BASE_TRANSITION_STRENGTHS,
      ...projects.map((_, projectIndex) => (
        PROJECT_TRANSITION_STRENGTHS[projectIndex] ?? 0.84
      )),
      CONTACT_TRANSITION_STRENGTH,
    ],
    statesForKind(kind) {
      return statesByKind[kind];
    },
  };
}
