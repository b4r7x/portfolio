import { afterEach, expect, it, vi } from "vitest";
import { projects } from "../../shared/projects";
import { createMedia } from "./exhibit";

afterEach(() => {
  vi.unstubAllGlobals();
});

function demo(reduced = false) {
  const project = projects.find(item => item.slug === "diffgazer")!;
  if (project.media.kind !== "video") throw new Error("Missing demonstration video");
  const { still: finding, poster } = project.media;
  const motion = Object.assign(new EventTarget(), { matches: reduced });
  const styles = new Map<string, string>();
  const buttons: Element[] = [];
  const lines: string[] = [];
  const samples: unknown[] = [];
  const colors: string[] = [];
  class Element extends EventTarget {
    classList = { add() {} };
    style = { setProperty: styles.set.bind(styles), getPropertyValue: styles.get.bind(styles) };
    attributes = new Map<string, string>();
    setAttribute = this.attributes.set.bind(this.attributes);
    textContent = "";
    hidden = false;
    isConnected = true;
    append() {}
    replaceChildren() {}
    insertBefore() {}
    remove() { this.isConnected = false; }
    click() { this.dispatchEvent(new Event("click")); }
    getBoundingClientRect() { return { width: 300 }; }
    getContext() {
      return {
        fillStyle: "",
        drawImage(source: unknown) {
          if (source === video || source instanceof Photo) samples.push(source);
        },
        getImageData: (_x: number, _y: number, w: number, h: number) => ({
          data: new Uint8ClampedArray(w * h * 4).fill(255),
        }),
        clearRect() { lines.length = 0; },
        fillText(line: string) {
          if (!lines.length) colors.push(this.fillStyle);
          lines.push(line);
        },
      };
    }
  }
  class Photo extends Element {
    naturalWidth = 1440;
    src = "";
    constructor() {
      super();
      pictures.push(this);
    }
  }
  const pictures: Photo[] = [];
  class Video extends Element {
    readyState = 2;
    paused = true;
    currentTime = 0;
    duration = 60;
    play() {
      this.paused = false;
      this.dispatchEvent(new Event("play"));
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
      this.dispatchEvent(new Event("pause"));
    }
    load = vi.fn();
  }
  const video = new Video();
  let visibility: (visible: boolean) => void;
  vi.stubGlobal("IntersectionObserver", class {
    constructor(notify: (entries: { isIntersecting: boolean }[]) => void) {
      visibility = isIntersecting => notify([{ isIntersecting }]);
    }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("Image", Photo);
  vi.stubGlobal("window", { matchMedia: () => motion });
  vi.stubGlobal("document", {
    documentElement: { classList: { contains: () => false } },
    createElement(tag: string) {
      if (tag === "video") return video;
      const element = new Element();
      if (tag === "button") buttons.push(element);
      return element;
    },
  });

  const media = createMedia();
  const exhibit = media.createExhibit(new Element() as unknown as HTMLElement, project, () => {});
  const still = pictures.find(picture => picture.src === finding.src)!;
  const preview = pictures.find(picture => picture.src === poster)!;
  const button = (label: string) => buttons.find(item =>
    (item.attributes.get("aria-label") ?? item.textContent) === label)!;
  return {
    media, exhibit, video, motion, styles, lines, colors, samples, still, preview, button,
    visible: (show: boolean) => visibility(show),
  };
}

it("plays only a visible demo and keeps a manual pause across the finding and visibility changes", () => {
  const { media, visible, button, video, still, motion } = demo();
  expect(video.paused).toBe(true);
  visible(true);
  expect(video.paused).toBe(false);
  button("Finding").click();
  expect(still.hidden).toBe(false);
  expect(video.paused).toBe(true);
  button("Demo").click();
  expect(video.paused).toBe(false);
  button("Pause").click();
  visible(false);
  visible(true);
  button("Finding").click();
  button("Demo").click();
  expect(video.paused).toBe(true);
  button("Play").click();
  expect(video.paused).toBe(false);
  motion.matches = true;
  motion.dispatchEvent(new Event("change"));
  expect(video.paused).toBe(true);
  media.dispose();
});

it("reveals the clip immediately in reduced motion and prints only distinct source frames at 24 fps", () => {
  const { media, visible, button, video, still, samples, styles, lines } = demo(true);
  visible(true);
  expect(video.paused).toBe(true);
  media.lens(0, true, true);
  expect(styles.get("--edge")).toBe("115.00%");
  button("ASCII").click();
  media.lens(0, true, true);
  media.printFilm(true);
  expect(styles.get("--edge")).toBe("0.00%");
  expect(lines).toHaveLength(29);
  expect(lines[0]).toBe("@".repeat(83));
  video.currentTime = 0.04;
  media.lens(0.04, true, true);
  expect(samples).toEqual([video]);
  video.currentTime = 0.05;
  media.lens(0.01, true, true);
  button("Finding").click();
  media.lens(0, true, true);
  expect(samples).toEqual([video, video, still]);
  media.dispose();
});

it("develops the poster before playback and recolors a stationary frame only when the theme changes", () => {
  const { media, video, styles, colors, samples, preview } = demo();
  video.readyState = 0;
  media.lens(0.05, true, false);
  expect(samples).toEqual([preview]);
  expect(styles.get("--edge")).toBe("0.00%");
  media.printFilm(true);
  media.printFilm(true);
  media.printFilm(false);
  expect(colors).toEqual(["#f3f0e7", "#111110"]);
  video.readyState = 2;
  for (let i = 0; i < 14; i++) media.lens(0.05, true, false);
  expect(samples).toEqual([preview, video]);
  expect(styles.get("--edge")).toBe("115.00%");
  media.dispose();
});

it("releases playback once and ignores queued visibility callbacks after leaving a chapter", () => {
  const { exhibit, media, visible, video } = demo();
  visible(true);
  expect(video.paused).toBe(false);
  exhibit.destroy();
  visible(true);
  media.dispose();
  expect(video.paused).toBe(true);
  expect(video.load).toHaveBeenCalledTimes(1);
  expect(media.exhibitRect()).toBeNull();
});
