import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { elevations } from "./ridge";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Tatra terrain", () => {
  it("decodes the summit of Giewont and the distant ridge in metres", async () => {
    const tile = readFileSync(new URL("../../assets/tatry.bin", import.meta.url));
    vi.stubGlobal("fetch", () => new Response(new Uint8Array(tile)));

    const [near, far] = await elevations();
    expect(near).toHaveLength(273 * 57);
    expect(near[45 * 273 + 136]).toBe(1865);
    expect(far).toHaveLength(321 * 77);
    expect(Math.max(...far)).toBeGreaterThan(2500);
    expect(Math.max(...far)).toBeLessThan(2700);
  });

  it("retains the embedded foreground when the horizon is unavailable", async () => {
    vi.stubGlobal("fetch", () => new Response(null, { status: 503 }));
    const [near, far] = await elevations();
    expect(near[45 * 273 + 136]).toBe(1865);
    expect(far).toHaveLength(0);
  });

  it("cancels the pending download when scene preparation is discarded", async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      "fetch",
      (_url: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason));
        }),
    );

    const loading = elevations(controller.signal);
    controller.abort();
    await expect(loading).rejects.toBe(controller.signal.reason);
  });
});
