import { type Field, Kind, PI, cos, max, mix, sin, sqrt, type V } from "../../geometry/field";

// A spruce has a single leader and tiers of whorled branches. Secondary
// stems droop from the whorl, then turn back to the light at their tips.
export function spruce(block: Field, k: number, x: number, y: number, z: number, h: number, budget: number) {
  const rand = block.rnd;
  const w = (0.214 + 0.116 * rand()) * h;
  const bend = (rand() - 0.53) * 0.069 * h;
  function spot(t: number, dx: number, dy: number, dz: number, ink: number, s: number) {
    block.mark(k, x + dx + bend * t * t, y + t * h + dy, z + dz, ink, s);
  }
  const rings = max(5, Math.round(9 + 15 * Math.min(1, budget / 2100)));
  for (let j = 0; j < budget * 0.094; j++) {
    const t = rand(),
      a = 6.28 * rand();
    spot(t, (0.006 * h + 0.007 * h * rand()) * (1 - t) * cos(a), 0, 0, 0.93, 0.91 + rand() * 0.26);
  }
  const start = 0.069 + 0.169 * rand();
  const yaw = rand() * PI;
  for (let i = 0; i < rings; i++) {
    const t = mix(start, 0.979, (i + rand() * 0.31) / rings);
    const span = (1 - t) ** 0.744 * (0.88 + 0.22 * rand());
    const arms = 5 + Math.round(rand() * 4);
    for (let b = 0; b < arms; b++) {
      const a = yaw + 2.39 * i + ((b + rand() * 0.59) * PI * 2) / arms;
      const length = w * span * (0.61 + 0.56 * rand());
      const lean = (0.75 + rand() * 0.99) * (0.67 - t);
      const n = (budget / (rings * 7.7)) * (0.48 + span);
      for (let m = 0; m < n; m++) {
        const d = rand() ** 0.87;
        const reach = length * d;
        const sag = length * (d * (0.425 * d - lean) - 0.22 * d - 0.18 * rand() * (1 - d));
        const f = rand();
        const side = (rand() - 0.5) * (0.31 - 0.235 * d) * length;
        const branch = 0.038 * h * sqrt(span);
        const change = (rand() - 0.44) * branch;
        const tone = (0.47 + 0.41 * rand() + 0.18 * sin(a)) * (f > 0.15 ? 1 : 0.74);
        spot(
          t,
          cos(a) * reach + sin(a) * side + change * 0.32,
          sag - f * f * branch + change,
          sin(a) * reach - cos(a) * side,
          tone,
          0.83 + 0.48 * rand(),
        );
      }
    }
  }
  for (let i = 0; i < budget * 0.023; i++) {
    const t = 0.912 + rand() * 0.088;
    spot(t, (rand() - 0.5) * (1 - t) * h * 0.38, 0, 0, 0.6 + 0.26 * rand(), 1);
  }
}

// A clinker-built lake boat. The hull, seats, oars and sail are independent
// surfaces. The hull and sail share their outline with the reflected marks.
export function boat(field: Field) {
  const k = Kind.Skiff,
    count = 5352;
  const rand = field.rnd;
  const plank = (u: number, v: number, sign: number): V => {
    const t = u * 2 - 1;
    const width = 0.185 * (1 - t * t);
    return [
      0.5 * t * (0.828 + 0.172 * v),
      0.001 + 0.14 * v + t * t * (0.066 + 0.051 * v),
      width * sqrt(v) * sign,
    ];
  };
  for (const s of [-1, 1]) {
    for (let j = 0; j < 9; j++) {
      for (let i = 0; i < 24; i++) {
        const a = plank(i / 24, j / 9, s),
          b = plank((i + 1) / 24, j / 9, s);
        const c = plank(i / 24, (j + 1) / 9, s),
          d = plank((i + 1) / 24, (j + 1) / 9, s);
        field.triangle(k, a, b, c);
        field.triangle(k, b, d, c);
      }
    }
    for (let i = 0; i < count * 0.207; i++) {
      const n = rand() * 6;
      const [x, y, z] = plank(rand(), n / 6, s);
      const line = n % 1 < 0.25 || n > 5.56;
      field.mark(k, x, y, z, line ? 0.94 : 0.41 + 0.26 * rand(), line ? 1 : 0.84);
    }
  }
  for (let i = 0; i < 4; i++) {
    const u = 0.22 + 0.189 * i;
    field.path(k, plank(u, 0.96, -1), plank(u, 0.96, 1), count * 0.011, 0.043, 0.66, 0.97);
  }
  // Standing rigging is kept even on the windward side of the jib.
  const top: V = [-0.075, 0.948, 0];
  field.path(k, [-0.075, 0.068, 0], top, count * 0.06, 0.014, 1, 0.95);
  field.path(k, [-0.031, 0.277, 0], [0.417, 0.242, 0], count * 0.027, 0.013, 0.93, 0.95);
  field.path(k, top, plank(1, 1, 1), count * 0.014, 0.003, 0.55, 0.69);
  field.path(k, top, plank(0, 1, 1), count * 0.023, 0.004, 0.68, 0.71);
  for (let i = 0; i < count * 0.439; i++) {
    const fore = rand() < 0.348;
    const t = rand() ** 0.562,
      d = rand();
    const x = fore ? -0.11 - 0.321 * d * t : -0.056 + 0.453 * d * t;
    const y = fore ? 0.771 - t * (0.52 - 0.046 * d) : 0.915 - (0.634 + 0.033 * d) * t;
    const z = (fore ? -0.063 : 0.12) * sin(PI * d) * t - 0.043 * (1 - t);
    const seam = d < 0.041 || d > 0.958 || t > 0.97 || (t * 7) % 1 < 0.091;
    field.mark(
      k,
      x,
      y,
      z,
      seam ? 0.76 + 0.19 * rand() : 0.07 + 0.38 * (1 - d) + 0.07 * sin(t * 31) + 0.046 * rand(),
      0.78 + 0.17 * rand(),
    );
  }
  for (const s of [-1, 1]) {
    field.path(k, [0.006, 0.17, 0], [0.304, 0.014, s * 0.41], count * 0.018, 0.012, 0.81, 0.87);
    field.path(k, [0.225, 0.059, s * 0.3], [0.315, 0.012, s * 0.424], count * 0.012, 0.029, 0.78, 0.85);
  }
}
