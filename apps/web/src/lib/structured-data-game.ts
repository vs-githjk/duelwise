import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { SITE_ORIGIN, canonicalUrl } from './site-meta'
import { GAME_HEAD } from './seo-copy'
import { organization, type Json } from './structured-data'

const CONTEXT = 'https://schema.org'

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** A free browser game. No aggregateRating or review: the site has none. */
export function videoGameJsonLd(id: GameId): Json {
  const cfg = PRODUCT.games[id]
  const seo = GAME_HEAD[id]
  return {
    '@context': CONTEXT,
    '@type': 'VideoGame',
    name: cfg.displayName,
    alternateName: capitalise(seo.descriptor),
    description: seo.description,
    url: canonicalUrl(`/play/${cfg.slug}`),
    image: `${SITE_ORIGIN}/og/duelwise-og.png`,
    genre: seo.genre,
    gamePlatform: 'Web browser',
    applicationCategory: 'Game',
    operatingSystem: 'Any',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    author: organization(),
  }
}

export function breadcrumbJsonLd(id: GameId): Json {
  const cfg = PRODUCT.games[id]
  const crumbs = [
    { name: PRODUCT.name, item: SITE_ORIGIN },
    { name: 'Games', item: canonicalUrl('/play') },
    { name: cfg.displayName, item: canonicalUrl(`/play/${cfg.slug}`) },
  ]
  return {
    '@context': CONTEXT,
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.item })),
  }
}
