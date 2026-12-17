import { decipher } from "../shared/cipher";
import { print, types } from "../shared/lettering";
import { measurePassage } from "./text-transition";

function ease(start: number, end: number, time: number): number {
  const u = Math.min(1, Math.max(0, (time - start) / (end - start)));
  return u * u * (3 - 2 * u);
}

// Measure the destination only after navigation has laid out its real text.
// The Index rows dissolve where they were. Nothing travels between columns.
function arrival(host: HTMLElement) {
  const effects: Animation[] = [];
  const cipher = decipher(host, measurePassage(host, 213), effects);
  return {
    draw: () => cipher?.draw(),
    dispose() {
      for (const effect of effects) effect.cancel();
      cipher?.dispose();
    },
  };
}

function measureRow(link: HTMLAnchorElement) {
  const inset = getComputedStyle(link).clipPath.match(/inset\(\S+ ([.\d]+)%/);
  const matrix = getComputedStyle(link, "::after").transform;
  return {
    link,
    rect: link.getBoundingClientRect(),
    text: inset ? 1 - Number(inset[1]) * 0.01 : 1,
    rule: matrix === "none" ? 1 : new DOMMatrixReadOnly(matrix).a,
  };
}

function captureTransfer(menu: HTMLElement, link: HTMLAnchorElement) {
  const root = document.documentElement;
  const copy = types(menu);
  const label = link.querySelector("span");
  if (!copy.some(line => line.el === label)) return;

  // A click can arrive while a row is still being revealed. Freeze both
  // the clip of its text and the scale of its underline before navigation.
  const rows = Array.from(menu.querySelectorAll("a"), measureRow);
  const bounds = new Map(rows.map(row => [row.link, row]));
  const selected = bounds.get(link)!.rect;
  const { innerWidth: width, innerHeight: height } = window;
  const lines = copy.map(line => {
    const anchor = line.el.closest("a");
    const fade = line.el === label ? 0.246 : 0.162 + 0.087 * Math.abs(line.y - selected.y) / height;
    return { line, fade, clip: anchor && bounds.get(anchor) };
  });

  const canvas = document.createElement("canvas");
  canvas.className = "transfer";
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");
  if (!context) return;
  const ratio = Math.min(window.devicePixelRatio, 2);
  const rightColumn = selected.x > width * 0.46 && menu.getBoundingClientRect().width > 0
    && rows.every(row => row.rect.x >= width * 0.45);
  const left = rightColumn ? Math.floor(width * 0.429) : 0;
  canvas.width = (width - left) * ratio;
  canvas.height = height * ratio;
  if (left) {
    canvas.style.left = left + "px";
    canvas.style.width = width - left + "px";
  }
  context.scale(ratio, ratio);
  context.translate(-left, 0);
  document.body.append(canvas);
  root.classList.add("transferring", "unfolding");
  const ink = getComputedStyle(root).getPropertyValue("--ink");
  let stamp: number | undefined;
  let seconds = 0;
  let heading: HTMLElement | null = null;
  let incoming: ReturnType<typeof arrival> | undefined;

  const paint = () => {
    if (seconds > 0.25) root.classList.remove("unfolding");
    root.style.setProperty("--arrival", String(ease(0.26, 0.504, seconds)));
    incoming?.draw();
    if (seconds >= 0.275) {
      if (canvas.isConnected) canvas.remove();
      return;
    }
    context.clearRect(0, 0, width, height);
    context.strokeStyle = ink;
    for (const { rect, rule } of rows) {
      const distance = Math.abs(rect.y - selected.y) / height;
      const part = ease(0.02 + 0.047 * distance, 0.208 + 0.06 * distance, seconds);
      if (part >= 1) continue;
      context.globalAlpha = (1 - part) * 0.39;
      context.beginPath();
      context.moveTo(rect.x, rect.bottom - 0.5);
      context.lineTo(rect.x + rule * (1 - part) * rect.width, rect.bottom - 0.5);
      context.stroke();
    }
    for (const { line, fade, clip } of lines) {
      context.globalAlpha = 1 - ease(0.014, fade, seconds);
      if (context.globalAlpha < 0.001) continue;
      if (clip && clip.text < 0.999) {
        const { x, y, width, height } = clip.rect;
        context.save();
        context.beginPath();
        context.rect(x, y, width * clip.text, height);
        context.clip();
        print(context, line);
        context.restore();
      } else {
        print(context, line);
      }
    }
    context.globalAlpha = 1;
  };

  paint();
  return {
    update(nowMs: number): boolean {
      if (stamp !== undefined) seconds += Math.min(0.04, Math.max(0, (nowMs - stamp) * 0.001));
      stamp = nowMs;
      if (seconds > 0.63 || window.innerWidth !== width || window.innerHeight !== height || !menu.hidden) return false;
      // The first frame after the click sees the destination DOM, including
      // a newly mounted reader. Cancel if a subsequent route replaces it.
      if (!incoming) {
        const host = document.querySelector<HTMLElement>("#case-view:not([hidden]) #case") ?? document.getElementById("page");
        heading = host?.querySelector("h1") ?? null;
        if (!host || !heading) return false;
        incoming = arrival(host);
      }
      if (heading && !heading.isConnected) return false;
      paint();
      return true;
    },
    dispose() {
      incoming?.dispose();
      canvas.remove();
      canvas.width = 0;
      root.classList.remove("transferring", "unfolding");
      root.style.removeProperty("--arrival");
    },
  };
}

export function linkIndex(menu: HTMLElement) {
  const events = new AbortController();
  const capture = { capture: true, signal: events.signal };
  let transfer: ReturnType<typeof captureTransfer>;

  function cancel(): void {
    transfer?.dispose();
    transfer = undefined;
  }

  window.addEventListener("keydown", event => {
    if (event.key === "Tab" || event.key === "Escape") cancel();
  }, capture);
  window.addEventListener("popstate", cancel, { signal: events.signal });
  // The navigation listener hides the Index in the bubble phase.
  document.addEventListener("click", event => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (document.documentElement.classList.contains("unfolding") && target.closest("#page,#case")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || event.button !== 0) return;
    if (target.closest("#theme,#menu")) cancel();
    const link = target.closest<HTMLAnchorElement>("#index a");
    if (!link || menu.hidden) return;
    cancel();
    transfer = captureTransfer(menu, link);
  }, capture);

  return {
    update(nowMs: number) {
      if (transfer && !transfer.update(nowMs)) cancel();
    },
    dispose() {
      events.abort();
      cancel();
    },
  };
}
