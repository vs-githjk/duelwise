import { expect, test } from 'bun:test'
import { ruledRows, spareLines } from './board-lines'

const col = (n: number, practice = false) => ({ rows: Array.from({ length: n }), practice })

test('every leaderboard column is ruled to the longest list, at least three lines', () => {
  expect(ruledRows([col(10), col(8), col(4), col(0)])).toBe(10)
  expect(ruledRows([col(0), col(0), col(0), col(0)])).toBe(3)
  expect(ruledRows([col(1), col(2), col(0), col(0)])).toBe(3)
  // A column in training shows no list, so it never sets the height.
  expect(ruledRows([col(2), col(9, true)])).toBe(3)
})

test('spare lines fill a column to the shared height and never go below zero', () => {
  expect(spareLines(10, 8, 0)).toBe(2)
  expect(spareLines(10, 10, 6)).toBe(0)
  expect(spareLines(10, 4, 0)).toBe(6)
  expect(spareLines(3, 0, 0)).toBe(3)
  expect(spareLines(10, 9, 2)).toBe(0)
})
