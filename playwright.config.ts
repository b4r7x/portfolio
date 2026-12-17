import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "./testing/e2e",
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 6_000 },
  use: {
    baseURL,
    headless: true,
    launchOptions: {
      args: [
        ...(process.platform === "darwin" ? ["--use-angle=metal"] : []),
        "--enable-gpu",
        "--ignore-gpu-blocklist",
        "--mute-audio",
      ],
    },
  },
  webServer: {
    command:
      "pnpm exec vite build --outDir dist-e2e && pnpm exec vite preview --outDir dist-e2e --host 127.0.0.1 --port 4173 --strictPort",
    url: baseURL,
    reuseExistingServer: false,
  },
});
