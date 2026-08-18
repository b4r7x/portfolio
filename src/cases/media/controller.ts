import type { PortfolioProject } from "../../shared/projects";
import { renderTrace } from "./svg-trace";
import { assetTitle, buildVideoStage } from "./video";

/* Where the trace token rests while motion is reduced, in the map's own user
   units along the flow path. Not 0: svg-trace.ts lays the flow from the first
   stop's centre ("M120 170"), so the origin is stop 01's ring — parking there
   stands the token's 64-unit plate on the ring and blanks the index printed
   inside it, which is the ONE frame a reduced-motion reader ever sees
   (measured 2026-08-17 at 1440x900: the "01" was gone). Half a node pitch
   along the first leg clears both 27-unit rings by 17 units and still reads as
   a brief that has not left the request yet. */
const PARKED_TOKEN = 76;

export type CaseMediaHandle = {
  render(project: PortfolioProject): void;
  start(): void;
  release(): void;
  pause(): void;
  setActiveStep(index: number): void;
  setReduced(value: boolean): void;
  dispose(): void;
};

type CaseMediaOptions = {
  readonly stage: HTMLElement;
  readonly title: HTMLElement;
  readonly caption: HTMLElement;
  readonly reducedMotion: MediaQueryList;
};

export function createCaseMedia(options: CaseMediaOptions): CaseMediaHandle {
  let video: HTMLVideoElement | null = null;
  let warmup: (() => void) | null = null;
  let mapFrame = 0;
  let mapFlow: SVGPathElement | null = null;
  let mapToken: SVGGElement | null = null;
  let startFrame = 0;
  let userPaused = false;
  let videoListeners: Array<readonly [string, EventListener]> = [];
  let toggleButton: HTMLButtonElement | null = null;
  let toggleListener: EventListener | null = null;
  let reduced = options.reducedMotion.matches;
  let disposed = false;
  let mediaGeneration = 0;
  const autoplayPending = new WeakSet<HTMLVideoElement>();
  let manualPlayPending = false;

  // 2026-08-06 (entry-window preference flip): a `change` event on the
  // reduced-motion query can be dropped outright when the preference flips while
  // the case entry is still in flight — Chromium delivers it to the query lists
  // registered earlier in startup but not to the two registered last (the case
  // controller's and the scene's), and it never arrives late. A flag fed only by
  // that event therefore latches the wrong mode for the rest of the session,
  // which here means a token animating forever against a stated preference for
  // reduced motion. `matches` stays correct on the same starved list and costs a
  // cached property read, so frames this module schedules for itself reconcile
  // the flag before deciding. An explicit `setReduced` still wins outright: the
  // caller-supplied value is the signal, and reconciliation only fills the gap
  // where no signal arrived.
  // The scene holds no equivalent cache — src/scene/experience.ts reads `matches`
  // per frame — so only its one-shot edge work (intro disposal, pointer reset in
  // src/scene/experience/events.ts) shares the exposure, and its render loop is
  // on-demand and can be idle exactly when a recheck would be due, leaving no
  // comparably cheap tick there to hang a self-heal on.
  const syncReduced = (): boolean => {
    reduced = options.reducedMotion.matches;
    return reduced;
  };

  const stopMap = (): void => {
    cancelAnimationFrame(mapFrame);
    mapFrame = 0;
  };
  const startMap = (): void => {
    stopMap();
    const flow = mapFlow;
    const token = mapToken;
    if (flow === null || token === null) return;
    const length = flow.getTotalLength();
    const place = (fraction: number): void => {
      const point = flow.getPointAtLength(fraction * length);
      token.setAttribute("transform", `translate(${point.x} ${point.y})`);
    };
    if (reduced) {
      place(PARKED_TOKEN / length);
      return;
    }
    let start: number | null = null;
    const tick = (now: number): void => {
      if (syncReduced()) {
        place(PARKED_TOKEN / length);
        mapFrame = 0;
        return;
      }
      start ??= now;
      place(((now - start) % 7_600) / 7_600);
      mapFrame = requestAnimationFrame(tick);
    };
    mapFrame = requestAnimationFrame(tick);
  };

  const release = (): void => {
    mediaGeneration += 1;
    stopMap();
    cancelAnimationFrame(startFrame);
    mapFrame = 0;
    startFrame = 0;
    userPaused = false;
    manualPlayPending = false;
    mapFlow = null;
    mapToken = null;
    warmup = null;
    if (video !== null) {
      for (const [type, listener] of videoListeners) video.removeEventListener(type, listener);
      video.pause();
      video.querySelectorAll("source").forEach((source) => source.removeAttribute("src"));
      video.load();
    }
    if (toggleButton !== null && toggleListener !== null) {
      toggleButton.removeEventListener("click", toggleListener);
    }
    videoListeners = [];
    toggleButton = null;
    toggleListener = null;
    video = null;
    options.stage.replaceChildren();
  };

  return {
    render(project): void {
      release();
      const media = project.media;
      options.title.textContent = media.kind === "video" ? assetTitle(media.sources[0].src)
        : media.kind === "mark" || media.kind === "chart" ? assetTitle(media.src)
        : `~/${project.slug}/system.map / live`;
      options.caption.replaceChildren(document.createTextNode(media.caption));
      options.caption.dataset.mediaKind = media.kind;
      if (media.kind === "video") {
        const stage = buildVideoStage({ ...project, media }, {
          mediaGeneration,
          disposed: () => disposed,
          getVideo: () => video,
          setUserPaused: (value) => { userPaused = value; },
          isManualPlayPending: () => manualPlayPending,
          setManualPlayPending: (value) => { manualPlayPending = value; },
        });
        options.stage.replaceChildren(stage.frame);
        options.caption.append(stage.timecode);
        video = stage.video;
        warmup = stage.warmup;
        videoListeners = stage.videoListeners;
        toggleButton = stage.toggle;
        toggleListener = stage.toggleListener;
        return;
      }
      if (media.kind === "mark" || media.kind === "chart") {
        const frame = document.createElement("div");
        frame.className = media.kind === "chart" ? "case-view__chart-frame" : "case-view__mark-frame";
        const wrap = document.createElement("div");
        wrap.className = "case-view__mark-wrap";
        const image = document.createElement("img");
        image.className = media.kind === "chart" ? "case-view__chart" : "case-view__mark";
        image.alt = media.alt;
        wrap.append(image);
        frame.append(wrap);
        options.stage.replaceChildren(frame);
        warmup = () => { image.src = media.src; };
        return;
      }
      const trace = renderTrace(project, media.map);
      mapFlow = trace.flow;
      mapToken = trace.token;
      options.stage.replaceChildren(trace.svg);
      warmup = startMap;
    },
    start(): void {
      cancelAnimationFrame(startFrame);
      startFrame = requestAnimationFrame(() => {
        startFrame = 0;
        warmup?.();
        warmup = null;
        const element = video;
        const generation = mediaGeneration;
        if (
          !syncReduced()
          && !userPaused
          && element !== null
          && !autoplayPending.has(element)
        ) {
          autoplayPending.add(element);
          void element.play()
            .catch(() => {
              if (disposed || generation !== mediaGeneration || video !== element) return;
              element.pause();
            })
            .finally(() => { autoplayPending.delete(element); });
        }
      });
    },
    release,
    pause(): void { video?.pause(); },
    setActiveStep(index): void {
      options.stage.querySelectorAll<HTMLElement>("[data-trace-step]").forEach((node) => node.classList.toggle("is-active", Number(node.dataset.traceStep) === index));
      options.stage.style.setProperty("--active-step", String(index));
    },
    setReduced(value): void {
      reduced = value;
      if (value) video?.pause();
      if (mapFlow !== null) startMap();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      release();
    },
  };
}
