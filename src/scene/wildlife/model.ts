import { Scene } from "../geometry/coordinates";
import { abs, cos, floor, hypot, max, min, random, sin, type V } from "../geometry/field";
import { Layer, type World } from "../geometry/world";

// The same tags identify the moving parts in the marks and the depth
// triangles. The attention shader uses these numbers for its joint masks.
export const enum Fur {
  Coat = Layer.Animal,
  Neck = 65,
  Mask = 66,
  NearEar = 67,
  FarEar = 68,
  RightAntler = 69,
  LeftAntler = 70,
  Brush = 71,
  Eye = 72,
  Lid = 73,
  Brow = 74,
  Muzzle = 75,
  Guard = 76,
  Hoof = 78,
  Pupil = 79,
}

export const bell = (a: number, b = 0) => Math.exp(-a * a - b * b);

export function norm(v: V): V {
  const scale = 1 / (hypot(...v) || 1);
  return [v[0] * scale, v[1] * scale, v[2] * scale];
}

export function offset(a: V, b: V, t = 1): V {
  return [a[0] + t * b[0], a[1] + t * b[1], a[2] + t * b[2]];
}

export function surface(
  world: World,
  tag: number,
  point: (u: number, v: number) => V,
  columns: number,
  rows: number,
) {
  let previous: V[] = [];
  for (let j = 0; j <= rows; j++) {
    const row: V[] = [];
    for (let i = 0; i <= columns; i++) {
      const p = point(i / columns, j / rows);
      row.push(p);
      if (i && j) world.block(tag, previous[i - 1], previous[i], p, row[i - 1]);
    }
    previous = row;
  }
}

// The feet lie in scene space. The head pivot is measured from the torso
// in centimetres and transforms with it before the head takes its own pose.
const poses = {
  [Scene.Lake]: { seed: 799996, scale: 2.283, x: 1074, foot: 676, angle: 0.426, yaw: 0.669, tilt: 0.158 },
  [Scene.Tracks]: { seed: 37181, scale: 5.18, x: 1068, foot: 742, angle: 1.088, yaw: 0.181, tilt: -0.198 },
  [Scene.Return]: { seed: 281083, scale: 2.714, x: 1051, foot: 742, angle: 0.746, yaw: 0.41, tilt: 0.114 },
};

const tones = [".:,;/", ".*:~+|", "-;:c+/", "rv+*;t", "u5/xfX", "hE0&*#", "KMW@&%"];

function light(n: V) {
  // A strong rim from the treeline, diffuse sky from above right and very
  // little fill. The eye highlights are drawn independently of the pupils.
  const key = max(0, -n[0] * 0.788 + n[1] * 0.481 + n[2] * 0.362);
  const rim = max(0, n[0] * 0.66 + n[1] * 0.54 - n[2] * 0.46);
  return 0.092 + 0.823 * key + 0.94 * rim ** 1.79 + 0.16 * (1 - abs(n[2])) ** 1.83;
}

export function rig(world: World) {
  const wolf = world.id === Scene.Tracks;
  const lake = world.id === Scene.Lake;
  const pose = poses[wolf ? Scene.Tracks : lake ? Scene.Lake : Scene.Return];
  const { scale, angle, yaw, tilt } = pose;
  const rand = random(pose.seed);
  const cp = cos(angle),
    sp = sin(angle);
  const cv = cos(yaw),
    sv = sin(yaw);
  const ct = cos(tilt),
    st = sin(tilt);

  function bodyDirection([x, y, z]: V): V {
    return [x * cp + z * sp, y, z * cp - x * sp];
  }
  function body(p: V): V {
    const [x, y, z] = bodyDirection(p);
    return [pose.x + scale * x, pose.foot - scale * y, scale * z];
  }
  const pivot = body(wolf ? [-49.5, 73.6, 2.4] : [-52.6, 158.5, 3.8]);
  const headScale = scale * (wolf ? 1.118 : 1.142);
  function headDirection([x, y, z]: V): V {
    return [cv * x - sv * (ct * z - st * y), y * ct + st * z, sv * x + cv * (ct * z - st * y)];
  }
  function head(p: V): V {
    const [x, y, z] = headDirection(p);
    return [pivot[0] + headScale * x, pivot[1] - headScale * y, pivot[2] + headScale * z];
  }

  function mark(tag: Fur, p: V, ink: number, size = 0.91, glyph?: string, tangent = 0) {
    let factor = 1;
    if (tag === Fur.Mask || tag === Fur.Guard) factor = wolf ? 0.817 : 0.721;
    else if (tag === Fur.LeftAntler || tag === Fur.RightAntler) factor = 0.652;
    else if (tag === Fur.NearEar || tag === Fur.FarEar) factor = 0.734;

    const strength = max(0.019, min(1.47, ink * factor));
    const row = tones[floor(min(6, max(0, strength * 6.86 + rand() - 0.41)))];
    const letter = glyph || row[floor(rand() * row.length)];
    world.mark(tag, ...p, strength, size, letter);
    if (tangent) world.tangent(tangent);

    // Reflections use the same animated coordinates. The shader displaces
    // them into the water after it applies the joints and the breathing.
    if (lake && rand() < 0.318) world.mark(tag + Layer.Mirror, ...p, 0.507 * strength, 1.072, "-");
  }

  return { wolf, scale, body, head, headDirection, bodyDirection, rand, light, mark, world };
}

export type Rig = ReturnType<typeof rig>;
