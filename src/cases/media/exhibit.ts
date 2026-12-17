import { constructWithRollback } from "../../shared/lifetime";
import type { PortfolioProject } from "../../shared/projects";
import { skills } from "./diagram";
import { createFilm } from "./film";
import { createSurvey } from "./survey";

type Clip = Extract<PortfolioProject["media"], { kind: "video" }>;
type Exhibit = {
  host: HTMLElement;
  diagram?: ReturnType<typeof skills>;
  syncPlayback?: () => void;
  destroy(): void;
};

function recording(
  root: HTMLElement, media: Clip, film: ReturnType<typeof createFilm>, signal: AbortSignal,
  isObscured: () => boolean,
) {
  root.classList.add("ex-recording");
  const frame = document.createElement("div");
  const video = document.createElement("video");
  video.defaultMuted = video.muted = video.loop = video.playsInline = true;
  video.preload = "metadata";
  video.poster = media.poster;
  video.setAttribute("aria-label", media.alt);
  for (const { src, type } of media.sources) {
    const source = document.createElement("source");
    source.src = src;
    source.type = type;
    video.append(source);
  }
  const image = new Image();
  image.src = media.still.src;
  image.alt = media.still.alt;
  const strip = document.createElement("div");
  strip.className = "ex-transport";
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let paused = motion.matches;
  let visible = false;

  function button(name: string, press: () => void) {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = name;
    element.addEventListener("click", press, { signal });
    return element;
  }

  function syncPlayback() {
    if (signal.aborted) return;
    if (paused || video.hidden || !visible || isObscured()) video.pause();
    else void video.play().catch(sync);
  }

  const demo = button("Demo", () => select(true));
  const finding = button("Finding", () => select(false));
  const toggle = button("Play", () => {
    paused = !video.paused;
    syncPlayback();
  });
  const scrub = document.createElement("input");
  scrub.type = "range";
  scrub.min = "0";
  scrub.max = "1";
  scrub.value = "0";
  scrub.step = "0.05";
  scrub.setAttribute("aria-label", media.alt);
  scrub.addEventListener("input", () => { video.currentTime = scrub.valueAsNumber; }, { signal });
  const clock = document.createElement("time");
  const nativeFull = (video as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen;
  const expand = button("", () => {
    if (document.fullscreenElement === root) void document.exitFullscreen().catch(() => {});
    else if (document.fullscreenEnabled) void root.requestFullscreen().catch(() => {});
    else nativeFull?.call(video);
  });
  expand.className = "ex-expand";
  expand.setAttribute("aria-label", "Fullscreen");

  function sync() {
    if (signal.aborted) return;
    toggle.textContent = video.paused ? "Play" : "Pause";
    if (!Number.isFinite(video.duration) || !video.duration) return;
    scrub.max = String(video.duration);
    scrub.value = String(video.currentTime);
    scrub.style.setProperty("--played", (100 * video.currentTime / video.duration) + "%");
    const seconds = Math.floor(video.currentTime);
    clock.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }

  function select(show: boolean) {
    demo.setAttribute("aria-pressed", String(show));
    finding.setAttribute("aria-pressed", String(!show));
    image.hidden = show;
    video.hidden = scrub.hidden = clock.hidden = toggle.hidden = !show;
    expand.hidden = !document.fullscreenEnabled && (!nativeFull || !show);
    syncPlayback();
  }

  const observer = new IntersectionObserver(records => {
    visible = records[records.length - 1].isIntersecting;
    syncPlayback();
  });
  signal.addEventListener("abort", () => {
    observer.disconnect();
    video.pause();
    video.replaceChildren();
    video.load();
  }, { once: true });
  for (const type of ["loadedmetadata", "play", "pause", "timeupdate"]) {
    video.addEventListener(type, sync, { signal });
  }
  motion.addEventListener("change", () => {
    if (motion.matches) {
      paused = true;
      syncPlayback();
    }
  }, { signal });
  frame.append(video, image);
  strip.append(demo, finding, scrub, clock, toggle, expand);
  root.append(frame, strip);
  strip.insertBefore(film.record(root, frame, video, image, signal), expand);
  select(true);
  observer.observe(root);
  return syncPlayback;
}

export function createMedia() {
  const survey = createSurvey();
  const film = createFilm();
  let active: Exhibit | undefined;
  let obscured = false;
  let rect: DOMRect | null = null;
  let viewportWidth = 0;
  let viewportHeight = 0;

  function createExhibit(host: HTMLElement, project: PortfolioProject, onPick: (index: number) => void) {
    active?.destroy();
    return constructWithRollback(scope => {
      const events = new AbortController();
      const { signal } = events;
      const root = document.createElement("div");
      function destroy() {
        if (signal.aborted) return;
        active = undefined;
        rect = null;
        events.abort();
        root.remove();
      }
      scope.defer(destroy);
      root.className = "ex-media";
      root.setAttribute("role", "group");
      root.setAttribute("aria-label", project.media.alt);
      host.replaceChildren(root);
      const syncPlayback = project.media.kind === "video"
        ? recording(root, project.media, film, signal, () => obscured)
        : undefined;
      const diagram = project.media.kind === "map" && project.registry
        ? skills(root, project.registry.entries, onPick, survey, signal)
        : undefined;
      active = { host, diagram, syncPlayback, destroy };
      return {
        setActive(index: number) { diagram?.setActive(index); },
        destroy,
      };
    });
  }

  function exhibitRect() {
    if (!active?.host.isConnected) return null;
    if (!rect || window.innerWidth !== viewportWidth || window.innerHeight !== viewportHeight) {
      viewportWidth = window.innerWidth;
      viewportHeight = window.innerHeight;
      rect = active.host.getBoundingClientRect();
    }
    return rect;
  }

  return {
    createExhibit,
    exhibitRect,
    // Index hides the reader without changing its intersection rectangle.
    // Recheck the current pause preference when it uncovers the video.
    setObscured(value: boolean) {
      if (value === obscured) return;
      obscured = value;
      active?.syncPlayback?.();
    },
    currentSites: survey.currentSites,
    approachMap(dt: number, open: boolean, reduced: boolean) {
      active?.diagram?.refresh();
      survey.approachMap(dt, open, reduced);
    },
    lens: film.lens,
    printFilm: film.printFilm,
    dispose() { active?.destroy(); },
  };
}
