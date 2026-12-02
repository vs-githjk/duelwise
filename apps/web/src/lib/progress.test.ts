import { beforeEach, expect, test } from 'bun:test'
import { calledFor, takeCall, writeCall } from './progress'

/** A tiny localStorage so progress.ts has a browser to read. */
function install(): void {
  const store = new Map<string, string>()
  const w = {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    dispatchEvent: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }
  ;(globalThis as { window?: unknown }).window = w
}

beforeEach(install)

test('a player who tapped no call has none: takeCall is null and the result sheet has nothing to quote', () => {
  expect(takeCall('word')).toBeNull()
  expect(calledFor('word')).toBeNull()
})

test('a tapped call is used for the match, shown afterwards, and used up for the next one', () => {
  writeCall('word', 'hard')
  expect(takeCall('word')).toBe('hard')
  expect(calledFor('word')).toBe('hard')
  expect(takeCall('word')).toBeNull()
  expect(calledFor('word')).toBeNull()
})

import { nextUp } from './progress'
test('nextUp names the next opponent only for a player who has cleared something', () => {
  const none = { easy: false, medium: false, hard: false, champion: false }
  expect(nextUp(none)).toBeNull()
  expect(nextUp({ ...none, easy: true })).toBe('medium')
  expect(nextUp({ easy: true, medium: true, hard: false, champion: false })).toBe('hard')
  // All four cleared: the card names the opponent the game page opens on, the strongest one not in training.
  expect(nextUp({ easy: true, medium: true, hard: true, champion: true })).toBe('champion')
  expect(nextUp({ easy: true, medium: true, hard: true, champion: true }, (l) => l === 'champion')).toBe('hard')
})

import { allClearedStart } from './progress'
test('once every stop is cleared the picker starts on Sable, or the strongest one not in training; before that it leaves the usual rule alone', () => {
  const all = { easy: true, medium: true, hard: true, champion: true }
  const none = () => false
  expect(allClearedStart(all, none)).toBe('champion')
  expect(allClearedStart(all, (l) => l === 'champion')).toBe('hard')
  expect(allClearedStart({ ...all, champion: false }, none)).toBeNull()
  expect(allClearedStart({ easy: false, medium: false, hard: false, champion: false }, none)).toBeNull()
})

const none = { easy: false, medium: false, hard: false, champion: false }
test('a win cleared a moment ago survives a stale server answer, only in the game it was won in', async () => {
  const { noteCleared, mergeServerPath } = await import('./progress')
  noteCleared('chess', 'easy')
  const local = { ...none, easy: true }
  // chess: just cleared, the server has not heard yet, so the local win stays
  expect(mergeServerPath('chess', none, local, Date.now()).easy).toBe(true)
  // four has the same stale local flag but nothing was cleared there in this page: the server's answer wins
  expect(mergeServerPath('four', none, local, Date.now()).easy).toBe(false)
  // after 60 s the server wins in chess too
  expect(mergeServerPath('chess', none, local, Date.now() + 61_000).easy).toBe(false)
  expect(mergeServerPath('chess', { ...none, medium: true }, local, Date.now())).toEqual({ ...none, easy: true, medium: true })
})
