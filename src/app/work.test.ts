import { afterEach, expect, test, vi } from "vitest";
import { total } from "../shared/projects";
import { destinations, end, place } from "./journey";
import { preview, reach } from "./work";
import { workAt } from "../shared/scene-stops";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("every project fits between Form and Contact, including the last gallery stop", () => {
  for (const [section, position] of Object.entries(destinations)) expect(place(position)).toBe(section);
  for (let index = 0; index < total; index++) expect(place(workAt + index)).toBe("work");
  expect(place(end)).toBe("contact");

  const last = workAt + total - 1;
  for (const flight of [reach(last, end, 100), reach(end, last, 100)]) {
    expect(flight(695)?.u).toBeCloseTo(0.5);
    expect(flight(1290)?.u).toBe(1);
    expect(flight(1360)?.u).toBe(1);
    expect(flight(1400)).toBeUndefined();
  }
  // Contact opens on the deer, before the wolf transition.
  expect(reach(last, destinations.contact, 100)(900)).toBeUndefined();
});

function gallery(reduced = false) {
  const panel = new EventTarget();
  return preview(panel as HTMLElement, reduced, false);
}

test("reversing a partially filled project keeps the same pair on screen", () => {
  const work = gallery();
  work.present(1, 2, 0.4);
  work.settle(1, 2);
  expect(work.sample(2, 1, true, 1).bridge).toEqual({ a: 1, b: 2, mix: 0.4 });
  expect(work.sample(2.148, 1, true, 1).bridge?.mix).toBeCloseTo(0.2);
  expect(work.sample(2.3, 1, true, 1).bridge).toEqual({ a: 1, b: 2, mix: 0 });
  expect(work.sample(2.4, 1, true, 1).bridge).toBeUndefined();
  work.dispose();
});

test("a third project arrives through the nearer endpoint unless motion is reduced", () => {
  const work = gallery();
  work.present(1, 2, 0.7);
  work.settle(4, 5);
  expect(work.sample(5.11, 4, true, 4).bridge).toEqual({ a: 1, b: 2, mix: 1 });
  const crossing = work.sample(5.307, 4, true, 4).bridge;
  expect(crossing).toMatchObject({ a: 2, b: 4 });
  expect(crossing?.mix).toBeCloseTo(0.5);
  work.dispose();

  const reduced = gallery(true);
  reduced.present(1, 2, 0.7);
  reduced.settle(4, 5);
  expect(reduced.sample(5, 4, true, 4)).toMatchObject({ id: 4, bridge: undefined });
  reduced.dispose();
});

test("Work waits for intentional mouse movement but responds immediately to keyboard focus", () => {
  let now = 1000;
  class Link {
    dataset = { open: "3" };
    closest() { return this; }
    matches() { return true; }
  }
  vi.stubGlobal("Element", Link);
  vi.stubGlobal("window", { innerWidth: 1440, innerHeight: 900 });
  vi.stubGlobal("performance", { now: () => now });
  const panel = new EventTarget();
  const work = preview(panel as HTMLElement, false, false);
  function input(type: string, clientX = 600) {
    const event = Object.assign(new Event(type), { clientX, clientY: 400, pointerType: "mouse" });
    Object.defineProperty(event, "target", { value: new Link() });
    panel.dispatchEvent(event);
  }

  work.sample(0, 0, true, -1);
  input("pointerdown");
  input("pointermove");
  now = 1200;
  expect(work.sample(1.2, 0, true, -1).id).toBe(0);
  input("pointermove", 601);
  now = 1307;
  expect(work.sample(1.307, 0, true, -1).id).toBe(0);
  now = 1308;
  expect(work.sample(1.308, 0, true, -1).id).toBe(3);
  expect(work.sample(1.4, 1, true, -1).id).toBe(1);

  now = 1700;
  input("focusin");
  expect(work.sample(1.7, 1, true, -1).id).toBe(3);
  // Selecting the underlying stop can leave the scroll offset unchanged.
  work.settle(1, 1.8);
  expect(work.sample(1.8, 1, true, -1).id).toBe(1);
  work.dispose();
  work.sample(2, 2, true, -1);
  input("focusin");
  expect(work.sample(2.2, 2, true, -1).id).toBe(2);
});
