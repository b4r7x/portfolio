import { Scene } from "../../geometry/coordinates";
import { Kind, abs, cos, sin, ease, sqrt, max, min } from "../../geometry/field";
import { Layer, World, fromEye } from "../../geometry/world";
import { Line, type Imprint } from "./block";
import { landscape } from "./coast";
import { panorama } from "./panorama";
import { breakers } from "./surf";
import { wheel } from "./wheel";

// On this side of the book, the camera looks west. Positions below follow
// the print from the offshore break to the inn on the eastern headland.
export function sea() {
  const world = new World(Scene.Wave);
  const rand = world.rnd;
  const print: Imprint = (line, x, y, letter, strength, height, tangent, u, v) => {
    let px: number, py: number, depth: number;
    let ink = strength,
      size = height / 5.81;
    let layer: number = Kind.Film,
      copies = 1;

    switch (line) {
      case Line.Moon:
      case Line.Halo:
        px = 398 + 1.449 * x;
        py = 166 + y * 1.449;
        depth = -1227 + 139 * sqrt(max(0, 1 - u * u - v * v));
        layer = Kind.Disc;
        size *= 1.229;
        copies = 3;
        ink *= line === Line.Halo ? 1.09 : 0.596;
        break;
      case Line.Mist:
      case Line.Cloud:
        px = x * 1.037;
        py = 44 + y * 1.131;
        depth = -899 - 34 * sin(0.027 * y);
        layer = Kind.Cloud;
        ink *= 0.776;
        if (px > 790 && py > 147) ink *= 0.287;
        break;
      case Line.Bird:
        px = 694 + 1.22 * (x - 697);
        py = 197 + 1.009 * (y - 245);
        depth = -264 + 36 * v + 0.78 * u;
        layer = Kind.Birds;
        size *= 1.361;
        copies = 2;
        ink *= 0.866;
        break;
      case Line.Fuji:
        px = 944 + 1.23 * (x - 693);
        py = 686 + 0.665 * (y - 542);
        depth = -984 + 292 * sqrt(max(0, 1 - u * u)) * v;
        ink *= 0.978 * ease(806, 761, x) * (0.711 + 0.317 * ease(0.24, 0.56, v));
        copies = 2;
        size *= 1.077;
        break;
      case Line.Bough:
        if (y > 305) {
          px = 1526 + (x - 1434) * 1.066;
          py = 665 + (y - 565) * 0.708;
          depth = -104 + 61 * cos(x * 0.021) + sin(y * 0.092) * 26;
          ink *= 0.577;
        } else {
          px = 1551 + (x - 1432) * 1.19;
          py = 102 + y * 0.637;
          depth = 186 + 64 * sin(0.017 * x) + 0.354 * (y - 71);
          ink *= 0.756;
        }
        layer = Kind.West;
        size *= 1.063;
        break;
      case Line.FarBoat:
        px = 310 + 1.056 * (x - 880);
        py = 682 + 1.065 * (y - 587);
        depth = 63 + 0.38 * (x - 880) + 8 * cos(0.057 * x);
        layer = Kind.Skiff;
        size *= 1.082;
        ink *= 1.13;
        break;
      case Line.Island:
      case Line.Ridge:
        px = 197 + (x - 164) * 0.913;
        py = 672 + 0.896 * (y - 552);
        depth = -647 + 87 * cos(0.026 * x);
        ink *= 0.318 * (0.14 + 0.86 * ease(542, 231, px));
        break;
      case Line.Distant:
        px = 750 + (x - 692) * 1.112;
        py = 672 + 0.772 * (y - 537);
        depth = -543 + 98 * u + 23 * sin(0.012 * x);
        ink *= 0.451 * ease(750, 867, px);
        break;
      case Line.Bank:
      case Line.Roof:
      case Line.Lantern:
      case Line.Reflection:
        px = 1102 + 1.047 * (x - 1051);
        py = 668 + 1.13 * (y - 552);
        if (px < 1018 && py < 619) ink *= ease(792, 1018, px);
        depth = -179 + 67 * sin(0.009 * x) + 0.21 * (x - 1098) + 0.39 * (y - 506);
        layer = line === Line.Reflection ? Kind.Water : line === Line.Lantern ? Layer.Light : Kind.Chapel;
        if (layer === Kind.Chapel && x > 1054) size *= 1.038;
        ink *= line === Line.Bank ? 0.529 : 0.859;
        break;
      case Line.Sea:
      case Line.Light:
        px = 1.126 * x - 52;
        py = 676 + 1.076 * (y - 545) - 7 * ease(758, 917, px);
        depth = -72 + (y - 542) * 3.54;
        layer = Kind.Water;
        ink *= line === Line.Light ? 0.547 : 0.926;
        break;
      case Line.Break:
      case Line.Spray: {
        px = 1.204 * x - 37;
        py = 686 + 1.377 * (y - 611);
        const curl = 1 - ease(271, 667, py);
        // Water bends through the crest and falls forwards at the lip.
        depth =
          104 + 155 * curl + 0.254 * (py - 496) + 32 * sin(px * 0.014 + py * 0.006) + 11 * cos(py * 0.023);
        layer = line === Line.Break ? Layer.Foam : Layer.Blade;
        size *= 1.098;
        ink *= 0.996;
        if (line === Line.Spray) {
          depth += 87 * (rand() - 0.47);
          size *= 0.989;
          copies = 2;
          ink *= 0.88;
        } else if (y < 453 && rand() < 0.478) copies = 2;
        break;
      }
      case Line.Swell:
        px = 964 + (x - 667) * 1.126;
        py = 801 + 1.098 * (y - 588) - 37 * ease(741, 943, px);
        depth = 222 + 2.35 * (py - 768) + 27 * cos(0.021 * x);
        layer = Kind.Water;
        ink *= 0.73;
        break;
      case Line.Flat:
      case Line.Wake:
        px = 1.147 * x - 91;
        py = 782 + 1.349 * (y - 619) - 28 * ease(697, 910, px);
        depth = 273 + 1.709 * (py - 754) + 41 * sin(x * 0.016) + 19 * cos(0.036 * y);
        layer = line === Line.Wake ? Layer.Blade : Kind.Water;
        size *= 1.003;
        ink *= 0.898;
        break;
    }
    if (px < -193 || px > 1575 || py < -49 || py > 988 || ink < 0.016) return;
    for (let j = 0; j < copies; j++) {
      const spread = j ? (layer === Kind.Disc ? 1.761 : 1.117) : 0;
      world.sky(
        1414 - px + spread * (rand() - 0.5),
        py + spread * (rand() - 0.5),
        depth + spread * rand(),
        layer,
        ink * (copies === 1 ? 1.175 : 0.932),
        min(1.69, max(0.672, size)) * (0.946 + rand() * 0.114),
        letter,
      );
      world.tangent(-tangent);
    }
  };
  landscape(print);
  panorama(print);
  breakers(print);
  pagoda(world);
  millrace(world);
  wheel(world);
  world.project("nuke-skills");
  return world.finish();
}

// The wake begins at the actual point where the paddles meet the swell.
function millrace(world: World) {
  const [x, y, z, span] = world.pin;
  const bottom = y + span * 0.443 + 17;
  const rand = world.rnd;
  for (let i = 0; i < 12388; i++) {
    const u = rand() * 2 - 1,
      v = rand();
    const away = 4 + v * (121 - 72 * u * u);
    const X = x + u * (126 + away * 0.818);
    const Y = bottom - 7 + away * 0.485 + 2.7 * sin(u * 7.7 + v * 21) + 1.4 * rand();
    const Z = z - 51 + away * 1.47;
    const stripe = sin(Y * 0.91 + 1.91 * cos(X * 0.036) + X * 0.016);
    const ink = (1 - v) * (0.643 + 0.37 * stripe) * (1 - u * u) * (0.334 + 0.755 * rand());
    world.mark(Kind.Water, X, Y, Z, ink, 0.837 + 0.191 * rand(), i % 3 ? "-" : "~");
    if (v < 0.221 && abs(u) < 0.66 && rand() < 0.471)
      world.mark(Layer.Blade, X, Y, Z + 9, 0.468 + 0.427 * rand(), 0.81, i % 3 ? "+" : "o");
  }
}

// The roof ridges rise at the corners, each layer narrower and set back
// from the one below. There is a cavity behind every projecting eave.
function pagoda(world: World) {
  const k = Kind.Chapel,
    rand = world.rnd;
  const p = (x: number, y: number, d: number) =>
    fromEye(1414 - (1312 + x + 0.331 * d), 634 + (y - 600) * 0.72 + 0.102 * d, -226 + d);
  for (let j = 0; j < 5; j++) {
    const span = 37 - 3.68 * j,
      y = 600 - j * 23;
    const roof = (u: number, v: number, t: number) => {
      const w = span * (1 - 0.798 * t);
      const eave = 5.781 * u * u * v * v + 1.763 * (u * u + v * v);
      return p(w * u, y - 0.589 * t * span + (1 - t) * (2.01 - eave) + 2.19 * sin(t * 3.14), w * v);
    };
    for (const s of [-1, 1]) {
      const wall = (u: number, t: number) => p(span * 0.457 * u, y - 10 + 36 * t, s * span * 0.41);
      world.block(k, wall(-1, 0), wall(1, 0), wall(1, 1), wall(-1, 1));
      for (let h = -4; h <= 4; h++)
        world.rib(k, wall(h / 4, 0.34), wall(h / 4, 1), h % 2 ? 0.466 : 0.816, 0.778);
      for (const side of [0, 1]) {
        const face = (u: number, v: number) => (side ? roof(s, u, v) : roof(u, s, v));
        for (let i = 0; i < 32; i++) {
          const a = i / 16 - 1,
            b = a + 1 / 16;
          for (let n = 0; n < 6; n++) {
            const l = n / 6,
              h = (n + 1) / 6;
            world.block(k, face(a, l), face(b, l), face(b, h), face(a, h));
            world.mark(
              k,
              ...face(a, l),
              (0.286 + 0.29 * rand()) * (i % 4 ? 0.784 : 1.4),
              0.813,
              i % 2 ? "/" : "-",
            );
          }
          world.rib(k, face(a, 0), face(b, 0), 0.884, 0.866);
          world.rib(k, face(a, 0.127), face(b, 0.127), 0.546, 0.726);
        }
        world.rib(k, face(s, 0), face(s, 1), 0.978, 0.944);
      }
    }
  }
  world.rib(k, p(0, 493, 0), p(0, 443, 0), 0.933, 0.973);
  for (let j = 0; j < 7; j++) {
    const y = 476 - 3 * j,
      d = 6 - 0.51 * j;
    world.rib(k, p(-d, y, 0), p(d, y, 0), 0.985, 0.864);
  }
}
