import { describe, expect, test } from "vitest";
import { MATERIAL_PREVIEW_MODES, isMaterialPreviewMode } from "./material-preview";

describe("isMaterialPreviewMode", () => {
  test("accepts every published preview mode", () => {
    for (const mode of MATERIAL_PREVIEW_MODES) {
      expect(isMaterialPreviewMode(mode)).toBe(true);
    }
  });

  test("rejects a misspelled or unpublished mode", () => {
    expect(isMaterialPreviewMode("ponits")).toBe(false);
    expect(isMaterialPreviewMode("dissolve")).toBe(false);
  });

  test("rejects non-string event details", () => {
    expect(isMaterialPreviewMode(null)).toBe(false);
    expect(isMaterialPreviewMode(undefined)).toBe(false);
    expect(isMaterialPreviewMode(2)).toBe(false);
    expect(isMaterialPreviewMode({ mode: "solid" })).toBe(false);
  });
});
