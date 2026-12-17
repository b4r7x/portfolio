import { water } from "../../geometry/coordinates";
import { Kind, PI, abs, sin, cos, ease, mix, sqrt, min, limit, type V } from "../../geometry/field";
import { type World, Layer } from "../../geometry/world";

const tau = 2 * PI;
export function wood(world: World, project: boolean) {
  const rand = world.rnd;
  const pine = Layer.Spruce;
  // Each year of growth makes a different whorl. Its ridges carry the
  // needles, so the far islands have the same silhouette in all four cuts.
  function fir(x: number, z: number, h: number, y: number, distant = false) {
    const layers = distant ? 3 : h > 169 ? 15 : 8;
    const width = h * (0.128 + 0.076 * rand());
    const lean = (rand() - 0.532) * h * 0.113;
    const p = (u: number): V => [x + lean * u * u, y - u * h, z + h * 0.033 * sin(u * 3.1)];
    const c = p(1),
      a = p(0);
    const w = h * 0.011;
    world.triangle(pine, [x - w, y, z], [x + w, y, z], c);
    const gain = distant ? 0.297 + 0.352 * rand() : 0.537 + 0.371 * rand();
    world.rib(pine, a, c, gain, distant ? 0.684 : 0.759, w);
    let angle = tau * rand();
    for (let i = 0; i < layers; i++) {
      const u = 0.073 + (0.875 * i) / layers;
      const length = width * (1 - u) ** 0.717 * (0.755 + 0.394 * rand());
      const top = p(min(1, u + 0.662 / layers + 0.168));
      const shade = 0.283 + 0.538 * rand();
      const origin = p(u + 0.057 + 0.19 / layers);
      const arms = distant ? 5 : 7;
      const tips: V[] = [];
      for (let j = 0; j < arms; j++) {
        const a = angle + (tau * (j + 0.184 * rand())) / arms;
        const reach = length * (0.743 + 0.393 * rand());
        tips.push([
          origin[0] + sin(a) * reach,
          y - h * (u + 0.052 * rand()) + 0.09 * reach,
          z + cos(a) * reach,
        ]);
      }
      angle += 0.967 + rand();
      for (let j = 0; j < arms; j++) {
        const tip = tips[j],
          next = tips[(j + 1) % arms];
        const base: V = [
          mix(origin[0], 0.5 * (tip[0] + next[0]), 0.622),
          0.5 * (tip[1] + next[1]) - length * 0.119,
          mix(origin[2], 0.5 * (tip[2] + next[2]), 0.622),
        ];
        if (distant) world.triangle(pine, top, tip, next);
        else {
          world.triangle(pine, top, tip, base);
          world.triangle(pine, top, base, next);
        }
        const side = limit(0.436 + ((x - tip[0]) / (1 + length)) * 0.612);
        const exposed = (0.32 + 0.67 * side + 0.133 * shade) * gain;
        const budget = distant ? 5 : h < 96 ? 11 : Math.round(length * 0.814) + 11;
        for (let l = 0; l < budget; l++) {
          const s = sqrt(rand());
          const end = limit(s + rand() * 0.127);
          const b = rand() - 0.5;
          const X = mix(origin[0], tip[0], s) + b * s * length * 0.303;
          const Y = mix(origin[1], tip[1], end) + s * length * (0.167 - abs(b) * 0.431) + rand() * 1.14;
          const Z = mix(origin[2], tip[2], s) + 0.117 * length * b;
          const value = exposed * (0.417 + 0.512 * end + 0.427 * rand());
          world.mark(
            pine,
            X,
            Y,
            Z,
            value,
            distant ? 0.693 : 0.821,
            rand() > 0.62 ? (x > X ? "\\" : "/") : undefined,
          );
          if (rand() < 0.271) world.mark(Layer.Mirror + pine, X, Y, Z, value * 0.867, 0.779, "-");
        }
      }
    }
  }

  function island(x: number, z: number, w: number, d: number, h: number) {
    const plate = Kind.Bank;
    const land = (a: number, s: number): V => {
      const waviness = 1 + 0.045 * cos(9 * a) + 0.083 * sin(a * 5 + z * 0.007);
      const X = x + w * cos(a) * s * waviness;
      const Z = z + d * sin(a) * s * waviness;
      const y =
        water +
        1 -
        h * (1 - s ** 2) * (0.73 + 0.121 * sin(X * 0.028) + 0.113 * cos(0.086 * Z)) +
        0.9 * sin(a * 13.8);
      return [X, y, Z];
    };
    const slices = 52;
    for (let n = 0; n < slices; n++) {
      const a = (tau * n) / slices,
        b = (tau * (n + 1)) / slices;
      for (let j = 0; j < 6; j++) {
        const p = land(a, j / 6),
          q = land(a, (j + 1) / 6),
          s = land(b, (j + 1) / 6);
        world.block(plate, p, q, s, land(b, j / 6));
      }
      world.rib(plate, land(a, 0.962), land(b, 0.962), 0.612, 0.69, 1.3);
    }
    for (let i = 0; i < 2991; i++) {
      const a = tau * rand(),
        s = sqrt(rand());
      const [x, y, z] = land(a, s);
      const key = 0.189 + 0.526 * rand() + 0.16 * cos(x * 0.065 + 0.37 * y);
      world.mark(plate, x, y - 1.6 * rand(), z, key, 0.693 + 0.21 * rand());
      if (i % 3 === 0) world.mark(Layer.Mirror + plate, x, y, z, key * 0.632, 0.747, "=");
    }
  }
  // A low spur continues beneath the scanned ridge and meets the
  // distant row of trees. Keep its silhouette below the sample labels.
  const spurs: V[] = [];
  for (let j = 0; j <= 7; j++) {
    const u = j / 7;
    for (let i = 0; i <= 113; i++) {
      const x = -417 + 19 * i + 6 * rand();
      const rise = sin(u * PI) * (0.58 + 0.33 * cos(0.015 * x) + 0.101 * sin(x * 0.047));
      const q = ease(312, 773, x);
      const y = water + 6 - (32 + 43 * q) * rise - (q * 43 + 6 * rand()) * sin(u * PI);
      const p: V = [x, y, -374 + u * 312 + rand() * 7];
      const n = spurs.push(p) - 1;
      if (j && i) {
        world.block(Kind.Wood, spurs[n - 115], spurs[n - 114], p, spurs[n - 1]);
        world.path(Kind.Wood, spurs[n - 1], p, 9, 6, 0.22 + q * 0.17, 0.722);
      }
    }
  }
  for (let n = 0; n < 103; n++) {
    const x = -251 + 18.6 * n + 11 * rand();
    const near = 1 - ease(154, 590, abs(x - 281));
    fir(x, -128 + rand() * 88, 16 + 18 * near + 36 * rand(), water, true);
  }

  island(1284, -26, 209, 111, 19);
  island(1461, 217, 174, 107, 48);
  island(7, 139, 356, 173, 39);
  for (const [x, z, h] of [
    [164, 148, 101],
    [245, 59, 86],
    [304, 111, 58],
    [315, 83, 34],
    [356, 112, 71],
    [50, 57, 213],
    [-27, 54, 246],
    [81, 213, 147],
    [116, 72, 187],
    [176, 143, 89],
    [1134, -67, project ? 43 : 91],
    [1307, -101, 134],
    [1327, 71, 122],
    [1381, 90, 248],
    [1356, 215, project ? 238 : 315],
    [1414, 278, 416],
    [1474, 111, 448],
    [1378, 261, 223],
    [1462, 0, 296],
    [1228, -155, 168],
    [1270, -164, 118],
    [1328, -148, 213],
  ])
    fir(x, z, h, water - (h > 139 ? 18 : 7));
}
