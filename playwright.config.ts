import { defineConfig } from "@playwright/test";

import { previewURL, servers } from "./scripts/browser/servers";

export default defineConfig({
  testDir: "./scripts/browser",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  workers: 2,
  timeout: 30_000,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: previewURL,
    viewport: { width: 1440, height: 900 },
    contextOptions: { reducedMotion: "reduce" },
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // Start both engines, then let Chromium use the free slot when Firefox finishes.
    { name: "firefox", workers: 1, use: { browserName: "firefox" } },
    { name: "chromium", use: { browserName: "chromium" } },
  ],
  webServer: servers,
});
