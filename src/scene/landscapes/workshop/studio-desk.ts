import { axle } from "../../geometry/coordinates";
import { PI, cos, sin, type V } from "../../geometry/field";
import { type World, Layer, pitch } from "../../geometry/world";

// The booth is in front of the glass, on the near side of the junction.
// In console space x runs along the mixer, y toward the listener, z up.
const [cx, cy, cz] = axle;
const surface = (x: number, y: number, z: number): V => {
  const [u, v, w] = pitch([x, y, z]);
  return [cx + u, cy + v, cz + w];
};
const plane = Layer.Spar,
  led = Layer.Light;
const tau = 2 * PI;
export function booth(world: World) {
  const rand = world.rnd;
  function line(a: V, b: V, ink = 0.944, width = 1, scale = 0.831, k = plane) {
    world.rib(k, surface(...a), surface(...b), ink, scale, width);
  }

  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    bottom: number,
    top: number,
    shade: number,
    edge: number,
  ) {
    const l = x - w * 0.5,
      b = y + h * 0.5,
      u = x + w * 0.5,
      t = y - h * 0.5;
    const a = surface(l, t, top),
      d = surface(l, b, top),
      c = surface(u, b, top),
      e = surface(u, t, top);
    const p = surface(l, b, bottom),
      q = surface(u, b, bottom);
    world.block(plane, a, e, c, d);
    world.block(plane, d, c, q, p);
    world.block(plane, surface(l, t, bottom), a, d, p);
    world.block(plane, surface(u, t, bottom), e, c, q);
    for (const [first, last] of [
      [a, e],
      [e, c],
      [d, c],
      [a, d],
      [d, p],
      [c, q],
      [p, q],
    ]) {
      world.rib(plane, first, last, edge, 0.814, 1.43);
    }
    const n = w * h * 0.129;
    for (let i = 0; i < n; i++) {
      const X = l + w * rand(),
        Y = t + h * rand();
      const light = 0.63 + 0.33 * sin(X * 0.013 + Y * 0.006) - 0.18 * cos(0.16 * Y);
      world.mark(plane, ...surface(X, Y, top + 0.2), shade * (0.31 + 0.758 * rand()) * light, 0.791);
    }
    for (let i = 0; i < w * (top - bottom) * 0.163; i++) {
      const X = l + w * rand(),
        Y = bottom + (top - bottom) * rand();
      world.mark(
        plane,
        ...surface(X, b, Y),
        (0.14 + 0.317 * rand()) * (Y > top - 4 || Y < bottom + 4 ? 0.997 : 0.463),
        0.843,
        "-",
      );
    }
  }

  function dial(x: number, y: number, z: number, rad: number, h: number, i: number) {
    const theta = i * 2.39;
    const s = (a: number, l: number, t: number): V => [x + l * cos(a), y + l * sin(a), z + t];
    const n = Math.floor(3.88 * rad + 5);
    for (let j = 0; j < n; j++) {
      const a = (tau * j) / n;
      const p = surface(...s(a, rad, h)),
        q = surface(...s(a + tau / n, rad, h));
      world.triangle(plane, p, q, surface(x, y, z + h));
      world.block(plane, p, q, surface(...s(a + tau / n, rad, 0)), surface(...s(a, rad, 0)));
      world.mark(plane, ...p, 0.899, 0.892, "+");
      world.mark(plane, ...surface(...s(a, rad, 0)), 0.72, 0.845, "-");
      if (j % 3 === 0) line(s(a, rad, h), s(a, rad, 0), 0.37 + 0.313 * sin(a));
      if (j % 3 === 0) world.mark(plane, ...surface(...s(a, rad * 1.41, 0.2)), 0.797, 0.817, ".");
    }
    line(s(theta, rad * 0.15, h + 1), s(theta, rad, h + 1), 1.49, 1.47, 0.964);
  }

  function cable(a: V, b: V, c: V, d: V, n: number, tone: number) {
    const curve = (u: number): V => {
      const v = 1 - u;
      const cut = (i: number) =>
        v * v * v * a[i] + 3 * v * v * u * b[i] + 3 * v * u * u * c[i] + u * u * u * d[i];
      return [cut(0), cut(1), cut(2)];
    };
    for (let i = 0; i < n; i++) {
      const x = curve(i / n),
        y = curve((i + 1) / n);
      line(x, y, tone, 3.54, 0.865);
      x[2] -= 4;
      y[2] -= 4;
      line(x, y, tone * 0.63, 1.31);
    }
  }

  box(45, 28, 928, 628, -135, -88, 0.084, 0.737);
  box(-7, 1, 478, 461, -82, -36, 0.14, 1.14);
  box(340, -6, 198, 451, -82, -34, 0.17, 1.11);
  for (const z of [-38, -46, -70]) line([-243, 232, z], [229, 232, z], 0.809);
  // Stanton-style hardware at the rim of the platter.
  for (const y of [-148, -86, 148]) {
    dial(-226, y, -35, 11, 12, y);
  }
  for (const x of [-225, -201, -177]) {
    box(x, 203, 19, 21, -36, -29, 0.217, 0.892);
    line([x - 6, 203, -28], [x + 5, 203, -28], 1.252, 1.36, 0.897, led);
  }

  line([211, -41, -34], [211, 164, -34], 0.83);
  line([216, -41, -34], [216, 164, -34], 1.13);
  for (let i = 0; i < 32; i++) {
    const y = -37 + i * 6.37;
    line([206, y, -34], [i % 5 === 0 ? 192 : 199, y, -34], 0.874);
  }

  box(213, 52, 29, 17, -34, -22, 0.441, 1.32);
  for (let i = 0; i < 4; i++) {
    const x = 271 + i * 46;
    line([x - 21, -217, -32], [x - 21, 208, -32], 0.471);
    for (let j = 0; j < 4; j++) dial(x, -164 + j * 50, -32, j === 0 ? 14 : 11, 20, i + 4 * j);
    for (let j = 0; j < 10; j++) {
      const y = 19 + 6.6 * j;
      line([x - 9, y, -32], [x + 9, y, -32], 1.03, 1.83, 0.932, led);
    }
    line([x, 96, -33], [x, 184, -33], 1.28, 1.89);
    line([x + 4, 96, -33], [x + 4, 184, -33], 0.74, 1.15);
    for (let j = 0; j < 10; j++) line([x - 11, 95 + j * 10, -33], [x - 5, 95 + j * 10, -33], 0.91);
    box(x, 120 + 14 * (i % 3), 31, 17, -32, -17, 0.566, 0.98);
    line([x - 11, 120 + 14 * (i % 3), -16], [x + 11, 120 + 14 * (i % 3), -16], 1.23);
  }
  for (let i = 0; i < 7; i++) {
    const X = 261 + i * 27;
    cable(
      [X, -221, -32],
      [X + 8, -281, 16],
      [290 - 46 * i, -227, 51 - 6 * i],
      [216 - i * 44, -250, -47],
      17,
      0.765,
    );
  }

  cable([-246, -114, -53], [-413, -193, -38], [-426, -26, -68], [-363, 0, -74], 35, 1.27);
  cable([-363, 0, -74], [-258, 48, -61], [-324, 91, -78], [-415, 105, -77], 25, 0.918);
  cable([-415, 105, -77], [-638, 144, -72], [-769, 173, -67], [-910, 253, -64], 29, 0.767);
  // Quarter-inch jack and coiled lead on the wood.
  for (let n = 0; n < 48; n++) {
    const a = (i: number): V => [
      -337 + 55 * cos((tau * i) / 48),
      -73 + 61 * sin((tau * i) / 48),
      -80 + i * 0.153,
    ];
    line(a(n), a(n + 1), 1.036, 2.1);
  }

  line([-287, -75, -74], [-278, -109, -75], 1.13, 7.53, 1.19);
  line([-278, -109, -75], [-276, -126, -75], 1.25, 2.26, 1.04);
}
