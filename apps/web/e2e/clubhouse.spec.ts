import { expect, test, type Page } from '@playwright/test'
import { PRODUCT } from '@duelwise/core/src/product.ts'

const WIDTHS = [390, 800, 860, 880, 1024, 1100, 1280, 1440, 1920]
const HEIGHT = (w: number) => (w < 600 ? 844 : w < 1200 ? 800 : 900)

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

  test('landing, a5: on a wide screen Step in sits right next to the headline, one line of cue under it', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    const h1 = await page.getByRole('heading', { level: 1 }).boundingBox()
    const step = await page.getByTestId('step-in').boundingBox()
    expect(step!.x - (h1!.x + h1!.width), 'gap between the headline and Step in').toBeLessThan(120)
    expect(step!.y < h1!.y + h1!.height && step!.y + step!.height > h1!.y, 'same row').toBe(true)
    const cue = await page.locator('.club-fine').boundingBox()
    expect(cue!.height).toBeLessThan(26)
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

  test('the picker links to the AI page of every game, in one quiet row', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/play')
    const row = page.getByTestId('meet-the-ai')
    await expect(row).toContainText('Meet the AI behind each game')
    for (const g of Object.values(PRODUCT.games)) {
      const link = page.locator(`a[href="/agents/${g.slug}"]`).first()
      await expect(link).toBeAttached()
      await link.scrollIntoViewIfNeeded()
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
    }
    expect(await page.locator('[data-testid^="ai-link-"]').count()).toBe(Object.keys(PRODUCT.games).length)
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
