export type MachineKind = "diffraction" | "relay" | "reactor" | "constellation" | "sedno";
export type MachineFlow = 0 | 1 | 2 | 3;
export type MachineSample = {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
  readonly shade: number;
  readonly flow: MachineFlow;
  readonly glyph: string;
};
export type MachineSampler = (
  strand: number,
  sample: number,
  strands: number,
  samples: number,
  focused: boolean,
) => MachineSample;

export function packMachineAux(flow: MachineFlow, shade: number, size: number): number {
  const shadeQ = Math.round(Math.min(1, Math.max(0, shade)) * 9);
  const sizeQ = Math.round(Math.min(4.95, Math.max(0, size)) * 20);
  return flow * 1000 + shadeQ * 100 + sizeQ;
}
