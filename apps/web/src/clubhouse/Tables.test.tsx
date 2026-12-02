import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import type { CardData } from '../server/landing-fns'
import { chalkState } from './data'
import { Featured, Table } from './Tables'

const card = (measured: number): CardData => ({ game: 'chess', version: null, measured, promotedAt: null, parent: null, championPublished: false, note: '', learnsFromHumans: false })

test('a game with no page is a plain plate marked In development: no link, no Play', () => {
  const html = renderToStaticMarkup(<Table card={card(2)} level="easy" playable={false} />)
  expect(html).toContain('In development')
  expect(html).not.toContain('<a ')
  const f = renderToStaticMarkup(<Featured card={card(2)} level="easy" chalk={null} playable={false} />)
  expect(f).toContain('In development')
  expect(f).not.toContain('<a ')
  expect(f).not.toContain('club-play')
})

test('a featured game with no measured level shows the In training badge', () => {
  const f = renderToStaticMarkup(<Featured card={card(0)} level="easy" chalk={null} playable={false} />)
  expect(f).toContain('In training')
  expect(renderToStaticMarkup(<Featured card={card(3)} level="easy" chalk={null} playable={false} />)).not.toContain('In training')
})

test('the chalkboard says Offline when offline, Opening week with no matches, and counts once a week has any match (draws included)', () => {
  expect(chalkState({ matches: 0 }, true)).toBe('offline')
  expect(chalkState({ matches: 0 }, false)).toBe('opening')
  expect(chalkState({ matches: 3 }, false)).toBe('counts')
})
