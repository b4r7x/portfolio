import { beforeEach, describe, expect, it, vi } from "vitest";
import { sampleMachine } from "../machines/sample";
import { machineForState } from "./machine-state";
import { VISUAL_MANIFEST } from "./visual-state-manifest";
import { createThreadTargets } from "./targets";

function canvasContext() {
  return {
    clearRect: vi.fn(),
    fillText: vi.fn(),
    strokeRect: vi.fn(),
    fillRect: vi.fn(),
    font: "",
    textAlign: "left",
    textBaseline: "top",
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 0,
  };
}

function stubDocumentCanvas(): void {
  vi.stubGlobal("document", {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => canvasContext(),
    }),
  });
}

// Independent decode of the documented atlas order (see GLYPHS in targets.ts):
// A–Z occupy 0–25, 0–9 occupy 26–35, then the symbol run. Decoding the packed
// byte back to a character lets the test assert the glyph a cell renders, not
// merely that its index is in range.
const ATLAS = [
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  ..."0123456789",
  " ", "[", "]", "{", "}", "<", ">", "(", ")", "/", "\\",
  "*", "+", "-", "_", "|", "=", ":", ".", "#", "☐", ",", ";",
  "!", "&", "·", "~", "%",
];

describe("createThreadTargets", () => {
  beforeEach(() => {
    stubDocumentCanvas();
  });

  it("packs each state's glyphs onto the state-strand-sample lattice", () => {
    const strands = 2;
    const samples = 3;
    const { glyphTargetTexture } = createThreadTargets(strands, samples);
    expect(glyphTargetTexture.image.width).toBe(samples);
    expect(glyphTargetTexture.image.height).toBe(strands);
    expect(glyphTargetTexture.image.depth).toBe(VISUAL_MANIFEST.layout.stateCount);

    const data = glyphTargetTexture.image.data as Uint8Array;
    const glyphAt = (state: number, strand: number, sample: number): string =>
      ATLAS[data[(state * strands + strand) * samples + sample]];

    // A ribbon (phrase) state renders its phrase, walked (sample + strand*3)
    // across the lattice. State 0 is the always-present base journey phrase.
    const phraseState = 0;
    expect(machineForState(phraseState)).toBeUndefined();
    const phrase = VISUAL_MANIFEST.phrases[phraseState];
    for (let strand = 0; strand < strands; strand += 1) {
      for (let sample = 0; sample < samples; sample += 1) {
        const expected = phrase[(sample + strand * 3) % phrase.length];
        expect(glyphAt(phraseState, strand, sample)).toBe(expected);
      }
    }

    // A different phrase state must not read state 0's row: its first cell
    // carries its own phrase's first glyph.
    const secondPhraseState = 1;
    expect(machineForState(secondPhraseState)).toBeUndefined();
    expect(glyphAt(secondPhraseState, 0, 0)).toBe(VISUAL_MANIFEST.phrases[secondPhraseState][0]);

    // A machine state renders its sampler's glyphs, not its phrase — state 4 is
    // the first project's journey machine.
    const machineState = 4;
    const machine = machineForState(machineState);
    if (machine === undefined) throw new Error("State 4 is expected to be a machine state.");
    for (let strand = 0; strand < strands; strand += 1) {
      for (let sample = 0; sample < samples; sample += 1) {
        const expected = sampleMachine(
          machine.kind,
          machine.focused,
          strand,
          sample,
          strands,
          samples,
        ).glyph;
        expect(glyphAt(machineState, strand, sample)).toBe(expected);
      }
    }

    vi.unstubAllGlobals();
  });
});
