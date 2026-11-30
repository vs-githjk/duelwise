import { expect, test } from 'bun:test'
import { PRODUCT, gameCountWord } from './product'

test('tagline is exact', () => {
  expect(PRODUCT.tagline).toBe('Ten games. Learning from you, starting with Four in a Row. Beat them if you can.')
})

test('tagline count word follows the game count', () => {
  const n = Object.keys(PRODUCT.games).length
  expect(PRODUCT.tagline).toBe(`${gameCountWord()} games. Learning from you, starting with Four in a Row. Beat them if you can.`)
  expect(gameCountWord()).toBe(['Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'][n - 6])
  expect(gameCountWord(6)).toBe('Six')
  expect(gameCountWord(7)).toBe('Seven')
  expect(gameCountWord(9)).toBe('Nine')
  expect(gameCountWord(10)).toBe('Ten')
  expect(() => gameCountWord(5)).toThrow()
  expect(gameCountWord(11)).toBe('Eleven')
  expect(gameCountWord(12)).toBe('Twelve')
  expect(() => gameCountWord(13)).toThrow()
})

test('ten games with display name and slug, no enabled flag', () => {
  const ids = Object.keys(PRODUCT.games).sort()
  expect(ids).toEqual(['arena', 'chess', 'fighter', 'fleet', 'four', 'holdem', 'penalty', 'puck', 'slack', 'word'])
  for (const g of Object.values(PRODUCT.games)) {
    expect(g.displayName.length).toBeGreaterThan(0)
    expect(g.slug).toMatch(/^[a-z0-9-]+$/)
    expect('enabled' in g).toBe(false)
  }
  expect(PRODUCT.games.chess.displayName).toBe('Chess')
  expect(PRODUCT.games.penalty).toMatchObject({ displayName: 'Twelve Yards', slug: 'twelve-yards', kind: 'turn', devices: 'all' })
  expect(PRODUCT.games.puck).toMatchObject({ displayName: 'Glasscut', slug: 'glasscut', kind: 'realtime', devices: 'all' })
  expect(PRODUCT.games.slack).toMatchObject({ displayName: 'Crosscurrent', slug: 'crosscurrent', kind: 'turn', devices: 'all' })
  expect(PRODUCT.games.four.displayName).toBe('Four in a Row')
  expect(PRODUCT.games.holdem.displayName).toBe("Heads-Up Hold'em")
  expect(PRODUCT.games.word.displayName).toBe('Word Duel')
  expect(PRODUCT.games.fleet.displayName).toBe('Stormglass')
  expect(PRODUCT.games.fleet.slug).toBe('stormglass')
  expect(PRODUCT.games.fleet.kind).toBe('turn')
})

test('every game plays on a phone: Tinderbox and Coldstore have touch controls, so none is marked desktop only', () => {
  for (const [id, g] of Object.entries(PRODUCT.games)) expect(g.devices, id).toBe('all')
})

test('name never matches the rejected name', () => {
  expect(PRODUCT.name).not.toMatch(/beat\s*me/i)
  expect(PRODUCT.name).toBe('Duelwise')
})

test('champion delay is locked to 3 within 2..4', () => {
  expect(PRODUCT.championMinDelayFrames).toBe(3)
  expect(PRODUCT.championMinDelayFrames).toBeGreaterThanOrEqual(2)
  expect(PRODUCT.championMinDelayFrames).toBeLessThanOrEqual(4)
})

test('training data basis is legitimate-interest', () => {
  expect(PRODUCT.trainingDataBasis).toBe('legitimate-interest')
})

test('slugs are unique', () => {
  const slugs = Object.values(PRODUCT.games).map((g) => g.slug)
  expect(new Set(slugs).size).toBe(slugs.length)
})
