import { Lifetime } from "../shared/lifetime";
import { createCamera, type Lens } from "./camera";
import { choreography, scree } from "./choreography";
import { interference } from "./effects/interference";
import { polarity } from "./effects/polarity";
import type { SceneFrame, SceneProjection, Vec } from "./frame";
import { focal, Scene } from "./geometry/coordinates";
import { ease, Kind, limit } from "./geometry/field";
import type { Stage } from "./geometry/world";
import { prepareStage } from "./gl/context";
import { panorama } from "./preparation";
import { project } from "./projection";

interface RendererOptions {
  canvas: HTMLCanvasElement;
  fonts: Promise<unknown>;
  progress: (ratio: number) => void;
  reduced: boolean;
  signal: AbortSignal;
  onError?: (error: unknown) => void;
}

export interface Renderer {
  readonly firstFrame: Promise<void>;
  draw(frame: SceneFrame): SceneProjection;
  dispose(): void;
}

type Surface = Awaited<ReturnType<typeof prepareStage>>;
const empty: SceneProjection = { rim: null, moon: null, film: false };
const noFront: Vec = [0, 0, 0, 0];

// Keep a static print available when the browser only supplies Canvas 2D.
// Marks come in groups of eight floats. Sample every other mark and skip
// the mirrored layer that would normally be clipped by the depth pass.
function printFallback(
  context: CanvasRenderingContext2D,
  marks: Float32Array,
  { cx, cy, mag, tall }: Lens,
  id: Scene,
  area: number,
  { width, dark }: SceneFrame,
  dpr: number,
) {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, context.canvas.width, context.canvas.height);
  context.scale(dpr, dpr);
  context.fillStyle = dark ? "#e9e5dc" : "#1c1c1c";
  // Match worldAt in kinetics.ts, here in CSS pixels after projection.
  const west = Math.max(0, cx - 405 * mag);
  const east = Math.max(0, width - cx - 840 * mag);
  const shelter = Math.max(0, width * 0.5 - 385 * mag);
  for (let i = 0; i < marks.length; i += 16) {
    const layer = marks[i + 3];
    if (layer >= 128) continue;
    const scale = mag * focal / (focal - marks[i + 2]);
    const y = cy + scale * (marks[i + 1] - 450);
    if (y < 0 || y > area) continue;
    let x = cx - scale * (marks[i] - 1000);
    if (tall && layer < 32 && layer !== Kind.Disc) {
      const dx = (cx - x) / mag;
      if (id === Scene.Tram) {
        if (layer < 16) x -= shelter * (0.76 * Math.max(-1, Math.min(1, (dx - 42) / 355)) + 0.24 * ease(124, 438, dx));
      } else if (id !== Scene.Forest || layer < 18 || layer === 26) {
        x += east * ease(368, 931, -dx) - west * ease(215, 449, dx);
      }
    }
    if (x < 0 || x > width) continue;
    context.globalAlpha = limit(marks[i + 4]);
    context.fillRect(x, y, 1.47, 1.47);
  }
}

function screen(
  canvas: HTMLCanvasElement,
  sheets: Stage,
  surface: Surface,
  reduced: boolean,
  signal: AbortSignal,
  paper: ReturnType<typeof polarity> | null,
) {
  const shotAt = choreography(reduced);
  const camera = createCamera(reduced, !!surface.dry, signal);
  const resting = reduced ? null : interference();
  let width = 0, height = 0;
  let staticCode = -1;
  let last = "";
  let projection = empty;

  return (frame: SceneFrame): SceneProjection => {
    const { width: w, height: h, dark, detail, part, disc, music, t } = frame;
    if (w <= 0 || h <= 0) return empty;
    paper?.(t);
    const shot = shotAt(frame);
    const { id, menu, cut, passage } = shot;
    const dpr = Math.min(frame.dpr || 1, 2);
    if (w * dpr !== width || h * dpr !== height) {
      width = w * dpr;
      height = h * dpr;
      canvas.width = Math.round(width);
      canvas.height = Math.round(height);
      last = "";
    }

    if (staticCode !== id || menu || detail) staticCode = -1;
    if (reduced && frame.press && !menu && !detail) staticCode = staticCode === id ? -1 : id;
    const code = Math.max(Number(staticCode === id), frame.pressure);
    if (reduced || surface.dry) {
      // A restored context has lost its drawing buffer, even if all the page
      // inputs are identical. Keep film and dial projections on cache hits.
      const key = [
        surface.revision, w, h, dpr, dark, frame.loading, frame.scene, detail, part,
        frame.piece, frame.id, Math.round(frame.page * 9), id, staticCode, frame.pressure,
      ].join();
      if (key === last) return projection;
      last = key;
    }

    const model = sheets.get(id);
    if (!model) throw new Error(`Missing geometry for scene ${id}`);
    const view = camera(frame, shot);
    const { lens, area, low, clock, slide, iris, windowBox } = view;
    projection = project(frame, id, lens, model.pin);
    if (surface.dry) {
      printFallback(surface.dry, model.marks, lens, id, area, frame, dpr);
      return projection;
    }

    const { cx, cy, mag, yaw, tilt, zoom, chapter, tall } = lens;
    const material = scree(frame, reduced);
    const front = paper?.front ?? noFront;
    const size = tall ? 4.363 * w / 390 : 6.047 * Math.min(w / 1440, h / 900) ** 0.602;
    const typeSize = Math.max(3.43, Math.min(8.42, size));
    surface.draw(sheets, cut, {
      ...resting?.(t, id, view.quiet && !front[3], cx, cy, mag),
      phrase: music.phrase,
      bassField: music.bassField,
      score: music.score,
      transients: music.transients,
      stems: music.stems,
      beat: music.beat,
      passage,
      viewport: [w, h, typeSize, dpr],
      shot: [cx, cy, mag, -1],
      eye: [yaw, tilt, zoom, slide],
      dial: [clock, cut.a, cut.b, cut.u],
      motion: [disc.angle, disc.needle, disc.bass, disc.hat],
      seat: [frame.piece, part === 1 || part === 2 ? 0.79 : 0, chapter, 0],
      actor: view.actor,
      material,
      shade: [Number(dark), 0, area, material[0]],
      pen: view.pen,
      shock: view.shock,
      windowBox,
      wind: [code, iris, Number(low), 1],
      uRegister: view.band,
      ink: dark ? [0.954, 0.941, 0.904, 1] : [0.077, 0.077, 0.068, 1],
      paper: dark ? [0.067, 0.067, 0.063, 1] : [0.945, 0.941, 0.922, 1],
      front,
    }, frame.currentSites);
    return projection;
  };
}

export async function prepareRenderer({
  canvas, fonts, progress, reduced, signal, onError,
}: RendererOptions): Promise<Renderer> {
  signal.throwIfAborted();
  const scope = new Lifetime();
  const session = new AbortController();
  const dispose = () => scope.dispose();
  signal.addEventListener("abort", dispose, { once: true });
  scope.defer(() => signal.removeEventListener("abort", dispose));
  scope.defer(() => session.abort(signal.reason));

  try {
    let initial = true;
    let complete!: () => void;
    const firstFrame = new Promise<void>(resolve => {
      complete = () => {
        initial = false;
        resolve();
      };
    });
    scope.defer(complete);

    // Start compilation alongside the geometry worker. Either side can
    // finish first, so a failed sibling must also cancel the pending one.
    const [sheets, surface] = await Promise.all([
      panorama(progress, session.signal),
      prepareStage(canvas, fonts, reduced, session.signal, complete),
    ]);
    session.signal.throwIfAborted();
    scope.defer(() => sheets.clear());
    scope.own(surface);
    const paper = reduced ? null : scope.own(polarity());
    const render = screen(canvas, sheets, surface, reduced, session.signal, paper);
    let projection = empty;

    return {
      firstFrame,
      draw(frame) {
        if (session.signal.aborted) return empty;
        try {
          if (!initial) return render(frame);
          if (surface.pending?.()) return projection;
          projection = render(frame);
          if (surface.dry && projection !== empty) complete();
          return projection;
        } catch (error) {
          // A context can fail to rebuild on the first frame after restore.
          scope.rollback();
          if (!onError) throw error;
          onError(error);
          return empty;
        }
      },
      dispose,
    };
  } catch (error) {
    scope.rollback();
    throw error;
  }
}
