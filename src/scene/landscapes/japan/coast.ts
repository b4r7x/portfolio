import { abs, cos, ease, limit, mix, PI, sin, sqrt } from "../../geometry/field";
import { Block, Line, type Imprint, bezier, turn } from "./block";

const { atan2, pow } = Math;

function sky(block: Block) {
  const { dots, pick, rnd } = block;
  // The disk has its own orientation. Its engraved parallels remain horizontal
  // even where the sky and land have a different aspect ratio.
  const R = 52;
  for (let y = -R; y <= R; y += 2.25) {
    const l = sqrt(R * R - y * y);
    for (let x = -l + rnd(); x < l; x += 2.1 + rnd() * 0.8) {
      const d = (x * x + y * y) / (R * R);
      const cloud = 0.5 + 0.3 * sin(y * 0.18 + sin(x * 0.07)) + 0.2 * sin(y * 1.04 - x * 0.03);
      const ink = 0.2 + 0.26 * cloud + 0.22 * d;
      dots(
        Line.Moon,
        x,
        y,
        pick(cloud < 0.27 ? "_~=--__" : "+%#=@:~x"),
        ink,
        5.1 + rnd(),
        (rnd() - 0.5) * 0.12,
        x / R,
        y / R,
      );
    }
  }
  for (const [radius, ink] of [
    [R, 0.86],
    [R + 3, 0.52],
    [R + 8, 0.2],
  ]) {
    for (let i = 0; i < turn; i += 2.6 / radius) {
      if (radius === R + 8 && sin(i * 8) > 0.22) continue;
      dots(
        Line.Halo,
        radius * cos(i),
        radius * sin(i),
        radius > R + 3 ? "." : "-",
        ink,
        6.2,
        i + PI * 0.5,
        cos(i),
        sin(i),
      );
    }
  }

  // Flat cloud banks. Leave long quiet gaps and cut into the sun with paper.
  for (const [x, y, length, h, o] of [
    [-16, 36, 184, 8, 0.35],
    [4, 64, 96, 6, 0.56],
    [-24, 123, 238, 12, 0.54],
    [96, 145, 194, 5, 0.44],
    [-45, 167, 201, 4, 0.34],
    [580, 90, 234, 7, 0.28],
    [676, 108, 155, 8, 0.34],
    [607, 162, 210, 6, 0.34],
    [695, 286, 186, 5, 0.4],
    [601, 364, 214, 11, 0.34],
    [-50, 275, 208, 10, 0.26],
  ]) {
    const base = x + length * (0.45 + rnd() * 0.22);
    const phase = rnd() * turn;
    for (let j = 0; j < h; j += 1.65) {
      const t = j / h;
      const len = length * (1 - t * t) * (0.3 + 0.7 * rnd());
      const left = base - len * (0.32 + 0.36 * rnd()) - 33 * t;
      block.reserve(1);
      for (let xx = 0; xx < len; xx += 2.3 + rnd() * 0.9) {
        const yy = y + j + sin(xx * 0.028 + phase) * 1.3 + sin(xx * 0.012 + phase) * 1.2;
        if (j > 2 && j < h * 0.9) dots(Line.Cloud, left + xx, yy, "@", -0.87, 7);
        if (rnd() < 0.07) continue;
        const thin = sin((PI * xx) / len);
        dots(
          Line.Cloud,
          left + xx,
          yy,
          pick("-_--.:~"),
          o * (0.75 + 0.25 * thin) * (0.32 + 0.68 * rnd()),
          4.9 + rnd() * 2,
        );
      }
    }
  }
}

function birds(block: Block) {
  const { dots, pick, brush } = block;
  // Each pair of opposed strokes starts at a different depth.
  const flock = [
    [680, 260, 1.3],
    [726, 246, 0.85],
    [717, 283, 0.63],
    [641, 232, 0.55],
    [761, 224, 0.47],
  ];
  flock.forEach(([x, y, d], j) => {
    const span = 13 * d;
    for (const dir of [-1, 1]) {
      const arm = bezier(0, 0, [0.24, -0.6, 0.55, -0.58, 1, -0.28]);
      const s = span * (dir === 1 ? 0.92 : 1.04),
        lean = dir === 1 ? 0.31 : -0.31;
      brush(arm, 2.1 / s, (u, v, a) => {
        const lift = 0.12 + u;
        dots(
          Line.Bird,
          x + u * s * dir,
          y + (v + u * lean) * s,
          pick("-_=:*"),
          0.99,
          Math.max(3, 5.4 * d) * (1 - 0.19 * u),
          a * dir,
          lift * s * dir,
          j,
        );
        if (u < 0.55)
          dots(
            Line.Bird,
            x + u * s * dir,
            y + (v + u * lean) * s + 1.5 * d,
            "-",
            0.91,
            4 * d,
            a * dir,
            lift * s * dir,
            j,
          );
      });
    }
    dots(Line.Bird, x, y, ">", 1, 6 * d, 0, 0, j);
  });
}

function mountain(block: Block) {
  const { dots, rnd, pick } = block;
  const base = 542;
  // Two sets of hatch follow the face and the eroded gullies to the snow line.
  const top = (u: number) => 379 + 2.25 * sin(u * 12) + 1.4 * cos(u * 21) + 1.2 * sin(31 * u);
  const xAt = (u: number, d: number) => {
    const width = 12 + 137 * d + 63 * d * d;
    const undulation = 5 * sin(2 * PI * d + u * 3) + 1.7 * sin(15 * d + u * 6) + 1.4 * sin(37 * d + u);
    return 693 + width * u + undulation + 16 * d * d;
  };
  for (let v = 0; v <= 1; v += 0.016) {
    for (let u = -1; u < 1; u += 2.1 / (14 + 151 * v + 72 * v * v)) {
      const x = xAt(u, v);
      if (x > 809) continue;
      const y = mix(top(u), base, v);
      const ridge =
        0.43 +
        0.19 * sin(46 * u + v) +
        0.09 * sin(111 * u - 15 * v) +
        0.06 * cos(22 * u + v * 11) +
        0.16 * sin(u * 10 + v);
      const snow = 0.28 + 0.175 * sin(u * 17) + 0.089 * sin(49 * u) + 0.056 * cos(102 * u) - 0.04 * u;
      const dark = u > 0.12 ? 0.86 : 0.33;
      const shade = limit(ridge + dark * 0.4);
      let value = (shade * 0.77 + 0.32 * rnd()) * (u > 0.1 ? 0.89 : 0.7);
      if (v < snow) value = v > 0.05 && ridge < 0.34 ? 0.3 : 0.06;
      if (sin(68 * u + v * 8) > 0.71 && u < -0.18) value *= 0.28;
      if (v < 0.015 || abs(u) > 0.987) value = 0.88;
      if (rnd() > 0.89 && v > 0.02) continue;
      const mist = 1 - ease(0.5, 1, v) * 0.91;
      const a = atan2(156, (154 + 136 * v) * u);
      dots(
        Line.Fuji,
        x,
        y,
        pick(value > 0.47 ? "_=-%x/#" : "-...:~"),
        value * mist,
        4.2 + rnd() * 2,
        a,
        u,
        v,
      );
    }
  }
  for (let u = -1; u < 1; u += 0.095) {
    for (let v = 0.014; v < 0.945; v += 0.014) {
      const x = xAt(u, v),
        y = mix(top(u), base, v);
      if (x > 805 || rnd() < 0.24) continue;
      const lit = u < 0 ? 0.46 : 0.64;
      dots(Line.Fuji, x, y, pick("---_.."), lit * (1 - v), 5.4, atan2(156, (154 + 136 * v) * u), u, v);
    }
  }
  for (const [x, y, l] of [
    [520, 424, 166],
    [458, 470, 205],
    [602, 482, 208],
    [677, 506, 153],
    [722, 438, 130],
  ]) {
    for (let i = 0; i < 3; i++) {
      const left = x + rnd() * 18,
        len = l * (0.38 + 0.62 * rnd());
      for (let k = 0; k < len; k += 2.47) {
        dots(Line.Fuji, left + k, y + i * 2.7, "@", -sin((PI * k) / len) * 0.91, 8.4);
        if (i === 2 && rnd() > 0.37) dots(Line.Fuji, left + k, y + i * 2.7, "-", 0.33, 4.8);
      }
    }
  }
}

function shoreline(block: Block) {
  const { dots, rnd, pick } = block;
  // Cross-shore contours become thinner with distance and flatten into mist.
  for (const [left, y, width, h, alpha, flat] of [
    [310, 513, 320, 31, 0.24, 1],
    [485, 528, 232, 46, 0.34, 1],
    [644, 529, 291, 68, 0.44, 1],
    [544, 538, 138, 20, 0.62, 0],
    [602, 545, 251, 44, 0.68, 0],
    [385, 556, 95, 16, 0.47, 0],
    [702, 566, 173, 51, 0.88, 0],
    [328, 541, 137, 19, 0.39, 0],
    [176, 566, 205, 76, 0.7, 0],
  ]) {
    const phase = rnd() * turn;
    const ridge = (f: number) => {
      const rock = abs(
        sin(10 * f + phase) * 0.34 + sin(23 * f - 2) * 0.24 + sin(58 * f + phase) * 0.1 + sin(122 * f) * 0.07,
      );
      return pow(Math.max(0, sin(f * PI)), 0.83) * (0.54 + rock);
    };
    const kind = flat ? Line.Ridge : Line.Island;
    for (let x = left; x < left + width && x < 810; x += 2.25) {
      const u = (x - left) / width;
      const top = ridge(u) * h,
        foot = y;
      const face = abs(sin(64 * u + phase * 0.6)) * 0.3 + 0.46;
      for (let j = 0; j < top; j += 2.8) {
        const v = 1 - j / top;
        const a = alpha * (face + rnd() * 0.24) * (0.97 - v * (flat ? 0.94 : 0.44));
        dots(
          kind,
          x + j * 0.26,
          foot - top + j,
          pick("::/+=i.".slice(flat ? 0 : 1)),
          a,
          5.7 + rnd(),
          0.35 * sin(16 * u),
        );
      }
      dots(
        kind,
        x,
        foot - top,
        pick("=--++"),
        alpha * 0.96,
        5.8,
        Math.atan(((h * (ridge(u) - ridge(u + 0.006)) * 1.6) / width) * 100),
      );
      if (!flat && rnd() < 0.34) {
        const height = 2.3 + h * (0.04 + rnd() * 0.11);
        for (let i = 0; i < height; i += 1.8) {
          const width = (height - i) * 0.54;
          for (let t = -width; t < width; t += 2.4)
            dots(kind, x + t, foot - top - i, pick("i+-~"), alpha * 0.81, 4.4);
        }
        dots(kind, x, foot - top - height + 1, "|", alpha, 4.9);
      }
      dots(kind, x, foot + 1, pick("=-"), alpha * 0.8, 6.2);
    }
  }
}

function sea(block: Block) {
  const { dots, pick, rnd } = block;
  for (let j = 0; j < 30; j++) {
    const t = j / 30,
      y = 543 + pow(t, 1.44) * 154;
    for (let x = 80 + rnd() * 54; x < 1490; ) {
      const size = (j < 13 ? 34 : 78) * (0.35 + rnd());
      const h = 2 + 8 * t;
      const slope = sin(x * 0.03 + j) * 0.11;
      const value = 0.12 + rnd() * 0.54;
      for (let k = 0; k < size; k += 2.56 + rnd() * 0.47) {
        const dx = x + k;
        const dy = y + sin(dx * 0.027 + j * 0.14) * h + k * slope;
        dots(
          Line.Sea,
          dx,
          dy,
          pick("-_=-.~"),
          value * (0.53 + 0.47 * sin((k / size) * PI)),
          4.36 + rnd() * 1.74,
          slope,
        );
      }
      x += size + (0.18 + rnd()) * 31;
    }
  }
}

function inlet(block: Block) {
  const { dots, pick, rnd } = block;
  const k = Line.Light;
  for (let y = 548; y < 719; y += 3) {
    const r = (y - 548) / 170;
    const l = 56 * (1.14 - r * 0.77) * (1 + sin(y) * 0.44);
    const center = 112 + sin(0.22 * y) * 9;
    for (let x = center - l; x < center + l; x += 1.75 + rnd() * 2.2) {
      if (rnd() < 0.15) continue;
      dots(k, x, y, pick("=_.~-"), 0.86 * rnd(), 4.9 + 1.5 * rnd());
    }
  }
  for (let i = 0; i < 590; i++) {
    const x = rnd() * 1480,
      y = 564 + rnd() * 170,
      n = 2 + rnd() * 15;
    for (let j = 0; j <= n; j++)
      dots(k, x + 3.1 * j, y + sin(j * 0.32) * 1.45, "-", 0.18 + 0.41 * rnd(), 5.3);
  }
}

export function landscape(print: Imprint) {
  sky(new Block(31_906, print));
  birds(new Block(4_040_850_584, print));
  const shore = new Block(3_157_157_192, print);
  mountain(shore);
  sea(shore);
  shoreline(shore);
  inlet(new Block(930_465_271, print));
}
