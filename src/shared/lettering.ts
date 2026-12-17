import { decodeGlyphAt } from "./text-motion";

export interface Line {
  el: HTMLElement;
  x: number;
  y: number;
  w: number;
  h: number;
  font: string;
  tracking: string;
  colour: string;
  text: string;
}

// Read line breaks and advances from the laid-out type. Leaving the DOM
// intact preserves tracking, selection, links and the accessibility tree.
export function types(scope: HTMLElement): Line[] {
  const lines: Line[] = [];
  const nodes = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    const text = node.textContent ?? "";
    const el = node.parentElement;
    if (!/\S/.test(text) || !el || el.closest('button.grip,canvas,svg,#exhibit,[aria-hidden="true"],.sr-only')
      || !el.getClientRects().length) continue;

    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || (style.opacity === "0" && el !== scope) || el.offsetWidth < 2) continue;
    const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const tracking = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    const colour = style.color;
    const source = node;

    const addLine = (start: number, end: number) => {
      if (end <= start) return;
      const string = text.slice(start, end).trim().replace(/\s+/g, " ");
      if (!string) return;
      range.setStart(source, start);
      range.setEnd(source, end);
      const rect = range.getBoundingClientRect();
      if (!rect.width || rect.y + rect.height < 0 || rect.y > innerHeight) return;
      lines.push({
        el,
        x: rect.left,
        y: rect.top,
        w: rect.width,
        h: rect.height,
        text: style.textTransform === "uppercase" ? string.toUpperCase() : string,
        font,
        tracking,
        colour,
      });
    };

    let start = 0;
    range.selectNodeContents(node);
    if (range.getClientRects().length > 1) {
      let top = NaN;
      for (const token of text.matchAll(/\S+/g)) {
        const index = token.index;
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const y = range.getBoundingClientRect().y;
        if (Math.abs(y - top) > 1) {
          addLine(start, index);
          start = index;
        }
        top = y;
      }
    }
    addLine(start, text.length);
  }
  return lines;
}

export function print(ctx: CanvasRenderingContext2D, line: Line, tint?: string) {
  ctx.font = line.font;
  ctx.letterSpacing = line.tracking;
  ctx.fillStyle = tint ?? line.colour;
  const metrics = ctx.measureText(line.text);
  const height = metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent;
  ctx.fillText(line.text, line.x, line.y + (line.h + height) * 0.5);
}

interface Cell {
  letter: string;
  x: number;
  y: number;
  width: number;
  at: number;
}

interface Reveal {
  draw(timestamp: number): void;
  stop(): void;
}

const running = new Map<HTMLElement, Reveal>();

// Mask unsettled glyphs over their original advances. A decoder never
// replaces the text or inserts spans that could change the line breaks.
function reveal(el: HTMLElement, duration: number, ink: string, paper: string) {
  running.get(el)?.stop();
  const node = el.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE || !el.offsetWidth) return;

  const size = parseFloat(getComputedStyle(el).fontSize);
  const box = el.getBoundingClientRect();
  const range = document.createRange();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = Math.min(devicePixelRatio, 2);
  const width = box.width + 12;
  const height = box.height + 12;
  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil(height * dpr);
  canvas.className = "decoder";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = `width:${width}px;height:${height}px`;
  ctx.scale(dpr, dpr);

  const text = node.textContent ?? "";
  const cells: Cell[] = [];
  for (let i = 0; i < text.length; i++) {
    if (/\s/.test(text[i])) continue;
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const rect = range.getBoundingClientRect();
    cells.push({
      letter: text[i],
      x: rect.left - box.left + 6,
      y: rect.top - box.top + rect.height * 0.5 + 6,
      width: rect.width,
      at: 0.11 + 0.75 * i / text.length + Math.random() * 0.11,
    });
  }
  ctx.font = `${Math.max(10, size * 0.74)}px "Fragment Mono"`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  el.classList.add("resolving");
  el.append(canvas);

  const start = performance.now();
  let last = -1;
  const stop = () => {
    canvas.remove();
    el.classList.remove("resolving");
    running.delete(el);
  };
  const draw = (timestamp: number) => {
    const elapsed = Math.max(0, timestamp - start);
    if (!canvas.isConnected || elapsed > duration) {
      stop();
      return;
    }
    const tick = Math.floor(elapsed / 36);
    if (tick === last) return;
    last = tick;
    const progress = elapsed / duration;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = paper;
    for (const cell of cells) {
      if (progress < cell.at) ctx.fillRect(cell.x - 1, cell.y - size * 0.5, cell.width + 2, size);
    }
    ctx.fillStyle = ink;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (progress >= cell.at) continue;
      const sign = decodeGlyphAt(cell.letter, i, elapsed);
      ctx.fillText(sign, cell.x + cell.width / 2, cell.y + size * 0.045, Math.max(3, cell.width));
    }
  };

  running.set(el, { draw, stop });
  draw(start);
}

export function decode(scope: HTMLElement, duration = 330) {
  const root = document.documentElement;
  if (root.classList.contains("transferring") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const theme = getComputedStyle(root);
  const ink = theme.getPropertyValue("--ink");
  const paper = theme.getPropertyValue("--paper");
  for (const el of scope.querySelectorAll<HTMLElement>("[data-decode]")) {
    reveal(el, duration, ink, paper);
  }
}

export function drawDecode(timestamp: number) {
  if (!running.size) return;
  for (const reveal of running.values()) reveal.draw(timestamp);
}

export function cancelDecode() {
  for (const reveal of running.values()) reveal.stop();
}
