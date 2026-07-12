import { buildProjectUrl } from "./case-routing";
import { PROJECTS } from "./data";

function requiredElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing element: #${id}`);
  return element;
}

export function renderProjectIndex(): void {
  const index = requiredElement("project-index");
  const directory = requiredElement("work-directory");
  const directoryLinks = PROJECTS.map((project, projectIndex) => {
    const link = document.createElement("a");
    link.href = `#project-${project.slug}`;
    link.dataset.directoryProject = project.slug;
    const position = document.createElement("span");
    position.textContent = String(projectIndex + 1).padStart(2, "0");
    const name = document.createElement("strong");
    name.textContent = project.name;
    const mode = document.createElement("span");
    mode.textContent = project.status;
    link.append(position, name, mode);
    return link;
  });
  const articles = PROJECTS.map((project) => {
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
    const year = document.createElement("span");
    year.textContent = project.year;
    const status = document.createElement("span");
    status.textContent = project.status;
    meta.append(year, status);

    const title = document.createElement("h3");
    title.textContent = project.name;
    const description = document.createElement("p");
    description.className = "project__description";
    description.textContent = project.description;

    const openLabel = document.createElement("span");
    openLabel.className = "project__open-label";
    openLabel.textContent = "Open project +";
    const facts = document.createElement("dl");
    facts.className = "project__preview-facts";
    for (const [term, value] of project.facts) {
      const fact = document.createElement("div");
      const name = document.createElement("dt");
      name.textContent = term;
      const detail = document.createElement("dd");
      detail.textContent = value;
      fact.append(name, detail);
      facts.append(fact);
    }
    open.append(meta, title, description, facts, openLabel);
    body.append(open);

    if (project.href !== null) {
      const actions = document.createElement("div");
      actions.className = "project__actions";
      const source = document.createElement("a");
      source.className = "project__link";
      source.href = project.href;
      source.target = "_blank";
      source.rel = "noreferrer";
      source.textContent = "Source +";
      actions.append(source);
      body.append(actions);
    }
    article.append(body);
    return article;
  });
  directory.replaceChildren(...directoryLinks);
  index.replaceChildren(...articles);
}
