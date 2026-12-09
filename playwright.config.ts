import {defineConfig} from '@playwright/test';

// Visual baselines use the Chromium revision pinned by package-lock.json.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ?? process.env.CHROME_BIN;
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  timeout: 60000,
  expect: {timeout: 10000, toHaveScreenshot: {maxDiffPixelRatio: 0.015}},
  reporter: [['list'], ['html', {open: 'never'}]],
  outputDir: 'test-results',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  use: {
    baseURL: 'http://127.0.0.1:5176',
    viewport: {width: 1440, height: 1000},
    colorScheme: 'dark',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {browserName: 'chromium', launchOptions: {executablePath, args: ['--no-sandbox']}},
    },
    // Visual baselines are Chromium-only; workflow/a11y tests also run cross-browser.
    {name: 'firefox', testIgnore: /visuals\.spec\.ts/, use: {browserName: 'firefox'}},
    {name: 'webkit', testIgnore: /visuals\.spec\.ts/, use: {browserName: 'webkit'}},
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5176 --strictPort',
    url: 'http://127.0.0.1:5176',
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
});
