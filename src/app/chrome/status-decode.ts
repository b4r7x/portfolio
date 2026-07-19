import { createDecode } from "../../shared/text-motion";

export type StatusDecodeHandle = { update(progress: number): boolean; dispose(): void };

const STATUS_RESOLVED = "patch applied cleanly";

export function createStatusDecode(
  element: HTMLElement,
  reducedMotion: MediaQueryList,
): StatusDecodeHandle {
  const resting = element.textContent ?? "";
  const decode = createDecode(element, reducedMotion);
  let applied = false;
  let disposed = false;

  return {
    update(progress: number): boolean {
      if (disposed) return applied;
      if (!applied && progress > 0.82) {
        applied = true;
        decode.decodeTo(STATUS_RESOLVED);
      } else if (applied && progress < 0.62) {
        applied = false;
        decode.decodeTo(resting);
      }
      return applied;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      decode.stop();
      element.textContent = resting;
    },
  };
}
