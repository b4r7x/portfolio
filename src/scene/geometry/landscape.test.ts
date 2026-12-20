import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { panorama } from "../preparation";
import type { Stage } from "./world";

// Each fingerprint covers a scene's numeric ID, subject position and scale,
// then every mark and triangle from the approved render with both terrain tiles.
const fingerprints = [
  "48379934cbceb6309243677549daa8e611563aab9bbe71bc975cd651dc97cd7f",
  "35c855198c0f4b3e67f62e2cc833522012ca6c54d916050c5785e7e962343b45",
  "9adef0c39b140eb9748124dc5800bf880afd1f0344f37f9670ce959f84f4d9ae",
  "c360d3638d67e73732314ef7c2f8bc1e9a0fd128724114c49993269befc86362",
  "af6e536a6e45caea0068fe26659cf429a324a635a8bb3f19693fbb5cda97a29a",
  "b35b5f38fbab861feabed96a82d8ee1d1209d04dd4df2ff252ae390cadfe956a",
  "2be3a09854ef7cfc9f3471c0e4e04499394f155997082791f891e249b3c2b89f",
  "472adaef22fcbfb01426a806ade481df58d6fe0c96b3ebf12e8c98ffb1697735",
  "4a5d4a8ffe28b05678840fbc3b750e1b7fc2b91055a9a87c273672675fa45410",
  "fa597f9eefe60d50d0e1173813e319b3a1f026e57d97c1c93cd1dc612a95ae41",
  "150661a6ad5a140454bb724fa3fd9f2f37e7cf0e5a723a835b7c92b7a02c8e63",
];

type Message = { data: number | Stage | null };

function workerPort() {
  const port: { onmessage: ((message: Message) => void) | null; terminate: () => void } = {
    onmessage: null,
    terminate: vi.fn(),
  };
  vi.stubGlobal("Worker", function Worker() {
    return port;
  });
  return port;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test("transfers the full geometry of all eleven scenes in loader order", async () => {
  const terrain = readFileSync(new URL("../assets/tatry.bin", import.meta.url));
  vi.stubGlobal("fetch", async () => new Response(terrain));
  const port = workerPort();
  const transferred: ArrayBuffer[] = [];
  vi.stubGlobal("self", {
    postMessage(data: Message["data"], options?: { transfer: ArrayBuffer[] }) {
      const transfer = options?.transfer ?? [];
      transferred.push(...transfer);
      port.onmessage?.({ data: structuredClone(data, { transfer }) });
    },
  });
  const progress: number[] = [];
  const owner = new AbortController();
  const pending = panorama((ratio) => progress.push(ratio), owner.signal);
  await import("../scenery.worker");
  const stage = await pending;
  owner.abort();

  expect(port.terminate).toHaveBeenCalledTimes(1);
  expect(transferred).toHaveLength(22);
  expect(transferred.every((buffer) => buffer.byteLength === 0)).toBe(true);
  expect(progress.map((ratio) => Math.round(ratio * 1000))).toEqual([
    415, 457, 499, 541, 583, 625, 667, 709, 751, 793, 835, 877,
  ]);
  expect([...stage.keys()]).toEqual([1, 9, 7, 8, 0, 2, 3, 4, 10, 5, 6]);
  for (const [id, { pin, marks, surfaces }] of stage) {
    expect(marks).toHaveLength(204288 * 8);
    const digest = createHash("sha256")
      .update(JSON.stringify([id, ...pin]))
      .update(marks)
      .update(surfaces)
      .digest("hex");
    expect(digest, `Scene ${id}`).toBe(fingerprints[id]);
  }
}, 20000);

test("cancelling the worker suppresses later progress and never starts a second build", async () => {
  const port = workerPort();
  const fetchTerrain = vi.fn();
  vi.stubGlobal("fetch", fetchTerrain);
  const owner = new AbortController();
  const progress = vi.fn();
  const pending = panorama(progress, owner.signal);
  port.onmessage?.({ data: 0.415 });
  owner.abort();
  port.onmessage?.({ data: 0.499 });

  await expect(pending).rejects.toBe(owner.signal.reason);
  expect(port.terminate).toHaveBeenCalledTimes(1);
  expect(progress.mock.calls).toEqual([[0.415]]);
  expect(fetchTerrain).not.toHaveBeenCalled();
});

test("a failed worker hands off to cancellable main-thread generation", async () => {
  const port = workerPort();
  const fetchTerrain = vi.fn(async () => new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetchTerrain);
  const owner = new AbortController();
  const progress: number[] = [];
  const pending = panorama((ratio) => {
    progress.push(ratio);
    if (progress.length === 2) owner.abort();
  }, owner.signal);
  port.onmessage?.({ data: null });

  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(port.terminate).toHaveBeenCalledTimes(1);
  expect(fetchTerrain).toHaveBeenCalledTimes(1);
  expect(progress).toHaveLength(2);
  expect(progress[1]).toBeCloseTo(0.457);
});

test("a stalled fallback cannot keep a disposed renderer waiting", async () => {
  vi.stubGlobal("Worker", undefined);
  const started = new Promise<void>((ready) => {
    vi.stubGlobal("fetch", () => {
      ready();
      return new Promise(() => {});
    });
  });
  const owner = new AbortController();
  const progress = vi.fn();
  const pending = panorama(progress, owner.signal);
  await started;
  owner.abort();
  await expect(pending).rejects.toBe(owner.signal.reason);
  expect(progress).not.toHaveBeenCalled();
});
