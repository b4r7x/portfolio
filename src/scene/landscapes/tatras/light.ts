import { type Field, Kind, abs, cos, limit, sin } from "../../geometry/field";

export function dawn(field: Field) {
  const rand = field.rnd;
  // Fine cloud banks catch light on one edge and evaporate into paper.
  for (let i = 0; i < 38; i++) {
    const a = 2.2 * (rand() - 0.5),
      b = 0.042 + 0.323 * rand(),
      radius = 0.096 + rand() * 0.226;
    const z = 0.4 * rand();
    const cut = rand() * 14;
    for (let n = 0; n < 246; n++) {
      const d = rand() + rand() - 1;
      const x = a + d * radius;
      const roll = 0.53 + 0.27 * cos(26 * x + cut) + 0.14 * sin(52 * x + 9) + 0.09 * cos(131 * x);
      const line = rand();
      const y = b + 0.061 * (1 - d * d) * roll * line * line;
      const weight = (0.42 + 0.45 * rand()) * (1 - d * d) * (0.39 + 0.37 * roll);
      field.mark(Kind.Cloud, x, y, z, weight, 0.6 + 0.49 * rand(), line < 0.51 ? "-" : undefined);
    }
  }
  // The water and sky share one random sequence. Reserve the disc and
  // wing strokes here. Their visible geometry is drawn in world space.
  const disc = 5915 * 7;
  const swifts = 7 * (3 + 2 * 39 * 6);
  for (let i = 0; i < disc + swifts; i++) rand();

  // The farther rows contain more and shorter flecks, as on a real lake.
  for (let i = 0; i < 1720; i++) {
    const a = rand(),
      d = rand() ** 1.57,
      seed = rand();
    const length = 0.004 + (0.006 + 0.024 * d) * rand();
    const gain = rand() ** 2;
    for (let j = 0; j < 6 + 19 * rand(); j++) {
      const t = rand();
      const x = a + length * t;
      const y = d + 0.0026 * sin(3.14 * t) + 0.004 * d * rand();
      const w = limit(0.27 + gain * 0.55 - 0.42 * abs(t - 0.5)) * (0.71 + 0.27 * rand());
      field.mark(
        Kind.Water,
        x,
        y,
        seed,
        w,
        0.544 + rand() * 0.511,
        d < 0.35 || j % 3 === 0 ? "-" : undefined,
      );
    }
  }
}
