import { createFacsimile, type FilmExposure } from "./facsimile";

type Recording = {
  media: HTMLElement;
  video: HTMLVideoElement;
  still: HTMLImageElement;
  poster: HTMLImageElement;
  image: CanvasRenderingContext2D;
  exposure: FilmExposure;
  ascii: boolean;
  printFilm: (dark: boolean) => void;
};

function capture({ video, still, poster, image, exposure }: Recording) {
  const picture = !still.hidden && still.naturalWidth ? still
    : video.readyState >= 2 ? video
    : poster.naturalWidth ? poster : null;
  if (!picture) return;
  // Quantize the source time, not the page clock, so seeking and pausing
  // both preserve the exact 24 fps frame shown as type.
  const key = picture === video ? Math.floor(video.currentTime * 24)
    : picture === poster ? "poster" : "finding";
  if (key === exposure.key) return;
  image.drawImage(picture, 0, 0, exposure.plate.width, exposure.plate.height);
  exposure.key = key;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function createFilm() {
  // The lens can reverse while a chapter is closing. Only its timing spans
  // chapter changes. All media and raster surfaces belong to one recording.
  let live: Recording | undefined;
  let open = 0;
  let revealed = 0;

  function record(
    media: HTMLElement,
    frame: HTMLElement,
    video: HTMLVideoElement,
    still: HTMLImageElement,
    signal: AbortSignal,
  ) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ex-type";
    button.textContent = "[#]";
    button.setAttribute("aria-label", "ASCII");
    button.setAttribute("aria-pressed", "false");

    const plate = document.createElement("canvas");
    plate.width = 576;
    plate.height = 334;
    const image = plate.getContext("2d", { alpha: false });
    const exposure: FilmExposure = { plate, width: 0, key: undefined, amount: 0 };
    const printFilm = createFacsimile(frame, exposure);
    if (!image || !printFilm) {
      button.hidden = true;
      return button;
    }
    const poster = new Image();
    poster.src = video.poster;
    const recording = { media, video, still, poster, image, exposure, ascii: false, printFilm };
    live = recording;
    button.addEventListener("click", () => {
      recording.ascii = !recording.ascii;
      button.setAttribute("aria-pressed", String(recording.ascii));
    }, { signal });

    const bounds = () => { exposure.width = frame.getBoundingClientRect().width; };
    const resize = new ResizeObserver(bounds);
    signal.addEventListener("abort", () => {
      resize.disconnect();
      if (live === recording) live = undefined;
    }, { once: true });
    resize.observe(media);
    bounds();
    return button;
  }

  function lens(dt: number, active: boolean, reduced: boolean) {
    if (!active && !open) return;
    const playing = active && !!live?.exposure.width;
    const increment = dt / 0.58;
    open = reduced ? Number(playing) : clamp(open + (playing ? increment : -increment * 1.32));
    if (!playing || !live) {
      revealed = 0;
      return;
    }
    const { media, ascii, exposure } = live;
    const full = document.fullscreenElement || document.documentElement.classList.contains("fallback");
    const drawn = ascii && !full ? 0 : clamp((open - 0.716) / 0.284);
    const delta = drawn - revealed;
    revealed = reduced || full ? drawn : revealed + Math.sign(delta) * Math.min(Math.abs(delta), dt * 4.68);
    if (revealed !== exposure.amount || !media.style.getPropertyValue("--expose")) {
      exposure.amount = revealed;
      media.style.setProperty("--expose", String(revealed));
      media.style.setProperty("--edge", (revealed * 115).toFixed(2) + "%");
    }
    if (revealed < 1) capture(live);
  }

  function printFilm(dark: boolean) {
    live?.printFilm(dark);
  }

  return { record, lens, printFilm };
}
