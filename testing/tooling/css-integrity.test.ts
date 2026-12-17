import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { expect, test } from "vitest";

const loader = "src/app/styles/loader.css";
const manifest = "src/styles.css";
const order = [
  "./app/styles/base.css",
  "./app/styles/typography.css",
  "./app/styles/header.css",
  "./app/styles/index-menu.css",
  "./app/styles/sections.css",
  "./app/styles/form.css",
  "./app/styles/work.css",
  "./cases/styles/reader.css",
  "./cases/styles/chapters.css",
  "./cases/styles/media.css",
  "./audio/player.css",
  "./cases/styles/catalogue.css",
  "./app/styles/theme.css",
  "./app/styles/lettering.css",
  "./cases/styles/typography.css",
];

function links(rel: string) {
  const html = readFileSync("index.html", "utf8").replace(/<!--[\s\S]*?-->/g, "");
  return Array.from(html.matchAll(/<link\s+([^>]+)>/gi), ([, attributes]) =>
    Object.fromEntries(
      Array.from(attributes.matchAll(/([\w-]+)(?:\s*=\s*["']([^"']*)["'])?/g), ([, key, value]) => [
        key.toLowerCase(),
        value ?? "",
      ]),
    ),
  ).filter((link) => link.rel === rel);
}

test("the loader stylesheet precedes the single ordered application manifest", () => {
  expect(links("stylesheet").map(({ href }) => href)).toEqual([`/${loader}`, `/${manifest}`]);
  const imports = readFileSync(manifest, "utf8").trim().split(/\r?\n/).map((line) => {
    const match = /^@import\s+["']([^"']+)["'];$/.exec(line.trim());
    if (!match) throw new Error(`Unexpected line in ${manifest} — ${line}`);
    return match[1];
  });
  expect(imports).toEqual(order);
});

test("the loader and manifest account for every local stylesheet exactly once", () => {
  const leaves = [loader, ...order.map((path) => join("src", path))];
  const files = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".css"))
    .map((name) => resolve("src", name));
  expect(files.sort()).toEqual([manifest, ...leaves].map((path) => resolve(path)).sort());

  for (const path of leaves) {
    const css = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css, path).not.toMatch(/@import\b/i);
  }
});

// Text metrics and the canvas glyph positions depend on the exact font files.
const fonts: Record<string, string> = {
  "archivo-variable-latin-ext.woff2": "ff4f17d21930e36d6d93baba663e624cb767afc3feebf7adaebd82242638de05",
  "archivo-variable-latin.woff2": "8f704806dbedeaaeca334b11ec348bc3ac3a439d6431544b3afb54f534ee4967",
  "fragment-mono-latin-ext.woff2": "54f55ef4bf2e5789b18f862e037e4eb28920048f1d8e7892c090fda9b698312d",
  "fragment-mono-latin.woff2": "44c4e39bff5e76652a24a872cbebabccbcfb20f62c4633b27c1f2745cba86b56",
  "ibm-plex-mono-latin-ext.woff2": "7ba7a2b0f611cda114878d9412ed356481ee5232c7b188ac2fad4d01dd6c4263",
  "ibm-plex-mono-latin.woff2": "7ced53420784c93cecccb7c27237594f0e41e5a7990581565f0aef8eda9e9d2f",
};

test("the local font faces cover both Latin subsets and match the document preloads", () => {
  const typography = "src/app/styles/typography.css";
  const css = readFileSync(typography, "utf8");
  const faces = Array.from(css.matchAll(/@font-face\s*\{([^}]+)\}/g), ([, face]) => {
    const family = /font-family:\s*["']([^"']+)["']/.exec(face)?.[1];
    const url = /url\(\s*["']?([^"')\s]+)["']?\s*\)/.exec(face)?.[1];
    if (!family || !url) throw new Error(`Incomplete font face in ${typography}`);
    const path = resolve(dirname(typography), url);
    const file = relative("src/fonts", path);
    expect(file.replace(/-latin(?:-ext)?\.woff2$/, "")).toBe(family.toLowerCase().replaceAll(" ", "-"));
    const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
    expect(hash, file).toBe(fonts[file]);
    return file;
  });
  expect(faces.sort()).toEqual(Object.keys(fonts).sort());
  expect(readdirSync("src/fonts").filter((file) => file.endsWith(".woff2")).sort()).toEqual(faces);
  const preloads = links("preload").filter((link) => link.as === "font");
  for (const link of preloads) {
    expect(link.type).toBe("font/woff2");
    expect(["", "anonymous"]).toContain(link.crossorigin);
  }
  expect(preloads.map(({ href }) => href).sort()).toEqual(
    ["/src/fonts/archivo-variable-latin.woff2", "/src/fonts/ibm-plex-mono-latin.woff2"],
  );
});
