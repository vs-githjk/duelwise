import { expect, test } from 'bun:test'
import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { SPOT_PORTRAIT, SPOT_WIDE, ROOM_ORDER, beatenLabel, beatenPhrase, chalkState, helloLine, houseScore } from './data'
import { KIND, floorCols, sayLine, seatOrder } from './floor'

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

test('tables are one list, strongest waiting opponent first, the given order kept inside a level', () => {
  const g = seatOrder([
    { game: 'chess', level: 'medium' },
    { game: 'word', level: 'easy' },
    { game: 'penalty', level: 'champion' },
    { game: 'puck', level: 'medium' },
    { game: 'fleet', level: 'hard' },
  ])
  expect(g.map((x) => x.game)).toEqual(['penalty', 'fleet', 'chess', 'puck', 'word'])
})

test('the floor has balanced rows: never a row of one or two beside full rows', () => {
  expect(floorCols(9, 5)).toBe(5) // 5 + 4
  expect(floorCols(8, 5)).toBe(4) // 4 + 4
  expect(floorCols(7, 5)).toBe(4) // 4 + 3
  expect(floorCols(10, 5)).toBe(5)
  expect(floorCols(11, 5)).toBe(4) // 4 + 4 + 3
  expect(floorCols(9, 3)).toBe(3)
  expect(floorCols(2, 5)).toBe(2)
  expect(floorCols(1, 5)).toBe(1)
  expect(floorCols(0, 5)).toBe(1)
})

test('one house score: agents are the opponents\' wins and humans their losses over the 30 days, the same sum on the landing and on /play', () => {
  const records = [
    { level: 'easy', wins: 200, losses: 70 },
    { level: 'medium', wins: 120, losses: 42 },
    { level: 'hard', wins: 70, losses: 26 },
    { level: 'champion', wins: 39, losses: 11 },
  ] as const
  expect(houseScore(records)).toEqual({ agents: 429, humans: 149, matches: 578 })
  expect(houseScore([])).toEqual({ agents: 0, humans: 0, matches: 0 })
})

test('the chalkboard: Offline wins over everything, Opening week only when online with no counted match, else the counts', () => {
  expect(chalkState(houseScore([]), true)).toBe('offline')
  expect(chalkState(houseScore([{ wins: 3, losses: 1 }]), true)).toBe('offline')
  expect(chalkState(houseScore([]), false)).toBe('opening')
  expect(chalkState(houseScore([{ wins: 0, losses: 0 }]), false)).toBe('opening')
  expect(chalkState(houseScore([{ wins: 0, losses: 1 }]), false)).toBe('counts')
})

test('one wording for an opponent\'s count: beaten N times', () => {
  expect(beatenLabel(70)).toBe('Beaten 70 times')
  expect(beatenLabel(1)).toBe('Beaten once')
  expect(beatenLabel(0)).toBe('Not beaten yet')
  expect(beatenLabel(1234)).toBe('Beaten 1,234 times')
})

test('R5: a window with only draws is not an opening week; the win totals still leave draws out', () => {
  const draws = houseScore([{ wins: 0, losses: 0, draws: 3 }])
  expect(draws).toEqual({ agents: 0, humans: 0, matches: 3 })
  expect(chalkState(draws, false)).toBe('counts')
  expect(chalkState(houseScore([{ wins: 0, losses: 0, draws: 0 }]), false)).toBe('opening')
})

test('C1: a failed read is its own chalk state; offline still wins over it', () => {
  expect(chalkState(houseScore([]), false, true)).toBe('unavailable')
  expect(chalkState(houseScore([{ wins: 3, losses: 1 }]), false, true)).toBe('unavailable')
  expect(chalkState(houseScore([]), true, true)).toBe('offline')
})
