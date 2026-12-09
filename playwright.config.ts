import { defineConfig, devices } from '@playwright/test';

// Only Chromium is available in this environment: the "iPhone" project emulates
// the iPhone 13 viewport, touch and user agent on Chromium (see DECISIONS.md).
export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
  },
  projects: [
    {
      name: 'iphone',
      use: { ...devices['iPhone 13'], browserName: 'chromium', defaultBrowserType: 'chromium' },
    },
    { name: 'android', use: { ...devices['Pixel 7'] } },
    // The smallest screen (320 × 568): only the layout checks.
    {
      name: 'iphone-se',
      testMatch: /layout\.spec\.ts/,
      use: { ...devices['iPhone SE'], browserName: 'chromium', defaultBrowserType: 'chromium' },
    },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
