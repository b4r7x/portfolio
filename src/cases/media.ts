import type { PortfolioProject, TraceMedia } from "../shared/projects";

export type CaseMediaHandle = {
  render(project: PortfolioProject): void;
  start(): void;
  release(): void;
  pause(): void;
  setActiveStep(index: number): void;
  setReduced(value: boolean): void;
  dispose(): void;
};
export type CaseMediaOptions = {
  readonly stage: HTMLElement;
  readonly title: HTMLElement;
  readonly caption: HTMLElement;
  readonly reducedMotion: MediaQueryList;
};

function assetTitle(source: string): string {
  const base = import.meta.env.BASE_URL;
  return `~/${source.startsWith(base) ? source.slice(base.length) : source}`;
}

type TraceView = {
  readonly svg: SVGSVGElement;
  readonly flow: SVGPathElement;
  readonly token: SVGGElement;
};

function renderTrace(project: PortfolioProject, map: TraceMedia["map"]): TraceView {
  const create = (name: string, attributes: Record<string, string>, text?: string): SVGElement => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const svg = create("svg", {
    viewBox: "0 0 1000 540",
    class: "case-view__map",
    role: "img",
    preserveAspectRatio: "xMidYMid meet",
    "aria-label": `System map for ${project.name}: plan, brief, build, validate, retry and review.`,
  });
  svg.append(
    create("path", { class: "case-view__map-rail case-view__map-rail--escalate", d: "M728 380 C 728 66 424 66 424 170" }),
    create("path", { class: "case-view__map-rail case-view__map-rail--retry", d: "M728 380 C 700 476 604 476 576 380" }),
    create("path", { class: "case-view__map-flow", d: "M120 170 H500 V380 H804 V170 H880" }),
    create("text", { class: "case-view__map-actor", x: "120", y: "70", "text-anchor": "start" }, map.plannerLabel),
    create("text", { class: "case-view__map-actor", x: "652", y: "452", "text-anchor": "middle" }, map.implementerLabel),
    create("text", { class: "case-view__map-label case-view__map-label--brief", x: "500", y: "288", "text-anchor": "middle" }, map.brief),
    create("text", { class: "case-view__map-label", x: "806", y: "280", "text-anchor": "middle" }, map.evidence),
    create("text", { class: "case-view__map-label case-view__map-label--escalate", x: "576", y: "52", "text-anchor": "middle" }, map.escalate),
    create("text", { class: "case-view__map-label case-view__map-label--retry", x: "652", y: "500", "text-anchor": "middle" }, map.retry),
  );
  map.gates.forEach((gate, gateIndex) => {
    svg.append(create("text", {
      class: "case-view__map-gate",
      x: "728",
      y: String(292 + gateIndex * 22),
      "text-anchor": "middle",
    }, gate));
  });
  project.system.forEach((step, index) => {
    const y = map.implementerSteps.includes(index) ? 380 : 170;
    const x = 120 + (760 * index) / 5;
    const group = create("g", { class: "case-view__map-node", "data-trace-step": String(index), transform: `translate(${x} ${y})` });
    group.append(
      create("circle", { class: "case-view__map-node-ring", r: "27" }),
      create("text", { class: "case-view__map-node-index", y: "5", "text-anchor": "middle" }, String(index + 1).padStart(2, "0")),
      create("text", { class: "case-view__map-node-name", y: y === 170 ? "-42" : "54", "text-anchor": "middle" }, step.label.split("/").at(-1)?.trim() ?? step.label),
    );
    svg.append(group);
  });
  const token = create("g", { class: "case-view__map-token", "aria-hidden": "true" });
  token.append(
    create("rect", { class: "case-view__map-token-body", x: "-32", y: "-14", width: "64", height: "28", rx: "3" }),
    create("text", { class: "case-view__map-token-label", y: "4", "text-anchor": "middle" }, "brief"),
  );
  svg.append(token);
  const flow = svg.querySelector<SVGPathElement>(".case-view__map-flow");
  if (flow === null) throw new Error("System map flow path is unavailable.");
  return { svg: svg as SVGSVGElement, flow, token: token as SVGGElement };
}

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
      place(0);
      return;
    }
    let start: number | null = null;
    const tick = (now: number): void => {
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
        element.setAttribute("aria-label", media.alt);
        for (const sourceData of media.sources) {
          const source = document.createElement("source");
          source.src = sourceData.src;
          source.type = sourceData.type;
          element.append(source);
        }
        const toggle = document.createElement("button");
        toggle.className = "case-view__media-toggle";
        toggle.type = "button";
        const updateToggle = (): void => {
          toggle.textContent = element.paused ? "Play demo" : "Pause demo";
          toggle.setAttribute("aria-pressed", String(!element.paused));
        };
        const onToggle = (): void => {
          userPaused = !element.paused;
          if (element.paused) {
            if (manualPlayPending) return;
            manualPlayPending = true;
            const generation = mediaGeneration;
            void element.play()
              .catch(() => {
                if (disposed || generation !== mediaGeneration || video !== element) return;
                userPaused = true;
                element.pause();
                updateToggle();
              })
              .finally(() => {
                if (generation === mediaGeneration && video === element) manualPlayPending = false;
              });
          } else element.pause();
        };
        toggle.addEventListener("click", onToggle);
        toggleButton = toggle;
        toggleListener = onToggle;
        for (const type of ["play", "pause"] as const) {
          element.addEventListener(type, updateToggle);
          videoListeners.push([type, updateToggle]);
        }
        updateToggle();
        frame.append(element, toggle);
        options.stage.replaceChildren(frame);
        video = element;
        warmup = () => {
          element.poster = media.poster;
          element.preload = "metadata";
        };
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
        options.caption.append(timecode);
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
          !reduced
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
    dispose(): void { if (disposed) return; disposed = true; release(); },
  };
}
