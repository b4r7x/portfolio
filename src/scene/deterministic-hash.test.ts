import { describe, expect, it } from "vitest";
import { hashUnit } from "./deterministic-hash";

describe("hashUnit", () => {
  it("reproduces the committed hash vector", () => {
    expect([
      hashUnit(0, 0),
      hashUnit(1, 2),
      hashUnit(5, 13),
      hashUnit(-1, 7),
      hashUnit(29, 151),
    ]).toEqual([
      0.7575448995921761,
      0.1533157373778522,
      0.8559170581866056,
      0.666699483525008,
      0.11281709582544863,
    ]);
  });

  it("stays in the unit interval and is a pure function of its inputs", () => {
    for (let value = 0; value < 32; value += 1) {
      for (const salt of [2, 3, 4, 5, 8, 19, 47]) {
        const hashed = hashUnit(value, salt);
        expect(hashed).toBeGreaterThanOrEqual(0);
        expect(hashed).toBeLessThan(1);
        expect(hashUnit(value, salt)).toBe(hashed);
      }
    }
  });
});
