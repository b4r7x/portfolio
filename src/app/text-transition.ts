import { decipher, measureRun, type CipherRun } from "../shared/cipher";
import { print, types, type Line } from "../shared/lettering";
import { decodeGlyphAt } from "../shared/text-motion";

// Read the old lines before replacing the content. Only a transparent
// drawing survives the swap. Links, tab order and selection belong to the
// live page and the scene remains visible through the gaps between letters.
function departure(lines: Line[], page: HTMLElement) {
  if (!lines.length) return;
  const layer = document.createElement("canvas");
  const ctx = layer.getContext("2d");
  if (!ctx) return;
  const x = Math.floor(Math.min(...lines.map(line => line.x))) - 10;
  const y = Math.floor(Math.min(...lines.map(line => line.y))) - 5;
  const w = Math.ceil(Math.max(...lines.map(line => line.x + line.w)) - x) + 10;
  const h = Math.ceil(Math.max(...lines.map(line => line.y + line.h)) - y) + 5;
  const scale = Math.min(2, devicePixelRatio);
  layer.width = Math.ceil(w * scale);
  layer.height = Math.ceil(h * scale);
  layer.setAttribute("aria-hidden", "true");
  layer.className = "departing";
  layer.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  ctx.textAlign = "left";
  ctx.textRendering = "geometricPrecision";
  page.append(layer);

  let stamp = -1;
  function draw(elapsed: number, duration: number) {
    if (!ctx || !layer.isConnected) return;
    if (elapsed >= duration) {
      layer.remove();
      return;
    }
    const tick = Math.floor(elapsed / 26);
    if (tick === stamp) return;
    stamp = tick;
    ctx.clearRect(x, y, w, h);
    for (const [i, line] of lines.entries()) {
      // A broken leading edge runs along the existing baseline. Every
      // row finishes before the corresponding incoming letters settle.
      const offset = (line.y - y) / h * 0.21;
      const t = Math.max(0, (elapsed / duration - offset) / 0.79);
      if (t >= 1) continue;
      if (t === 0) {
        print(ctx, line);
        continue;
      }
      const step = Math.max(4, line.h * 0.48);
      const edge = line.x + (line.w + step * 3) * t;
      const right = line.x + line.w;
      ctx.save();
      ctx.beginPath();
      ctx.rect(edge, line.y - 2, Math.max(0, right - edge + 4), line.h + 4);
      ctx.clip();
      ctx.translate(((i + tick * 3) % 5 - 2) * Math.sin(t * Math.PI) * 1.4, 0);
      print(ctx, line);
      ctx.restore();
      ctx.save();
      ctx.textBaseline = "middle";
      ctx.letterSpacing = "0px";
      ctx.font = `500 ${Math.max(9, line.h * 0.78)}px "IBM Plex Mono",monospace`;
      for (let j = 0; j < 5; j++) {
        const px = edge - step * (j + 1);
        if (px < line.x || px > right) continue;
        const sign = decodeGlyphAt("+", i + j, elapsed);
        const py = line.y + line.h * 0.54;
        ctx.globalAlpha = (1 - 0.17 * j) * Math.min(1, (1 - t) * 5);
        if ((j + i + tick) % 3 === 0) {
          ctx.fillStyle = "#00bcd3";
          ctx.fillText(sign, px - 1.6, py);
          ctx.fillStyle = "#e53a75";
          ctx.fillText(sign, px + 1.6, py);
        }
        ctx.fillStyle = line.colour;
        ctx.fillText(sign, px, py);
      }
      ctx.restore();
    }
  }
  return { layer, draw };
}

// On interruption the cipher already holds the unsettled signs. Add only
// the ink behind its current reveal edge, in the same viewport coordinates.
function freeze(layer: HTMLCanvasElement, runs: CipherRun[]) {
  const ctx = layer.getContext("2d");
  if (!ctx) return;
  for (const { el, rect } of runs) {
    const clip = getComputedStyle(el).clipPath;
    // decipher uses inset(top right bottom left), resolved in CSS pixels.
    const inset = clip === "none" ? 0 : parseFloat(clip.split(" ")[1]);
    if (!(inset < rect.width)) continue;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.beginPath();
    ctx.rect(rect.left - 6, rect.top - 6, rect.width - inset + 6, rect.height + 12);
    ctx.clip();
    for (const line of types(el)) print(ctx, line);
    ctx.restore();
  }
  return { layer, opacity: 1 };
}

export function measurePassage(target: HTMLElement, release: number) {
  const runs: CipherRun[] = [];
  for (const el of target.querySelectorAll<HTMLElement>("h1,.body,.lead")) {
    if (!el.offsetWidth) continue;
    const run = measureRun(el);
    if (run) runs.push({ ...run, delay: el.tagName === "H1" ? 0 : 46, release });
  }
  return runs;
}

export function createTextTransition(page: HTMLElement) {
  const avoid = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)");
  const root = document.documentElement;
  let playing: { draw(): void; dispose(): void; capture(): ReturnType<typeof freeze> } | undefined;

  function stop() {
    playing?.dispose();
    playing = undefined;
  }

  // The target stays mounted when only a Form passage or a Work summary
  // changes. Capture just that region so the controls cannot shift or blink.
  function change(target: HTMLElement, replace: () => void, flight = false) {
    if (!root.dataset.ready || avoid.matches || document.hidden || page.hidden ||
        root.matches(".menu,.transferring,.unfolding") || typeof target.animate !== "function") {
      stop();
      replace();
      return;
    }

    const active = playing?.capture();
    const lines = active ? [] : types(target);
    stop();
    replace();
    const effects: Animation[] = [];
    const release = active ? 87 : flight ? 265 : 156;
    const runs = measurePassage(target, release);
    if (!runs.length) return;
    const out = active ? undefined : departure(lines, page);
    const layer = active?.layer ?? out?.layer;
    if (active) {
      active.layer.className = "departing";
      page.append(active.layer);
    }
    const cipher = decipher(page, runs, effects);
    if (!cipher) {
      layer?.remove();
      return;
    }
    // Keep the remaining ink until the replacement signs begin to appear.
    if (active) effects.push(active.layer.animate([{ opacity: active.opacity }, { opacity: 0 }], {
      delay: release * 0.7, duration: release * 0.3, fill: "both",
    }));
    const clock = effects[0];
    for (const el of target.querySelectorAll(".eyebrow,.facts,.skills,.action,.direct,.patch,.credit,.materials,.strip")) {
      effects.push(el.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 210, delay: release, fill: "backwards", easing: "ease-out",
      }));
    }
    page.setAttribute("data-turning", "");
    const controller = new AbortController();
    const { signal } = controller;
    window.addEventListener("resize", stop, { signal });
    window.addEventListener("pagehide", stop, { signal });
    document.addEventListener("visibilitychange", stop, { signal });
    avoid.addEventListener("change", stop, { signal });
    const draw = () => {
      out?.draw(Number(clock.currentTime ?? 0), release + 45);
      cipher.draw();
    };
    playing = {
      draw,
      capture() {
        if (layer?.isConnected) {
          const opacity = Number(getComputedStyle(layer).opacity);
          if (opacity > 0) return { layer, opacity };
        }
        const signs = page.querySelector<HTMLCanvasElement>(":scope > .leaf-cipher");
        if (signs) return freeze(signs, runs);
      },
      dispose() {
        controller.abort();
        for (const effect of effects) effect.cancel();
        layer?.remove();
        cipher.dispose();
        page.removeAttribute("data-turning");
      },
    };
    const finish = () => { if (!signal.aborted) stop(); };
    void Promise.all(effects.map(effect => effect.finished)).then(finish, finish);
    draw();
  }

  return { change, stop, update: () => playing?.draw() };
}
