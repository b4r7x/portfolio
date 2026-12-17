import { projectHref } from "../shared/project-url";
import { number, projects, total } from "../shared/projects";
import { indexLinks } from "./sections";

// Project slots come first in the scene sequence. Work shares its preview
// with the selected project, so only these four sections need their own.
const sections = ["top", "about", "form", "contact"];

function leaf(name: string, project = 0): number {
  const section = sections.indexOf(name);
  return section < 0 ? Math.max(0, project) : total + section;
}

function projectLinks(): string {
  const links = projects.map((project, i) =>
    `<a href="${projectHref(project.slug)}" data-open="${i}"><small>${number(i)}</small><span data-decode>${project.name}</span></a>`
  );
  return `<section><h2 class="eyebrow">Projects / ${number(total - 1)}</h2>${links.join("")}</section>`;
}

export function createIndexMenu(menu: HTMLElement) {
  const events = new AbortController();
  let selection = 0;

  function previewItem(event: Event): void {
    if (!(event.target instanceof Element)) return;
    const item = event.target.closest<HTMLAnchorElement>("#index a");
    if (!item) return;
    selection = item.dataset.open === undefined ? leaf(item.hash.slice(1) || "top") : Number(item.dataset.open);
  }

  function setOpen(open: boolean): void {
    menu.hidden = !open;
    document.documentElement.classList.toggle("menu", open);
    const button = document.getElementById("menu")!;
    button.setAttribute("aria-expanded", String(open));
    button.querySelector("b")!.textContent = open ? "-" : "+";
  }

  function showMenu(open: boolean, active: number, lastScene: string, previousIndex: number): void {
    if (open === !menu.hidden) return;
    setOpen(open);
    if (!open) return;

    selection = active >= 0 ? active : leaf(lastScene, previousIndex);
    menu.innerHTML = `<div>${indexLinks(active >= 0)}${projectLinks()}</div>`;
    const sectionHref = lastScene === "top" ? "/" : "#" + lastScene;
    for (const section of menu.querySelectorAll("section")) {
      section.querySelectorAll("a").forEach((link, i) => {
        const current = active >= 0
          ? link.dataset.open === String(active)
          : link.getAttribute("href") === sectionHref;
        if (current) link.setAttribute("aria-current", "page");
        link.style.setProperty("--track", String(i));
      });
    }
  }

  // The renderer owns the dwell time and retains the actual previous image.
  function indexFrame() {
    return {
      id: selection < total ? selection : 0,
      crossing: { a: selection, b: selection, u: 0 },
    };
  }

  menu.addEventListener("pointerover", previewItem, { signal: events.signal });
  menu.addEventListener("focusin", previewItem, { signal: events.signal });
  return {
    showMenu,
    indexFrame,
    dispose() {
      events.abort();
      if (!menu.hidden) setOpen(false);
    },
  };
}
