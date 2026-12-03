import { expect, test, type Page } from '@playwright/test'
import { PRODUCT } from '@duelwise/core/src/product.ts'

const WIDTHS = [390, 800, 860, 880, 1024, 1100, 1280, 1440, 1920]
const HEIGHT = (w: number) => (w < 600 ? 844 : w < 1200 ? 800 : 900)

/** Server function POSTs that read a page's data (same filter as e2e-prod/pwa-offline.spec.ts). The viewer probe and ticket calls carry a game in their body; a page loader read carries none. */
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

async function noSideScroll(page: Page) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
  expect(m.sw, 'the page scrolls sideways').toBe(m.cw)
}

test.describe('the Clubhouse', () => {
  test('landing: the server sends the doors shut with the H1, Step in and every opponent plate; the entrance then opens the room', async ({ page, request }) => {
    const html = await (await request.get('/')).text()
    expect(html).toContain('club-scene club-pre')
    expect(html).toContain('Can you beat')
    expect(html).toContain('data-testid="step-in"')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await expect(page.getByTestId('club-scene')).toHaveAttribute('data-phase', 'open', { timeout: 15_000 })
    await expect(page.getByTestId('club-scene')).not.toHaveClass(/club-pre/)
  })

  test('landing with reduced motion: no doors, the finished room at once', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } })
    const page = await ctx.newPage()
    await page.goto('/')
    await expect(page.getByTestId('club-scene')).toHaveAttribute('data-phase', 'still')
    await expect(page.locator('.club-facade')).toBeHidden()
    await expect(page.locator('.club-room')).toBeVisible()
    await ctx.close()
  })

  test('landing, a5: on a wide screen Step in sits right next to the headline, the pair is centred, and the old cue line is gone', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    const h1 = await page.getByRole('heading', { level: 1 }).boundingBox()
    const step = await page.getByTestId('step-in').boundingBox()
    expect(step!.x - (h1!.x + h1!.width), 'gap between the headline and Step in').toBeLessThan(120)
    expect(step!.y < h1!.y + h1!.height && step!.y + step!.height > h1!.y, 'same row').toBe(true)
    // One centred group: the space left of the headline equals the space right of Step in.
    expect(Math.abs(h1!.x - (1440 - (step!.x + step!.width))), 'the pitch is centred').toBeLessThan(24)
    expect(h1!.height, 'the headline is a step bigger').toBeGreaterThanOrEqual(48)
    expect(step!.height).toBeGreaterThanOrEqual(64)
    await expect(page.locator('.club-fine')).toHaveCount(0)
    await expect(page.getByTestId('club-pitch')).not.toContainText('Your first opponent')
  })

  test('landing at 390: the headline and Step in are centred', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const h1 = page.getByRole('heading', { level: 1 })
    expect(await h1.evaluate((el) => getComputedStyle(el).textAlign)).toBe('center')
    const step = (await page.getByTestId('step-in').boundingBox())!
    expect(Math.abs(step.x + step.width / 2 - 195), 'Step in is centred').toBeLessThan(2)
  })

  test('landing: beside a picture narrower than the screen the wall is plain wall colour, with no mirrored copy of the room', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 657 })
    await page.goto('/')
    await expect(page.getByTestId('club-scene')).toHaveAttribute('data-phase', 'open', { timeout: 15_000 })
    const facts = await page.evaluate(() => {
      const scene = document.querySelector<HTMLElement>('[data-testid="club-scene"]')!
      const cover = scene.querySelector<HTMLElement>('.club-cover')!
      const wall = getComputedStyle(document.documentElement).getPropertyValue('--club-wall').trim()
      const probe = document.createElement('i')
      probe.style.color = wall
      document.body.appendChild(probe)
      const wallRgb = getComputedStyle(probe).color
      probe.remove()
      return {
        gap: (scene.getBoundingClientRect().width - cover.getBoundingClientRect().width) / 2,
        sceneBg: getComputedStyle(scene).backgroundColor,
        wallRgb,
        before: getComputedStyle(cover, '::before').content,
        after: getComputedStyle(cover, '::after').content,
        pictures: scene.querySelectorAll('.club-cover img.club-room').length,
      }
    })
    expect(facts.gap, 'the picture is narrower than the scene at this size').toBeGreaterThan(20)
    expect(facts.sceneBg).toBe(facts.wallRgb)
    expect(facts.before, 'no mirrored copy on the left').toBe('none')
    expect(facts.after, 'no mirrored copy on the right').toBe('none')
    expect(facts.pictures).toBe(1)
  })

  for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [800, 1280], [860, 1180], [880, 1180], [1024, 768], [1280, 720], [1366, 657], [1440, 900], [1920, 1080]] as const) {
    test(`landing at ${w} x ${h}: all four name plates are on the picture and nothing covers them, none overlaps another${w > 320 ? ', and the headline and Step in are in view' : ''}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h })
      await page.goto('/')
      await noSideScroll(page)
      await expect(page.getByTestId('club-scene')).toHaveAttribute('data-phase', 'open', { timeout: 15_000 })
      await page.waitForTimeout(3000)
      const scene = (await page.getByTestId('club-scene').boundingBox())!
      for (const level of ['easy', 'medium', 'hard', 'champion']) {
        const plate = page.getByTestId(`fighter-${level}`)
        await plate.scrollIntoViewIfNeeded()
        const r = (await plate.boundingBox())!
        const s2 = (await page.getByTestId('club-scene').boundingBox())!
        expect(r.y, `${level} inside the scene (top)`).toBeGreaterThanOrEqual(s2.y - 1)
        expect(r.y + r.height, `${level} inside the scene (bottom)`).toBeLessThanOrEqual(s2.y + s2.height + 1)
        expect(r.x).toBeGreaterThanOrEqual(0)
        expect(r.x + r.width).toBeLessThanOrEqual(w + 1)
        const hit = await plate.evaluate((el) => { const b = el.getBoundingClientRect(); const t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!t && el.contains(t) })
        expect(hit, `${level} is the top element at its centre`).toBe(true)
      }
      // The chalkboard with the live counters is whole and inside the scene (the board is a placeholder line when no match is counted, still the same box).
      const chalk = (await page.locator('.club-land .club-chalk').boundingBox())!
      const sc = (await page.getByTestId('club-scene').boundingBox())!
      expect(chalk.y, 'chalkboard top inside the scene').toBeGreaterThanOrEqual(sc.y - 1)
      expect(chalk.y + chalk.height, 'chalkboard bottom inside the scene').toBeLessThanOrEqual(sc.y + sc.height + 1)
      expect(chalk.x).toBeGreaterThanOrEqual(0)
      expect(chalk.x + chalk.width).toBeLessThanOrEqual(w + 1)
      expect(chalk.height).toBeGreaterThan(20)
      const boxes = await Promise.all(['medium', 'easy', 'hard', 'champion'].map((l) => page.getByTestId(`fighter-${l}`).boundingBox()))
      for (let i = 1; i < boxes.length; i++) expect(boxes[i - 1]!.x + boxes[i - 1]!.width, `plate ${i} clear of the one before`).toBeLessThanOrEqual(boxes[i]!.x + 1)
      expect(scene.width).toBeGreaterThan(0)
      if (w > 320) {
        await page.evaluate(() => window.scrollTo(0, 0))
        await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 })
        await expect(page.getByTestId('step-in')).toBeInViewport({ ratio: 1 })
      }
    })
  }

  test('entrance deadline: a stalled room picture does not keep the four opponents hidden', async ({ page }) => {
    await page.route(/club34-|club169-/, () => new Promise(() => {}))
    await page.setViewportSize({ width: 390, height: 844 })
    const t0 = Date.now()
    await page.goto('/', { waitUntil: 'commit' })
    await expect(page.getByTestId('club-scene')).toHaveAttribute('data-phase', 'open', { timeout: 4000 })
    await page.getByTestId('fighter-easy').click({ timeout: 1500 })
    expect(Date.now() - t0, 'ms until the plate was clicked').toBeLessThan(5000)
    await expect(page.locator('.club-bubble')).toContainText("Pip")
  })

  test('the AI page is the hub: it links the AI page of every game, 44 px tall, and /play no longer repeats the game names in a Meet the AI row', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/play')
    await expect(page.getByTestId('club-floor')).toBeVisible()
    await expect(page.getByTestId('meet-the-ai')).toHaveCount(0)
    for (const [w, h] of [[390, 844], [1440, 900]] as const) {
      await page.setViewportSize({ width: w, height: h })
      await page.goto('/ai')
      const hub = page.getByTestId('ai-game-links')
      await expect(hub).toBeVisible()
      const hrefs = new Set<string>()
      for (const g of Object.values(PRODUCT.games)) {
        const link = hub.locator(`a[href="/agents/${g.slug}"]`)
        await expect(link).toHaveCount(1)
        await link.scrollIntoViewIfNeeded()
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
        hrefs.add((await link.getAttribute('href'))!)
      }
      expect(hrefs.size).toBe(Object.keys(PRODUCT.games).length)
      expect(await page.locator('[data-testid^="ai-link-"]').count()).toBe(Object.keys(PRODUCT.games).length)
      await noSideScroll(page)
    }
  })

  test('Stormglass at 1366 x 657: Start match is in the viewport (the banner gives way on a short laptop)', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 657 })
    await page.goto('/play/stormglass')
    await expect(page.getByTestId('level-picker')).toBeVisible()
    await expect(page.getByTestId('fleet-ready')).toBeInViewport()
    await expect(page.getByTestId('setup-stage')).toBeHidden()
  })

  for (const w of WIDTHS) {
    test(`picker, a1 and a4 at ${w}: no sideways scroll, no plate hides another, the featured picture and its Play card are one link`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: HEIGHT(w) })
      await page.goto('/play')
      await expect(page.getByTestId('game-card-chess')).toBeVisible()
      await noSideScroll(page)
      const tags = await page.locator('.club-tag').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } }))
      expect(tags.length).toBe(Object.keys(PRODUCT.games).length - 1)
      for (let i = 0; i < tags.length; i++) for (let j = i + 1; j < tags.length; j++) {
        const a = tags[i]!, b = tags[j]!
        const overlap = a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1
        expect(overlap, `plates ${i} and ${j} overlap`).toBe(false)
      }
      // The centre of every plate is that plate (nothing sits on top of it).
      const covered = await page.locator('.club-tag').evaluateAll((els) => els.filter((e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !top || !e.contains(top) }).length)
      expect(covered, 'plates with something on top').toBe(0)
      const featured = page.getByTestId('table-featured')
      await expect(featured.locator('.club-seatpic')).toBeVisible()
      await expect(featured.locator('.club-play')).toBeVisible()
      const pic = await featured.locator('.club-seatcard').boundingBox()
      const plate = await featured.locator('.club-heroplate').boundingBox()
      // Stacked (phone) or side by side (wide): one unit either way, with no empty space between the picture and its Play card.
      const sideBySide = plate!.x >= pic!.x + pic!.width - 1
      if (sideBySide) {
        expect(plate!.x - (pic!.x + pic!.width), 'gap between the picture and the Play card').toBeLessThan(60)
        expect(plate!.y < pic!.y + pic!.height && plate!.y + plate!.height > pic!.y, 'same row').toBe(true)
      } else {
        expect(Math.abs(plate!.y - (pic!.y + pic!.height)), 'the Play card touches the picture').toBeLessThan(80)
      }
    })
  }

  test('one score everywhere: /play and the landing show the same title and the same two numbers', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await expect(page.getByTestId('club-scene')).toHaveAttribute('data-phase', 'open', { timeout: 15_000 })
    const hall = await page.locator('.club-land [data-testid="house-chalk"]').getAttribute('aria-label')
    await page.goto('/play')
    const picker = page.getByTestId('clubhouse-picker').getByTestId('house-chalk')
    await expect(picker).toHaveCount(1)
    expect(await picker.getAttribute('aria-label')).toBe(hall)
    await expect(page.getByTestId('clubhouse-picker')).not.toContainText(/this week/i)
  })

  test('/play offline: the chalkboard says Offline, never Opening week, and comes back with the connection', async ({ page, context }) => {
    await page.setViewportSize({ width: 1366, height: 657 })
    await page.goto('/play')
    const chalk = page.getByTestId('clubhouse-picker').getByTestId('house-chalk')
    await expect(chalk).not.toHaveAttribute('data-state', 'offline')
    // The page's scripts must be in before the connection goes, as they are for a page opened from the saved copy.
    await page.waitForLoadState('networkidle')
    await context.setOffline(true)
    await expect(chalk).toHaveAttribute('data-state', 'offline', { timeout: 30_000 })
    await expect(chalk).toContainText('Offline')
    await expect(chalk).not.toContainText('Opening week')
    await context.setOffline(false)
    await expect(chalk).not.toHaveAttribute('data-state', 'offline', { timeout: 40_000 })
  })

  test('/play reached by client navigation while offline: the board leaves Offline when the connection returns without leaving the page', async ({ page, context }) => {
    await page.setViewportSize({ width: 1366, height: 657 })
    // Open /play online (its code is loaded), tap to the landing by the header link, then lose the connection and go Back:
    // that is a client navigation to /play with no connection, so its dashboard read fails and the page opens in the offline state.
    await page.goto('/play')
    await page.waitForLoadState('networkidle')
    await page.getByRole('banner').getByRole('link', { name: 'Duelwise' }).first().click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByTestId('club-scene')).toHaveAttribute('data-phase', 'open', { timeout: 15_000 })
    await page.waitForLoadState('networkidle')
    await context.setOffline(true)
    await page.goBack()
    await expect(page).toHaveURL(/\/play$/)
    const chalk = page.getByTestId('clubhouse-picker').getByTestId('house-chalk')
    await expect(chalk).toHaveAttribute('data-state', 'offline', { timeout: 30_000 })
    await context.setOffline(false)
    await expect(chalk).not.toHaveAttribute('data-state', 'offline', { timeout: 40_000 })
    await expect(page.getByTestId('dash-offline-note')).toHaveCount(0, { timeout: 40_000 })
  })

  for (const path of ['/', '/play']) {
    test(`${path}: a page that opened online reads its scores and record again when the connection comes back after an offline spell`, async ({ page, context }) => {
      await page.setViewportSize({ width: 1366, height: 657 })
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await context.setOffline(true)
      await expect(page.getByTestId('offline-chip')).toBeVisible({ timeout: 30_000 })
      const reads = trackPageReads(page)
      await context.setOffline(false)
      // The page was served as online (as a saved copy is), so only the reconnect itself can make it read the server again.
      await expect.poll(() => reads.length, { timeout: 40_000 }).toBeGreaterThan(0)
    })
  }

  test('the guest record never hides a game name, at any width where the strip is open (container 560 to 800 px)', async ({ page }) => {
    for (const w of [588, 610, 640, 700, 760, 820, 900]) {
      await page.setViewportSize({ width: w, height: 900 })
      await page.goto('/play')
      await expect(page.getByTestId('medal-row-chess')).toBeAttached()
      const toggle = page.getByTestId('record-toggle')
      if (await toggle.isVisible()) {
        await expect(async () => {
          if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
          await expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 1500 })
        }).toPass({ timeout: 20_000 })
      }
      await expect(page.getByTestId('medal-row-chess')).toBeVisible()
      const cut = await page.locator('[data-testid^="medal-row-"] > b').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent))
      expect(cut, `names cut at ${w}`).toEqual([])
      const link = (await page.getByTestId('medal-row-chess').getByRole('link').boundingBox())!
      expect(link.height, `game link is a 44 px target at ${w}`).toBeGreaterThanOrEqual(44)
    }
  })

  test('/play is one room at 1366 x 657: no sticky side room, the next table, the record and the first row of tables are all on the first screen', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 657 })
    await page.goto('/play')
    await expect(page.locator('.club-side')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'Pick a game' })).toBeInViewport({ ratio: 1 })
    await expect(page.getByTestId('table-featured').locator('.club-play')).toBeInViewport({ ratio: 1 })
    const record = (await page.getByTestId('club-record').boundingBox())!
    expect(record.y + record.height, 'the record ends above the fold').toBeLessThanOrEqual(657)
    const firstTable = (await page.getByTestId('club-floor').locator('.club-tt').first().boundingBox())!
    expect(firstTable.y, 'table tops show above the fold').toBeLessThan(657 - 30)
    expect(await page.evaluate(() => [...document.querySelectorAll('.club-pick *')].filter((e) => getComputedStyle(e).position === 'sticky').length), 'nothing sticky on /play').toBe(0)
    // Every table but the featured one is on the floor, each with a place card, in balanced rows: 9 tables are 5 + 4, the short row centred.
    const tops = await page.getByTestId('club-floor').locator('> li').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { y: Math.round(r.y), x: r.x, r: r.x + r.width } }))
    expect(tops.length).toBe(Object.keys(PRODUCT.games).length - 1)
    const rows = [...new Set(tops.map((t) => t.y))].map((y) => tops.filter((t) => t.y === y))
    expect(rows.map((r) => r.length)).toEqual([5, 4])
    const last = rows[1]!
    const left = Math.min(...last.map((t) => t.x)), right = 1366 - Math.max(...last.map((t) => t.r))
    expect(Math.abs(left - right), 'the short row is centred').toBeLessThan(4)
    expect(await page.getByTestId('club-floor').locator('.club-place').count()).toBe(tops.length)
  })

  test('/play on a phone: the record is one strip that opens, and the tables stay three across', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/play')
    const toggle = page.getByTestId('record-toggle')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('medal-row-chess')).toBeHidden()
    // A tap before the page has hydrated does nothing, so tap until the strip answers.
    await expect(async () => {
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
      await expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 1500 })
    }).toPass({ timeout: 20_000 })
    await expect(page.getByTestId('medal-row-chess')).toBeVisible()
    await noSideScroll(page)
    const tops = await page.getByTestId('club-floor').locator('> li').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().y)))
    expect([...new Set(tops)].map((y) => tops.filter((t) => t === y).length)).toEqual([3, 3, 3])
  })

  test('small print is readable: no table line, badge, chip or label on /play and the landing is under 12 px, and no line of words under 13 px', async ({ page }) => {
    for (const [path, w, h] of [['/play', 1366, 657], ['/play', 390, 844], ['/', 1366, 657], ['/', 390, 844]] as const) {
      await page.setViewportSize({ width: w, height: h })
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const small = await page.evaluate(() => {
        const out: string[] = []
        const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const text = (n.textContent ?? '').trim()
          const el = n.parentElement
          if (!text || !el || el.closest('.sr-only, svg, noscript, [hidden]')) continue
          const cs = getComputedStyle(el)
          if (cs.visibility === 'hidden' || cs.display === 'none' || el.getClientRects().length === 0) continue
          const px = parseFloat(cs.fontSize)
          // A label is a word or two (a badge, a chip, a tag); anything longer is a line someone reads.
          const floor = text.split(/\s+/).length > 3 ? 13 : 12
          if (px < floor - 0.01) out.push(`${px}px "${text.slice(0, 40)}"`)
        }
        return out
      })
      expect(small, `${path} at ${w}`).toEqual([])
    }
  })

  for (const w of [800, 1440]) {
    test(`setup, a2, a3 and a6 at ${w}: the title is below the header, the room sits behind the opponent, the bubble has no one-word last line`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: HEIGHT(w) })
      await page.goto('/play/twelve-yards')
      await expect(page.getByTestId('setup-stage')).toBeVisible()
      await noSideScroll(page)
      const header = await page.locator('body > div > header').boundingBox()
      const h1 = await page.getByRole('heading', { level: 1 }).boundingBox()
      expect(h1!.y, 'the title starts below the site header').toBeGreaterThanOrEqual(header!.y + header!.height)
      const img = page.locator('.club-setup .club-seatpic')
      await expect(img).toHaveAttribute('src', /seat-pip/)
      expect(await img.evaluate((e) => (e as HTMLImageElement).naturalWidth), 'the room picture loaded').toBeGreaterThan(300)
      const box = await page.locator('.club-setup .club-scene').boundingBox()
      expect(box!.height).toBeGreaterThan(w >= 900 ? 400 : 200)
      const lines = await page.getByTestId('setup-bubble').evaluate((el) => {
        const text = el.firstChild as Text
        const words = text.data.split(' ')
        let pos = 0
        const tops: number[] = []
        for (const word of words) {
          const r = document.createRange()
          r.setStart(text, pos)
          r.setEnd(text, pos + word.length)
          tops.push(Math.round(r.getBoundingClientRect().top))
          pos += word.length + 1
        }
        const last = tops[tops.length - 1]!
        return { total: words.length, onLast: tops.filter((t) => t === last).length, lines: new Set(tops).size }
      })
      expect(lines.onLast, 'words on the last bubble line').toBeGreaterThanOrEqual(lines.lines > 1 ? 2 : 1)
      // Every control is still there.
      await expect(page.getByRole('button', { name: 'Start match vs Pip' })).toBeVisible()
      await expect(page.getByTestId('opponent-tabs')).toBeVisible()
      await expect(page.getByTestId('play-mode')).toBeVisible()
      await expect(page.getByTestId('path-card')).toBeVisible()
    })
  }

  test('setup: the opponent and the game art follow the level that is picked', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/play/twelve-yards?any=1')
    await expect(page.getByTestId('setup-stage')).toHaveAttribute('data-level', 'easy')
    await page.getByTestId('level-picker').locator('label[data-persona="hard"]').click()
    await expect(page.getByTestId('setup-stage')).toHaveAttribute('data-level', 'hard')
    await expect(page.locator('.club-setup .club-seatpic')).toHaveAttribute('src', /seat-vesper/)
    await expect(page.getByTestId('setup-bubble')).toHaveText("I'm patient. Are you?")
    await expect(page.locator('.club-setup [data-testid="tile-art-penalty"]')).toBeAttached()
  })
})
