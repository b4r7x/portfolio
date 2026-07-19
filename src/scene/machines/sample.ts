import type { MachineKind, MachineSample, MachineSampler } from "./contract";
import { sampleConstellation } from "./constellation";
import { sampleDiffraction } from "./diffraction";
import { sampleReactor } from "./reactor";
import { sampleRelay } from "./relay";

export const LANE_MIN = -3.6;
export const LANE_SPAN = 5.8;
export const RETURN_MAX = 1.55;
export const RETURN_SPAN = 5.15;

const SAMPLERS = {
  diffraction: sampleDiffraction,
  relay: sampleRelay,
  reactor: sampleReactor,
  constellation: sampleConstellation,
} satisfies Readonly<Record<MachineKind, MachineSampler>>;

export function sampleMachine(
  kind: MachineKind,
  focused: boolean,
  strand: number,
  sample: number,
  strands: number,
  samples: number,
): MachineSample {
  return SAMPLERS[kind](strand, sample, strands, samples, focused);
}
