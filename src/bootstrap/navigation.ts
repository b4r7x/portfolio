import { bar } from "../app/header";
import type { createIndexMenu } from "../app/index-menu";
import { destinations, type Section } from "../app/journey";
import type { createSections } from "../app/sections";
import { theme } from "../app/theme";
import type { Travel } from "../app/travel";
import type { preview } from "../app/work";
import type { Reader } from "../cases/reader";
import { acquireScrollLock, type PageScrollLock } from "../shared/page-scroll";
import { projectHref, readProject } from "../shared/project-url";
import { projects, total } from "../shared/projects";
import { workAt } from "../shared/scene-stops";

type NavigationOptions = {
  main: HTMLElement;
  page: HTMLElement;
  file: HTMLElement;
  dialog: HTMLElement;
  menu: HTMLElement;
  header: HTMLElement;
  sections: ReturnType<typeof createSections>;
  index: ReturnType<typeof createIndexMenu>;
  gallery: ReturnType<typeof preview>;
  reader: Reader;
  travel: Travel;
  attach: (root: HTMLElement) => void;
};

function sectionOf(id: string): Section {
  return Object.hasOwn(destinations, id) ? (id as Section) : "top";
}

export function createNavigation({
  main,
  page,
  file,
  dialog,
  menu,
  header,
  sections,
  index,
  gallery,
  reader,
  travel,
  attach,
}: NavigationOptions) {
  const events = new AbortController();
  const { signal } = events;
  const root = document.documentElement;
  const title = document.title;
  const state = reader.state;
  let readerLock: PageScrollLock | undefined;
  let menuLock: PageScrollLock | undefined;
  let focused: HTMLElement | null = null;
  const focusMenu = () => document.getElementById("menu")?.focus({ preventScroll: true });

  function showMenu(open: boolean) {
    if (open === !menu.hidden) return;
    reader.cancelLeaf();
    index.showMenu(open, state.active, sections.lastScene, sections.previousIndex);
    reader.media.setObscured(open);
    if (open) {
      menuLock = acquireScrollLock();
    } else {
      menuLock?.release();
      menuLock = undefined;
    }
    focusMenu();
    main.inert = open || state.active >= 0;
    dialog.inert = open;
  }

  function project(id: number, via: "link" | "next" | "history") {
    const item = projects[id];
    if (!item) return;
    const first = state.active < 0;
    const fromIndex = !menu.hidden;
    const flight = first && via === "link" && !fromIndex && sections.lastScene !== "work";
    showMenu(false);
    if (first) {
      focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      readerLock = acquireScrollLock();
      root.classList.add("reading-case");
      dialog.hidden = false;
      page.hidden = true;
      main.inert = true;
    }

    // One entry for the whole reading session. Advancing to the next project
    // replaces the detail entry, so Back always reaches the gallery.
    if (via !== "history") {
      const url = projectHref(item.slug);
      if (first) {
        history.replaceState({ at: id }, "", "/#work");
        history.pushState({ opened: true }, "", url);
      } else {
        history.replaceState(history.state, "", url);
      }
    }
    travel.move(workAt + id, flight);
    if (via === "history" || fromIndex || flight) gallery.cut();
    gallery.settle(id, performance.now() / 1000);
    document.title = item.name + " / " + title;
    if (first) bar(header, id, attach);
    header.querySelector(".close .pname")!.textContent = " / " + item.name;
    reader.open(id, via === "next");
    dialog.focus({ preventScroll: true });
    if (via !== "next") travel.pulse();
  }

  function closeProject(sectionChange = false) {
    const id = state.active;
    if (id < 0) return;
    reader.close();
    page.classList.remove("registering");
    root.classList.remove("reading-case");
    document.title = title;
    dialog.hidden = true;
    file.replaceChildren();
    attach(file);
    delete file.dataset.project;
    delete file.dataset.part;
    page.hidden = false;
    main.inert = false;
    travel.move(workAt + id);
    readerLock?.release();
    readerLock = undefined;
    gallery.settle(id, performance.now() / 1000);
    travel.pulse();
    bar(header, -1, attach);
    sections.reset();
    sections.paintPage("work", id);
    if (sectionChange) focusMenu();
    else {
      const target =
        focused?.isConnected && focused !== document.body && !focused.closest("[hidden]")
          ? focused
          : page.querySelector<HTMLElement>(".selected");
      target?.focus({ preventScroll: true });
      history.replaceState({ at: id }, "", "/#work");
    }
    focused = null;
  }

  function backToWork() {
    reader.cancelLeaf();
    showMenu(false);
    if (history.state?.opened) history.back();
    else closeProject();
  }

  function navigate(section: Section) {
    const fromIndex = !menu.hidden;
    showMenu(false);
    closeProject(true);
    history.replaceState(null, "", section === "top" ? "/" : "/#" + section);
    if (fromIndex) {
      // The renderer retains the last visible Index geometry. No page flight
      // should be drawn between that frame and the target.
      gallery.cut();
      travel.move(destinations[section]);
    } else travel.travel(destinations[section]);
  }

  function restore() {
    showMenu(false);
    const url = new URL(location.href);
    const id = readProject(url);
    if (id !== null && id >= 0) {
      history.replaceState(history.state, "", projectHref(projects[id].slug));
      project(id, "history");
      return;
    }
    const section = id === null ? sectionOf(url.hash.slice(1)) : "top";
    if (state.active >= 0) {
      closeProject(section !== "work");
      if (section === "work") return;
    }
    const at: unknown = history.state?.at;
    const target =
      section === "work" && typeof at === "number" && Number.isInteger(at) && projects[at]
        ? workAt + at
        : destinations[section];
    history.replaceState(history.state, "", section === "top" ? "/" : "/#" + section);
    travel.move(target);
  }

  function click(event: MouseEvent) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const target = event.target instanceof Element && event.target.closest<HTMLElement>("a,button");
    if (!target) return;
    const { open, close, position } = target.dataset;
    if (open !== undefined) {
      event.preventDefault();
      project(Number(open), state.active < 0 ? "link" : "next");
    } else if (close !== undefined) backToWork();
    else if (reader.click(target)) return;
    else if (position !== undefined) travel.travel(Number(position));
    else if (target.id === "menu") showMenu(menu.hidden);
    else if (target.id === "theme") {
      reader.cancelLeaf();
      theme(true);
    } else if (target instanceof HTMLAnchorElement) {
      const href = target.getAttribute("href");
      if (href !== "/" && !href?.startsWith("#") && !href?.startsWith("/#")) return;
      event.preventDefault();
      navigate(sectionOf(target.hash.slice(1)));
    }
  }

  function keydown(event: KeyboardEvent) {
    if (event.defaultPrevented || document.fullscreenElement) return;
    if (event.key === "Escape") {
      if (!menu.hidden) showMenu(false);
      else if (state.active >= 0 && !reader.closeDirectory()) backToWork();
      return;
    }
    if (!menu.hidden || event.altKey || event.metaKey || event.ctrlKey) return;
    if (
      event.target instanceof Element &&
      event.target.closest('input,video,[role="slider"],#player,#skill-directory')
    )
      return;
    const dir = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    if (state.active >= 0) reader.arrow(dir);
    else if (sections.lastScene === "work") {
      const id = (sections.previousIndex + dir + total) % total;
      sections.followKeyboard();
      // Hover can leave the destination at the same physical scroll offset.
      // In that case the gallery cannot detect a change from distance alone.
      if (Math.abs(travel.position() - workAt - id) < 0.002) gallery.settle(id, performance.now() / 1000);
      travel.move(workAt + id);
    }
  }

  window.addEventListener("popstate", restore, { signal });
  return {
    restore,
    // Let native links and keys work on the static page until the handoff.
    activate() {
      document.addEventListener("click", click, { signal });
      document.addEventListener("keydown", keydown, { signal });
    },
    openSelected: () => project(sections.previousIndex, "link"),
    next: () => project((state.active + 1) % total, "next"),
    dispose() {
      events.abort();
      menuLock?.release();
      readerLock?.release();
    },
  };
}

export type Navigation = ReturnType<typeof createNavigation>;
