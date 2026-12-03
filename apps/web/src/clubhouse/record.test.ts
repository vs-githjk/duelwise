import { expect, test } from 'bun:test'
import type { Level } from '@duelwise/core/src/product'
import type { MyRecord } from '../server/landing'
import { beatenIn, bestBeat, guestLine, medalCount, medalStates, memberSummary, pathBeaten, recordKind, resultChip } from './record'

const ALL = new Set<Level>(['easy', 'medium', 'hard', 'champion'])

test('medals: won for each beaten opponent, next on the first one left, the rest not yet', () => {
  expect(medalStates([], ALL)).toEqual(['next', 'open', 'open', 'open'])
  expect(medalStates(['easy'], ALL)).toEqual(['won', 'next', 'open', 'open'])
  expect(medalStates(['easy', 'medium', 'hard'], ALL)).toEqual(['won', 'won', 'won', 'next'])
  expect(medalStates(['easy', 'medium', 'hard', 'champion'], ALL)).toEqual(['won', 'won', 'won', 'won'])
  // A gap (Marlow beaten in Practice order, Pip not): the first unbeaten one is next.
  expect(medalStates(['medium'], ALL)).toEqual(['next', 'won', 'open', 'open'])
})

test('medals: a level with no measured strength is hatched (in training), and next skips it', () => {
  expect(medalStates([], new Set())).toEqual(['shut', 'shut', 'shut', 'shut'])
  expect(medalStates(['easy'], new Set<Level>(['easy', 'hard']))).toEqual(['won', 'shut', 'next', 'shut'])
})

test('a guest path becomes the beaten list in level order, and medals are counted across games', () => {
  expect(pathBeaten({ easy: true, medium: false, hard: true, champion: false })).toEqual(['easy', 'hard'])
  expect(medalCount([['easy'], ['easy', 'medium'], []])).toBe(3)
})

test('which record shows: signed in, guest with medals, or a new guest', () => {
  expect(recordKind(true, 0)).toBe('member')
  expect(recordKind(false, 2)).toBe('guest')
  expect(recordKind(false, 0)).toBe('new')
})

test('the guest line under a game: who is next, all four beaten, or in training; a new guest gets no line per row', () => {
  expect(guestLine(['won', 'next', 'open', 'open'], 'guest')).toBe('Next: Marlow')
  expect(guestLine(['next', 'open', 'open', 'open'], 'guest')).toBe('Next: Pip')
  expect(guestLine(['won', 'won', 'won', 'won'], 'guest')).toBe('All four beaten')
  expect(guestLine(['shut', 'shut', 'shut', 'shut'], 'guest')).toBe('In training')
  expect(guestLine(['next', 'open', 'open', 'open'], 'new')).toBe('')
  expect(guestLine(['shut', 'shut', 'shut', 'shut'], 'new')).toBe('In training')
})

const mine = (over: Partial<MyRecord> = {}): MyRecord => ({ ratings: [], recent: [], perGame: [], activity: [], window: null, nextChallenge: null, ...over })
const game = (g: 'four' | 'chess', beaten: Level[], total: number) => ({ game: g, won: beaten.length, total, winRate: 50, streak: 0, best: beaten.at(-1) ?? null, beaten, next: null, lastOutcome: 'human' as const })

test('the best result is the strongest opponent beaten, in the first game that has it', () => {
  expect(bestBeat(mine().perGame)).toBeNull()
  expect(bestBeat([game('chess', ['easy', 'medium'], 12), game('four', ['easy', 'medium', 'hard'], 13)])).toEqual({ game: 'four', level: 'hard' })
  expect(bestBeat([game('four', ['easy'], 3), game('chess', ['easy'], 2)])).toEqual({ game: 'four', level: 'easy' })
})

test('the signed-in summary counts medals and matches and names the best win', () => {
  expect(memberSummary(mine({ perGame: [game('chess', ['easy', 'medium'], 12), game('four', ['easy', 'medium', 'hard'], 13)] }))).toEqual({ medals: 5, matches: 25, best: 'best: beat Vesper at Four in a Row', windowed: null })
  expect(memberSummary(mine({ perGame: [game('four', ['easy'], 1)], window: 200 }))).toEqual({ medals: 1, matches: 1, best: 'best: beat Pip at Four in a Row', windowed: 200 })
  expect(memberSummary(mine())).toEqual({ medals: 0, matches: 0, best: null, windowed: null })
})

test('the chip on a game row: a streak of two or more, else the last result', () => {
  expect(resultChip({ streak: 3, lastOutcome: 'human' })).toEqual({ kind: 's', text: '3 wins in a row' })
  expect(resultChip({ streak: 1, lastOutcome: 'human' })).toEqual({ kind: 'w', text: 'Last: win' })
  expect(resultChip({ streak: 0, lastOutcome: 'ai' })).toEqual({ kind: 'l', text: 'Last: loss' })
  expect(resultChip({ streak: 0, lastOutcome: 'draw' })).toEqual({ kind: 'd', text: 'Last: draw' })
  expect(resultChip({ streak: 0, lastOutcome: null })).toBeNull()
})

test('R3: a beaten level stays a won medal even while its level is in training, so rows and the count agree', () => {
  expect(medalStates(['easy'], new Set<Level>(['hard']))).toEqual(['won', 'shut', 'next', 'shut'])
  expect(medalStates(['easy', 'champion'], new Set<Level>())).toEqual(['won', 'shut', 'shut', 'won'])
})

test('C6 R4: medals are the member\'s server clears and this browser\'s lifetime path together, in level order', () => {
  const g = game('four', ['hard'], 3)
  expect(beatenIn('four', mine({ perGame: [g] }), { four: ['easy'] })).toEqual(['easy', 'hard'])
  expect(beatenIn('chess', mine({ perGame: [g] }), {})).toEqual([])
  expect(beatenIn('chess', null, { chess: ['medium'] })).toEqual(['medium'])
  // An old Pip clear outside the newest 200 matches stays earned when the browser's path (merged from the server) has it.
  expect(medalStates(beatenIn('four', mine({ perGame: [g] }), { four: ['easy', 'medium'] }), ALL)).toEqual(['won', 'won', 'won', 'next'])
})

test('R4: a new account on a browser with medals counts them in the summary', () => {
  expect(memberSummary(mine(), { four: ['easy', 'medium'], chess: ['easy'] }).medals).toBe(3)
  expect(memberSummary(mine({ perGame: [game('four', ['hard'], 3)] }), { four: ['easy'] }).medals).toBe(2)
})

test('the best line uses the same merged levels as the medals: a lifetime Sable clear beats a recent window with only Pip', () => {
  const s = memberSummary(mine({ perGame: [game('four', ['easy'], 3)], window: 200 }), { chess: ['easy', 'medium', 'hard', 'champion'] })
  expect(s.medals).toBe(5)
  expect(s.best).toBe('best: beat Sable at Chess')
})
