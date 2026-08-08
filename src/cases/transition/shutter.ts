const GLYPHS = "01<>/=+*#:.-";
const GLYPH_RULE = GLYPHS.repeat(48);

type ShutterPanel = {
  readonly node: HTMLElement;
  /* Off-screen start offset in percent; the exit continues through to the
     opposite side (-enter), so every blade passes through the frame. */
  readonly enter: number;
};

export type ShutterField = {
  /* Panels in close (slam) order. */
  readonly panels: readonly ShutterPanel[];
  /* Panels in reveal order — reading order on desktop so the hero corner
     uncovers first; mobile keeps the row over the machine band for last so
     the final shutter opens on it. */
  readonly release: readonly ShutterPanel[];
  readonly axis: "xPercent" | "yPercent";
};

type ShutterTheme = "light" | "dark";

export type ShutterFieldHandle = {
  mount(theme?: ShutterTheme): ShutterField;
  setReadout(text: string | null): void;
  hide(): void;
  dispose(): void;
};

/* Mobile rows release top, bottom, then the two middle rows — the 40svh
   machine band sits mid-viewport, so the band's heart is uncovered last. */
const ROW_RELEASE_ORDER = [0, 3, 1, 2];

export function createShutterField(): ShutterFieldHandle {
  const rows = window.matchMedia("(max-width: 52rem)");
  let field: HTMLDivElement | null = null;
  let readout: HTMLParagraphElement | null = null;

  const ensure = (): HTMLDivElement => {
    if (field === null) {
      field = document.createElement("div");
      field.className = "cut-shutter";
      field.setAttribute("aria-hidden", "true");
      readout = document.createElement("p");
      readout.className = "cut-shutter__readout";
      document.body.append(field);
    }
    return field;
  };

  return {
    mount(theme: ShutterTheme = "light"): ShutterField {
      const root = ensure();
      root.classList.toggle("cut-shutter--dark", theme === "dark");
      const horizontal = rows.matches;
      const count = horizontal ? 4 : 5;
      const share = 100 / count;
      const panels: ShutterPanel[] = [];
      root.replaceChildren();
      for (let index = 0; index < count; index += 1) {
        const node = document.createElement("div");
        node.className = "cut-shutter__panel";
        node.dataset.glyphs = GLYPH_RULE;
        if (horizontal) {
          node.style.top = `${index * share}%`;
          node.style.height = `calc(${share}% + 1px)`;
          node.style.left = "0";
          node.style.right = "0";
        } else {
          node.style.left = `${index * share}%`;
          node.style.width = `calc(${share}% + 1px)`;
          node.style.top = "0";
          node.style.bottom = "0";
        }
        root.append(node);
        /* Rows alternate their entry side so a mid-slam still reads as
           horizontal bands, never as shrunk desktop columns. */
        panels.push({ node, enter: horizontal && index % 2 === 1 ? 101 : -101 });
      }
      if (readout !== null) {
        readout.textContent = "";
        root.append(readout);
      }
      const release = horizontal
        ? ROW_RELEASE_ORDER.flatMap((index) => panels[index] === undefined ? [] : [panels[index]])
        : panels;
      return { panels, release, axis: horizontal ? "xPercent" : "yPercent" };
    },
    setReadout(text): void {
      if (readout !== null) readout.textContent = text ?? "";
    },
    hide(): void {
      field?.replaceChildren();
    },
    dispose(): void {
      field?.remove();
      field = null;
      readout = null;
    },
  };
}
