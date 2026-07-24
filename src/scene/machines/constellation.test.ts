import { describe, expect, it } from "vitest";
import { sampleConstellation } from "./constellation";

describe("constellation sampler coverage", () => {
  it("samples registry labels and spokes beyond the hub glyph", () => {
    const glyphs = new Set<string>();
    for (let strand = 0; strand < 48; strand += 1) {
      for (let sample = 0; sample < 128; sample += 1) {
        const result = sampleConstellation(strand, sample, 48, 128, false);
        if (result.glyph !== ".") glyphs.add(result.glyph);
      }
    }
    expect(glyphs.has("#")).toBe(true);
    expect(glyphs.size).toBeGreaterThan(12);
  });
});
