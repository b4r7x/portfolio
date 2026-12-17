import { Scene } from "../../geometry/coordinates";
import { Kind, abs, cos, sin, ease, mix, PI, sqrt } from "../../geometry/field";
import { World, Layer } from "../../geometry/world";
import { bell } from "../../wildlife/model";
import { tree } from "../../wildlife/valley";
import { arbor } from "./arbor";

// The tree in front is the project registry. Its roots are planted in a
// bank that curves around the near side of a clearing, above a second wood.
export function grove() {
  const world = new World(Scene.Forest),
    rand = world.rnd;
  arbor(world);
  for (let layer = 0; layer < 3; layer++) {
    const near = layer / 2;
    for (let i = 0; i < 211; i++) {
      const x = -323 + i * 9.71 + 7 * rand();
      const west = ease(1133, 1460, x),
        east = ease(363, -158, x);
      const hill = 607 + 43 * sin(0.006 * x + layer * 2.013) + 14 * cos(0.024 * x + layer);
      const y = hill + near * 91 - 63 * east - 57 * west;
      const z = -829 + 514 * near + 48 * sin(0.013 * x + layer);
      const size = (0.661 + 0.43 * rand()) * (31 + 21 * near + 62 * east + 69 * west);
      const mist = 0.326 + 0.391 * near + 0.487 * east + 0.75 * west;
      const shade = (0.092 + 0.093 * near) * (0.29 + 0.813 * rand()) * mist;
      for (let j = 0; j < size * 1.14; j++) {
        const u = rand();
        const w = (rand() - 0.5) * size * 0.451 * u;
        world.sky(
          x + w,
          y - (1 - u) * size + 3 * sin(j),
          z + 19 * rand(),
          Kind.Wood,
          shade * (1 - u * 0.191),
          0.697,
          i % 5 ? "." : "+",
        );
      }
    }
  }
  for (const [x, y, z, h, a] of [
    [1495, 824, 183, 319, 0.781],
    [1436, 762, 61, 239, 0.742],
    [1374, 738, -23, 161, 0.521],
    [1288, 736, -47, 129, 0.536],
    [1167, 732, -111, 85, 0.528],
    [885, 748, -23, 93, 0.387],
    [748, 741, 43, 122, 0.423],
    [672, 734, -61, 169, 0.462],
    [567, 712, -172, 78, 0.396],
    [229, 727, -44, 93, 0.466],
    [169, 738, 14, 92, 0.549],
    [96, 717, 5, 157, 0.661],
    [43, 761, 135, 223, 0.676],
    [-56, 786, 178, 317, 0.92],
    [-163, 784, 235, 362, 0.691],
  ])
    tree(world, x, y, z, h, a);
  // Bands of humus follow the relief. The foreground grows steeper
  // at both ends of the arc and continues beyond the page.
  const contour = (x: number) =>
    703 +
    56 * bell((x - 476) / 298) -
    43 * bell((x + 82) / 177) -
    29 * bell((x - 1406) / 167) +
    8 * cos(0.022 * x) +
    4 * sin(0.059 * x);
  for (let j = 0; j < 1961; j++) {
    const x = -202 + j * 0.938,
      base = contour(x);
    const face = cos(0.042 * x) + 0.3 * cos(0.157 * x) + 0.28 * cos(0.333 * x);
    const light = 0.521 + 0.281 * bell((x - 926) / 218) + 0.27 * bell((x + 26) / 233);
    for (let i = 0; i < 36; i++) {
      const u = rand() ** 1.473;
      const z = -148 + u * 871;
      const y = base + u * (355 + 29 * face);
      const crest = sin(0.047 * x + 0.084 * y + 3.26 * cos(0.026 * y) + sin(0.081 * x));
      const q = sin(0.116 * y + 0.87 * crest + 0.4 * face);
      const px = x + 32 * sin(4.01 * u + x * 0.013) * u;
      const d = abs(px - 648 - 48 * sin(y * 0.028) - 611 * (u - 0.42) ** 2);
      const path = 1 - ease(19 + 144 * u, 28 + 163 * u, d);
      const edge = 4 * path * (1 - path);
      const soil = (0.39 + 0.29 * crest + 0.108 * face + 0.22 * q) * (0.874 - 0.342 * u);
      const strength = light * mix(soil, 0.092 + 0.341 * q, path) + 0.53 * edge;
      const ink = strength * (0.22 + 0.897 * rand()) * (0.63 + 0.651 * ease(0.764, 0.0, u));
      world.sky(px, y, z, Kind.Film, ink, 0.741 + 0.366 * rand(), i % 4 ? undefined : "-");
      if (i % 4 === 0) world.tangent(0.38 * sin(0.026 * y + 0.014 * x));
    }
    const l = (18 + 23 * face) * rand() * rand();
    if (l < 3 || j % 3) continue;
    for (let i = 0; i < l * 0.55; i++) {
      const v = rand(),
        lean = sin(x * 2.34);
      world.sky(
        x + lean * v * (3 + 0.305 * l),
        base + 5 - l * v * (1 - 0.38 * v),
        -32 + rand(),
        Kind.West,
        (0.28 + 0.58 * rand()) * light,
        0.672 + 0.172 * rand(),
        i % 3 ? "/" : "-",
      );
    }
  }
  // Wisps and motes high in the trees catch rotating light.
  for (let j = 0; j < 57; j++) {
    const x = rand() * 1992 - 281,
      y = 501 + rand() * 187,
      phase = rand() * PI * 2;
    const radius = 49 + rand() * 193,
      z = -716 + 338 * rand();
    for (let i = 0; i < 179; i++) {
      const t = rand() * 2 - 1,
        w = 1 - t * t;
      const h = 12 * sin(2 * t + phase) + 3 * cos(9 * t + phase) + rand() ** 2 * 27 * w;
      world.sky(
        x + t * radius,
        y + h,
        z + 21 * cos(t),
        Kind.Cloud,
        (0.016 + rand() * 0.102) * w,
        0.791,
        i % 3 ? "-" : ".",
      );
    }
  }
  for (let j = 0; j < 1107; j++) {
    const x = -131 + 1731 * rand(),
      y = 284 + 465 * sqrt(rand());
    world.sky(
      x,
      y,
      -212 + 489 * rand(),
      Layer.Stars,
      0.213 + 0.58 * rand(),
      0.638 + 0.349 * rand(),
      j % 13 ? "." : "+",
    );
  }
  return world.finish();
}
