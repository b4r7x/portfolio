import { formStops } from "../shared/scene-stops";

const materials = [
  {
    label: "Glyphs",
    position: formStops[0],
    title: "After hours.",
    body: "I have a habit of turning small side projects into much bigger side projects. Most of them start as tools I want for myself.",
  },
  {
    label: "Points",
    position: formStops[1],
    title: "Coding with AI.",
    body: "These days I write code with AI. I also write tools for the agents I use, mostly to help them plan and review changes.",
  },
  {
    label: "Wire",
    position: formStops[2],
    title: "A new creative outlet.",
    body: "I used to sketch out ideas in FL Studio. These days I do it in code. Hit play up top and see what happens.",
  },
  {
    label: "Solid",
    position: formStops[3],
    title: "Let’s work together.",
    body: "I’m open to freelance projects. Send me a link, a rough sketch or a few lines about what you need.",
  },
] as const;

export function materialAt(position: number): number {
  let index = 0;
  while (index + 1 < materials.length && position > (materials[index].position + materials[index + 1].position) / 2) {
    index++;
  }
  return index;
}

export function passage(index: number): string {
  const { title, body } = materials[index];
  return `<h1 data-decode>${title}</h1><p class="body">${body}</p>`;
}

export function instruments(): string {
  const buttons = materials.map(({ label, position }) =>
    `<button data-position="${position}" aria-pressed="false">
    <canvas aria-hidden="true" width="100" height="100"></canvas><span>${label}</span></button>`).join("");
  return `<div class="materials">${buttons}</div>`;
}

function texture(context: CanvasRenderingContext2D, kind: number, angle: number) {
  context.save();
  context.clip();
  context.globalAlpha = 1;
  if (kind < 2) {
    const cell = kind === 1 ? 3.5 : 6.7;
    const glyphs = "+/X#@1*";
    context.font = '6.4px "Fragment Mono"';
    context.textAlign = "center";
    for (let i = -5; i <= 5; i++) {
      const y = cell * i + 1;
      for (let j = -5; j <= 5; j++) {
        const x = cell * (j + (i % 2) * 0.32);
        if (kind === 1) {
          context.beginPath();
          context.arc(x, y, 0.58 + 0.65 * 0.98, 0, Math.PI * 2);
          context.fill();
        } else {
          const index = Math.abs(Math.floor(i * 4 + j * 9 + angle * 4)) % glyphs.length;
          context.fillText(glyphs[index], x, y + 1);
        }
      }
    }
  } else if (kind === 3) {
    context.globalAlpha = 0.12 + 0.8 * 0.98;
    context.fillRect(-21, -21, 42, 42);
  }
  context.restore();
}

function crest(context: CanvasRenderingContext2D, kind: number, angle: number) {
  context.lineWidth = 0.85;
  context.beginPath();
  context.arc(0, 0, 15, Math.PI, 0);
  context.closePath();
  context.stroke();
  texture(context, kind, angle);
  context.globalAlpha = 0.9;
  if (kind === 2) {
    for (let j = 0; j < 7; j++) {
      const a = Math.PI + j / 7 * Math.PI;
      const b = a + Math.PI / 7;
      context.beginPath();
      context.moveTo(Math.cos(a) * 15, Math.sin(a) * 15);
      context.lineTo(j % 2 ? 7 : -7, 0);
      context.lineTo(Math.cos(b) * 15, Math.sin(b) * 15);
      context.stroke();
    }
  }
  context.beginPath();
  for (let j = 0; j < 5; j++) {
    for (let x = -18 + j; x <= 18 - j; x++) {
      const y = 2 + j * 3 + Math.sin(x * 0.26 + angle - j * 0.55) * 1.24;
      if (x === -18 + j) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
  }
  context.stroke();
}

// Each visit creates new canvases. Keep the paint key with their container
// so a departure never retains a detached section.
const painted = new WeakMap<HTMLElement, string>();

export function showSamples(position: number, reduced: boolean): void {
  const panel = document.querySelector<HTMLElement>(".materials");
  if (!panel) return;
  let segment = 0;
  while (segment < materials.length - 2 && position > materials[segment + 1].position) segment++;
  const start = materials[segment].position;
  const end = materials[segment + 1].position;
  const current = materialAt(position);
  const fraction = Math.max(0, Math.min(1, (position - start) / (end - start)));
  const progress = reduced ? 0 : Math.round(1000 * (segment + fraction));
  const dark = document.documentElement.dataset.theme === "black";
  const key = `${progress}.${dark}.${current}`;
  if (painted.get(panel) === key) return;
  painted.set(panel, key);

  panel.querySelectorAll("button").forEach((button, index) => {
    const pressed = String(current === index);
    if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
    const canvas = button.firstElementChild as HTMLCanvasElement;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.save();
    context.clearRect(0, 0, 100, 100);
    context.setTransform(2.2, 0, 0, 2.2, 50, 50);
    context.fillStyle = context.strokeStyle = dark ? "#e9e5dc" : "#1c1c1c";
    crest(context, index, 0.52 + progress * 0.0012);
    context.restore();
  });
}
