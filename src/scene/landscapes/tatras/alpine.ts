import { water, Scene } from "../../geometry/coordinates";
import { Field, Kind, cos, sin, cast, min, mix, PI, sqrt, ease, type V } from "../../geometry/field";
import { World, Layer } from "../../geometry/world";
import { chapel } from "../church/chapel";
import { dawn } from "./light";
import { ridge } from "./ridge";
import { boat, spruce } from "./timber";

// Plane y=687 is shared by the feet of the two pylons, the jetty,
// and the hull. The reflected samples use that plane in the vertex pass.
export function highland(
  [summit, horizon]: readonly [Uint16Array, Uint16Array],
  project: boolean,
  extend: (world: World) => void,
) {
  const scene = new World(project ? Scene.Peaks : Scene.Form);
  const raw = new Field();
  if (horizon.length === 321 * 77) ridge(raw, horizon, true);
  ridge(raw, summit);
  if (!project) cast(raw, Kind.Chapel, chapel(), 0.51, 49400, 0.778);
  boat(raw);
  dawn(raw);
  const { sheet, mesh } = raw.bake();
  const rnd = scene.rnd;
  const transform = (k: number, x: number, y: number, z: number): V => {
    if (k === Kind.High || k === Kind.Face || k === Kind.Cross) {
      const size = k === Kind.High ? 685 : project ? 577 : 556;
      const center = project ? 1230 : 1093;
      const taper = ease(512, 866, center + x * size);
      const depth = k === Kind.High ? min(-533, -1708 + z * 172) : min(-143, -513 + z * 177);
      return [center + x * size, water + 81 - y * size * mix(0.124, 1, taper), depth];
    }
    if (k === Kind.Chapel) return [1240 + x * 210, water - 5 - y * 210, -29 + z * 210];
    if (k === Kind.Skiff) {
      const s = project ? 116 : 156;
      return [(project ? 772 : 922) + x * s, water - y * s, 338 + z * s];
    }
    return [x, y, z];
  };
  for (let i = 0; i < mesh.length; i += 12) {
    const k = mesh[i + 3];
    const pt = (j: number) => transform(k, mesh[i + j], mesh[i + j + 1], mesh[i + j + 2]);
    if (!project || k !== Kind.Cross) scene.triangle(k, pt(0), pt(4), pt(8));
  }
  for (let i = 0; i < sheet.length; i += 8) {
    const x = sheet[i],
      y = sheet[i + 1],
      z = sheet[i + 2],
      k = sheet[i + 3],
      a = sheet[i + 4],
      size = sheet[i + 5];
    const char = String.fromCharCode(sheet[i + 6] + 32);
    if (k === Kind.Cloud) {
      scene.sky(720 + x * 1480, 470 - y * 1230, -1468 + z * 131, k, 0.518 * a, size, char);
      continue;
    }
    if (k === Kind.Water) {
      const depth = y * 1123;
      scene.mark(k, 811 + (x - 0.5) * 2301, water - 2 + z * 1.63, depth, a * (0.471 + 0.761 * y), size, char);
      continue;
    }
    if ((project && k === Kind.Cross) || (k === Kind.High && rnd() > 0.211)) continue;
    const [X, Y, Z] = transform(k, x, y, z);
    if (Y > water + 8 || X < -400 || X > 1920) continue;
    let gain: number;
    let reflection: number;
    switch (k) {
      case Kind.High:
        gain = 0.371;
        reflection = 0;
        break;
      case Kind.Cross:
        gain = 1.32;
        reflection = 1;
        break;
      case Kind.Face:
        gain = project ? 0.764 : 1.238;
        reflection = 0.137;
        break;
      case Kind.Chapel:
        gain = 0.849;
        reflection = 0.27;
        break;
      case Kind.Skiff:
        gain = 0.892;
        reflection = 0.97;
        break;
      default:
        continue;
    }
    const ink = a * gain;
    scene.mark(k, X, Y, Z, ink, size * (k === Kind.Chapel ? 0.911 : 0.96), char);
    // Keep the draw even for the solid cross and the unreflected horizon.
    if (rnd() < reflection) {
      scene.mark(k + Layer.Mirror, X, Y, Z, ink * 0.497, size, char);
    }
  }

  lakeSurface(scene);
  if (project) {
    scene.project("specdivide");
    abutments(scene);
  }

  extend(scene);
  return scene.finish();
}

function lakeSurface(scene: World) {
  const rnd = scene.rnd;
  // Continue the plane back to the foothills. A short horizon leaves
  // black air between the last visible water sample and the survey.
  const grid: V[] = [];
  for (let j = 0; j <= 81; j++) {
    const d = j < 24 ? -1912 + j * 76 : -88 + (j - 24) * 19;
    for (let i = 0; i <= 115; i++) {
      const point: V = [
        (i + 0.24 * sin(j * 0.843 + i * 2.52)) * 23 - 540,
        water,
        d + 3.81 * cos(i * 0.934 + j * 1.117),
      ];
      const n = grid.push(point) - 1;
      if (j && i) scene.block(Kind.Water, grid[n - 117], grid[n - 116], point, grid[n - 1]);
    }
  }
  for (let j = 0; j < 12513; j++) {
    const x = -332 + 2314 * rnd();
    const z = 42 - rnd() * 738;
    const shade = 0.051 + (0.51 + 0.344 * cos(0.076 * x + 0.034 * z)) * 0.423 * rnd();
    scene.mark(Kind.Water, x, water, z, shade, 0.77, "-");
  }
}

function abutments(world: World) {
  const rand = world.rnd,
    temp = new Field();
  temp.rnd = rand;
  for (const side of [-1, 1]) {
    const x0 = 997 + side * 154;
    for (let j = 0; j < 6490; j++) {
      const a = 2 * PI * rand(),
        q = sqrt(rand()),
        s = sin(a) * q;
      const x = x0 + cos(a) * q * 121;
      const z = 91 + s * 97;
      const y = water - 33 * (1 - q * q) + 4 * cos(16 * a) + 5 * cos(x * 0.118) + 2 * cos(z * 0.383);
      const v = 0.46 + 0.23 * sin(y * 0.617) + 0.28 * cos(z * 0.064) + 0.16 * rand();
      world.mark(Layer.Rock, x, y, z, v, 0.838);
      if (j % 3 === 0) world.mark(Layer.Rock + Layer.Mirror, x, y, z, v * 0.636, 0.819);
    }
    for (let i = 0; i < 11; i++) {
      const x = x0 + side * (rand() * 62 - 16);
      const h = 12 + 86 * rand() ** 1.7,
        y = water - 12 - rand() * 7;
      temp.size = temp.depth = 0;
      spruce(temp, Layer.Spruce, x, -y, 157 + rand() * 42, h, 90 + h * 5);
      const a = temp.bake().sheet;
      for (let j = 0; j < a.length; j += 8)
        world.mark(Layer.Spruce, a[j], -a[j + 1], a[j + 2], a[j + 4], a[j + 5]);
    }
  }
  // Walkway through the struts. Fine wear along the edge of each plank.
  for (let j = 0; j < 48; j++) {
    const x = 781 + j * 9;
    const height = 655 + 5 * sin(j * 0.069);
    for (let k = 0; k < 4; k++) world.rib(Layer.Spar, [x, height + k, 147], [x + 8, height + k, 147], 0.791);
    world.rib(Layer.Spar, [x, height, 147], [x, height, 96], 0.511);
    if (j % 4 === 0) {
      world.rib(Layer.Spar, [x, height - 25, 147], [x, height + 11, 147], 0.679);
      world.rib(Layer.Cable, [x, height - 25, 147], [x + 36, height - 25, 147], 0.582);
    }
  }
}
