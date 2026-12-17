import { number, total } from "../shared/projects";
import { patched, wolfAt } from "../shared/scene-stops";
import { instruments, materialAt, passage } from "./form";
import { destinations, type Section } from "./journey";
import { createTextTransition } from "./text-transition";
import { markSelection, picker } from "./work";

const email = "mailto:bartoszwojtczak99@gmail.com";
const sections = Object.keys(destinations) as Section[];
const labels: Record<Section, string> = {
  top: "Home",
  about: "About",
  form: "Form",
  work: "Work",
  contact: "Contact",
};

function href(section: Section, fromProject = false): string {
  // A fragment alone would keep ?project=… when the link opens in another tab.
  return section === "top" ? "/" : (fromProject ? "/#" : "#") + section;
}

export function barLinks(): string {
  const links = sections.slice(1).map((id, i) =>
    `<a href="${href(id)}"><small>${number(i)}</small> ${labels[id]}</a>`
  );
  return `<nav class="mini">${links.join("")}</nav>`;
}

export function indexLinks(fromProject: boolean): string {
  const links = sections.map((id, i) =>
    `<a href="${href(id, fromProject)}"><small>${number(i - 1)}</small><span data-decode>${labels[id]}</span></a>`
  );
  return `<section><h2 class="eyebrow">Sections / ${number(sections.length - 1)}</h2>${links.join("")}</section>`;
}

function farewell(terrainUrl: string): string {
  return `<h1>Contact</h1>
    <div class="patch">
      <div class="page__diff">
        <button data-position="${destinations.contact}" aria-pressed="true">--- a/deer</button>
        <button data-position="${wolfAt}" aria-pressed="false">+++ b/wolf</button>
      </div>
      <p class="status" aria-live="polite">unstaged change</p>
    </div>
    <div class="direct">
      <a href="${email}">Email ↗</a>
      <a href="https://github.com/b4r7x" target="_blank" rel="noreferrer">GitHub ↗</a>
      <a href="/">Back to top ↑</a>
    </div>
    <p class="credit"><a href="${terrainUrl}" target="_blank" rel="noreferrer">Terrain ↗</a></p>`;
}

// Keep the buttons usable even when the graphics context is unavailable.
export function stamp(page: number, reduced: boolean) {
  const patch = document.querySelector<HTMLElement>("#page .patch");
  if (!patch) return;

  const progress = patched(page);
  const amount = reduced ? Number(progress >= 0.5) : progress;
  const completion = String(amount);
  if (patch.style.getPropertyValue("--completion") === completion) return;

  patch.style.setProperty("--completion", completion);
  patch.querySelectorAll("button").forEach((button, index) => {
    button.setAttribute("aria-pressed", String(index === 0 ? amount < 0.5 : amount >= 0.5));
  });
  const status = patch.querySelector(".status");
  const text = amount === 1 ? "patch applied cleanly" : "unstaged change";
  if (status && status.textContent !== text) status.textContent = text;
}

function story(section: Exclude<Section, "work">, terrainUrl: string, material: number): string {
  let content: string;
  switch (section) {
    case "top":
      content = `<h1 data-decode>I’m Bartek.</h1>
      <p class="body">${document.querySelector("#fallback .intro")!.innerHTML}</p>
      <a href="#work" class="action">Selected work <span>${number(total - 1)} ↗</span></a>`;
      break;
    case "about": {
      content = `<h1 data-decode>About me</h1>
      <p class="body">${document.querySelector("#fallback .bio")!.innerHTML}</p>
      ${document.querySelector("#fallback .skills")!.outerHTML}`;
      break;
    }
    case "form":
      content = `<div class="form-copy">${passage(material)}</div>
      <a class="action" href="${email}">Email me ↗</a>
      ${instruments()}`;
      break;
    case "contact":
      content = farewell(terrainUrl);
      break;
  }
  return `<div class="paper story">${content}</div>`;
}

export function createSections(page: HTMLElement, header: HTMLElement, terrainUrl: string) {
  const text = createTextTransition(page);
  let lastScene: Section | "" = "";
  let previousIndex = -1;
  let material = -1;
  let keyboardFocus: HTMLElement | null = null;

  function followKeyboard() {
    keyboardFocus = page.querySelector(".pick.selected:focus, [data-summary] .action:focus");
  }

  function paintPage(name: Section, index: number, position: number = destinations[name], flight = false): void {
    const focused = keyboardFocus;
    keyboardFocus = null;
    const nextMaterial = name === "form" ? materialAt(position) : -1;
    if (name === lastScene) {
      if (name === "form" && material !== nextMaterial) {
        material = nextMaterial;
        const copy = page.querySelector<HTMLElement>(".form-copy")!;
        text.change(copy, () => { copy.innerHTML = passage(material); });
      }
      if (name === "work" && index !== previousIndex) {
        previousIndex = index;
        const summary = page.querySelector<HTMLElement>("[data-summary]")!;
        text.change(summary, () => markSelection(page, index, focused), flight);
      }
      return;
    }
    const render = () => {
      lastScene = name;
      previousIndex = index;
      material = nextMaterial;
      page.dataset.scene = name;
      page.innerHTML = name === "work" ? picker(index) : story(name, terrainUrl, material);
      if (name === "work") page.querySelector(".selected")?.setAttribute("aria-current", "true");
    };
    if (lastScene) text.change(page, render, flight);
    else render();
    for (const link of header.querySelectorAll('a[href^="#"],a[href="/"]')) {
      link.setAttribute("aria-current", String(link.getAttribute("href") === href(name)));
    }
  }

  return {
    paintPage,
    text,
    followKeyboard,
    get lastScene() { return lastScene; },
    get previousIndex() { return previousIndex; },
    reset() {
      text.stop();
      lastScene = "";
      previousIndex = -1;
      keyboardFocus = null;
    },
  };
}
