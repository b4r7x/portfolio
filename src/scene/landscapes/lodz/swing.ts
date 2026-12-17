import { Kind, type V, PI, cos, ease, mix, sin } from "../../geometry/field";
import type { Camera } from "./camera";

// Five-section PESA 122NaŁ. The front is at the stop line, the last
// two vestibules still under the canopy. Dimensions are in metres.
export const nose = -15,
  axis = -1.67,
  wire = 5.66;
export const tracks = [-9.36, axis, -axis, 9.36];
// Window boundaries run from the cab to the rear, measured as a
// fraction of each section between the articulated joints.
const windowPositions = [
  [0, 0.174, 0.342, 0.64, 1],
  [0, 0.316, 0.684, 1],
  [0, 0.347, 0.653, 1],
  [0, 0.316, 0.684, 1],
  [0, 0.329, 0.641, 0.792, 1],
] as const;
const amber = Kind.Chapel,
  steel = Kind.Film;
const side = (d: number, h: number, inset = 0): V => [axis - 1.2 + inset, h, nose + d];
const front = (u: number, h: number, recess = 0): V => {
  const roll = ease(2.61, 3.38, h);
  const width = 1.136 - 0.09 * roll - 0.081 * ease(0.62, 0.096, h);
  const rake = 0.575 * ease(0.735, 3.316, h) + 0.063 * roll;
  return [axis + u * width, h - 0.151 * roll * u ** 4, nose + 0.068 + 0.225 * u ** 4 + rake + recess];
};

function cab(camera: Camera) {
  const rand = camera.rnd;
  const strip = (a: number, b: number, h: number, tone: number, w: number, k = steel) => {
    const pts: V[] = [];
    for (let i = 0; i <= 12; i++) pts.push(front(mix(a, b, i / 12), h, -0.025));
    camera.run(pts, tone, w, k);
  };
  const cheek = (u: number, a: number, b: number, tone: number, w: number) => {
    const pts: V[] = [];
    for (let i = 0; i <= 8; i++) pts.push(front(u, mix(a, b, i / 8), -0.025));
    camera.run(pts, tone, w);
  };
  // Wraparound glass, a black bumper, and the low painted skirt.
  const bands = [
    [0.096, 0.172, 0.31],
    [0.172, 0.575, 0.543],
    [0.575, 0.754, 0.138],
    [0.754, 0.85, 0.538],
    [0.85, 1.125, 0.177],
    [1.125, 1.516, 0.115],
    [1.516, 1.981, 0.245],
    [1.981, 2.244, 0.312],
    [2.244, 2.514, 0.288],
    [2.514, 2.962, 0.121],
    [2.962, 3.14, 0.295],
    [3.14, 3.345, 0.495],
  ];
  for (const [a, b, t] of bands) {
    for (let j = 0; j < 12; j++) {
      const l = -1 + j / 6,
        h = l + 1 / 6;
      const rim = (j === 0 || j === 11) && a > 0.78;
      camera.face(
        [front(l, a), front(h, a), front(h, b), front(l, b)],
        rim ? 0.551 : t,
        0.36,
        steel,
        true,
        0.818,
      );
    }
  }
  for (const [h, t, w] of [
    [0.101, 0.851, 0.034],
    [0.186, 0.438, 0.023],
    [0.568, 0.715, 0.043],
    [0.744, 0.752, 0.042],
    [0.806, 0.946, 0.042],
    [1.126, 0.551, 0.028],
    [2.98, 0.472, 0.018],
    [3.321, 0.958, 0.066],
  ]) {
    strip(-1, 1, h, t, w);
  }
  for (const s of [-1, 1]) {
    cheek(0.953 * s, 0.16, 3.259, 0.867, 0.055);
    cheek(0.846 * s, 1.141, 2.965, 0.552, 0.029);
    cheek(0.77 * s, 0.167, 0.525, 0.428, 0.03);
    // Slotted intakes flanking the destination display.
    for (let n = 0; n < 6; n++) {
      const u = (0.56 + n * 0.055) * s;
      camera.line(front(u, 3.091 + n * 0.008, -0.051), front(u + s * 0.04, 3.271, -0.061), 0.672, 0.024);
    }
    const led = front(s * 0.727, 1.003, -0.06);
    camera.light(led, 0.438, 0.261, 1, Kind.Disc, 0.567);
    for (const n of [-1, 0, 1]) {
      const lamp = front(s * (0.718 + n * 0.141), 0.987 + 0.024 * n, -0.069);
      camera.light(lamp, 0.043, 0.039, 1.441, Kind.Disc, 3.117);
      camera.dot(lamp, 1.356, Kind.Disc, 1.069, "@");
    }
    strip(0.54 * s, 0.941 * s, 0.891, 0.861, 0.023, Kind.Disc);
    // The stalk extends clear of the flush cab glazing.
    const tip: V = [axis + 1.403 * s, 2.486, nose + 0.426];
    camera.run([[axis + 1.011 * s, 2.723, nose + 0.355], [tip[0], 2.676, tip[2]], tip], 0.873, 0.052);
    const mirror = (u: number, y: number): V => [tip[0] + u, y, tip[2] - 0.042];
    const corners = [
      mirror(-0.107, 2.508),
      mirror(0.107, 2.474),
      mirror(0.107, 2.161),
      mirror(-0.107, 2.106),
    ];
    camera.face(corners, 0.223, 0.326);
    camera.run([...corners, corners[0]], 0.734, 0.035);
  }
  // The headsign is a dot matrix. Leave it unreadable in either view.
  for (let j = 0; j < 49; j++) {
    if (j === 9 || j === 10 || j === 11 || j === 29) continue;
    for (let l = 0; l < 6; l++) {
      if (j % 4 === 0 || rand() > 0.387)
        camera.dot(
          front(-0.767 + 0.032 * j, 2.614 + 0.036 * l, -0.058),
          0.716 + 0.513 * rand(),
          amber,
          0.794,
          rand() < 0.482 ? "+" : "#",
        );
    }
  }

  strip(-0.803, 0.809, 2.88, 0.421, 0.028);
  // Reflected strips of the white shelter bend across the windscreen.
  for (const [u, a, power] of [
    [-0.83, -0.27, 0.527],
    [-0.623, 0.417, 0.352],
    [0.18, 0.795, 0.727],
    [0.53, 0.909, 0.573],
  ]) {
    const pts: V[] = [];
    for (let j = 0; j <= 18; j++) {
      const t = j / 18;
      pts.push(front(mix(u, a, t), 1.416 + 1.082 * t + 0.116 * sin(PI * t), -0.023));
    }
    camera.run(pts, power, 0.034);
  }
  for (let j = 0; j < 603; j++) {
    const u = rand() * 1.74 - 0.87,
      v = rand();
    camera.dot(
      front(u, 1.7 + 0.189 * cos(u * 3.6) + 0.712 * v, -0.029),
      (0.233 + 0.413 * rand()) * v,
      steel,
      0.754,
      rand() > 0.38 ? "/" : undefined,
    );
  }
  camera.run(
    [front(0.043, 1.118, -0.113), front(0.532, 1.784, -0.117), front(0.589, 2.271, -0.128)],
    0.841,
    0.038,
  );
  camera.line(front(0.526, 1.29, -0.152), front(0.647, 2.317, -0.151), 0.527, 0.053);
  for (const q of [-1, 1]) camera.dot(front(q * 0.123, 1.031, -0.052), 0.928, steel, 0.991, "o");
  camera.line(front(-0.069, 0.971, -0.06), front(0.091, 0.971, -0.06), 0.847, 0.046);
}

function passenger(camera: Camera, d: number, h: number) {
  const head: V[] = [];
  for (let n = 0; n < 13; n++) {
    const a = (PI * n) / 12;
    head.push(side(d + 0.104 * cos(a), h + 0.146 * sin(a), 0.134));
  }
  head.push(side(d - 0.091, h - 0.165, 0.134), side(d + 0.083, h - 0.165, 0.134));
  camera.face(head);
  camera.face([
    side(d - 0.054, h - 0.087, 0.134),
    side(d - 0.196, h - 0.206, 0.134),
    side(d - 0.246, h - 0.427, 0.134),
    side(d + 0.207, h - 0.408, 0.134),
    side(d + 0.151, h - 0.224, 0.134),
    side(d + 0.041, h - 0.126, 0.134),
  ]);
}

function windowBay(camera: Camera, a: number, b: number, base: number, cab = false) {
  const rand = camera.rnd;
  const glow = cab ? 0.245 : 0.599 + 0.469 * rand();
  if (!cab) {
    passenger(camera, a + (b - a) * (0.275 + 0.46 * rand()), 1.758 + 0.349 * rand());
    if (b - a > 1.55 && rand() > 0.52) passenger(camera, a + 0.172, 1.941);
  }
  const pt = (d: number, h: number) => side(d, h, 0.319);
  const top = 2.536;
  camera.face(
    [pt(a - 0.329, base), pt(b - 0.317, base), pt(b - 0.317, top), pt(a - 0.329, top)],
    glow,
    0.419,
    amber,
    true,
    0.793,
  );
  camera.line(pt(a - 0.325, 2.398), pt(b - 0.317, 2.398), glow + 0.364, 0.054, amber);
  camera.line(pt(a - 0.315, 1.295), pt(b - 0.323, 1.295), 0.409, 0.049, amber);
  const frame = [side(a, base), side(b, base), side(b, top), side(a, top)];
  camera.run([...frame, frame[0]], 0.723, 0.042);
  camera.line(side(a, 2.289), side(b, 2.289), 0.53, 0.041);
  camera.line(
    side(a + 0.016, base + 0.061),
    side(a + 0.016, 2.523),
    0.352,
    0.109,
    steel,
    0.733,
    undefined,
    true,
  );
  const glint = side(mix(a, b, 0.719), 2.491);
  camera.line(side(mix(a, b, 0.257), base + 0.232), glint, 0.428, 0.043);
  camera.line(side(mix(a, b, 0.46), base + 0.329), side(mix(a, b, 0.909), 2.523), 0.374, 0.033);
  if (base < 1) {
    const x = mix(a, b, 0.5);
    camera.line(side(x, 0.211), side(x, 2.676), 0.772, 0.078, steel, 0.753, undefined, true);
    camera.line(side(x + 0.036, 0.272), side(x + 0.036, 2.634), 0.53, 0.029);
    camera.dot(side(b - 0.126, 1.168), 0.941, Kind.Disc, 0.783, "o");
  }
}

function section(camera: Camera, start: number, end: number, j: number) {
  const wall = (a: number, b: number, t: number, density: number) => {
    camera.face([side(start, a), side(end, a), side(end, b), side(start, b)], t, density);
  };
  wall(0.094, 1.056, 0.329, 0.244);
  wall(1.056, 1.177, 0.92, 0.376);
  wall(2.55, 2.796, 0.268, 0.268);
  wall(2.815, 3.134, 0.462, 0.254);
  camera.face(
    [side(start, 3.134), side(end, 3.134), side(end, 3.342, 0.17), side(start, 3.342, 0.17)],
    0.653,
    0.272,
  );
  for (const [h, t, w] of [
    [0.11, 0.871, 0.058],
    [0.204, 0.532, 0.035],
    [1.039, 0.587, 0.036],
    [1.194, 0.816, 0.046],
    [2.58, 0.613, 0.052],
    [2.727, 0.352, 0.028],
    [2.81, 0.828, 0.036],
    [3.133, 0.725, 0.044],
    [3.342, 0.944, 0.083],
  ]) {
    const x = h > 3.18 ? 0.169 : 0;
    camera.line(side(start, h, x), side(end, h, x), t, w);
  }
  const len = end - start;
  const panes = windowPositions[j];
  for (let n = 1; n < panes.length; n++) {
    const door = (j === 0 && n === 2) || (j === 4 && n === 3) || ((j === 1 || j === 3) && n !== 2);
    const left = start + panes[n - 1] * len,
      right = start + panes[n] * len;
    windowBay(camera, left + 0.031, right - 0.031, door ? 0.431 : 1.209, j === 0 && n === 1);
    if (door) {
      for (const d of [left, right]) camera.line(side(d, 0.145), side(d, 2.732), 0.878, 0.052);
      camera.line(side(left, 0.277), side(right, 0.277), 0.899, 0.058);
    }
  }
  if (j % 2 === 0) {
    // The shallow fairing hides the running gear on the low-floor car.
    const mid = mix(start, end, j === 0 ? 0.688 : j === 4 ? 0.286 : 0.5);
    camera.bow(
      side(mid - 1.316, 0.11),
      side(mid - 1.257, 0.809),
      side(mid - 0.526, 0.846),
      0.733,
      0.054,
      steel,
      false,
    );
    camera.line(side(mid - 0.53, 0.846), side(mid + 0.531, 0.846), 0.745, 0.052);
    camera.bow(
      side(mid + 0.526, 0.846),
      side(mid + 1.293, 0.813),
      side(mid + 1.312, 0.11),
      0.726,
      0.052,
      steel,
      false,
    );
    for (let n = 0; n < 4; n++)
      camera.line(side(mid - 0.86, 0.269 + 0.132 * n), side(mid + 0.86, 0.269 + 0.132 * n), 0.429, 0.043);
  }
  if (j !== 4) {
    const v = [side(end, 0.131), side(end + 0.42, 0.131), side(end + 0.42, 3.32), side(end, 3.32)];
    camera.face(v, 0.16, 0.258);
    for (let i = 0; i < 6; i++)
      camera.line(side(end + i * 0.079, 0.164), side(end + i * 0.079, 3.308), i % 2 ? 0.243 : 0.58, 0.034);
  }
}

function collector(camera: Camera) {
  const pivot = (x: number, h: number, d: number): V => [axis + x, h, nose + d];
  for (const u of [-0.32, 0.32]) {
    const a = pivot(u, 3.331, 11.65),
      b = pivot(u * 0.51, 4.478, 10.18),
      d = pivot(u, wire - 0.129, 12.079);
    camera.run([a, b, d], 0.898, 0.068, steel, true);
    camera.line(pivot(u, 3.33, 10.22), pivot(u, 3.33, 12.46), 0.693, 0.092);
    camera.line(pivot(u, 3.373, 11.229), pivot(u, 4.41, 10.204), 0.554, 0.034);
  }
  camera.run(
    [
      pivot(-0.772, wire - 0.142, 12.08),
      pivot(-0.604, wire, 12.08),
      pivot(0.597, wire, 12.08),
      pivot(0.758, wire - 0.155, 12.08),
    ],
    0.966,
    0.069,
  );
}

export function swing(camera: Camera) {
  cab(camera);
  for (const s of [-1, 1]) {
    const p = (u: number, v: number): V => [axis + 1.2 * s, v, nose + u];
    for (const [a, b, t] of [
      [0.108, 0.613, 0.463],
      [0.613, 0.735, 0.183],
      [0.735, 1.152, 0.551],
      [1.152, 2.968, 0.241],
      [2.968, 3.22, 0.677],
    ]) {
      camera.face([front(s, a), front(s, b), p(1.041, b), p(1.041, a)], t, 0.302);
    }
    camera.line(front(s, 1.134), p(1.041, 1.154), 0.746, 0.038);
    camera.line(front(s, 3.257), p(1.041, 3.232), 0.783, 0.051);
  }
  for (const [j, start, end] of [
    [0, 1.027, 6.865],
    [1, 7.285, 12.519],
    [2, 12.939, 17.561],
    [3, 17.981, 23.215],
    [4, 23.635, 30.5],
  ]) {
    section(camera, start, end, j);
  }
  camera.face([side(1.09, 0.17), side(29.81, 0.17), side(29.81, 0.02, 0.23), side(1.09, 0.02, 0.23)]);
  collector(camera);
}
