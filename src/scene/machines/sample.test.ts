import { describe, expect, test } from "vitest";
import type { MachineKind, MachineSample } from "./contract";
import { sampleMachine } from "./sample";

const GLYPH_ALPHABET = new Set(
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 []{}<>()/\\*+-_|=:.#☐,;!&·~%".split(""),
);

type SampleCase = readonly [boolean, number, number, MachineSample];

const MACHINE_KINDS = [
  "diffraction",
  "relay",
  "reactor",
  "constellation",
  "sedno",
] as const satisfies readonly MachineKind[];

const RECORDS_BY_KIND = {
  diffraction: [
    [false, 0, 0, { x: 0.62, y: 0, z: -1.9, size: 0.68, shade: 1, flow: 3, glyph: "~" }],
    [false, 23, 63, { x: -0.3004575630192768, y: 1.6239792616124962, z: -0.8341463414634145, size: 1.2690243902439025, shade: 0.8317073170731707, flow: 3, glyph: ">" }],
    [false, 47, 127, { x: 3.2837110584107503, y: 2.541277027169345, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
    [true, 0, 0, { x: 0.72, y: 0, z: -1.9, size: 0.7344, shade: 1, flow: 3, glyph: "~" }],
    [true, 23, 63, { x: -0.37413807539694427, y: 2.022223935116149, z: -0.8341463414634145, size: 1.3705463414634147, shade: 0.8317073170731707, flow: 3, glyph: ">" }],
    [true, 47, 127, { x: 3.2837110584107503, y: 2.541277027169345, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
  ],
  relay: [
    [false, 0, 0, { x: -3.6, y: 2.04, z: 0, size: 1.2, shade: 1, flow: 0, glyph: "0" }],
    [false, 23, 63, { x: -1.7420000498648733, y: 0.6661339813843372, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
    [false, 47, 127, { x: 2.1999999999999997, y: -1.5, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
    [true, 0, 0, { x: -3.6, y: 2.04, z: 0, size: 1.2, shade: 1, flow: 0, glyph: "0" }],
    [true, 23, 63, { x: -1.7420000498648733, y: 0.6661339813843372, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
    [true, 47, 127, { x: 2.1999999999999997, y: -1.5, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
  ],
  reactor: [
    [false, 0, 0, { x: 0.4038281249999999, y: 0.6994508300252756, z: 0.025688124937005345, size: 1.1, shade: 1, flow: 0, glyph: "#" }],
    [false, 23, 63, { x: 2.411395912286576, y: -0.03945989494606805, z: 0.01472899902611971, size: 1.1, shade: 1, flow: 0, glyph: "#" }],
    [false, 47, 127, { x: 3.5307460038353584, y: -1.6832075014306656, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
    [true, 0, 0, { x: 0.5238281249999999, y: 0.9072969269335408, z: 0.025688124937005345, size: 1.1, shade: 1, flow: 0, glyph: "#" }],
    [true, 23, 63, { x: 2.651363785384871, y: -0.04338671053642507, z: 0.01472899902611971, size: 1.1, shade: 1, flow: 0, glyph: "#" }],
    [true, 47, 127, { x: 3.5307460038353584, y: -1.6832075014306656, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
  ],
  constellation: [
    [false, 0, 0, { x: -2.55, y: 0.35, z: 0.06, size: 1.3, shade: 1, flow: 0, glyph: "#" }],
    [false, 23, 63, { x: 2.80794284269764, y: -0.8628139390337668, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
    [false, 47, 127, { x: 2.942199622058728, y: 0.49291548975827687, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
    [true, 0, 0, { x: -2.55, y: 0.35, z: 0.06, size: 1.56, shade: 1, flow: 0, glyph: "#" }],
    [true, 23, 63, { x: 2.766223995955339, y: -0.9255879029294547, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
    [true, 47, 127, { x: 2.942199622058728, y: 0.49291548975827687, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
  ],
  sedno: [
    [false, 0, 0, { x: 0, y: 2.7, z: 0, size: 0.78, shade: 0.62, flow: 0, glyph: "|" }],
    [false, 23, 63, { x: 0.9, y: -1.55, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
    [false, 47, 127, { x: 1.43813072796911, y: 1.4995794504182411, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
    [true, 0, 0, { x: 0, y: 2.7, z: 0, size: 0.78, shade: 0.62, flow: 0, glyph: "|" }],
    [true, 23, 63, { x: 0.9, y: -1.55, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
    [true, 47, 127, { x: 1.43813072796911, y: 1.4995794504182411, z: 0, size: 0.4, shade: 0, flow: 0, glyph: "." }],
  ],
} as const satisfies Readonly<Record<MachineKind, readonly SampleCase[]>>;

const STRANDS = 48;
const SAMPLES = 128;

describe("machine samplers", () => {
  test("machine samplers preserve pre-split samples", () => {
    const actual = MACHINE_KINDS.flatMap((kind) =>
      RECORDS_BY_KIND[kind].map(([focused, strand, sample]) => ({
        kind,
        focused,
        strand,
        sample,
        result: sampleMachine(kind, focused, strand, sample, STRANDS, SAMPLES),
      })),
    );
    const expected = MACHINE_KINDS.flatMap((kind) =>
      RECORDS_BY_KIND[kind].map(([focused, strand, sample, result]) => ({
        kind,
        focused,
        strand,
        sample,
        result,
      })),
    );
    expect(actual).toEqual(expected);
  });

  test("discovers every machine kind", () => {
    expect(Object.keys(RECORDS_BY_KIND)).toEqual(MACHINE_KINDS);
    for (const kind of MACHINE_KINDS) {
      expect(RECORDS_BY_KIND[kind].length).toBeGreaterThan(0);
    }
  });

  test("rejects sampler points outside the grid", () => {
    expect(() => sampleMachine("relay", false, -1, 0, STRANDS, SAMPLES)).toThrow(
      /outside the grid/u,
    );
    expect(() => sampleMachine("relay", false, STRANDS, 0, STRANDS, SAMPLES)).toThrow(
      /outside the grid/u,
    );
    expect(() => sampleMachine("relay", false, 0, SAMPLES, STRANDS, SAMPLES)).toThrow(
      /outside the grid/u,
    );
  });

  test("keeps every sampler grid point finite and atlas-safe", { timeout: 20_000 }, () => {
    const invalidSamples: Array<{
      kind: MachineKind;
      focused: boolean;
      strand: number;
      sample: number;
      result: MachineSample;
      invariant: string;
    }> = [];
    for (const kind of MACHINE_KINDS) {
      for (const focused of [false, true]) {
        for (let strand = 0; strand < STRANDS; strand += 1) {
          for (let sample = 0; sample < SAMPLES; sample += 1) {
            const result = sampleMachine(kind, focused, strand, sample, STRANDS, SAMPLES);
            const hasValidFlow =
              result.flow === 0 || result.flow === 1 || result.flow === 2 || result.flow === 3;
            const point = { kind, focused, strand, sample, result };
            if (!Number.isFinite(result.x)) invalidSamples.push({ ...point, invariant: "x finite" });
            if (!Number.isFinite(result.y)) invalidSamples.push({ ...point, invariant: "y finite" });
            if (!Number.isFinite(result.z)) invalidSamples.push({ ...point, invariant: "z finite" });
            if (!Number.isFinite(result.size) || result.size <= 0) {
              invalidSamples.push({ ...point, invariant: "size > 0 and finite" });
            }
            if (!Number.isFinite(result.shade) || result.shade < 0) {
              invalidSamples.push({ ...point, invariant: "shade >= 0 and finite" });
            }
            if (!Number.isFinite(result.shade) || result.shade > 1) {
              invalidSamples.push({ ...point, invariant: "shade <= 1 and finite" });
            }
            if (!hasValidFlow) invalidSamples.push({ ...point, invariant: "flow in [0, 1, 2, 3]" });
            if (!GLYPH_ALPHABET.has(result.glyph)) {
              invalidSamples.push({ ...point, invariant: "glyph in atlas alphabet" });
            }
          }
        }
      }
    }
    expect(invalidSamples).toEqual([]);
  });
});
