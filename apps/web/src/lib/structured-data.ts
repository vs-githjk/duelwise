import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { SITE_ORIGIN, canonicalUrl } from './site-meta'
import { gameSeo, PAGE_SEO } from './seo-copy'

type Json = Record<string, unknown>

const CONTEXT = 'https://schema.org'

function organization(): Json {
  return { '@type': 'Organization', name: PRODUCT.name, url: SITE_ORIGIN }
}

/** WebSite and Organization for the home page. No search action and no ratings: we have none to claim. */
export function homeJsonLd(): Json[] {
  return [
    { '@context': CONTEXT, '@type': 'WebSite', name: PRODUCT.name, url: SITE_ORIGIN, description: PAGE_SEO.home.description, inLanguage: 'en' },
    { '@context': CONTEXT, ...organization(), logo: `${SITE_ORIGIN}/icons/icon-512.png` },
  ]
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** A free browser game. No aggregateRating or review: the site has none. */
export function videoGameJsonLd(id: GameId): Json {
  const cfg = PRODUCT.games[id]
  const seo = gameSeo(id)
  return {
    '@context': CONTEXT,
    '@type': 'VideoGame',
    name: cfg.displayName,
    alternateName: capitalise(seo.descriptor),
    description: seo.description,
    url: canonicalUrl(`/play/${cfg.slug}`),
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

/** A head script entry. The `<` is escaped so no text can close the script tag early. */
export function jsonLdScript(data: Json): { type: string; children: string } {
  return { type: 'application/ld+json', children: JSON.stringify(data).replace(/</g, '\\u003c') }
}
