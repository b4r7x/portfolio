import { beforeEach, describe, expect, it, vi } from "vitest";
import { PROJECTS } from "../shared/projects";
import { createCaseMedia } from "./media/controller";

function element(tag: string, extra: Record<string, unknown> = {}) {
  return {
    tagName: tag.toUpperCase(),
    style: {},
    classList: { add: vi.fn(), toggle: vi.fn() },
    dataset: {},
    append: vi.fn(),
    appendChild: vi.fn(),
    replaceChildren: vi.fn(),
    querySelector: vi.fn(() => null),
    querySelectorAll: vi.fn(() => []),
    setAttribute: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    textContent: "",
    ...extra,
  };
}

function createDom(): void {
  vi.stubGlobal("document", {
    createElement: (tag: string) => element(tag),
    createElementNS: () => element("div"),
    createTextNode: (value: string) => ({ nodeValue: value }),
  });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
}

describe("createCaseMedia", () => {
  beforeEach(() => {
    createDom();
  });

  it("resumes video playback when reduced motion is cleared", () => {
    const project = PROJECTS.find((entry) => entry.media.kind === "video");
    expect(project).toBeDefined();
    const videoPlay = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      if (tag === "video") {
        return element("video", {
          pause: vi.fn(),
          play: videoPlay,
          load: vi.fn(),
        }) as unknown as HTMLElement;
      }
      return element(tag) as unknown as HTMLElement;
    });

    const media = createCaseMedia({
      stage: element("div") as unknown as HTMLElement,
      title: element("h2") as unknown as HTMLElement,
      caption: element("p") as unknown as HTMLElement,
      reducedMotion: { matches: false } as MediaQueryList,
    });
    media.render(project!);
    media.start();
    media.setReduced(true);
    media.setReduced(false);
    media.start();
    expect(videoPlay).toHaveBeenCalled();
    media.dispose();
    vi.unstubAllGlobals();
  });
});
