import { number, type PortfolioProject, type RegistryEntry } from "../shared/projects";

function button(parent: HTMLElement, label: string, action: string, index: number) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.dataset[action] = String(index);
  parent.append(element);
  return element;
}

export function createCatalogue(file: HTMLElement) {
  const selections = new Map<PortfolioProject["slug"], number>();
  let reflow: (() => void) | undefined;

  function lastSkill(project: PortfolioProject) {
    return selections.get(project.slug) ?? 0;
  }

  function remember(project: PortfolioProject, index: number) {
    selections.set(project.slug, index);
  }

  function closeDirectory(restoreFocus = true) {
    if (!reflow) return false;
    reflow = undefined;
    const panel = file.querySelector<HTMLElement>("#skill-directory");
    if (!panel || panel.hidden) return false;
    const toggle = file.querySelector<HTMLButtonElement>("[data-browse]")!;
    const focused = panel.contains(document.activeElement);
    panel.hidden = true;
    panel.replaceChildren();
    panel.onclick = panel.onkeydown = null;
    toggle.setAttribute("aria-expanded", "false");
    if (restoreFocus && focused) toggle.focus({ preventScroll: true });
    return true;
  }

  // This replaces the reading column within its current stride. Giving the
  // directory a scroll range of its own would trap the way to Decisions.
  function browse(entries: readonly RegistryEntry[], pick: number, choose: (index: number) => void) {
    const panel = file.querySelector<HTMLElement>("#skill-directory")!;
    const toggle = file.querySelector<HTMLButtonElement>("[data-browse]")!;
    const groups = [...new Set(entries.map(row => row.tag))];
    let group = groups.indexOf(entries[pick].tag);
    const controls = document.createElement("div");
    const rows = document.createElement("div");
    const actions = document.createElement("div");
    controls.className = "directory-groups";
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "Categories");
    rows.className = "directory-rows";
    actions.className = "directory-actions";

    const filters = groups.map((tag, index) => button(controls, tag, "group", index));
    const back = button(actions, "←", "shift", -1);
    back.setAttribute("aria-label", "Previous entries");
    const counter = document.createElement("span");
    actions.append(counter);
    const next = button(actions, "→", "shift", 1);
    next.setAttribute("aria-label", "Next entries");
    button(actions, "Close ×", "return", 0);
    toggle.setAttribute("aria-expanded", "true");
    panel.replaceChildren(controls, rows, actions);
    panel.hidden = false;

    let height = 0;
    let capacity = 1;
    let page = 0;

    function select(index: number, item?: number, shift = 0) {
      group = (index + groups.length) % groups.length;
      const keys = entries.flatMap((entry, k) => entry.tag === groups[group] ? [k] : []);
      const pages = Math.ceil(keys.length / capacity);
      page = shift
        ? (page + shift + pages) % pages
        : Math.floor(Math.max(0, keys.indexOf(item ?? -1)) / capacity);
      const visible = keys.slice(page * capacity, (page + 1) * capacity);
      filters.forEach((filter, i) => filter.setAttribute("aria-pressed", String(i === group)));
      rows.style.setProperty("--lines", String(Math.max(visible.length, Math.floor(height / 47))));
      rows.replaceChildren();

      for (const [order, key] of visible.entries()) {
        const row = button(rows, entries[key].head, "skill", key);
        row.style.setProperty("--order", String(order));
        row.setAttribute("aria-current", String(key === pick));
        const code = document.createElement("small");
        code.textContent = number(key);
        row.prepend(code);
      }
      back.hidden = next.hidden = pages === 1;
      const range = visible.length > 1 ? "–" + number(visible[visible.length - 1]) : "";
      counter.textContent = number(visible[0]) + range + " / " + entries.length;
    }

    panel.onclick = event => {
      const target = (event.target as Element).closest("button");
      if (!target) return;
      const data = target.dataset;
      if (data.skill !== undefined) choose(Number(data.skill));
      else if (data.group !== undefined) select(Number(data.group));
      else if (data.shift !== undefined) select(group, undefined, Number(data.shift));
      else closeDirectory();
    };
    panel.onkeydown = event => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        event.stopPropagation();
        select(group + (event.key === "ArrowRight" ? 1 : -1));
        filters[group].focus({ preventScroll: true });
      }
    };

    // Preserve the focused entry when a rotation changes the row capacity.
    function resize() {
      const space = rows.getBoundingClientRect().height;
      const perPage = Math.max(1, Math.floor(space / 44));
      if (capacity === perPage && height === space) return;
      const focused = rows.contains(document.activeElement)
        ? (document.activeElement as HTMLElement).dataset.skill
        : undefined;
      const anchor = focused ?? rows.querySelector<HTMLElement>("[data-skill]")?.dataset.skill;
      height = space;
      capacity = perPage;
      select(group, anchor === undefined ? pick : Number(anchor));
      if (focused) rows.querySelector<HTMLElement>(`[data-skill="${focused}"]`)?.focus({ preventScroll: true });
    }
    reflow = resize;
    resize();
    filters[group].focus({ preventScroll: true });
  }

  return { lastSkill, remember, browse, closeDirectory, resizeDirectory: () => reflow?.() };
}
