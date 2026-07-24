import type { PortfolioProject } from "../../shared/projects";

export type VideoStage = {
  readonly frame: HTMLDivElement;
  readonly video: HTMLVideoElement;
  readonly toggle: HTMLButtonElement;
  readonly toggleListener: EventListener;
  readonly timecode: HTMLSpanElement;
  readonly warmup: () => void;
  readonly videoListeners: Array<readonly [string, EventListener]>;
};

export function assetTitle(source: string): string {
  const base = import.meta.env.BASE_URL;
  return `~/${source.startsWith(base) ? source.slice(base.length) : source}`;
}

type VideoStageContext = {
  readonly mediaGeneration: number;
  readonly disposed: () => boolean;
  readonly getVideo: () => HTMLVideoElement | null;
  readonly setUserPaused: (value: boolean) => void;
  readonly isManualPlayPending: () => boolean;
  readonly setManualPlayPending: (value: boolean) => void;
};

export function buildVideoStage(
  project: PortfolioProject & { media: { kind: "video" } },
  context: VideoStageContext,
): VideoStage {
  const frame = document.createElement("div");
  frame.className = "case-view__video-frame";
  frame.dataset.mediaDevelop = "";
  const element = document.createElement("video");
  element.className = "case-view__video";
  element.defaultMuted = true;
  element.muted = true;
  element.loop = true;
  element.playsInline = true;
  element.preload = "none";
  element.setAttribute("aria-label", project.media.alt);
  for (const sourceData of project.media.sources) {
    const source = document.createElement("source");
    source.src = sourceData.src;
    source.type = sourceData.type;
    element.append(source);
  }
  const toggle = document.createElement("button");
  toggle.className = "case-view__media-toggle";
  toggle.type = "button";
  const videoListeners: Array<readonly [string, EventListener]> = [];
  const updateToggle = (): void => {
    toggle.textContent = element.paused ? "Play demo" : "Pause demo";
    toggle.setAttribute("aria-pressed", String(!element.paused));
  };
  const toggleListener: EventListener = () => {
    context.setUserPaused(!element.paused);
    if (element.paused) {
      if (context.isManualPlayPending()) return;
      context.setManualPlayPending(true);
      const generation = context.mediaGeneration;
      void element.play()
        .catch(() => {
          if (context.disposed() || generation !== context.mediaGeneration || context.getVideo() !== element) return;
          context.setUserPaused(true);
          element.pause();
          updateToggle();
        })
        .finally(() => {
          if (generation === context.mediaGeneration && context.getVideo() === element) {
            context.setManualPlayPending(false);
          }
        });
    } else {
      element.pause();
    }
  };
  toggle.addEventListener("click", toggleListener);
  for (const type of ["play", "pause"] as const) {
    element.addEventListener(type, updateToggle);
    videoListeners.push([type, updateToggle]);
  }
  updateToggle();
  frame.append(element, toggle);

  const timecode = document.createElement("span");
  timecode.className = "case-view__media-timecode";
  timecode.setAttribute("aria-hidden", "true");
  const stamp = (seconds: number): string => {
    const whole = Math.floor(seconds);
    return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
  };
  const renderTimecode = (): void => {
    if (!Number.isFinite(element.duration) || element.duration <= 0) return;
    const running = `t=${stamp(element.currentTime)} / ${stamp(element.duration)}`;
    timecode.textContent = element.paused ? `${running} · paused` : running;
  };
  for (const type of ["loadedmetadata", "timeupdate", "play", "pause"] as const) {
    element.addEventListener(type, renderTimecode);
    videoListeners.push([type, renderTimecode]);
  }

  return {
    frame,
    video: element,
    toggle,
    toggleListener,
    timecode,
    warmup: () => {
      element.poster = project.media.poster;
      element.preload = "metadata";
    },
    videoListeners,
  };
}
