import { stride, ticks } from "./analysis";
import type { Needle, Player } from "./player";
import { stamp } from "./playlist";

const clip = (x: number) => Math.max(0, Math.min(1, x));
const { sin, cos, min, max, round, floor, abs, PI } = Math;

export function trace(canvas: HTMLCanvasElement, mini: boolean, needle: Needle) {
  const c = canvas.getContext("2d");
  let w = 0, h = 0, n = 0, dpr = 1;
  let base = new Float32Array(0);
  let shape = new Float32Array(0);
  let samples = new Float32Array(0);
  let last = -1, previous = "", state = "", start = 0;
  let over = -1, hoverAt = -3, count = -1;
  let moving = false;
  let side = -1;
  let dirty = true;

  // Commit backing-store changes in draw. A ResizeObserver firing after
  // paint preparation must never erase the crest of a frame in progress.
  function size() {
    dirty = false;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const ratio = min(window.devicePixelRatio || 1, 2);
    const changed = side !== needle.index;
    if (!changed && w === width && h === height && ratio === dpr) return;
    w = width;
    h = height;
    dpr = ratio;
    if (!w || !h || !c) return;
    side = needle.index;
    const bins = max(2, round(w / (mini ? 3.48 : 3.09)));
    if (n !== bins || changed) {
      if (mini) {
        const prior = shape;
        shape = new Float32Array(bins);
        samples = new Float32Array(bins);
        if (n) {
          for (let i = 0; i < bins; i++) shape[i] = prior[floor(i * n / bins)];
        }
      } else {
        const { preview } = needle.song;
        base = new Float32Array(bins);
        for (let i = 0; i < bins; i++) {
          const lo = floor(i * preview.length / bins);
          const hi = max(lo + 1, floor((i + 1) * preview.length / bins));
          let value = 0;
          for (let j = lo; j < hi; j++) value += preview[j] ** 2;
          base[i] = Math.sqrt(value / (hi - lo)) / 255;
        }
      }
      n = bins;
    }
    const wide = round(w * dpr), high = round(h * dpr);
    if (canvas.width !== wide) canvas.width = wide;
    if (canvas.height !== high) canvas.height = high;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    last = -1;
  }

  const observer = new ResizeObserver(() => { dirty = true; });
  observer.observe(canvas);

  function draw(t: number, ink: string, aim: number, reduced: boolean) {
    if (!c) return;
    if (dirty || side !== needle.index || dpr !== min(window.devicePixelRatio || 1, 2)) size();
    if (w < 1 || h < 1) return;
    const { mode, time, raw, beat, transients } = needle;
    const available = needle.available || mode === "paused";
    const { duration } = needle.song;
    const tick = floor(t * ticks);
    if (mode !== state) {
      start = t;
      state = mode;
      last = -1;
    }
    if (aim !== over) {
      if (aim >= 0 && over < 0) hoverAt = t;
      over = aim;
      last = -1;
    }

    const run = mode === "playing" && raw.length > 0 && !reduced;
    const blink = reduced ? 0 : 1 - clip(min(t - hoverAt, t - start) / 0.386);
    const update = mini && !reduced && (run || aim >= 0 || mode === "pending");
    const position = clip(time / duration);
    const cursor = round(position * w * dpr);
    if (last >= 0 && ink === previous && count === cursor && ((!moving && !update && !blink) || last === tick)) return;
    count = cursor;
    moving = !!blink || update;
    last = tick;
    previous = ink;
    const gap = w / n, mid = h * 0.5;
    const pen = min(2.46, max(1.09, gap * (mini ? 0.587 : 0.608)));
    c.clearRect(0, 0, w, h);
    c.strokeStyle = c.fillStyle = ink;
    c.lineWidth = pen;
    c.lineCap = "round";

    // Window the signed crests around the playhead. Contrast within
    // this window survives both the soft intro and a hard-limited master.
    let mean = 0, scatter = 0;
    if (mini && run) {
      for (let i = 0; i < n; i++) {
        const p = max(0, min(raw.length / stride * 2 - 1, 2 * time * ticks + ((i + 0.5) / n - 0.61) * 49));
        const j = floor(p * 0.5) * stride;
        const b = j + 8 + (floor(p) % 2) * 2;
        const next = min(raw.length - stride + 10, b + (floor(p) % 2 ? stride - 2 : 2));
        const q = p - floor(p);
        const positive = raw[b] * (1 - q) + raw[next] * q;
        const negative = raw[b + 1] * (1 - q) + raw[next + 1] * q;
        const v = (0.5 * (positive + negative) + 0.227 * abs(positive - negative)
          + 0.28 * raw[j + 1] + 0.172 * raw[j + 5]) / 255;
        samples[i] = v;
        mean += v;
        scatter += v * v;
      }
      mean /= n;
      scatter = Math.sqrt(max(0, scatter / n - mean * mean));
    }

    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, x = (i + 0.5) * gap;
      const hash = sin(i * 17.73 + 144.12);
      const focus = aim < 0 ? 0 : max(0, 1 - abs(aim - u) * 6.46);
      let y: number, end: number;
      if (mini) {
        // Automatic gain keeps the quiet introduction readable without
        // boosting the audio.
        const edge = sin(PI * u) ** 0.665;
        let amplitude = 2 + edge * (4.4 + 5.88 * (0.5 + 0.5 * cos(u * 21.56 + 0.86))
          + 0.69 * cos(u * 53.61) + 2.96 * hash);
        if (run) {
          const local = (samples[i] - mean) / (0.004 + 0.024 * mean + scatter);
          const level = mean / (0.009 + mean);
          const amount = clip(0.483 + 0.165 * beat[2] + 0.312 * local);
          const target = 1.27 + level * (0.07 + 0.93 * amount) * (10.13 + 8.51 * edge) + transients[0] * 2.07 * edge;
          shape[i] += (!shape[i] ? 1 : target > shape[i] ? 0.73 : 0.47) * (target - shape[i]);
          amplitude = shape[i];
        } else if (mode === "pending" && !reduced) {
          amplitude = 1 + 9 * edge * (0.5 + 0.5 * cos(u * 8.46 - t * 16));
        } else if (aim >= 0 && !reduced) {
          amplitude += focus * (3.74 + 1.86 * cos(9.26 * t + i * 0.34)) + edge * 1.3 * sin(6.6 * t + u * 12);
        }
        const lift = 0.743 + blink * 1.069 * max(0, 1 - abs(u + blink - 1) * 3);
        const half = min(mid - 2, max(0.173, amplitude * lift));
        c.globalAlpha = clip(0.62 + 0.361 * edge + 0.08 * hash + 0.23 * focus);
        y = mid - half;
        end = mid + half;
      } else {
        const amount = (0.034 + 0.948 * base[i]) * (1 + 0.312 * focus);
        const height = min(h * 0.453, amount * min(31, h * 0.606));
        c.globalAlpha = clip((available ? (u < position ? 0.985 : 0.357) : 0.581 + 0.184 * hash) + 0.43 * focus);
        y = mid - height * (0.85 + 0.149 * hash);
        end = mid + height * (0.822 - 0.168 * hash);
      }
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x, end);
      c.stroke();
    }
    c.globalAlpha = 1;
    if (mini && blink > 0.13) {
      // A one-colour shear runs through the ink at each activation.
      const band = round((0.24 + 0.52 * blink) * h);
      const d = (1.87 + blink * 6.43) * Math.sign(sin(53 * blink));
      c.drawImage(canvas, 0, band * dpr, w * dpr, dpr * 1.5, d, band, w, 1.5);
    }
    if (!mini && available) {
      const x = max(1, min(w - 1, position * w));
      c.fillRect(x - 1, mid - h * 0.398, 2, h * 0.796);
      if (aim >= 0) {
        c.globalAlpha = 0.7;
        c.fillRect(aim * w - 0.5, mid - h * 0.348, 1, h * 0.696);
        c.globalAlpha = 1;
      }
    }
  }

  function dispose() {
    observer.disconnect();
    canvas.width = 0;
  }

  return { draw, dispose };
}

const seekKeys = ["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", "Home", "End", "PageUp", "PageDown"];

export function stripe(host: HTMLElement, player: Player) {
  const { needle, seek } = player;
  const events = new AbortController();
  const { signal } = events;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const track = document.createElement("span");
  track.className = "groove";
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0";
  slider.max = String(needle.song.duration);
  slider.step = "any";
  slider.value = "0";
  slider.disabled = true;
  slider.setAttribute("aria-label", "Seek in " + needle.song.label);
  track.append(canvas, slider);
  host.append(track);
  const waveform = trace(canvas, false, needle);
  let side = -1, displayed = -1, aim = -1, key = false;

  track.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || !needle.available) return;
    const box = track.getBoundingClientRect();
    aim = clip((event.clientX - box.x) / max(1, box.width));
  }, { signal });
  track.addEventListener("pointerleave", () => { aim = -1; }, { signal });
  slider.addEventListener("input", () => seek(slider.valueAsNumber), { signal });
  slider.addEventListener("keydown", (event) => {
    if (!seekKeys.includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const step = event.key.startsWith("Page") ? 10 : event.shiftKey ? 1 : 5;
    const direction = /Left|Down/.test(event.key) ? -1 : 1;
    seek(event.key === "Home" ? 0 : event.key === "End" ? needle.song.duration : needle.time + direction * step);
    key = true;
  }, { signal });
  slider.addEventListener("blur", () => { key = false; }, { signal });

  function draw(t: number, ink: string, visible: boolean, reduced: boolean) {
    const { duration, label } = needle.song;
    if (side !== needle.index) {
      side = needle.index;
      displayed = -1;
      slider.max = String(duration);
      slider.setAttribute("aria-label", "Seek in " + label);
      slider.value = String(needle.time);
      slider.removeAttribute("aria-valuetext");
    }
    const on = needle.available || needle.mode === "paused";
    if (slider.disabled === on) slider.disabled = !on;
    if (!visible) return;
    // Keep both paused sliders exact even when Home or a short seek stays
    // within the same tenth of a second. Only throttle during playback.
    const changed = needle.mode === "paused"
      ? displayed !== needle.time
      : floor(displayed * 10) !== floor(needle.time * 10);
    if (on && changed) {
      displayed = needle.time;
      slider.value = String(needle.time);
      slider.setAttribute("aria-valuetext", stamp(needle.time) + " of " + stamp(duration));
    }
    waveform.draw(t, ink, on && key ? needle.time / duration : aim, reduced);
  }

  function dispose() {
    events.abort();
    waveform.dispose();
    track.remove();
  }

  return { draw, dispose };
}
