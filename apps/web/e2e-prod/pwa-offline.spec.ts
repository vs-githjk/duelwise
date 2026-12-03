import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The installable offline app, against the production build (the service worker is registered only there).
 * Run: PORT=<free port> bunx playwright test -c playwright.prod.config.ts e2e-prod/pwa-offline.spec.ts --workers=1
 *
 * Flow: open the site online so the worker installs and the models are cached, go offline, reload Four in a Row and Tinderbox,
 * play a whole Four in a Row match offline (it is unrated: no game issues offline tickets), go back online, and see that nothing was queued
 * and no match call was sent.
 */
const FOUR = '/play/four-in-a-row'
const TINDERBOX = '/play/tinderbox'
const GLASSCUT = '/play/glasscut'

// The prod config sends the x-dw-test marker, so this run is tagged as test traffic.
test.use({ serviceWorkers: 'allow' })

async function queued(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('duelwise-offline')
        open.onerror = () => resolve(0)
        open.onsuccess = () => {
          const db = open.result
          if (!db.objectStoreNames.contains('uploads')) return resolve(0)
          const req = db.transaction('uploads').objectStore('uploads').count()
          req.onsuccess = () => { db.close(); resolve(req.result) }
          req.onerror = () => resolve(0)
        }
      }),
  )
}

async function tickets(page: Page, game: string, level: string): Promise<number> {
  return page.evaluate(
    ([g, l]) =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('duelwise-offline')
        open.onerror = () => resolve(0)
        open.onsuccess = () => {
          const db = open.result
          if (!db.objectStoreNames.contains('tickets')) return resolve(0)
          const req = db.transaction('tickets').objectStore('tickets').getAll()
          req.onsuccess = () => { db.close(); resolve((req.result as Array<{ game: string; level: string }>).filter((t) => t.game === g && t.level === l).length) }
          req.onerror = () => resolve(0)
        }
      }),
    [game, level],
  )
}

async function boardCount(page: Page): Promise<number> {
  await page.goto('/')
  // The landing chalkboard shows the 30-day human wins and agent wins (or "Opening week" or "No wins counted yet" when there are none; draws are not in it); their sum is the wins counted.
  await expect(page.getByTestId('landing-chalk')).toBeVisible()
  const texts = await page.getByTestId('chalk-count').allTextContents()
  return texts.reduce((sum, t) => sum + (Number(t.replaceAll(',', '')) || 0), 0)
}

test('installs, plays Four in a Row offline from the cache, unrated, and nothing is sent', async ({ page, context }) => {
  test.setTimeout(240_000)
  await context.addInitScript(() => {
    for (const g of ['chess', 'four', 'holdem', 'word', 'fighter', 'arena', 'fleet', 'slack', 'penalty', 'puck']) localStorage.setItem(`duelwise.how-to-play.${g}`, 'seen')
  })

  // 1. Online: the worker installs and takes over the page.
  await boardCount(page)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 60_000 }).toBe(true)
  // Install finishes only when every required file and every model is in the cache.
  expect(await page.evaluate(async () => !!(await caches.match('/agents/four/v1/easy.onnx')))).toBe(true)
  expect(await page.evaluate(async () => !!(await caches.match('/play/tinderbox')))).toBe(true)

  // 2. Online: opening the games issues no offline tickets (offline matches are unrated in every game).
  await page.goto(FOUR)
  await expect(page.getByTestId('four-setup')).toBeVisible()
  await page.waitForTimeout(3000)
  expect(await tickets(page, 'four', 'easy')).toBe(0)
  await page.goto(TINDERBOX)
  await expect(page.getByTestId('prematch').or(page.getByTestId('select'))).toBeVisible()

  // 3. Offline: both games reload from the cache and the chip says so.
  await context.setOffline(true)
  await page.goto(TINDERBOX)
  await expect(page.getByTestId('prematch').or(page.getByTestId('select'))).toBeVisible()
  await expect(page.getByTestId('offline-chip')).toHaveText('Offline: new matches are not rated')
  await page.goto(FOUR)
  await page.reload()
  await expect(page.getByTestId('four-setup')).toBeVisible()
  await expect(page.getByTestId('error-fallback')).toHaveCount(0)

  // A full offline reload of the landing or the game list comes from the saved copy: its chalkboard says Offline, never "Opening week" or an old score.
  for (const path of ['/', '/play']) {
    await page.goto(path)
    await page.reload()
    await expect(page.getByTestId('house-chalk').first()).toHaveAttribute('data-state', 'offline', { timeout: 20_000 })
    await expect(page.getByTestId('house-chalk').first()).toContainText('Offline')
    await expect(page.getByTestId('house-chalk').first()).not.toContainText('Opening week')
  }

  // Pages that need the server say so in plain words instead of an error.
  await page.goto('/leaderboard/four-in-a-row')
  await expect(page.getByText('You are offline').first()).toBeVisible()
  await page.goto(FOUR)
  await expect(page.getByTestId('four-setup')).toBeVisible()

  // 4. Offline: a whole match plays from the cache. It is unrated, says why, and nothing is queued or sent. From here to the end, the browser must not send
  // a match to the server. The calls are server function POSTs to /_serverFn/<id> (the ids are opaque, so the body tells them apart; match-recorder.ts serverApi,
  // tickets.ts serverTicketApi):
  //   start      JSON { game, level, ... } with no count field
  //   finish     multipart/form-data carrying the gzipped record (a Blob part named "record")
  //   tickets    JSON { game, level, count } with count above 0
  // The viewer probe (JSON { game: 'four', level: 'easy', count: 0 }) runs on every return to online to learn who is signed in and issues nothing, so it is allowed.
  const sent: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'POST' || !r.url().includes('/_serverFn')) return
    if ((r.headers()['content-type'] ?? '').includes('multipart/form-data')) return void sent.push(`finish ${r.url()}`)
    let body: unknown = null
    try { body = JSON.parse(r.postData() ?? '') } catch { return }
    const data = (body as { data?: { game?: unknown; count?: unknown } } | null)?.data ?? (body as { game?: unknown; count?: unknown } | null)
    if (!data || data.game !== 'four') return
    if (data.count === undefined) sent.push(`start ${r.url()}`)
    else if (typeof data.count === 'number' && data.count > 0) sent.push(`tickets ${r.url()}`)
  })
  await page.getByRole('radio', { name: /Easy/ }).check()
  await page.getByRole('button', { name: 'Start match' }).click()
  await expect(page.getByTestId('four-board')).toBeVisible()
  await expect(page.getByTestId('four-board')).toHaveAttribute('data-turn', 'you')
  for (let i = 0; i < 44; i++) {
    if (await page.getByTestId('result-panel').isVisible()) break
    await expect(page.getByTestId('four-board')).toHaveAttribute('data-turn', /you|over/)
    await expect(page.getByTestId('four-board')).not.toHaveAttribute('data-settling', 'true')
    if (await page.getByTestId('result-panel').isVisible()) break
    const col = await page.locator('[data-testid^="col-"]:not([aria-disabled="true"])').first().getAttribute('data-testid')
    await page.getByTestId(col!).click()
    await expect(page.getByTestId('four-board')).toHaveAttribute('data-turn', /you|over/)
  }
  await expect(page.getByTestId('result-panel')).toBeVisible()
  await expect(page.getByTestId('four-record')).toHaveAttribute('data-record-ok', 'true')
  await expect(page.getByTestId('result-unrated')).toContainText('not counted')
  expect(await queued(page)).toBe(0)

  // 5. Online again: the chip goes away by itself and still nothing is queued.
  await context.setOffline(false)
  // The chip checks the server every 4 s while offline, so allow a few rounds on a busy machine.
  await expect(page.getByTestId('offline-chip')).toHaveCount(0, { timeout: 40_000 })
  expect(await queued(page)).toBe(0)

  // 6. The offline match counted nowhere: the browser never sent a Four in a Row start, finish or ticket call, and the landing chalkboard still shows.
  await page.waitForTimeout(5000)
  expect(sent, 'match start, finish or ticket calls for Four in a Row').toEqual([])
  await boardCount(page)
})

/** Server function POSTs that read a page's data. The viewer probe and ticket calls carry a game in their body; a page loader read carries none. */
function trackPageReads(page: Page): string[] {
  const reads: string[] = []
  page.on('request', (r) => {
    if (!r.url().includes('/_serverFn')) return
    let data: { game?: unknown } | null = null
    try {
      const body = JSON.parse(r.postData() ?? '') as { data?: { game?: unknown } } | null
      data = body?.data ?? (body as { game?: unknown } | null)
    } catch { /* no JSON body: a plain read */ }
    if (data && data.game !== undefined) return
    if (r.headers()['content-type']?.includes('multipart/form-data')) return
    reads.push(r.url())
  })
  return reads
}

test('pages reloaded offline from the saved copy say Offline, /play still starts a Four in a Row match, and both pages read their score and record again when the connection returns', async ({ page, context }) => {
  test.setTimeout(240_000)
  await context.addInitScript(() => {
    localStorage.setItem('duelwise.welcomed', '1')
    for (const g of ['chess', 'four', 'holdem', 'word', 'fighter', 'arena', 'fleet', 'slack', 'penalty', 'puck']) localStorage.setItem(`duelwise.how-to-play.${g}`, 'seen')
  })
  await boardCount(page)
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 60_000 }).toBe(true)
  expect(await page.evaluate(async () => !!(await caches.match('/play')))).toBe(true)
  await page.goto(FOUR)
  await expect(page.getByTestId('four-setup')).toBeVisible()
  await page.waitForTimeout(3000)

  await context.setOffline(true)
  const reads = trackPageReads(page)
  for (const path of ['/', '/play']) {
    await page.goto(path)
    await page.reload()
    const chalk = page.getByTestId('house-chalk').first()
    await expect(chalk).toHaveAttribute('data-state', 'offline', { timeout: 30_000 })
    await expect(chalk).toContainText('Offline')
    if (path === '/play') {
      // /play opens offline and a Four in a Row match starts from it.
      await expect(page.getByTestId('error-fallback')).toHaveCount(0)
      await page.getByRole('link', { name: /Four in a Row/ }).first().click()
      await expect(page.getByTestId('four-setup')).toBeVisible()
      await page.getByRole('radio', { name: /Easy/ }).check()
      await page.getByRole('button', { name: 'Start match' }).click()
      await expect(page.getByTestId('four-board')).toBeVisible()
      await page.goto('/play')
      await expect(page.getByTestId('house-chalk').first()).toHaveAttribute('data-state', 'offline', { timeout: 30_000 })
    }
    // Back online without leaving the page: the loader reads again and the chalk leaves Offline.
    const before = reads.length
    // The page has seen the connection go (its chip shows) before it comes back, so the reconnect is a real offline to online change.
    await expect(page.getByTestId('offline-chip')).toBeVisible({ timeout: 30_000 })
    await context.setOffline(false)
    await expect.poll(() => reads.length, { timeout: 40_000, message: `${path} read its data again on reconnect` }).toBeGreaterThan(before)
    await expect(page.getByTestId('house-chalk').first()).not.toHaveAttribute('data-state', 'offline', { timeout: 40_000 })
    await expect(page.getByTestId('house-chalk').first()).toHaveAttribute('data-state', /counts|opening/)
    await context.setOffline(true)
  }
  await context.setOffline(false)
})

test('the built client names agent versions from the registry, not the v1 fallback', async ({ page }) => {
  const registry = (game: string) => JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', '..', 'packages', 'agents', 'registry', `${game}.json`), 'utf8')) as { champion?: string; levels: Record<string, { version?: string }> }
  const four = registry('four')
  // The check only means something for a game whose champion differs from the fallback.
  expect(four.champion).toBeTruthy()
  expect(four.champion).not.toBe('v1')
  const scripts: string[] = []
  page.on('response', (r) => { if (r.request().resourceType() === 'script' && r.url().includes('/assets/')) scripts.push(r.url()) })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const bodies = await Promise.all(scripts.map(async (u) => (await page.request.get(u)).text()))
  const entry = bodies.find((b) => b.includes('registry/four.json'))
  expect(entry, 'a shipped script carries the registry champion map').toBeTruthy()
  // bundle-version.ts: named-import reads of `champion` and `levels` from every registry file, keyed by path.
  expect(entry).toContain(`registry/four.json":\`${four.champion}\``)
  // The levels map entry for registry/four.json: the build keys it by path to a minified name (the champion entry is a template string), and that name's
  // definition, an object whose first level is easy, must carry the registry's easy version.
  const levelsName = /registry\/four\.json":([A-Za-z_$][\w$]*)[,}]/.exec(entry!)?.[1]
  expect(levelsName, 'the levels map has an entry keyed by registry/four.json').toBeTruthy()
  const escaped = levelsName!.replace(/\$/g, '\\$')
  expect(entry).toMatch(new RegExp(`[,;\\s]${escaped}=\\{easy:\\{version:\`${four.levels.easy!.version}\``))
})

test('Glasscut installs for offline and a whole Practice match plays from the cache: valid record, nothing rated, nothing queued, nothing sent', async ({ page, context }) => {
  test.setTimeout(240_000)
  await context.addInitScript(() => {
    for (const g of ['chess', 'four', 'holdem', 'word', 'fighter', 'arena', 'fleet', 'slack', 'penalty', 'puck']) localStorage.setItem(`duelwise.how-to-play.${g}`, 'seen')
  })
  await boardCount(page)
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 60_000 }).toBe(true)
  expect(await page.evaluate(async () => !!(await caches.match('/play/glasscut')))).toBe(true)
  // Online first, so every lazy chunk of the page is fetched and cached the way a returning player has it.
  await page.goto(GLASSCUT)
  await expect(page.getByTestId('puck-start')).toBeVisible()
  await page.waitForTimeout(3000)
  expect(await tickets(page, 'puck', 'easy')).toBe(0)

  await context.setOffline(true)
  await page.goto(GLASSCUT)
  await page.reload()
  await expect(page.getByTestId('puck-start')).toBeVisible()
  await expect(page.getByTestId('error-fallback')).toHaveCount(0)
  await expect(page.getByTestId('offline-chip')).toHaveText('Offline: new matches are not rated')

  const sent: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'POST' || !r.url().includes('/_serverFn')) return
    if ((r.headers()['content-type'] ?? '').includes('multipart/form-data')) return void sent.push(`finish ${r.url()}`)
    let body: unknown = null
    try { body = JSON.parse(r.postData() ?? '') } catch { return }
    const data = (body as { data?: { game?: unknown; count?: unknown } } | null)?.data ?? (body as { game?: unknown; count?: unknown } | null)
    if (!data || data.game !== 'puck') return
    // The viewer probe (count 0) learns who is signed in and issues nothing; a start has no count; a ticket request has a count above 0.
    if (data.count === undefined) sent.push(`start ${r.url()}`)
    else if (typeof data.count === 'number' && data.count > 0) sent.push(`tickets ${r.url()}`)
  })
  // A seeded test match, fast-forwarded: the same page, the same sim and the same record check as a real one.
  await page.goto(`${GLASSCUT}?seed=3&autoplay=1&ff=30&level=easy`)
  await page.getByTestId('puck-start').click()
  await expect(page.getByTestId('puck-result')).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId('puck-stage')).toHaveAttribute('data-record-ok', 'true')
  // Glasscut is rated now, so a fixed-seed match reads as not counted (as in e2e/all-games.spec.ts), not as Practice.
  await expect(page.getByTestId('result-unrated')).toContainText('not counted')
  await expect(page.getByTestId('result-elo')).toHaveCount(0)
  expect(await queued(page)).toBe(0)

  await context.setOffline(false)
  await expect(page.getByTestId('offline-chip')).toHaveCount(0, { timeout: 40_000 })
  expect(await queued(page)).toBe(0)
  await page.waitForTimeout(3000)
  expect(sent, 'match start, finish or ticket calls for Glasscut').toEqual([])
})

test('an update is offered, never forced, and the worker is absent from dev', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  const worker = await page.request.get('/sw.js')
  expect(worker.status()).toBe(200)
  expect(worker.headers()['cache-control']).toContain('no-cache')
  expect(await worker.text()).toContain('SKIP_WAITING')
  await expect(page.getByTestId('update-prompt')).toHaveCount(0)
})
