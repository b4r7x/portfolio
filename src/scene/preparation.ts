import type { Stage } from "./geometry/world";

type Progress = (ratio: number) => void;

async function engrave(progress: Progress, signal: AbortSignal): Promise<Stage | null> {
  let worker: Worker;
  try {
    worker = new Worker(new URL("./scenery.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return null;
  }

  return new Promise((resolve, reject) => {
    function release() {
      signal.removeEventListener("abort", cancel);
      worker.onmessage = null;
      worker.onmessageerror = null;
      worker.onerror = null;
      worker.terminate();
    }
    function cancel() {
      release();
      resolve(null);
    }

    worker.onmessage = ({ data }: MessageEvent<number | Stage | null>) => {
      if (typeof data !== "number") {
        release();
        resolve(data);
        return;
      }
      try {
        progress(data);
      } catch (error) {
        release();
        reject(error);
      }
    };
    worker.onerror = (event) => {
      event.preventDefault();
      cancel();
    };
    worker.onmessageerror = cancel;
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export async function panorama(progress: Progress, signal: AbortSignal): Promise<Stage> {
  signal.throwIfAborted();
  const stage = await engrave(progress, signal);
  signal.throwIfAborted();
  if (stage) return stage;

  // Only a failed worker needs these generators on the main thread.
  // Dynamic imports cannot be interrupted. Release the caller on abort
  // even when a chunk has stalled, and let landscape check the signal
  // before making any allocations if the chunk eventually arrives.
  return new Promise((resolve, reject) => {
    const cancel = () => reject(signal.reason);
    signal.addEventListener("abort", cancel, { once: true });
    void import("./geometry/landscape")
      .then(({ landscape }) => landscape(progress, signal))
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", cancel));
  });
}
