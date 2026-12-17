import { DECODE_FLIP_MS, decodeGlyphAt } from "./text-motion";

const padding = 6;
const travel = 286;
const stagger = 54;

interface Mark {
  x: number;
  y: number;
  width: number;
  letter: string;
  phase: number;
}

// The DOM retains the final, fully kerned text. Measure each glyph there
// and put only its temporary sign on a transparent sheet.
export function measureRun(el: HTMLElement) {
  const node = el.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE || el.childNodes.length > 1) return;
  const style = getComputedStyle(el);
  const size = parseFloat(style.fontSize);
  const rect = el.getBoundingClientRect();
  const range = document.createRange();
  const marks: Mark[] = [];
  let right = rect.left;
  let offset = 0;
  for (const letter of node.textContent ?? "") {
    const from = offset;
    offset += letter.length;
    if (!letter.trim()) continue;
    range.setStart(node, from);
    range.setEnd(node, offset);
    const box = range.getBoundingClientRect();
    if (box.width < 0.4 || !box.height) continue;
    right = Math.max(right, box.right);
    marks.push({
      x: box.left + box.width * 0.5,
      y: box.top + box.height * 0.5 + size * 0.038,
      width: box.width,
      letter,
      phase: offset,
    });
  }
  if (marks.length < 2) return;
  return { el, marks, rect, right, size, color: style.color };
}

export type CipherRun = NonNullable<ReturnType<typeof measureRun>> & {
  delay: number;
  release: number;
};

const sweep = (progress: number) => progress * (1.46 - 0.46 * progress);
const frames = Array.from({ length: 11 }, (_, i) => sweep(i / 10));

export function decipher(file: HTMLElement, runs: CipherRun[], effects: Animation[]) {
  if (!runs.length) return;
  const layer = document.createElement("canvas");
  const ctx = layer.getContext("2d");
  if (!ctx) return;

  const left = Math.floor(Math.min(...runs.map(run => run.rect.left))) - padding;
  const top = Math.floor(Math.min(...runs.map(run => run.rect.top))) - padding;
  const width = Math.ceil(Math.max(...runs.map(run => run.right)) - left) + padding;
  const height = Math.ceil(Math.max(...runs.map(run => run.rect.bottom)) - top) + padding;
  const scale = Math.min(2, devicePixelRatio || 1);
  layer.width = Math.ceil(width * scale);
  layer.height = Math.ceil(height * scale);
  layer.className = "leaf-cipher";
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
  file.append(layer);
  ctx.scale(scale, scale);
  ctx.translate(-left, -top);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const dark = document.documentElement.dataset.theme === "black";

  // Sample the reveal's own timeline on the main frame. Even on a slow
  // first paint the provisional signs stay ahead of the clip edge.
  const scans = runs.map(({ el, marks, rect, right, size, color, delay, release }) => {
    const span = right - rect.left + padding * 2;
    const start = delay + release + stagger;
    const clip = frames.map(p => ({
      clipPath: `inset(-1em ${rect.width + padding - span * p}px -1em -1em)`,
    }));
    const timer = el.animate(clip, { duration: travel, delay: start, fill: "backwards" });
    effects.push(timer);
    const font = `500 ${Math.max(10, size * 0.87)}px "IBM Plex Mono",monospace`;
    return { timer, marks, rect, size, span, font, color, start, delay, release };
  });

  const draw = () => {
    ctx.clearRect(left, top, width, height);
    for (const scan of scans) {
      const { timer, marks, rect, size, span, font, color, start, delay, release } = scan;
      const t = Number(timer.currentTime ?? 0);
      if (t >= start + travel) continue;
      const age = t - delay - release * 0.72;
      if (age <= 0) continue;
      const head = sweep(Math.max(0, (t - start) / travel)) * span;
      const tick = Math.floor(age / DECODE_FLIP_MS);
      ctx.font = font;
      for (const { x, y, width, phase, letter } of marks) {
        const dx = x - rect.left + padding - head;
        if (dx < -width * 0.3) continue;
        const seed = ((phase * 37) % 61) / 61;
        const begin = Math.min(1, Math.max(0, (age - seed * 33) / 50));
        if (!begin) continue;
        const leading = Math.max(0, 1 - dx / (span * 0.34));
        const alpha = begin * Math.min(1, dx / Math.max(1, width) + 0.3)
          * (0.36 + 0.24 * seed + 0.43 * leading);
        const sign = decodeGlyphAt(letter, phase + Math.floor(seed * 11), age + seed * 47);
        const limit = Math.max(3, width * 0.97);
        if (leading > 0.29 && (phase + tick) % 3 !== 1) {
          const offset = Math.min(2.4, size * 0.07) * leading;
          ctx.globalAlpha = alpha * 0.86;
          ctx.fillStyle = dark ? "#3ce1ed" : "#00a7bd";
          ctx.fillText(sign, x - offset, y, limit);
          ctx.fillStyle = dark ? "#ff477c" : "#d11654";
          ctx.fillText(sign, x + offset, y, limit);
        }
        ctx.fillStyle = color;
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.fillText(sign, x, y, limit);
      }
    }
  };

  return { draw, dispose: () => layer.remove() };
}
