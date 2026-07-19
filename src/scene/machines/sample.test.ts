import { describe, expect, test } from "vitest";
import type { MachineKind, MachineSample } from "./contract";
import { sampleMachine } from "./sample";

type MachineRecord = Readonly<{
  kind: MachineKind;
  focused: boolean;
  strand: number;
  sample: number;
  result: MachineSample;
}>;

const RECORDS: readonly (readonly [MachineKind, boolean, number, number, MachineSample])[] = [
  ["diffraction",false,0,0,{"x":0.62,"y":0,"z":-1.9,"size":0.68,"shade":1,"flow":3,"glyph":"~"}],
  ["diffraction",false,23,63,{"x":-0.3004575630192768,"y":1.6239792616124962,"z":-0.8341463414634145,"size":1.2690243902439025,"shade":0.8317073170731707,"flow":3,"glyph":">"}],
  ["diffraction",false,47,127,{"x":3.2837110584107503,"y":2.541277027169345,"z":0,"size":0.4,"shade":0,"flow":0,"glyph":"."}],
  ["diffraction",true,0,0,{"x":0.72,"y":0,"z":-1.9,"size":0.7344,"shade":1,"flow":3,"glyph":"~"}],
  ["diffraction",true,23,63,{"x":-0.37413807539694427,"y":2.022223935116149,"z":-0.8341463414634145,"size":1.3705463414634147,"shade":0.8317073170731707,"flow":3,"glyph":">"}],
  ["diffraction",true,47,127,{"x":3.2837110584107503,"y":2.541277027169345,"z":0,"size":0.4,"shade":0,"flow":0,"glyph":"."}],
  ["relay",false,0,0,{"x":-3.6,"y":2.04,"z":0,"size":1.2,"shade":1,"flow":0,"glyph":"0"}],
  ["relay",false,23,63,{"x":-1.7420000498648733,"y":0.6661339813843372,"z":0,"size":0.4,"shade":0,"flow":0,"glyph":"."}],
  ["relay",false,47,127,{"x":2.1999999999999997,"y":-1.5,"z":0,"size":0.4,"shade":0,"flow":0,"glyph":"."}],
  ["relay",true,0,0,{"x":-3.6,"y":2.04,"z":0,"size":1.2,"shade":1,"flow":0,"glyph":"0"}],
  ["relay",true,23,63,{"x":-1.7420000498648733,"y":0.6661339813843372,"z":0,"size":0.4,"shade":0,"flow":0,"glyph":"."}],
  ["relay",true,47,127,{"x":2.1999999999999997,"y":-1.5,"z":0,"size":0.4,"shade":0,"flow":0,"glyph":"."}],
  ["reactor",false,0,0,{"x":0.4038281249999999,"y":0.6994508300252756,"z":0.025688124937005345,"size":1.1,"shade":1,"flow":0,"glyph":"#"}],
  ["reactor",false,23,63,{"x":2.411395912286576,"y":-0.03945989494606805,"z":0.01472899902611971,"size":1.1,"shade":1,"flow":0,"glyph":"#"}],
  ["reactor",false,47,127,{"x":3.5307460038353584,"y":-1.6832075014306656,"z":0,"size":0.4,"shade":0,"flow":0,"glyph":"."}],
  ["reactor",true,0,0,{"x":0.5238281249999999,"y":0.9072969269335408,"z":0.025688124937005345,"size":1.1,"shade":1,"flow":0,"glyph":"#"}],
  ["reactor",true,23,63,{"x":2.651363785384871,"y":-0.04338671053642507,"z":0.01472899902611971,"size":1.1,"shade":1,"flow":0,"glyph":"#"}],
  ["reactor",true,47,127,{"x":3.5307460038353584,"y":-1.6832075014306656,"z":0,"size":0.4,"shade":0,"flow":0,"glyph":"."}],
  ["constellation",false,0,0,{"x":-2.55,"y":0.35,"z":0.06,"size":1.3,"shade":1,"flow":0,"glyph":"#"}],
  ["constellation",false,23,63,{"x":2.80794284269764,"y":-0.8628139390337668,"z":0,"size":0.4,"shade":0,"flow":0,"glyph":"."}],
  ["constellation",false,47,127,{"x":2.942199622058728,"y":0.49291548975827687,"z":0,"size":0.4,"shade":0,"flow":0,"glyph":"."}],
  ["constellation",true,0,0,{"x":-2.55,"y":0.35,"z":0.06,"size":1.56,"shade":1,"flow":0,"glyph":"#"}],
  ["constellation",true,23,63,{"x":2.766223995955339,"y":-0.9255879029294547,"z":0,"size":0.4,"shade":0,"flow":0,"glyph":"."}],
  ["constellation",true,47,127,{"x":2.942199622058728,"y":0.49291548975827687,"z":0,"size":0.4,"shade":0,"flow":0,"glyph":"."}],
];

const EXPECTED: readonly MachineRecord[] = RECORDS.map(
  ([kind, focused, strand, sample, result]) => ({ kind, focused, strand, sample, result }),
);

describe("machine samplers", () => {
  test("machine samplers preserve pre-split samples", () => {
    const actual = EXPECTED.map(({ kind, focused, strand, sample }) => ({
      kind,
      focused,
      strand,
      sample,
      result: sampleMachine(kind, focused, strand, sample, 48, 128),
    }));
    expect(actual).toEqual(EXPECTED);
  });
});
