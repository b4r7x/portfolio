import { Fur, type Rig, norm, bell, surface, offset } from "./model";
import { PI, sin, cos, abs, sqrt, min, max, ease, mix, limit, type V } from "../geometry/field";

const tau = 2 * PI;

// Transverse sections perpendicular to the long axis of the face.
// Each cheek has its own full point, independently of forehead and jaw.
type Section = [z: number, halfWidth: number, chin: number, top: number, widest: number];
const stagHead: Section[] = [
  [-12, 0.19, -2, 1, -1],
  [-10, 7.8, -7, 7, 0],
  [-6, 10.83, -11.78, 11.86, -1],
  [-1, 11.86, -16, 13.8, -2.16],
  [4, 13.16, -16.3, 13.56, -2.1],
  [8.6, 12.98, -17.41, 10.9, -1.85],
  [12.32, 11.74, -17.98, 7.67, -2.41],
  [15.2, 9.43, -19.42, 4.14, -4.41],
  [18.54, 8.14, -19.8, -1.11, -7.69],
  [23.35, 6.83, -20.6, -6.76, -11.89],
  [28.33, 6.64, -23.61, -10.82, -15.7],
  [31.78, 6.84, -25.13, -13.21, -17.32],
  [33.97, 6.71, -25.23, -14.29, -18.38],
  [35.9, 5.74, -23.37, -15.45, -18.73],
  [37, 3.8, -21.42, -16.76, -19.27],
  [37.77, 0.16, -19.37, -18.92, -19.16],
];
const wolfHead: Section[] = [
  [-12.03, 0.31, -2, 1, 0.1],
  [-10.53, 7.86, -7.1, 8.21, 1],
  [-7.6, 11.35, -11.83, 10.76, -1.1],
  [-4.33, 13.49, -13.54, 11.43, -1.89],
  [0.72, 14.61, -15.36, 11.03, -2.41],
  [5.36, 14.15, -16.94, 10.17, -2.58],
  [9.33, 12.39, -16.59, 8.67, -2.49],
  [12.13, 10.91, -16.7, 6.92, -2.25],
  [13.88, 8.96, -16.73, 5.24, -3.32],
  [15.82, 7.56, -16.59, 2.52, -4.77],
  [18.5, 6.54, -16.01, -0.16, -6.02],
  [22.8, 5.64, -15.93, -1.88, -8.13],
  [26.16, 5.32, -14.97, -3.54, -9.41],
  [28.21, 4.76, -13.1, -4.81, -9.03],
  [29.21, 3.13, -11.7, -6.34, -9.21],
  [29.55, 0.09, -9.39, -9.01, -9.2],
];

function slice(rows: Section[], z: number) {
  let j = 0;
  while (j < rows.length - 2 && rows[j + 1][0] < z) j++;
  const a = rows[max(0, j - 1)],
    b = rows[j],
    c = rows[j + 1],
    d = rows[min(rows.length - 1, j + 2)];
  const h = c[0] - b[0],
    u = limit((z - b[0]) / h),
    v = 1 - u;
  const at = (k: number) =>
    b[k] * v * v * (1 + 2 * u) +
    c[k] * u * u * (1 + 2 * v) +
    v * u * ((v * h * (c[k] - a[k])) / (c[0] - a[0]) - (u * h * (d[k] - b[k])) / (d[0] - b[0]));
  return [at(1), at(2), at(3), at(4)];
}

function profile(wolf: boolean) {
  const rows = wolf ? wolfHead : stagHead,
    napeZ = rows[0][0],
    noseZ = rows[rows.length - 1][0];
  const eyeZ = wolf ? 15.51 : 12.41,
    eyeY = wolf ? 0.82 : -0.26;
  const lip = (z: number) =>
    wolf
      ? -10.92 - 0.121 * (z - 19) + 0.49 * sin((z - 19) * 0.471)
      : -18.05 - 0.266 * (z - 22) + 0.314 * sin((z - 20) * 0.456);
  function width(y: number, z: number, section = slice(rows, z)) {
    const [halfWidth, chin, top, widest] = section;
    const a = abs((y - widest) / (y > widest ? top - widest : widest - chin));
    const offset = y - eyeY + 0.248 * (z - eyeZ);
    const cheek = bell((z - eyeZ + 3.48) / 4.3, (offset + 4) / 3.67);
    const orbit = bell((z - eyeZ) / 2.71, offset / 1.76);
    const brow = bell((z - eyeZ + 0.72) / 3.48, (offset - 2.27) / 1.52);
    const canal = bell((z - eyeZ - 3.1) / 3.66, (offset + 1.16) / 1.26);
    const fold = bell((y + 0.44 * z + 5.76) / 1.1, (z - 18.9) / 6.43);
    const jaw = bell((y - lip(z)) / 0.518, (z - (wolf ? 23.41 : 31.35)) / 7.68);
    const relief = 0.91 * cheek - 0.74 * orbit + 1.04 * brow - 0.47 * canal - 0.81 * jaw - 0.254 * fold;
    return (halfWidth + relief) * max(0, 1 - a ** (a > 0.99 && halfWidth < 1 ? 2 : 2.31)) ** 0.506;
  }

  function cheek(side: number, y: number, z: number, d = 0): V {
    return [side * (width(y, z) + d), y, z];
  }
  function point(side: number, u: number, v: number): V {
    const z = mix(napeZ, noseZ, u),
      section = slice(rows, z);
    const h = sin((v - 0.5) * PI);
    const [, chin, top, widest] = section;
    const y = widest + h * (h > 0 ? top - widest : widest - chin);
    return [side * width(y, z, section), y, z];
  }
  function normal(side: number, y: number, z: number): V {
    return norm([
      side * 0.22,
      width(y - 0.11, z) - width(y + 0.11, z),
      width(y, z - 0.11) - width(y, z + 0.11),
    ]);
  }
  return { point, cheek, normal, eyeZ, eyeY, lip, noseZ };
}
type Face = ReturnType<typeof profile>;

function coat(rig: Rig, face: Face, side: number) {
  const { wolf, head, headDirection, mark, rand, light } = rig;
  const { point, normal, eyeY, eyeZ, lip, noseZ } = face;
  const n = wolf ? 16216 : 9923;
  for (let i = 0; i < n; i++) {
    const p = point(side, i % 4 === 0 ? 0.97 - 0.48 * rand() : rand(), rand()),
      [x, y, z] = p;
    const outward = normal(side, y, z),
      view = headDirection(outward);
    if (view[2] < -0.383 && rand() > 0.21) continue;
    const a = abs(x),
      dz = z - eyeZ,
      h = y - eyeY + 0.248 * dz,
      top = outward[1];
    const edge = (1 - abs(view[2])) ** 2;
    const d = y - lip(z),
      chin = ease(noseZ - 13, noseZ - 4, z) * ease(-0.06, -1.86, d);
    const muzzle = ease(noseZ - 14, noseZ - 6, z) * ease(-0.65, 0.58, d) * ease(6, 1.18, d);
    const cleft = ease(noseZ - (wolf ? 14 : 15), noseZ - 8, z) * bell(d / 0.974);
    const tear = bell((dz - 3.92) / 3.61, (h + 1.16) / 1.37);
    const lid = bell(dz / (wolf ? 2.16 : 3.26), h / 1.87);
    const brow = bell((dz + 0.96) / 3.23, (h - 2.14) / 1.54);
    const bone = bell((h + 3.06 - 0.078 * dz * dz) / 2.86, (dz + 2.67) / 4.88);
    const blaze = bell((a - 2.93) / 2.27, (z - eyeZ) / 8.14) * ease(-0.3, 0.5, top);
    const bridge = bell(a / 4.2, (dz - 11.7) / 10.98) * ease(0, 0.71, top);
    const jowl = bell((y + 11.8 + 0.41 * (z - 12)) / 3.22, (z - 13.2) / 9.3);
    const margin = bell((a - 6) / 1.62, (dz - 12.14) / 4.94);
    const noise =
      sin(0.921 * z + 1.47 * y - 0.82 * x) + 0.584 * sin(z * 1.72 - y * 0.315) + 0.933 * (rand() - 0.5);

    let brightness: number;
    if (wolf) {
      const cream = ease(-0.37, -2.71, h + 0.024 * dz * dz - 0.41 * noise) * ease(-18, -10, y);
      const band = bell((a - 6.15) / 2.46, (y - 4.81) / 2.39);
      const jet = bell((a - 3.12) / 1.43, (y + 1.4) / 3.41);
      const blazeMask = bell(a / 2.6, (y - 3.96) / 6.33);
      brightness =
        0.172 +
        0.319 * cream +
        0.347 * bone +
        0.197 * chin +
        0.267 * muzzle +
        0.35 * brow +
        0.087 * blaze +
        0.188 * margin -
        0.19 * blazeMask +
        0.102 * bridge +
        0.278 * band -
        0.169 * jet -
        0.24 * tear -
        0.067 * jowl +
        0.054 * noise;
    } else {
      const pale = bell(dz / 4.9, (h + 2.63) / 1.52);
      const trench = bell((dz - 8.98) / 6.51, (h + 2.7 + 0.64 * dz) / 2.8);
      brightness =
        0.153 +
        0.62 * chin +
        0.282 * muzzle +
        0.214 * bone +
        0.461 * brow +
        0.168 * blaze +
        0.118 * bridge +
        0.493 * pale -
        0.417 * tear +
        0.113 * jowl -
        0.22 * trench +
        0.045 * noise;
    }

    const key = light(view);
    const inEye = Math.hypot(dz / (wolf ? 1.62 : 2.23), h / (wolf ? 0.92 : 1.27));
    const pocket = ease(0.853, 1.32, inEye);
    brightness = max(0, brightness + key * (wolf ? 0.449 : 0.409) + 0.117 * edge - 0.793 * lid) * pocket;
    const jawline = bell((z - 17.4) / 11, (y + 17.6 + (z - 16) * 0.276) / 1.96);
    if (!wolf) brightness += jawline * 0.207;
    brightness *= 1 - 0.999 * cleft;
    if (view[2] < -0.01) brightness *= 0.641;
    const tip = wolf ? 28.7 : 35.47;
    const softPad = ease(tip - 0.28, tip + 0.55, z) * ease(wolf ? 3.67 : 5.21, wolf ? 2.36 : 3.88, a);
    const hide = ease(wolf ? 3.87 : 3.66, wolf ? 2.19 : 2.3, abs(y + (wolf ? 7.846 : 17.93)));
    brightness *= 1 - (0.17 + 0.81 * hide) * softPad;
    if (a < (wolf ? 2.61 : 3.89) && z > tip + 0.44 && hide > 0.631) continue;

    const fur = (wolf ? 1.271 : 0.314) * bell((z - 5.3) / 8.82, (y + 3.71) / 8.84);
    const hair = offset(p, outward, 0.154 + 0.743 * rand() ** 3);
    const bristle: V = [side * (0.237 + 1.03 * fur), -0.4 - 0.8 * fur, -0.69 + 0.38 * top];
    const comb = headDirection(bristle),
      theta = Math.atan2(comb[1], comb[0]) + 0.14 * noise;
    const length = rand() ** 2 * (0.31 + 5.71 * fur);
    const start = offset(hair, bristle, length);
    if (brightness < 0.028) continue;
    mark(
      Fur.Mask,
      head(start),
      brightness * (0.594 + 0.583 * rand()),
      0.487 + 0.293 * rand(),
      undefined,
      theta,
    );
    if (fur > 0.064 && rand() < fur * 0.718) {
      const step = 0.47 + rand() * 1.04;
      for (let j = 1; j <= 4; j++) {
        const tip = offset(start, bristle, step * j);
        tip[1] -= 0.12 * j * j;
        mark(Fur.Guard, head(tip), brightness * (1 - 0.114 * j), 0.667, j === 3 ? "/" : "-", theta);
      }
    }
  }
}

export function muzzle(rig: Rig) {
  const face = profile(rig.wolf);
  for (const side of [-1, 1]) {
    surface(rig.world, Fur.Mask, (u, v) => rig.head(face.point(side, u, v)), 71, 46);
    coat(rig, face, side);
    eye(rig, face, side);
    lowerJaw(rig, face, side);
  }
  nose(rig);
}

// The cornea sits above the line of the cheek. The lid follows its
// curvature, and the inner corner descends into the tear duct.
function eye(rig: Rig, face: Face, side: number) {
  const { wolf, head, headDirection, mark, rand, world } = rig;
  const { eyeZ, eyeY } = face;
  // Orient the entire opening on the orbital rim. Projecting each part of
  // the iris onto the fur would collapse the pupil when the head turns.
  const forward = wolf ? 0.909 : 0.554,
    lateral = sqrt(1 - forward * forward);
  const n: V = [side * lateral, 0.039, forward];
  const reach = wolf ? 2.31 : 2.48;
  const half = wolf ? 1.055 : 1.315;
  const center = offset(face.cheek(side, eyeY, eyeZ), n, wolf ? 1.565 : 1.21);
  const point = (u: number, v: number, pad = 0): V => {
    const height = half * max(0, 1 - u * u) ** 0.754;
    const px = offset(center, [-side * forward, wolf ? -0.229 : -0.239, lateral], u * reach);
    px[1] += v * height;
    const rise = (0.721 - v * v * 0.355) * (1 - u * u);
    return head(offset(px, n, rise + pad));
  };
  surface(world, Fur.Pupil, (u, v) => point(u * 2 - 1, v * 2 - 1), 18, 9);
  for (let i = 0; i < 782; i++) {
    const u = rand() * 2 - 1,
      v = rand() * 2 - 1;
    const radius = wolf ? sqrt(1.74 * u * u + 0.417 * v * v) : sqrt(u * u + 0.743 * v * v);
    if (i % 2 === 0) {
      if (radius < 0.66 && radius > 0.371 && v < 0.381) {
        mark(Fur.Eye, point(u, v, 0.182), wolf ? 0.523 : 0.237, 0.483, "-");
      } else {
        mark(Fur.Pupil, point(u, v), 0.024, 0.723, "#");
      }
    }
    if (i < 131) {
      const above = i % 3 !== 0;
      const lift = above ? 0.24 : 0.39;
      const dh = (above ? 1 : -1) * (1.14 + lift * rand());
      const ink = (above ? 0.188 : 0.152) * (0.54 + rand());
      mark(Fur.Lid, point(u, dh), ink, 0.426, "-", side * (0.426 + 0.31 * u));
    }
    if (i < 363) {
      const u = 2 * rand() - 1;
      const v = i % 2 ? 1 : -1;
      const x = point(u, v);
      const y = offset(x, [-side * 0.81 * u, -v * (0.647 + rand() * 1.187), rand() * 0.644], rig.scale);
      const brightness = (0.37 + 0.41 * rand()) * abs(u - 0.631);
      mark(Fur.Brow, y, brightness, 0.609, "-", side * (0.241 + 0.57 * u));
    }
  }
  if (wolf) {
    for (let i = 0; i < 1226; i++) {
      const u = rand() * 2 - 1;
      const upper = rand() > 0.37;
      const arc = upper ? 1 : -1;
      const skin = point(u, arc, 0.073);
      const length = rand() ** 1.27;
      const height = (0.22 + length * (upper ? 2.12 : 1.67)) * (1.17 - 0.39 * abs(u));
      const q = offset(
        skin,
        [side * (length * 0.686 - rand() * 0.751), -arc * height, -height * 0.791],
        rig.scale,
      );
      const brightness = upper
        ? 0.194 + 0.397 * bell((u - 0.33) / 0.69, (length - 0.262) / 0.531)
        : 0.342 + 0.261 * bell((u + 0.527) / 0.511, (length - 0.47) / 0.47);
      mark(
        Fur.Brow,
        q,
        brightness * (0.627 + 0.346 * rand()),
        0.616,
        i % 5 === 0 ? "/" : "-",
        side * (0.343 + 0.672 * u),
      );
    }
    for (let i = 0; i < 122; i++) {
      const a = rand() * tau;
      const u = 0.408 * cos(a),
        v = 0.79 * sin(a) + 0.21 * cos(a);
      const tone = 0.272 + 0.417 * max(0, -v);
      mark(Fur.Eye, point(u, v, 0.182), tone, 0.592, "-", a * 1.23);
    }
  }

  const specular = ease(-0.22, 0.19, headDirection(n)[2]);
  for (let i = 0; i < 17; i++) {
    const u = 0.148 * side + 0.192 * (rand() - 0.5),
      v = 0.29 + 0.21 * rand();
    mark(Fur.Eye, point(u, v, 0.381), specular * (i < 9 ? 1.17 : 0.44), 0.613, i % 4 ? "*" : "-");
  }
}

function lowerJaw(rig: Rig, face: Face, side: number) {
  const { wolf, head, mark, rand } = rig;
  if (wolf) {
    // Curved whisker pads, separate above a much shorter pale chin.
    // The pronounced groove between them continues beneath the nose.
    for (let j = 0; j < 2071; j++) {
      const a = rand(),
        u = rand(),
        v = rand();
      const upper = a > 0.173;
      const x = u * (upper ? 5.03 : 3.34);
      const edge = upper ? -0.317 * sin(PI * u) + 0.166 * u * u : -0.24 * u * u;
      const y = upper ? -11.83 + v * 4.116 + edge : -12.49 - 1.79 * v - 0.38 * u + edge;
      const z = upper
        ? 28.53 - 2.28 * u ** 3 + 1.93 * sin(PI * (v + 0.037)) - 0.273 * (1 - u) ** 7
        : 28.1 - 1.65 * v * v - 1.45 * u * u;
      if (upper && x < 2.53 && y > -9.14) continue;
      const brightness =
        (0.471 + 0.439 * rand()) *
        (0.414 + 0.586 * ease(0.021, 0.163, u)) *
        (0.73 + 0.32 * cos(u * 34.8 + 14.2 * v));
      const p: V = [side * x, y, z + rand() * 0.83];
      mark(
        Fur.Guard,
        head(p),
        brightness,
        0.613 + 0.241 * rand(),
        j % 5 ? "-" : undefined,
        side * (0.42 + 0.34 * v),
      );
    }
  }
  const end = face.noseZ - (wolf ? 0.441 : 0.5),
    back = end - (wolf ? 13.1 : 15.91);
  const base = (u: number, d: number) => {
    const z = mix(back, end, u),
      y = face.lip(z);
    return face.cheek(side, y + d, z, 0.187);
  };
  for (let i = 0; i < 337; i++) {
    const t = rand(),
      drop = 0.832 + 0.786 * rand();
    if (t < 0.12) continue;
    const pale = (wolf ? 0.314 : 0.411) * ease(0.05, 0.81, t);
    if (i < 211) {
      const v = base(t, -drop + 0.34);
      mark(Fur.Mask, head(v), pale * (0.53 + 0.671 * rand()), 0.579, "-", side * 0.118);
    } else {
      mark(Fur.Mask, head(base(t, drop * 0.713)), pale * 0.559, 0.486, ".", side * 0.318);
    }
  }
  for (let j = 0; j < (wolf ? 17 : 9); j++) {
    const x = rand(),
      p = base(0.341 + 0.579 * x, 0.94 + 2.151 * rand());
    const reach = 1.98 + rand() * (wolf ? 6.17 : 3.87),
      rise = 2.3 * (rand() - 0.49);
    for (let i = 0; i < 13; i++) {
      const d = (i + rand()) / 13;
      const whisker = offset(p, [side * reach, rise - d * 2.08, -d * 1.2], d);
      mark(Fur.Guard, head(whisker), 0.333 * (1 - 0.906 * d), 0.574, "-", side * (0.21 + 0.53 * d));
    }
  }
}

// A wedge with a broad upper plane. The nostrils wrap out onto the side
// of the muzzle. Both rims have thickness, leaving an actual dark recess.
function nose(rig: Rig) {
  const { wolf, head, mark, rand, world } = rig;
  const width = wolf ? 2.816 : 4.61,
    height = wolf ? 2.234 : 2.236;
  const y0 = wolf ? -7.42 : -17.53,
    z0 = wolf ? 29.69 : 36.38;
  const depth = wolf ? 1.89 : 2.46;
  const shape = (u: number, v: number): V => {
    const c = cos(u),
      s = sin(u);
    const w = width * max(0, 1 - abs(v) ** 3.29) ** 0.431;
    const x = s * w * (1 + 0.132 * v);
    const y = y0 + height * v + 0.318 * s * s - 0.439 * c * max(0, -v);
    const d = max(0, 1 - v * v) ** 0.44;
    const hole = bell((abs(u) - 0.913) / 0.421, (v - 0.107 + 0.41 * (abs(u) - 0.91)) / 0.34);
    const z = z0 + d * (depth * c - 0.586 * v - 1.188 * hole);
    return head([x, y, z]);
  };
  surface(world, Fur.Muzzle, (u, v) => shape((2 * u - 1) * PI, 2 * v - 1), 40, 19);
  for (let i = 0; i < 1871; i++) {
    const u = (rand() - 0.5) * 4.37,
      v = rand() * 1.98 - 0.99;
    const curve = v - 0.107 + 0.41 * (abs(u) - 0.91);
    const hole = bell((abs(u) - 0.913) / 0.42, curve / 0.371);
    const sheen = bell((u + 0.42) / 0.59, (v - 0.621) / 0.226);
    const crease = bell(u / 0.087, (v + 0.39) / 0.56);
    const shine = 0.133 + 0.136 * v + 0.062 * abs(u) + 0.647 * sheen - 0.614 * hole - 0.124 * crease;
    if (shine > 0.035) {
      mark(Fur.Muzzle, shape(u, v), shine * (0.337 + 0.353 * rand()), 0.599, i % 3 ? "x" : ";");
    } else {
      // The deep nostril takes the same dark glyph as the pupil. The blink
      // mask is restricted to the eye height in the attention shader.
      mark(Fur.Pupil, shape(u, v), 0.026, 0.721, "#");
    }
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 129; j++) {
      const a = -0.42 + rand() * 3.96;
      const u = 0.948 + 0.431 * cos(a);
      const v = 0.092 + 0.341 * sin(a) - 0.41 * (u - 0.91);
      mark(
        Fur.Muzzle,
        shape(s * u, v),
        (0.28 + 0.223 * rand()) * max(0.154, sin(a)),
        0.544,
        "-",
        s * (a - 0.329),
      );
    }
  }
}
