import { describe, expect, test } from 'bun:test'
import { PRODUCT } from '@duelwise/core/src/product'
import { loadDashboard, offlineDashboard } from './dashboard-fallback'

const hang = () => new Promise<never>(() => {})

describe('offlineDashboard', () => {
  test('has a card for every game, an empty board and no record', () => {
    const d = offlineDashboard()
    expect(d.cards.map((c) => String(c.game)).sort()).toEqual(Object.keys(PRODUCT.games).sort())
    expect(d.mine).toBeNull()
    expect(d.board).toEqual({ matches: 0, humanWins: 0, perGame: [], latest: [] })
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
  test('a real server error is not hidden as offline', async () => {
    await expect(loadDashboard(async () => { throw new Error('boom') }, 200, { onLine: true })).rejects.toThrow('boom')
  })
})
