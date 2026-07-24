import { describe, expect, it } from "vitest";
import { packMachineAux, type MachineFlow } from "./contract";

function decodeMachineAux(packed: number): {
  readonly flow: number;
  readonly shade: number;
  readonly size: number;
} {
  const flowMode = Math.floor(packed / 1000);
  const rest = packed - flowMode * 1000;
  const shadeQ = Math.floor(rest / 100);
  return {
    flow: flowMode,
    shade: shadeQ / 9,
    size: (rest - shadeQ * 100) * 0.05,
  };
}

describe("machine sample wire format", () => {
  it("preserves CPU-to-GLSL scale agreement", () => {
    const cases: readonly (readonly [MachineFlow, number, number])[] = [
      [0, 0, 0],
      [0, 1, 4.95],
      [3, 0.33, 1.2],
      [2, 0.8317073170731707, 1.2690243902439025],
    ];
    for (const [flow, shade, size] of cases) {
      const packed = packMachineAux(flow, shade, size);
      const decoded = decodeMachineAux(packed);
      expect(decoded.flow).toBe(flow);
      expect(decoded.shade).toBeCloseTo(Math.round(Math.min(1, Math.max(0, shade)) * 9) / 9, 5);
      expect(decoded.size).toBeCloseTo(
        Math.round(Math.min(4.95, Math.max(0, size)) * 20) * 0.05,
        5,
      );
    }
  });
});
