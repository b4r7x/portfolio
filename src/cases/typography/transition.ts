import { decipher, measureRun, type CipherRun } from "../../shared/cipher";

// Unchanged runs and the live region stay native. Delays are relative to
// the first field that changes, including when only a finding changes.
const fields = [
  { selector: ".eyebrow > span", onset: 0, cipher: false },
  { selector: ".passage small", onset: 0, cipher: true },
  { selector: "h1,h2", onset: 9, cipher: true },
  { selector: ".body,.lead", onset: 66, cipher: true },
  { selector: ".aside", onset: 79, cipher: true },
  { selector: ".finding span", onset: 79, cipher: true },
  { selector: ".pager span", onset: 24, cipher: false },
];

const properties = [
  "font-family", "font-size", "font-style", "font-weight", "font-variant-numeric", "line-height",
  "letter-spacing", "word-spacing", "text-align", "text-transform", "text-wrap", "white-space",
  "overflow-wrap", "color",
];

function imprint(el: HTMLElement) {
  const copy = document.createElement("span");
  const box = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  copy.className = "leaf-ink";
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  copy.dataset.ink = el.dataset.ink ?? el.textContent ?? "";
  copy.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px`;
  for (const name of properties) copy.style.setProperty(name, style.getPropertyValue(name));
  if (style.clipPath !== "none") copy.style.clipPath = style.clipPath;

  // Keep the unitless leading. Reapplying a resolved fractional pixel
  // height can round the first baseline to a neighbouring device pixel.
  const leading = parseFloat(style.lineHeight) / parseFloat(style.fontSize);
  if (Number.isFinite(leading)) copy.style.lineHeight = String(Math.round(leading * 10000) / 10000);
  return { copy, opacity: Number(style.opacity) };
}

function capture(paper: HTMLElement, previous?: Map<string, HTMLElement>) {
  return fields.map(({ selector }) => {
    const el = paper.querySelector<HTMLElement>(selector);
    if (!el?.offsetWidth) return;

    // Behind the reveal edge the native line still has opacity 1. On
    // interruption carry forward the fragment that is actually visible.
    const ghost = previous?.get(selector);
    const opacity = ghost ? Number(getComputedStyle(ghost).opacity) : 0;
    const ink = getComputedStyle(el);
    if (ink.visibility === "hidden") return;
    const useGhost = opacity > 0.01 && (ink.clipPath !== "none" || opacity > Number(ink.opacity));
    return imprint(ghost && useGhost ? ghost : el);
  });
}

function animateFields(
  file: HTMLElement,
  paper: HTMLElement,
  next: HTMLElement,
  prior: ReturnType<typeof capture>,
  remnant: HTMLCanvasElement | null,
) {
  const old = new Map<string, HTMLElement>();
  const effects: Animation[] = [];
  const fade = (el: HTMLElement, from: number, to: number, delay: number, duration: number) => {
    effects.push(el.animate([{ opacity: from }, { opacity: to }], {
      duration,
      delay,
      fill: "both",
      easing: from > to ? "cubic-bezier(.42,0,.68,.49)" : "cubic-bezier(.23,.52,.33,1)",
    }));
  };

  // Collect all line geometry before mounting copies or starting fades.
  let first = Infinity;
  const lines = fields.map(({ selector, onset, cipher }, index) => {
    const el = next.querySelector<HTMLElement>(selector);
    if (!el?.offsetWidth) return;
    const was = prior[index];
    const changed = el.textContent !== was?.copy.dataset.ink;
    if (changed) first = Math.min(first, onset);
    const run = changed && cipher ? measureRun(el) : undefined;
    return { el, was, changed, selector, onset, run };
  });

  const runs: CipherRun[] = [];
  for (const line of lines) {
    if (!line) continue;
    const { el, was, changed, selector, onset, run } = line;
    if (!changed) {
      if (was && was.opacity < 0.99) fade(el, was.opacity, 1, 0, 180);
      continue;
    }

    // Let each old line finish before replacing it. The paragraph stays
    // readable while the title changes, and vice versa.
    const delay = onset - first;
    const release = was ? Math.round(96 * was.opacity) : 0;
    if (was && release > 2) {
      old.set(selector, was.copy);
      file.append(was.copy);
      fade(was.copy, was.opacity, 0, delay, release);
    }
    if (run) runs.push({ ...run, delay, release });
    else fade(el, 0, 1, delay + release, 207);
  }

  if (remnant) {
    remnant.dataset.last = "";
    old.set("unfinished", remnant);
    file.append(remnant);
    fade(remnant, 1, 0, 0, 99);
  }
  const cipher = decipher(file, runs, effects);
  if (!cipher) {
    for (const run of runs) fade(run.el, 0, 1, run.delay + run.release, 207);
  }
  if (!effects.length) return;
  if (paper !== next) {
    for (const button of next.querySelectorAll<HTMLElement>(".pair,.continue,.pager,.report > div")) {
      if (button.matches(".pager") && paper.querySelector(".pager")) continue;
      fade(button, 0, 1, 116, 221);
    }
  }

  file.setAttribute("data-f-leaf", "");
  const events = new AbortController();
  const stop = () => {
    events.abort();
    cipher?.dispose();
    for (const effect of effects) effect.cancel();
    for (const node of old.values()) node.remove();
    file.removeAttribute("data-f-leaf");
  };
  return { file, old, effects, events, stop, draw: cipher?.draw };
}

export function createTransition() {
  const avoid = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)");
  let sequence = 0;
  let playing: ReturnType<typeof animateFields>;

  function cancelLeaf() {
    sequence++;
    playing?.stop();
    playing = undefined;
  }

  function enabled(file: HTMLElement) {
    return !avoid.matches && !document.hidden && file.isConnected
      && !document.documentElement.matches(".menu,.transferring,.unfolding")
      && !file.matches(".registering,.unprinted") && typeof file.animate === "function";
  }

  // Capture before the reader changes the DOM. Only the most recent
  // capture can reveal its replacement after layout has settled.
  function turnLeaf(file: HTMLElement): () => void {
    const paper = file.querySelector<HTMLElement>(".paper");
    if (!paper || !enabled(file)) {
      cancelLeaf();
      return () => {};
    }
    const previous = playing?.file === file ? playing.old : undefined;
    const remnant = previous ? file.querySelector<HTMLCanvasElement>(".leaf-cipher:not([data-last])") : null;
    const prior = capture(paper, previous);
    const ticket = ++sequence;
    return () => {
      if (ticket !== sequence) return;
      cancelLeaf();
      const next = file.querySelector<HTMLElement>(".paper");
      if (!next || !enabled(file)) return;
      const current = animateFields(file, paper, next, prior, remnant);
      if (!current) return;
      playing = current;
      const options = { signal: current.events.signal };
      window.addEventListener("resize", cancelLeaf, options);
      window.addEventListener("pagehide", cancelLeaf, options);
      document.addEventListener("visibilitychange", cancelLeaf, options);
      avoid.addEventListener("change", cancelLeaf, options);
      const finish = () => {
        if (playing !== current) return;
        current.stop();
        playing = undefined;
      };
      void Promise.all(current.effects.map(effect => effect.finished)).then(finish, finish);
    };
  }

  return { turnLeaf, cancelLeaf, draw: () => playing?.draw?.(), dispose: cancelLeaf };
}
