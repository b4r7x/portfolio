import { Kind, type V, PI, cos, sin } from "../../geometry/field";
import type { Camera } from "./camera";
import { tracks, wire } from "./swing";

function cables(camera: Camera) {
  const stops = [-22.43, -11.12, 0.6, 25.6, 50.6, 75.6, 100.6];
  for (const z of stops) {
    const outside = z < 0;
    const l = outside ? -15.18 : -12.59,
      r = outside ? 14.12 : 12.59;
    const y = outside ? 6.573 : 5.93;
    if (z > -0.5) camera.line([l, y, z], [r, y, z], 0.421, 0.129, Kind.Film, 0.701, undefined, true);
    else camera.bow([l, y + 0.39, z], [0, y - 0.496, z], [r, y + 0.39, z], 0.416, 0.032, Kind.Film, false);
    for (const x of tracks) {
      camera.line([x, y - 0.043, z], [x, wire, z], 0.535, 0.046);
      camera.line([x - 0.142, wire + 0.032, z], [x + 0.142, wire + 0.032, z], 0.718, 0.056);
    }
  }
  for (const x of tracks) {
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1],
        b = stops[i];
      camera.line([x, wire, a], [x, wire, b], 0.733, 0.027, Kind.Film, 0.683);
      if (a < 0) {
        camera.bow(
          [x, wire + 0.85, a],
          [x, wire - 0.05, (a + b) * 0.5],
          [x, wire + 0.83, b],
          0.448,
          0.023,
          Kind.Film,
          false,
        );
        for (let j = 1; j < 5; j++) {
          const u = j / 5,
            z = a + (b - a) * u;
          camera.line([x, wire, z], [x, wire + 0.847 - 1.8 * (1 - u) * u, z], 0.441, 0.012);
        }
      }
    }
  }
  // The crossing's diagonal tension cables run back to the masts.
  camera.bow([-15.18, 7.23, -11.12], [-7.16, 6.27, -4], [-1.67, 6.16, 0.64], 0.429, 0.021, Kind.Film, false);
  camera.bow([-15.18, 7.34, -11.12], [3.68, 6.49, -8.13], [13.62, 7.31, 2.1], 0.464, 0.018, Kind.Film, false);
  camera.bow([4.97, 7.64, -11.12], [-3.13, 5.88, 1.31], [-12.56, 6.62, 6.7], 0.473, 0.031, Kind.Film, false);
}

function timetable(camera: Camera, x: number, z: number, dir: number) {
  const rand = camera.rnd;
  const p = (u: number, h: number, offset = 0): V => [x + u * dir, h, z + offset];
  camera.line(p(0, 4.39), p(1.812, 4.39), 0.72, 0.079);
  camera.line(p(0.69, 4.384), p(0.69, 4.146), 0.691, 0.043);
  camera.line(p(1.591, 4.384), p(1.591, 4.146), 0.642, 0.044);
  const frame = [p(0.262, 4.173), p(1.934, 4.173), p(1.934, 3.319), p(0.262, 3.319)];
  camera.face(frame, 0.123, 0.27);
  camera.run([...frame, frame[0]], 0.639, 0.059);
  for (let n = 0; n < 4; n++) {
    const y = 3.485 + n * 0.155;
    for (let i = 0; i < 33; i++) {
      if (i === 4 || (i > 23 && i < 28) || rand() < 0.21) continue;
      camera.dot(
        p(0.341 + 0.046 * i, y + 0.049 * rand(), -0.033),
        0.63 + 0.467 * rand(),
        Kind.Chapel,
        0.667,
        n === 3 ? "-" : undefined,
      );
    }
  }
  camera.light(p(1.085, 3.704, -0.025), 0.837, 0.425, 0.465, Kind.Chapel, 0.399);
  // Narrow freestanding timetable holder and its pale illuminated face.
  const glass = [p(0.312, 0.69), p(0.821, 0.69), p(0.821, 2.154), p(0.312, 2.154)];
  camera.face(glass, 0.413, 0.321, Kind.Face);
  camera.run([...glass, glass[0]], 0.484, 0.045);
  for (let i = 0; i < 7; i++)
    camera.line(p(0.367, 1.84 - 0.117 * i, -0.023), p(0.761, 1.84 - 0.117 * i, -0.023), 0.497, 0.024);
  for (const u of [0.329, 0.803]) camera.line(p(u, 0.217), p(u, 0.719), 0.692, 0.051);
}

function bench(camera: Camera, x: number, z: number) {
  const at = (u: number, y: number, d: number): V => [x + u, y, z + d];
  for (let j = 0; j < 7; j++) {
    const u = j / 6;
    camera.line(at(0.44 * u, 0.621, 0), at(0.44 * u, 0.621, 1.94), 0.617, 0.028);
    camera.line(
      at(0.447 + 0.082 * u, 0.682 + 0.411 * u, 0),
      at(0.447 + 0.082 * u, 0.682 + 0.411 * u, 1.94),
      0.576,
      0.028,
    );
  }
  for (const d of [0.091, 1.096, 1.878]) {
    camera.run(
      [at(0.22, 0.192, d), at(0.212, 0.613, d), at(0.47, 0.641, d), at(0.494, 1.113, d)],
      0.671,
      0.047,
    );
    camera.bow(at(0.028, 0.642, d), at(0.081, 1.012, d), at(0.465, 0.76, d), 0.713, 0.034, Kind.Film, false);
  }
}

function passenger(
  camera: Camera,
  x: number,
  z: number,
  ground: number,
  h: number,
  walk: number,
  umbrella = false,
) {
  const rand = camera.rnd;
  const s = h / 1.76;
  const at = (u: number, v: number, t = 0): V => [x + u * s, ground + s * v, z + s * (t - 0.21 * u)];
  const strength = 0.48 + 0.267 * rand();
  const top = (v: V[], ink: number) => {
    camera.face(v, ink, 0.193);
    camera.run([...v, v[0]], strength, 0.037);
  };
  for (const q of [-1, 1]) {
    const f = walk * q;
    top(
      [
        at(q * 0.109, 0.778),
        at(0.083 * q + f * 0.542, 0.376),
        at(q * 0.09 + f, 0.088),
        at(q * 0.108 + f + 0.103, 0.032),
        at(q * 0.02 + f - 0.041, 0.012),
        at(0.016 * q + f * 0.56, 0.333),
        at(q * 0.02, 0.783),
      ],
      0.181,
    );
  }
  const shade = 0.153 + rand() * 0.227;
  top(
    [
      at(-0.048, 1.473),
      at(-0.184, 1.408),
      at(-0.222, 1.25),
      at(-0.174, 1.038),
      at(-0.244, 0.651),
      at(0.204, 0.692),
      at(0.152, 1.146),
      at(0.197, 1.354),
      at(0.131, 1.424),
      at(0.045, 1.481),
    ],
    shade,
  );
  camera.line(at(-0.072, 1.406, -0.071), at(0.01, 0.742, -0.073), 0.414, 0.027);
  const head: V[] = [];
  for (let j = 0; j < 12; j++) {
    const a = (2 * PI * j) / 12;
    head.push(at(0.031 + 0.124 * cos(a), 1.607 + 0.159 * sin(a)));
  }

  top(head, 0.294);
  camera.line(at(-0.056, 1.695), at(0.176, 1.683), 0.694, 0.036);
  if (umbrella) {
    camera.run([at(0.163, 1.407), at(0.294, 1.089), at(0.228, 1.201), at(0.129, 2.111)], 0.782, 0.043);
    const cap: V[] = [];
    for (let j = 0; j <= 16; j++) {
      const a = (j * PI) / 16;
      cap.push(at(0.114 + 0.607 * cos(a), 1.795 + 0.245 * sin(a) + 0.082 * cos(a)));
    }
    top(cap, 0.26);
    camera.bow(at(-0.192, 1.744), at(-0.123, 1.967), at(0.122, 2.057), 0.591, 0.027, Kind.Film, false);
    camera.bow(at(0.392, 1.846), at(0.376, 2.024), at(0.122, 2.057), 0.691, 0.026, Kind.Film, false);
  } else {
    camera.run(
      [at(-0.162, 1.366, -0.069), at(-0.195, 1.056, -0.081), at(-0.139, 0.903, -0.052)],
      0.671,
      0.047,
    );
    if (rand() > 0.582)
      top(
        [
          at(-0.319, 0.966, -0.18),
          at(-0.113, 0.941, -0.18),
          at(-0.103, 0.564, -0.18),
          at(-0.307, 0.543, -0.18),
        ],
        0.281,
      );
  }
}

function signals(camera: Camera) {
  for (const x of [-15.18, 4.97]) {
    const dir = x < 0 ? 1 : -1,
      z = x < 0 ? -22.43 : -11.12;
    const p = (u: number, v: number, d = 0): V => [x + u * dir, v, z + d];
    camera.line(p(0, 0), p(0, 7.71), 0.537, 0.174, Kind.Film, 0.76, undefined, true);
    camera.line(p(-0.062, 0.081), p(-0.066, 7.721), 0.756, 0.038);
    camera.line(p(0, 0), p(0, 1.38), 0.531, 0.258, Kind.Film, 0.76, undefined, true);
    for (const y of [0.167, 0.362, 1.247, 1.422, 6.76, 6.938, 7.187, 7.493]) {
      camera.line(p(-0.131, y), p(0.129, y), 0.818, 0.054);
    }
    camera.run([p(0, 7.41), p(0.381, 7.744), p(1.628, 7.962)], 0.793, 0.062);
    camera.line(p(1.332, 7.946), p(1.939, 8.012), 0.724, 0.197);
    camera.light(p(1.619, 7.898), 0.666, 0.553, 0.998, Kind.Disc, 0.977);
    camera.light(p(1.619, 7.873), 0.23, 0.077, 1.316, Kind.Disc, 2.79);
    const box = [
      p(0.071, 3.469, -0.11),
      p(0.519, 3.469, -0.11),
      p(0.519, 2.309, -0.11),
      p(0.071, 2.309, -0.11),
    ];
    camera.face(box);
    camera.run([...box, box[0]], 0.627, 0.045);
    for (let n = 0; n < 3; n++) {
      const v = 3.257 - n * 0.362;
      camera.bow(
        p(0.173, v, -0.124),
        p(0.269, v + 0.227, -0.124),
        p(0.422, v, -0.124),
        0.732,
        0.041,
        Kind.Film,
        false,
        7,
      );
      if (n === (x < 0 ? 0 : 2))
        camera.light(p(0.291, v - 0.02, -0.158), 0.151, 0.145, 1.19, Kind.Disc, 1.87);
      else
        camera.bow(
          p(0.173, v, -0.124),
          p(0.269, v - 0.227, -0.124),
          p(0.422, v, -0.124),
          0.386,
          0.021,
          Kind.Film,
          false,
          7,
        );
    }
  }
}

export function interchange(camera: Camera) {
  signals(camera);
  passenger(camera, -13.7, -9.491, 0, 1.765, 0.193, true);
  passenger(camera, -13.04, -8.446, 0, 1.602, 0.106);
  passenger(camera, -7.52, -2.163, 0, 1.733, -0.18);
  for (const x of [-6.14, 6.14, -12.56, 12.56]) {
    const s = x < 0 ? 1 : -1;
    for (const z of [0.004, 25.038, 50.041]) timetable(camera, x, z, s);
    for (const z of [1.681, 12.32, 26.42]) bench(camera, x - 0.099, z);
  }
  const rand = camera.rnd;
  for (const [a, b] of [
    [-14.64, -10.65],
    [-8.063, -2.971],
    [2.971, 8.063],
    [10.65, 14.63],
  ]) {
    const h = 0.193;
    for (let j = 0; j < 21; j++) {
      const x = a + 0.284 + (b - a - 0.589) * rand();
      passenger(
        camera,
        x,
        0.541 + j * (2.236 + 1.672 * rand()),
        h,
        1.562 + 0.267 * rand(),
        0.046 + 0.108 * rand(),
        j % 13 === 1,
      );
    }
    const p = (x: number, z: number): V => [x, h, z];
    const bed = [p(a, 0), p(b, 0), p(b, 100), p(a, 100)];
    camera.face(bed, 0.295, 0.154, Kind.Face);
    camera.run([...bed, bed[0]], 0.641, 0.043, Kind.Face);
    for (const x of [a, b]) {
      const step = x === a ? 1 : -1;
      camera.line(p(x + 0.346 * step, 0), p(x + 0.346 * step, 96), 0.688, 0.163, Kind.Face, 0.771);
      camera.line(p(x + 0.232 * step, 0), p(x + 0.232 * step, 96), 0.493, 0.03, Kind.Face, 0.717);
    }
    for (let j = 0; j < 22; j++)
      camera.line(p(a, j * 1.541), p(b, j * 1.541), 0.342, 0.021, Kind.Face, 0.648);
  }

  cables(camera);
}
