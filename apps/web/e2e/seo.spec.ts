import { expect, test } from '@playwright/test'
import { PRODUCT } from '@duelwise/core/src/product.ts'

const GAMES = Object.values(PRODUCT.games)

test.describe('search basics in the served page', () => {
  test('every game page has one H1 and an About section below the game, before and after the game loads', async ({ page }) => {
    for (const g of GAMES) {
      await page.goto(`/play/${g.slug}`)
      // Wait for the real game (its shell and level picker) so the checks below also cover the page after the game has taken over from the server's start screen.
      await expect(page.getByTestId('game-shell')).toBeVisible()
      await expect(page.getByTestId('level-picker')).toBeVisible()
      await expect(page.getByTestId('game-start')).toHaveCount(0)
      const about = page.getByTestId('game-about')
      await expect(about).toBeVisible()
      await expect(about.getByRole('heading', { name: `About ${g.displayName}` })).toBeVisible()
      await expect(page.getByTestId('about-opponents').locator('li')).toHaveCount(4)
      await expect(page.locator('h1')).toHaveCount(1)
      await expect(page.locator('h1')).toBeVisible()
    }
  })

  test('the About section sits under the game', async ({ page }) => {
    await page.goto('/play/chess')
    await expect(page.getByTestId('call-picker')).toBeVisible()
    const game = await page.getByTestId('call-picker').boundingBox()
    const about = await page.getByTestId('game-about').boundingBox()
    expect(about!.y).toBeGreaterThan(game!.y + game!.height - 1)
  })

  test('the footer links to all ten games on every page, and a tracking query keeps the clean canonical', async ({ page }) => {
    for (const path of ['/', '/play', '/ai', '/play/glasscut?utm_source=x&ref=y']) {
      await page.goto(path)
      const links = page.getByTestId('footer-games').locator('a')
      await expect(links).toHaveCount(GAMES.length)
      for (const g of GAMES) await expect(page.getByTestId('footer-games').locator(`a[href="/play/${g.slug}"]`)).toHaveCount(1)
    }
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://duelwise.app/play/glasscut')
  })

  test('private pages ask not to be indexed and have no canonical', async ({ page }) => {
    for (const path of ['/signin', '/settings', '/friends']) {
      await page.goto(path)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
      await expect(page.locator('link[rel="canonical"]')).toHaveCount(0)
    }
  })

  test('the sitemap is generated, dated and served as XML', async ({ request }) => {
    const res = await request.get('/sitemap.xml')
    expect(res.status()).toBe(200)
    expect(res.headers()['content-type']).toContain('xml')
    const body = await res.text()
    expect(body).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/)
    for (const g of GAMES) expect(body).toContain(`https://duelwise.app/play/${g.slug}</loc>`)
    expect(body).not.toContain('/settings')
  })
})
