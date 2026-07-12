import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "./" : "/",
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      input: {
        portfolio: "index.html",
        concepts: "concepts.html",
      },
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("/three/examples/") || id.includes("/three-stdlib/")) {
            return "three-addons";
          }
          if (id.includes("/three/")) return "three-core";
          if (id.includes("/troika-")) return "troika";
          if (id.includes("/gsap/")) return "motion";
          return undefined;
        },
      },
    },
  },
}));
