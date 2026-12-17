import { projectHref } from "../shared/project-url";
import { firstRelease, heading, number, projects, total, type PortfolioProject } from "../shared/projects";
import { manualSkills } from "./chapters";

function safe(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replace(/[^\x20-\x7EŁłóź→↗]/g, "-");
}

function source(project: PortfolioProject) {
  return `<div class="actions">
    ${project.slug === "specdivide" ? `<a class="action" href="${firstRelease.url}" target="_blank" rel="noreferrer" aria-label="SPECDIVIDE release ${firstRelease.label}">${firstRelease.label} ↗</a>` : ""}
    ${project.live ? `<a class="action" href="https://${project.live}" target="_blank" rel="noreferrer">${project.live} ↗</a>` : ""}
    <a class="action" href="${project.href}" target="_blank" rel="noreferrer">View source ↗</a>
  </div>`;
}

// Each category button points at its first entry. The passage arrows and
// the dial can then move between individual entries within that category.
function exhibitStops(project: PortfolioProject) {
  if (!project.registry) {
    return project.system.map((step, index) => ({
      tag: step.label.split(" / ")[1],
      index,
      name: step.title,
    }));
  }
  const { entries } = project.registry;
  return [...new Set(entries.map(entry => entry.tag))].map(tag => {
    const index = entries.findIndex(entry => entry.tag === tag);
    const name = project.slug === "diffgazer" ? entries[index].head : tag;
    return { tag, index, name };
  });
}

const exhibits = projects.map(exhibitStops);
const decisions = projects.map(project => [
  ...project.decisions.map((decision, index) => ({ name: decision.title, tag: number(index), index })),
  { name: "Limits", tag: "Limits", index: project.decisions.length },
]);

export function stationFor(i: number, page: number, pick: number) {
  if (page === 2) return pick;
  return exhibits[i].reduce((seat, stop, index) => pick >= stop.index ? index : seat, 0);
}

function stations(i: number, page: number) {
  const project = projects[i];
  if (page === 1 && project.slug === "agent-skills") return "";
  const stops = page === 2 ? decisions[i] : exhibits[i];
  const label = page === 2 ? "Decisions" : project.exhibit.label;
  const buttons = stops.map(({ tag, index, name }, k) =>
    `<button data-station="${index}" aria-label="${safe(name).replaceAll('"', "&quot;")}">
      <em>${number(k)}</em><b>${safe(tag)}</b><s aria-hidden="true"></s>
    </button>`);
  return `<div class="stations" role="group" aria-label="${label}" data-count="${stops.length}">
    ${buttons.join("")}
  </div>`;
}

export function contents(i: number, page: number) {
  const tabs = ["Overview", projects[i].exhibit.label, "Decisions", "Next case"];
  return `<nav class="chapters" aria-label="Project">
    ${tabs.map((name, k) => `<button aria-label="${name}" data-chapter="${k}" aria-current="${k === page}">
      <small>${number(k)}</small><span data-decode>${name}</span>
    </button>`).join("")}
  </nav>`;
}

function front(i: number) {
  const project = projects[i];
  const name = `<h1 data-decode>${project.name}</h1>`;
  const intro = `<p class="body" data-decode>${safe(project.intro)}</p>`;
  const facts = `<ul class="facts">${project.facts.map(fact => `<li>${safe(fact)}</li>`).join("")}</ul>`;
  const next = `<button data-enter="1" class="to-part">${project.exhibit.label}<span> ↓</span></button>`;
  return `<div class="paper facing">
    <div class="eyebrow"><span>${number(i)} / ${project.status}</span><b>${project.year}</b></div>
    ${name}${intro}${facts}
    <div class="pair">${source(project)}${next}</div></div>`;
}

function upcoming(next: number) {
  const project = projects[next];
  return `<div class="paper upcoming">
    <div class="eyebrow">Next case &nbsp; / &nbsp; ${number(next)}</div>
    <a class="" data-open="${next}" href="${projectHref(project.slug)}"><h1 data-decode>${project.name} →</h1></a>
    <p class="lead">${heading(next)}</p>
    <button class="continue" data-open="${next}"><span>Scroll to continue</span><i></i><span>↓</span></button>
  </div>`;
}

export function chapter(i: number, page: number) {
  if (page === 0) return front(i);
  if (page === 3) return upcoming((i + 1) % total);

  const project = projects[i];
  const label = `<div class="eyebrow"><span>${number(i)} / ${project.name}</span><b>${project.year}</b></div>`;
  const peaks = page === 1 && project.slug === "scrubline";
  const media = page === 1 && project.media.kind !== "figure";
  const browse = manualSkills(project, page)
    ? '<button type="button" class="browse" aria-controls="skill-directory" aria-expanded="false" data-browse><i aria-hidden="true"></i>Browse all</button>'
    : "";
  const pager = `<div class="pager"><button data-turn="-1" aria-label="Previous">←</button><span></span><button data-turn="1" aria-label="Next">→</button>${browse}</div>`;
  const fieldset = page === 1 && project.slug === "diffgazer" ? `<div class="report">
    <div>${project.registry.entries[0].fields.map((field, k) => `<button data-field="${k}">${field.label}</button>`).join("")}</div>
    <p class="finding"></p></div>` : "";
  return `<div class="paper reading">${label}
    <div class="chapter-label">${page === 1 ? project.exhibit.label : "Decisions"}</div>
    <div class="passage" aria-live="polite"></div>
    ${peaks ? "<div data-wave></div>" : ""}${fieldset}${pager}
  </div>${browse ? '<section id="skill-directory" aria-label="Browse entries" hidden></section>' : ""}${stations(i, page)}${media ? '<div id="exhibit"></div>' : ""}`;
}

export function formatFinding(body: string, decode: boolean) {
  return `<span${decode ? " data-decode" : ""}>${safe(body)}</span>`;
}

export function formatPassage(i: number, page: number, pick: number): string {
  const project = projects[i];
  let meta: string;
  let name: string;
  let detail: string;
  let note = "";
  if (page !== 1) {
    const decision = project.decisions[pick];
    meta = "Decisions / " + number(pick);
    name = decision?.title ?? "Limits";
    detail = decision?.detail ?? project.limits;
  } else if (project.registry) {
    const entry = project.registry.entries[pick];
    const finding = project.slug === "diffgazer";
    meta = entry.tag + " / " + (finding ? entry.status : entry.locus);
    name = entry.head;
    detail = entry.title;
    if (!finding) note = entry.fields[0].body;
  } else {
    const step = project.system[pick];
    meta = step.label + (step.seat ? " / " + step.seat : "");
    name = step.title;
    detail = step.detail;
  }
  return `<small>${safe(meta)}</small><h2 data-decode>${safe(name)}</h2>
    <p class="body">${safe(detail)}</p>${note ? `<p class="aside">${safe(note)}</p>` : ""}`;
}
