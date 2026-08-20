import type { MachineKind, MachineSample, MachineSampler } from "./contract";
import { sampleConstellation } from "./constellation";
import { sampleDiffraction } from "./diffraction";
import { sampleReactor } from "./reactor";
import { sampleRelay } from "./relay";
import { sampleSedno } from "./sedno";

const SAMPLERS = {
  diffraction: sampleDiffraction,
  relay: sampleRelay,
  reactor: sampleReactor,
  constellation: sampleConstellation,
  sedno: sampleSedno,
} satisfies Readonly<Record<MachineKind, MachineSampler>>;

function rejectSamplerPointsOutsideGrid(
  strand: number,
  sample: number,
  strands: number,
  samples: number,
): void {
  if (
    strand < 0
    || sample < 0
    || strand >= strands
    || sample >= samples
  ) {
    throw new RangeError("sampler point outside the grid");
  }
}

export function sampleMachine(
  kind: MachineKind,
  focused: boolean,
  strand: number,
  sample: number,
  strands: number,
  samples: number,
): MachineSample {
  rejectSamplerPointsOutsideGrid(strand, sample, strands, samples);
  return SAMPLERS[kind](strand, sample, strands, samples, focused);
}
