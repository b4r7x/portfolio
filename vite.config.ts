import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, transformWithEsbuild } from "vite";

const root = import.meta.dirname;
const cover = resolve(root, "src/app/cover.ts");

export default defineConfig({
  // Routes use queries and hashes. Missing recordings must return 404 rather
  // than the HTML document at an audio URL.
  appType: "mpa",
  worker: { format: "es" },
  plugins: [
    {
      name: "inline-startup-cover",
      async transformIndexHtml(html) {
        // Serve the same independent first paint even if bootstrap fails to load.
        const marker = "<!-- startup-cover -->";
        if (!html.includes(marker)) throw new Error("Missing startup cover in index.html");
        const { code } = await transformWithEsbuild(readFileSync(cover, "utf8"), cover, {
          target: "es2022",
          format: "iife",
          minify: true,
          sourcemap: false,
        });
        return html.replace(marker, () => `<script>${code}</script>`);
      },
      handleHotUpdate({ file, server }) {
        if (file === cover) server.ws.send({ type: "full-reload" });
      },
    },
    {
      name: "distribution-notices",
      apply: "build",
      generateBundle() {
        const fonts = "src/fonts/licenses/";
        const licenses = readdirSync(resolve(root, fonts)).map((name) => fonts + name);
        for (const fileName of ["THIRD_PARTY_NOTICES.md", ...licenses]) {
          this.emitFile({ type: "asset", fileName, source: readFileSync(resolve(root, fileName)) });
        }
      },
    },
  ],
});
