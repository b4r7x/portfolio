import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "src/**/*.test.ts",
      "testing/tooling/**/*.test.ts",
    ],
  },
});
