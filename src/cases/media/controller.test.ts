import { afterEach, describe, expect, it, vi } from "vitest";
import { PROJECTS } from "../../shared/projects";
import { createCaseMedia } from "./controller";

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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createCaseMedia reduced motion", () => {
  it("freezes the trace token while reduced and resumes its motion afterward", () => {
    const traceGroups: ReturnType<typeof element>[] = [];
    vi.stubGlobal("document", {
      createElement: (tag: string) => element(tag),
      createElementNS: (_ns: string, tag: string) => {
        if (tag === "path") {
          return element("path", { getTotalLength: () => 100, getPointAtLength: () => ({ x: 4, y: 9 }) });
        }
        if (tag === "g") {
          const group = element("g");
          traceGroups.push(group);
          return group;
        }
        return element(tag);
      },
      createTextNode: (value: string) => ({ nodeValue: value }),
    });

    const scheduled: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => scheduled.push(callback));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());

    const traceProject = PROJECTS.find((project) => project.media.kind === "trace");
    expect(traceProject).toBeDefined();

    const handle = createCaseMedia({
      stage: element("div") as unknown as HTMLElement,
      title: element("h2") as unknown as HTMLElement,
      caption: element("p") as unknown as HTMLElement,
      reducedMotion: { matches: false } as MediaQueryList,
    });
    handle.render(traceProject!);
    const token = traceGroups.find((group) =>
      group.setAttribute.mock.calls.some(([key, value]) => key === "class" && value === "case-view__map-token"),
    );
    expect(token).toBeDefined();

    handle.setReduced(true);
    expect(scheduled).toHaveLength(0);

    handle.setReduced(false);
    expect(scheduled).toHaveLength(1);

    token!.setAttribute.mockClear();
    scheduled.shift()!(16);
    expect(token!.setAttribute).toHaveBeenCalledWith("transform", "translate(4 9)");
    expect(scheduled).toHaveLength(1);

    handle.dispose();
  });
});
