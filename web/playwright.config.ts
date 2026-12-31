import { defineConfig } from "@playwright/test";
import { join } from "node:path";

const python = join(".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
// A port of its own, so that the tests never meet another program or a service that runs older code.
const API = "http://127.0.0.1:8100";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  workers: 2,
  timeout: 45_000,
  use: {
    baseURL: "http://127.0.0.1:3100",
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop-light", use: { viewport: { width: 1280, height: 900 }, colorScheme: "light" } },
    { name: "desktop-dark", use: { viewport: { width: 1280, height: 900 }, colorScheme: "dark" } },
    {
      name: "mobile-light",
      use: { viewport: { width: 375, height: 812 }, colorScheme: "light", isMobile: true, hasTouch: true },
    },
    {
      name: "mobile-dark",
      use: { viewport: { width: 375, height: 812 }, colorScheme: "dark", isMobile: true, hasTouch: true },
    },
    { name: "tablet-light", use: { viewport: { width: 768, height: 1024 }, colorScheme: "light" } },
    { name: "tablet-dark", use: { viewport: { width: 768, height: 1024 }, colorScheme: "dark" } },
  ],
  webServer: [
    {
      command: `${python} -m uvicorn api.main:app --host 127.0.0.1 --port 8100`,
      cwd: "..",
      url: `${API}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: "npm run start -- --hostname 127.0.0.1 --port 3100",
      env: { ROOSTWORTH_API_URL: API },
      url: "http://127.0.0.1:3100/map",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
