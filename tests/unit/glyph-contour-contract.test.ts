import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = [
  "../../src/experience/main.ts",
  "../../src/experience/thread-organism.ts",
  "../../src/experience/pixel-trail-pass.ts",
].map((path) => readFileSync(new URL(path, import.meta.url), "utf8")).join("\n");

describe("glyph contour source contract", () => {
  it("contains no rectangle or vertex-wrap readability path", () => {
    for (const forbidden of [
      "wrapCopy",
      "aWrapWeight",
      "uWrapStrength",
      "uCopyRect",
      "uCopyFieldStrength",
      "setCopyField",
      "copyRect",
    ]) {
      expect(source, `found forbidden Phase B state: ${forbidden}`).not.toContain(forbidden);
    }
  });
});
