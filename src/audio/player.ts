import { createAnalysis } from "./analysis";
import { createMotion, type AudioSample } from "./motion";
import { records, type Track } from "./playlist";
import { fader } from "./volume";

type Mode = "idle" | "pending" | "playing" | "paused" | "error";

export interface Needle extends AudioSample {
  mode: Mode;
  time: number;
  available: boolean;
  raw: Uint8Array;
  index: number;
  readonly song: Track;
}

export type Player = ReturnType<typeof createPlayer>;

export function createPlayer(change: (expand: boolean) => void) {
  const events = new AbortController();
  const { signal } = events;
  const audio = document.createElement("audio");
  audio.preload = "none";
  const volume = fader(audio);
  const analyse = createAnalysis(signal);
  const { sound, bridge, project } = createMotion();
  const empty = new Uint8Array(0);
  const needle: Needle = {
    ...sound,
    mode: "idle",
    time: 0,
    available: false,
    raw: empty,
    index: 0,
    get song() {
      return records[this.index];
    },
  };
  let attempt = 0;
  let requested = false;
  let loaded = -1;

  function mode(value: Mode, expand = false) {
    needle.mode = value;
    change(expand);
  }

  function pause() {
    attempt++;
    requested = false;
    audio.pause();
    mode(needle.available ? "paused" : "idle");
  }

  function failed() {
    attempt++;
    requested = false;
    loaded = -1;
    needle.available = false;
    audio.pause();
    mode("error", true);
  }

  // Events can still be queued for the resource that was just replaced.
  function current() {
    return loaded === needle.index && (!audio.currentSrc || audio.currentSrc === audio.src);
  }

  function playing() {
    if (!requested || !current() || audio.paused || audio.ended || audio.seeking || audio.readyState < 2) return;
    needle.available = true;
    if (needle.mode !== "playing") mode("playing");
  }

  function start(expand: boolean) {
    const id = ++attempt;
    requested = true;
    if (loaded !== needle.index) {
      loaded = needle.index;
      audio.src = needle.song.mix;
    }
    mode("pending", expand);
    volume.connect();

    // Play must stay synchronous with the gesture. This element retains
    // consent across route changes, seeks and automatic track advances.
    try {
      void audio.play().then(
        () => { if (id === attempt) playing(); },
        () => { if (id === attempt) failed(); },
      );
    } catch {
      failed();
      return;
    }
    if (!needle.raw.length) {
      void analyse(needle.song).then((data) => {
        if (id === attempt && data) needle.raw = data;
      });
    }
  }

  function toggle() {
    if (signal.aborted) return;
    if (requested) pause();
    else start(true);
  }

  function select(index: number) {
    const next = ((index % records.length) + records.length) % records.length;
    if (signal.aborted || next === needle.index) return;
    attempt++;
    needle.index = next;
    needle.raw = empty;
    needle.time = 0;
    needle.available = false;
    bridge();
    if (requested) {
      start(false);
    } else {
      loaded = -1;
      audio.removeAttribute("src");
      audio.load();
      mode("paused");
    }
  }

  function seek(second: number) {
    if (signal.aborted || !Number.isFinite(second) || (!needle.available && needle.mode !== "paused")) return;
    bridge();
    needle.time = Math.max(0, Math.min(needle.song.duration, second));
    if (!needle.available) return;
    // Safari can freeze playback when one seek interrupts another at full speed.
    // Hold the rate at zero until the last seek settles.
    audio.playbackRate = 0;
    audio.currentTime = needle.time;
  }

  function sample(reduced: boolean) {
    if (needle.available) needle.time = Math.min(needle.song.duration, audio.currentTime);
    const live = requested && needle.available && (needle.mode === "playing" || audio.seeking);
    project(needle.raw, needle.time, live, reduced, needle.song.style);
  }

  audio.addEventListener("ended", () => {
    if (requested && current() && audio.ended) select(needle.index + 1);
  }, { signal });
  audio.addEventListener("pause", () => {
    if (audio.paused && !audio.ended && requested && !audio.error && audio.currentSrc === audio.src) pause();
  }, { signal });
  audio.addEventListener("error", () => {
    if (requested && current() && audio.error) failed();
  }, { signal });
  audio.addEventListener("waiting", () => {
    if (requested && current() && !audio.paused && !audio.seeking && audio.readyState < 3) mode("pending");
  }, { signal });
  audio.addEventListener("playing", playing, { signal });
  audio.addEventListener("seeking", () => { if (current()) bridge(); }, { signal });
  audio.addEventListener("seeked", () => {
    if (!audio.seeking) audio.playbackRate = 1;
    playing();
  }, { signal });
  audio.addEventListener("loadedmetadata", () => {
    // A track selected while paused has no source until the next Play.
    if (!needle.available && current() && needle.time > 0) audio.currentTime = needle.time;
  }, { signal });
  window.addEventListener("pagehide", () => { if (requested) pause(); }, { signal });

  function dispose() {
    if (signal.aborted) return;
    attempt++;
    requested = false;
    events.abort();
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    volume.dispose();
    needle.raw = empty;
    needle.available = false;
    needle.mode = "idle";
  }

  return { needle, toggle, select, seek, sample, bindVolume: volume.bind, dispose };
}
