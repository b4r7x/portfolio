import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { expect, test } from "vitest";
import { stride, ticks } from "../../src/audio/analysis";
import { records } from "../../src/audio/playlist";
import { scanSurface } from "../../src/scene/effects/polarity";
import { projects } from "../../src/shared/projects";

function sha256(data: string | Buffer) {
  return createHash("sha256").update(data).digest("hex");
}

test("the R8 atlas and the text printed during theme changes retain their original artwork", () => {
  const atlas = readFileSync("src/scene/assets/source-atlas.bin");
  expect(atlas.byteLength).toBe(256 * 704);
  expect(sha256(atlas)).toBe("781175813057620ce3c702f3120d5a00450d41dd6fc6a7350c393eb6c3fd91c1");
  expect(sha256(scanSurface)).toBe("543ad62b8d76ed81d6db30061329d23c2c1b8353fa08a9bb09b317cfda589e2f");
});

test("project films ship both video formats, a poster and a still", () => {
  expect(projects.find(({ slug }) => slug === "diffgazer")?.media.kind).toBe("video");
  for (const { media } of projects) {
    if (media.kind !== "video") continue;
    expect(media.poster).toMatch(/\.jpg$/);
    expect(media.still.src).toMatch(/\.jpg$/);
    expect(media.poster).not.toBe(media.still.src);
    expect(media.sources.map(({ type }) => type).sort()).toEqual(["video/mp4", "video/webm"]);
    for (const { src, type } of media.sources) {
      expect(type).toBe(`video/${src.split(".").at(-1)}`);
    }
    for (const path of [media.poster, media.still.src, ...media.sources.map(({ src }) => src)]) {
      expect(path).toMatch(/^\/media\/[\w-]+\.\w+$/);
      expect(statSync(`public${path}`).size, path).toBeGreaterThan(0);
    }
  }
});

// The mixes are optional in a clean checkout. Each local export must still
// match the recording that was used to generate its stem analysis.
const mixes: Record<string, string> = {
  baby: "1867dad59033bc2e52ce8ea66d9355e58e0e34b5908c5e1eb46d351261095e8f",
  bipolar: "e781d67055ea1b7fecc3c3d92c1e330b55dac53a1b936bdee41b0178fae73d72",
  ethnic: "8cf23827e979d9015078f0b28beae47452751e7dc6e78e2fa1bffac9aa1239e7",
  hexagon: "cb48f9d5399acc882b192942fa4c04f44be07f6b1f8420595d18ccd152ae7e50",
  mehico: "9e3d6e4afb01b515891f16e242da8d843add2a05b5f84eea8172deb89e1e6b11",
  family: "853da8987ba17519d644128f762e534632b9a3e346a5a5a3493ddafc9e340436",
};

test("every recording has a waveform, complete 60 Hz analysis and a matching local mix when present", () => {
  expect(records.map(({ id }) => id).sort()).toEqual(Object.keys(mixes).sort());
  expect([ticks, stride]).toEqual([60, 23]);
  for (const { id, levels, duration, mix, preview } of records) {
    const path = `src/audio/masters/${id}.bin`;
    expect(levels).toBe(`/${path}`);
    expect(statSync(path).size, path).toBe(Math.ceil(duration * ticks) * stride);
    expect(preview).toHaveLength(288);
    expect(mix).toBe(`/audio/${id}.mp3`);
    const file = `public${mix}`;
    if (existsSync(file)) expect(sha256(readFileSync(file)), file).toBe(mixes[id]);
  }
});
