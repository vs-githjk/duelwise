import { expect, test } from 'bun:test'
import type { OpponentRecord } from '../server/board'
import { makeLossReader } from './sable-losses'

const rows = (wins: number, losses: number): OpponentRecord[] => [
  { level: 'easy', wins: 9, losses: 9, draws: 0 },
  { level: 'champion', wins, losses, draws: 0 },
]

test('Sable: a quiet month clears the cached loss count instead of repeating last month\'s number', async () => {
  let t = 0
  let answer = rows(5, 3)
  const reader = makeLossReader(async () => answer, () => t, 60_000)
  expect(reader.peek()).toBeNull()
  expect(await reader.read()).toBe(3)
  expect(reader.peek()).toBe(3)
  // Inside the fresh minute the answer is reused, whatever the server would say.
  answer = rows(0, 0)
  t = 30_000
  expect(await reader.read()).toBe(3)
  // After it: Sable has no counted match in the window any more, so there is no number to quote.
  t = 61_000
  expect(await reader.read()).toBeNull()
  expect(reader.peek()).toBeNull()
})

test('Sable: a failed read keeps the last known count, and reads that overlap share one request', async () => {
  let t = 0
  let calls = 0
  let fail = false
  const reader = makeLossReader(async () => { calls++; if (fail) throw new Error('offline'); return rows(4, 2) }, () => t, 60_000)
  const [a, b] = await Promise.all([reader.read(), reader.read()])
  expect([a, b]).toEqual([2, 2])
  expect(calls).toBe(1)
  fail = true
  t = 120_000
  expect(await reader.read()).toBe(2)
})

test('Sable: wins with no losses is a real zero, not unknown', async () => {
  const reader = makeLossReader(async () => rows(7, 0), () => 0)
  expect(await reader.read()).toBe(0)
})
