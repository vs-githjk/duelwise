import { expect, test } from 'bun:test'
import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { gameSeo, whyPlay } from './seo-game'
import { PAGE_SEO, seoFor, indexablePaths, NOINDEX_PREFIXES, isNoindexPath } from './seo-copy'

const GAME_IDS = Object.keys(PRODUCT.games) as GameId[]

test('every public page has a title under 61 characters and a description of 120 to 155', () => {
  const all = indexablePaths().map((p) => ({ path: p, ...seoFor(p)! }))
  expect(all.length).toBe(5 + GAME_IDS.length * 3)
  for (const { path, title, description } of all) {
    expect(title.length, `${path} title: ${title}`).toBeLessThanOrEqual(60)
    expect(title.length, path).toBeGreaterThan(15)
    expect(description.length, `${path} description (${description.length}): ${description}`).toBeGreaterThanOrEqual(120)
    expect(description.length, `${path} description (${description.length}): ${description}`).toBeLessThanOrEqual(155)
  }
})

test('titles and descriptions are unique across pages', () => {
  const all = indexablePaths().map((p) => seoFor(p)!)
  expect(new Set(all.map((a) => a.title)).size).toBe(all.length)
  expect(new Set(all.map((a) => a.description)).size).toBe(all.length)
})

test('no em or en dashes in the copy (the repo guard also bans trademark names across the source)', () => {
  const blob = JSON.stringify([PAGE_SEO, GAME_IDS.map((g) => gameSeo(g))])
  expect(blob).not.toContain(String.fromCharCode(0x2014))
  expect(blob).not.toContain(String.fromCharCode(0x2013))
})

test('each game page names the game and its plain descriptor', () => {
  const want: Record<GameId, RegExp> = {
    chess: /chess/i, four: /four in a row/i, holdem: /poker/i, word: /word guess/i, fighter: /fighting game/i,
    arena: /shooter/i, fleet: /sea battle/i, slack: /reversi/i, penalty: /penalty shootout/i, puck: /air hockey/i,
  }
  for (const id of GAME_IDS) {
    const s = gameSeo(id)
    expect(s.title).toContain(PRODUCT.games[id].displayName)
    expect(s.title).toMatch(want[id])
    expect(s.h1).toMatch(want[id])
    expect(seoFor(`/play/${PRODUCT.games[id].slug}`)!.title).toBe(s.title)
  }
})

test('home title uses plain words', () => {
  expect(seoFor('/')!.title).toBe('Duelwise: Free 1v1 Games vs AI, Chess, Poker, Four in a Row')
})

test('private and tool pages are noindex, public ones are not', () => {
  for (const p of ['/signin', '/settings', '/owner', '/report/abc', '/report-card/abc', '/c/chess/easy', '/f/ABCD', '/f', '/friends', '/dev/puck']) expect(isNoindexPath(p), p).toBe(true)
  for (const p of indexablePaths()) expect(isNoindexPath(p), p).toBe(false)
  expect(NOINDEX_PREFIXES.length).toBeGreaterThan(5)
})

test('Tinderbox and Coldstore both play on a phone, so no copy calls them desktop only', () => {
  const blob = JSON.stringify([gameSeo('fighter'), gameSeo('arena')])
  expect(blob).not.toMatch(/desktop only|only on desktop|built for desktop/i)
  for (const id of ['fighter', 'arena'] as const) expect(gameSeo(id).description).toMatch(/phone or desktop/i)
})

test('every game page carries 150 to 300 more words: how each level plays, strategy notes, and why play here', () => {
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length
  for (const id of GAME_IDS) {
    const s = gameSeo(id)
    expect(s.strategy.length, `${id} strategy notes`).toBeGreaterThanOrEqual(2)
    const n = words(s.levels) + s.strategy.reduce((a, t) => a + words(t), 0) + words(whyPlay(id))
    expect(n, `${id} extra words`).toBeGreaterThanOrEqual(150)
    expect(n, `${id} extra words`).toBeLessThanOrEqual(300)
    for (const name of ['Pip', 'Marlow', 'Vesper', 'Sable']) expect(s.levels, `${id} names ${name}`).toContain(name)
    expect(JSON.stringify([s.levels, s.strategy, whyPlay(id)])).not.toMatch(/\u2013|\u2014|desktop only/)
  }
})
