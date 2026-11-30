import { defineConfig, devices } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webPort } from './port.ts'

const port = webPort()

// The friend specs need a local duel relay (`wrangler dev`). The run starts one itself with a throwaway signing secret made fresh for this run,
// the same secret on the relay and on the web server, and a temp folder for the relay's state. Nothing real is ever used.
// The values are kept in the environment so the worker processes, which load this file again, see the same ones.
const relayPort = 8787
process.env.DW_E2E_SECRET ??= `e2e-${crypto.randomUUID()}-${crypto.randomUUID()}`
process.env.DW_E2E_RELAY_DIR ??= mkdtempSync(join(tmpdir(), 'dw-relay-'))
const relaySecret = process.env.DW_E2E_SECRET
const relayDir = process.env.DW_E2E_RELAY_DIR
// DW_NO_RELAY=1 skips the relay for a run that has no friend specs.
const relayServer = process.env.DW_NO_RELAY
  ? []
  : [{
      command: `../../node_modules/.bin/wrangler dev --local --port ${relayPort} --ip 127.0.0.1 --persist-to ${relayDir} --var DUEL_SIGNING_SECRET:${relaySecret}`,
      cwd: join(import.meta.dirname, '..', 'duel-relay'),
      port: relayPort,
      reuseExistingServer: false,
      timeout: 120_000,
    }]
// Specs start with every How to play guide marked seen, so the first-visit dialog does not cover Start match, and with the path unlocked.
// e2e/how-to-play.spec.ts clears this to test the first visit.
const guidesSeen = {
  cookies: [],
  origins: [{
    origin: `http://localhost:${port}`,
    localStorage: [
      ...['chess', 'four', 'holdem', 'word', 'fighter', 'arena', 'fleet', 'slack', 'penalty', 'puck'].map((game) => ({ name: `duelwise.how-to-play.${game}`, value: 'seen' })),
      // Every stop of the adventure path is open (the owner escape hatch, same as ?any=1), so a spec can pick any level.
      // e2e/path.spec.ts clears it to test the locks.
      { name: 'duelwise.any', value: '1' },
      // The one-time welcome (name or skip) is already done, so a spec lands on the game picker. e2e/landing.spec.ts clears it to test the first visit.
      { name: 'duelwise.welcomed', value: '1' },
    ],
  }],
}

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  snapshotPathTemplate: '{testDir}/__screens__/{arg}{ext}',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  // Every e2e request carries the test marker, so the owner page counts these runs as test traffic.
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure', storageState: guidesSeen, extraHTTPHeaders: { 'x-dw-test': '1' } },
  // Playwright starts Chromium with --mute-audio; Vidyut wants to hear that a run is going, so the flag is dropped (also for the WebKit config, which spreads this one).
  // Set DW_MUTE=1 to keep it (overnight and unattended runs).
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: process.env.DW_MUTE ? { args: ['--mute-audio'] } : { ignoreDefaultArgs: ['--mute-audio'] } } }],
  webServer: [
    ...relayServer,
    {
    command: `bun run dev`,
    cwd: import.meta.dirname,
    url: `http://localhost:${port}`,
    // DUELWISE_DB=memory: the e2e server never opens <common root>/.data/pglite (Vidyut's dev database).
    env: { PORT: String(port), DUELWISE_DB: 'memory', DEV_LOGIN: '1', OWNER_EMAILS: 'eowner@dev.invalid', DUELWISE_AGENT_CHECK: 'off', DUEL_SIGNING_SECRET: relaySecret, DUELWISE_SIDE: process.env.DUELWISE_SIDE ?? '0', VITE_DUELWISE_SIDE: process.env.DUELWISE_SIDE ?? '0' },
    reuseExistingServer: false,
    timeout: 120_000,
    },
  ],
})
