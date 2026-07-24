import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BoxGeometry,
  BufferGeometry,
  Group,
  Material,
  Mesh,
  Texture,
} from "three";
import {
  createGlyphBlockDeer,
  endingPoseSettle,
  endingReassemble,
} from "./glyph-deer";

describe("ending reassembly timeline", () => {
  it("settles the end pose before the mobile build starts", () => {
    expect(endingPoseSettle(0)).toBe(0);
    expect(endingPoseSettle(0.38)).toBe(1);
    // The mobile rain rewind holds until the pose has finished settling, so a
    // half-built deer never slides across the contact copy.
    expect(endingReassemble(0.32, true)).toBe(0);
    expect(endingReassemble(0.38, true)).toBeGreaterThan(0);
  });

  it("keeps mobile reassembly at zero until pose settles", () => {
    expect(endingReassemble(0.2, true)).toBe(0);
    expect(endingReassemble(0.32, true)).toBe(0);
    expect(endingReassemble(0.38, true)).toBeGreaterThan(0);
  });

  it("desktop condenses across the whole approach, overlapping the erosion", () => {
    expect(endingReassemble(0, false)).toBe(0);
    expect(endingReassemble(0.3, false)).toBeGreaterThan(0.1);
  });

  it("both profiles finish exactly at the document bottom", () => {
    expect(endingReassemble(1, false)).toBe(1);
    expect(endingReassemble(1, true)).toBe(1);
    expect(endingPoseSettle(1)).toBe(1);
  });

  it("is monotonic, so scrubbing back erodes along the same path", () => {
    for (const mobile of [false, true]) {
      let previous = 0;
      for (let step = 0; step <= 40; step += 1) {
        const value = endingReassemble(step / 40, mobile);
        expect(value).toBeGreaterThanOrEqual(previous);
        previous = value;
      }
    }
  });
});

describe("glyph block deer rollback", () => {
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

  it("releases glyph resources when final root assembly fails", () => {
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
    vi.spyOn(Group.prototype, "add").mockImplementation(function failGlyphAssembly(
      this: Group,
      ...objects
    ) {
      if (this.name === "glyph-block-deer") throw new Error("glyph assembly failed");
      return Reflect.apply(add, this, objects);
    });
    const source = new Group();
    source.add(new Mesh(new BoxGeometry(1, 1, 1)));
    const targets = { data: new Float32Array(8), strands: 1, samples: 2 };

    expect(() => createGlyphBlockDeer(source, targets, targets, {
      onWolfAssetStateChange() {},
    })).toThrow("glyph assembly failed");
    expect(disposed).toEqual({ geometry: 2, material: 1, texture: 3 });
  });
});
