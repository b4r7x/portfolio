import {
  type Field,
  Kind,
  PI,
  abs,
  cos,
  ease,
  hypot,
  limit,
  max,
  sin,
  sqrt,
  type V,
} from "../../geometry/field";

const X = 756,
  Y = 314;
const land = Kind.Film;
function tower(field: Field) {
  const rand = field.rnd;
  const mark = (x: number, y: number, z: number, a: number, d = 1) => {
    field.mark(land, X + x, Y + y, z, a, d);
  };
  const ruled = (a: V, b: V, d = 1, t = 0.92, scale = 0.784) => {
    const l = hypot(a[0] - b[0], a[1] - b[1]);
    const shift = (p: V): V => [X + p[0], Y + p[1], p[2]];
    field.path(land, shift(a), shift(b), Math.floor(l * (0.64 + d * 0.21)), d, t, scale);
  };
  // Turn successive courses of the tower around a single vertical axis.
  // The lens room is clear glass with uprights and a steel gallery.
  function stave(low: number, top: number, b: number, a: number, tone: number) {
    const dh = low - top;
    const n = (a + b) * dh * 0.42;
    for (let i = 0; i < n; i++) {
      const u = rand(),
        y = top + dh * u,
        h = sin(PI * rand() - 0.5 * PI);
      const width = a + (b - a) * u;
      const x = width * h,
        z = sqrt(1 - h * h);
      if (y > 76 && y < 261 && abs(x + 3) < 5 && abs(((y - 81) % 46) - 10) < 10) continue;
      const stone = (y + 1) % 7 < 1.6;
      const shade = 0.427 - 0.369 * h + 0.228 * abs(h) ** 8 + 0.23 * (stone ? 1 : 0);
      mark(
        x,
        y - z * y * 0.023,
        0.15 + z * 0.029,
        tone * (0.094 + shade + 0.146 * rand()),
        0.837 + 0.158 * rand(),
      );
    }
    for (const side of [-1, 1]) ruled([a * side, top, 0.143], [side * b, low, 0.143], 2, 0.882);
    for (let i = 0; i < 2 * a; i++) {
      const x = a * (rand() * 2 - 1);
      mark(x, top - sqrt(max(0, 1 - (x * x) / (a * a))) * top * 0.023, 0.14, 0.77, 0.784);
    }
  }

  stave(292, 279, 49, 46, 0.84);
  stave(278, 260, 43, 42, 0.53);
  stave(260, 244, 42, 38, 0.521);
  stave(244, 152, 38, 32, 0.48);
  stave(152, 101, 32, 28, 1.21);
  stave(101, 39, 28, 24, 0.38);
  stave(39, 29, 25, 32, 1.14);
  stave(29, 24, 32, 36, 0.94);
  stave(24, 16, 38, 39, 1);
  stave(17, 9, 24, 24, 0.92);
  // Recesses for five windows, an arched doorway and its lintel.
  for (let i = 0; i < 5; i++) {
    const y = 77 + i * 46;
    const h = i === 4 ? 31 : 18,
      w = i === 4 ? 7 : 4;
    for (let j = 0; j < w * h * 2; j++) {
      const x = (rand() * 2 - 1) * w,
        h0 = y + h * rand() - 3.3 * (1 - (x * x) / (w * w));
      mark(x - 3, h0, 0.187, 0.938, 0.809);
    }
    ruled([-w - 6, y + h, 0.176], [w, y + h, 0.176], 2.7, 0.74);
    if (i === 4) ruled([-13, y - 6, 0.173], [7, y - 6, 0.173], 4.7, 0.86);
  }
  for (const rx of [-39, -20, -9, 12, 24, 39]) ruled([rx, -5, 0.18], [rx, 18, 0.18], 1.6, 0.94);
  for (const h of [-6, 3, 15]) ruled([-40, h, 0.18], [40, h, 0.18], 1.5, 0.9);
  for (let i = 0; i < 9; i++) {
    const x = 21 * cos((PI * i) / 8);
    ruled([x, -26, 0.161], [x, 10, 0.161], 1.31, 0.915);
  }
  for (let i = 0; i < 2; i++) ruled([-25, -26 + i * 32, 0.172], [25, -26 + i * 32, 0.172], 2.25);
  stave(-24, -29, 26, 25, 1.24);
  for (let j = 0; j < 972; j++) {
    const a = PI * rand(),
      y = rand() * PI * 0.5;
    mark(25 * cos(y) * cos(a), -29 - 24 * sin(y), 0.132 + 0.029 * sin(a), 0.89 - 0.29 * cos(a), 0.84);
  }

  ruled([0, -51, 0.146], [0, -83, 0.146], 1.78);
  stave(-47, -56, 6, 6, 0.86);
  ruled([-11, -70, 0.161], [12, -70, 0.161], 1.54);
  for (let i = 0; i < 130; i++) mark(11 + 4 * rand(), -71 + 7 * rand(), 0.166, 0.89, 0.686);
  // Keep the focus bright in either polarity.
  for (let i = 0; i < 660; i++) {
    const a = 2 * PI * rand(),
      radius = 5 + 9 * rand() ** 4;
    mark(radius * cos(a), -9 + radius * sin(a), 0.188, 0.7, 0.809);
  }
  // The lightkeeper's building shares the plinth.
  const cottage = (x: number, y: number, w: number, h: number) => {
    const at = 0.34;
    for (let i = 0; i < w * h * 0.39; i++) {
      const u = rand(),
        v = rand();
      const v0 = v * h,
        u0 = u * w;
      const gable = u > 0.69;
      const tone = gable ? 0.672 : 0.284;
      const pane = v > 0.2 && v < 0.747 && u0 % 15 < 5;
      mark(
        x + u0,
        y + v0 + (gable ? (7 * (u - 0.69)) / 0.31 : 0),
        at,
        pane ? 0.93 : tone * (0.4 + rand()),
        0.812,
      );
    }
    ruled([x, y, at], [x, y + h, at], 2.14);
    ruled([x + w * 0.69, y, at], [x + w * 0.69, y + h, at], 1.86);
    for (let i = 0; i < w * h * 0.307; i++) {
      const u = w * rand(),
        v = h * 0.973 * rand();
      const bottom = u > 0.698 * w ? 0.174 * h : 0;
      if (u > 0 && u < w * 0.24 && v > (u * h * 4.06) / w) continue;
      if (u > w * 0.69 && v < (abs(u - 0.918 * w) * h * 4.66) / w) continue;
      mark(x + u, y + 0.083 * h - v + bottom, at + 0.013, 0.569 + 0.314 * rand(), 0.85);
    }
    ruled([x - 0.05 * w, y, at], [x + 0.75 * w, y, at], 2.73);
  };
  cottage(-122, 247, 78, 43);
  cottage(33, 275, 37, 24);
}

function crags(field: Field) {
  const rand = field.rnd;
  // Faulted shelves, each lying slightly over the one below it.
  function outcrop(x: number, y: number, w: number, h: number, level: number) {
    const beta = rand() * 2.9;
    for (let i = 0; i < w * h * 0.244; i++) {
      const u = rand(),
        v = rand(),
        q = u * 2 - 1;
      const top =
        h *
        (0.51 + 0.16 * cos(q * 2.7 + beta) + 0.076 * sin(7 * u + beta) + 0.034 * cos(32 * u)) *
        (1 - abs(q) ** 3);
      const a = v * top;
      const seam = sin(u * 33 + beta + a * 0.047) + 0.65 * cos(u * 18 - a * 0.033);
      const black = 0.53 + 0.34 * seam + 0.22 * level + 0.26 * cos(a * 0.14 + u * 53);
      const shade = v > 0.91 ? 0.17 + 0.16 * rand() : black;
      field.mark(
        land,
        x + q * w * 0.5 + 0.15 * a,
        y - a,
        level + 0.021 * seam,
        limit(shade) * (0.218 + 0.23 * rand()),
        0.664 + 0.42 * rand(),
      );
    }
  }

  outcrop(757, 723, 439, 232, -0.146);
  outcrop(744, 687, 321, 183, -0.112);
  for (let i = 0; i < 51; i++) {
    const a = (rand() - 0.5) * 473;
    const k = abs(a) / 224;
    outcrop(
      X + a,
      658 + 67 * k + rand() * 22,
      (38 + rand() * 91) * (1.12 - 0.46 * k),
      (92 + 55 * rand()) * (1 - 0.714 * k),
      0.044 + k * 0.284,
    );
  }
  for (let i = 0; i < 18; i++) {
    const a = rand() * 232;
    outcrop(
      i % 2 ? a : 1440 - a,
      771 + rand() * 139,
      rand() * 225 + 76,
      (1 - a / 254) * (159 + 137 * rand()),
      0.37 + a * 0.0017,
    );
  }
  for (let i = 0; i < 35; i++) {
    const x = rand() * 1440;
    outcrop(x, 724 + 68 * rand(), 12 + rand() * 118, 8 + rand() * 49, 0.24);
  }
}

function surf(field: Field) {
  const rand = field.rnd;
  for (let i = 0; i < 2370; i++) {
    const t = rand() ** 1.43,
      x0 = 1470 * rand() - 35;
    const reach = 7 + rand() ** 1.4 * (91 + 72 * t);
    const n = 7 + Math.floor(reach * (0.439 + 0.883 * t));
    const offset = rand() * 6.28;
    const dye = 0.15 + 0.85 * rand();
    const crest = sin(t * 51.7 - 0.014 * x0) + cos(32 * t + 0.016 * x0) * 0.62;
    const y0 = 706 + 233 * t + crest * (2 + 17 * t);
    const z = 0.172 + 0.84 * t + 0.026 * cos(x0 * 0.011);
    for (let j = 0; j < n; j++) {
      const u = rand();
      const x = x0 + reach * u;
      const y = y0 + (2 + 14 * t) * sin(u * 6 + offset) * (0.5 + u * 0.44) + rand() * (3 + 4 * t);
      if (y > 918 || x > 1469) continue;
      if (y < 727 && abs(x - X) < 207 && crest < 0.71) continue;
      const light = ease(27, 166, abs(x - X) + (rand() - 0.5) * 92);
      const shade = 0.33 + 0.52 * sin(0.066 * y + 0.007 * x) + 0.33 * cos(0.084 * y - 0.015 * x);
      const ink = (0.336 + dye * 0.61) * (0.73 + 0.38 * shade) * (0.33 + 0.67 * light);
      field.mark(Kind.Water, x, y, z, ink, 0.667 + 0.48 * rand(), j % 4 === 0 ? "-" : undefined);
    }
  }
}

export function signal(field: Field) {
  const rand = field.rnd;
  for (let i = 0; i < 26800; i++) {
    const x = 1440 * rand(),
      y = 132 + 591 * rand();
    field.mark(Kind.Meadow, x, y, -0.436 + 0.29 * rand(), 0.424 + 0.467 * rand(), 0.651 + 0.471 * rand());
  }
  for (let i = 0; i < 2250; i++) {
    const x = 1440 * rand(),
      y = 930 * rand();
    field.mark(
      Kind.Bank,
      x,
      y,
      rand() - 0.5,
      rand() * 0.449,
      0.657 + 0.48 * rand(),
      rand() < 0.86 ? "/" : "-",
    );
  }
  // Torn cumulus bands on either side of the light.
  for (let i = 0; i < 81; i++) {
    const side = rand() > 0.5;
    const x = (side ? 1 : -1) * 396 * rand() + (side ? 1442 : 0);
    const y = 60 + rand() * 535,
      w = rand() * 168 + 71;
    for (let j = 0; j < 361; j++) {
      const u = rand() + rand() - 1;
      const h = (0.08 + 0.19 * rand()) * w;
      const v = rand() ** 2;
      const px = x + u * w;
      const py = y - h * sqrt(1 - u * u) * v;
      const weight = 0.52 - 0.37 * v + 0.16 * cos(px * 0.028 + py * 0.014);
      field.mark(Kind.Cloud, px, py, -0.643 + rand() * 0.083, max(0.03, weight), rand() * 0.57 + 0.641);
    }
  }

  crags(field);
  tower(field);
  surf(field);
  for (let i = 0; i < 6; i++) {
    const x0 = 111 + 281 * rand(),
      y0 = 105 + rand() * 215;
    const yaw = 0.26 - 0.42 * rand();
    for (let k = 0; k < 131; k++) {
      const x = rand() * 2 - 1;
      field.mark(
        Kind.Birds,
        x0 + 24 * x,
        y0 - 14 * abs(x) * (1 - x * x * 0.55) + 26 * x * yaw + rand() * 1.7,
        -0.57 + i * 0.073,
        0.68,
        0.682,
      );
    }
  }
}
