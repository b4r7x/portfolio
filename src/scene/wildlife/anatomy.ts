const { abs, ceil, floor, max, min, sqrt } = Math;

// Landmarks and grid spacing are in centimetres. Along the back, the axis
// is x and the contours give y. Along a leg, those axes are exchanged.
export type Station = [axis: number, low: number, high: number, halfWidth: number, offset?: number];
type Point = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => void;

function section(stations: Station[], position: number) {
  let i = 1;
  while (i < stations.length - 1 && position > stations[i][0]) i++;
  const a = stations[max(0, i - 2)];
  const b = stations[i - 1];
  const c = stations[i];
  const d = stations[min(i + 1, stations.length - 1)];
  const length = c[0] - b[0];
  const u = max(0, min(1, (position - b[0]) / length));
  const v = 1 - u;

  // Limit each tangent independently at local extrema so the carpus and
  // heel can taper sharply without introducing bumps along the long bones.
  function at(j: number) {
    const p = a[j] ?? 0,
      q = b[j] ?? 0,
      r = c[j] ?? 0,
      s = d[j] ?? 0;
    const start = (q - p) * (r - q) <= 0 && a !== b ? 0 : ((r - p) * length) / (c[0] - a[0]);
    const end = (s - r) * (r - q) <= 0 && c !== d ? 0 : ((s - q) * length) / (d[0] - b[0]);
    return q * v * v * (1 + 2 * u) + r * u * u * (1 + 2 * v) + u * v * (start * v - end * u);
  }
  const low = at(1),
    high = at(2);
  return [(low + high) * 0.5, max(0.21, (high - low) * 0.5), max(0.21, at(3)), at(4)];
}

// The eight bits locate corners of a cell inside the animal. Each pair
// below identifies an edge the skin crosses for that configuration.
function crossingTable() {
  const edges: number[] = [];
  for (let i = 0; i < 8; i++) {
    for (let bit = 1; bit <= 4; bit *= 2) {
      if (!(i & bit)) edges.push(i, i + bit);
    }
  }
  return Array.from({ length: 256 }, (_, mask) => {
    const list: number[] = [];
    for (let i = 0; i < edges.length; i += 2) {
      const a = edges[i],
        b = edges[i + 1];
      if (((mask >> a) ^ (mask >> b)) & 1) list.push(a, b);
    }
    return list;
  });
}
const crossings = crossingTable();

// Intersecting lofts form one signed distance field. Only its outer skin
// contributes to the depth mesh, hiding internal joints during a turn.
export class Clay {
  private readonly x0: number;
  private readonly y0 = -6;
  private readonly z0: number;
  private readonly sx: number;
  private readonly sy: number;
  private readonly sz: number;
  private readonly spacing: number;
  private readonly data: Float32Array;
  private readonly low: Uint16Array;
  private readonly high: Uint16Array;

  constructor(wolf: boolean) {
    const spacing = wolf ? 1.32 : 1.75;
    this.spacing = spacing;
    this.x0 = wolf ? -107 : -119;
    this.z0 = wolf ? -25 : -28;
    this.sx = ceil((wolf ? 211 : 205) / spacing);
    this.sy = ceil((wolf ? 106 : 196) / spacing);
    this.sz = ceil((wolf ? 61 : 68) / spacing);
    this.low = new Uint16Array(this.sx * this.sy).fill(this.sz);
    this.high = new Uint16Array(this.sx * this.sy);
    this.data = new Float32Array(this.sx * this.sy * this.sz).fill(60);
  }

  loft(vertical: boolean, blend: number, profile: Station[]) {
    const { sx, sy, sz, x0, y0, z0, spacing, data, low, high } = this;
    const origin = vertical ? y0 : x0;
    const across = vertical ? x0 : y0;
    const first = profile[0][0];
    const last = profile[profile.length - 1][0];
    const reach = blend + 2 * spacing;
    const lo = max(1, ceil((first - origin - reach) / spacing));
    const hi = min((vertical ? sy : sx) - 2, floor((last - origin + reach) / spacing));
    for (let i = lo; i <= hi; i++) {
      const position = origin + i * spacing;
      const [center, radius, halfWidth, offset] = section(profile, position);
      const scale = min(radius, halfWidth);
      const extent = 1 + reach / scale;
      const start = max(1, ceil((center - radius * extent - across) / spacing));
      const end = min((vertical ? sx : sy) - 2, floor((center + radius * extent - across) / spacing));
      const cap = max(first - position, position - last);
      for (let j = start; j <= end; j++) {
        const d = (across + j * spacing - center) / radius;
        const row = vertical ? i * sx + j : j * sx + i;
        const depth = halfWidth * sqrt(max(0, extent ** 2 - d * d));
        const near = max(1, ceil((offset - depth - z0) / spacing));
        const far = min(sz - 2, floor((offset + depth - z0) / spacing));
        if (near > far) continue;

        // Record the occupied interval in each row to skip empty cells
        // when extracting the mesh. Keep one cell free around the field.
        low[row] = min(near, low[row]);
        high[row] = max(far, high[row]);
        for (let z = near, index = row * sz + near; z <= far; z++, index++) {
          const width = (z * spacing + z0 - offset) / halfWidth;
          const distance = max(cap, (sqrt(d * d + width * width) - 1) * scale);
          const old = data[index];
          const overlap = max(0, blend - abs(old - distance));
          data[index] = min(distance, old) - (0.25 * overlap * overlap) / blend;
        }
      }
    }
  }

  private mesh() {
    const { x0, y0, z0, sx, sy, sz, spacing, data, low, high } = this;
    const stride = sz * sx;
    // Each quad only touches its own slice and the preceding one. Vertex
    // offsets start at six because a zero in the index means no crossing.
    const index = new Uint32Array(2 * stride);
    const d = new Float32Array(8);
    let vertices = new Float32Array(6 * 65536);
    let faces = new Float64Array(8 * 65536);
    let area = 0;
    let vertexEnd = 6;
    let faceEnd = 0;

    function triangle(a: number, b: number, c: number) {
      const x = vertices[b] - vertices[a];
      const y = vertices[b + 1] - vertices[a + 1];
      const z = vertices[b + 2] - vertices[a + 2];
      const u = vertices[c] - vertices[a];
      const v = vertices[c + 1] - vertices[a + 1];
      const w = vertices[c + 2] - vertices[a + 2];
      const nx = y * w - z * v,
        ny = z * u - x * w,
        nz = x * v - y * u;
      const size = sqrt(nx * nx + ny * ny + nz * nz);
      if (size <= 0) return;
      if (faceEnd === faces.length) {
        const next = new Float64Array(faces.length * 2);
        next.set(faces);
        faces = next;
      }
      // Twice the area suffices for proportional sampling. Accumulate in
      // double precision to keep the smaller triangles represented.
      area += size;
      faces[faceEnd++] = area;
      faces[faceEnd++] = a;
      faces[faceEnd++] = b;
      faces[faceEnd++] = c;
    }
    function quad(i: number, a: number, b: number) {
      const p = index[i],
        q = index[i - a],
        r = index[i - a - b],
        s = index[i - b];
      if (q && r && s) {
        triangle(p, q, r);
        triangle(r, s, p);
      }
    }

    for (let y = 0; y < sy - 1; y++) {
      index.copyWithin(0, stride);
      index.fill(0, stride);
      for (let x = 0; x < sx - 1; x++) {
        const row = y * sx + x;
        const lo = min(low[row], low[row + 1], low[row + sx], low[row + sx + 1]) - 1;
        const hi = max(high[row], high[row + 1], high[row + sx], high[row + sx + 1]);
        for (let z = lo, i = row * sz + lo; z <= hi; z++, i++) {
          const j = i + stride;
          const mask =
            +(data[i] < 0) |
            (+(data[i + 1] < 0) << 1) |
            (+(data[i + sz] < 0) << 2) |
            (+(data[i + sz + 1] < 0) << 3) |
            (+(data[j] < 0) << 4) |
            (+(data[j + 1] < 0) << 5) |
            (+(data[j + sz] < 0) << 6) |
            (+(data[j + sz + 1] < 0) << 7);
          if (!mask || mask === 255) continue;
          d[0] = data[i];
          d[1] = data[i + 1];
          d[2] = data[i + sz];
          d[3] = data[i + sz + 1];
          d[4] = data[j];
          d[5] = data[j + 1];
          d[6] = data[j + sz];
          d[7] = data[j + sz + 1];

          // Surface nets put one vertex at the mean of all edge crossings.
          const list = crossings[mask];
          let u = 0,
            v = 0,
            w = 0;
          for (let edge = 0; edge < list.length; edge += 2) {
            const a = list[edge],
              b = list[edge + 1];
            const t = d[a] / (d[a] - d[b]);
            u += a & 2 ? 1 : b & 2 ? t : 0;
            v += a & 4 ? 1 : b & 4 ? t : 0;
            w += a & 1 ? 1 : b & 1 ? t : 0;
          }
          const nx = d[2] + d[3] + d[6] + d[7] - d[0] - d[1] - d[4] - d[5];
          const ny = d[4] + d[5] + d[6] + d[7] - d[0] - d[1] - d[2] - d[3];
          const nz = d[1] + d[3] + d[5] + d[7] - d[0] - d[2] - d[4] - d[6];
          const k = 1 / (sqrt(nx * nx + ny * ny + nz * nz) || 1);
          const t = 2 / list.length;
          const cell = stride + x * sz + z;
          if (vertexEnd === vertices.length) {
            const next = new Float32Array(vertices.length * 2);
            next.set(vertices);
            vertices = next;
          }
          index[cell] = vertexEnd;
          vertices[vertexEnd++] = x0 + (x + u * t) * spacing;
          vertices[vertexEnd++] = y0 + (y + v * t) * spacing;
          vertices[vertexEnd++] = z0 + (z + w * t) * spacing;
          vertices[vertexEnd++] = nx * k;
          vertices[vertexEnd++] = ny * k;
          vertices[vertexEnd++] = nz * k;
          if ((mask ^ (mask >> 1)) & 1) quad(cell, sz, stride);
          if ((mask ^ (mask >> 2)) & 1) quad(cell, 1, stride);
          if ((mask ^ (mask >> 4)) & 1) quad(cell, 1, sz);
        }
      }
    }
    return { vertices: vertices.subarray(0, vertexEnd), faces: faces.subarray(0, faceEnd), area };
  }

  // The occluder and the coat use the same triangulation. Stratify by area,
  // then interpolate both position and normal with barycentric coordinates.
  skin(
    count: number,
    random: () => number,
    put: Point,
    hull: (vertices: Float32Array, faces: Float64Array) => void,
  ) {
    const { vertices: v, faces, area } = this.mesh();
    hull(v, faces);
    let j = 0;
    for (let i = 0; i < count; i++) {
      const target = ((i + random()) * area) / count;
      while (j + 4 < faces.length && target > faces[j]) j += 4;
      const a = faces[j + 1],
        b = faces[j + 2],
        c = faces[j + 3];
      const s = sqrt(random()),
        p = 1 - s,
        q = s * random(),
        r = s - q;
      put(
        v[a] * p + v[b] * q + v[c] * r,
        v[a + 1] * p + v[b + 1] * q + v[c + 1] * r,
        v[a + 2] * p + v[b + 2] * q + v[c + 2] * r,
        v[a + 3] * p + v[b + 3] * q + v[c + 3] * r,
        v[a + 4] * p + v[b + 4] * q + v[c + 4] * r,
        v[a + 5] * p + v[b + 5] * q + v[c + 5] * r,
      );
    }
  }
}
