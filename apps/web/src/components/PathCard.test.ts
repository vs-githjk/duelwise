import { describe, expect, test } from 'bun:test'
import { pathNote } from './PathCard'

describe('pathNote', () => {
  test('a rated path says how to unlock the next opponent', () => {
    expect(pathNote('chess', false)).toBe('Clear Pip to unlock Marlow, then Vesper, then Sable.')
  })
  test('a rated path with all four cleared says so, instead of how to unlock Pip', () => {
    expect(pathNote('chess', false, true)).toBe('All four cleared. Play anyone.')
    expect(pathNote('chess', true, true)).toBe('Practice opens every opponent. Only rated wins clear a stop.')
  })
  test('practice opens every opponent, so the card does not promise a lock', () => {
    expect(pathNote('chess', true)).toBe('Practice opens every opponent. Only rated wins clear a stop.')
  })
  test('Glasscut left RATED_NOT_OPEN (Task 4): its card reads like any rated path, never "no rated matches yet"', () => {
    for (const practice of [true, false]) {
      expect(pathNote('puck', practice)).toBe(pathNote('chess', practice))
      expect(pathNote('puck', practice)).not.toMatch(/no rated matches/)
    }
  })
})
