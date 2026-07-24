import ts from "typescript";
import { describe, expect, test } from "vitest";
import { createEndingController } from "../../../src/scene/ending/controller";
import { moduleText } from "./module-source";
import {
  descendants,
  functionText,
  normalized,
  parsedSource,
} from "./source";

describe("cross-domain contract ownership", () => {
  test("ending failure status is restored before a healthy owner restarts", () => {
    const status = { textContent: "unstaged changes / deer -> wolf" };
    const footer = {
      dataset: {} as Record<string, string>,
      querySelector: () => status,
    } as unknown as HTMLElement;
    const rootStyle = new Map<string, string>();
    const root = {
      dataset: {} as Record<string, string>,
      style: {
        setProperty: (key: string, value: string) => rootStyle.set(key, value),
        removeProperty: (key: string) => { rootStyle.delete(key); return ""; },
      },
    } as unknown as HTMLElement;
    const eventTarget = new EventTarget();
    const failed = createEndingController({ documentRoot: root, footer, eventTarget });
    failed.update({ now: 0, atDocumentEnd: true, enabled: true, wolfAsset: "failed" });
    expect(status.textContent).toBe("wolf asset unavailable / deer retained");
    failed.dispose();
    expect(status.textContent).toBe("unstaged changes / deer -> wolf");

    const healthy = createEndingController({ documentRoot: root, footer, eventTarget });
    healthy.update({ now: 1, atDocumentEnd: false, enabled: true, wolfAsset: "pending" });
    expect(status.textContent).toBe("unstaged changes / deer -> wolf");
    healthy.dispose();
  });

  test("pending wolf does not busy poll", () => {
    const ending = functionText("src/scene/ending/controller.ts", "createEndingController");
    expect(ending).toMatch(
      /input\.wolfAsset === "ready"[\s\S]*input\.wolfAsset === "failed"[\s\S]*machine\.update\(input\.now, false, false\)/u,
    );

    const root = {
      dataset: {} as Record<string, string>,
      style: {
        setProperty() {},
        removeProperty() { return ""; },
      },
    } as unknown as HTMLElement;
    const handle = createEndingController({
      documentRoot: root,
      footer: null,
      eventTarget: new EventTarget(),
    });
    expect(handle.update({
      now: 10_000,
      atDocumentEnd: true,
      enabled: true,
      wolfAsset: "pending",
    })).toEqual({ kind: "away", progress: 0, needsFrame: false });
    expect(root.dataset).toMatchObject({ endingState: "away", endingProgress: "0.000" });
    handle.dispose();
  });

  test("wolf asset callback cannot fire after disposal", () => {
    const file = parsedSource("src/scene/ending/glyph-deer.ts");
    const callbacks = descendants(file)
      .filter(ts.isArrowFunction)
      .filter((callback) => ts.isBlock(callback.body)
        && callback.body.statements.some((statement) =>
          normalized(statement.getText(file))
            .startsWith("options.onWolfAssetStateChange(")));
    expect(callbacks).toHaveLength(2);

    for (const callback of callbacks) {
      expect(ts.isBlock(callback.body)).toBe(true);
      if (!ts.isBlock(callback.body)) continue;
      const statements = callback.body.statements.map((statement) => normalized(statement.getText(file)));
      const callbackIndex = statements.findIndex((statement) =>
        statement.includes("options.onWolfAssetStateChange"));
      const guardIndex = statements.findIndex((statement) =>
        statement === 'if (disposed || wolfAssetState !== "pending") return;');
      const stateIndex = statements.findIndex((statement) =>
        statement === 'wolfAssetState = "ready";'
        || statement === 'wolfAssetState = "failed";');

      expect(callbackIndex).toBeGreaterThan(guardIndex);
      expect(stateIndex).toBeGreaterThan(guardIndex);
      expect(callbackIndex).toBe(stateIndex + 1);
      expect(statements.slice(guardIndex + 1, callbackIndex))
        .not.toContain("disposed = false;");
    }

    const dispose = descendants(file).find((node): node is ts.MethodDeclaration =>
      ts.isMethodDeclaration(node)
      && node.name.getText(file) === "dispose"
      && node.body?.getText(file).includes("root.remove(glyphs)") === true);
    expect(dispose).toBeDefined();
    const disposeStatements = dispose?.body?.statements.map((statement) =>
      normalized(statement.getText(file))) ?? [];
    expect(disposeStatements.slice(0, 2)).toEqual([
      "if (disposed) return;",
      "disposed = true;",
    ]);
  });

  test("ending owner removes morph property datasets and events", () => {
    const ending = moduleText("src/scene/ending/controller.ts");
    expect(ending).toContain("machine.reset()");
    expect(ending).toContain(
      'options.eventTarget.removeEventListener("b4r7x:ending-band-measure", onBandMeasure)',
    );
    expect(ending).toContain('options.documentRoot.style.removeProperty("--ending-morph")');
    expect(ending).toContain("delete options.documentRoot.dataset.endingState");
    expect(ending).toContain("delete options.documentRoot.dataset.endingProgress");
    expect(ending).toContain("delete options.documentRoot.dataset.endingBand");
    expect(ending).toContain("publishedKind = null");
    expect(ending).toContain("publishedBucket = -1");
    expect(ending).toContain("publishedMorph = -1");

    const rootStyle = new Map<string, string>();
    const root = {
      dataset: {} as Record<string, string>,
      style: {
        setProperty: (key: string, value: string) => rootStyle.set(key, value),
        removeProperty: (key: string) => { rootStyle.delete(key); return ""; },
      },
    } as unknown as HTMLElement;
    const status = { textContent: "unstaged changes / deer -> wolf" };
    const footer = {
      dataset: { endingState: "baseline", endingProgress: "0.250" },
      querySelector: () => status,
    } as unknown as HTMLElement;
    const eventTarget = new EventTarget();
    let publications = 0;
    eventTarget.addEventListener("b4r7x:ending-progress", () => { publications += 1; });
    const handle = createEndingController({
      documentRoot: root,
      footer,
      eventTarget,
    });

    eventTarget.dispatchEvent(new CustomEvent("b4r7x:ending-band-measure", { detail: "42px" }));
    handle.update({ now: 0, atDocumentEnd: true, enabled: true, wolfAsset: "failed" });
    expect(root.dataset).toMatchObject({
      endingBand: "42px",
      endingState: "asset-failed",
      endingProgress: "0.000",
    });
    expect(rootStyle.get("--ending-morph")).toBe("0.000");
    expect(status.textContent).toBe("wolf asset unavailable / deer retained");
    expect(publications).toBe(1);

    // Malformed dispatches are rejected at the boundary: a bare Event has no
    // detail, and a non-string detail is not a band value.
    eventTarget.dispatchEvent(new Event("b4r7x:ending-band-measure"));
    expect(root.dataset.endingBand).toBe("42px");
    eventTarget.dispatchEvent(new CustomEvent("b4r7x:ending-band-measure", { detail: 7 }));
    expect(root.dataset.endingBand).toBe("42px");

    handle.dispose();
    handle.dispose();
    expect(rootStyle.has("--ending-morph")).toBe(false);
    expect(root.dataset.endingState).toBeUndefined();
    expect(root.dataset.endingProgress).toBeUndefined();
    expect(root.dataset.endingBand).toBeUndefined();
    expect(footer.dataset.endingState).toBe("baseline");
    expect(footer.dataset.endingProgress).toBe("0.250");
    expect(status.textContent).toBe("unstaged changes / deer -> wolf");

    eventTarget.dispatchEvent(new CustomEvent("b4r7x:ending-band-measure", { detail: "late" }));
    expect(root.dataset.endingBand).toBeUndefined();
    expect(publications).toBe(1);
  });

});
