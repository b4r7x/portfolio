import { Scene, focal, water } from "../geometry/coordinates";
import { World, Layer, fromEye } from "../geometry/world";
import { Kind, random, mix, min, max, sin, cos, ease, limit, sqrt, PI, abs, type V } from "../geometry/field";
import { bell, surface } from "./model";
import { inhabit } from "./inhabit";

const tau = 2 * PI;
const air = Kind.Cloud,
  dust = Kind.Bank,
  land = Kind.High,
  needle = Kind.East,
  ice = Layer.Ice;

const brook = (y: number) => {
  const t = limit((y - 646) / 330);
  const x = 254 + 245 * t + sin(t * 9.56 - 0.611) * (102 + 37 * t) + 33 * sin(t * 16.883);
  const width = 3 + 173 * t ** 1.178 + 9 * (1 + sin(y * 0.092)) * (0.12 + t);
  return [x, width] as const;
};

function sky(world: World) {
  const rand = world.rnd;
  // A thin corona on the night side of a rising moon. Rotate the
  // terminator away from the crown. Two small banks of cloud pass it.
  const x = 731,
    y = 166;
  for (let i = 0; i < 10141; i++) {
    const a = tau * rand(),
      u = sqrt(rand()),
      s = cos(a) * u,
      t = sin(a) * u;
    const l = limit(0.075 + 0.28 * s + 0.87 * t + 0.246 * sqrt(1 - u * u));
    const terminator = ease(0.896, 1.027, (s + 0.487) ** 2 + (t - 0.267) ** 2);
    const e = (0.23 + 0.46 * rand() + 0.673 * l) * terminator + 0.099 * (1 - terminator);
    world.sky(
      x + 64 * s,
      y + 64 * t,
      -1131 + 64 * sqrt(1 - u * u),
      Kind.Disc,
      e,
      0.73 + 0.27 * rand(),
      terminator < 0.12 ? "." : undefined,
    );
  }
  for (let i = 0; i < 2986; i++) {
    const a = tau * rand(),
      d = 64 + 123 * rand() ** 3;
    world.sky(x + cos(a) * d, y + sin(a) * d, -1074, Kind.Disc, 0.244 * (1 - ease(64, 156, d)), 0.806, ".");
  }
  for (let j = 0; j < 57; j++) {
    const px = 1784 * rand() - 207,
      h = 53 + 492 * rand(),
      z = -723 + 311 * rand(),
      length = 94 + 316 * rand(),
      offset = tau * rand();
    const near = bell((px - x) / 331, (h - y) / 66);
    for (let i = 0; i < 235; i++) {
      const u = rand() * 2 - 1,
        w = 1 - u * u,
        a = h + 17 * sin(0.9 * u + offset) + 1.4 * sin(u * 18 + offset);
      const energy = (0.056 + 0.264 * near) * (0.691 + sin(11 * u + offset) ** 2 * 0.67) * w;
      world.sky(
        px + length * u,
        a + 18 * rand() ** 3 * w,
        z + 52 * sin(u),
        air,
        energy,
        0.726 + 0.161 * rand(),
        i % 4 ? "-" : ".",
      );
    }
  }
  for (let i = 0; i < 3231; i++) {
    const big = rand() ** 5;
    world.sky(
      rand() * 1780 - 270,
      12 + 705 * rand(),
      -633 + 517 * rand(),
      Kind.Film,
      0.073 + 0.43 * big,
      0.75 + 0.43 * rand(),
      big > 0.96 ? "+" : ".",
    );
  }
}

// A long series of ridges taken from distinct strips of the local DEM.
// The front ridge breaks into individual trees before it meets the river.
function ridges(world: World, grid: Uint16Array) {
  const rand = world.rnd,
    cols = 321;
  for (let layer = 0; layer < 3; layer++) {
    const profile = new Float32Array(cols);
    let low = 1e6,
      high = 0;
    for (let x = 0; x < cols; x++) {
      let m = 0;
      for (let y = layer * 21; y < min(77, layer * 21 + 31); y++) m = max(m, grid[y * cols + x] || 0);
      profile[x] = m;
      low = min(m, low);
      high = max(m, high);
    }
    function crest(x: number) {
      const p = limit((x + 231) / 1851);
      const u = 319 * (layer === 0 ? p : layer === 1 ? 1 - p : 0.18 + 0.613 * p);
      const column = Math.floor(u);
      const n = (mix(profile[column], profile[column + 1], u % 1) - low) / max(1, high - low);
      const glen = ease(419, 862, x);
      const slope = 51 + glen * (146 - 71 * layer) + 72 * ease(192, -158, x);
      const mountain = (120 + glen * 143) * (0.17 + 0.86 * n);
      const ribs = sin(0.069 * x) + 1.24 * sin(0.039 * x) + 0.833 * cos(0.146 * x);
      const gap = 119 * bell((x - 991) / 220);
      return (
        679 -
        (slope + mountain) * (0.827 - 0.158 * layer) +
        ribs * 1.101 +
        layer * 29 +
        gap * (1 - layer * 0.48)
      );
    }
    for (let i = 0; i < 2602; i++) {
      const x = -251 + (1886 * (i + rand())) / 2602,
        base = crest(x);
      const kx = crest(x + 2) - crest(x - 2);
      const light = ease(-3, 6, kx + 0.25 * (crest(x + 18) - crest(x - 18)));
      const near = 0.213 + 0.391 * ease(444, 761, x);
      const drift = 0.6 * cos(0.018 * x) + 0.4 * kx;
      const depth = -776 + layer * 203 + 54 * sin(x * 0.016);
      for (let j = 0; j < (layer ? 5 : 12); j++) {
        const t = rand() ** 2.36,
          h = (water - base) * t;
        const flank = x + drift * h * 0.364 + 7.13 * sin(h * 0.069 + x * 0.039);
        const etch = (0.74 + 0.39 * sin(h * 0.15 + flank * 0.164)) * (0.61 + 0.56 * rand());
        const shade = near * (0.362 + 0.928 * light) * (1 - 0.3 * layer) * etch * (1 - t);
        world.sky(
          flank,
          base + h,
          depth + t * 132,
          land,
          shade,
          0.67 + 0.316 * rand(),
          j % 6 ? undefined : "/",
        );
      }
      world.sky(
        x,
        base,
        depth,
        land,
        (0.151 + 0.441 * light) * (1 - 0.294 * layer),
        0.753,
        i % 7 ? "." : "-",
      );
    }
  }
  for (let j = 0; j < 815; j++) {
    const x = rand() * 1839 - 214;
    const h = 7 + (rand() ** 1.71 * 47 + 8) * (1 + 0.23 * sin(x * 0.048));
    const y = 659 + 32 * cos(0.0056 * x) + 13 * sin(0.017 * x) + rand() * 24;
    for (let i = 0; i < h * 0.914; i++) {
      const v = rand(),
        dx = (rand() - 0.5) * v * h * 0.39;
      world.sky(
        x + dx,
        y - h + v * h,
        -350 + 73 * v,
        Kind.Wood,
        0.082 + rand() * 0.283,
        0.692 + 0.245 * rand(),
      );
    }
  }
}

export function tree(world: World, x: number, y: number, d: number, height: number, tone: number) {
  const rand = world.rnd;
  const side = (rand() - 0.54) * 0.058,
    base = 0.022 * height;
  const a = fromEye(x, y, d),
    h = height * (1 - d / focal);
  const lean = (u: number) => a[0] + side * u * h + sin(4.5 * u + x) * 0.009 * h;
  for (let i = 0; i < height * 1.161; i++) {
    const u = rand(),
      k = rand() - 0.5;
    world.mark(
      needle,
      lean(u) + base * k * (1 - u),
      a[1] - u * h,
      d + base * sqrt(1 - k * k),
      tone * (0.211 + 0.361 * rand()),
      0.821,
      "|",
    );
  }
  // Opposed, down-swept branches with curled, lit ends. In a turn the
  // front of a bough covers its own trunk.
  const layers = height < 180 ? 18 : 46;
  const phi = tau * rand();
  const wide = height * (0.123 + 0.079 * rand()) * (1 - d / focal);
  for (let j = 0; j < layers; j++) {
    const u = 0.061 + (0.94 * (j + rand() * 0.79)) / layers;
    const t = j * 2.399 + phi;
    const width = wide * (1 - u) ** 0.611 * (0.69 + 0.561 * rand());
    const b = cos(t) * width,
      z = sin(t) * width * 0.86;
    const top = a[1] - h * u,
      root = lean(u);
    const lift = (0.673 + 0.573 * rand()) * width;
    const strike = (0.387 + 0.613 * (sin(t + 0.6) * 0.5 + 0.5)) * (0.66 + 0.48 * rand()) * tone;
    for (let i = 0; i < width * 2.661; i++) {
      const p = rand(),
        l = rand() ** 1.35,
        g = (1 - p) ** 0.723;
      const spread = width * 0.283 * l * g;
      const v = width * 0.028 * sin(31 * p) + spread * (0.937 - 0.414 * cos(p * 41));
      const weight = strike * (0.311 + 0.74 * rand()) * (0.57 + 0.81 * ease(0.738, 0.0, l));
      const X = root + p * b + spread * sin(t) * (rand() - 0.57) * 1.54;
      const Y = top + lift * (0.29 * p + 0.264 * sin(p * PI)) - 0.109 * width * p ** 9 + v;
      const Z = d + z * p + spread * cos(t);
      world.mark(needle, X, Y, Z, weight, 0.672 + 0.362 * rand(), i % 9 ? undefined : "/");
      if (i % 4 === 0) world.mark(needle, X, Y - 0.027 * h * g * rand(), Z, weight * 1.42, 0.817, "*");
    }
  }
}

// The light across the valley coils towards the right edge. Screen height
// is inverted to a true level water plane for parallax on turns.
function river(world: World) {
  const rand = world.rnd;
  for (let j = 0; j < 808; j++) {
    const y = 645 + rand() * 360;
    const [center, b] = brook(y);
    const w = b * (1.064 + 0.133 * rand()),
      span = w * (0.25 + 1.32 * rand());
    const cx = center + (2 * rand() - 1) * (w - span * 0.5);
    const phase = rand() * tau;
    const z = focal * (1 - 302 / (y - 450));
    const shade = 0.28 + 0.57 * rand();
    for (let i = 0; i < span * 0.648; i++) {
      const u = rand() - 0.5;
      const x = cx + span * u;
      const ripples =
        sin(x * 0.075 + phase) + 0.61 * sin(0.196 * x + 0.12 * y) + 0.73 * sin(0.051 * x - 0.17 * y);
      const energy = (1 - abs(u) * 2) * shade * (0.31 + 0.46 * rand()) * (0.68 + 0.72 * abs(ripples));
      const [a] = fromEye(x, y, z);
      world.mark(
        Kind.Water,
        a,
        752 + ripples * 1.917,
        z,
        0.151 + energy * 1.23,
        0.863 + 0.349 * rand(),
        i % 8 ? "-" : ".",
      );
    }
    for (const s of [-1, 1]) {
      const x = center + s * (b + 2);
      const n = 7 + 22 * rand();
      for (let i = 0; i < n; i++) {
        const d = rand() ** 2;
        const power = (1 - d) * (0.071 + 0.163 * rand()) * (1 + 0.72 * abs(cos(0.086 * x)));
        world.sky(
          x + 7 * sin(y * 0.17 + s) + d * s * (117 + 46 * sin(y * 0.741)),
          y + 4 * rand() + d * 12,
          z + 5,
          ice,
          power,
          0.739 + 0.239 * rand(),
        );
      }
    }
  }
  for (let i = 0; i < 21411; i++) {
    const y = 644 + rand() * 362;
    const [center, w] = brook(y);
    const x = rand() * 1157 - 229;
    if (abs(x - center) < w * 0.94) continue;
    const z = focal * (1 - 307 / (y - 450));
    const fold =
      sin(x * 0.037 + y * 0.08) + 0.61 * cos(x * 0.047 - y * 0.023) + 0.33 * cos(0.112 * y - 0.33 * x);
    const e = (0.124 + 0.223 * rand()) * (0.937 + 0.323 * fold);
    world.sky(x, y + 3 * rand(), z, land, e, 0.764 + 0.331 * rand(), i % 3 ? undefined : "-");
  }
  for (const [x, y, z, h, a] of [
    [-16, 701, -71, 211, 0.487],
    [51, 741, -56, 115, 0.443],
    [492, 723, -152, 105, 0.376],
    [560, 713, -117, 143, 0.469],
    [597, 768, -152, 247, 0.443],
    [654, 704, -52, 192, 0.462],
    [702, 787, 17, 257, 0.431],
    [685, 824, 76, 151, 0.363],
    [582, 752, 32, 89, 0.586],
    [1182, 686, -247, 184, 0.476],
    [1359, 693, -176, 412, 0.424],
    [1383, 756, -33, 510, 0.616],
    [1492, 823, 129, 750, 0.81],
    [1318, 786, 103, 251, 0.531],
    [1413, 831, 221, 248, 0.591],
    [1513, 813, 203, 370, 0.732],
    [-104, 841, 138, 368, 0.591],
    [-15, 890, 173, 237, 0.68],
  ]) {
    tree(world, x, y, z, h, a);
  }
}

function slope(x: number, z: number) {
  const bank = 1 - ease(682, 836, x);
  const edge = ease(302, 497, z);
  const west = ease(1187, 1366, x);
  return (
    742 +
    bank * 22 +
    west * (22 - 41 * cos(x * 0.011)) +
    edge * (58 + 21 * sin(0.036 * x + 0.007 * z) + 25 * cos(0.023 * x - 0.017 * z)) +
    0.79 * sin(x * 0.046 + z * 0.04) +
    1.12 * cos(x * 0.019 - z * 0.074)
  );
}

function bank(world: World) {
  const rand = world.rnd;
  function ground(a: number, b: number): V {
    const z = -276 + b * 891;
    const x = 711 + 836 * a + 24 * sin(0.021 * z) + 0.039 * z + 13 * cos(z * 0.047);
    return [x, slope(x, z), z];
  }
  surface(world, ice, ground, 49, 39);

  for (let j = 0; j < 40521; j++) {
    const u = rand(),
      v = rand();
    const [x, y, z] = ground(u, v);
    const edge = ease(379, 246, z) + ease(0.11, 0.0, u);
    const dapple =
      sin(0.033 * x + 0.017 * z) +
      0.669 * cos(0.019 * x - 0.062 * z) +
      cos(x * 0.042 + z * 0.053) +
      0.674 * cos(0.17 * x + z * 0.08);
    const path = ease(0.03, 0.24, u) * (1 - ease(0.54, 0.96, u));
    const shade = (0.329 + 0.694 * rand()) * (0.523 + 0.29 * dapple);
    const hollow = 1 - 0.67 * bell((x - 1021) / 129, (z - 50) / 162);
    const ink = (0.136 + shade) * (0.224 + 0.319 * edge + 0.389 * path) * hollow;
    world.mark(ice, x, y - 0.75 - rand() * 2.9, z, ink, 0.68 + 0.441 * rand(), j % 6 === 0 ? "-" : undefined);
  }
  // Bent silver grass and fern heads on either shoulder of the approach.
  for (let j = 0; j < 1230; j++) {
    const [x, y, z] = ground(rand(), rand());
    const high = 1 + ease(857, 744, x) * 8 + ease(1196, 1352, x) * 8 + ease(291, 384, z) * 4.154;
    const h = (0.61 + rand() ** 3) * high * 8.46;
    const phase = tau * rand();
    const bend = h * (rand() - 0.429) * 0.866;
    const shade = 0.074 + 0.58 * rand();
    for (let i = 0; i < 2 + h * 0.707; i++) {
      const u = rand();
      const X = x + u * (bend + 0.32 * h * sin(u * 2.7 + phase));
      const Y = y - h * (u - 0.21 * u * u);
      const Z = z + u * 5.13 * sin(phase);
      world.mark(needle, X, Y, Z, shade * (0.33 + 0.684 * u), 0.68, i % 3 ? "/" : "|");
      if (i % 4 === 0) world.mark(needle, X + 1.32, Y - 0.91, Z, 0.74 * shade, 0.81, "*");
    }
  }
}

function snowfall(world: World) {
  const rand = world.rnd;
  for (let i = 0; i < 3941; i++) {
    const d = rand() ** 1.8,
      z = -413 + d * 1044;
    world.sky(
      -278 + rand() * 2091,
      -174 + rand() * 1274,
      z,
      dust,
      (0.156 + 0.52 * rand() ** 2) * (0.51 + 0.54 * d),
      0.609 + 0.67 * d,
      i % 26 === 0 ? "*" : i % 9 ? "." : "+",
    );
  }
}

export function cold(wolf: boolean, map: Uint16Array) {
  const world = new World(wolf ? Scene.Tracks : Scene.Return);
  // The cut exchanges only the subject. Both shots must generate the same
  // terrain, snowfall and tree positions before the animal is sampled.
  world.rnd = random(764961);
  sky(world);
  ridges(world, map);
  river(world);
  bank(world);
  snowfall(world);
  inhabit(world);
  return world.finish(true);
}
