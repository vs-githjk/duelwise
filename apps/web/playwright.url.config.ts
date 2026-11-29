import { defineConfig, devices } from '@playwright/test'

/**
 * Runs the specs that are meant for an already running site (set PROD_URL), such as e2e/prod-mount.spec.ts after a production build or a deploy.
 * No web server is started and no storage is pre-seeded, so every visitor is a first-time visitor.
 * Example: PROD_URL=http://localhost:3693 npx playwright test -c playwright.url.config.ts
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: /prod-mount\.spec\.ts/,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list']],
  use: { baseURL: process.env.PROD_URL, trace: 'retain-on-failure', extraHTTPHeaders: { 'x-dw-test': '1' }, launchOptions: process.env.DW_MUTE ? { args: ['--mute-audio'] } : {} },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
