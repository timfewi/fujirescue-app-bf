import { defineConfig } from "@playwright/test";

const worker = process.env.WORKER_E2E === "1";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: {
    baseURL: worker ? "http://127.0.0.1:8787" : "http://127.0.0.1:5174",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: worker
    ? undefined
    : {
        command: "bun run dev",
        url: "http://127.0.0.1:5174/api/config",
        reuseExistingServer: true,
      },
});
