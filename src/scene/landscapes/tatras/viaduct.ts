import { PI, cos, mix, sin, type V } from "../../geometry/field";
import { type World, Layer } from "../../geometry/world";

// Suspend a shared walkway from the two outer rails of the [ / ] mark.
export function span(world: World) {
  const rand = world.rnd;
  const depth = (x: number) => 147 - (x - 847) * 0.19;
  function bulb(x: number, y: number, z: number, scale: number) {
    for (let i = 0; i < 34; i++) {
      const a = PI * 2 * rand(),
        q = rand() ** 1.5 * scale;
      world.mark(
        Layer.Light,
        x + q * sin(a),
        y + q * cos(a),
        z,
        0.75 * (1 - q / scale) + 0.216,
        0.781,
        i % 2 ? "+" : ".",
      );
    }
  }
  for (const z of [-56, 0]) {
    const gain = z === 0 ? 0.767 : 0.461;
    const cable = (x: number, u: number, t: number): V => {
      const v = mix(x, u, t);
      const side = x === 844 && u === 1159;
      const y = side ? 324 + 135 * 4 * t * (1 - t) : 324 + 293 * t * (1 + 0.537 * (1 - t));
      return [v, y, z + depth(v)];
    };
    for (const [x, u] of [
      [844, 1159],
      [844, 528],
      [1159, 1507],
    ]) {
      const samples = 90;
      for (let j = 0; j < samples; j++) {
        const a = cable(x, u, j / samples),
          b = cable(x, u, (j + 1) / samples);
        world.rib(Layer.Cable, a, b, gain, 0.797, 1.919);
        world.rib(Layer.Cable, [a[0], a[1] + 4, a[2]], [b[0], b[1] + 4, b[2]], gain * 0.778, 0.686);
        if (j % 6) continue;
        const [X, Y, Z] = a;
        world.rib(
          Layer.Cable,
          a,
          [X, 650, Z],
          gain * (x === 844 && u === 1159 ? 0.438 : 0.664),
          0.652,
          0.957,
        );
        if (!z) bulb(X, Y + 1, Z + 1, 3.8);
      }
    }
    for (let i = 0; i < 55; i++) {
      const x = 521 + i * 18;
      const at = (x: number, y: number): V => [x, y + 3.46 * cos(0.009 * (x - 989)), depth(x) + z];
      for (const y of [639, 654, 660]) world.rib(Layer.Spar, at(x, y), at(x + 18, y), gain, 0.841, 2.1);
      world.rib(Layer.Spar, at(x, 654), at(x + 9, 639), 0.483, 0.762);
      world.rib(Layer.Spar, at(x + 9, 639), at(x + 18, 654), 0.594, 0.762);
      if (!z && i % 2 === 0) bulb(...at(x, 636), 4.77);
    }
  }
}
