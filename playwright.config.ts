import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./testing/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 20_000,
  snapshotPathTemplate: "{testDir}/{arg}{ext}",
  expect: {
    timeout: 5_000,
  },
  use: {
    baseURL: "http://127.0.0.1:4173",
    headless: true,
  },
  webServer: {
    command:
      "pnpm exec vite build && pnpm exec vite preview --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
  },
});
