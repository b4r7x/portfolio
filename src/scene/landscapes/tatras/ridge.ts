import near from "../../assets/giewont.b64?raw";
import far from "../../assets/tatry.bin?url";
import {
  type Field,
  Kind,
  abs,
  cos,
  ease,
  hypot,
  limit,
  max,
  normal,
  sin,
  sqrt,
  type V,
} from "../../geometry/field";

// Samples from Mapzen Terrain Tiles, N49E019 and N49E020 (2016).
// The two crops are saved in viewing order, from the north looking south.
// x increases to the west. One arc-second here spans 20.2 m by 30.9 m.
// Source and processing notes are in the terrain credit in scene/assets/terrain.txt.
export async function elevations(signal?: AbortSignal): Promise<[Uint16Array, Uint16Array]> {
  // Giewont is embedded so the foreground survives a missing horizon tile.
  // Cancellation must still stop the entire preparation, including fallback.
  let horizon = new Uint16Array();
  try {
    const response = await fetch(far, { signal });
    if (response.ok) horizon = new Uint16Array(await response.arrayBuffer());
  } catch {
    // Network failures and incomplete samples leave the near ridge usable.
  }
  signal?.throwIfAborted();
  return [giewont(), horizon];
}

export function giewont() {
  return new Uint16Array(Uint8Array.from(atob(near), (a) => a.charCodeAt(0)).buffer);
}

export function ridge(block: Field, h: Uint16Array, distant = false) {
  const k = distant ? Kind.High : Kind.Face;
  const w = distant ? 321 : 273,
    rows = distant ? 77 : 57;
  const centre = distant ? 160 : 136,
    summit = distant ? 61 : 45;
  const rand = block.rnd;
  const spread = distant ? 3 : 1;
  const v = distant ? 1140 : 765;
  const zstep = (spread * 30.88) / v,
    xstep = (spread * 20.23) / v;
  const pts: V[] = [];
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < w; j++) {
      const n = i * w + j;
      const peak = h[n];
      const x = (j - centre) * xstep;
      const z = (summit - i) * zstep;
      const cold = ease(1450, 1890, peak);
      const rough = peak === 1865 ? 0 : (rand() - 0.47) * (0.005 + cold * 0.026);
      // Carry the foothills below the near waterline at the margin
      // of the survey. An open height field there would float in air.
      const y =
        (peak - (distant ? 1440 : 1100)) / v +
        rough -
        (distant ? 0.9 : 0.774) * (1 - ease(0, distant ? 21 : 15, i));
      pts.push([x, y, z]);
    }
  }
  const split = (a: V, b: V, c: V) => {
    if (max(a[1], b[1], c[1]) < -0.06) return;
    block.triangle(k, a, b, c);
    const n = normal(a, b, c);
    const area = hypot(...n) || 1e-8;
    const nx = n[0] / area,
      ny = n[1] / area,
      nz = n[2] / area;
    const day = limit(0.46 * nx + 0.66 * ny + 0.524 * nz);
    const plane = 0.952 - 0.82 * day;
    const skirt = 1 - ease(2.42, 3.55, abs(a[0]));
    const density = distant ? 3900 : 20100;
    const weight = distant ? 0.055 + 0.945 * abs(nz) : 0.21 + 0.79 * abs(nz);
    const count = Math.floor(0.5 * area * density * weight * (distant ? 1 : 0.13 + 0.87 * skirt) + rand());
    for (let j = 0; j < count; j++) {
      const u = sqrt(rand()),
        s = rand(),
        p = 1 - u,
        q = u * (1 - s),
        t = u * s;
      const x = a[0] * p + b[0] * q + c[0] * t;
      const y = a[1] * p + b[1] * q + c[1] * t;
      const z = a[2] * p + b[2] * q + c[2] * t;
      if (y < -0.03) continue;
      // Thin strata run across successive triangulated faces. A little
      // snow rests on the ledges, exposing the steep rock underneath.
      const fan = x * 0.62 + y * 0.42 + 0.17 * z;
      const veins = 0.63 * sin(186 * fan + 1.61 * sin(y * 25)) + 0.37 * cos(z * 83 + x * 141);
      const snow = ease(0.49, 1.08, y + 0.087 * veins) * ease(0.29, 0.92, ny);
      const shade = plane * (1 - 0.82 * snow) + 0.088 * veins + 0.072 * sin(43 * x - 32 * y + 16 * z);
      const moss = ease(0.48, 0.16, y + 0.052 * veins);
      const tone = max(0.053, shade + 0.19 * moss);
      const chalk = (tone + rand() * 0.21 - 0.102) * (0.6 + 0.4 * rand());
      block.mark(k, x, y, z, max(0.034, chalk), (0.724 + 0.47 * rand()) * (distant ? 0.79 : 1));
    }
  };
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < w - 1; j++) {
      const n = j + i * w;
      const a = pts[n],
        b = pts[n + 1],
        c = pts[n + w],
        d = pts[n + w + 1];
      // y up. Choose the shorter diagonal at sharp turns in the face.
      if (abs(a[1] - d[1]) < abs(b[1] - c[1])) {
        split(a, b, d);
        split(a, d, c);
      } else {
        split(a, b, c);
        split(c, b, d);
      }
    }
  }
  if (!distant) lattice(block);
}

// Welded angle irons and diagonal bracing. The screen cross is deliberately
// enlarged relative to the terrain so the lattice survives at phone scale.
function lattice(field: Field) {
  const h = 0.187,
    w = 0.0065;
  function strip(a: V, b: V, t = 1) {
    const l = hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    field.path(
      Kind.Cross,
      a,
      b,
      Math.ceil(l * (t > 0.65 ? 186 : 112)),
      0.0023,
      0.675 * t,
      t > 0.65 ? 0.738 : 0.63,
    );
  }
  for (const z of [-w, w]) {
    for (const dir of [-1, 1]) {
      const x = dir * w;
      strip([x, 0.988, z], [x, 1 + h, z]);
      strip([dir * 0.064, 1.137, z], [dir * 0.064, 1.155, z]);
      strip([-0.064, 1.146 + x, z], [0.064, 1.146 + x, z]);
      for (let j = 0; j < 10; j++) {
        const y = 0.999 + (j * h) / 10;
        strip([x, y, z], [-x, y + h / 10, z], 0.53);
        strip([x, y, z], [x, y + h / 10, -z], 0.34);
      }
      for (let j = 0; j < 6; j++) {
        const u = (j - 3) * 0.021;
        strip([u, 1.146 + x, z], [u + 0.021, 1.146 - x, z], 0.5);
      }
    }
    strip([-w, 1 + h, z], [w, 1 + h, z]);
  }
}
