import { BufferGeometry, Group, Material, Mesh, PerspectiveCamera, Texture } from "three";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ThreadOrganism } from "../../../src/scene/thread/organism";
import { constructWithRollback } from "../../../src/scene/construction";
import { createAtomicField } from "../../../src/scene/thread/atomic-field";
import { createDeerField } from "../../../src/scene/thread/deer-field";
import { createThreadGeometry } from "../../../src/scene/thread/geometry";
import { createThreadTargets } from "../../../src/scene/thread/targets";
import { moduleText } from "./module-source";
import { disposeBodyContaining, occurrences } from "./source";

describe("cross-domain contract ownership", () => {
  test("partial construction releases acquired resources in reverse order", () => {
    const releases: string[] = [];
    const failure = new Error("child construction failed");

    expect(() => constructWithRollback((scope) => {
      scope.acquire(() => "renderer", (name) => releases.push(name));
      scope.acquire(() => "listener", (name) => releases.push(name));
      scope.acquire(() => {
        throw failure;
      }, () => releases.push("unacquired"));
    })).toThrow(failure);

    expect(releases).toEqual(["listener", "renderer"]);
  });

  test("construction preserves the original failure when cleanup also fails", () => {
    const releases: string[] = [];
    const failure = new Error("construction failed");

    expect(() => constructWithRollback((scope) => {
      scope.defer(() => releases.push("first"));
      scope.defer(() => {
        releases.push("second");
        throw new Error("cleanup failed");
      });
      throw failure;
    })).toThrow(failure);

    expect(releases).toEqual(["second", "first"]);
  });

  test("completed construction transfers cleanup authority to its owner", () => {
    const releases: string[] = [];
    const resource = constructWithRollback((scope) => scope.acquire(
      () => ({ dispose: () => releases.push("owner") }),
      (owned) => owned.dispose(),
    ));

    expect(releases).toEqual([]);
    resource.dispose();
    expect(releases).toEqual(["owner"]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test("ThreadOrganism disposes every constructed GPU record exactly once", () => {
    const organism = moduleText("src/scene/thread/organism.ts");
    for (const owner of [
      "this.targetTexture.dispose()",
      "this.glyphTargetTexture.dispose()",
      "this.atlas.dispose()",
      "this.surfaceGeometry.dispose()",
      "this.wireGeometry.dispose()",
      "this.pointGeometry.dispose()",
      "this.surfaceMaterial.dispose()",
      "this.wireMaterial.dispose()",
      "this.pointMaterial.dispose()",
      "orbit.ringGeometry.dispose()",
      "orbit.ringMaterial.dispose()",
      "orbit.electronGeometry.dispose()",
      "orbit.electronMaterial.dispose()",
      "deerField.surfaceMaterial.dispose()",
      "deerField.wireMaterial.dispose()",
      "deerField.pointMaterial.dispose()",
    ]) {
      expect(organism.split(owner)).toHaveLength(2);
    }
  });

  test("thread construction graph has no child cycle, copied target code, or dead suppressions", () => {
    const organism = moduleText("src/scene/thread/organism.ts");
    const targets = moduleText("src/scene/thread/targets.ts");
    expect(organism).not.toMatch(/build(TargetTexture|GlyphTargetTexture|SurfaceGeometry|WireGeometry|PointGeometry|GlyphAtlas|AtomicField|DeerField)/);
    expect(organism).not.toContain("legacyRibbonVertexShader");
    expect(organism).not.toMatch(/\b(ATLAS_COLUMNS|ATLAS_ROWS|GLYPHS|DEFAULT_AUX|STATE_PHRASES|GLYPH_INDEX|sampleTarget|sampleDebris|sampleLoom|sampleAperture|sampleOrbit|sampleCursor)\b/);
    expect(targets).not.toMatch(/\b(ThreadFrame|ThreadUpdate|MaterialProfile|REFERENCE_STATES|MOBILE_SCALES|MOBILE_Y_OFFSETS|TRANSITION_STRENGTHS|VISUAL_KIND_STATES|REACTOR_JOURNEY_STATES|CASE_MACHINE_BRIGHT|CASE_DOCK_FIT|CASE_MOBILE_FILL|JOURNEY_MOBILE_FILL|MIN_RECORD_BAND_PX|WORK_INDEX_BAND_GAP_PX|LOOM_X_CONTAIN|sampledMachineExtent|measureWorkStage)\b/);
    expect(organism).not.toMatch(/\bvoid\s*\[/);
    expect(targets).not.toMatch(/\bvoid\s*\[/);
    for (const path of ["targets", "geometry", "atomic-field", "deer-field", "shaders"]) {
      expect(moduleText(`src/scene/thread/${path}.ts`)).not.toContain('from "./organism"');
    }
  });

  test("ThreadOrganism rolls back every GPU resource when final assembly fails", () => {
    vi.stubGlobal("document", {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          clearRect() {},
          fillText() {},
          strokeRect() {},
          fillStyle: "",
          font: "",
          textAlign: "center",
          textBaseline: "middle",
          strokeStyle: "",
          lineWidth: 1,
        }),
      }),
    });
    const disposalOrder: string[] = [];
    vi.spyOn(Texture.prototype, "dispose").mockImplementation(function disposeTexture(this: Texture) {
      disposalOrder.push(this.constructor.name);
    });
    vi.spyOn(BufferGeometry.prototype, "dispose").mockImplementation(() => {
      disposalOrder.push("BufferGeometry");
    });
    vi.spyOn(Material.prototype, "dispose").mockImplementation(function disposeMaterial(this: Material) {
      disposalOrder.push(this.constructor.name);
    });
    const add = Group.prototype.add;
    vi.spyOn(Group.prototype, "add").mockImplementation(function failFinalAssembly(this: Group, ...objects) {
      if (objects.length === 4) {
        this.addEventListener("childremoved", () => {
          throw new Error("child removal failed");
        });
        Reflect.apply(add, this, objects);
        throw new Error("assembly failed");
      }
      return Reflect.apply(add, this, objects);
    });

    expect(() => new ThreadOrganism(
      new PerspectiveCamera(),
      new Group(),
      { deerShell: false },
    )).toThrow("assembly failed");

    expect(disposalOrder).toEqual([
      "PointsMaterial", "BufferGeometry", "LineBasicMaterial", "BufferGeometry",
      "PointsMaterial", "BufferGeometry", "LineBasicMaterial", "BufferGeometry",
      "PointsMaterial", "BufferGeometry", "LineBasicMaterial", "BufferGeometry",
      "ShaderMaterial", "ShaderMaterial", "ShaderMaterial",
      "BufferGeometry", "BufferGeometry", "BufferGeometry",
      "CanvasTexture", "DataArrayTexture", "DataArrayTexture",
    ]);
  });

  test("target construction releases earlier textures when atlas creation fails", () => {
    vi.stubGlobal("document", {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => null,
      }),
    });
    const disposalOrder: string[] = [];
    vi.spyOn(Texture.prototype, "dispose").mockImplementation(function disposeTexture(this: Texture) {
      disposalOrder.push(this.constructor.name);
    });

    expect(() => createThreadTargets(1, 2)).toThrow("Could not create the glyph atlas.");
    expect(disposalOrder).toEqual(["DataArrayTexture", "DataArrayTexture"]);
  });

  test("geometry and atomic factories release partial construction in reverse order", () => {
    const geometryOrder: string[] = [];
    vi.spyOn(BufferGeometry.prototype, "dispose").mockImplementation(() => {
      geometryOrder.push("geometry");
    });
    const setAttribute = BufferGeometry.prototype.setAttribute;
    let attributeCount = 0;
    const attributeSpy = vi.spyOn(BufferGeometry.prototype, "setAttribute")
      .mockImplementation(function failWireGeometry(
        this: BufferGeometry,
        name,
        attribute,
      ) {
        attributeCount += 1;
        if (attributeCount === 6) throw new Error("wire geometry failed");
        return Reflect.apply(setAttribute, this, [name, attribute]);
      });

    expect(() => createThreadGeometry(2, 3)).toThrow("wire geometry failed");
    expect(geometryOrder).toEqual(["geometry", "geometry"]);

    attributeSpy.mockRestore();
    vi.restoreAllMocks();
    const atomicOrder: string[] = [];
    vi.spyOn(BufferGeometry.prototype, "dispose").mockImplementation(() => {
      atomicOrder.push("geometry");
    });
    vi.spyOn(Material.prototype, "dispose").mockImplementation(function disposeMaterial(this: Material) {
      atomicOrder.push(this.constructor.name);
    });
    let atomicAttributeCount = 0;
    vi.spyOn(BufferGeometry.prototype, "setAttribute").mockImplementation(function failSecondOrbit(
      this: BufferGeometry,
      name,
      attribute,
    ) {
      atomicAttributeCount += 1;
      if (atomicAttributeCount === 3) throw new Error("second orbit failed");
      return Reflect.apply(setAttribute, this, [name, attribute]);
    });

    expect(() => createAtomicField()).toThrow("second orbit failed");
    expect(atomicOrder).toEqual([
      "geometry",
      "PointsMaterial", "geometry", "LineBasicMaterial", "geometry",
    ]);
  });

  test("deer construction releases adopted geometry and materials when assembly fails", () => {
    const disposalOrder: string[] = [];
    const geometry = new BufferGeometry();
    const source = new Group();
    source.add(new Mesh(geometry));
    vi.spyOn(BufferGeometry.prototype, "dispose").mockImplementation(() => {
      disposalOrder.push("BufferGeometry");
    });
    vi.spyOn(Material.prototype, "dispose").mockImplementation(function disposeMaterial(this: Material) {
      disposalOrder.push(this.constructor.name);
    });
    const add = Group.prototype.add;
    vi.spyOn(Group.prototype, "add").mockImplementation(function failFragmentAssembly(this: Group, ...objects) {
      if (objects.length === 3) throw new Error("fragment assembly failed");
      return Reflect.apply(add, this, objects);
    });

    expect(() => createDeerField(source)).toThrow("fragment assembly failed");
    expect(disposalOrder).toEqual([
      "BufferGeometry", "PointsMaterial", "MeshBasicMaterial", "ShaderMaterial",
    ]);
  });

  test("owned Three resources are disposed exactly once", () => {
    const experienceDispose = disposeBodyContaining(
      "src/scene/experience.ts",
      "completeExperienceDisposal",
    );
    expect(experienceDispose).toMatch(/^\{ if \(this\.disposed\) return; this\.disposed = true;/);
    expect(occurrences(experienceDispose, "completeExperienceDisposal"), "facade aggregates cleanup once")
      .toBe(1);

    const disposalPlan = moduleText("src/scene/experience/disposal-plan.ts");
    for (const step of ["options.disposeWebGLCopy", "options.context.dispose()"]) {
      expect(occurrences(disposalPlan, step), `disposal plan owns one locus for ${step}`).toBe(1);
    }

    const disposalLedger = [
      ["src/scene/ending/glyph-deer.ts", "root.remove(glyphs)", "if (disposed) return;", "disposed = true;", [
        "root.remove(glyphs)",
        "glyphs.geometry.dispose()", "material.dispose()", "atlas.texture.dispose()",
        "targetTexture.dispose()", "reassemblyTexture.dispose()",
      ]],
      ["src/scene/ambient-field.ts", "root.remove(field)", "if (disposed) return;", "disposed = true;", [
        "root.remove(field)",
        "field.geometry.dispose()", "material.dispose()", "atlas.dispose()",
      ]],
    ] as const;
    for (const [path, marker, guard, setDisposed, cleanup] of disposalLedger) {
      const body = disposeBodyContaining(path, marker);
      expect(body, `${path} idempotency guard`).toMatch(
        new RegExp(`^\\{ ${guard.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")} ${setDisposed.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}`),
      );
      for (const step of cleanup) {
        expect(occurrences(body, step), `${path} owns one disposal locus for ${step}`).toBe(1);
      }
    }

    const renderContext = disposeBodyContaining(
      "src/scene/experience/render-context.ts",
      "this.renderer.dispose()",
    );
    for (const step of [
      "this.glyphDeer.dispose()", "this.ambientField.dispose()", "this.organism.dispose()",
      "this.pixelTrail.dispose()", "this.glyphContour.dispose()", "this.renderer.dispose()",
    ]) {
      expect(occurrences(renderContext, step), `render context owns one disposal locus for ${step}`).toBe(1);
    }

    const counts = new Map<string, number>();
    const disposalOrder: string[] = [];
    const gpuRecord = (name: string): { dispose(): void } => ({
      dispose: () => {
        counts.set(name, (counts.get(name) ?? 0) + 1);
        disposalOrder.push(name);
        if (name === "deerGeometryB") throw new Error("GPU cleanup failed");
      },
    });
    const resourceNames = [
      "targetTexture",
      "glyphTargetTexture",
      "atlas",
      "surfaceGeometry",
      "wireGeometry",
      "pointGeometry",
      "surfaceMaterial",
      "wireMaterial",
      "pointMaterial",
      "deerGeometryA",
      "deerGeometryB",
      "deerSurfaceMaterial",
      "deerWireMaterial",
      "deerPointMaterial",
      "ringGeometryA",
      "ringMaterialA",
      "electronGeometryA",
      "electronMaterialA",
      "ringGeometryB",
      "ringMaterialB",
      "electronGeometryB",
      "electronMaterialB",
    ] as const;
    const resources = Object.fromEntries(
      resourceNames.map((name) => [name, gpuRecord(name)]),
    );
    const fakeOrganism = {
      disposed: false,
      targetTexture: resources.targetTexture,
      glyphTargetTexture: resources.glyphTargetTexture,
      atlas: resources.atlas,
      surfaceGeometry: resources.surfaceGeometry,
      wireGeometry: resources.wireGeometry,
      pointGeometry: resources.pointGeometry,
      surfaceMaterial: resources.surfaceMaterial,
      wireMaterial: resources.wireMaterial,
      pointMaterial: resources.pointMaterial,
      deerField: {
        geometries: [resources.deerGeometryA, resources.deerGeometryB],
        surfaceMaterial: resources.deerSurfaceMaterial,
        wireMaterial: resources.deerWireMaterial,
        pointMaterial: resources.deerPointMaterial,
      },
      atomicField: {
        orbits: [
          {
            ringGeometry: resources.ringGeometryA,
            ringMaterial: resources.ringMaterialA,
            electronGeometry: resources.electronGeometryA,
            electronMaterial: resources.electronMaterialA,
          },
          {
            ringGeometry: resources.ringGeometryB,
            ringMaterial: resources.ringMaterialB,
            electronGeometry: resources.electronGeometryB,
            electronMaterial: resources.electronMaterialB,
          },
        ],
      },
      root: {
        clear: () => {
          counts.set("root", (counts.get("root") ?? 0) + 1);
          disposalOrder.push("root");
          throw new Error("root cleanup failed");
        },
      },
    };

    expect(() => Reflect.apply(ThreadOrganism.prototype.dispose, fakeOrganism, []))
      .toThrow("root cleanup failed");
    Reflect.apply(ThreadOrganism.prototype.dispose, fakeOrganism, []);

    for (const name of resourceNames) expect(counts.get(name), name).toBe(1);
    expect(counts.get("root")).toBe(1);
    expect(disposalOrder).toEqual([
      "root",
      "deerGeometryB", "deerGeometryA",
      "deerPointMaterial", "deerWireMaterial", "deerSurfaceMaterial",
      "electronMaterialB", "electronGeometryB", "ringMaterialB", "ringGeometryB",
      "electronMaterialA", "electronGeometryA", "ringMaterialA", "ringGeometryA",
      "pointMaterial", "wireMaterial", "surfaceMaterial",
      "pointGeometry", "wireGeometry", "surfaceGeometry",
      "atlas", "glyphTargetTexture", "targetTexture",
    ]);
  });

});
