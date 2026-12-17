import {
  focal,
  foundations,
  landscapeMarks,
  pitchAngle,
  subjectMarks,
  water,
  type Pin,
  type Scene,
} from "./coordinates";
import { Field, cos, hypot, max, min, random, sin, type V } from "./field";
import { sculpt, type SculptureSlug } from "./sculptures";

// Layers above 31 identify moving parts in the vertex shaders. Adding 128
// mirrors a mark across the water without changing its local coordinates.
export const enum Layer {
  Spruce = 16,
  Ice = 17,
  Spar = 18,
  Foam = 19,
  Rock = 21,
  Blade = 23,
  Cable = 24,
  Light = 25,
  Stars = 26,
  Grain = 29,
  Wheel = 32,
  Animal = 64,
  Mirror = 128,
}

export type Model = {
  marks: Float32Array<ArrayBuffer>;
  surfaces: Float32Array<ArrayBuffer>;
  pin: Pin;
};
export type Stage = Map<Scene, Model>;

const centre = 1000;
const pitchCos = cos(pitchAngle);
const pitchSin = sin(pitchAngle);

export function pitch([x, y, z]: V): V {
  return [x, pitchCos * y - pitchSin * z, pitchSin * y + pitchCos * z];
}

export function fromEye(x: number, y: number, depth: number): V {
  const scale = 1 - depth / focal;
  return [centre + (x - centre) * scale, 450 + (y - 450) * scale, depth];
}

export class World extends Field {
  readonly pin: Pin;

  constructor(readonly id: Scene) {
    super();
    this.pin = foundations[id];
    this.rnd = random(id * 7919 + 114791);
  }

  // The shader reads the fractional part of the last glyph as an angle.
  // The final strokes of the dense valley plates stay upright. Round the
  // offset to float32 before adding it to the character index.
  tangent(angle: number) {
    if (this.size > 395000 * 8) return;
    this.sheet[this.size - 2] += Math.fround(Math.atan2(sin(angle), cos(angle)) / 8);
  }

  sky(x: number, y: number, depth: number, kind: number, ink: number, size = 1, sign?: string) {
    const scale = 1 - depth / focal;
    this.mark(kind, centre + (x - centre) * scale, 450 + (y - 450) * scale, depth, ink, size, sign);
  }

  block(kind: number, a: V, b: V, c: V, d: V) {
    this.triangle(kind, a, b, c);
    this.triangle(kind, c, d, a);
  }

  rib(kind: number, a: V, b: V, ink = 1, size = 0.83, width = 1) {
    const length = hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    this.path(kind, a, b, max(2, length * 0.569), width, ink, size);
  }

  // Solids and marks share one transform so glass and wood can cover
  // part of the mechanism from any viewpoint.
  project(slug: SculptureSlug, scale = 1) {
    const [x, y, z, span] = this.pin;
    const size = span * scale;
    const count = Math.round(42936 * scale ** 1.45);
    const { normals, positions, glyphs, solid, parts } = sculpt(slug, count);
    const reflect = slug === "specdivide" || slug === "diffgazer" || slug === "nuke-skills";
    const vertex = (data: Float32Array, i: number): V => {
      const local: V = [data[i] * size, -data[i + 1] * size, data[i + 2] * size];
      const [u, v, w] = slug === "scrubline" ? pitch(local) : local;
      return [x + u, y + v, z + w];
    };

    for (let i = 0; i < solid.length; i += 9) {
      this.triangle(Layer.Wheel + parts[i / 9], vertex(solid, i), vertex(solid, i + 3), vertex(solid, i + 6));
    }
    for (let n = 0; n < count; n++) {
      const i = n * 4;
      const tag = Layer.Wheel + normals[i + 3];
      const offset = n * 3;
      const [px, py, pz] = vertex(positions, offset);
      const normal = hypot(normals[i], normals[i + 1], normals[i + 2]);
      const value = normal
        ? 0.623 + 0.388 * normals[i + 1] - 0.213 * normals[i] + 0.253 * normals[i + 2]
        : 1.21;
      const ink = glyphs[offset + 2] * value;
      const radius = glyphs[offset + 1] * (0.42 + 0.58 * scale);
      const letter = String.fromCharCode(32 + glyphs[offset]);
      this.mark(tag, px, py, pz, ink, radius, letter);
      if (reflect && this.rnd() < 0.42) {
        this.mark(Layer.Mirror + tag, px, py, pz, ink * 0.673, radius, letter);
      }
    }
  }

  finish(figure = false): Model {
    const { sheet, mesh } = this.bake();
    return { marks: register(sheet, figure), surfaces: mesh.slice(), pin: this.pin };
  }
}

// Every world must contain the same 204,288 marks in corresponding order.
// Sort by projected position at rest, keeping the subject and background
// separate so a moving mechanism maps to the next scene's focal point.
const totalMarks = landscapeMarks + subjectMarks;
const animalBackdrop = 115200;

function register(sheet: Float32Array, figure: boolean) {
  const length = sheet.length / 8;
  const keys = new Uint32Array(length);
  const heights = new Uint16Array(length);
  const columns = new Uint16Array(length);
  const histogram = new Uint32Array(2 * 2048);
  const rnd = random(93831);
  let count = 0;

  for (let j = 0; j < sheet.length; j += 8) {
    const x = sheet[j],
      y = sheet[j + 1],
      z = sheet[j + 2],
      kind = sheet[j + 3];
    const scale = focal / (focal - z);
    const u = centre + (x - centre) * scale;
    const v = kind >= Layer.Mirror ? water + (water - y) * 0.57 : 450 + (y - 450) * scale;
    if (u < -166 || u > 1610 || v < -135 || v > 1044 || sheet[j + 4] < 0.019) continue;
    const feature = kind >= Layer.Wheel && kind < Layer.Mirror;
    const row = (feature ? 2048 : 0) + max(0, min(2047, ((v + 172) * 1.6) | 0));
    histogram[row]++;
    keys[count] = j;
    heights[count] = row;
    columns[count++] = max(0, min(2047, ((u + 191) * 1.12) | 0));
  }

  const output = new Float32Array(totalMarks * 8);
  const order = new Uint32Array(count);
  let offset = 0;
  for (let i = 0; i < histogram.length; i++) {
    const num = histogram[i];
    histogram[i] = offset;
    offset += num;
  }
  const natural = histogram[2048];
  for (let i = 0; i < count; i++) order[histogram[heights[i]]++] = i;

  // Stratified sampling keeps repeated marks at the same physical point.
  // Compensate their ink strength for changes in sampling density.
  function emit(from: number, to: number, base: number, amount: number, bands: number) {
    const rows = amount / bands;
    const coords = new Uint32Array(rows);
    const bin = new Uint32Array(512);
    const gain = max(0.56, min(1.81, (to - from) / amount));
    for (let j = 0; j < bands; j++) {
      const line = j * rows;
      bin.fill(0);
      for (let i = 0; i < rows; i++) {
        const index = from + Math.floor(((i + rnd() + line) * (to - from)) / amount);
        const id = order[index];
        coords[i] = id;
        bin[columns[id] >> 2]++;
      }
      let slot = base + line;
      for (let i = 0; i < bin.length; i++) {
        const n = bin[i];
        bin[i] = slot;
        slot += n;
      }
      for (let i = 0; i < rows; i++) {
        const id = coords[i];
        const source = keys[id];
        const target = 8 * bin[columns[id] >> 2]++;
        for (let k = 0; k < 8; k++) output[target + k] = sheet[source + k];
        output[target + 4] *= gain;
      }
    }
  }

  if (natural === count) {
    // When the scenery has no separate subject, sample it for both groups.
    emit(0, count, 0, landscapeMarks, 105);
    emit(0, count, landscapeMarks, subjectMarks, 84);
  } else if (figure) {
    // Animals receive more samples to retain individual strands of fur.
    emit(0, natural, 0, animalBackdrop, 75);
    emit(natural, count, animalBackdrop, totalMarks - animalBackdrop, 116);
  } else {
    emit(0, natural, 0, landscapeMarks, 105);
    emit(natural, count, landscapeMarks, subjectMarks, 84);
  }
  return output;
}
