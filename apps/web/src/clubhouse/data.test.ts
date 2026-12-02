import { expect, test } from 'bun:test'
import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { KIND, SPOT_PORTRAIT, SPOT_WIDE, ROOM_ORDER, beatenPhrase, groupWaiting, helloLine, sayLine } from './data'

test('every game has a plain subtitle from the final copy', () => {
  for (const g of Object.keys(PRODUCT.games) as GameId[]) expect(KIND[g]).toBeTruthy()
  expect(KIND.chess).toBe('Trap the king')
  expect(KIND.holdem).toBe('Play-chip poker')
  expect(KIND.word).toBe('Letter guessing')
  expect(KIND.fighter).toBe('Fighting game')
})

test('Sable counts say once for one, and name the real count otherwise', () => {
  expect(beatenPhrase(1)).toBe('Beaten once in 30 days')
  expect(beatenPhrase(11)).toBe('Beaten 11 times in 30 days')
  expect(beatenPhrase(null)).toBeNull()
  expect(sayLine('champion', 1)).toBe('Beaten once in 30 days. Your turn?')
  expect(sayLine('champion', 11)).toBe('Beaten 11 times in 30 days. Your turn?')
  expect(helloLine('champion', 11)).toBe("I'm Sable, the house champion. Beaten 11 times in 30 days. Can you make it 12?")
  expect(helloLine('champion', 1)).toBe("I'm Sable, the house champion. Beaten once in 30 days. Can you make it 2?")
})

test('the other opponents use the final lines', () => {
  expect(sayLine('easy', null)).toBe('New here. Go easy on me!')
  expect(sayLine('medium', null)).toBe('No rush. Your move.')
  expect(sayLine('hard', null)).toBe("I'm patient. Are you?")
  expect(helloLine('easy', null)).toBe("Hi, I'm Pip! I'm new here and I miss things. Catch one and I'll cheer.")
})

test('no line is one of the words the copy rules ban', () => {
  for (const l of ['easy', 'medium', 'hard', 'champion'] as const) for (const t of [helloLine(l, 3), sayLine(l, 3)]) expect(t).not.toMatch(/punish|kill/i)
})

test('name plates: four spots each, left to right, Marlow Pip Vesper Sable', () => {
  expect(ROOM_ORDER).toEqual(['medium', 'easy', 'hard', 'champion'])
  expect(SPOT_PORTRAIT).toHaveLength(4)
  expect(SPOT_WIDE).toHaveLength(4)
  for (const spots of [SPOT_PORTRAIT, SPOT_WIDE]) for (let i = 1; i < 4; i++) expect(spots[i]![0]).toBeGreaterThan(spots[i - 1]![0])
})

test('tables are grouped by who is waiting, strongest opponent first', () => {
  const g = groupWaiting([
    { game: 'chess', level: 'medium' },
    { game: 'word', level: 'medium' },
    { game: 'penalty', level: 'easy' },
    { game: 'puck', level: 'medium' },
  ])
  expect(g.map((x) => [x.level, x.games])).toEqual([
    ['medium', ['chess', 'word', 'puck']],
    ['easy', ['penalty']],
  ])
})
