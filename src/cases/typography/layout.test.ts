import { afterEach, expect, it, vi } from "vitest";
import { projects } from "../../shared/projects";
import { formatPassage } from "../presentation";
import { createLayout } from "./layout";

afterEach(() => {
  vi.unstubAllGlobals();
});

// A two-line title and the deepest paragraph belong to different entries.
// Give the CSS columns fixed metrics so this exercises measurement across
// entries without depending on which fonts the test machine has installed.
function openDirectory() {
  const index = projects.findIndex(project => project.slug === "agent-skills");
  const project = projects[index];
  const first = formatPassage(index, 1, 0);
  const last = formatPassage(index, 1, project.registry!.entries.length - 1);
  const metrics = { heading: 51.2, body: 84.4 };
  const reservations = new Map<string, string>();
  const fonts = { status: "loaded", ready: Promise.resolve() };
  let queued: (() => void) | undefined;

  class Column {
    dataset = {};
    style = { setProperty: (key: string, value: string) => reservations.set(key, value) };
    innerHTML = "";
    children: Column[] = [];
    parent?: Column;
    setAttribute() {}
    append(child: Column) {
      this.children.push(child);
      child.parent = this;
    }
    remove() {
      if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this);
    }
    get firstElementChild() {
      return new Column();
    }
    getBoundingClientRect() {
      return { width: 360, height: 210 };
    }
    querySelectorAll(selector: string) {
      return this.children.map(sample => ({
        getBoundingClientRect() {
          if (selector === "h2" && sample.innerHTML === first) return { height: metrics.heading };
          if (selector === ".body" && sample.innerHTML === last) return { height: metrics.body };
          return { height: 12 };
        },
      }));
    }
  }

  vi.stubGlobal("document", { fonts, getElementById: () => null, createElement: () => new Column() });
  vi.stubGlobal("window", {
    requestIdleCallback(run: () => void) {
      queued = () => {
        queued = undefined;
        run();
      };
      return 1;
    },
    cancelIdleCallback() { queued = undefined; },
  });
  vi.stubGlobal("innerWidth", 1440);
  vi.stubGlobal("innerHeight", 900);
  vi.stubGlobal("devicePixelRatio", 2);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));

  const paper = new Column();
  const file = Object.assign(new Column(), {
    dataset: { project: project.slug, part: "0" },
    isConnected: true,
    querySelector: (selector: string) => {
      if (selector === ".paper.reading") return paper;
      if (selector === ".facing" && file.dataset.part === "0") return paper;
      return null;
    },
  });
  const layout = createLayout();
  function show(part: number) {
    file.dataset.part = String(part);
    layout.settleLeaf(file as unknown as HTMLElement);
  }
  show(0);
  return { show, file, paper, fonts, reservations, metrics, layout, pending: () => queued };
}

it("completes partially measured directories before the first entry appears", () => {
  const view = openDirectory();
  expect(view.reservations.size).toBe(0);
  view.pending()!();
  expect(view.file.children).toHaveLength(0);
  view.show(1);
  expect(view.reservations.get("--leaf-title")).toBe("52px");
  expect(view.reservations.get("--leaf-body")).toBe("85px");
  expect(view.paper.children).toHaveLength(0);
  expect(view.pending()).toBeUndefined();
});

it("discards cached row heights when a new font load finishes", () => {
  const view = openDirectory();
  view.show(1);
  expect(view.reservations.get("--leaf-title")).toBe("52px");
  view.fonts.ready = Promise.resolve();
  view.metrics.heading = 27.1;
  view.show(1);
  expect(view.reservations.get("--leaf-title")).toBe("28px");
});

it("does not requeue an idle measurement after disposal during font loading", async () => {
  const view = openDirectory();
  view.fonts.status = "loading";
  view.pending()!();
  view.layout.dispose();
  await view.fonts.ready;
  expect(view.pending()).toBeUndefined();
});
