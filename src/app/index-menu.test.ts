import { afterEach, expect, test, vi } from "vitest";
import { total } from "../shared/projects";
import { createIndexMenu } from "./index-menu";

class Link {
  constructor(readonly hash: string, readonly dataset: { open?: string } = {}) {}
  closest() { return this; }
}

function mountIndex() {
  const attributes = new Map<string, string>();
  const button = {
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    querySelector: () => ({ textContent: "" }),
  };
  vi.stubGlobal("Element", Link);
  vi.stubGlobal("document", {
    documentElement: { classList: { toggle() {} } },
    getElementById: () => button,
  });
  const menu = Object.assign(new EventTarget(), { hidden: true, innerHTML: "", querySelectorAll: () => [] });
  const index = createIndexMenu(menu as unknown as HTMLElement);
  return {
    ...index,
    expanded: () => attributes.get("aria-expanded"),
    links: () => Array.from(menu.innerHTML.matchAll(/href="([^"]+)"/g), match => match[1]),
    preview(type: "focusin" | "pointerover", link: Link) {
      const event = new Event(type);
      Object.defineProperty(event, "target", { value: link });
      menu.dispatchEvent(event);
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test("the Index opens on the selected Work project and resets to the active reader when reopened", () => {
  const index = mountIndex();
  index.showMenu(true, -1, "work", 4);
  expect(index.expanded()).toBe("true");
  expect(index.indexFrame().id).toBe(4);
  index.preview("focusin", new Link("#about"));
  expect(index.indexFrame().crossing.b).toBe(total + 1);
  index.showMenu(false, -1, "work", 4);
  expect(index.expanded()).toBe("false");
  index.showMenu(true, 2, "work", 4);
  expect(index.indexFrame().id).toBe(2);
  index.dispose();
  expect(index.expanded()).toBe("false");
});

test("pointer and keyboard previews target the selected row until disposed", () => {
  const index = mountIndex();
  index.showMenu(true, -1, "top", -1);
  index.preview("pointerover", new Link("#about"));
  expect(index.indexFrame().crossing.b).toBe(total + 1);
  const project = new Link("", { open: "3" });
  index.preview("focusin", project);
  expect(index.indexFrame()).toEqual({ id: 3, crossing: { a: 3, b: 3, u: 0 } });

  index.preview("focusin", new Link(""));
  expect(index.indexFrame().crossing.b).toBe(total);
  index.dispose();
  index.preview("pointerover", project);
  expect(index.indexFrame().crossing.b).toBe(total);
});

test("copying a section link from an open project leaves the reader route behind", () => {
  const index = mountIndex();
  index.showMenu(true, -1, "work", 2);
  const pageLinks = index.links();
  expect(pageLinks.slice(0, 5)).toEqual(["/", "#about", "#form", "#work", "#contact"]);
  index.showMenu(false, -1, "work", 2);
  index.showMenu(true, 2, "work", 2);
  const readerLinks = index.links();
  const base = "https://example.test/?project=agent-skills";
  expect(readerLinks.slice(0, 5).map(link => new URL(link, base).href)).toEqual([
    "https://example.test/", "https://example.test/#about", "https://example.test/#form",
    "https://example.test/#work", "https://example.test/#contact",
  ]);
  expect(readerLinks.slice(5)).toEqual(pageLinks.slice(5));
  index.dispose();
});
