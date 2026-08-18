import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PROJECTS, type PortfolioProject, type RegistryEntry } from "../../shared/projects";
import { createCaseRegistry, type CaseRegistryHandle } from "./registry";

class TestElement {
  readonly dataset: Record<string, string> = {};
  private readonly attributes = new Map<string, string>();
  private readonly queries = new Map<string, TestElement>();
  children: TestElement[] = [];
  parentElement: TestElement | null = null;
  className = "";
  id = "";
  type = "";
  textContent = "";
  hidden = false;
  tabIndex = 0;
  scrollLeft = 0;
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  addEventListener(): void {}
  removeEventListener(): void {}
  query(selector: string, element: TestElement): this {
    this.queries.set(selector, element);
    return this;
  }
  querySelector(selector: string): TestElement | null {
    return this.queries.get(selector) ?? null;
  }
  append(...nodes: TestElement[]): void {
    for (const node of nodes) {
      node.parentElement = this;
      this.children.push(node);
    }
  }
  replaceChildren(...nodes: TestElement[]): void {
    this.children = [];
    this.append(...nodes);
  }
  // The controller only ever asks for the row buttons and the rolled locus
  // spans, so the match is by data attribute or by the single authored class.
  querySelectorAll(selector: string): TestElement[] {
    const matches: TestElement[] = [];
    const walk = (node: TestElement): void => {
      for (const child of node.children) {
        const hit = selector === "[data-registry-row]"
          ? child.dataset.registryRow !== undefined
          : child.className === selector.slice(1);
        if (hit) matches.push(child);
        walk(child);
      }
    };
    walk(this);
    return matches;
  }
}

class TestButton extends TestElement {}

const REGISTRY_IDS = [
  "#case-registry-detail", "#case-registry-name", "#case-registry-locus", "#case-registry-fields",
  "#case-registry-position", "#case-registry-status", "#case-registry-eyebrow",
  "#case-registry-title", "#case-registry-caption", "#case-registry-nav",
] as const;

function createHarness() {
  const root = new TestElement();
  const list = new TestElement();
  root.query("#case-registry-list", list);
  root.query("#case-registry-prev", new TestButton());
  root.query("#case-registry-next", new TestButton());
  for (const selector of REGISTRY_IDS) root.query(selector, new TestElement());
  const handle: CaseRegistryHandle = createCaseRegistry({
    root,
    reducedMotion: { matches: false },
    moveFocus: () => {},
  } as unknown as Parameters<typeof createCaseRegistry>[0]);
  return { root, list, handle };
}

// Group headers stay headers; each run of rows collapses to its length, so the
// whole rendered ledger reads as one alternating sequence.
function shape(list: TestElement): (string | number)[] {
  const out: (string | number)[] = [];
  for (const child of list.children) {
    if (child.dataset.registryGroup !== undefined) {
      out.push(child.textContent);
      continue;
    }
    const open = out.at(-1);
    if (typeof open === "number") out[out.length - 1] = open + 1;
    else out.push(1);
  }
  return out;
}

function project(slug: string): PortfolioProject {
  const found = PROJECTS.find((candidate) => candidate.slug === slug);
  if (found === undefined) throw new Error(`Unknown project: ${slug}`);
  return found;
}

function rows(list: TestElement): TestElement[] {
  return list.children.filter((child) => child.dataset.registryRow !== undefined);
}

function heads(list: TestElement): string[] {
  return rows(list).map((row) => row.children
    .find((child) => child.className === "case-view__registry-head")?.textContent ?? "");
}

describe("case registry rendering", () => {
  beforeEach(() => {
    vi.stubGlobal("HTMLElement", TestElement);
    vi.stubGlobal("HTMLButtonElement", TestButton);
    vi.stubGlobal("document", {
      createElement: (tag: string) => (tag === "button" ? new TestButton() : new TestElement()),
    });
    // Hover-capable, so the locus rolls bind exactly as they do on a desktop.
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("prints one header per tag run, counted from the data", () => {
    const harness = createHarness();
    harness.handle.render(project("nuke-skills"));

    expect(shape(harness.list)).toEqual([
      "PIPELINE · 06", 6, "LOOP · 09", 9, "DOCTRINE · 06", 6,
      "DAILY · 03", 3, "HELPER · 02", 2, "CORE · 01", 1,
    ]);
    expect(rows(harness.list)).toHaveLength(27);
    harness.handle.dispose();
  });

  it("groups the largest registry without dropping an entry", () => {
    const harness = createHarness();
    harness.handle.render(project("agent-skills"));

    expect(shape(harness.list)).toEqual([
      "REACT · 11", 11, "SLOP · 04", 4, "RELEASE · 05", 5,
      "GUARDS · 04", 4, "WRITE · 04", 4, "AUDIT · 03", 3,
    ]);
    expect(rows(harness.list)).toHaveLength(31);
    harness.handle.dispose();
  });

  it("renders flat and keeps the tag in the row when no tag repeats", () => {
    const harness = createHarness();
    harness.handle.render(project("diffgazer"));

    expect(shape(harness.list)).toEqual([5]);
    expect(rows(harness.list)[0]?.children.map((child) => child.className)).toEqual([
      "case-view__registry-plate", "case-view__registry-tag", "case-view__registry-head",
      "case-view__registry-leader", "case-view__registry-loc",
    ]);
    harness.handle.dispose();
  });

  it("drops the row tag once the header carries it", () => {
    const harness = createHarness();
    harness.handle.render(project("nuke-skills"));

    expect(rows(harness.list)[0]?.children.map((child) => child.className)).toEqual([
      "case-view__registry-plate", "case-view__registry-head",
      "case-view__registry-leader", "case-view__registry-loc",
    ]);
    harness.handle.dispose();
  });

  it("keeps row order identical to entry order in every registry", () => {
    for (const slug of ["diffgazer", "agent-skills", "nuke-skills"]) {
      const harness = createHarness();
      harness.handle.render(project(slug));

      const indices = rows(harness.list).map((row) => row.dataset.registryRow);
      expect(indices).toEqual(indices.map((_, index) => String(index)));
      harness.handle.dispose();
    }
  });

  it("gives a tag that reappears out of order its own header rather than reordering", () => {
    const source = project("diffgazer");
    if (source.registry === undefined) throw new Error("diffgazer lost its registry.");
    const entry = (tag: string, head: string): RegistryEntry => ({
      tag, head, title: `${head} title`, locus: "read-only", fields: [],
    });
    const harness = createHarness();
    harness.handle.render({
      ...source,
      registry: {
        ...source.registry,
        entries: [entry("A", "first"), entry("A", "second"), entry("B", "third"), entry("A", "fourth")],
      },
    });

    expect(shape(harness.list)).toEqual(["A · 02", 2, "B · 01", 1, "A · 01", 1]);
    expect(heads(harness.list)).toEqual(["first", "second", "third", "fourth"]);
    harness.handle.dispose();
  });

  it("hides the section and empties the list for a project without a registry", () => {
    const harness = createHarness();
    harness.handle.render(project("nuke-skills"));
    harness.handle.render(project("splitbrief"));

    expect(harness.root.hidden).toBe(true);
    expect(harness.list.children).toEqual([]);
    harness.handle.dispose();
  });
});
