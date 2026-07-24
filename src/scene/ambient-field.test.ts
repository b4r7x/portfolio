import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BufferGeometry,
  Group,
  Material,
  PerspectiveCamera,
  Texture,
} from "three";
import { createHeroAmbientField } from "./ambient-field";

describe("hero ambient field rollback", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function installCanvas(): void {
    vi.stubGlobal("document", {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          fillRect() {},
          fillText() {},
          fillStyle: "",
          font: "",
          textAlign: "center",
          textBaseline: "middle",
        }),
      }),
      fonts: { load: () => Promise.resolve([]) },
    });
  }

  it("releases ambient resources when final root assembly fails", () => {
    installCanvas();
    const disposed = { geometry: 0, material: 0, texture: 0 };
    vi.spyOn(BufferGeometry.prototype, "dispose").mockImplementation(() => {
      disposed.geometry += 1;
    });
    vi.spyOn(Material.prototype, "dispose").mockImplementation(() => {
      disposed.material += 1;
    });
    vi.spyOn(Texture.prototype, "dispose").mockImplementation(() => {
      disposed.texture += 1;
    });
    const add = Group.prototype.add;
    vi.spyOn(Group.prototype, "add").mockImplementation(function failAmbientAssembly(
      this: Group,
      ...objects
    ) {
      if (this.name === "hero-ambient-field") throw new Error("ambient assembly failed");
      return Reflect.apply(add, this, objects);
    });

    expect(() => createHeroAmbientField(new PerspectiveCamera()))
      .toThrow("ambient assembly failed");
    expect(disposed).toEqual({ geometry: 1, material: 1, texture: 1 });
  });
});
