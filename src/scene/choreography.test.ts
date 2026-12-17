import { expect, test } from "vitest";
import { choreography, scree } from "./choreography";
import { Scene } from "./geometry/coordinates";

const work = { scene: "work", page: 7.9, detail: false, t: 0 } as const;
const index = (b: number, t: number) => ({
  ...work, scene: "index" as const, t, crossing: { a: 1, b, u: 1 },
});

test("travelling both ways reaches all eleven landscapes without a blend at a stop", () => {
  const shot = choreography(false);
  const stops: [number, Scene][] = [
    [0, Scene.Lake], [1.55, Scene.Choir], [2.91, Scene.Form],
    [6.9, Scene.Beacon], [7.9, Scene.Peaks], [8.9, Scene.Forest],
    [9.9, Scene.Wave], [10.9, Scene.Hollow], [11.9, Scene.Tram],
    [13.08, Scene.Return], [14.39, Scene.Tracks],
  ];
  for (const [page, id] of [...stops, ...stops.slice().reverse()]) {
    expect(shot({ ...work, page }).cut).toEqual({ a: id, b: id, u: 0 });
  }
});

test("Work previews stay inside the gallery and a navigation leg starts at its actual source", () => {
  const shot = choreography(false);
  const preview = { ...work, crossing: { a: 2, b: 4, u: 0.6 } };
  expect(shot(preview).cut).toEqual({ a: Scene.Forest, b: Scene.Hollow, u: 0.6 });
  for (const page of [6.89974, 11.90043]) {
    expect(shot({ ...preview, page }).cut).toEqual(shot(preview).cut);
  }
  expect(shot({ ...preview, page: 6.5 }).cut).toMatchObject({ a: Scene.Form, b: Scene.Beacon });
  expect(shot({ ...preview, leg: { from: 1.55, u: 0.25 } }).cut)
    .toEqual({ a: Scene.Choir, b: Scene.Hollow, u: 0.25 });
});

test("Index retains a partial image, skips fleeting hovers and picks up an interrupted transition", () => {
  const shot = choreography(false);
  const partial = { ...work, crossing: { a: 1, b: 2, u: 0.3 } };
  shot(partial);
  expect(shot(index(1, 0.01)).passage).toEqual([0, 1, 0, 0]);
  expect(shot(index(3, 0.02)).id).toBe(Scene.Peaks);
  expect(shot(index(2, 0.05)).id).toBe(Scene.Peaks);
  expect(shot(index(2, 0.13)).id).toBe(Scene.Peaks);
  const forest = shot(index(2, 0.14));
  expect(forest.id).toBe(Scene.Forest);
  expect(forest.passage).toEqual([0, 1, 0, 0]);

  const exit = shot({ ...partial, t: 0.16 });
  expect(exit.passage).toEqual([0, 1, 0, 0]);
  const resumed = shot({ ...partial, t: 10 });
  expect(resumed.passage[0]).toBeGreaterThan(0);
  expect(resumed.passage[0]).toBeLessThan(0.04);
  expect(resumed.passage[1]).toBe(0);
  for (let i = 1; i < 40; i++) shot({ ...partial, t: 10 + i * 0.03 });
  expect(shot({ ...partial, t: 11.2 }).passage).toEqual([1, 0, 0, 0]);
});

test("reduced motion cuts directly to the chosen subject, including Index and the patch", () => {
  const shot = choreography(true);
  expect(shot(index(8, 0)).id).toBe(Scene.Form);
  expect(shot(index(3, 0)).id).toBe(Scene.Wave);
  const contact = { ...work, scene: "contact", page: 13.73 } as const;
  expect(shot(contact).id).toBe(Scene.Return);
  const wolf = shot({ ...contact, page: 13.74 });
  expect(wolf.cut).toEqual({ a: Scene.Tracks, b: Scene.Tracks, u: 0 });
  expect(wolf.passage).toEqual([1, 0, 0, 0]);
});

test("Form changes four materials in order, then clears the reflection before Work", () => {
  const levels = (page: number, reduced = false) => scree({ page, scene: "form", detail: false }, reduced);
  expect(levels(2.91)).toEqual([0, 0, 0, 0]);
  expect(levels(3.8)).toEqual([1, 0, 0, 0]);
  expect(levels(4.59)).toEqual([1, 1, 0, 0]);
  expect(levels(5.38)).toEqual([1, 1, 1, 0]);
  expect(levels(6.03)).toEqual([0, 0, 0, 0]);
  expect(levels(4.22)[1]).toBeCloseTo(0.5);
  expect(levels(4.22, true)).toEqual([1, 1, 0, 0]);
  expect(scree({ page: 4.59, scene: "index", detail: false }, false)).toEqual([0, 0, 0, 0]);
});
