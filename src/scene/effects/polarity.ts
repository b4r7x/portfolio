import type { Vec } from "../frame";

// This source doubles as the printed text exposed along the theme boundary.
// Its exact characters and line breaks are part of the visual material.
export const scanSurface = /* glsl */ `
uniform vec4 front;
float paperEdge(vec2 xy){
  float gap=xy.x-front.x-front.y*xy.y;
  if(abs(gap)>231.*front.z)return gap;
  float line=floor(xy.y/(12.*front.z));
  float phase=front.x*.0031/front.z;
  float a=sin(floor(line/5.)*8.39+phase);
  float b=sin(line*4.316-phase*1.73);
  float pull=29.*a*a*a+22.*b*b*b+13.*sin(line*.372+phase*.93);
  return gap-front.z*pull;
}
`;

const { sin, floor, min, max, round } = Math;
const gate = (value: number) => min(1, max(0, value));

// Mirror paperEdge above. Position alone drives the rows so an interrupted
// turn retraces the same printed characters in reverse.
function offset(line: number, phase: number) {
  const block = floor(line / 5);
  const a = sin(block * 8.39 + phase);
  const b = sin(line * 4.316 - phase * 1.73);
  return 29 * a * a * a + 22 * b * b * b + 13 * sin(line * 0.372 + phase * 0.93);
}

function grain(seed: number) {
  const n = sin(seed * 47.73 + 8.84) * 27687.12;
  return n - floor(n);
}

function develop(oldDark: boolean, front: Vec) {
  const sheet = document.createElement("canvas");
  const ctx = sheet.getContext("2d");
  if (!ctx) return;
  sheet.setAttribute("aria-hidden", "true");
  sheet.className = "polarity";
  const width = innerWidth;
  const height = innerHeight;
  const ratio = min(devicePixelRatio || 1, 2, Math.sqrt(2_450_000 / (width * height)));
  const w = sheet.width = round(width * ratio);
  const h = sheet.height = round(height * ratio);
  const dx = w / width;
  const dy = h / height;
  const pitch = round(dy * min(17, max(8, width * 0.0095)));
  const unit = pitch / (12 * dy);
  const skew = min(0.207 * width, height * 0.46);
  const slope = skew / height;
  const margin = 81 * unit;
  const duration = 0.51 + 0.165 * gate((width - 420) / 1110);
  const rows = Array.from({ length: Math.ceil(h / pitch) }, (_, j) => ({
    y: j * pitch,
    bite: grain(j + 2.32),
    lead: grain(j - 14.15),
    length: grain(j + 5.06),
    focus: grain(j + 51.32),
    side: grain(j - 11.19) < 0.5 ? -1 : 1,
  }));
  const letters = scanSurface.replace(/\s+/g, " ").repeat(2);

  // The soft tails of the exposure curve give the two papers time to change
  // colour around the high-contrast cut.
  const ramps = ["255,254,248", "255,255,251"].map((rgb, i) => {
    const gradient = ctx.createLinearGradient(-1, 0, 1, 0);
    for (const [x, a] of [
      [0, 0], [0.167, 0.03], [0.334, 0.116], [0.454, 0.227], [0.492, 0.318],
      [0.508, 0.682], [0.546, 0.773], [0.666, 0.884], [0.833, 0.97], [1, 1],
    ]) {
      gradient.addColorStop(x, `rgba(${rgb},${i ? a : 1 - a})`);
    }
    return gradient;
  });
  ctx.font = `500 ${round(pitch * 1.08)}px "IBM Plex Mono",monospace`;
  ctx.textBaseline = "middle";
  document.body.append(sheet);
  let progress = oldDark ? 0 : 1;
  let speed = oldDark ? 1 : -1;

  return {
    stop() {
      sheet.remove();
      sheet.width = sheet.height = 1;
      front.fill(0);
    },

    paint(dt: number, dark: boolean) {
      const side = dark ? 1 : -1;
      speed += (-side - speed) * (1 - Math.exp(-dt * 59));
      progress = gate(progress + speed * dt / duration);
      if (progress === (dark ? 0 : 1)) return false;
      const p = progress - 0.035 * sin(2 * Math.PI * progress);
      const reach = width + skew + 2 * margin;
      const top = width + margin - p * reach;
      const phase = top * 0.0031 / unit;
      const strength = gate(min(p, 1 - p) * reach / (135 * unit));
      front[0] = top;
      front[1] = slope;
      front[2] = unit;
      front[3] = side;

      // Use whole device-pixel rows. Even at a fractional pixel ratio
      // adjacent rows share a boundary, so no hairlines cross the copy.
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = dark ? "#fffffb" : "#fffef8";
      ctx.globalAlpha = dark ? 1 : 0.987;
      const flecks = new Path2D();
      const slits = new Path2D();
      const red = new Path2D();
      const blue = new Path2D();
      const px = unit * dx;
      const edge = (x: number, y: number, depth: number, span: number) => {
        ctx.save();
        ctx.setTransform(span, 0, 0, 1, x, 0);
        ctx.fillStyle = ramps[Number(dark)];
        ctx.fillRect((-x - 1) / span, y, (w + 2) / span, depth);
        ctx.restore();
      };
      for (let j = 0; j < rows.length; j++) {
        const { y, bite, lead, length, focus, side: dir } = rows[j];
        const base = (top + slope * (y + pitch * 0.5) / dy) * dx;
        if (base < -234 * px || base > w + 234 * px) {
          if (side > 0 ? base < 0 : base > w) ctx.fillRect(0, y, w, pitch);
          continue;
        }
        const x = base + px * offset(j, phase);
        const span = px * (47 + 86 * bite) * strength + 1;
        const shear = sin(phase * 1.79 + j * 5.4);
        const tooth = px * (2 + 46 * bite ** 3) * shear * strength;
        const rise = round(pitch * (0.11 + 0.42 * lead));
        const rim = round(pitch * (0.69 + 0.24 * bite));
        edge(x + tooth, y, rise, span * 0.551);
        edge(x, y + rise, rim - rise, span);
        edge(x - 0.64 * tooth, y + rim, pitch - rim, span * 0.341);

        const streak = (15 + 98 * length ** 3) * dir * px;
        if (focus > 0.39) slits.rect(x - tooth * 0.3, y + rim, streak, max(1, pitch * 0.066));
        if (focus > 0.731) {
          const start = x + streak * 0.32;
          const end = streak * (0.32 + 0.87 * lead);
          red.rect(start + px * 5, y + rise + 1, end, max(1, pitch * 0.122));
          blue.rect(start - px * 6, y + rise - 1, end, max(1, pitch * 0.106));
        }
        const cell = floor(x / (7 * px));
        for (let i = -8; i <= 8; i++) {
          if (grain((cell + i) * 0.341 + j * 81.3) < 0.66 + 0.043 * Math.abs(i)) continue;
          const r = grain(j * 3.93 + i);
          const block = px * 7 * (cell + i);
          flecks.rect(block, y + pitch * focus * 0.63, px * (2 + 22 * r * r), max(1, pitch * (0.06 + 0.21 * lead)));
        }
      }

      // Toggle ink inside the teeth, including in the still inverted half.
      ctx.globalCompositeOperation = "xor";
      ctx.globalAlpha = 0.876 * strength;
      ctx.fill(slits);
      ctx.globalAlpha = 0.71 * strength;
      ctx.fill(flecks);
      for (let j = 0; j < rows.length; j++) {
        const { y, lead, bite, focus, side: dir } = rows[j];
        if (lead < 0.42) continue;
        const x = (top + slope * (y + pitch * 0.5) / dy) * dx + px * offset(j, phase);
        if (x < -177 * px || x > w + 177 * px) continue;
        const stride = 7.8 * px;
        const count = round(2 + 9 * bite * bite);
        const col = round(x / stride + dir * (2 + 5 * focus) - count * 0.5);
        const start = ((col + j * 23) % 236 + 236) % 236;
        ctx.globalAlpha = strength * (0.51 + 0.422 * lead);
        ctx.fillText(letters.slice(start, start + count), col * stride, y + pitch * 0.465);
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = strength * 0.81;
      ctx.fillStyle = dark ? "#ff3657" : "#1ad8e5";
      ctx.fill(red);
      ctx.fillStyle = dark ? "#1ad8e5" : "#ff3657";
      ctx.fill(blue);
      ctx.globalAlpha = 1;
      return true;
    },
  };
}

// The paper and the lighting must change in the same frame. The renderer
// reads the intercept, slope, print unit and inverted side after each update.
export function polarity() {
  const front: Vec = [0, 0, 0, 0];
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const contrast = matchMedia("(forced-colors: active)");
  const available = typeof Path2D === "function" && CSS.supports("mix-blend-mode", "difference");
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let dark = root.dataset.theme === "black";
  let last = 0;
  let wave: ReturnType<typeof develop>;

  function stop() {
    wave?.stop();
    wave = undefined;
    dark = root.dataset.theme === "black";
  }

  window.addEventListener("pagehide", stop, options);
  window.addEventListener("resize", stop, options);
  document.addEventListener("fullscreenchange", stop, options);
  document.addEventListener("visibilitychange", stop, options);
  reduce.addEventListener("change", stop, options);
  contrast.addEventListener("change", stop, options);

  function update(time: number) {
    const next = root.dataset.theme === "black";
    if (listeners.signal.aborted || (!wave && next === dark)) return;
    if (!available || reduce.matches || contrast.matches || document.hidden ||
        document.fullscreenElement || !root.hasAttribute("data-ready")) return stop();
    if (!wave) {
      wave = develop(dark, front);
      last = time - 1 / 120;
    }
    dark = next;
    const dt = min(0.064, max(0, time - last));
    last = time;
    if (!wave?.paint(dt, dark)) stop();
  }

  return Object.assign(update, {
    front,
    dispose() {
      listeners.abort();
      stop();
    },
  });
}
