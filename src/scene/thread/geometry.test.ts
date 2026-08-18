import { describe, expect, it } from "vitest";
import { createThreadGeometry } from "./geometry";
import { THREAD_SHADER_SOURCES } from "./shaders";

function shaderAttributes(fragment: string): Set<string> {
  const names = new Set<string>();
  for (const match of fragment.matchAll(/\bin float (a[A-Za-z]+);/gu)) {
    if (match[1] !== undefined) names.add(match[1]);
  }
  return names;
}

function shaderUniforms(fragment: string): Set<string> {
  const names = new Set<string>();
  for (const match of fragment.matchAll(/\buniform\s+[\w]+\s+(u[A-Za-z]+);/gu)) {
    if (match[1] !== undefined) names.add(match[1]);
  }
  return names;
}

describe("thread geometry shader ABI", () => {
  it("preserves geometry attribute ABI with thread vertex shaders", () => {
    const { surfaceGeometry, wireGeometry, pointGeometry } = createThreadGeometry(4, 8);
    const surfaceAttrs = new Set(
      Object.keys(surfaceGeometry.attributes).filter((name) => name !== "position"),
    );
    const wireAttrs = new Set(
      Object.keys(wireGeometry.attributes).filter((name) => name !== "position"),
    );
    const pointAttrs = new Set(
      Object.keys(pointGeometry.attributes).filter((name) => name !== "position"),
    );

    expect(surfaceAttrs).toEqual(new Set(["aSample", "aRow", "aDelay", "aRank"]));
    expect(wireAttrs).toEqual(
      new Set([
        "aSample",
        "aRow",
        "aDelay",
        "aRank",
        "aPartnerSample",
        "aPartnerRow",
        "aPartnerDelay",
      ]),
    );
    expect(pointAttrs).toEqual(new Set(["aSample", "aStrand", "aDelay", "aRank", "aScale"]));

    const surfaceShader = THREAD_SHADER_SOURCES.ribbonVertex;
    const wireShader = THREAD_SHADER_SOURCES.wireVertex;
    const pointShader = THREAD_SHADER_SOURCES.pointVertex;

    for (const attribute of surfaceAttrs) {
      expect(shaderAttributes(surfaceShader).has(attribute)).toBe(true);
    }
    for (const attribute of wireAttrs) {
      expect(shaderAttributes(wireShader).has(attribute)).toBe(true);
    }
    for (const attribute of pointAttrs) {
      expect(shaderAttributes(pointShader).has(attribute)).toBe(true);
    }
  });

  // One sprite carries two marks: a disc that only has to read as one point
  // among many, and a glyph that has to read as its character. A phone needs
  // the disc far smaller than the sprite and the glyph as large as it can get,
  // so the disc is sized in the fragment stage. Moving that uniform onto
  // gl_PointSize would tie the two together again and take the characters down
  // with the disc.
  it("sizes the disc inside the sprite, never by the sprite", () => {
    const pointVertex = shaderUniforms(THREAD_SHADER_SOURCES.pointVertex);
    const pointFragment = shaderUniforms(THREAD_SHADER_SOURCES.pointFragment);

    expect(pointVertex).toContain("uPointSize");
    expect(pointFragment).toContain("uCircleSpread");
    expect(pointVertex).not.toContain("uCircleSpread");
    expect(pointFragment).not.toContain("uPointSize");
  });
});
