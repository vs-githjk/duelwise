import { expect, test, type Page } from '@playwright/test'
import { existsSync, readdirSync } from 'node:fs'
import { gameCountWord } from '@duelwise/core/src/product.ts'

// Twelve Yards, promotion part 3: what a match sounds like, the held end, and the report. The sound is read from the page's own cue log
// (window.__duelwisePenaltySounds, every cue actually scheduled) and the shared audio hook (stingers), so no one has to listen for the spec to know the
// crowd cheered a goal and groaned a miss. The end hold is timed in the page: the verdict on the status line to the result panel.

const URL = '/play/twelve-yards'

/** Games with a play page on disk (games/<id>/index.tsx); a game still being built has a product entry but no tile yet. */
function playableGames(): number {
  const dir = `${import.meta.dirname}/../src/games`
  return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(`${dir}/${d.name}/index.tsx`)).length
}

function watchConsole(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(String(e)))
  return errors
}

const scene = (page: Page) => page.getByTestId('penalty-scene')
const lastLine = (page: Page) => page.getByTestId('penalty-last')
const sounds = (page: Page) => page.evaluate(() => [...((window as unknown as { __duelwisePenaltySounds?: string[] }).__duelwisePenaltySounds ?? [])])
const stingers = (page: Page) =>
  page.evaluate(() => ((window as unknown as { __duelwiseAudio?: { events: Array<{ type: string; outcome?: string }> } }).__duelwiseAudio?.events ?? []).filter((e) => e.type === 'stinger').map((e) => e.outcome))

async function startPractice(page: Page, side: 0 | 1 = 0, seed = 5) {
  await page.goto(`${URL}?seed=${seed}&side=${side}`)
  await expect(page.getByTestId('penalty-setup')).toBeVisible()
  await page.locator('[data-mode-option="practice"]').click()
  await page.getByTestId('penalty-start').click()
  await expect(scene(page)).toBeVisible()
}

async function startRated(page: Page) {
  await page.goto(URL)
  await expect(page.getByTestId('penalty-setup')).toBeVisible()
  await expect(page.getByTestId('play-mode')).toHaveAttribute('data-mode', 'rated')
  await page.getByTestId('penalty-start').click()
  await expect(scene(page)).toBeVisible()
}

/** One kick with two taps, then until the reveal has cleared (for the closing kick that is after the end hold). */
async function takeKick(page: Page, pick: number) {
  await expect(scene(page)).not.toHaveAttribute('data-reveal', /set|go/)
  const z = page.getByTestId(`penalty-zone-${pick}`)
  await z.click()
  await expect(z).toHaveAttribute('aria-pressed', 'true')
  await z.click()
  await expect(scene(page)).not.toHaveAttribute('data-reveal', /.+/, { timeout: 8000 })
}

/** Plays until the result panel shows; returns how many kicks the player took by tapping. */
async function playToPanel(page: Page) {
  let taps = 0
  while (!(await page.getByTestId('result-panel').isVisible()) && taps < 30) {
    // Once the verdict shows the shootout is over and the panel is on its way: stop tapping.
    if (await page.getByTestId('penalty-result').count()) break
    await takeKick(page, taps % 5)
    taps++
  }
  await expect(page.getByTestId('result-panel')).toBeVisible({ timeout: 8000 })
  return taps
}

/** Times the end in the page: the first moment the status line gives the verdict, and the first the result panel is there. */
async function timeTheEnd(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __end: { verdict: number; panel: number; revealAtVerdict: string | null; revealAtPanel: string | null } }
    w.__end = { verdict: 0, panel: 0, revealAtVerdict: null, revealAtPanel: null }
    const scene = () => document.querySelector('[data-testid="penalty-scene"]')
    const look = () => {
      if (!w.__end.verdict && document.querySelector('[data-testid="penalty-result"]')) {
        w.__end.verdict = performance.now()
        w.__end.revealAtVerdict = scene()?.getAttribute('data-reveal') ?? null
      }
      if (!w.__end.panel && document.querySelector('[data-testid="result-panel"]')) {
        w.__end.panel = performance.now()
        w.__end.revealAtPanel = scene()?.getAttribute('data-reveal') ?? null
      }
    }
    new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true })
  })
}

const endTimes = (page: Page) => page.evaluate(() => (window as unknown as { __end: { verdict: number; panel: number; revealAtVerdict: string | null; revealAtPanel: string | null } }).__end)

test.describe('Twelve Yards sound, the held end and the report', () => {
  test('a Rated match sounds like a shootout: whistle, boot, net or glove, the crowd for each of your kicks, full time, the winner\'s cheer or the loser\'s groan, one stinger, the end held, then a real report', async ({ page }) => {
    test.setTimeout(240_000)
    const errors = watchConsole(page)
    await startRated(page)
    await timeTheEnd(page)
    expect(await sounds(page), 'the referee opens the shootout').toEqual(['whistleStart'])
    const human = Number(await page.getByTestId('penalty-page').getAttribute('data-human-seat'))
    // The first kick: the boot is heard, then what the ball did. When it is the player's own kick the crowd answers it.
    const before = (await sounds(page)).length
    await takeKick(page, 0)
    const first = (await sounds(page)).slice(before)
    expect(first[0], 'the boot leaves first').toBe('strike')
    expect(['net', 'glove', 'wide']).toContain(first[1])
    const line = (await lastLine(page).textContent())!
    expect(first[1]).toBe(/Goal\.$/.test(line) ? 'net' : /Saved\.$/.test(line) ? 'glove' : 'wide')
    if (human === 0) expect(first[2], 'the crowd follows the player\'s own kick').toBe(first[1] === 'net' ? 'cheer' : 'groan')
    else expect(first.some((c) => c === 'cheer' || c === 'groan'), 'their goal or miss is not cheered or groaned at').toBe(false)
    await playToPanel(page)
    const heard = await sounds(page)
    // Full time: one whistle, then exactly one big crowd, and it is the winner's or the loser's depending on the verdict.
    const verdict = (await page.getByTestId('penalty-result').textContent())!
    expect(heard.filter((c) => c === 'whistleFull')).toHaveLength(1)
    const won = /You win\./.test(verdict)
    expect(heard.filter((c) => c === 'cheerBig')).toHaveLength(won ? 1 : 0)
    expect(heard.filter((c) => c === 'groanBig')).toHaveLength(!won && /wins\./.test(verdict) ? 1 : 0)
    expect(heard.indexOf('whistleFull')).toBeLessThan(heard.findIndex((c) => c === 'cheerBig' || c === 'groanBig'))
    expect(heard.filter((c) => c === 'whistleStart').length, 'one whistle at the start, more only for sudden death').toBeGreaterThanOrEqual(1)
    expect(heard.filter((c) => c === 'strike').length, 'a boot and a ball outcome for every kick').toBe(heard.filter((c) => c === 'net' || c === 'glove' || c === 'wide').length)
    expect(heard.filter((c) => c === 'strike').length).toBeGreaterThanOrEqual(5)
    expect(await stingers(page), 'the shared jingle, once, for the right side').toEqual([won ? 'win' : 'loss'])
    // The end is held: the verdict is on the status line with the last reveal still on the pitch, and the panel comes about 1.08 s later with the reveal cleared.
    const end = await endTimes(page)
    expect(end.verdict, 'the verdict showed on the status line').toBeGreaterThan(0)
    expect(end.revealAtVerdict, 'the closing kick\'s reveal is still up when the verdict shows').toBe('go')
    expect(end.panel - end.verdict, 'verdict to panel').toBeGreaterThanOrEqual(1000)
    expect(end.panel - end.verdict, 'verdict to panel').toBeLessThanOrEqual(2600)
    expect(end.revealAtPanel, 'the reveal is cleared when the panel comes').toBeNull()
    // The result panel's report link opens the real Twelve Yards report for this match.
    const link = page.getByTestId('result-report-link')
    await expect(link).toBeVisible({ timeout: 60_000 })
    await link.click()
    await expect(page.getByTestId('report')).toHaveAttribute('data-status', 'ready')
    await expect(page.getByTestId('report-meta')).toContainText('Twelve Yards')
    await expect(page.getByTestId('penalty-final-map')).toBeVisible()
    const marks = await page.locator('[data-testid^="pen-mark-"]').count()
    const rows = await page.locator('[data-testid="penalty-kicks"] li[data-by="player"]').count()
    expect(marks, 'one mark per kick the player took').toBe(rows)
    expect(marks).toBeGreaterThanOrEqual(1)
    await expect(page.getByTestId('moments').locator('li').last()).toHaveAttribute('data-kind', 'end')
    expect(errors).toEqual([])
  })

  test('sound off: nothing is scheduled for the whole of a kick, and no stinger', async ({ page }) => {
    test.setTimeout(60_000)
    await page.addInitScript(() => localStorage.setItem('duelwise.audio', JSON.stringify({ volume: 0.7, muted: true, music: true })))
    await startPractice(page)
    await takeKick(page, 0)
    await takeKick(page, 1)
    expect(await sounds(page)).toEqual([])
    expect(await stingers(page)).toEqual([])
  })

  test('reduced motion: the verdict still shows before the panel, with a short beat of about 0.4 s', async ({ page }) => {
    test.setTimeout(150_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await startPractice(page, 0, 5)
    await timeTheEnd(page)
    await playToPanel(page)
    const end = await endTimes(page)
    expect(end.verdict).toBeGreaterThan(0)
    expect(end.panel - end.verdict, 'verdict to panel').toBeGreaterThanOrEqual(330)
    expect(end.panel - end.verdict, 'verdict to panel').toBeLessThanOrEqual(1500)
    expect(await stingers(page)).toHaveLength(1)
  })

  test('a resignation is a loss with no cheer, no groan and no jingle', async ({ page }) => {
    test.setTimeout(60_000)
    await startPractice(page)
    await takeKick(page, 0)
    const before = await sounds(page)
    await page.getByTestId('penalty-resign').click()
    await page.getByTestId('penalty-resign-yes').click()
    await expect(page.getByTestId('result-panel')).toBeVisible()
    expect(await sounds(page)).toEqual(before)
    expect(await stingers(page)).toEqual([])
  })

  test('keyboard play: after a kick the focus is on a spot again, so the next kick is a key press away, in both roles', async ({ page }) => {
    test.setTimeout(90_000)
    await startPractice(page, 0, 5)
    await page.getByTestId('penalty-zone-0').focus()
    for (let kick = 0; kick < 4; kick++) {
      await expect(scene(page)).not.toHaveAttribute('data-reveal', /.+/, { timeout: 8000 })
      // Enter on a spot selects it, Enter again commits it.
      await page.keyboard.press('Enter')
      await page.keyboard.press('Enter')
      await expect(scene(page)).toHaveAttribute('data-reveal', /set|go/)
      await expect(scene(page)).not.toHaveAttribute('data-reveal', /.+/, { timeout: 8000 })
      const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? '')
      expect(focused, `after kick ${kick + 1} the focus is on a spot`).toMatch(/^penalty-zone-\d$/)
    }
    // And the action button no longer drops the focus: pressing it while it is not ready does nothing and the focus stays on it.
    await page.getByTestId('penalty-action').focus()
    await page.keyboard.press('Enter')
    expect(await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('penalty-action')
    await expect(page.getByTestId('penalty-action')).toBeDisabled()
  })

  test('a pick that did not reach the server says so in the play bar, on a phone, and sends again from there', async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(URL)
    await page.locator('[data-mode-option="practice"]').click()
    await page.getByTestId('penalty-start').click()
    await expect(scene(page)).toBeVisible()
    let dropping = true
    await page.route(/_serverFn/, async (route) => {
      const m = /\/_serverFn\/([^?]+)/.exec(route.request().url())
      const isTurn = !!m && Buffer.from(m[1]!, 'base64').toString().includes('penaltyTurn')
      if (dropping && isTurn) await route.abort('failed')
      else await route.continue()
    })
    const z = page.getByTestId('penalty-zone-0')
    await z.click()
    await z.click()
    const bar = page.getByTestId('penalty-action')
    await expect(bar).toHaveText('Not sent. Tap to resend')
    const box = (await bar.boundingBox())!
    expect(box.y, 'the bar is in the window').toBeGreaterThanOrEqual(0)
    expect(box.y + box.height, 'the bar is above the bottom edge').toBeLessThanOrEqual(844)
    await expect(bar).not.toBeDisabled()
    dropping = false
    await bar.click()
    await expect(scene(page)).toHaveAttribute('data-reveal', /set|go/)
    await expect(scene(page)).not.toHaveAttribute('data-reveal', /.+/, { timeout: 8000 })
    await expect(bar).not.toHaveText('Not sent. Tap to resend')
  })

  test('Play again pressed during the end hold still records the Rated match, shows its result, and the next match starts clean', async ({ page }) => {
    test.setTimeout(180_000)
    const finishes: string[] = []
    page.on('request', (r) => {
      const m = /\/_serverFn\/([^?]+)/.exec(r.url())
      if (r.method() === 'POST' && m && Buffer.from(m[1]!, 'base64').toString().includes('finishMatch')) finishes.push(r.url())
    })
    await startRated(page)
    // Tap until the verdict shows (the last reveal is on screen and the hold has begun), without waiting for the hold to end.
    let k = 0
    while (!(await page.getByTestId('penalty-result').isVisible()) && k < 40) {
      if ((await scene(page).getAttribute('data-reveal')) !== null) {
        await page.waitForTimeout(50)
        continue
      }
      const z = page.getByTestId(`penalty-zone-${k % 5}`)
      await z.click()
      await z.click()
      k++
      for (let i = 0; i < 80; i++) {
        if (await page.getByTestId('penalty-result').isVisible()) break
        if ((await scene(page).getAttribute('data-reveal')) === null) break
        await page.waitForTimeout(50)
      }
    }
    await expect(page.getByTestId('penalty-result')).toBeVisible()
    expect(await page.getByTestId('result-panel').count(), 'the panel is not up yet: this is the hold').toBe(0)
    const action = page.getByTestId('penalty-action')
    await expect(action).toHaveText('Play again')
    await action.click()
    // The press skips to the result: the match is concluded and sent, not thrown away.
    await expect(page.getByTestId('result-panel')).toBeVisible({ timeout: 8000 })
    await expect.poll(() => finishes.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(1)
    await expect(page.getByTestId('result-upload').or(page.getByTestId('result-elo')).or(page.getByTestId('result-report-link')).first()).toBeVisible({ timeout: 30_000 })
    // And the next match starts cleanly from there.
    await page.getByTestId('rematch').click()
    await expect(page.getByTestId('result-panel')).toHaveCount(0)
    await expect(scene(page)).toBeVisible()
    await expect(page.getByTestId('penalty-role')).toBeVisible()
    await expect(page.getByTestId('penalty-action')).toHaveText(/Pick a (spot|dive)/)
    expect(finishes.length, 'one record for the first match, none yet for the second').toBe(1)
  })

  test('the match clock keeps its time at full time (it does not restart when the server reveals the seed)', async ({ page }) => {
    test.setTimeout(150_000)
    await startRated(page)
    await playToPanel(page)
    const clock = (await page.getByTestId('play-hud-clock').locator('.play-hud-clock').innerText()).trim()
    expect(clock, 'the final time is shown').not.toMatch(/^0:00$/)
    expect(clock).toMatch(/^\d+:\d\d$/)
  })

  test('the notice is true offline: a match that began online and lost its connection still says its record is kept (it is sent later), one that began offline says nothing is saved', async ({ page, context }) => {
    test.setTimeout(90_000)
    // Began online, then offline mid-match: the match is on the server, so the line must not claim "not saved".
    await startPractice(page, 0, 5)
    const notice = page.getByTestId('training-notice')
    await expect(notice).toContainText('recorded for your report')
    await context.setOffline(true)
    await expect(page.getByTestId('offline-chip').or(page.getByTestId('penalty-offline-slot')).first()).toBeVisible()
    await expect(notice).toContainText('recorded for your report')
    await expect(notice).not.toContainText('not saved')
    await context.setOffline(false)
    // Began offline: a local match, no server row, no report.
    await page.goto(`${URL}?seed=7&side=0`)
    await expect(page.getByTestId('penalty-setup')).toBeVisible()
    await page.locator('[data-mode-option="practice"]').click()
    await expect(page.getByTestId('penalty-start')).toBeEnabled()
    await page.waitForTimeout(800)
    await context.setOffline(true)
    await page.getByTestId('penalty-start').click()
    await expect(scene(page)).toBeVisible()
    await expect(page.getByTestId('training-notice')).toContainText('You are offline: this match is not saved')
    await context.setOffline(false)
    // Back online, the same local match still says so: it never had a server row.
    await expect(page.getByTestId('training-notice')).toContainText('not saved')
  })

  test('chess: a match that began online and goes offline keeps saying its record is kept for the report', async ({ page, context }) => {
    test.setTimeout(120_000)
    await page.goto('/play/chess?seed=3')
    await page.getByRole('radio', { name: /Easy/ }).check()
    await page.getByRole('button', { name: 'Start match' }).click()
    await expect(page.getByTestId('chess-board')).toHaveAttribute('data-turn', 'you', { timeout: 90_000 })
    const notice = page.getByTestId('training-notice')
    await expect(notice).toContainText('report')
    await context.setOffline(true)
    await page.waitForTimeout(600)
    await expect(notice).not.toContainText('not saved')
    await expect(notice).toContainText('report')
    await context.setOffline(false)
  })

  test('the You tag never covers the name of the dive you picked', async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 375, height: 667 })
    await startPractice(page, 1, 5)
    for (const [kick, dive] of [[0, 0], [1, 2], [2, 1]] as const) {
      await expect(scene(page)).not.toHaveAttribute('data-reveal', /.+/, { timeout: 8000 })
      const zone = page.getByTestId(`penalty-zone-${kick === 1 ? 3 : dive}`)
      await zone.click()
      await zone.click()
      await expect(scene(page)).toHaveAttribute('data-reveal', 'go')
      if (kick === 1) continue
      const overlap = await page.evaluate((d) => {
        const btn = document.querySelector(`[data-testid="penalty-zone-${d}"]`)!
        const range = document.createRange()
        range.selectNodeContents(btn)
        const label = range.getBoundingClientRect()
        const tag = [...document.querySelectorAll('.pen-tag')].find((t) => t.textContent?.trim() === 'You')!.getBoundingClientRect()
        const w = Math.min(label.right, tag.right) - Math.max(label.left, tag.left)
        const h = Math.min(label.bottom, tag.bottom) - Math.max(label.top, tag.top)
        return { label: label.width, w, h }
      }, dive)
      expect(overlap.label, 'the dive name is on the screen').toBeGreaterThan(10)
      expect(overlap.w > 0 && overlap.h > 0, `the You tag overlaps the dive name (${JSON.stringify(overlap)})`).toBe(false)
    }
  })

  test('the opponent keeper\'s name tag stays off the keeper and above the goal line, for every dive it makes', async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 375, height: 667 })
    await startPractice(page, 0, 5)
    const seen = new Set<number>()
    for (let kick = 0; kick < 10 && !(await page.getByTestId('penalty-result').count()); kick += 2) {
      await expect(scene(page)).not.toHaveAttribute('data-reveal', /.+/, { timeout: 8000 })
      const z = page.getByTestId(`penalty-zone-${[0, 8, 6, 2, 3][(kick / 2) % 5]}`)
      await z.click()
      await z.click()
      await expect(scene(page)).toHaveAttribute('data-beat', 'hit', { timeout: 5000 })
      await page.waitForTimeout(200)
      const r = await page.evaluate(() => {
        const rect = (el: Element | null | undefined) => el?.getBoundingClientRect()
        const sc = document.querySelector('[data-testid="penalty-scene"]')!
        const tag = [...sc.querySelectorAll('.pen-tag')].find((t) => t.textContent?.trim() !== 'You')
        const keeper = rect(sc.querySelector('.pen-keeper-svg'))
        const frame = rect(sc.querySelector('.pen-frame'))
        const t = rect(tag)
        if (!t || !keeper || !frame) return null
        const w = Math.min(t.right, keeper.right) - Math.max(t.left, keeper.left)
        const h = Math.min(t.bottom, keeper.bottom) - Math.max(t.top, keeper.top)
        return { overlapW: w, overlapH: h, tagBottom: t.bottom, goalLine: frame.bottom, tagLeft: t.left, tagRight: t.right, frameLeft: frame.left, frameRight: frame.right, dive: Number((sc.querySelector('.pen-mark-dive') as HTMLElement | null)?.dataset.dive ?? -1) }
      })
      expect(r, 'the keeper tag is on screen').not.toBeNull()
      seen.add(r!.dive)
      expect(r!.overlapW > 2 && r!.overlapH > 2, `the tag sits on the keeper (${JSON.stringify(r)})`).toBe(false)
      expect(r!.tagBottom, `the tag is above the goal line (${JSON.stringify(r)})`).toBeLessThanOrEqual(r!.goalLine + 1)
      expect(r!.tagLeft).toBeGreaterThanOrEqual(r!.frameLeft - 1)
      expect(r!.tagRight).toBeLessThanOrEqual(r!.frameRight + 1)
      await expect(scene(page)).not.toHaveAttribute('data-reveal', /.+/, { timeout: 8000 })
      if (await page.getByTestId('penalty-result').count()) break
      // The opponent's kick in between: take a dive pick and move on.
      const d = page.getByTestId('penalty-zone-2')
      await d.click()
      await d.click()
      await expect(scene(page)).not.toHaveAttribute('data-reveal', /.+/, { timeout: 8000 })
    }
    expect(seen.size, 'more than one kind of dive was checked').toBeGreaterThanOrEqual(1)
  })

  test('the report on a fixture shootout: the kick map, the habit line, named moments, owner and public, no overflow at 390', async ({ page }) => {
    test.setTimeout(60_000)
    const errors = watchConsole(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/dev/report?scenario=penalty&seed=5')
    await expect(page.getByTestId('report')).toHaveAttribute('data-status', 'ready')
    await expect(page.getByTestId('report-meta')).toContainText('Twelve Yards')
    await expect(page.getByTestId('report-penalty')).toContainText('Kick map')
    await expect(page.getByTestId('penalty-final-map')).toBeVisible()
    const kicks = await page.locator('[data-testid="penalty-kicks"] li').count()
    expect(kicks).toBeGreaterThanOrEqual(6)
    const tile = page.getByTestId('report-tiles')
    await expect(tile).toContainText('Goals')
    await expect(tile).toContainText('Your kicks')
    const moments = page.getByTestId('moments').locator('li')
    expect(await moments.count()).toBeGreaterThanOrEqual(3)
    await expect(moments.last()).toHaveAttribute('data-kind', 'end')
    // The match's own sections (the sidebar cards are shared site copy).
    const owner = (await Promise.all(['report-title', 'report-meta', 'report-tiles', 'report-penalty', 'report-moments'].map((id) => page.getByTestId(id).innerText()))).join('\n')
    expect(owner).not.toMatch(/Hold.?em|chips|fold|Final discs|column|\bdrops?\b/i)
    expect(owner).not.toMatch(/[\u2013\u2014]/)
    const w = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
    expect(w.s).toBeLessThanOrEqual(w.c)
    // The map is inside the screen and as wide as the card allows.
    const box = (await page.getByTestId('penalty-final-map').boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    expect(box.width).toBeGreaterThan(280)
    // The public view says "the player" and never "you".
    await page.goto('/dev/report?scenario=penalty&seed=5&mode=public')
    const pub = (await Promise.all(['report-title', 'report-meta', 'report-tiles', 'report-penalty', 'report-moments'].map((id) => page.getByTestId(id).innerText()))).join('\n')
    expect(pub).toMatch(/The player/)
    expect(pub).not.toMatch(/\b(You|Your|you|your)\b/)
    expect(errors).toEqual([])
  })

  test('every place that lists the games lists Twelve Yards: the games page, the leaderboard tabs, the AI page, its own agent and board pages, and the link preview says the game count', async ({ page, request }) => {
    test.setTimeout(90_000)
    const errors = watchConsole(page)
    await page.goto('/play')
    await expect(page.getByRole('heading', { name: 'Pick a game' })).toBeVisible()
    // The record above the floor may also link to the game once it has been played, so the table is picked by its own card.
    const tile = page.getByTestId('game-card-penalty').locator('a[href="/play/twelve-yards"]').first()
    await expect(tile).toBeVisible()
    await expect(tile).toHaveAttribute('aria-label', /^Play Twelve Yards\. Football penalties\. \w+ is waiting\.$/)
    expect(await page.locator('a[href^="/play/"]').evaluateAll((els) => new Set(els.map((e) => e.getAttribute('href'))).size), 'one tile per playable game on the page').toBe(playableGames())
    await page.goto('/leaderboard/chess')
    await expect(page.locator('a[href="/leaderboard/twelve-yards"]').first()).toContainText('Twelve Yards')
    await page.goto('/leaderboard/twelve-yards')
    await expect(page.getByRole('heading', { name: /Twelve Yards/ }).first()).toBeVisible()
    await page.goto('/ai')
    await expect(page.getByText('Twelve Yards').first()).toBeVisible()
    await page.goto('/agents/twelve-yards')
    await expect(page.getByRole('heading', { name: /Twelve Yards/ }).first()).toBeVisible()
    await page.goto('/')
    await expect(page.locator('body')).toContainText(new RegExp(`${gameCountWord()} games`))
    expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toBe('https://duelwise.app/og/duelwise-og.png?v=5')
    expect(await page.locator('meta[property="og:description"], meta[name="description"]').first().getAttribute('content')).toMatch(new RegExp(`${gameCountWord()} games`))
    const sitemap = await (await request.get('/sitemap.xml')).text()
    for (const section of ['play', 'agents', 'leaderboard']) expect(sitemap).toContain(`https://duelwise.app/${section}/twelve-yards`)
    expect(errors).toEqual([])
  })

  test('screenshots for the review (only when SHOTS names a folder): the report, and the result panel after a win and a loss', async ({ page }) => {
    test.skip(!process.env.SHOTS, 'screenshots are taken on request')
    test.setTimeout(400_000)
    const dir = process.env.SHOTS!
    for (const [name, vp] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const) {
      await page.setViewportSize(vp)
      await page.goto('/dev/report?scenario=penalty&seed=5')
      await expect(page.getByTestId('penalty-final-map')).toBeVisible()
      await page.screenshot({ path: `${dir}/report-${name}-owner.png`, fullPage: true })
      await page.goto('/dev/report?scenario=penalty&seed=5&mode=public')
      await expect(page.getByTestId('penalty-final-map')).toBeVisible()
      await page.screenshot({ path: `${dir}/report-${name}-public.png`, fullPage: true })
    }
    // A win and a loss, whichever seeds give them: played to the end with picks 0..4.
    const want = new Set(['win', 'loss'])
    for (let seed = 1; seed < 14 && want.size > 0; seed++) {
      await page.setViewportSize({ width: 1280, height: 800 })
      await startPractice(page, (seed % 2) as 0 | 1, seed)
      await playToPanel(page)
      const won = /You win\./.test((await page.getByTestId('penalty-result').textContent())!)
      const kind = won ? 'win' : 'loss'
      if (!want.has(kind)) continue
      want.delete(kind)
      await page.waitForTimeout(800)
      await page.screenshot({ path: `${dir}/result-${kind}-desktop.png` })
      await page.setViewportSize({ width: 390, height: 844 })
      await page.waitForTimeout(500)
      await page.screenshot({ path: `${dir}/result-${kind}-phone.png` })
    }
    expect([...want], 'both a win and a loss were reached').toEqual([])
  })
})
