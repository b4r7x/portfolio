import { describe, expect, it } from "vitest";
import { resolveJourneyCopyMotion } from "../../src/experience/journey-copy-motion";

describe("resolveJourneyCopyMotion", () => {
  it("keeps the active chapter fixed and fully visible", () => {
    expect(resolveJourneyCopyMotion(2, 2)).toEqual({ opacity: 1, offsetY: -0 });
  });

  it("clears outgoing and incoming copy around a theme transition", () => {
    const outgoing = resolveJourneyCopyMotion(0.5, 0);
    const incoming = resolveJourneyCopyMotion(0.5, 1);

    expect(outgoing.opacity).toBe(0);
    expect(outgoing.offsetY).toBe(-24);
    expect(incoming.opacity).toBe(0);
    expect(incoming.offsetY).toBe(24);
  });

  it("moves copy in the direction of travel while it fades", () => {
    const outgoing = resolveJourneyCopyMotion(0.3, 0);
    const incoming = resolveJourneyCopyMotion(0.7, 1);

    expect(outgoing.opacity).toBeGreaterThan(0);
    expect(outgoing.opacity).toBeLessThan(1);
    expect(outgoing.offsetY).toBeLessThan(0);
    expect(incoming.offsetY).toBeGreaterThan(0);
  });
});
