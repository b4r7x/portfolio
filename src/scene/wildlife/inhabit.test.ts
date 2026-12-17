import { describe, expect, it } from "vitest";
import { Scene } from "../geometry/coordinates";
import { Layer, World } from "../geometry/world";
import { inhabit } from "./inhabit";
import { Fur } from "./model";
import { cold } from "./valley";

function layers(data: Float32Array, stride: 4 | 8) {
  const tags = new Set<number>();
  for (let i = 3; i < data.length; i += stride) tags.add(data[i]);
  return tags;
}

describe("wildlife", () => {
  it("gives reflected antler marks the same joint and rest position as their originals", () => {
    const world = new World(Scene.Lake);
    inhabit(world);
    const { sheet, mesh } = world.bake();
    const depth = layers(mesh, 4);
    const marks = layers(sheet, 8);
    for (const part of [Fur.LeftAntler, Fur.RightAntler, Fur.NearEar, Fur.FarEar, Fur.Pupil]) {
      expect(depth.has(part)).toBe(true);
      expect(marks.has(part)).toBe(true);
      expect(marks.has(part + Layer.Mirror)).toBe(true);
      expect(depth.has(part + Layer.Mirror)).toBe(false);
    }

    // The water displacement happens after articulation in the shader.
    // Every reflected point needs the original part and rest coordinates.
    const antlers = new Set<string>();
    const reflections: string[] = [];
    for (let i = 0; i < sheet.length; i += 8) {
      const tag = sheet[i + 3];
      const part = tag >= Layer.Mirror ? tag - Layer.Mirror : tag;
      if (part !== Fur.LeftAntler && part !== Fur.RightAntler) continue;
      const sample = [part, sheet[i], sheet[i + 1], sheet[i + 2]].join();
      if (tag >= Layer.Mirror) reflections.push(sample);
      else antlers.add(sample);
    }
    expect(reflections.length).toBeLessThan(antlers.size);
    expect(reflections.every((point) => antlers.has(point))).toBe(true);
  });

  it("changes the stag into the wolf without shifting the valley when terrain data is unavailable", () => {
    const noHeights = new Uint16Array();
    const stag = cold(false, noHeights);
    const wolf = cold(true, noHeights);
    expect(wolf.marks.length).toBe(stag.marks.length);
    for (const model of [stag, wolf]) {
      expect(model.marks.every(Number.isFinite)).toBe(true);
      expect(model.surfaces.every(Number.isFinite)).toBe(true);
      const marks = layers(model.marks, 8);
      const depth = layers(model.surfaces, 4);
      for (const part of [Fur.Brush, Fur.Coat, Fur.Muzzle, Fur.Hoof]) {
        expect(marks.has(part)).toBe(true);
        expect(depth.has(part)).toBe(true);
      }
      for (const antler of [Fur.LeftAntler, Fur.RightAntler]) {
        expect(marks.has(antler)).toBe(model === stag);
        expect(depth.has(antler)).toBe(model === stag);
      }
    }

    // The renderer interpolates corresponding marks by index on this cut.
    let background = 0;
    for (let i = 0; i < stag.marks.length; i += 8) {
      if (stag.marks[i + 3] >= Layer.Animal && wolf.marks[i + 3] >= Layer.Animal) continue;
      background++;
      for (let j = i; j < i + 8; j++) {
        if (stag.marks[j] !== wolf.marks[j]) throw new Error(`Valley shifted at mark ${i / 8}`);
      }
    }
    expect(background).toBeGreaterThan(0);
  });
});
