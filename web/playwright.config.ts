import { defineConfig, devices } from "@playwright/test";

/**
 * Salon OS · Playwright config (T1 scaffold)
 *
 * baseURL honors PLAYWRIGHT_BASE_URL so CI can override to a preview
 * deployment URL if we move away from an in-job dev server later.
 *
 * webServer is only launched when PLAYWRIGHT_SKIP_WEBSERVER !== "1".
 * This lets CI either (a) spin up `next dev` itself for parallelism, or
 * (b) let Playwright boot the server. Local runs default to auto-boot.
 */
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const skipWebServer = process.env.PLAYWRIGHT_SKIP_WEBSERVER === "1";

export default defineConfig({
  testDir: "./test/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 30_000,
  expect: { timeout: 5_000 },

  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure"
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    }
  ],

  webServer: skipWebServer
    ? undefined
    : {
        command: "pnpm dev",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        stdout: "pipe",
        stderr: "pipe"
      }
});
