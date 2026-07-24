import { afterEach, describe, expect, it, vi } from "vitest";
import { CaseAmbient } from "./ambient";

function mockCanvas(): { canvas: HTMLCanvasElement; ctx: { clearRect: ReturnType<typeof vi.fn> } } {
  const ctx = {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    fillText: vi.fn(),
    canvas: { width: 0, height: 0 },
  };
  const canvas = {
    getContext: () => ctx,
    width: 0,
    height: 0,
    style: {},
  } as unknown as HTMLCanvasElement;
  return { canvas, ctx };
}

function stubEnvironment(): { raf: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> } {
  vi.stubGlobal("document", {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        clearRect: vi.fn(),
        fillText: vi.fn(),
        font: "",
        textAlign: "center",
        textBaseline: "middle",
        fillStyle: "",
      }),
    }),
  });
  let id = 0;
  const raf = vi.fn(() => (id += 1));
  const cancel = vi.fn();
  vi.stubGlobal("requestAnimationFrame", raf);
  vi.stubGlobal("cancelAnimationFrame", cancel);
  return { raf, cancel };
}

describe("CaseAmbient", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("settles a reduced-motion open to one static frame with no animation loop", () => {
    const { raf } = stubEnvironment();
    const { canvas, ctx } = mockCanvas();
    const ambient = new CaseAmbient(canvas);

    ambient.resize(320, 480, 1);
    ambient.settle();

    expect(ctx.clearRect).toHaveBeenCalled();
    expect(raf).not.toHaveBeenCalled();
  });

  it("resumes the animation loop when reduced motion is lifted on a settled field", () => {
    const { raf } = stubEnvironment();
    const { canvas } = mockCanvas();
    const ambient = new CaseAmbient(canvas);

    ambient.resize(320, 480, 1);
    ambient.settle();
    ambient.start();

    expect(raf).toHaveBeenCalled();
  });

  it("settles an animating field back to a static frame when reduced motion turns on", () => {
    const { raf, cancel } = stubEnvironment();
    const { canvas } = mockCanvas();
    const ambient = new CaseAmbient(canvas);

    ambient.resize(320, 480, 1);
    ambient.start();
    const scheduledId = raf.mock.results.at(-1)?.value as number;
    ambient.settle();

    expect(cancel).toHaveBeenCalledWith(scheduledId);
  });
});
