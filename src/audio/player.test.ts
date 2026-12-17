import { afterEach, expect, it, vi } from "vitest";
import { stride, ticks } from "./analysis";
import { createPlayer, type Player } from "./player";
import { records } from "./playlist";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((accept, fail) => {
    resolve = accept;
    reject = fail;
  });
  return { promise, resolve, reject };
}

// Media events and Play promises can arrive in either order. Leave both
// under the test's control, independent of the analysis response.
class Media extends EventTarget {
  preload = "auto";
  src = "";
  currentSrc = "";
  currentTime = 0;
  readyState = 0;
  volume = 1;
  playbackRate = 1;
  paused = true;
  ended = false;
  seeking = false;
  error: Error | null = null;
  plays: ReturnType<typeof deferred<void>>[] = [];

  play() {
    const job = deferred<void>();
    this.plays.push(job);
    this.currentSrc = this.src;
    this.paused = false;
    this.ended = false;
    this.error = null;
    return job.promise;
  }

  playing() {
    this.readyState = 4;
    this.dispatchEvent(new Event("playing"));
    this.plays.at(-1)!.resolve();
  }

  pause() { this.paused = true; }
  removeAttribute(name: string) { if (name === "src") this.src = ""; }
  load() {
    this.currentTime = 0;
    this.currentSrc = this.src;
    this.readyState = 0;
  }
}

let player: Player;

function setup() {
  const audio = new Media();
  const requests: { url: string; signal: AbortSignal; respond: (response: Response) => void }[] = [];
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", { createElement: () => audio });
  vi.stubGlobal("fetch", (url: string, { signal }: { signal: AbortSignal }) => {
    const job = deferred<Response>();
    requests.push({ url, signal, respond: job.resolve });
    return job.promise;
  });
  player = createPlayer(() => {});
  return { audio, requests, needle: player.needle };
}

function analysis(index: number) {
  const size = Math.ceil(records[index].duration * ticks) * stride;
  return new Response(new Uint8Array(size).fill(index + 1));
}

// Drain Play, fetch and Response.arrayBuffer() continuations in this turn.
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

afterEach(() => {
  player?.dispose();
  vi.unstubAllGlobals();
});

it("keeps media and analysis idle until Play and pauses when the page is hidden", () => {
  const { audio, requests, needle } = setup();
  player.sample(false);
  player.seek(12);
  expect(needle.time).toBe(0);
  expect(audio.preload).toBe("none");
  expect(audio.src).toBe("");
  expect(audio.plays).toHaveLength(0);
  expect(requests).toHaveLength(0);

  player.toggle();
  expect(audio.src).toBe("/audio/baby.mp3");
  expect(audio.plays).toHaveLength(1);
  expect(requests[0].url).toBe(records[0].levels);
  expect(needle.mode).toBe("pending");
  audio.playing();
  audio.currentTime = 2.3;
  player.sample(false);
  expect(needle.time).toBe(2.3);

  window.dispatchEvent(new Event("pagehide"));
  expect(needle.mode).toBe("paused");
  expect(audio.paused).toBe(true);
});

it("clamps seeks and queues a paused selection until Play, then wraps automatically", () => {
  const { audio, requests, needle } = setup();
  player.toggle();
  audio.playing();
  player.seek(999);
  expect(audio.currentTime).toBe(needle.song.duration);
  player.seek(-8);
  expect(audio.currentTime).toBe(0);

  player.toggle();
  player.select(-1);
  player.seek(17);
  expect(needle.index).toBe(records.length - 1);
  expect(needle.time).toBe(17);
  expect(audio.src).toBe("");
  expect(requests).toHaveLength(1);
  expect(audio.plays).toHaveLength(1);

  player.toggle();
  audio.dispatchEvent(new Event("loadedmetadata"));
  expect(audio.currentTime).toBe(17);
  audio.playing();
  audio.ended = true;
  audio.dispatchEvent(new Event("ended"));
  expect(needle.index).toBe(0);
  expect(needle.time).toBe(0);
  expect(audio.plays).toHaveLength(3);
  expect(requests).toHaveLength(2);
});

it("ignores late Play failures and analyses from the previous track", async () => {
  const { audio, requests, needle } = setup();
  player.toggle();
  player.select(1);
  audio.playing();
  requests[1].respond(analysis(1));
  await settle();
  expect(needle.raw[0]).toBe(2);

  audio.plays[0].reject(new Error("replaced"));
  requests[0].respond(analysis(0));
  await settle();
  expect(needle.raw[0]).toBe(2);
  expect(needle.index).toBe(1);
  expect(needle.mode).toBe("playing");
  expect(audio.paused).toBe(false);

  player.select(0);
  audio.playing();
  await settle();
  expect(needle.raw[0]).toBe(1);
  expect(requests).toHaveLength(2);
});

it("ignores cancellation races even when the same track is played again", async () => {
  const { audio, requests, needle } = setup();
  player.toggle();
  player.toggle();
  expect(needle.mode).toBe("idle");
  player.toggle();
  audio.plays[0].reject(new Error("cancelled"));
  requests[0].respond(analysis(0));
  await settle();
  expect(needle.mode).toBe("pending");
  expect(audio.paused).toBe(false);
  audio.playing();
  expect(needle.mode).toBe("playing");
  expect(needle.raw[0]).toBe(1);
});

it("recovers from a missing recording and retries incomplete analysis without stopping playback", async () => {
  const { audio, requests, needle } = setup();
  player.toggle();
  audio.error = new Error("recording unavailable");
  audio.dispatchEvent(new Event("error"));
  audio.plays[0].reject(audio.error);
  requests[0].respond(new Response(null, { status: 404 }));
  await settle();
  expect(needle.mode).toBe("error");
  expect(needle.available).toBe(false);

  player.toggle();
  audio.playing();
  requests[1].respond(new Response(new Uint8Array(8)));
  await settle();
  expect(needle.mode).toBe("playing");
  expect(needle.raw.length).toBe(0);
  player.toggle();
  player.toggle();
  audio.playing();
  requests[2].respond(analysis(0));
  await settle();
  expect(needle.raw[0]).toBe(1);
});

it("aborts pending work on disposal and cannot be revived by late completions", async () => {
  const { audio, requests, needle } = setup();
  player.toggle();
  player.dispose();
  player.dispose();
  expect(requests[0].signal.aborted).toBe(true);
  expect(audio.paused).toBe(true);
  expect(audio.src).toBe("");
  requests[0].respond(analysis(0));
  audio.playing();
  player.toggle();
  await settle();
  expect(needle.mode).toBe("idle");
  expect(needle.raw.length).toBe(0);
  expect(audio.plays).toHaveLength(1);
});

it("stops the media clock until the last of several quick seeks settles", () => {
  const { audio } = setup();
  player.toggle();
  audio.playing();

  audio.seeking = true;
  player.seek(40);
  player.seek(80);
  expect(audio.playbackRate).toBe(0);
  audio.dispatchEvent(new Event("seeked"));
  expect(audio.playbackRate).toBe(0);

  audio.seeking = false;
  audio.dispatchEvent(new Event("seeked"));
  expect(audio.currentTime).toBe(80);
  expect(audio.playbackRate).toBe(1);
});
