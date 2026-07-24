import { describe, expect, it } from "vitest";
import { sampleConstellation } from "./constellation";

describe("constellation visual branches", () => {
  it("renders category registry labels in the sampler field", () => {
    const labelGlyphs = new Set<string>();
    for (let strand = 33; strand < 36; strand += 1) {
      for (let sample = 0; sample < 64; sample += 1) {
        labelGlyphs.add(sampleConstellation(strand, sample, 48, 128, true).glyph);
      }
    }
    expect(labelGlyphs.size).toBeGreaterThan(8);
    expect(labelGlyphs.has("/")).toBe(true);
    expect(sampleConstellation(37, 8, 48, 128, true).glyph).not.toBe(".");
  });
});
