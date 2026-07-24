import ts from "typescript";
import { describe, expect, test } from "vitest";
import { CLASS_SIGNATURES, LIFECYCLE_CLASSES } from "./contracts";
import { moduleText } from "./module-source";
import {
  declaredClass,
  hasModifier,
  normalized,
  publicMethodSignatures,
  publicNonMethodSignatures,
  constructorSignature,
} from "./source";

describe("cross-domain contract ownership", () => {
  test("all eleven lifecycle classes remain at their final owner paths", () => {
    expect(LIFECYCLE_CLASSES).toHaveLength(11);
    expect(new Set(LIFECYCLE_CLASSES.map(({ name }) => name)).size).toBe(11);

    for (const contract of LIFECYCLE_CLASSES) {
      const declaration = declaredClass(contract.path, contract.name);
      const exported = hasModifier(declaration, ts.SyntaxKind.ExportKeyword);
      expect(exported, `${contract.name} export contract`).toBe(contract.exported);
      const expected = CLASS_SIGNATURES[contract.name];
      expect(constructorSignature(declaration), `${contract.name} constructor`)
        .toBe(expected.constructor);
      expect(publicMethodSignatures(declaration), `${contract.name} public methods`)
        .toEqual(expected.publicMethods);
      expect(publicNonMethodSignatures(declaration), `${contract.name} public accessors and properties`)
        .toEqual(expected.publicMembers);

      const heritage = declaration.heritageClauses?.map((clause) =>
        normalized(clause.getText(declaration.getSourceFile()))) ?? [];
      const expectedHeritage = contract.name === "GlyphContourPass"
        ? ["extends ShaderPass"]
        : contract.name === "MenuField" ? ["implements MenuFieldController"] : [];
      expect(heritage, `${contract.name} heritage`).toEqual(expectedHeritage);
    }
  });

  test("only three façades own aggregate transactions", () => {
    const authorities = [
      {
        name: "CaseController",
        markers: ["private transactionToken = 0", "private beginTransaction(): number", "history.pushState", "history.replaceState", ".focus("],
        forbidden: /transactionToken|beginTransaction|history\.(?:pushState|replaceState|back)|\.focus\(/u,
      },
      {
        name: "Experience",
        markers: ["private readonly context: ExperienceRenderContext", "private readonly render =", "requestAnimationFrame(this.render)", "completeExperienceDisposal({", "setCaseMotion("],
        forbidden: /this\.context\.dispose\(\)|requestAnimationFrame\(this\.render\)|setCaseMotion\(/u,
      },
      {
        name: "ThreadOrganism",
        markers: ["update(frame: ThreadFrame): ThreadUpdate", "this.targetTexture.dispose()", "this.glyphTargetTexture.dispose()", "this.atomicField.orbits", "this.deerField.geometries", "this.root.clear()"],
        forbidden: /targetTexture\.dispose|glyphTargetTexture\.dispose|atomicField\.orbits|deerField\.geometries/u,
      },
    ] as const;

    for (const authority of authorities) {
      const contract = LIFECYCLE_CLASSES.find(({ name }) => name === authority.name);
      expect(contract, `${authority.name} lifecycle contract`).toBeDefined();
      const owner = moduleText(contract?.path ?? "");
      for (const marker of authority.markers) expect(owner, `${authority.name} owns ${marker}`).toContain(marker);
    }

    const detectedOwners = LIFECYCLE_CLASSES.filter((contract) =>
      authorities.some(({ markers }) => markers.every((marker) => moduleText(contract.path).includes(marker))),
    ).map(({ name }) => name);
    expect(detectedOwners).toEqual(["CaseController", "Experience", "ThreadOrganism"]);

    const renderContext = moduleText("src/scene/experience/render-context.ts");
    expect(renderContext).toContain("new WebGLRenderer");
    expect(renderContext).toContain("constructWithRollback");
    expect(renderContext).toContain("this.renderer.dispose()");
    const experience = moduleText("src/scene/experience.ts");
    expect(experience).toContain("const scope = new ConstructionScope()");
    expect(experience).toContain("scope.rollback()");
    expect(experience).not.toContain("new WebGLRenderer");

    for (const child of LIFECYCLE_CLASSES.filter(({ name }) => !detectedOwners.includes(name))) {
      for (const authority of authorities) {
        expect(moduleText(child.path), `${child.name} must not own ${authority.name} authority`)
          .not.toMatch(authority.forbidden);
      }
    }
  });


});
