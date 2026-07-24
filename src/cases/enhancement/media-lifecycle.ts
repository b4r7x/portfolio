import type { CaseEnhancementTargets } from "./contract";
import { attach as attachMediaDevelop, type MediaDevelopHandle } from "./media-develop";

type MediaLifecycle = {
  mount(): void;
  release(): void;
};

export function createMediaLifecycle(
  targets: CaseEnhancementTargets,
  getReduced: () => boolean,
): MediaLifecycle {
  let media: MediaDevelopHandle | null = null;
  let mediaObserver: IntersectionObserver | null = null;
  let mediaLens: HTMLSpanElement | null = null;
  const mediaListeners: Array<readonly [HTMLElement, string, EventListener]> = [];

  const release = (): void => {
    mediaObserver?.disconnect();
    mediaObserver = null;
    for (const [node, event, listener] of mediaListeners) node.removeEventListener(event, listener);
    mediaListeners.length = 0;
    media?.destroy();
    media = null;
    mediaLens?.remove();
    mediaLens = null;
  };

  const mount = (): void => {
    release();
    // The lens develop is a fine-pointer, motion-enabled affordance; reduced
    // motion and coarse pointers keep the native media with no WebGL pipeline.
    if (getReduced() || !targets.finePointer.matches) return;
    const frame = targets.mediaRoot.querySelector<HTMLElement>("[data-media-develop]");
    const source = frame?.querySelector("video, img");
    if (frame === null || !(source instanceof HTMLVideoElement || source instanceof HTMLImageElement)) return;

    let handle: MediaDevelopHandle;
    try {
      handle = attachMediaDevelop(frame, source, { theme: "black", reducedMotion: false });
    } catch {
      return;
    }
    media = handle;

    try {
      const observer = new IntersectionObserver((entries) => {
        // A delivery queued before a fast close/reopen must not develop the
        // next case: only the still-current observer/handle pair may fire.
        if (observer !== mediaObserver || media !== handle) return;
        if (!entries.some((entry) => entry.isIntersecting)) return;
        const wasPaused = source instanceof HTMLVideoElement && source.paused;
        handle.develop();
        if (wasPaused) source.pause();
        observer.disconnect();
        mediaObserver = null;
      }, { threshold: 0.55 });
      observer.observe(frame);
      mediaObserver = observer;

      const move: EventListener = (event) => {
        if (!(event instanceof PointerEvent) || event.pointerType === "touch") return;
        const bounds = frame.getBoundingClientRect();
        handle.setLens(event.clientX - bounds.left, event.clientY - bounds.top);
      };
      const leave: EventListener = () => handle.clearLens();
      frame.addEventListener("pointermove", move);
      frame.addEventListener("pointerleave", leave);
      mediaListeners.push([frame, "pointermove", move], [frame, "pointerleave", leave]);

      const lens = document.createElement("span");
      lens.className = "case-view__media-lens";
      lens.setAttribute("aria-hidden", "true");
      lens.textContent = "/ lens";
      mediaLens = lens;
      targets.mediaCaption.append(lens);
    } catch {
      release();
    }
  };

  return { mount, release };
}
