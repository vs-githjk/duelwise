import { expect, test, type Page } from '@playwright/test'
import { PRODUCT } from '@duelwise/core/src/product.ts'

/**
 * Against a production build or a live deploy (PROD_URL set; skipped otherwise, see playwright.url.config.ts): every game page leaves the server's start screen,
 * mounts its real game UI and logs no console error or hydration warning, on a desktop and a phone.
 */
const PROD_URL = process.env.PROD_URL
const GAMES = Object.values(PRODUCT.games)
const VIEWPORTS = [
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'iphone-15', width: 390, height: 844 },
] as const

function watch(page: Page): string[] {
  const bad: string[] = []
  page.on('console', (m) => {
    const t = m.text()
    if (m.type() === 'error' || /hydrat/i.test(t)) bad.push(`${m.type()}: ${t.slice(0, 200)}`)
  })
  page.on('pageerror', (e) => bad.push(`pageerror: ${e.message}`))
  return bad
}

test.describe('production mount', () => {
  test.skip(!PROD_URL, 'set PROD_URL to run against a production build or a deploy')
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => {
      for (const g of ['chess', 'four', 'holdem', 'word', 'fighter', 'arena', 'fleet', 'slack', 'penalty', 'puck']) localStorage.setItem(`duelwise.how-to-play.${g}`, 'seen')
      localStorage.setItem('duelwise.welcomed', '1')
    })
  })

  for (const vp of VIEWPORTS) {
    for (const g of GAMES) {
      test(`${g.slug} mounts on ${vp.name}`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height })
        const bad = watch(page)
        await page.goto(`/play/${g.slug}`)
        // The start screen is replaced by the game: its shell and its level picker are on the page and the start screen is gone.
        await expect(page.getByTestId('game-shell')).toBeVisible()
        await expect(page.getByTestId('level-picker')).toBeVisible()
        await expect(page.getByTestId('game-start')).toHaveCount(0)
        await expect(page.getByTestId('game-about')).toBeVisible()
        await expect(page.locator('h1')).toHaveCount(1)
        await page.waitForTimeout(500)
        expect(bad).toEqual([])
      })
    }
  }

  test('a first-time phone visitor: Welcome cover, Skip, Four in a Row to a verdict, Rematch', async ({ browser }) => {
    test.setTimeout(180_000)
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL: PROD_URL, extraHTTPHeaders: { 'x-dw-test': '1' } })
    const page = await ctx.newPage()
    const bad = watch(page)
    await page.goto('/play')
    await expect(page.getByTestId('welcome-cover')).toBeVisible()
    await page.getByTestId('welcome-skip').click()
    await expect(page.getByTestId('welcome-cover')).toHaveCount(0)
    await page.getByRole('link', { name: 'Play Four in a Row' }).click()
    await expect(page).toHaveURL(/four-in-a-row$/)
    // A first visit to a game opens its How to play dialog.
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('radio', { name: /Easy/ }).check()
    await page.getByRole('button', { name: 'Start match' }).click()
    const board = page.getByTestId('four-board')
    await expect(board).toBeVisible()
    for (let i = 0; i < 60; i++) {
      if (await page.getByTestId('result-panel').isVisible()) break
      await expect(board.or(page.getByTestId('result-panel'))).toBeVisible()
      if ((await board.getAttribute('data-turn').catch(() => null)) === 'you') await page.getByTestId(`col-${i % 7}`).click({ force: true }).catch(() => {})
      await page.waitForTimeout(250)
    }
    await expect(page.getByTestId('result-panel')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('rematch')).toBeVisible()
    expect(bad).toEqual([])
    await ctx.close()
  })
})
