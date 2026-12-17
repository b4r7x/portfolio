// Run locally with the stereo mix followed by bass, drums, instruments and vocal.
// The browser only plays the mix. Each tick of the transport carries measurements,
// including the signed waveform and four independently gated, time-aligned stems.
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { bassImage, glide, kitHits } from "./contour.mjs";

const rate = 44100, hz = 60, hop = rate / hz;
const read = (path) => {
  const data = execFileSync("ffmpeg", [
    "-nostdin",
    "-v",
    "error",
    "-i",
    path,
    "-vn",
    "-ar",
    String(rate),
    "-ac",
    "2",
    "-f",
    "f32le",
    "pipe:1",
  ], { maxBuffer: 256 * 1024 * 1024 });
  return new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4);
};
function press([slug, mix, ...tracks]) {
  if (!slug || !/^[a-z][a-z0-9-]*$/.test(slug) || !mix || tracks.length !== 4) {
    throw Error("Expected track key, mix, bass, drums, instruments and vocal paths, in order.");
  }
  const masters = fileURLToPath(new URL("../../src/audio/masters/", import.meta.url));
  const audio = fileURLToPath(new URL("../../public/audio/", import.meta.url));
  const file = audio + slug + ".mp3";

  // Match perceived level between songs with constant gain on the web copies.
  // No limiting, dynamics processing or rewriting of the originals.
  const { stderr, status, error } = spawnSync("ffmpeg", [
    "-hide_banner",
    "-nostdin",
    "-i",
    mix,
    "-af",
    "ebur128=peak=true:framelog=verbose",
    "-f",
    "null",
    "-",
  ], { encoding: "utf8" });
  if (error) throw error;
  const integrated = Number(stderr.match(/Integrated loudness:\s*I:\s*([-.\d]+) LUFS/)?.[1]);
  if (status !== 0 || !Number.isFinite(integrated)) throw Error(stderr.slice(-435));
  const trim = Math.min(0, -12.5 - integrated).toFixed(1);
  console.log(slug, integrated, "LUFS, gain", trim, "dB");
  const music = read(mix);
  const length = music.length / 2, frames = Math.ceil(length / hop);
  const summed = new Float32Array(length);
  const mono = Float32Array.from(summed, (_, i) => (music[2 * i] + music[2 * i + 1]) * .5);
  const { min, max, sqrt, floor } = Math;
  const clip = (x) => max(0, min(1, x));
  const stats = (values) => {
    const sorted = values.slice().sort((a, b) => a - b);
    return [.1, .5, .75, .9, .99, .999].map((t) => Number(sorted[floor(t * sorted.length)].toFixed(4)));
  };

  function measure(input, stem) {
    const level = new Float32Array(frames), edge = new Float32Array(frames);
    const peaks = new Float32Array(frames * 4);
    const stereo = new Float32Array(frames * 2);
    let previous = 0, pan = 0, spread = 0;
    for (let f = 0; f < frames; f++) {
      const start = f * hop, end = min(start + hop, length);
      let e = 0, bite = 0, side = 0, balance = 0;
      for (let i = start; i < end; i++) {
        const left = input[2 * i], right = input[2 * i + 1];
        const v = .5 * (left + right);
        e += .5 * (left * left + right * right);
        bite += (v - previous) ** 2;
        previous = v;
        if (stem) summed[i] += v;
        else {
          side += (left - right) ** 2;
          balance += right * right - left * left;
          const j = 4 * f + (i - start < 368 ? 0 : 2);
          peaks[j] = max(peaks[j], left, right);
          peaks[j + 1] = max(peaks[j + 1], -left, -right);
        }
      }
      // Side energy opens the space. Signed L/R balance controls the
      // direction. Smooth both over a few ticks without pulling the bass.
      if (!stem) {
        pan += .236 * (Math.tanh(2.84 * balance / (.28 + e)) - pan);
        spread += .175 * (clip(.94 * sqrt(side / (e + .28))) - spread);
        stereo[2 * f] = .5 + .5 * pan;
        stereo[2 * f + 1] = spread;
      }
      level[f] = sqrt(e / (end - start));
      edge[f] = sqrt(bite / (end - start));
    }
    return { level, edge, peaks, stereo };
  }
  const { level, peaks, stereo } = measure(music, false);
  let bass, drums, image;
  const [sub, kit, keys, voice] = tracks.map((filename, k) => {
    const input = read(filename);
    if (input.length !== music.length) throw Error("All clips need the same start and end.");
    if (k === 0) {
      bass = glide(input, frames, hz);
      image = bassImage(input, frames, hz);
    }
    if (k === 1) drums = kitHits(input, frames, hz);
    return measure(input, true);
  });
  function alignment(other) {
    let best = -1, offset = 0;
    for (let lag = -128; lag <= 128; lag++) {
      let a = 0, b = 0, c = 0;
      for (let i = 256; i < length - 256; i += 233) {
        const x = mono[i], y = other[i + lag];
        a += x * x;
        b += x * y;
        c += y * y;
      }
      const match = b / sqrt(a * c);
      if (match > best) {
        best = match;
        offset = lag;
      }
    }
    return { offset, similarity: best.toFixed(5) };
  }
  console.log("Stem sum against mix", alignment(summed));
  function curve(x, gate, up, down, gamma) {
    const top = stats(x)[4] || 1;
    let v = 0;
    return x.map((n) => {
      const goal = clip((n / top - gate) / (1 - gate)) ** gamma;
      v += (goal - v) * (goal > v ? up : down);
      return v;
    });
  }
  const low = curve(sub.level, .074, .47, .154, .86);
  const body = curve(kit.level, .023, .923, .223, .78);
  const bright = curve(kit.edge, .047, .916, .316, .72);
  const musicBed = curve(keys.level, .002, .166, .088, .666);
  const words = curve(voice.level, .078, .359, .147, .91);
  const loud = curve(level, .002, .792, .29, .71);
  let floorLevel = 0, lastHit = -20;
  const attacks = body.map((drum, i) => {
    const energy = drum * .62 + bright[i] * .38;
    const p = max(0, energy - floorLevel * 1.24);
    floorLevel += .22 * (energy - floorLevel);
    if (i - lastHit > 4 && p > .12) {
      lastHit = i;
      return p;
    }
    return 0;
  });
  const snap = curve(attacks, .084, 1, .294, .824);
  const tracksOut = [low, snap, musicBed, words, body, bright, loud];
  const columns = 23;
  const data = Buffer.alloc(columns * frames);
  for (let i = 0; i < frames; i++) {
    data[i * columns + 19] = 128 + Math.round(127 * image.balance[i]);
    data[i * columns + 20] = Math.round(255 * image.width[i]);
    data[i * columns + 21] = Math.round(255 * image.highL[i]);
    data[i * columns + 22] = Math.round(255 * image.highR[i]);
    data[i * columns + 17] = Math.round(255 * stereo[2 * i]);
    data[i * columns + 18] = Math.round(255 * stereo[2 * i + 1]);
    data[i * columns + 16] = Math.round(255 * bass.high[i]);
    data[i * columns + 7] = Math.round(255 * drums.ripples[i]);
    data[i * columns + 12] = Math.round(255 * drums.kick[i]);
    data[i * columns + 13] = Math.round(255 * drums.snare[i]);
    data[i * columns + 14] = Math.round(255 * bass.pitch[i]);
    data[i * columns + 15] = Math.round(255 * bass.slope[i]);
    for (let j = 0; j < tracksOut.length; j++) data[i * columns + j] = Math.round(255 * tracksOut[j][i]);
    for (let j = 0; j < 4; j++) data[i * columns + 8 + j] = Math.round(255 * clip(peaks[4 * i + j]));
  }
  console.log(
    "Kicks",
    drums.events.filter((x) => x.kick).length,
    "snares",
    drums.events.filter((x) => !x.kick).length,
  );
  console.log(drums.events.slice(0, 29).map((x) => (x.kick ? "K" : "S") + x.time.toFixed(3)).join(" "));
  const high = [];
  for (let j = 1; j < bass.pitch.length; j++) {
    if (bass.high[j] > .22 && bass.high[j - 1] <= .22) high.push(+(j / hz).toFixed(2));
  }
  console.log("High 808", high.length, high.slice(0, 22).join(" "));
  const ceiling = stats(level)[4] || 1;
  const card = Array.from({ length: 288 }, (_, i) => {
    const a = floor(i * frames / 288), b = floor((i + 1) * frames / 288);
    let value = 0;
    for (let j = a; j < b; j++) value += level[j] ** 2;
    return Math.round(255 * clip(sqrt(value / (b - a)) / ceiling));
  });
  for (const x of [level, sub.level, kit.level, keys.level, voice.level, ...tracksOut]) console.log(stats(x));
  console.log(
    "First attack",
    attacks.findIndex((x) => x > .18) / hz,
    "s. Peaks",
    attacks.filter((x) => x > .18).length,
  );
  mkdirSync(audio, { recursive: true });
  mkdirSync(masters, { recursive: true });
  execFileSync("ffmpeg", [
    "-nostdin",
    "-v",
    "error",
    "-i",
    mix,
    "-map_metadata",
    "-1",
    "-vn",
    "-codec:a",
    "libmp3lame",
    "-b:a",
    "224k",
    "-af",
    "volume=" + trim + "dB",
    "-ar",
    String(rate),
    "-write_xing",
    "1",
    "-id3v2_version",
    "0",
    "-y",
    file,
  ]);
  const output = read(file);
  console.log(
    "Decoded mix",
    alignment(Float32Array.from(summed, (_, i) => (output[2 * i] + output[2 * i + 1]) * .5)),
    output.length / 2,
  );
  writeFileSync(masters + slug + ".bin", data);
  writeFileSync(
    masters + slug + ".ts",
    `import levels from "./${slug}.bin?url";

export const master = {
  id: "${slug}",
  levels,
  duration: ${length / rate},
  preview: "${Buffer.from(card).toString("base64")}",
};
`,
  );
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) press(process.argv.slice(2));
