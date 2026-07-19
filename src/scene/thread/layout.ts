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
} as const satisfies Readonly<Record<ProjectVisualKind, number>>;

const CASE_REFERENCE_STATE = {
  diffraction: 8,
  relay: 9,
  reactor: 10,
  constellation: 12,
} as const satisfies Readonly<Record<ProjectVisualKind, number>>;

const CONTACT_REFERENCE_STATE = 7;
// 2026-07-13: diffraction journey (index 4) lowered 0.5/-1.25 -> 0.44/-1.72 —
// at 500x844 the aperture's top arc grazed the SHAPE/BUILT WITH preview facts;
// nuke-skills' clearance (-2.1) is the mobile bar (real-Chrome verified).
// 2026-07-15: reference states 11/12 = the constellation journey/case states
// (agent-skills, project 03). The field is as wide as the relay, so it takes
// the relay's mobile footprint. Work index (state 3) drops 0.5/-1.98 ->
// 0.4/-2.9: the 4-row directory reaches ~672px at 390x844 and the orbit
// sculpture sat on rows 03/04 (m02 evidence).
// 2026-07-17 (user-directed: "ma dużo miejsca a jest mały", second pass "nadal
// za mały"): state 3 back up 0.4/-2.9 -> 0.72/-2.72 — the ONE-stage rebuild
// left ~280px of clear band under the 4-row directory at 390x844; the orbit
// fills it edge-to-edge, its top arc clears row 04 and its bottom bleeds off
// the viewport edge (verified live).
// 2026-07-17 (third pass, user-directed "still too small with dead air"):
// state 3 scale 0.72 -> 1.15 (full-width fill: ~95% of the viewport, left edge
// on the 20px page inset, bleeding off the right and bottom). The scale win is
// unconditional across viewport heights.
// 2026-07-17 (fourth pass): the Y OFFSET -2.72 -> -3.32 is now only the no-DOM
// FALLBACK. A constant world pose can fit one viewport height at a time (the
// directory bottom is px-fixed while the camera scales with height), so at
// -3.32 the orbit rode UP over the "04" project link on short viewports and
// opened dead air on tall ones. thread-organism's update() now seats the orbit
// a measured gap under the live directory rect for state 3 (WORK_INDEX_BAND_GAP
// alignment) — this value only stands when that rect is unmeasurable
// (SSR / mid-boot). It reproduces the -3.32 pose at 390x844, so keep it tuned
// to that primary band.
// 2026-07-16 (M4 mobile backdrop): the case-state rows (indices 8/9/10/12)
// are dead on mobile-case — thread-organism's caseMobilePose supplies final
// world-space endpoints there, bypassing these multipliers. Do not remove
// the rows: the indices are shared with the journey/contact states.
// 2026-07-16 (W2 mobile recomposition): the journey machine rows (4/5/6/11)
// are likewise bypassed on mobile — journeyMobilePose contain-fits each
// machine to its section's reserved stage band. These values remain only as
// the fallback while a band is unmeasurable.
const REFERENCE_MOBILE_SCALES = [0.84, 0.52, 0.52, 1.15, 0.44, 0.36, 0.48, 0.8, 0.52, 0.4, 0.5, 0.38, 0.42] as const;
const REFERENCE_MOBILE_Y_OFFSETS = [0, -1.55, -1.82, -3.32, -1.72, -2, -2.1, 0, 0, 0, 0, -2, 0] as const;
const BASE_TRANSITION_STRENGTHS = [0.34, 1, 0.72] as const;
// 2026-07-16 (jury motion pass): both reactor-adjacent segments ran their
// wire/point bridge pulses at near-full strength, so parking mid-band left a
// dense wire web over the nuke-skills copy column (74-settled-nuke evidence).
// Arriving at nuke-skills (agent-skills → reactor, 4th entry) drops the 0.84
// fallback to 0.62 and the closing reactor → contact segment drops 1 → 0.62,
// keeping the metamorphosis legible while the section's facts and actions
// are on screen.
const PROJECT_TRANSITION_STRENGTHS = [0.82, 0.9, 0.76, 0.62] as const;
const CONTACT_TRANSITION_STRENGTH = 0.62;

export type VisualStateLayout = {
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

export type VisualStateManifest = {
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
