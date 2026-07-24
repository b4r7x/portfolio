import { describe, expect, test } from "vitest";
import { GlyphContourPass } from "./contour-pass";

describe("GlyphContourPass disposal", () => {
  test("dispose is idempotent and releases mask targets once", () => {
    const counts = { mask: 0, material: 0, quad: 0 };
    const fake = Object.create(GlyphContourPass.prototype) as {
      disposed: boolean;
      enabled: boolean;
      maskTarget: { dispose: () => void } | null;
      glyphUniforms: { uGlyphMask: { value: unknown } };
      material: { dispose: () => void };
      _fsQuad: { dispose: () => void };
      releaseResources: () => void;
    };
    fake.disposed = false;
    fake.enabled = true;
    fake.maskTarget = { dispose: () => { counts.mask += 1; } };
    fake.glyphUniforms = { uGlyphMask: { value: {} } };
    fake.material = { dispose: () => { counts.material += 1; } };
    fake._fsQuad = { dispose: () => { counts.quad += 1; } };

    Reflect.apply(GlyphContourPass.prototype.dispose, fake, []);
    Reflect.apply(GlyphContourPass.prototype.dispose, fake, []);

    expect(counts.mask).toBe(1);
    expect(counts.material).toBe(1);
    expect(counts.quad).toBe(1);
    expect(fake.maskTarget).toBeNull();
    expect(fake.disposed).toBe(true);
    expect(fake.enabled).toBe(false);
  });
});
