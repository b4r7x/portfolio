import type { Lens } from "./camera";
import type { SceneFrame, SceneProjection } from "./frame";
import { Scene, foundations, focal, type Pin } from "./geometry/coordinates";

const { sin, cos } = Math;

// Light positions are measured in the plane of the printed image.
// Only the beacon turns with the foreground.
type Light = [x: number, y: number, depth: number, radius: number];

function light(id: Scene, { tall, chapter }: Lens): Light | null {
  switch (id) {
    case Scene.Lake:
      return [710 + (tall ? 31 : 0), 209, -799, 136 * 0.753];
    case Scene.Beacon: {
      const [x, y, z, span] = foundations[id];
      return [x, y, z, span * 0.296];
    }
    case Scene.Peaks:
    case Scene.Form: {
      const work = id === Scene.Peaks;
      const x = (work ? 793 : 735) - (tall ? 19 * chapter : 0);
      const y = (work ? 167 : 161) + (tall ? 33 + 38 * chapter : 0);
      return [x, y, -1898, (work ? 133 : 142) / (1 + 1898 / focal)];
    }
    case Scene.Wave:
      return [1016, 166 + (tall ? (29 + chapter * 16) / (1 + 1227 / focal) : 0), -1227, 52 * 1.449];
    case Scene.Tracks:
    case Scene.Return:
      return [731, 166, -1131, 64];
    default:
      return null;
  }
}

// Match worldAt() and view() in the point and depth shaders. A distant
// light turns with the sky before the camera rotation and dolly.
function moon(id: Scene, lens: Lens): SceneProjection["moon"] {
  const source = light(id, lens);
  if (!source) return null;
  const [u, v, depth, radius] = source;
  const { cx, cy, mag, yaw, tilt, zoom } = lens;
  const q = 1 - depth / focal;
  const angle = id === Scene.Beacon ? 0 : -0.69 * tilt;
  const x = (u - 1000) * q;
  const y = (v - 450) * q;
  const y1 = y * cos(angle) - depth * sin(angle);
  const z1 = depth * cos(angle) + y * sin(angle);
  const pan = yaw * (id === Scene.Beacon ? 1 : 0.163);
  const xx = x * cos(pan) - z1 * sin(pan);
  const z = z1 * cos(pan) + x * sin(pan);
  const yy = y1 * cos(tilt) - z * sin(tilt);
  const zz = z * cos(tilt) + y1 * sin(tilt) + zoom;
  const scale = mag * focal / (focal - zz);
  return [cx - xx * scale, cy + yy * scale, radius * q * scale];
}

const quantize = (value: number) => Math.round(value * 4) / 4;

function wheel([x0, y0, z0, span]: Pin, { cx, cy, mag, yaw, tilt, zoom }: Lens) {
  const x = (x0 - 1000) * cos(yaw) - z0 * sin(yaw);
  const depth = z0 * cos(yaw) + (x0 - 1000) * sin(yaw);
  const y = (y0 - 450) * cos(tilt) - depth * sin(tilt);
  const z = depth * cos(tilt) + (y0 - 450) * sin(tilt) + zoom;
  const scale = mag * focal / (focal - z);
  const diameter = quantize(span * scale * 1.153);
  return { x: quantize(cx - x * scale), y: quantize(cy + y * scale), w: diameter, h: diameter };
}

export function project(
  frame: Pick<SceneFrame, "detail" | "part" | "loading" | "scene">,
  id: Scene,
  lens: Lens,
  pin: Pin,
): SceneProjection {
  const exhibit = frame.detail && frame.part === 1;
  return {
    moon: frame.loading && frame.scene !== "index" ? moon(id, lens) : null,
    rim: exhibit && id === Scene.Wave ? wheel(pin, lens) : null,
    film: exhibit && id === Scene.Beacon,
  };
}
