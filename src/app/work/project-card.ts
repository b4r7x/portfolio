import { buildProjectUrl } from "../../shared/case-route";
import { PROJECTS } from "../../shared/projects";

type Project = (typeof PROJECTS)[number];

type ProjectCardView = {
  readonly directoryLink: HTMLAnchorElement;
  readonly article: HTMLElement;
};

export function renderProjectCard(
  project: Project,
  projectIndex: number,
): ProjectCardView {
  const ordinal = String(projectIndex + 1).padStart(2, "0");
  const statusLine = `${project.year} / ${project.status}`;

  const directoryLink = document.createElement("a");
  directoryLink.href = `#project-${project.slug}`;
  directoryLink.dataset.directoryProject = project.slug;
  directoryLink.dataset.readoutPhrase = project.visual.phrase;
  directoryLink.dataset.readoutCaption = project.description;
  // The hover/focus scramble rewrites the name's textContent, so the row's
  // accessible name is pinned here and never flaps mid-decode — the same guard
  // bindGlyphRoll installs for the chrome's rolled labels.
  directoryLink.setAttribute("aria-label", `${ordinal} ${project.name}, ${statusLine}`);

  const position = document.createElement("span");
  position.className = "work-directory__index";
  position.textContent = ordinal;

  const name = document.createElement("strong");
  name.className = "work-directory__name";
  name.textContent = project.name;
  const leader = document.createElement("span");
  leader.className = "work-directory__leader";
  leader.setAttribute("aria-hidden", "true");
  const status = document.createElement("span");
  status.className = "work-directory__status";
  status.textContent = statusLine;
  directoryLink.append(position, name, leader, status);

  const article = document.createElement("article");
  article.className = "project";
  article.id = `project-${project.slug}`;
  article.dataset.project = project.slug;
  article.dataset.journey = "";

  const body = document.createElement("div");
  body.className = "project__body";
  body.dataset.journeyCopy = "";

  const open = document.createElement("a");
  open.className = "project__open";
  open.href = buildProjectUrl(project.slug).toString();
  open.dataset.caseTrigger = project.slug;

  const meta = document.createElement("p");
  meta.className = "project__meta";
  const serial = document.createElement("span");
  serial.textContent = `${String(projectIndex + 1).padStart(2, "0")} / ${String(PROJECTS.length).padStart(2, "0")}`;
  const year = document.createElement("span");
  year.textContent = project.year;
  const projectStatus = document.createElement("span");
  projectStatus.textContent = project.status;
  meta.append(serial, year, projectStatus);

  const title = document.createElement("h3");
  title.textContent = project.name;
  const description = document.createElement("p");
  description.className = "project__description";
  description.textContent = project.description;

  const facts = document.createElement("dl");
  facts.className = "project__preview-facts";
  for (const [term, value] of project.facts) {
    const fact = document.createElement("div");
    const factName = document.createElement("dt");
    factName.textContent = term;
    const detail = document.createElement("dd");
    detail.textContent = value;
    fact.append(factName, detail);
    facts.append(fact);
  }
  open.append(meta, title, description, facts);

  const actions = document.createElement("div");
  actions.className = "project__actions";
  const openLabel = document.createElement("a");
  openLabel.className = "project__open-label";
  openLabel.href = buildProjectUrl(project.slug).toString();
  openLabel.dataset.caseLabelTrigger = project.slug;
  openLabel.textContent = "Open project +";
  actions.append(openLabel);

  if (project.href !== null) {
    const source = document.createElement("a");
    source.className = "project__link";
    source.href = project.href;
    source.target = "_blank";
    source.rel = "noreferrer";
    source.textContent = "Source +";
    actions.append(source);
  }

  const stage = document.createElement("div");
  stage.className = "project__stage";
  stage.setAttribute("aria-hidden", "true");
  body.append(open, actions, stage);
  article.append(body);
  return { directoryLink, article };
}
