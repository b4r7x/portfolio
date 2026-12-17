import { Kind, type V, abs, cos, ease, floor, max, min, mix, sin } from "../../geometry/field";
import { type Camera, floorDepth, lens, onGround, project } from "./camera";
import { axis, nose, tracks } from "./swing";

// The curved turnout into Piotrkowska is a pair of concentric arcs.
// Each track is metre-gauge, including on the curves.
const radius = 17.62,
  bend = -13.63;
function rails(camera: Camera) {
  const rand = camera.rnd;
  const head = (at: (u: number, t: number) => V, n: number) => {
    for (const [d, t, w] of [
      [-0.051, 0.391, 0.021],
      [-0.016, 0.724, 0.025],
      [0.013, 0.395, 0.016],
      [0.047, 0.434, 0.022],
    ]) {
      for (let j = 0; j < n; j++) {
        const a = at(d, j / n),
          b = at(d, (j + 1) / n);
        const bright = t * (0.647 + 0.213 * rand() + 0.256 * cos(0.91 * a[2] + 2.1 * a[0]));
        camera.line(a, b, bright, w, Kind.Cross, 0.791, d === -0.016 ? undefined : "-");
      }
    }
  };
  for (const x of tracks)
    for (const d of [-0.5, 0.5]) {
      head((u, t) => [x + d + u, 0.01, mix(-30.438, 104, t)], 23);
    }
  for (const d of [-0.5, 0.5]) {
    head((u, t) => {
      const w = radius + d + u;
      const a = 1.197 * t;
      return [tracks[0] - radius + w * cos(a), 0.018, bend - w * sin(a)];
    }, 49);
  }
}

// A porous skin of rain over large concrete slabs and the asphalt
// junction. Rays intersect the actual road at y=0. The near street
// runs across the painting, the avenue continues under the canopy.
function apron(x: number, z: number) {
  return max(x + 15.458, -25.99 - z);
}

function paving(camera: Camera) {
  const rand = camera.rnd;
  for (let j = 0; j < 69117; j++) {
    const u = rand() * 1518 - 37,
      v = 453 + rand() * 484;
    const [x, , z] = onGround(u, v);
    const lane = apron(x, z);
    if (lane <= 0 || z > 99.71) continue;
    const wet =
      0.395 +
      0.232 * cos(x * 3.67 + z * 2.731) +
      0.152 * cos(5.117 * z - x * 3.2) +
      0.113 * sin(x * 11.37 + z * 4.29);
    const row = floor(z / 0.482);
    const split = abs((x + 0.4 * (row % 2)) % 0.837) < 0.031 || abs(z % 0.482) < 0.031;
    const night = 0.831 + 0.196 * cos(x * 8.95 - z * 9.711);
    const stripe = z < -25.91 && z > -29.498 && (x + 32.17) % 1.081 < 0.512;
    const platform = z > -0.31 && (x < -10.621 || abs(x + 5.52) < 2.57 || (x > 2.986 && x < 8.05));
    if (platform) continue;
    const tone =
      (stripe ? 0.279 : split ? 0.433 : 0.163) * (0.441 + wet) * night * (0.23 + 0.77 * ease(0, 2.06, lane));
    camera.sample(
      u,
      v,
      floorDepth(v),
      tone,
      Kind.Face,
      0.701 + 0.32 * rand(),
      rand() < 0.623 ? "-" : undefined,
    );
  }
  for (let j = 0; j < 108; j++) {
    const x = -15.266 + rand() * 33.75;
    const z = -25.886 + rand() * 72.87;
    const d = 0.161 + 0.653 * rand();
    camera.line([x, 0, z], [x + d, 0, z], 0.234, 0.024, Kind.Face, 0.738, "-");
  }
  // The bevel on each edge of the crossing catches a few stray glints.
  for (let j = 0; j < 14; j++) {
    const x = -24.6 + j * 1.081;
    for (const z of [-26.01, -29.47]) {
      camera.line([x, 0, z], [x + 0.511, 0, z], 0.228, 0.009, Kind.Face, 0.71, "-");
    }
  }
}

function reflections(camera: Camera) {
  const rand = camera.rnd;
  // Project a virtual source below the road. Short crests break each
  // reflected streak into skimming horizontal marks of varying length.
  const pool = (src: V, ink: number, width: number, n: number) => {
    const [x, h, z] = src;
    const [centre, foot, q] = project([x, 0, z]);
    const [, peak] = project([x, -h, z]);
    const spread = width * q * lens;
    for (let i = 0; i < n; i++) {
      const u = rand() ** 1.24;
      const span = (0.34 + 0.846 * u) * spread;
      const py = mix(foot, peak, 0.056 + 1.84 * u);
      const dx = (rand() + rand() - 1) * span;
      const px = centre + dx + min(11, spread * 0.136) * sin(py * 0.197 + x * 1.33);
      if (py > 937 || py < 445 || px < -83 || px > 1512) continue;
      const [rx, , rz] = onGround(px, py);
      const lane = apron(rx, rz);
      if (lane < 0.038 || (rz > 0.03 && abs(rx + 5.564) < 2.542)) continue;
      const length = (2 + min(35, span * 0.812) * rand() ** 1.91) * min(1.43, (py - 368) * 0.0034);
      const strength =
        ink * (0.631 + 0.547 * rand()) * (1 - (abs(dx) * 0.783) / span) * (0.606 + 0.388 * sin(u * 3.94));
      const patina = 0.674 + 0.253 * cos(px * 0.054 + py * 0.178) + 0.197 * sin(0.378 * py - 0.147 * px);
      const bright = strength * patina * (0.12 + 1.113 * ease(0, 0.995, lane));
      const marks = max(1, floor(length * (0.307 + 0.232 * rand())));
      for (let d = 0; d < marks; d++) {
        const sx = px + (rand() - 0.5) * length;
        const sy = py + (rand() - 0.5) * min(2.94, length * 0.39);
        camera.sample(
          sx,
          sy,
          floorDepth(sy),
          bright * (0.657 + 0.718 * rand()),
          Kind.Water,
          0.729 + 0.344 * rand(),
          d % 4 ? "-" : undefined,
        );
      }
    }
  };
  for (const s of [-1, 1]) {
    pool([axis + s * 0.834, 1.623, nose], 1.273, 0.858, 344);
    pool([axis + s * 0.83, 4.474, nose], 0.738, 1.47, 176);
    for (const x of [6.14, 12.56]) {
      for (const z of [0, 8.33, 16.67, 25]) {
        pool([s * x, 6.508, z], 0.739, 1.682, 146);
      }
    }
  }
  for (let j = 0; j < 13; j++) {
    pool([axis - 1.189, 3.126, nose + 1.7 + j * 1.85], 0.683, 0.885, 97);
  }
  for (const x of [-13.556, 3.321]) pool([x, 7.931, -11.12], 0.876, 1.723, 586);
  pool([-15.18, 3.384, -22.43], 0.929, 0.926, 347);
  pool([-13.56, 7.891, -22.43], 0.919, 0.937, 466);
  // Tail-lights and windows across the side street are out of frame.
  // Only their light reaches the near kerb.
  for (const [x, z, h, w, a] of [
    [-21.37, -23.58, 2.16, 0.83, 0.742],
    [-19.78, -24.17, 2.834, 0.617, 0.453],
    [-17.232, -23.53, 2.038, 0.947, 0.757],
    [-15.839, -24.27, 1.361, 0.788, 0.573],
    [-13.42, -20.47, 4.04, 1.385, 0.633],
    [-9.056, -19.524, 4.21, 0.962, 0.782],
  ]) {
    pool([x, h, z], a, w, 694);
  }
  // Silver glints run parallel to a ripple for a few centimetres.
  for (const [x, z, height, span] of [
    [-13.55, -22.43, 7.89, 1.322],
    [-17.232, -23.53, 2.311, 1.25],
    [-21.37, -23.58, 2.16, 1.021],
    [-13.56, -11.12, 6.12, 1.13],
    [axis + 0.834, nose, 1.34, 0.73],
  ]) {
    const [u, b, q] = project([x, 0, z]),
      peak = project([x, -height, z])[1];
    for (let i = 0; i < 226; i++) {
      const t = rand();
      const py = mix(b, peak, 0.01 + t * 2);
      const px = u + span * lens * q * (0.186 + 0.739 * t) * (rand() + rand() - 1) + 4.82 * sin(py * 0.173);
      if (py > 935 || py < 448) continue;
      const [rx, , rz] = onGround(px, py);
      if (apron(rx, rz) < 0.416) continue;
      const width = 3 + 18 * rand() ** 1.59;
      for (let j = 0; j < width * 0.888; j++) {
        const sx = px + (rand() - 0.5) * width,
          sy = py + 0.767 * rand();
        camera.sample(
          sx,
          sy,
          floorDepth(sy),
          0.471 + 0.623 * rand(),
          Kind.Water,
          0.729 + 0.22 * rand(),
          j % 5 === 1 ? undefined : "-",
        );
      }
    }
  }
  for (let j = 0; j < 27; j++) {
    const x = -20.8 + rand() * 15.865,
      z = -23.168 + rand() * 7.836;
    pool([x, 2.637 + rand() * 3.718, z], 0.373 + rand() * 0.183, 0.346 + rand() * 0.451, 97);
  }
}

export function crossing(camera: Camera) {
  rails(camera);
  paving(camera);
  reflections(camera);
}
