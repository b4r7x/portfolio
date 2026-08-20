import type { MachineKind } from "../machines/contract";
import { VISUAL_MANIFEST } from "./visual-state-manifest";

// Reference states that render as project machines instead of ribbon forms.
const MACHINE_REFERENCE_STATES: ReadonlyMap<number, { kind: MachineKind; focused: boolean }> =
  new Map([
    [4, { kind: "diffraction", focused: false }],
    [5, { kind: "relay", focused: false }],
    [6, { kind: "reactor", focused: false }],
    [8, { kind: "diffraction", focused: true }],
    [9, { kind: "relay", focused: true }],
    [10, { kind: "reactor", focused: true }],
    // 2026-07-15 (constellation integration): agent-skills, journey + case.
    // Unfocused = the FIELD, focused = REGISTER (tightened clusters, category
    // labels) — the fig.01 case instrument.
    [11, { kind: "constellation", focused: false }],
    [12, { kind: "constellation", focused: true }],
    [13, { kind: "sedno", focused: false }],
    [14, { kind: "sedno", focused: true }],
  ]);

export function machineForState(state: number): { kind: MachineKind; focused: boolean } | undefined {
  const referenceState = VISUAL_MANIFEST.referenceStateIndices[state];
  if (referenceState === undefined) throw new RangeError(`Unsupported visual state: ${state}`);
  return MACHINE_REFERENCE_STATES.get(referenceState);
}
