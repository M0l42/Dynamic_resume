import { defineConfig, devices } from "@playwright/test";

// E2E runs against the production build served under the real GitHub Pages base path,
// so base-path bugs show up here instead of in production. Build first with the same BASE_PATH:
//   BASE_PATH=/Dynamic_resume/ npm run build && npm run test:e2e
const BASE = process.env.BASE_PATH ?? "/Dynamic_resume/";
// Headless Chromium renders WebGL through SwiftShader (software GPU, ~17 fps) by default.
// E2E_GPU=1 uses the machine's real GPU instead, for checking physics feel at real frame rates.
const webgl =
  process.env.E2E_GPU === "1"
    ? ["--enable-gpu", "--use-angle=gl", "--ignore-gpu-blocklist"]
    : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  retries: 1,
  // Every worker renders WebGL on the CPU (SwiftShader); too many at once starve each other.
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  // 800×450: these tests check game logic, not pixels. Under SwiftShader this doubles the
  // frame rate (12 → 24 fps at 1280×720 → 800×450), which keeps physics timing realistic.
  use: { baseURL: `http://localhost:4173${BASE}`, trace: "retain-on-failure", viewport: { width: 800, height: 450 } },
  webServer: {
    command: "npx vite preview --port 4173 --strictPort",
    env: { BASE_PATH: BASE },
    url: `http://localhost:4173${BASE}`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 800, height: 450 }, launchOptions: { args: webgl } },
      testIgnore: /no-webgl/,
    },
    {
      name: "no-webgl",
      use: { ...devices["Desktop Chrome"], launchOptions: { args: ["--disable-webgl", "--disable-3d-apis"] } },
      testMatch: /no-webgl/,
    },
  ],
});
