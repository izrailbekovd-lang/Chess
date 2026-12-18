import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
// Lets a machine with a preinstalled Chromium reuse it instead of `npx playwright install`.
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    launchOptions: { executablePath },
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: /mobile\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], launchOptions: { executablePath } },
    },
    {
      name: 'iphone-se',
      testMatch: /mobile\.spec\.ts/,
      // iPhone SE viewport, touch and user agent; rendered in Chromium so CI needs one browser only.
      use: { ...devices['iPhone SE'], browserName: 'chromium', launchOptions: { executablePath } },
    },
  ],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
