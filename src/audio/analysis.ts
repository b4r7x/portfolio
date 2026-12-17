import type { Track } from "./playlist";

// Each 60 Hz frame holds eight envelopes, four signed waveform peaks,
// kick, snare, pitch, bend, high register, stereo mix and stereo bass.
export const ticks = 60;
export const stride = 23;

async function load(song: Track, signal: AbortSignal): Promise<Uint8Array> {
  const response = await fetch(song.levels, { signal });
  if (!response.ok) throw new Error("Missing analysis");
  const data = new Uint8Array(await response.arrayBuffer());
  if (data.length !== Math.ceil(song.duration * ticks) * stride) {
    throw new Error("Incomplete analysis");
  }
  return data;
}

export function createAnalysis(signal: AbortSignal) {
  // A fast A → B → A can reuse the first in-flight request. Only the player
  // knows whether the completed analysis still belongs to the active play.
  const cache = new Map<string, Promise<Uint8Array | undefined>>();
  signal.addEventListener("abort", () => cache.clear(), { once: true });

  return (song: Track) => {
    const cached = cache.get(song.id);
    if (cached) return cached;
    const pending = load(song, signal).catch(() => {
      // The overview and playback still work. Retry on the next Play.
      cache.delete(song.id);
      return undefined;
    });
    cache.set(song.id, pending);
    return pending;
  };
}
