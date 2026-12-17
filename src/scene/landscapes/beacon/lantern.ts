import { foundations, Scene } from "../../geometry/coordinates";
import { PI, cos, sin, max, ease, type V } from "../../geometry/field";
import { type World, Layer } from "../../geometry/world";

const turn = 2 * PI;
export function lantern(world: World) {
  const [x, y, z, s] = foundations[Scene.Beacon];
  const rand = world.rnd;
  const p = (a: number, h: number, radius: number): V => [
    x + radius * cos(a),
    y + h * 0.842,
    z + radius * 0.594 * sin(a),
  ];
  function ring(rad: number, h: number, tone: number, width = 1.3, span = turn) {
    const steps = 77;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * span;
      world.rib(
        Layer.Spar,
        p(a, h, rad),
        p(a + span / steps, h, rad),
        tone * (0.841 + 0.22 * sin(a)),
        0.816,
        width,
      );
    }
  }

  function shell(
    lower: number,
    upper: number,
    low: number,
    high: number,
    density: number,
    ink: number,
    glass = false,
  ) {
    const n = density * Math.abs(upper - lower) * PI * (low + high) * 0.5;
    for (let j = 0; j < n; j++) {
      const a = PI * rand(),
        q = rand(),
        v = low + q * (high - low);
      const h = lower + q * (upper - lower);
      const light = 0.623 + 0.237 * sin(a) - 0.38 * cos(a) + 0.21 * cos(a * 8);
      const etching = 1 - 0.381 * max(0, sin(a * 52.4));
      const A = light * etching * (0.493 + 0.73 * rand()) * ink;
      world.mark(
        glass ? Layer.Light : Layer.Spar,
        ...p(a, h, v),
        A,
        0.674 + rand() * 0.29,
        glass ? (rand() > 0.83 ? "." : ":") : undefined,
      );
    }
    if (!glass)
      for (let i = 0; i < 72; i++) {
        const a = (i * turn) / 72,
          b = a + turn / 72;
        world.block(Layer.Spar, p(a, lower, low), p(a, upper, high), p(b, upper, high), p(b, lower, low));
      }
  }
  const R = s * 0.5;
  // The lens train runs on a pair of flanged tracks inside the lantern.
  // Leave the central glass clean enough to read the five moving rings.
  for (const [h, radius] of [
    [110, R - 30],
    [119, R - 27],
    [138, R + 6],
    [144, R + 12],
    [157, R + 13],
    [163, R + 3],
    [171, R - 15],
  ]) {
    ring(radius, h, 0.92, 1.81);
  }

  shell(145, 157, R + 11, R + 8, 0.38, 0.767);
  shell(159, 180, R + 2, R - 21, 0.25, 0.641);
  shell(179, 208, R - 24, 67, 0.29, 0.578);
  ring(78, 206, 0.96);
  ring(72, 213, 1.11, 4.62);
  for (let i = 0; i < 32; i++) {
    const a = (turn * i) / 32;
    world.rib(Layer.Spar, p(a, 208, 65), p(a, 174, R - 15), 0.947, 0.88, 2.77);
    world.rib(Layer.Spar, p(a, 204, 62), p(a, 157, R + 2), 0.626, 0.809, 1.7);
  }
  // Slim feet on the gallery and the handrail.
  for (let i = 0; i < 39; i++) {
    const a = (turn * i) / 39;
    world.rib(Layer.Spar, p(a, 142, R + 10), p(a, 104, R + 12), 1.14, 0.877, 2.61);
  }

  ring(R + 12, 104, 0.963, 2.14);
  ring(R + 10, 117, 0.841);
  for (let i = 0; i < 10; i++) {
    const a = (-PI * i) / 9;
    world.rib(
      Layer.Spar,
      p(a, 135, R - 7),
      p(a, -117, R - 7),
      i === 0 || i === 9 ? 1.01 : 0.345,
      0.776,
      2.436,
    );
  }
  for (const sign of [-1, 1]) {
    for (const offset of [2, 8, 11]) {
      const X = x + (R - offset) * sign;
      world.rib(Layer.Spar, [X, y + 118, 36], [X, y - 99, 36], 0.931, 0.908, 2.2);
    }
    for (let j = 0; j < 16; j++) {
      const v = y + 88 - j * 11.83;
      world.rib(Layer.Spar, [x + sign * (R - 9), v, 41], [x + sign * R, v, 41], 0.864, 0.735, 1.47);
    }
  }
  for (const [rad, h] of [
    [R, -111],
    [R + 7, -119],
    [R + 7, -128],
    [R - 7, -135],
    [R - 16, -138],
  ]) {
    ring(rad, h, 0.929, 1.71);
  }

  shell(-119, -128, R + 5, R + 5, 0.31, 0.881);
  shell(-132, -179, R - 3, 24, 0.24, 0.43);
  for (let j = 0; j < 27; j++) {
    const a = (turn * j) / 27;
    world.rib(Layer.Spar, p(a, -134, R - 6), p(a, -178, 21), 0.884, 0.832, 1.725);
  }

  shell(-179, -191, 26, 17, 0.47, 0.928);
  ring(26, -180, 0.791);
  ring(18, -191, 1.179);
  world.rib(Layer.Spar, [x, y - 161, 0], [x, y - 199, 0], 0.934, 0.846, 3.8);
  for (const d of [5, 9, 13]) ring(d, -203, 0.851);
  // Refracted light through the damp air, with a fan of fine rays.
  for (let i = 0; i < 155; i++) {
    const diff = rand() - 0.5;
    const n = 28 + 80 * rand(),
      span = rand() * 0.673 + 0.362;
    for (let j = 0; j < n; j++) {
      const u = (j + rand()) / n,
        side = i % 2 ? 1 : -1;
      const d = (72 + 443 * u) * span;
      const v = d * (0.355 + diff * 0.49);
      world.mark(
        Layer.Light,
        x + side * d,
        y - v,
        -11 - d * 0.242 + rand() * 5,
        (0.328 + 0.663 * rand()) * (1 - u) * ease(37, 114, d),
        0.734 + 0.168 * rand(),
        i % 3 ? "." : "-",
      );
    }
  }
}
