import { defineConfig } from "@playwright/test";
// Runs the production builds (pnpm build) against the local stack (pnpm db:start). Every test makes its own fictional family.
const serve = (command: string, port: number) => ({ command, port, reuseExistingServer: !process.env.CI, timeout: 30_000 });
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/e2e.json" }]],
  use: {
    channel: process.env.CI ? undefined : "chrome",
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
    actionTimeout: 10_000,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "mobile", testMatch: "app/**/*.spec.ts", use: { baseURL: "http://localhost:4081", viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: "web", testMatch: "web/**/*.spec.ts", use: { baseURL: "http://localhost:4000", viewport: { width: 1280, height: 800 } } },
    { name: "admin", testMatch: "admin/**/*.spec.ts", use: { baseURL: "http://localhost:4001", viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    serve("node scripts/serve-static.mjs apps/mobile/dist 4081", 4081),
    serve("node_modules/.bin/next start apps/web -p 4000", 4000),
    serve("node_modules/.bin/next start apps/admin -p 4001", 4001),
  ],
});
