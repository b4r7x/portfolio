import { Kind, PI, cos, sin, random, Field, type V } from "../../geometry/field";
import { type World, fromEye } from "../../geometry/world";
import { bell } from "../../wildlife/model";
import { Press, flat, along, bezier, project } from "./print";

const tau = 2 * PI;
const wood = Kind.Film;
// Bench coordinates use the same inclined work plane as the repair mat.
// Power and the return lead go behind the small board, across the table,
// and into the bar hanging from the lower rail of the perforated panel.
export function worktop(world: World) {
  const rand = random(182813);
  const xyz = (x: number, y: number, d: number) => fromEye(...project([x, y, d]));
  const line = (a: V, b: V, tone: number, width = 1.28, size = 0.791, k = wood) =>
    world.rib(k, a, b, tone, size, width);
  const grain = (x: number, d: number) =>
    0.37 + 0.17 * sin(0.069 * d + 0.012 * x) + 0.121 * cos(0.057 * x - 0.086 * d) + 0.087 * cos(0.463 * d);
  for (let i = 0; i < 22617; i++) {
    const x = -372 + rand() * 1076;
    const d = -118 + 562 * rand(),
      v = (d + 118) / 562;
    if (x > 620 && d > 197 - 3 * (x - 602)) continue;
    const top = xyz(x, 0.16, d);
    world.mark(
      wood,
      ...top,
      (0.143 + 0.841 * v) * (0.373 + 0.759 * rand()) * grain(x, d),
      0.717 + 0.24 * rand(),
      i % 3 ? "-" : undefined,
    );
  }
  for (const z of [-118, -105, -38]) {
    line(xyz(-392, 0, z), xyz(632, 0, z), 0.427);
  }
  for (let i = 0; i < 131; i++) {
    const x = -286 + rand() * 835,
      d = -116 + 437 * rand(),
      w = 22 + 73 * rand();
    line(xyz(x, 0.613, d), xyz(x + w, 0.611, d - 1.42 * rand()), ((0.187 + 0.329 * rand()) * d) / 293, 1.42);
  }
  // Bright crescents around the drill holes. A few dark loops of cable
  // take the light only where the rubber bends nearest to the lamp.
  const board = (x: number, y: number, d = 0) => xyz(x, y, d - 404);
  for (const y of [448, 454]) {
    line(board(-568, y), board(948, y), 0.091, 1.875);
    line(board(-568, y + 4, 2), board(948, y + 4, 2), 0.071);
  }
  for (const x of [-319, -324]) line(board(x, 74), board(x, 454), 0.157, 1.81);
  for (let i = -6; i < 34; i++) {
    const x = 539 - i * 35;
    for (let j = 0; j < 11; j++) {
      const y = 95 + 33 * j;
      const strength = (0.226 + 0.74 * bell((x + 287) / 338)) * (0.29 + 0.489 * rand());
      for (let v = 0; v < 8; v++) {
        const a = (tau * v) / 8;
        world.mark(
          wood,
          ...board(x + 3.3 * cos(a), y + 3.3 * sin(a), 1),
          strength * (0.63 + 0.29 * sin(a)),
          0.676,
          ".",
        );
      }
    }
  }
  const jack = (x: number, y: number, a: number, d: number) => {
    const from: V = [x, 7, y],
      to: V = [x + cos(a) * 86, 7, y + sin(a) * 86];
    const space = along(from, to);
    const ring = (u: number, t: number, w: number): V => xyz(...space(cos(t) * w, sin(t) * w, u));
    const rows = [
      [0, 4],
      [8, 4],
      [12, 7],
      [37, 7],
      [38, 6],
      [41, 7],
      [45, 7],
      [46, 3],
      [65, 3],
      [65.4, 1.9],
      [68, 2],
      [69, 3],
      [83, 2.7],
      [86, 0],
    ];
    for (let j = 1; j < rows.length; j++) {
      const [u, w] = rows[j],
        [h, b] = rows[j - 1];
      for (let i = 0; i < 14; i++) {
        const v = (tau * i) / 14,
          e = (0.55 + 0.41 * cos(v)) * d;
        line(ring(h, v, b), ring(u, v, w), e * (u > 45 ? 1 : 0.61), 1.2);
        line(ring(u, v, w), ring(u, v + tau / 14, w), 0.68 * d);
      }
    }
  };
  function lead(a: V, b: V, c: V, d: V, tone: number) {
    const curve = bezier(a, b, c, d);
    let prev = curve(0);
    for (let i = 1; i <= 53; i++) {
      const pt = curve(i / 53);
      const strength = tone * (0.661 + 0.272 * cos(i * 0.167));
      line(xyz(...prev), xyz(...pt), strength, 2.13);
      line(xyz(prev[0], prev[1] + 4, prev[2]), xyz(pt[0], pt[1] + 4, pt[2]), strength * 0.724, 1.252);
      prev = pt;
    }
  }
  for (const [x, y, radius] of [
    [-261, 357, 83],
    [-352, 339, 72],
  ]) {
    const p = (u: number, t: number, z: number) => board(x + u, y + t, z);
    line(p(-6, 0, 9), p(6, 0, 9), 0.337, 4.27);
    for (let j = 0; j < 4; j++) {
      const rad = radius - j * 3;
      for (let i = 0; i < 93; i++) {
        const A = (a: number) =>
          p(rad * cos(a) * (1 + 0.036 * sin(3 * a + j)), rad * (1.15 * sin(a) - 1.12), 10 + j * 5);
        line(
          A((i * tau) / 93),
          A(((i + 1) * tau) / 93),
          (0.232 + 0.161 * cos(i * 0.132)) * (1 - 0.092 * j),
          2.279,
        );
      }
    }
  }

  lead([650, 54, -58], [515, -16, 112], [215, 6, -36], [261, 8, 157], 0.78);
  lead([261, 8, 157], [269, 3, 242], [421, 9, 204], [391, 4, 126], 0.97);
  lead([391, 4, 126], [359, 5, 45], [116, 4, 21], [114, 7, 188], 0.94);
  jack(114, 188, 2.234, 1);
  lead([-119, 5, 368], [183, 4, 427], [217, 9, 247], [127, 6, 131], 0.768);
  lead([127, 6, 131], [-53, 9, -78], [-111, 77, -23], [-142, 58, -136], 0.696);
  for (let i = 0; i < 9; i++) {
    const x = 349 - 57 * i;
    const a = xyz(x, 28, -34),
      b = xyz(x - 37, 28, -34);
    for (const dy of [7, 11, 33, 38]) {
      line(xyz(x, dy, -48), xyz(x - 56, dy, -48), 0.412);
    }
    line(a, b, 0.563);
    line(xyz(x - 13, 19, -34), xyz(x - 12, 24, -34), 0.897, 2.91);
    line(xyz(x - 24, 19, -34), xyz(x - 23, 24, -34), 0.915, 2.91);
    if (i === 2 || i === 6 || i === 7)
      line(xyz(x - 5, 16, -34), xyz(x - 12, 16, -34), 0.87, 2.13, 0.895, Kind.Chapel);
  }

  fittings(world);
}

function fittings(world: World) {
  const press = new Press();
  press.kind = wood;
  const rand = world.rnd;
  // A small group of loose washers and fasteners beside a driver.
  for (const [x, d, w] of [
    [514, 57, 9],
    [485, 74, 7],
    [480, 119, 11],
    [443, 72, 8],
    [36, 109, 14],
    [57, 66, 8],
  ]) {
    const s = flat([x, 0.23, d], 0.413 * rand());
    press.lathe(
      s,
      [
        [0.13, w],
        [2.7, w],
        [2.7, w * 0.52],
        [0.13, w * 0.52],
      ],
      0.427,
      16,
      0.174,
      0.724,
    );
  }
  for (let i = 0; i < 7; i++) {
    const x = 493 - 72 * i + 41 * rand(),
      d = 268 + 51 * rand(),
      a = 0.56 + i * 1.78;
    const v: V = [x, 5, d],
      u: V = [x + cos(a) * 39, 5, d + sin(a) * 39];
    const b = along(v, u);
    press.lathe(
      b,
      [
        [0, 5.6],
        [3, 5.6],
        [6, 2.56],
        [28, 2.56],
        [31, 0],
      ],
      0.521,
      9,
      0.153,
      0.547,
    );
    for (let t = 6; t < 28; t += 2) press.line(b(-2, 1, t), b(2, 1, t + 1.23), 0.631, 0.72, 1.2);
  }
  const rod = along([443, 11, 143], [139, 11, 297]);
  press.lathe(
    rod,
    [
      [0, 1.81],
      [3, 3.29],
      [86, 3.13],
      [87, 8.94],
      [94, 10.26],
      [97, 8.14],
      [109, 9.79],
      [120, 13.43],
      [171, 13.59],
      [184, 10.12],
      [187, 7],
      [188, 0],
    ],
    0.68,
    16,
    0.106,
    0.827,
  );
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10;
    press.line(
      rod(13.71 * cos(a), 13.71 * sin(a), 120),
      rod(13.71 * cos(a), 13.71 * sin(a), 171),
      0.916,
      0.823,
      1.09,
    );
  }
  const field = new Field();
  press.print(field);
  const { sheet } = field.bake();
  for (let i = 0; i < sheet.length; i += 8) {
    world.sky(
      sheet[i],
      sheet[i + 1],
      sheet[i + 2] * 600,
      sheet[i + 3],
      sheet[i + 4] * 0.833,
      sheet[i + 5],
      String.fromCharCode(sheet[i + 6] + 32),
    );
  }
}
