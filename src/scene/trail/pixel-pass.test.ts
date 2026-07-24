import { describe, expect, test } from "vitest";
import { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { GlyphContourPass } from "./contour-pass";
import { PixelTrailPass } from "./pixel-pass";

describe("PixelTrailPass disposal", () => {
  test("dispose is idempotent and clears simulation resources", () => {
    const counts = { simulation: 0, displacement: 0, composer: 0 };
    const fake = {
      disposed: false,
      simulations: new Map([[27, {
        renderer: { dispose: () => {
          counts.simulation += 1;
          throw new Error("simulation cleanup failed");
        } },
      }]]),
      simulation: {} as unknown,
      displacementPass: { dispose: () => { counts.displacement += 1; } },
      composer: { dispose: () => { counts.composer += 1; } },
    };

    expect(() => Reflect.apply(PixelTrailPass.prototype.dispose, fake, []))
      .toThrow("simulation cleanup failed");
    expect(() => Reflect.apply(PixelTrailPass.prototype.dispose, fake, [])).not.toThrow();

    expect(counts).toEqual({ simulation: 1, displacement: 1, composer: 1 });
    expect(fake.simulations.size).toBe(0);
    expect(fake.simulation).toBeNull();
  });

  test("terminal pass ignores public mutations after disposal", () => {
    const terminal = Object.freeze({ disposed: true });
    const calls = [
      [PixelTrailPass.prototype.resize, [1, 1, 1]],
      [PixelTrailPass.prototype.pointer, [0.5, 0.5]],
      [PixelTrailPass.prototype.render, [0.016]],
      [PixelTrailPass.prototype.warmup, []],
      [PixelTrailPass.prototype.setMode, [{ kind: "interactive" }]],
      [PixelTrailPass.prototype.setTone, [1]],
    ] as const;
    for (const [method, args] of calls) {
      expect(() => Reflect.apply(method, terminal, args)).not.toThrow();
    }
  });

  test("late setup failure releases the pipeline and preserves the setup error", () => {
    const renderer: WebGLRenderer = Object.create(WebGLRenderer.prototype);
    const contour: GlyphContourPass = Object.create(GlyphContourPass.prototype);
    renderer.getPixelRatio = () => 1;
    renderer.getSize = () => { throw new Error("late setup failed"); };
    contour.setSize = () => {};
    let composerDisposals = 0;
    let passDisposals = 0;
    const disposeComposer = EffectComposer.prototype.dispose;
    const disposePass = ShaderPass.prototype.dispose;
    EffectComposer.prototype.dispose = function disposeThenFail(this: EffectComposer): void {
      composerDisposals += 1;
      Reflect.apply(disposeComposer, this, []);
      throw new Error("composer cleanup failed");
    };
    ShaderPass.prototype.dispose = function countPassDisposal(this: ShaderPass): void {
      passDisposals += 1;
      Reflect.apply(disposePass, this, []);
    };
    try {
      expect(() => new PixelTrailPass(
        renderer,
        new Scene(),
        new PerspectiveCamera(),
        contour,
      )).toThrow("late setup failed");
      expect(composerDisposals).toBe(1);
      expect(passDisposals).toBe(2);
    } finally {
      EffectComposer.prototype.dispose = disposeComposer;
      ShaderPass.prototype.dispose = disposePass;
    }
  });
});
