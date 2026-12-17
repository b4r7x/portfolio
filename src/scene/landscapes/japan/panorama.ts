import { abs, cos, limit, mix, PI, sin, sqrt } from "../../geometry/field";
import { Block, Line, type Imprint, type Path, bezier, turn } from "./block";

const { pow } = Math;

function highWater(block: Block) {
  const { dots, pick, rnd } = block;
  // These long streaks follow the moon on the facing page. The blank
  // between them leaves room above the centre of the composition.
  const clouds = [
    [672, 20, 145, 5, 0.24],
    [765, 27, 126, 3, 0.24],
    [757, 65, 161, 8, 0.35],
    [938, 2, 312, 9, 0.31],
    [1014, 14, 145, 4, 0.28],
    [1067, 24, 122, 3, 0.3],
    [1121, 71, 247, 6, 0.3],
    [1072, 79, 177, 4, 0.21],
    [1314, 122, 162, 5, 0.27],
    [1334, 139, 92, 3, 0.18],
    [1416, 229, 125, 4, 0.23],
    [1411, 335, 106, 5, 0.15],
    [718, 448, 92, 6, 0.26],
    [913, 468, 144, 5, 0.29],
    [1124, 472, 165, 4, 0.14],
  ];
  clouds.forEach(([left, y, len, depth, alpha]) => {
    const knot = 0.33 + rnd() * 0.51;
    for (let n = 0; n < depth; n += 1.75) {
      const f = n / depth;
      const w = len * (0.52 + 0.48 * rnd()) * sqrt(1 - f * f);
      const start = left + (len - w) * knot - f * 10;
      const phase = rnd() * turn;
      for (let dx = 0; dx < w; dx += 2.2 + 1.6 * rnd()) {
        const u = dx / w;
        const height = sin(dx / Math.max(12, w / 8) + phase) * 1.12 + 0.6 * sin(14 * u + f);
        if (rnd() < 0.15) continue;
        const a = alpha * (0.54 + 0.56 * rnd()) * (0.53 + 0.47 * sin(PI * u));
        dots(Line.Mist, start + dx, y + n + height, pick("=--_::.."), a, 5.6 + rnd(), -0.06 * cos(8 * u));
      }
    }
  });
}

function coast(block: Block) {
  const { dots, rnd, pick } = block;
  // Tidal flats are stepped into three planes. The dark cuts follow the
  // folds of each ridge.
  const ridges = [
    [693, 513, 306, 39, 0.33, 1],
    [842, 525, 251, 29, 0.28, 1],
    [955, 519, 322, 48, 0.35, 1],
    [1158, 515, 361, 61, 0.38, 1],
    [692, 533, 172, 26, 0.43, 2],
    [780, 537, 148, 19, 0.49, 2],
    [950, 535, 239, 23, 0.44, 2],
    [1058, 538, 195, 43, 0.5, 2],
    [1248, 531, 207, 54, 0.54, 2],
    [711, 542, 136, 18, 0.63, 0],
    [882, 545, 57, 9, 0.56, 0],
    [1005, 543, 96, 12, 0.56, 0],
    [1062, 547, 262, 34, 0.67, 0],
    [1201, 547, 312, 54, 0.74, 0],
  ];
  for (const [left, y, width, h, density, layer] of ridges) {
    const k = layer ? Line.Distant : Line.Bank;
    const a = turn * rnd(),
      c = turn * rnd(),
      freq = width * 0.51;
    const hill = (u: number) => {
      const peak = pow(Math.max(0, sin(u * PI)), 0.79);
      const strata = 0.18 * sin(u * 13 + a) + 0.115 * sin(u * 28 + c) + 0.068 * cos(u * 57 + a);
      const edge = 0.032 * sin(u * freq + c) + 0.042 * sin(u * freq * 2.7 + a);
      const pass = 1 - (layer ? 0.69 : 0.29) * limit((102 - abs(left + u * width - 1385)) / 69);
      return h * peak * pass * (0.68 + strata + edge);
    };
    for (let dx = 0; dx < width; dx += 2.36) {
      const x = left + dx;
      if (x > 1460) break;
      const u = dx / width,
        top = hill(u);
      const ramp = hill(u - 0.01) - hill(u + 0.01);
      const tilt = Math.atan(ramp / (0.02 * width));
      const face = limit(0.53 + 0.21 * sin(u * 57 + c) + 0.17 * sin(u * 95 + a) + ramp * 0.094);
      const dark = density * (0.67 + 0.55 * face);
      const edge = layer === 1 ? ".-=::" : "-=+";
      dots(k, x, y - top, pick(edge), density, 5.34, tilt, layer);
      const run = cos(17 * u + c) * 0.29 + 0.12;
      for (let j = 2.15; j < top; j += 2.36) {
        const t = j / top;
        const offset = j * run + sin(0.38 * j + a) * 0.76;
        const shade = layer === 1 ? 0.26 + 0.6 * (1 - t) : 0.54 + 0.37 * face;
        if (rnd() > 0.89) continue;
        dots(
          k,
          x + offset,
          y - top + j,
          pick("::+--=ii/."),
          dark * shade * (0.69 + 0.45 * rnd()),
          4.8 + rnd(),
          -run,
          layer,
        );
        if (face > 0.71 && rnd() < 0.5)
          dots(k, x + offset + 0.77, y - top + j, "-", dark * 0.71, 5.1, PI * 0.49 - run, layer);
      }
      if (layer !== 1 && rnd() < 0.39 && u > 0.1 && u < 0.96) {
        const height = (0.22 + 0.78 * rnd()) * Math.min(19, h * 0.43 + 4);
        const foot = y - top + 2,
          head = foot - height;
        const dx = height * (rnd() - 0.56) * 0.49;
        for (let j = 0; j < height; j += 2.02) {
          const t = j / height,
            w = 0.66 + (1 - t) * height * 0.35;
          const v = x + dx * t;
          dots(k, v, foot - j, "|", dark * 0.96, 4.87, dx / height, layer);
          for (let off = -w; off <= w; off += 2.03) {
            dots(
              k,
              v + off,
              foot - j + abs(off) * 0.47,
              pick("i:=+-~"),
              dark * 0.94,
              4.7,
              0.36 * Math.sign(off),
              layer,
            );
          }
        }
        dots(k, x + dx, head, "*", dark * 0.78, 4.44, 0, layer);
      }
      dots(k, x, y + 0.55, pick("_.-="), density * 0.81, 5.1, 0, layer);
      if (!layer) {
        const v = 1 + top * 0.34 * rnd();
        for (let d = 0; d < v; d += 2.41)
          dots(k, x + sin(d * 1.9) * 4, y + 1 + d, "-", dark * rnd() * 0.75, 6.1);
      }
    }
  }
  // Narrow banks of fog expose just the crown of the farthest ridge.
  for (const [x, y, w] of [
    [756, 497, 155],
    [911, 506, 105],
    [1022, 496, 183],
    [1134, 506, 123],
    [1205, 481, 146],
  ]) {
    for (let j = 0; j < 4; j++) {
      const len = w * (0.46 + 0.54 * rnd()),
        start = x + (w - len) * rnd();
      for (let i = 0; i < len; i += 2.22) {
        const a = sin((PI * i) / len);
        dots(Line.Mist, start + i, y + 2 * j, "@", -0.71 * a, 8.2);
        if (!j) dots(Line.Mist, start + i, y - 1.6, "-", 0.23 * a, 5.13);
      }
    }
  }
}

function boughs(block: Block) {
  const { brush, dots, pick, rnd } = block;
  let lower = 0;
  const pine = (x: number, y: number, g: string, a: number, d: number, t: number) => {
    if (lower) y += 6 * limit((1400 - x) / 100);
    else y -= 46 * limit((1420 - x) / 100) * limit((y + 60) / 133);
    dots(Line.Bough, x, y, g, a, d, t);
  };
  // Old bark, a narrow pale stroke on the upper edge and pools of
  // cross-hatching where the limb turns back on itself.
  const wood = (weight: number, ...p: Parameters<typeof bezier>) => {
    const route = bezier(...p);
    const n = Math.max(1, Math.floor(weight / 2.1));
    for (let i = 0; i <= n; i++) {
      const side = i / n - 0.5;
      const phase = rnd() * turn;
      brush(route, 2.14, (x, y, t, u) => {
        const swells = 1 + 0.12 * sin(23 * u) + 0.07 * sin(55 * u);
        const r = side * weight * (1 - 0.82 * u) * swells + 0.56 * sin(t + u * 52);
        const dx = x - sin(t) * r,
          dy = y + cos(t) * r;
        const stripe = sin(u * 42 + phase) * 0.24;
        const edge = i === 0 || i === n;
        const shade = edge ? 0.89 : 0.51 - 0.25 * side + stripe;
        const g = edge ? pick("==---:") : pick("-.~=:*+");
        pine(dx, dy, g, shade, 5.48 + rnd(), t);
        if (n > 2 && edge && rnd() > 0.7) pine(dx + 0.44, dy + 0.9, pick("--:="), 0.74, 4.91, t);
      });
    }
  };
  const pad = (x: number, y: number, w: number, h: number, tilt: number) => {
    const n = Math.round(w * 0.57);
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * 2 - 1 + rnd() * 0.035;
      const xx = x + w * u,
        base = y + tilt * u * w - 3 * u * u + 0.94 * sin(12 * u);
      const depth = 2 + h * sqrt(1 - limit(u * u)) * (0.85 + 0.22 * rnd() + 0.13 * cos(12 * u + x));
      for (let j = 0; j < depth; j += 1.61) {
        const shade = 0.91 - (j / depth) * 0.29;
        pine(
          xx + (rnd() - 0.5) * 2.51,
          base - j,
          pick("*+#=*:i"),
          shade * (0.69 + 0.45 * rnd()),
          5.43 + rnd(),
          tilt,
        );
      }
      // Individual needles fan out in combs, with light between the tips.
      const fan = 7 + Math.floor(4 * rnd());
      for (let j = 0; j < fan; j++) {
        const angle = PI * (1 + (j + rnd()) / fan) + u * 0.56;
        const d = (3.6 + 5.7 * rnd()) * Math.min(1, h / 10 + 0.25);
        const tx = xx + cos(angle) * d,
          ty = base - depth + sin(angle) * d;
        pine(tx, ty, pick("-=-~"), 0.57 + 0.29 * rnd(), 5.3 + rnd() * 0.88, angle);
        pine(tx - 2.46 * cos(angle), ty - 2.46 * sin(angle), pick("=*:-"), 0.78, 4.7, angle);
      }
      if (!(i % 3)) {
        const ox = xx - x;
        wood(1.7, x, y + 5, [x + ox * 0.3, y + 3, xx + 4, base + 6, xx, base - 3]);
      }
      pine(xx, base + 1, pick(".:~"), 0.77, 4.8, tilt);
    }
  };
  wood(
    21,
    1468,
    170,
    [1442, 138, 1434, 113, 1395, 113],
    [1350, 114, 1350, 71, 1304, 80],
    [1274, 87, 1267, 82, 1250, 66],
  );
  wood(
    11,
    1418,
    119,
    [1401, 103, 1432, 81, 1405, 68],
    [1390, 61, 1386, 79, 1378, 54],
    [1373, 40, 1357, 32, 1348, 38],
  );
  wood(
    7,
    1364,
    102,
    [1345, 104, 1336, 127, 1316, 114],
    [1292, 100, 1261, 125, 1243, 102],
    [1224, 83, 1202, 111, 1186, 99],
  );
  wood(5, 1319, 79, [1301, 77, 1293, 65, 1297, 52], [1297, 32, 1310, 40, 1314, 30]);
  wood(4, 1351, 92, [1362, 82, 1323, 58, 1362, 52]);
  wood(4, 1254, 108, [1241, 106, 1244, 89, 1227, 87], [1210, 85, 1213, 77, 1209, 72]);
  wood(5, 1325, 115, [1301, 116, 1320, 129, 1297, 131], [1275, 133, 1264, 121, 1258, 137]);
  wood(3, 1412, 73, [1412, 57, 1422, 39, 1434, 31]);
  wood(3, 1421, 106, [1422, 92, 1430, 82, 1441, 84]);
  wood(3, 1284, 82, [1262, 87, 1255, 71, 1244, 65], [1232, 59, 1228, 70, 1216, 55]);
  wood(2, 1188, 98, [1182, 101, 1179, 110, 1169, 104]);
  for (const [x, y, w, h, t] of [
    [1430, 35, 34, 13, 0.04],
    [1348, 41, 37, 14, -0.07],
    [1312, 28, 26, 10, 0.05],
    [1298, 56, 28, 8, -0.12],
    [1362, 56, 23, 10, -0.1],
    [1381, 67, 24, 7, 0.14],
    [1442, 87, 28, 12, -0.06],
    [1251, 65, 30, 10, -0.09],
    [1216, 54, 20, 7, 0.02],
    [1213, 79, 24, 10, 0.02],
    [1185, 99, 23, 7, -0.11],
    [1232, 97, 32, 7, 0.14],
    [1294, 109, 32, 12, 0.06],
    [1257, 132, 22, 6, -0.05],
    [1376, 104, 29, 12, 0.19],
    [1421, 130, 19, 7, 0.2],
  ])
    pad(x, y, w, h, t);
  // The foot of a second, smaller tree traces the lip of the headland.
  lower = 1;
  wood(
    21,
    1460,
    614,
    [1415, 600, 1444, 567, 1421, 544],
    [1407, 521, 1446, 482, 1428, 465],
    [1411, 446, 1437, 431, 1430, 411],
  );
  wood(12, 1422, 548, [1398, 516, 1393, 548, 1365, 523], [1338, 500, 1332, 536, 1302, 512]);
  wood(7, 1369, 527, [1358, 507, 1328, 491, 1319, 495], [1307, 502, 1293, 497, 1289, 485]);
  wood(5, 1424, 535, [1407, 527, 1414, 513, 1392, 508]);
  wood(3, 1424, 479, [1425, 469, 1435, 462, 1457, 459]);
  wood(4, 1421, 543, [1421, 535, 1440, 537, 1437, 516]);
  wood(3, 1305, 515, [1293, 509, 1288, 521, 1261, 506]);
  for (const [x, y, w, h, t] of [
    [1436, 414, 20, 9, -0.08],
    [1451, 464, 26, 12, 0.05],
    [1431, 446, 12, 8, 0.08],
    [1390, 513, 24, 9, 0.02],
    [1318, 491, 22, 7, 0.09],
    [1288, 483, 26, 10, 0.08],
    [1260, 506, 30, 8, 0.05],
    [1301, 512, 24, 8, 0.03],
    [1355, 510, 26, 13, 0.19],
    [1438, 519, 18, 8, 0.13],
  ])
    pad(x, y, w, h, t);
}

function harbour(block: Block) {
  const { brush, pick, dots, rnd } = block;
  const k = Line.Roof;
  const cut = (a: number, size: number, path: Path) => {
    brush(path, 2.38, (x, y, t) => dots(k, x, y, "-", a, size, t));
  };
  // The headland is banded rock, with dry marks in the fissures.
  for (const [x0, y0, r, h] of [
    [1151, 553, 80, 10],
    [1234, 560, 107, 19],
    [1343, 564, 124, 27],
    [1432, 587, 94, 58],
  ]) {
    for (let i = 0; i < r * 2; i += 1.98) {
      const u = i / r - 1,
        x = x0 + r * u;
      const d = h * sqrt(1 - u * u) * (0.81 + 0.1 * sin(17 * u) + 0.1 * cos(33 * u));
      const face = sin(49 * u + 2) + 0.48 * cos(155 * u);
      for (let j = 0; j < d; j += 2.09) {
        const xx = x - 0.57 * j;
        dots(
          Line.Bank,
          xx,
          y0 - j,
          pick("/:~+_="),
          (0.55 + 0.23 * face) * (0.66 + 0.34 * rnd()),
          5.83,
          -0.31,
        );
        if (face > 0.75) dots(Line.Bank, xx + 0.4, y0 - j, "-", 0.72, 5.1, 0.95);
      }
      dots(Line.Bank, x, y0, pick("=-:"), 0.84, 5.32);
      if (rnd() < 0.48) dots(Line.Reflection, x, y0 + 2 + rnd() * 3, "-", 0.52, 4.7);
    }
  }

  const lamp = (x: number, y: number, d: number, level: number) => {
    for (let v = -4; v <= 4; v += 1.7) {
      const r = 2.3 * sqrt(1 - (v * v) / 20);
      dots(k, x, y + v * d, "@", -0.96, 7 * d);
      for (const side of [-1, 1]) dots(k, x + r * d * side, y + v * d, ":", 0.95, 4.9 * d);
    }
    for (const sign of [-1, 1]) dots(k, x, y + sign * d * 4, "=", 0.93, 6.43 * d);
    dots(Line.Lantern, x, y, "@", -0.88, 5.9 * d);
    dots(Line.Lantern, x, y, "*", 0.54, 4.1 * d);
    if (!level) return;
    for (let i = 0; i < 19; i++) {
      const depth = i * 1.93 + rnd(),
        w = 5 + sin(i) * 3;
      for (let s = 0; s < 3; s++) {
        const xx = x + (rnd() - 0.5) * w * 2;
        dots(Line.Reflection, xx, level + depth, "-", (0.51 + rnd() * 0.38) * (1 - i / 19), 5.87);
      }
    }
  };
  const inn = (x: number, y: number, w: number, h: number, slope: number, lit: number) => {
    const half = w * 0.5,
      eave = y - h * 0.56;
    const base = (u: number) => y + slope * u;
    const roof = (u: number) => eave + u * slope - 3.13 * pow(abs(u), 3) + 0.89 * cos(4 * u);
    const apex = (u: number) =>
      y - h + slope * limit(u + 0.38) + h * 0.44 * pow(limit((abs(u) - 0.44) / 0.56), 0.73);
    // Carve out the walls with paper, then print the timber frame.
    for (let i = -half * 0.75; i < half * 0.75; i += 2.23) {
      const u = i / half,
        top = roof(u),
        bottom = base(u);
      for (let v = top; v <= bottom; v += 2.34) {
        const xx = x + i;
        dots(k, xx, v, "@", -0.93, 7.7);
        if (u > 0.3 || v < top + 2.6) dots(k, xx, v, pick("+-=::"), 0.59, 4.76);
        if (v > top + 3 && v < bottom - 1 && u < 0.27) dots(k, xx, v, "|", 0.51, 4.37);
      }
    }
    for (const u of [-0.78, -0.57, -0.15, 0.28, 0.69]) {
      const dx = x + u * half;
      for (let v = roof(u); v < base(u) + 1; v += 2.28) dots(k, dx, v, "|", 0.94, 5.4);
    }
    for (const y0 of [y, y - 2, eave + 3, eave + 6]) {
      cut(
        0.9,
        5.21,
        bezier(x - half * 0.78, y0 - slope, [
          x - half * 0.33,
          y0 - slope * 0.6,
          x + half * 0.5,
          y0 + slope * 0.4,
          x + half * 0.78,
          y0 + slope,
        ]),
      );
    }
    // Tiled slopes with overhanging hips and the ridge-end ornaments.
    for (let i = -half; i < half; i += 1.86) {
      const u = i / half,
        top = apex(u),
        lip = roof(u);
      const rib = abs(u) > 0.46;
      const dx = rib ? 0.43 * Math.sign(u) : -0.28;
      for (let v = 0; v < lip - top; v += 2.01) {
        const xx = x + i - dx * (lip - top - v);
        const shade = rib ? 0.81 : 0.4 + 0.12 * sin(i * 0.7);
        dots(k, xx, top + v, "@", -0.87, 6.95);
        dots(k, xx, top + v, pick("+=_~:"), shade + 0.18 * rnd(), 5.21, -0.19);
      }
      const theta = Math.atan((roof(u + 0.05) - roof(u)) / 0.05 / half);
      for (const n of [0, 1.96]) dots(k, x + i, lip + n, "-", 0.94, 5.78, theta);
      if (abs(u) < 0.44) dots(k, x + i, top, "=", 0.91, 6.27);
    }
    for (let i = -half * 0.88; i <= half * 0.88; i += 3.18) {
      const u = i / half,
        top = apex(u),
        lip = roof(u);
      const dx = abs(u) > 0.46 ? 0.43 * Math.sign(u) : -0.28;
      const angle = Math.atan2(1, dx);
      const shadow = abs(u) > 0.46 ? 0.76 : 0.33;
      for (let j = 1.5; j < lip - top; j += 2.73) {
        dots(k, x + i - dx * j, lip - j, "-", shadow, 5.6, angle);
      }
      dots(k, x + i, lip + 2.2, "=", 0.86, 5.4);
    }
    for (const sign of [-1, 1]) {
      const xx = x + sign * half * 0.43,
        yy = apex(sign * 0.43);
      dots(k, xx, yy - 1, "*", 0.87, 5.5);
      dots(k, xx + sign * 2, yy - 2, "-", 0.88, 5.6, -sign * 0.55);
    }
    for (let xx = -half * 0.66; xx < half * 0.69; xx += 3.8) {
      if (xx > half * 0.24 || sin(xx * 0.95 + x * 0.61) > 0.36) {
        const u = xx / half;
        for (let v = roof(u) + 3; v < base(u); v += 2.5) dots(k, x + xx, v, pick("|:=i"), 0.48, 4.47);
      }
    }
    if (lit) lamp(x - half * 0.44, eave + 6, lit, y + 6);
  };
  // A small lookout above the gables. Open diagonal bracing is visible
  // through the timber tower between the bell and the roof of the inn.
  const tower = 1157;
  for (const sign of [-1, 1]) {
    const x = tower + 8 * sign;
    for (const n of [0, 1.3]) {
      cut(0.9, 4.95, bezier(x + n, 483, [x + n, 494, x + n + sign, 501, x + n + sign * 3, 515]));
    }
    cut(0.81, 5.17, bezier(x, 497, [tower + sign * 4, 503, tower - sign * 4, 506, x - 16 * sign, 513]));
    for (const i of [0, 1.9]) {
      cut(
        0.86,
        5.49,
        bezier(tower, 495 + i, [
          tower + 4 * sign,
          495 + i,
          tower + 13 * sign,
          495 + i,
          tower + 14 * sign,
          494 + i,
        ]),
      );
    }
    for (let i = 0; i < 5; i++) {
      const route = bezier(tower, 476 + i, [
        tower + sign * 6,
        480 + i,
        tower + sign * 10,
        484 + i * 0.32,
        tower + sign * 17,
        481 + i * 0.39,
      ]);
      cut(0.77, 5.46, route);
    }
  }
  for (let i = -1; i <= 1; i++) dots(k, tower, 472 + i * 2, "|", 0.94, 5.76);
  dots(k, tower, 469, "*", 0.91, 5.33);
  dots(k, tower, 486, "|", 0.93, 6.1);
  dots(k, tower, 489, "@", 0.89, 6.91);
  dots(k, tower, 491, "_", 0.92, 8);
  for (const i of [-12, -6, -2, 2, 6, 12]) dots(k, tower + i, 493, "|", 0.74, 4.86);
  cut(0.64, 4.75, bezier(tower - 13, 490, [tower - 6, 491, tower + 6, 491, tower + 13, 490]));
  // Rooflines overlap from the pass down to the fishing stairs.
  inn(1174, 521, 48, 21, 1.4, 0);
  inn(1208, 525, 41, 20, -1.7, 0);
  inn(1242, 529, 63, 29, 0.97, 0);
  inn(1108, 545, 44, 21, -1.3, 0);
  inn(1140, 544, 56, 28, -1, 0.87);
  inn(1178, 547, 43, 24, 0.92, 0);
  inn(1233, 551, 80, 33, 1.32, 1.12);
  inn(1283, 546, 52, 25, -1, 0);
  inn(1325, 549, 56, 26, -1.4, 0.91);
  inn(1376, 553, 55, 22, 1.2, 0);

  // Boardwalk on piles. Three lights at uneven intervals lead the eye
  // from the water stairs out to the end of the pier.
  for (const dy of [0, 1.86, 3.8]) {
    cut(0.84, 5.74, bezier(1053, 553 + dy, [1095, 553 + dy, 1142, 557 + dy, 1183, 555 + dy]));
    cut(0.83, 5.57, bezier(1183, 555 + dy, [1214, 557 + dy, 1257, 565 + dy, 1280, 569 + dy]));
  }
  let previous = 0;
  for (const [i, x] of [
    1056, 1072, 1092, 1111, 1131, 1140, 1154, 1169, 1183, 1204, 1226, 1247, 1278,
  ].entries()) {
    const top = 553 + Math.max(0, x - 1054) * 0.02 + Math.max(0, x - 1182) * 0.13;
    const tall = i === 1 || i === 5 || i === 10;
    const length = tall ? 26 : 6;
    for (let v = -length; v < 17; v += 2.21) {
      dots(k, x, top + v, "|", 0.83, 5.86);
      dots(k, x + 2, top + v, pick("|:~"), 0.6, 4.97);
      if (v < 0 && v > -2.21 && previous) {
        const d = (x - previous) * 0.5;
        cut(0.39, 4.2, bezier(previous, top - 5, [previous + d * 0.4, top, x - d * 0.4, top, x, top - 5]));
      }
      if (v > 0 && v < 12) dots(k, x + 11 - v, top + v, "-", 0.78, 5.2, -0.75);
    }
    if (tall) {
      cut(
        0.84,
        5.2,
        bezier(x - 5, top - length, [x - 1, top - length + 1, x + 6, top - length + 1, x + 10, top - length]),
      );
      lamp(x + 7, top - length + 6, 1.15, top + 12);
    }
    previous = x;
    for (let j = 0; j < 14; j++) {
      const v = j * 2;
      dots(Line.Reflection, x + rnd() * 7 - 3, top + 18 + v, pick("-=:"), 0.59 * (1 - j / 14), 5.72);
    }
  }
}

function returning(block: Block) {
  const x = 880,
    y = 587,
    d = 0.83;
  const { brush, dots, rnd, pick } = block;
  const mark = (u: number, v: number, g: string, a: number, size: number, t = 0) => {
    dots(Line.FarBoat, x + u * d, y + v * d, g, a, size * d, t);
  };
  const rule = (a: number, size: number, path: Path) => {
    brush(path, 2.1, (xx, yy, t) => mark(xx, yy, "-", a, size, t));
  };
  // The prow rides higher than the squared stern.
  for (let i = 0; i < 6; i++) {
    const dx = -61 + i * 4;
    rule(
      0.76 + 0.14 * sin(i + 0.3),
      5.72,
      bezier(dx, -21 + 2.7 * i, [-34 + i, -6 + i, 21 - i, -14 + 2 * i, 50 - 1.6 * i, -16 + 1.36 * i]),
    );
  }

  rule(0.94, 6.12, bezier(-61, -21, [-59, -20, -56, -19, -54, -16]));
  rule(0.86, 5.21, bezier(40, -13, [50, -13, 53, -16, 57, -22]));
  rule(0.74, 4.62, bezier(28, -11, [28, -19, 39, -20, 42, -14]));
  for (let i = 0; i <= 7; i++) {
    const u = i / 7,
      xx = -38 + u * 52;
    mark(xx, -8, ":", -0.92, 5.53);
    if (i > 4) rule(0.68, 4.92, bezier(xx, -12, [xx + 5, -6, xx + 6, -4, xx + 16, 2]));
  }
  // Stays and head pennant, with a second smaller sail on the bow.
  rule(0.94, 5.77, bezier(8, -9, [10, -32, 7, -54, 5, -91]));
  rule(0.75, 4.73, bezier(-56, -20, [-30, -41, -21, -56, 5, -84]));
  rule(0.64, 4.45, bezier(5, -88, [15, -58, 30, -32, 44, -14]));
  for (let j = 0; j < 3; j++) {
    rule(0.77, 5.13, bezier(6, -89 + j * 1.6, [0, -94 + 2 * j, -3, -85 + j, -15, -90]));
  }
  for (const near of [false, true]) {
    const head = near ? -71 : -47;
    const a = near ? -17 : -40,
      z = near ? 15 : -23;
    const battens = near ? 6 : 3;
    const sailAt = (u: number) => [
      a - 9.2 * sin(PI * u) - u * 4,
      z + 6.6 * sin(PI * u) + u * 5,
      mix(head, -19, u),
    ];
    for (let i = 0; i <= 4 * battens; i++) {
      const u = i / (4 * battens),
        [l, r, y] = sailAt(u);
      for (let xx = l; xx < r; xx += 1.99) {
        const f = (xx - l) / (r - l);
        const yy = y - 6 * f + 5.23 * sin(f * PI) * u;
        mark(xx, yy, "@", -0.96, 7.15);
        const edge = xx - l < 2 || r - xx < 2 || i === 0 || u === 1;
        const stripe = i % 4 === 0;
        const shade = 0.09 + 0.26 * pow(f, 2) + 0.18 * rnd();
        mark(xx, yy, pick(stripe ? "---=" : "=:~~/"), edge ? 0.96 : stripe ? 0.72 : shade, 5.04, -0.16);
      }
    }
    for (let i = 0; i <= battens; i++) {
      const u = i / battens;
      const [l, r, yy] = sailAt(u);
      const heavy = u === 0 || u === 1;
      rule(
        heavy ? 0.99 : 0.67,
        heavy ? 5.65 : 4.84,
        bezier(l - 1, yy, [l + 8, yy + u * 5, r - 8, yy - 6 + u * 5, r + 1, yy - 6]),
      );
    }
    for (let i = 0; i <= 26; i++) {
      const u = i / 26,
        [l, r, yy] = sailAt(u);
      mark(l, yy, "|", 0.79, 4.93, -0.33 * sin(PI * u));
      mark(r, yy - 6, "|", 0.79, 4.93, 0.16 * sin(PI * u));
      for (const f of [0.68, 0.88]) {
        const v = yy - 6 * f + 5.23 * sin(f * PI) * u;
        mark(mix(l, r, f), v, ":", 0.54, 4.76);
      }
    }
  }
  for (const [xx, yy] of [
    [-39, -14],
    [26, -16],
    [39, -18],
  ]) {
    mark(xx, yy, "|", 0.94, 8.9);
    mark(xx, yy - 4, "*", 0.93, 6.15);
  }
  for (let i = 0; i < 14; i++) {
    for (let j = 0; j < 10; j++) {
      const dx = (rnd() - 0.5) * (99 - 3 * i) + sin(i) * 5;
      mark(dx + rnd() * 4, -1 + i * 2, pick("--:="), (0.82 - 0.04 * i) * rnd(), 5.3 + rnd());
    }
  }
}

export function panorama(print: Imprint) {
  const hills = new Block(3_842_596_073, print);
  coast(hills);
  highWater(hills);

  const village = new Block(1_603_243_649, print);
  harbour(village);
  boughs(village);
  returning(village);
}
