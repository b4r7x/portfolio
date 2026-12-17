import { number, type RegistryEntry } from "../../shared/projects";
import type { Point, Survey } from "./survey";

type Chart = ReturnType<Survey["layout"]>;

function segment(g: CanvasRenderingContext2D, a: Point, b: Point, alpha: number, dashed = false) {
  g.globalAlpha = alpha;
  g.beginPath();
  g.moveTo(a.x, a.y);
  if (dashed) g.setLineDash([2, 4]);
  g.lineTo(b.x, b.y);
  g.stroke();
  if (dashed) g.setLineDash([]);
}

function link(g: CanvasRenderingContext2D, a: Point, b: Point, active: boolean) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  const ink = active ? 0.94 : 0.38;
  const bias = dx * dy > 0 ? 0.16 : -0.12;
  for (let j = 0; j <= length; j++) {
    const t = j / length;
    const swing = Math.sin(t * Math.PI) * bias + 0.003 * Math.sin(t * 34);
    const x = a.x + dx * t - dy * swing;
    const y = a.y + dy * t + dx * swing;
    g.globalAlpha = ink * (j % 3 ? 0.64 : 0.39);
    g.fillText(j % 9 === 2 ? "+" : j % 5 === 1 ? ":" : ".", x, y);
    if (j % 13 === 2 && length > 65) {
      g.globalAlpha = ink * 0.75;
      g.fillText(j % 2 ? "*" : "/", x + 3, y - 3);
      g.globalAlpha = ink * 0.45;
      g.fillText("+", x + 4, y - 6);
    }
  }
}

function paint(
  g: CanvasRenderingContext2D,
  chart: Chart,
  major: number,
  entries: readonly RegistryEntry[],
  tags: readonly string[],
  indexByHead: ReadonlyMap<string, number>,
) {
  const { nodes, perimeter } = chart;
  perimeter.forEach(({ tick, stem }, i) => {
    segment(g, tick, stem, 0.8);
    if (i === major) segment(g, stem, nodes[0], 0.46, true);
  });

  // Stronger links follow the declared dependencies. Faint tracks keep the
  // other members connected to their cluster, even for a sparse registry.
  const primary = entries[nodes[0].index].loads;
  nodes.forEach((node, i) => {
    const entry = entries[node.index];
    if (i && !primary?.includes(entry.head)) link(g, nodes[i > 6 ? i - 3 : 0], node, false);
    for (const head of entry.loads ?? []) {
      const target = indexByHead.get(head);
      if (target === undefined) continue;
      const visible = nodes.find(item => item.index === target);
      const to = visible ?? perimeter[tags.indexOf(entries[target].tag)].stem;
      link(g, node, to, node.selected || !!visible?.selected);
    }
  });

  for (const { x, y, size, selected } of nodes) {
    g.globalAlpha = selected ? 0.91 : 0.46;
    for (let k = 0; k < 22; k++) {
      const angle = k / 22 * (2 * Math.PI);
      const radius = size * (1.03 + 0.23 * Math.sin(angle * 3) ** 2);
      g.fillRect(x + Math.sin(angle) * radius, y + Math.cos(angle) * radius, k % 4 === 0 ? 1.36 : 0.73, 0.86);
    }
  }
}

export function skills(
  root: HTMLElement,
  entries: readonly RegistryEntry[],
  onPick: (index: number) => void,
  survey: Survey,
  signal: AbortSignal,
) {
  root.classList.add("ex-skills");
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d");
  canvas.ariaHidden = "true";
  root.appendChild(canvas);

  function button(label: string, name: string, className: string, index: number) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = className;
    element.textContent = label;
    element.setAttribute("aria-label", name);
    element.addEventListener("click", () => onPick(index), { signal });
    root.append(element);
    return element;
  }

  const tags = [...new Set(entries.map(entry => entry.tag))];
  const groups = tags.map(tag => entries.flatMap((entry, i) => entry.tag === tag ? [i] : []));
  const clusters = tags.map((tag, i) => button(tag, tag, "ex-tag", groups[i][0]));
  const nodes = entries.map((entry, i) => button(number(i), entry.head, "ex-node", i));
  const indexByHead = new Map(entries.map((entry, i) => [entry.head, i]));
  let current = 0;
  let pending = false;

  function draw() {
    pending = false;
    if (signal.aborted || !root.isConnected) return;
    const bounds = root.getBoundingClientRect();
    const { width, height } = bounds;
    if (!width || !height) return;
    const major = tags.indexOf(entries[current].tag);
    const chart = survey.layout(bounds, groups, major, current);
    const tone = getComputedStyle(root).getPropertyValue("--ink");
    function place(element: HTMLElement, point: Point) {
      element.style.left = (width / 2 + point.x).toFixed(2) + "px";
      element.style.top = (height / 2 + point.y).toFixed(2) + "px";
    }
    chart.perimeter.forEach(({ anchor }, i) => place(clusters[i], anchor));
    for (const node of chart.nodes) place(nodes[node.index], node);

    if (!g) return;
    const dpi = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = width * dpi;
    canvas.height = height * dpi;
    g.setTransform(dpi, 0, 0, dpi, width * dpi / 2, height * dpi / 2);
    g.lineWidth = 0.85;
    g.strokeStyle = g.fillStyle = tone;
    g.textBaseline = "middle";
    g.textAlign = "center";
    g.font = (width > 440 ? 10 : 8) + "px 'Fragment Mono'";
    paint(g, chart, major, entries, tags, indexByHead);
  }

  function setActive(index: number) {
    if (signal.aborted || !entries[index]) return;
    current = index;
    const tag = entries[current].tag;
    clusters.forEach((element, i) => element.setAttribute("aria-pressed", String(tags[i] === tag)));
    nodes.forEach((element, i) => {
      element.hidden = entries[i].tag !== tag;
      element.setAttribute("aria-pressed", String(i === current));
    });
    draw();
  }

  // Consume resize notifications at the next frame before interpolating
  // the projected sites. Only the reader's clock advances the map.
  const resize = new ResizeObserver(() => { pending = true; });
  const theme = new MutationObserver(draw);
  signal.addEventListener("abort", () => {
    theme.disconnect();
    resize.disconnect();
  }, { once: true });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  resize.observe(root);
  setActive(0);
  return { setActive, refresh() { if (pending) draw(); } };
}
