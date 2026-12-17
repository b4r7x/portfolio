import { Lifetime } from "../../shared/lifetime";
import { type Draw, studio } from "./pipeline";
import { preparePrograms } from "./programs";
import { loadAtlas, Resources } from "./resources";

type Surface = {
  readonly dry: CanvasRenderingContext2D | null;
  readonly revision: number;
  pending?(): boolean;
  draw: Draw;
  dispose(): void;
};

function nextFrame(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const frame = requestAnimationFrame(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    });
    function cancel() {
      cancelAnimationFrame(frame);
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}

// Font loading belongs to the page and can outlive an abandoned scene.
function waitForFonts(fonts: Promise<unknown>, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const cancel = () => reject(signal.reason);
    signal.addEventListener("abort", cancel, { once: true });
    void fonts.then(() => resolve(), reject).finally(() => signal.removeEventListener("abort", cancel));
  });
}

export async function prepareStage(
  canvas: HTMLCanvasElement,
  fonts: Promise<unknown>,
  reduced: boolean,
  owner: AbortSignal,
  onFirstFrame?: () => void,
): Promise<Surface> {
  await nextFrame(owner);
  owner.throwIfAborted();
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: true, stencil: false });
  if (!gl) {
    const dry = canvas.getContext("2d");
    if (!dry) throw new Error("Canvas rendering unavailable");
    return { dry, revision: 0, draw() {}, dispose() {} };
  }

  const lifetime = new Lifetime();
  const events = new AbortController();
  const { signal } = events;
  let resources = new Resources(gl);
  let revision = 0;
  let lens: Draw | undefined;
  let fence: WebGLSync | null = null;

  const releaseFence = () => {
    if (fence) gl.deleteSync(fence);
    fence = null;
  };

  function invalidate() {
    releaseFence();
    lens = undefined;
    resources.dispose();
  }

  const dispose = () => lifetime.dispose();
  lifetime.defer(invalidate);
  lifetime.defer(() => events.abort(owner.reason));
  try {
    owner.addEventListener("abort", dispose, { once: true, signal });
    canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      invalidate();
    }, { signal });
    canvas.addEventListener("webglcontextrestored", () => {
      invalidate();
      resources = new Resources(gl);
      revision++;
    }, { signal });

    // A restore can race both the shader batch and the scenery worker.
    // Never hand the replacement context programs from the old generation.
    const initial = resources;
    const [atlas, programs] = await Promise.all([
      loadAtlas(signal),
      preparePrograms(initial, reduced, () => nextFrame(signal)),
      waitForFonts(fonts, signal),
    ]);
    await nextFrame(signal);
    signal.throwIfAborted();
    if (gl.isContextLost()) invalidate();
    else if (programs && !initial.signal.aborted) {
      try {
        lens = studio(initial, atlas, reduced, programs);
      } catch (error) {
        if (!gl.isContextLost()) throw error;
        invalidate();
      }
    }

    // A cold driver can still be building its first draw after every program
    // has linked. Poll once per visible frame before queuing any more work.
    const pending = () => {
      if (!fence) return false;
      if (gl.isContextLost()) {
        invalidate();
        return false;
      }
      const state = gl.clientWaitSync(fence, 0, 0);
      if (state === gl.TIMEOUT_EXPIRED) return true;
      releaseFence();
      if (gl.isContextLost()) {
        invalidate();
        return false;
      }
      if (state === gl.WAIT_FAILED) throw new Error("WebGL first frame failed");
      onFirstFrame?.();
      onFirstFrame = undefined;
      return false;
    };

    const draw: Draw = (worlds, cut, uniforms, currentSites) => {
      if (resources.signal.aborted || fence) return;
      if (gl.isContextLost()) return invalidate();
      try {
        // Recreate all caches on the first frame after a restore, using the
        // retained atlas and scenery without starting another worker.
        lens ??= studio(resources, atlas, reduced);
        lens(worlds, cut, uniforms, currentSites);
        if (onFirstFrame) {
          fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          if (fence) gl.flush();
          else if (!gl.isContextLost()) {
            onFirstFrame();
            onFirstFrame = undefined;
          }
        }
      } catch (error) {
        if (gl.isContextLost()) return invalidate();
        lifetime.rollback();
        throw error;
      }
    };

    return { draw, pending, dry: null, get revision() { return revision; }, dispose };
  } catch (error) {
    lifetime.rollback();
    throw error;
  }
}
