import { describe, expect, test } from 'bun:test'
import { PRODUCT } from '@duelwise/core/src/product'
import { dashboardNote, loadDashboard, offlineDashboard } from './dashboard-fallback'

const hang = () => new Promise<never>(() => {})

describe('offlineDashboard', () => {
  test('has a card for every game, an empty board and no record', () => {
    const d = offlineDashboard()
    expect(d.cards.map((c) => String(c.game)).sort()).toEqual(Object.keys(PRODUCT.games).sort())
    expect(d.mine).toBeNull()
    expect(d.board).toEqual({ matches: 0, humanWins: 0, aiWins: 0, perGame: [], latest: [] })
    expect(d.records).toEqual([])
    for (const c of d.cards) expect(c.note.length).toBeGreaterThan(5)
  })
})

describe('loadDashboard', () => {
  test('returns the real data when it arrives in time', async () => {
    const real = { ...offlineDashboard(), mine: null }
    const r = await loadDashboard(async () => real, 200)
    expect(r.offline).toBe(false)
    expect(r.dash).toBe(real)
  })
  test('a hang falls back to the empty dashboard after the limit', async () => {
    const t0 = Date.now()
    const r = await loadDashboard(hang, 40)
    expect(Date.now() - t0).toBeLessThan(1000)
    expect(r.offline).toBe(true)
    expect(r.dash.cards.length).toBe(Object.keys(PRODUCT.games).length)
  })
  test('a network error falls back too', async () => {
    const r = await loadDashboard(async () => { throw new TypeError('Failed to fetch') }, 200)
    expect(r.offline).toBe(true)
  })
  test('a fetch that throws at once (before it returns a promise) falls back the same way', async () => {
    const r = await loadDashboard(() => { throw new TypeError('Failed to fetch') }, 200)
    expect(r.offline).toBe(true)
  })
  test('a real server error is not hidden as offline', async () => {
    await expect(loadDashboard(async () => { throw new Error('boom') }, 200, { onLine: true })).rejects.toThrow('boom')
  })
})

describe('a dashboard that answers after the limit on a working link', () => {
  const real = () => ({ ...offlineDashboard(), mine: null, learning: { headline: 'real', body: 'real' } })

  test('is marked slow, not offline, when the browser says it is online, and the late data is handed back', async () => {
    const data = real()
    const r = await loadDashboard(() => new Promise((res) => setTimeout(() => res(data), 60)), 20, { onLine: true })
    expect(r.offline).toBe(true)
    expect(r.slow).toBe(true)
    expect(await r.late).toBe(data)
  })

  test('is plain offline when the browser says it has no connection', async () => {
    const r = await loadDashboard(hang, 20, { onLine: false })
    expect(r.offline).toBe(true)
    expect(r.slow).toBe(false)
  })

  test('a late failure resolves the late promise to null instead of throwing', async () => {
    const r = await loadDashboard(() => new Promise((_, rej) => setTimeout(() => rej(new Error('boom')), 40)), 10, { onLine: true })
    expect(await r.late).toBeNull()
  })

  test('an answer in time has no late promise and no slow mark', async () => {
    const r = await loadDashboard(async () => real(), 200, { onLine: true })
    expect(r.slow).toBe(false)
    expect(r.late).toBeUndefined()
  })

  test('the note says Slow connection when slow, Offline when offline, nothing otherwise', () => {
    expect(dashboardNote({ offline: true, slow: true })).toBe('Slow connection. Practice still works.')
    expect(dashboardNote({ offline: true, slow: false })).toBe("You're offline. Practice games still work.")
    expect(dashboardNote({ offline: false, slow: false })).toBeNull()
  })
})
