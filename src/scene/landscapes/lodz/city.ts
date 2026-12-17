import { Kind, type V, PI, cos, sin } from "../../geometry/field";
import { type Camera, origin } from "./camera";

// Vertical façades are specified by two points on the ground and
// a floor count. All mullions and window lights use the same plane.
type Facade = (u: number, h: number) => V;
const building = Kind.High;
function wall(camera: Camera, at: Facade, length: number, height: number, tone: number) {
  const skin = [at(0, 0), at(length, 0), at(length, height), at(0, height)];
  camera.face(skin, tone, 0.048, building);
  camera.run([...skin, skin[0]], 0.586, 0.097, building);
}

function light(camera: Camera, at: Facade, l: number, b: number, w: number, h: number, ink: number) {
  camera.face(
    [at(l, b), at(l + w, b), at(l + w, b + h), at(l, b + h)],
    ink,
    0.243,
    Kind.Chapel,
    false,
    0.746,
  );
}

function avenue(camera: Camera) {
  const rand = camera.rnd;
  // Deep, pale fins between narrow bands of glass on the north side.
  // An arcade and a recessed ground floor run the length of the block.
  const at: Facade = (u, h) => [28.76, h, 26.8 + u];
  const across: Facade = (u, h) => [28.76 + u, h, 26.8];
  const height = 26.42,
    w = 2.176,
    n = 32;
  for (const [front, bays] of [
    [at, n],
    [across, 9],
  ] as const) {
    const len = bays * w;
    wall(camera, front, len, height, 0.238);
    for (const y of [4.57, 5.47, 13.69, 23.93, 26.42]) {
      camera.line(front(0, y), front(len, y), 0.579, 0.168, building);
      camera.line(front(0, y - 0.248), front(len, y - 0.248), 0.284, 0.086, building);
    }
    for (let i = 0; i < bays; i++) {
      const left = w * i;
      const shade = 0.317 + 0.273 * rand();
      camera.line(front(left, 5.47), front(left, height), shade, 0.32, building, 0.754, "|");
      camera.line(front(left + 0.534, 5.47), front(left + 0.534, height), 0.376, 0.138, building, 0.711, "|");
      camera.line(front(left, 0), front(left, 4.57), 0.463, 0.245, building);
      for (let j = 0; j < 5; j++) {
        const base = 5.53 + 4.064 * j;
        camera.line(front(left + 0.553, base + 0.5), front(left + w, base + 0.5), 0.354, 0.164, building);
        const glow = rand();
        if (glow > 0.651 || (j === 4 && i % 3 === 0) || (j === 3 && i % 4 === 2)) {
          light(camera, front, left + 0.589, base + 0.761, w - 0.831, 2.736, 0.483 + 0.382 * rand());
          camera.line(
            front(left + 0.599, base + 3.46),
            front(left + w - 0.552, base + 3.46),
            0.626,
            0.091,
            Kind.Chapel,
          );
          if (i % 4 === 2)
            for (let k = 0; k < 4; k++)
              camera.line(
                front(left + 0.594, base + 2.139 + k * 0.274),
                front(left + w - 0.55, base + 2.139 + k * 0.274),
                0.617,
                0.031,
                Kind.Chapel,
              );
        }
      }
      if (i % 3 === 0) light(camera, front, left + 0.31, 0.88, w - 0.62, 2.921, 0.334);
    }
  }
  // Flat roof and exposed mechanical penthouse.
  const cap: Facade = (u, h) => [29.558, h, 33.5 + u];
  camera.run(
    [cap(0, height), cap(0, height + 1.79), cap(27, height + 1.79), cap(27, height)],
    0.479,
    0.145,
    building,
  );
}

// The stepped slabs and inset loggias of the east-west avenue's
// housing estate. Deep vertical slots separate the concrete stairs.
function slabs(camera: Camera) {
  const rand = camera.rnd;
  const block = (x: number, z: number, pairs: number, stories: number) => {
    const at: Facade = (u, h) => [x + u, h, z];
    const q: Facade = (u, h) => [x, h, z + u];
    const width = pairs * 4.32,
      h = stories * 2.88 + 1.743;
    wall(camera, at, width, h, 0.251);
    wall(camera, q, 13.25, h, 0.195);
    camera.run([at(0.6, h), at(0.6, h + 2.6), at(4.5, h + 2.6), at(4.5, h)], 0.671, 0.232, building);
    camera.line(at(0.928, h + 2.6), at(0.928, h + 5.33), 0.487, 0.105, building);
    for (let j = 0; j <= pairs; j++) {
      const u = j * 4.32;
      camera.line(at(u, 0), at(u, h), 0.554, 0.255, building);
      if (j % 3 === 1) camera.line(at(u + 0.55, 0), at(u + 0.55, h), 0.383, 0.308, building);
    }
    for (let i = 0; i < stories; i++) {
      const b = i * 2.88 + 1.14;
      camera.line(at(0, b), at(width, b), 0.46, 0.34, building);
      if (i % 2 === 0) camera.line(q(0, b), q(13.23, b), 0.41, 0.148, building);
      for (let j = 0; j < pairs; j++) {
        const l = j * 4.32 + 0.54;
        const glow = rand();
        if (glow > 0.513) {
          light(camera, at, l, b + 0.311, 2.678, 1.761, 0.446 + 0.387 * rand());
        } else if (j % 3 === 0) {
          camera.line(at(l, b + 0.613), at(l + 2.746, b + 0.613), 0.471, 0.195, building);
        }
      }
    }
  };
  for (const [x, z, bays, h] of [
    [-12.6, 149, 3, 18],
    [0.36, 154, 3, 20],
    [13.32, 152, 3, 22],
    [26.28, 159, 3, 19],
    [52.37, 177, 4, 21],
    [69.65, 184, 3, 23],
    [82.61, 181, 3, 19],
  ])
    block(x, z, bays, h);
}

function trees(camera: Camera) {
  const rand = camera.rnd;
  for (const [x, z, h] of [
    [-14.68, 6.41, 4.88],
    [15.1, 3.8, 5.2],
    [15.32, 11.31, 5.35],
    [15.48, 18.75, 4.79],
    [15.2, 28.63, 5.85],
  ]) {
    const at = (u: number, v: number, t = 0): V => [x + u, h * v, z + t];
    camera.line(at(0, 0), at(0.088, 0.801), 0.366, 0.122, building);
    for (let j = 0; j < 7; j++) {
      const a = (j * PI * 2) / 7;
      const u = 1.179 * cos(a),
        t = 0.937 * sin(a);
      camera.bow(
        at(0.06, 0.274),
        at(0.3 * u, 0.559, t * 0.408),
        at(u * 0.742, 0.903, t),
        0.361,
        0.042,
        building,
        false,
        6,
      );
      const q = 0.183 * rand() + 0.673;
      for (let n = 0; n < 122; n++) {
        const d = rand(),
          b = PI * 2 * rand();
        const v = q + 0.203 * d * sin(b);
        const uptake = 0.183 + 0.334 * rand() * (1 - d) * (0.612 + 0.41 * cos(a));
        camera.dot(
          at(u * 0.682 + d * 0.846 * cos(b), v, t + 0.551 * rand()),
          uptake,
          building,
          0.664 + 0.235 * rand(),
        );
      }
    }
  }
}

function stars(camera: Camera) {
  const rand = camera.rnd;
  for (let i = 0; i < 2846; i++) {
    const a = 1.49 * rand() - 0.748;
    const h = 0.456 * rand() - 0.031;
    const d = 513 + 427 * rand();
    const strength = 0.111 + 0.45 * rand() ** 1.8;
    const p: V = [origin[0] + d * sin(a), origin[1] + h * d, origin[2] + d * cos(a)];
    camera.dot(p, strength, Kind.Meadow, 0.731 + 0.418 * rand(), rand() < 0.86 ? "." : "+");
    if (i % 37 === 1 && h > 0.135) {
      const size = 1.956 + 3.262 * rand();
      camera.line([p[0], p[1] - size, p[2]], [p[0], p[1] + size, p[2]], 0.413, 0.18, Kind.Meadow, 0.624, "|");
      camera.line(
        [p[0] - size * 0.719, p[1], p[2]],
        [p[0] + size * 0.719, p[1], p[2]],
        0.439,
        0.168,
        Kind.Meadow,
        0.619,
        "-",
      );
    }
  }
}

export function city(camera: Camera) {
  trees(camera);
  avenue(camera);
  slabs(camera);
  stars(camera);
}
