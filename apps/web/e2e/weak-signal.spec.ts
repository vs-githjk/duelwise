import { expect, test, type Page } from '@playwright/test'

// A phone with one bar of signal: the server functions never answer (hang) or the connection is refused (no signal).
// Tapping "Step in" must still reach the game list, and a game must still start.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

type Mode = 'hang' | 'abort'

async function weaken(page: Page, mode: Mode) {
  // The app's server functions all live under /_serverFn/ (TanStack Start).
  await page.route('**/_serverFn/**', (route) => (mode === 'abort' ? route.abort('internetdisconnected') : undefined))
}

async function hydratedHome(page: Page) {
  await page.goto('/', { waitUntil: 'networkidle' })
  await expect(page.getByTestId('step-in')).toBeVisible()
  // Give hydration a moment so the tap is a client navigation, as it is on a real phone.
  await page.waitForTimeout(1500)
}

for (const mode of ['hang', 'abort'] as const) {
  test(`${mode}: tapping Step in shows the game list within 5 s with the offline note`, async ({ page }) => {
    await hydratedHome(page)
    await weaken(page, mode)
    await page.getByTestId('step-in').tap()
    await expect(page.getByRole('heading', { name: 'Pick a game' })).toBeVisible({ timeout: 5000 })
    // A hang is a slow link the browser still calls online; a refused connection is offline.
    await expect(page.getByTestId('dash-offline-note')).toContainText(mode === 'hang' ? 'Slow connection. Practice still works.' : "You're offline. Practice games still work.")
    await expect(page.getByTestId('offline-state')).toHaveCount(0)
    await expect(page.getByTestId('game-card-four')).toBeVisible()
  })
}

test('hang: a pending indicator shows within 600 ms of the tap', async ({ page }) => {
  await hydratedHome(page)
  await weaken(page, 'hang')
  await page.getByTestId('step-in').tap()
  await expect(page.getByTestId('route-pending')).toBeVisible({ timeout: 600 })
  await expect(page.getByTestId('route-pending')).toHaveAttribute('role', 'status')
})

test('Practice with the server hanging still starts a match within 6 s, not saved, with the reason', async ({ page }) => {
  await page.goto('/play/four-in-a-row', { waitUntil: 'networkidle' })
  await page.getByRole('radio', { name: /Easy/ }).check()
  await page.locator('[data-mode-option="practice"]').click()
  await weaken(page, 'hang')
  const t0 = Date.now()
  await page.getByRole('button', { name: 'Start match' }).click()
  await expect(page.getByTestId('four-board')).toBeVisible({ timeout: 6000 })
  expect(Date.now() - t0).toBeLessThan(6000)
  await expect(page.getByTestId('slow-start')).toHaveCount(0)
  await page.getByRole('button', { name: 'Resign' }).click()
  await page.getByRole('button', { name: 'Yes, resign' }).click()
  await expect(page.getByTestId('result-unrated')).toContainText('could not be reached')
})

test('Rated with the server hanging is not dropped: Connecting and a Practice button show, and the button starts Practice', async ({ page }) => {
  await page.goto('/play/four-in-a-row', { waitUntil: 'networkidle' })
  await page.getByRole('radio', { name: /Easy/ }).check()
  await page.locator('[data-mode-option="rated"]').click()
  await weaken(page, 'hang')
  await page.getByRole('button', { name: 'Start match' }).click()
  await expect(page.getByTestId('slow-start-status')).toHaveText('Connecting', { timeout: 4000 })
  // Past the old 4 s cutoff the page is still waiting: no board without a tap.
  await page.waitForTimeout(3000)
  await expect(page.getByTestId('four-board')).toHaveCount(0)
  await page.getByTestId('slow-start-practice').click()
  await expect(page.getByTestId('four-board')).toBeVisible({ timeout: 3000 })
  await expect(page.getByTestId('slow-start-notice')).toHaveText('Playing Practice now.')
  await expect(page.getByTestId('slow-start-practice')).toHaveCount(0)
  // The session is Practice, so the header badge shows although the saved pick is Rated.
  await expect(page.getByTestId('practice-badge')).toBeVisible()
})

test('a dashboard that answers after the 3.5 s limit on a working link says Slow connection, then the note goes when the data lands', async ({ page }) => {
  await hydratedHome(page)
  await page.route('**/_serverFn/**', async (route) => {
    await new Promise((r) => setTimeout(r, 6000))
    await route.continue().catch(() => {})
  })
  await page.getByTestId('step-in').tap()
  await expect(page.getByRole('heading', { name: 'Pick a game' })).toBeVisible({ timeout: 5000 })
  await expect(page.getByTestId('dash-offline-note')).toContainText('Slow connection. Practice still works.')
  await expect(page.getByTestId('dash-offline-note')).toHaveCount(0, { timeout: 10000 })
  await expect(page.getByTestId('game-card-four')).toBeVisible()
})
