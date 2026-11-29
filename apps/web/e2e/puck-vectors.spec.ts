import { expect, test } from '@playwright/test'

// Dev-only page /dev/puck-vectors replays the committed air hockey matches in the browser engine and must reproduce every Bun hash.
// Chromium: bunx playwright test e2e/puck-vectors.spec.ts
// WebKit:   PORT=<free port> node_modules/.bin/playwright test -c playwright.webkit.config.ts e2e/puck-vectors.spec.ts
test('every committed match reproduces its hash in this engine', async ({ page, browserName }) => {
  test.setTimeout(150_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/dev/puck-vectors')
  await expect(page.getByTestId('pv-state')).not.toHaveAttribute('data-state', 'running', { timeout: 120_000 })
  const text = (await page.getByTestId('pv-result').textContent()) ?? ''
  await expect(page.getByTestId('pv-state'), `${browserName}: ${text}`).toHaveAttribute('data-state', 'pass')
  const r = JSON.parse(text) as { matched: number; total: number; engine: string; ms: number }
  console.log(`puck vectors ${browserName}: ${r.matched}/${r.total} in ${r.ms} ms (${r.engine})`)
  expect(r.total).toBe(300)
  expect(r.matched).toBe(300)
  expect(errors).toEqual([])
})

// The opponent is part of the record the server checks, so its code stream and its network's logits must be the same bits here as in Bun.
test('opponent and policy vectors match the server bit for bit', async ({ page, browserName }) => {
  test.setTimeout(300_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/dev/puck-vectors')
  await expect(page.getByTestId('pv-opp-state')).not.toHaveAttribute('data-state', 'running', { timeout: 240_000 })
  const text = (await page.getByTestId('pv-opp-result').textContent()) ?? ''
  await expect(page.getByTestId('pv-opp-state'), `${browserName}: ${text}`).toHaveAttribute('data-state', 'pass')
  const r = JSON.parse(text) as { streams: number; streamsMatched: number; logits: number; logitsMatched: number; ms: number; engine: string }
  console.log(`puck opponent vectors ${browserName}: ${r.streamsMatched}/${r.streams} code streams, ${r.logitsMatched}/${r.logits} logit sets in ${r.ms} ms (${r.engine})`)
  expect(r.streams).toBe(8)
  expect(r.streamsMatched).toBe(8)
  expect(r.logits).toBeGreaterThanOrEqual(60)
  expect(r.logitsMatched).toBe(r.logits)
  expect(errors).toEqual([])
})
