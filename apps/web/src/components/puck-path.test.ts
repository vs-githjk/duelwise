import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { GameId, Level } from '@duelwise/core/src/product'
import { RATED_NOT_OPEN } from '@duelwise/core/src/rated-path'
import { LEVELS } from '../lib/level-info'
import type { PathState } from '../lib/progress'
import { PathCard, pathNote } from './PathCard'

// Glasscut (puck) has the rated Pip to Sable path; Tinderbox (fighter) and Coldstore (arena) are real-time too but keep the path every other game has.
// Nothing here may key on the game's kind: only the game id decides.
const fresh: PathState = { path: { easy: false, medium: false, hard: false, champion: false }, current: 'easy', open: false, loaded: true, hydrated: true }
const render = (game: GameId, practiceMode = false): string => renderToStaticMarkup(createElement(PathCard, { game, state: fresh, practice: new Set<Level>(), practiceMode }))

describe('the path card for real-time games', () => {
  test('no game is left on RATED_NOT_OPEN', () => {
    expect(RATED_NOT_OPEN).toEqual([])
  })

  for (const game of ['puck', 'fighter', 'arena'] as const) {
    test(`${game}: four stops, Marlow locked behind Pip, and the unlock rule, same as a rated game`, () => {
      const html = render(game)
      for (const level of LEVELS) expect(html).toContain(`data-testid="path-stop-${level}"`)
      expect(html).toContain('Locked, beat Pip')
      expect(html).toContain('Clear Pip to unlock Marlow, then Vesper, then Sable.')
      expect(html).not.toContain('no rated matches')
      expect(pathNote(game, false)).toBe(pathNote('chess', false))
    })

    test(`${game}: Practice opens every stop`, () => {
      const html = render(game, true)
      expect(html).not.toContain('Locked, beat')
      expect(html).toContain('Practice opens every opponent. Only rated wins clear a stop.')
    })
  }
})
