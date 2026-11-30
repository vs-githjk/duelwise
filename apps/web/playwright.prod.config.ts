import { defineConfig, devices } from '@playwright/test'
import { webPort } from './port.ts'

const port = webPort()

/** Production-build e2e: timing claims are only meaningful against `vite build`, never the dev server. */
export default defineConfig({
  testDir: './e2e-prod',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  // Specs start with every How to play guide marked seen (as in playwright.config.ts), so the first-visit dialog does not cover Start match.
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    extraHTTPHeaders: { 'x-dw-test': '1' },
    storageState: {
      cookies: [],
      origins: [{
        origin: `http://localhost:${port}`,
        localStorage: ['chess', 'four', 'holdem', 'word', 'fighter', 'arena', 'fleet', 'slack', 'penalty', 'puck'].map((game) => ({ name: `duelwise.how-to-play.${game}`, value: 'seen' })),
      }],
    },
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'bun run build && bun scripts/serve-prod.ts',
    cwd: import.meta.dirname,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 300_000,
  },
})
