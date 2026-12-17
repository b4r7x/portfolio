import type { Line } from "../../shared/lettering";

const excluded = "button,input,textarea,.patch,.pager,[data-wave],canvas,svg,[aria-hidden=true],.sr-only";

// CSS can wrap inside a hyphenated word, URL or long identifier. Search for
// a break only when the range spans rows, keeping the actual glyph advances.
export function rows(host: HTMLElement): Line[] {
  const lines: Line[] = [];
  const nodes = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let node: Node | null;
  while ((node = nodes.nextNode())) {
    const content = node.textContent;
    const el = node.parentElement;
    if (!content || !/\S/.test(content) || !el?.offsetWidth || el.closest(excluded)) continue;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.opacity === "0") continue;
    const font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(" ");
    const tracking = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    const colour = style.color;
    let start = 0;
    while (start < content.length) {
      while (start < content.length && /\s/.test(content[start])) start++;
      if (start === content.length) break;
      range.setStart(node, start);
      range.setEnd(node, content.length);
      const parts = range.getClientRects();
      if (!parts.length) break;
      let end = content.length;
      const top = parts[0].top;
      if (parts[parts.length - 1].top > top + 1) {
        let low = start + 1;
        while (low < end) {
          const mid = (low + end) >> 1;
          range.setStart(node, mid);
          range.setEnd(node, mid + 1);
          if (range.getBoundingClientRect().top > top + 1) end = mid;
          else low = mid + 1;
        }
      }
      range.setStart(node, start);
      range.setEnd(node, end);
      const rect = range.getBoundingClientRect();
      if (rect.width && rect.bottom >= 0 && rect.top <= innerHeight) {
        const raw = content.slice(start, end).trim().replace(/[ \n\t]+/g, " ");
        const text = style.textTransform === "uppercase" ? raw.toUpperCase() : raw;
        lines.push({
          el,
          x: rect.left,
          y: Math.round(rect.top),
          w: rect.width,
          h: rect.height,
          text,
          font,
          tracking,
          colour,
        });
      }
      start = end;
    }
  }
  return lines;
}
