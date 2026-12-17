import { projectHref } from "../shared/project-url";
import { heading, number, projects, total, type ProjectSlug } from "../shared/projects";
import { cameraAt } from "./journey";

const markers: Record<ProjectSlug, string> = {
  diffgazer: "[=|=]",
  specdivide: "[ / ]",
  "agent-skills": "o-*+o",
  "nuke-skills": "[ # ]",
  brokebot: "[._.]",
  scrubline: "((o))",
};

function projectLink(index: number, content: string, className: string): string {
  return `<a class="${className}" data-open="${index}" href="${projectHref(projects[index].slug)}">${content}</a>`;
}

function fact(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replace(/[^\x20-\x7EŁłóź→↗]/g, "-");
}

function summary(index: number): string {
  const project = projects[index];
  const link = projectLink(index, "Open project <span>+</span>", "action");
  const facts = project.facts.map(text => `<li>${fact(text)}</li>`).join("");
  return `<div class="eyebrow"><span>${number(index)} / ${number(total - 1)}</span><span>${project.year}</span></div>
    <h1 data-decode>${project.name}</h1>
    <p class="lead" data-decode>${heading(index)}</p><ul class="facts">${facts}</ul>${link}`;
}

export function picker(index: number): string {
  const rows = projects.map((project, i) => projectLink(i,
    `<small>${number(i)}</small><span class="item" data-decode>${project.name}</span><small class="year">${project.year}</small>
    <i aria-hidden="true">${markers[project.slug]}</i>`, i === index ? "pick selected" : "pick")).join("");
  return `<div class="paper wood-title" data-summary>${summary(index)}</div><div class="strip">${rows}</div>`;
}

export function markSelection(host: HTMLElement, index: number, focused: HTMLElement | null): void {
  // Only an arrow key moves focus. Tab can leave the row before the next
  // frame, and the summary action is replaced along with the project text.
  const follow = focused?.matches(":focus") ? focused : null;
  host.querySelectorAll(".pick").forEach((link, i) => {
    link.classList.toggle("selected", i === index);
    link.setAttribute("aria-current", String(i === index));
  });
  host.querySelector("[data-summary]")!.innerHTML = summary(index);
  if (follow) {
    const target = follow.matches(".pick") ? ".pick.selected" : "[data-summary] .action";
    host.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  }
}

function ramp(t: number): number {
  const u = Math.max(0, Math.min(t, 1));
  return u * u * (3 - 2 * u);
}

function morphAt(position: number): number {
  const enter = ramp((position - 6.08) / (6.85 - 6.08));
  const leave = ramp((cameraAt(position) - 11.13) / (11.95 - 11.13));
  return enter * (1 - leave);
}

function wolfAt(position: number): number {
  return ramp((cameraAt(position) - 12) / (13.55 - 12));
}

export interface Passage {
  from: number;
  u: number;
}

// A direct jump between a project and the wolf needs time to clear the
// outgoing silhouette. The same overlap threshold applies in both directions.
export function reach(from: number, to: number, start: number) {
  const overlap = Math.max(morphAt(from) * wolfAt(to), wolfAt(from) * morphAt(to)) > 0.04;
  const ms = overlap ? 1190 : Math.min(1070, 590 + 50 * Math.abs(from - to));
  return (now: number): Passage | undefined => {
    const progress = (now - start) / ms;
    if (progress > 1.085) return;
    return { from, u: ramp(progress) };
  };
}

interface Pair {
  a: number;
  b: number;
  mix: number;
}

interface Fade extends Pair {
  at: number;
  duration: number;
  end: number;
}

export function preview(panel: HTMLElement, reduced: boolean, coarse: boolean) {
  const listeners = new AbortController();
  const { signal } = listeners;
  let hover = -1;
  let hot = -1;
  let switchAt = 0;
  let lastPosition = -1;
  let previous = -1;
  let delay = 0;
  let exposed: Pair | undefined;
  let fading: Fade | undefined;

  function aim(index: number, ms: number) {
    if (index === hover) return;
    hover = index;
    switchAt = performance.now() + ms;
  }

  function peek(target: Element, ms: number) {
    if (!target.closest("[data-scene=work]") || panel.hidden || panel.inert) return;
    const link = target.closest<HTMLElement>(".pick");
    if (link) aim(Number(link.dataset.open), ms);
    else if (target.closest(".wood-title,.grip")) aim(hot, 0);
  }

  // Links can appear under a stationary mouse when entering Work. Only a
  // subsequent movement should start a preview.
  let px = -1;
  let py = -1;
  panel.addEventListener("pointerdown", event => {
    px = event.clientX;
    py = event.clientY;
  }, { signal });
  panel.addEventListener("pointerleave", () => aim(-1, 210), { signal });
  panel.addEventListener("pointermove", event => {
    if (coarse || event.pointerType !== "mouse" || panel.inert || event.buttons) return;
    if (px === event.clientX && py === event.clientY) return;
    px = event.clientX;
    py = event.clientY;
    if (px < 10 || py < 10 || px > window.innerWidth - 10 || py > window.innerHeight - 10) aim(-1, 180);
    else if (event.target instanceof Element) peek(event.target, 108);
  }, { signal });
  panel.addEventListener("focusin", event => {
    if (event.target instanceof Element && event.target.matches(":focus-visible")) peek(event.target, 0);
  }, { signal });

  function finish() {
    hover = hot = -1;
    switchAt = 0;
  }

  function cut() {
    finish();
    previous = -1;
    fading = undefined;
    exposed = undefined;
  }

  function present(a: number, b: number, mix: number) {
    exposed = { a, b, mix };
  }

  function choose(id: number, time: number) {
    if (previous === id) return;
    if (previous >= 0 && !reduced) {
      // Keep the last pair on the GPU. Swapping the indices would reverse
      // the fill order mid-transition and cause a visible cut.
      const pair = exposed;
      fading = undefined;
      if (pair && pair.a !== pair.b && pair.mix > 0.001 && pair.mix < 0.999) {
        const direct = id === pair.a || id === pair.b;
        const end = id === pair.a || (id !== pair.b && pair.mix < 0.5) ? 0 : 1;
        const duration = (direct ? 0.12 : 0.044) + Math.abs(end - pair.mix) * (direct ? 0.44 : 0.167);
        fading = { ...pair, end, duration, at: time };
      } else {
        const from = pair ? (pair.mix < 0.5 ? pair.a : pair.b) : previous;
        if (from !== id) {
          const duration = 0.415 + 0.041 * Math.abs(from - id);
          fading = { a: from, b: id, mix: 0, end: 1, at: time, duration };
        }
      }
    }
    previous = id;
  }

  function settle(id: number, time: number) {
    finish();
    if (!exposed) {
      cut();
      previous = id;
      return;
    }
    previous = exposed.a === id ? exposed.b : exposed.a;
    fading = undefined;
    choose(id, time);
  }

  function transition(time: number): Pair | undefined {
    if (!fading) return;
    const { a, b, mix, end, at, duration } = fading;
    const u = ramp((time - at) / duration);
    if (u >= 1) {
      const arrived = end ? b : a;
      fading = arrived === previous ? undefined
        : { a: arrived, b: previous, mix: 0, end: 1, at: time, duration: 0.394 };
    }
    return { a, b, mix: mix + (end - mix) * u };
  }

  function sample(time: number, position: number, inWork: boolean, detail: number) {
    const resting = Math.round(position);
    const distance = Math.abs(lastPosition - position);
    if (detail >= 0) {
      finish();
      choose(detail, time);
    } else if (!inWork) {
      cut();
    } else if (lastPosition < 0 || distance > 0.0003) {
      if (hot >= 0) choose(resting, time);
      finish();
      if (fading || (previous !== -1 && previous !== resting && distance > 0.65)) choose(resting, time);
      else previous = resting;
      delay = time + 0.115;
    } else if (time > delay && hover !== hot && performance.now() >= switchAt) {
      hot = hover;
      choose(hot < 0 ? resting : hot, time);
    }
    lastPosition = inWork ? position : -1;
    const id = detail >= 0 ? detail : hot >= 0 ? hot : resting;
    return { id, hot, bridge: transition(time) };
  }

  return { sample, cut, present, settle, dispose: () => listeners.abort() };
}
