import { Kind, type V, PI, abs, cos, mix, sin } from "../../geometry/field";
import type { Camera } from "./camera";

// Piotrkowska Centrum. Four rows of clustered white posts carry the
// three aisles. The transverse fold rises to a ridge in the middle,
// dips over the outer posts, then turns back up at the cantilevers.
const half = 16.5,
  outer = 12.56,
  inner = 6.14,
  aisle = 9.36;
const bays = 12,
  pitch = 100 / bays;
const rails = [0, 3.07, inner, aisle, outer, half];
const height = (x: number, z: number) => {
  const d = abs(x);
  const gable = d <= outer ? 13.25 - 0.182 * d : 10.964 + 0.194 * (d - outer);
  return gable + (0.15 + 0.437 * (d / half) ** 3) * sin((PI * z) / pitch) ** 2;
};
const at = (x: number, z: number, drop = 0): V => [x, height(x, z) - drop, z];

// Curved bands in the printed ETFE membrane turn through adjoining
// cushions. Light and dark hatching separate the colours in one ink.
function cushion(camera: Camera, j: number, s: number, i: number) {
  const z = j * pitch,
    l = rails[i],
    r = rails[i + 1];
  const pt = (u: number, v: number, drop = 0): V => {
    const a = at(s * mix(l, r, u), z + pitch * v, drop);
    a[1] += 0.31 * sin(PI * u) * sin(PI * v);
    return a;
  };
  const detailed = j < 5;
  const rows = detailed ? 6 : 3,
    cols = detailed ? 4 : 2;
  for (let m = 0; m < rows; m++)
    for (let n = 0; n < cols; n++) {
      const u = n / cols,
        v = m / rows,
        w = (n + 1) / cols,
        h = (m + 1) / rows;
      const a = pt(u, v),
        b = pt(w, v),
        d = pt(u, h),
        e = pt(w, h);
      const ph = 0.793 * i + 0.686 * j + s * 0.372;
      const colour = 0.178 + 0.214 * (1 + sin(ph * 4.29 + u * 1.72 + 3.1 * v));
      const bright = 0.822 + 0.166 * cos(3 * u + 6 * v + ph);
      const t = sin(ph * 1.7 + u * 2.7 + v * 5.2) > 0.35;
      const density = detailed ? 0.282 : 0.171;
      camera.face([a, b, e], t ? bright : colour, density, Kind.Wood, true, 0.762, t ? "/" : undefined);
      camera.face([a, e, d], t ? bright * 0.744 : colour * 0.693, density, Kind.Wood, true, 0.747);
    }
  if (j < 6) {
    for (const dir of [-1, 1]) {
      const arc: V[] = [];
      for (let m = 0; m <= 9; m++) {
        const v = m / 9;
        const u = (i + j) % 2 === 0 ? 0.146 + 0.708 * v : 0.854 - 0.708 * v;
        arc.push(pt(u + dir * 0.292 * sin(v * PI), v, 0.025));
      }
      camera.run(arc, 0.694, 0.031, Kind.Wood);
    }
  }
  for (const u of [0, 0.5]) {
    if (u && j > 3) continue;
    camera.run([pt(u, 0, 0.053), pt(u, 0.5, 0.047), pt(u, 1, 0.053)], u ? 0.384 : 0.566, u ? 0.028 : 0.091);
  }
  if (detailed) {
    camera.line(pt(0, 0.5, 0.061), pt(1, 0.5, 0.061), 0.541, 0.058, Kind.Wood);
    camera.line(pt(0, 0, 0.083), pt(1, 1, 0.083), 0.49, 0.045);
  }
}

function tree(camera: Camera, x: number, j: number) {
  const z = j * pitch,
    d = abs(x),
    s = Math.sign(x);
  const centre = d === inner;
  const rise = centre ? 4.7 : 4.32;
  const main = centre ? 0 : s * half;
  const side = s * aisle;
  const root = (u: number, v: number, h: number): V => [x + s * u, h, z + v];
  const hub = at(x, z, 0.4);
  // The posts are bundles, each tube peeling away at a different
  // level to carry one of the transverse and longitudinal arches.
  const toes: V[] = [root(-0.157, -0.1, 0.14), root(0.157, -0.1, 0.14), root(0, 0.184, 0.14)];
  for (let n = 0; n < 3; n++) {
    const t = toes[n];
    camera.line(
      t,
      [t[0], rise + 0.113, t[2]],
      n === 0 ? 0.942 : n === 1 ? 0.622 : 0.785,
      0.226,
      Kind.Film,
      0.741,
      undefined,
      true,
    );
    camera.line(t, [t[0], 0.421, t[2]], 0.624, 0.264, Kind.Film, 0.747, undefined, true);
  }
  const arm = (u: number, to: number, offset: number, w: number, tone: number) => {
    const a = root(u, -0.1, rise - 0.21),
      b = root(u, -0.1, centre ? 10.16 : 9.11);
    const tip = at(to, z, 0.217 + offset);
    camera.bow(a, b, tip, tone, w, Kind.Film, true, j < 5 ? 14 : 7);
  };
  arm(centre ? -0.157 : 0.157, main, 0, centre ? 0.251 : 0.231, 0.934);
  arm(centre ? 0.157 : -0.157, side, 0.024, 0.213, 0.824);
  camera.line(root(0, 0.184, rise - 0.17), hub, 0.627, 0.184, Kind.Film, 0.744, undefined, true);
  for (const q of [-1, 1]) {
    if ((j === 0 && q < 0) || (j === bays && q > 0)) continue;
    const back = z + q * pitch * 0.5;
    const b = at(x, back, 0.217);
    camera.bow(root(0, 0.174, rise), root(0.048, 0.17, 9.92), b, 0.739, 0.187, Kind.Film, true, 9);
    const branch = centre ? x * 0.5 : s * (outer + half) * 0.5;
    camera.bow(
      root(centre ? -0.148 : 0.119, -0.083, rise + 0.655),
      root(0, 0.576 * q, 10.06),
      at(branch, back, 0.169),
      0.723,
      0.143,
      Kind.Film,
      true,
      9,
    );
    if (j < 3) {
      camera.bow(
        root(0, 0.15, rise + 1.49),
        root(0.083, 0.454 * q, 9.76),
        at(s * aisle, back, 0.138),
        0.602,
        0.097,
        Kind.Film,
        true,
        7,
      );
    }
  }
  // Slim spokes below every knot spread the load into the foil frame.
  const n = j < 5 ? 10 : 4;
  for (let i = 0; i < n; i++) {
    const a = (i * PI * 2) / n;
    const u = cos(a),
      v = sin(a);
    if ((j === 0 && v < -0.02) || (j === bays && v > 0.02)) continue;
    const t = at(x + 2.42 * u, z + 2.78 * v, 0.16);
    camera.line([x + 0.19 * u, hub[1] - 0.77, z + 0.19 * v], t, 0.689, 0.077);
  }
  camera.line(hub, root(0, 0, hub[1] - 0.91), 0.88, 0.386, Kind.Film, 0.744, undefined, true);
  if (j < 7) {
    const glow = root(-0.249, -0.196, 4.817);
    camera.light(glow, 0.346, 0.772, 0.828, Kind.Disc, 1.076);
    camera.line(root(-0.222, -0.21, 4.65), root(-0.222, -0.21, 5.04), 1.062, 0.081, Kind.Disc);
  }
}

function portal(camera: Camera, j: number) {
  const z = j * pitch;
  for (const s of [-1, 1]) {
    tree(camera, s * inner, j);
    tree(camera, s * outer, j);
    for (let i = 0; i < rails.length - 1; i++) {
      const l = rails[i] * s,
        r = rails[i + 1] * s;
      camera.line(
        at(l, z, 0.097),
        at(r, z, 0.097),
        j ? 0.775 : 0.966,
        j ? 0.178 : 0.288,
        Kind.Film,
        0.77,
        undefined,
        true,
      );
      if (!j) camera.line(at(l, z, -0.107), at(r, z, -0.107), 0.843, 0.082);
    }
    const a = at(0, z, 0.436),
      b = at(s * 3.1, z, 0.282);
    camera.line(a, b, 0.772, 0.106);
    if (!j) camera.line(at(0, z, -0.249), at(s * outer, z, -0.249), 0.52, 0.04);
  }
  const tip = at(0, z, 0.625);
  camera.line(tip, at(0, z, 0.148), 0.761, 0.086);
  camera.light(tip, 0.692, 0.68, 1.031, Kind.Disc, 0.945);
  camera.light(tip, 0.163, 0.114, 1.437, Kind.Disc, 2.77);
}

export function canopy(camera: Camera) {
  for (let j = 0; j <= bays; j++) portal(camera, j);
  for (let j = 0; j < bays; j++) {
    const z = j * pitch;
    for (const s of [-1, 1]) {
      for (let i = 0; i < rails.length - 1; i++) cushion(camera, j, s, i);
      const lip: V[] = [];
      for (let k = 0; k <= 8; k++) lip.push(at(s * half, z + (k * pitch) / 8, 0.077));
      camera.run(lip, 0.877, 0.231, Kind.Film, true);
      // Frosted wind screens between the outside columns.
      const pane = (u: number, h: number): V => [s * (outer + 0.17), h, z + pitch * u];
      if (j < 8) {
        camera.face(
          [pane(0, 2.37), pane(1, 2.37), pane(1, 6.17), pane(0, 6.17)],
          0.236,
          0.106,
          Kind.Face,
          false,
        );
        for (const y of [2.37, 6.17]) camera.line(pane(0, y), pane(1, y), 0.626, 0.091);
        for (let i = 1; i < 5; i++) camera.line(pane(i / 5, 0.315), pane(i / 5, 6.17), 0.319, 0.032);
      }
    }
  }
}
