import { expect, mock, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import type { CardData } from '../server/landing-fns'
import { HouseChalk } from './Chalk'
import { BigChalk } from '../routes/index'

// A plain anchor stands in for the router's Link.
mock.module('@tanstack/react-router', () => ({
  useRouterState: () => '/',
  Link: ({ to, params, children, ...rest }: { to: string; params?: Record<string, string>; children: unknown } & Record<string, unknown>) => (
    <a href={params ? to.replace('$game', params.game!) : to} {...(rest as object)}>
      {children as never}
    </a>
  ),
}))
// The bundled registry reads its files with a Vite-only glob; the record test only needs every level measured.
mock.module('./published', () => ({ publishedLevels: () => new Set(['easy', 'medium', 'hard', 'champion']) }))
const { Featured, Table } = await import('./Tables')
const { ClubRecord } = await import('./ClubRecord')
const { ClubhouseHero } = await import('./ClubhouseHero')
const { InfoTable } = await import('./InfoTable')

const card = (measured: number): CardData => ({ game: 'chess', version: null, measured, promotedAt: null, parent: null, championPublished: false, note: '', learnsFromHumans: false })

test('a game with no page is a plain plate marked In development: no link, no Play', () => {
  const html = renderToStaticMarkup(<Table card={card(2)} level="easy" playable={false} />)
  expect(html).toContain('In development')
  expect(html).not.toContain('<a ')
  const f = renderToStaticMarkup(<Featured card={card(2)} level="easy" playable={false} />)
  expect(f).toContain('In development')
  expect(f).not.toContain('<a ')
  expect(f).not.toContain('club-play')
})

test('a featured game with no measured level shows the In training badge', () => {
  const f = renderToStaticMarkup(<Featured card={card(0)} level="easy" playable={false} />)
  expect(f).toContain('In training')
  expect(renderToStaticMarkup(<Featured card={card(3)} level="easy" playable={false} />)).not.toContain('In training')
})

test('every playable table carries a place card naming who is waiting; the landing table has the game line and is not a link', () => {
  const t = renderToStaticMarkup(<Table card={card(2)} level="hard" />)
  expect(t).toContain('club-place')
  expect(t).toContain('Vesper')
  expect(t).toContain('Vesper is waiting')
  const info = renderToStaticMarkup(<InfoTable card={{ ...card(2), note: 'Chess against four levels.', learnsFromHumans: true }} />)
  expect(info).not.toContain('club-place')
  expect(info).not.toContain('<a ')
  expect(info).toContain('Chess against four levels.')
  expect(info).toContain('Learns from you')
})

test('the featured table says Your next challenge only for a signed-in player\'s next game', () => {
  expect(renderToStaticMarkup(<Featured card={card(2)} level="champion" playable={false} next />)).toContain('Your next challenge')
  expect(renderToStaticMarkup(<Featured card={card(2)} level="champion" playable={false} />)).not.toContain('Your next challenge')
})

test('the house chalkboard: one title and one source on every page; Offline and Opening week kept', () => {
  const records = [{ level: 'easy', wins: 200, losses: 70 }, { level: 'champion', wins: 229, losses: 79 }] as const
  const counts = renderToStaticMarkup(<HouseChalk records={records} />)
  expect(counts).toContain('Wins, last 30 days')
  expect(counts).toContain('aria-label="Wins, last 30 days: agents 429, humans 149"')
  expect(counts).not.toContain('week')
  const off = renderToStaticMarkup(<HouseChalk records={records} offline />)
  expect(off).toContain('Offline')
  expect(off).not.toContain('429')
  const none = renderToStaticMarkup(<HouseChalk records={[]} />)
  expect(none).toContain('Opening week')
  // Offline wins over Opening week: a page reloaded from the saved copy with no connection never claims the week is opening.
  expect(renderToStaticMarkup(<HouseChalk records={[]} offline />)).not.toContain('Opening week')
})

test('C1: the house chalk says Scores unavailable for a failed read, Opening week only for a healthy empty window', () => {
  const failed = renderToStaticMarkup(<HouseChalk records={[]} unavailable />)
  expect(failed).toContain('Scores unavailable')
  expect(failed).not.toContain('Opening week')
  const empty = renderToStaticMarkup(<HouseChalk records={[{ wins: 0, losses: 0, draws: 0 }]} />)
  expect(empty).toContain('Opening week')
})

test('R5: a draws-only window shows the counts board, not Opening week', () => {
  const html = renderToStaticMarkup(<HouseChalk records={[{ wins: 0, losses: 0, draws: 2 }]} />)
  expect(html).not.toContain('Opening week')
  expect(html).toContain('No wins counted yet')
})

test('C4: a signed-in player whose record failed to load sees Record unavailable, never a guest board or a Sign in link', () => {
  const html = renderToStaticMarkup(<ClubRecord mine={null} signedIn games={['chess', 'four']} />)
  expect(html).toContain('Record unavailable')
  expect(html).not.toContain('Sign in')
  expect(html).not.toContain('guest')
  const guest = renderToStaticMarkup(<ClubRecord mine={null} games={['chess', 'four']} />)
  expect(guest).toContain('Sign in')
})

test('C9: with a decisive result the plate reads "Beaten once" on two lines and its spoken name has one space', () => {
  const html = renderToStaticMarkup(<ClubhouseHero records={[{ level: 'easy', wins: 4, losses: 1, draws: 0 }, { level: 'champion', wins: 2, losses: 11, draws: 0 }]} />)
  expect(html).toMatch(/data-testid="fighter-record-easy"[^>]*>Beaten\nonce</)
  expect(html).toContain('Beaten once by people in 30 days.')
  expect(html).toMatch(/data-testid="fighter-record-champion"[^>]*>Beaten\n11 times</)
  // The e2e's one-line wording matches either the two-line plate or a one-line name.
  expect('Beaten\nonce').toMatch(/^(No matches yet|Not beaten yet|Beaten\s+once|Beaten\s+[\d,]+\s+times)$/)
})

test('game names are real h3 headings on the landing tables and the picker tables', () => {
  const info = renderToStaticMarkup(<InfoTable card={card(2)} />)
  expect(info).toMatch(/<h3[^>]*>[^<]+<\/h3>/)
  expect(info).not.toContain('role="heading"')
  const table = renderToStaticMarkup(<Table card={card(2)} level="easy" playable />)
  expect(table).toMatch(/<h3[^>]*>[^<]+<\/h3>/)
  const featured = renderToStaticMarkup(<Featured card={card(2)} level="easy" playable />)
  expect(featured).toMatch(/<h3[^>]*>[^<]+<\/h3>/)
  expect(featured).not.toContain('role="heading"')
})

test('a failed score read leaves the plates as plain names: no "No matches yet", no count', () => {
  const html = renderToStaticMarkup(<ClubhouseHero records={[]} scoresOk={false} />)
  expect(html).not.toContain('No matches yet')
  expect(html).toContain('Marlow, ')
  const ok = renderToStaticMarkup(<ClubhouseHero records={[]} />)
  expect(ok).toContain('No matches yet')
})

test('the landing "How the AI learns" closing line comes in as data, so the page ships no registry files', async () => {
  const { HowItLearns } = await import('../components/HowItLearns')
  const html = renderToStaticMarkup(<HowItLearns closing="Closing line from the server." />)
  expect(html).toContain('Closing line from the server.')
})

const visible = (html: string) => html.replace(/aria-label="[^"]*"/g, '')

test('R5: a draws-only window says "No wins counted yet" in visible text on the house chalk, not zeros', () => {
  const html = visible(renderToStaticMarkup(<HouseChalk records={[{ wins: 0, losses: 0, draws: 2 }]} />))
  expect(html).toContain('No wins counted yet')
  expect(html).not.toContain('Agents')
  const decisive = visible(renderToStaticMarkup(<HouseChalk records={[{ wins: 1, losses: 0, draws: 0 }]} />))
  expect(decisive).not.toContain('No wins counted yet')
})

test('R5: a draws-only window says "No wins counted yet" in visible text on the landing chalk', () => {
  const html = visible(renderToStaticMarkup(<BigChalk records={[{ level: 'easy', wins: 0, losses: 0, draws: 3 }]} scoresOk />))
  expect(html).toContain('No wins counted yet')
  const decisive = visible(renderToStaticMarkup(<BigChalk records={[{ level: 'easy', wins: 2, losses: 1, draws: 0 }]} scoresOk />))
  expect(decisive).not.toContain('No wins counted yet')
})
