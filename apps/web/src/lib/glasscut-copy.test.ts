import { expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Result } from '@duelwise/core/src/types'
import { OpponentContext } from '../personas/context'
import { ResultPanel } from '../components/ResultPanel'
import { PathCard, pathNote } from '../components/PathCard'
import { boardPracticeLine } from './level-info'
import { friendlyBoardLine, unratedRealtimeLine } from './copy'

const won: Result = { winner: 0, score: [1, 0], reason: 'ahead' }
const html = (game: 'puck' | 'fighter') =>
  renderToStaticMarkup(
    createElement(
      OpponentContext.Provider,
      { value: { game, level: 'easy' } },
      createElement(ResultPanel, { result: won, humanSeat: 0, onRematch: () => {}, onPlayLevel: () => {}, onChangeLevel: () => {}, upload: { status: 'counted', matchId: 'm' } }),
    ),
  )
const BAD = /no rated|counts nowhere|do not change a rating|unranked/i

test('Glasscut result panel never says it is unranked', () => {
  expect(html('puck')).not.toMatch(BAD)
  expect(html('puck')).toContain('Sign in to get a rating')
})
test('Tinderbox-style real-time games keep the unrated line', () => {
  expect(html('fighter')).toContain('Real-time matches do not change a rating or appear on a leaderboard yet.')
})
test('the shared unrated line is for non-rated real-time games only', () => {
  expect(unratedRealtimeLine('puck')).toBeNull()
  expect(unratedRealtimeLine('fighter')).toContain('do not change a rating')
})
test('path card and board copy for Glasscut read like any rated game', () => {
  expect(pathNote('puck', false)).not.toMatch(BAD)
  expect(boardPracticeLine('puck', 'Sable')).not.toMatch(/counts nowhere|Practice/)
  expect(typeof PathCard).toBe('function')
})
test('the leaderboard note calls only the unrated real-time boards friendly', () => {
  expect(friendlyBoardLine('puck')).toBe('')
  expect(friendlyBoardLine('fighter')).toContain('treat this board as friendly')
})
