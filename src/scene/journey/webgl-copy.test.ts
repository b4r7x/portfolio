import { afterEach, describe, expect, test, vi } from "vitest";
import { PerspectiveCamera, Scene, type WebGLRenderer } from "three";
import { Text } from "troika-three-text";
import {
  type JourneyPage,
  resetJourneyCopyMotion,
  setJourneyPageWindows,
} from "./copy-motion";
import { WebGLCopy } from "./webgl-copy";

const syncControl = vi.hoisted(() => ({
  implementation: (complete?: () => void): void => complete?.(),
}));

vi.mock("troika-three-text", async () => {
  const { Object3D } = await vi.importActual<typeof import("three")>("three");

  return {
    Text: class extends Object3D {
      text = "";
      font = "";
      fontWeight = 400;
      maxWidth = 0;
      anchorX = "left";
      anchorY = "top";
      color = 0xffffff;
      outlineColor = 0x000000;
      outlineWidth = "0%";
      outlineBlur = "0%";
      outlineOpacity = 1;
      depthOffset = 0;
      fontSize = 16;
      lineHeight: number | "normal" = "normal";
      letterSpacing = 0;
      textAlign = "left";
      whiteSpace = "normal";
      overflowWrap = "normal";
      fillOpacity = 1;
      sync = vi.fn((complete?: () => void) => syncControl.implementation(complete));
      dispose = vi.fn();
    },
  };
});

const BOUNDS: DOMRect = {
  x: 0,
  y: 0,
  top: 0,
  left: 0,
  width: 120,
  height: 24,
  right: 120,
  bottom: 24,
  toJSON: () => ({}),
};

const TYPOGRAPHY = {
  opacity: "1",
  fontSize: "16px",
  lineHeight: "normal",
  letterSpacing: "0px",
  textAlign: "left",
  whiteSpace: "normal",
  overflowWrap: "normal",
};

function prepareCopy(): {
  element: HTMLElement;
  scene: Scene;
  camera: PerspectiveCamera;
} {
  const boundary = {
    innerText: "Auto / scroll-controlled",
    parentElement: null,
    matches: () => false,
    closest: () => null,
    getBoundingClientRect: () => BOUNDS,
    getClientRects: () => [BOUNDS],
  };
  vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("document", {
    createElement: () => boundary,
    querySelectorAll: () => [],
  });
  vi.stubGlobal("getComputedStyle", () => TYPOGRAPHY);
  vi.stubGlobal("window", { innerWidth: 1280, innerHeight: 800 });
  const element = document.createElement("p");
  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1280 / 800);
  return { element, scene, camera };
}

async function createCopy(): Promise<{
  copy: WebGLCopy;
  element: HTMLElement;
  text: Text;
}> {
  const { element, scene, camera } = prepareCopy();
  const copy = await WebGLCopy.create({ scene, camera, elements: [element] });
  const text = scene.children[0];
  if (!(text instanceof Text)) throw new Error("WebGL copy did not create Troika text.");
  return { copy, element, text };
}

function journeyBoundary(journeyNode: object, page: JourneyPage | null): HTMLElement {
  const pageNode = page === null ? null : { dataset: { copyPage: page } };
  return {
    innerText: "Journey copy",
    parentElement: null,
    matches: () => false,
    closest: (selector: string) => {
      if (selector === "[data-journey]") return journeyNode;
      if (selector === "[data-copy-page]") return pageNode;
      return null;
    },
    getBoundingClientRect: () => BOUNDS,
    getClientRects: () => [BOUNDS],
  } as unknown as HTMLElement;
}

async function createJourneyCopy(pages: readonly (JourneyPage | null)[]): Promise<{
  copy: WebGLCopy;
  texts: Text[];
}> {
  class StubHTMLElement {}
  const journeyNode = new StubHTMLElement();
  vi.stubGlobal("HTMLElement", StubHTMLElement);
  vi.stubGlobal("getComputedStyle", () => TYPOGRAPHY);
  vi.stubGlobal("window", { innerWidth: 1280, innerHeight: 800 });
  vi.stubGlobal("document", {
    querySelectorAll: (selector: string) => (selector === "[data-journey]" ? [journeyNode] : []),
  });
  const elements = pages.map((page) => journeyBoundary(journeyNode, page));
  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1280 / 800);
  const copy = await WebGLCopy.create({ scene, camera, elements });
  const texts = scene.children.filter((child): child is Text => child instanceof Text);
  return { copy, texts };
}

afterEach(() => {
  syncControl.implementation = (complete?: () => void): void => complete?.();
  resetJourneyCopyMotion();
  setJourneyPageWindows(new Map());
  vi.unstubAllGlobals();
});

describe("WebGLCopy", () => {
  test("dispose is idempotent for Troika text entries", async () => {
    const { copy, text } = await createCopy();

    copy.dispose();
    copy.dispose();

    expect(text.dispose).toHaveBeenCalledTimes(1);
    expect(text.parent).toBeNull();
  });

  test("skips elements the current profile does not render", async () => {
    const { element, scene, camera } = prepareCopy();
    // A display:none element (the mobile-hidden work readout) has no boxes;
    // its raw textContent must never reach the fallback font resolver.
    const hidden = {
      ...element,
      innerText: "\n        raw source formatting",
      getClientRects: () => [],
    } as unknown as HTMLElement;

    await WebGLCopy.create({ scene, camera, elements: [element, hidden] });

    expect(scene.children.filter((child) => child instanceof Text)).toHaveLength(1);
  });

  test("refreshes live mirrored text through update", async () => {
    const { copy, element, text } = await createCopy();

    element.innerText = "solid / locked";
    copy.update();

    expect(text.text).toBe("solid / locked");
    expect(text.sync).toHaveBeenCalledTimes(2);
  });

  test("awaits async shader compilation before its warmup render", async () => {
    const { copy } = await createCopy();
    const order: string[] = [];
    let releaseCompile: (() => void) | undefined;
    const renderer = {
      compileAsync: vi.fn(
        () =>
          new Promise<void>((resolve) => {
            releaseCompile = () => {
              order.push("compiled");
              resolve();
            };
          }),
      ),
      render: vi.fn(() => order.push("rendered")),
    } as unknown as WebGLRenderer;

    const pending = copy.warmup(renderer);
    expect(renderer.compileAsync).toHaveBeenCalledOnce();
    expect(renderer.render).not.toHaveBeenCalled();

    releaseCompile?.();
    await pending;
    expect(order).toEqual(["compiled", "rendered"]);
  });

  test("cancels a stalled font sync and disposes its constructed text", async () => {
    const { element, scene, camera } = prepareCopy();
    syncControl.implementation = () => {};
    const controller = new AbortController();
    const pending = WebGLCopy.create({ scene, camera, elements: [element], signal: controller.signal });
    const text = scene.children[0];
    if (!(text instanceof Text)) throw new Error("WebGL copy did not create Troika text.");

    controller.abort();

    await expect(pending).rejects.toBeDefined();
    expect(text.dispose).toHaveBeenCalledTimes(1);
    expect(text.parent).toBeNull();
  });

  test("reveals an indexed journey mask at its active position and hides it once released", async () => {
    const { copy, texts } = await createJourneyCopy([null]);
    const [text] = texts;

    resetJourneyCopyMotion();
    copy.setJourneyOpacity(0);
    copy.update();
    expect(text.visible).toBe(true);
    expect(text.fillOpacity).toBeCloseTo(1);

    resetJourneyCopyMotion();
    copy.setJourneyOpacity(2);
    copy.update();
    expect(text.visible).toBe(false);
    expect(text.fillOpacity).toBeLessThan(0.01);
  });

  test("multiplies the mask by its page fade so a released page hides while its journey copy stays lit", async () => {
    setJourneyPageWindows(
      new Map([
        ["0:statement", { releaseLow: -0.1, engageLow: -0.05, engageHigh: 0.05, releaseHigh: 0.1 }],
      ]),
    );
    const { copy, texts } = await createJourneyCopy([null, "statement"]);
    const [plain, page] = texts;

    resetJourneyCopyMotion();
    copy.setJourneyOpacity(0);
    copy.update();
    expect(plain.visible).toBe(true);
    expect(page.visible).toBe(true);

    // At 0.3 the journey copy is still engaged, but the statement page has
    // released — only the page-scoped mask goes dark.
    resetJourneyCopyMotion();
    copy.setJourneyOpacity(0.3);
    copy.update();
    expect(plain.visible).toBe(true);
    expect(page.visible).toBe(false);
  });
});
