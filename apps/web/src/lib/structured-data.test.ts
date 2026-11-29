import { expect, test } from 'bun:test'
import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { jsonLdScript, homeJsonLd } from './structured-data'
import { breadcrumbJsonLd, videoGameJsonLd } from './structured-data-game'
import { GAME_HEAD as HEAD } from './seo-copy'

const IDS = Object.keys(PRODUCT.games) as GameId[]

test('home carries a WebSite and an Organization that agree on name and address', () => {
  const [site, org] = homeJsonLd()
  expect(site).toMatchObject({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Duelwise', url: 'https://duelwise.app' })
  expect(org).toMatchObject({ '@context': 'https://schema.org', '@type': 'Organization', name: 'Duelwise', url: 'https://duelwise.app' })
  expect(String(org!.logo)).toStartWith('https://duelwise.app/')
  // Only profiles that really are Duelwise's: the public repository for the site.
  expect(org!.sameAs).toEqual(['https://github.com/vs-githjk/duelwise'])
})

test('every game page has a VideoGame with the required shape and no ratings', () => {
  for (const id of IDS) {
    const g = videoGameJsonLd(id)
    const cfg = PRODUCT.games[id]
    expect(g['@type']).toBe('VideoGame')
    expect(g.name).toBe(cfg.displayName)
    expect(g.url).toBe(`https://duelwise.app/play/${cfg.slug}`)
    expect(String(g.alternateName).toLowerCase()).toBe(HEAD[id].descriptor.toLowerCase())
    expect(g.description).toBe(HEAD[id].description)
    expect(g.image).toBe('https://duelwise.app/og/duelwise-og.png')
    expect(g.gamePlatform).toBe('Web browser')
    expect(g.applicationCategory).toBe('Game')
    expect(g.operatingSystem).toBe('Any')
    expect(g.isAccessibleForFree).toBe(true)
    expect(g.offers).toEqual({ '@type': 'Offer', price: '0', priceCurrency: 'USD' })
    expect(g.author).toMatchObject({ '@type': 'Organization', name: 'Duelwise' })
    expect(JSON.stringify(g)).not.toMatch(/aggregateRating|review|ratingValue/i)
  }
})

test('the breadcrumb runs Home, Games, the game, with absolute addresses', () => {
  const b = breadcrumbJsonLd('puck')
  expect(b['@type']).toBe('BreadcrumbList')
  const items = b.itemListElement as Array<{ position: number; name: string; item: string }>
  expect(items.map((i) => i.position)).toEqual([1, 2, 3])
  expect(items.map((i) => i.name)).toEqual(['Duelwise', 'Games', 'Glasscut'])
  expect(items.map((i) => i.item)).toEqual(['https://duelwise.app', 'https://duelwise.app/play', 'https://duelwise.app/play/glasscut'])
})

test('jsonLdScript makes a script tag that parses back and cannot close the page script early', () => {
  const s = jsonLdScript({ '@type': 'Thing', name: '</script><b>x' })
  expect(s.type).toBe('application/ld+json')
  expect(s.children).not.toContain('</script')
  expect(JSON.parse(s.children!)).toEqual({ '@type': 'Thing', name: '</script><b>x' })
})
