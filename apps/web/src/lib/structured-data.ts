import { PRODUCT } from '@duelwise/core/src/product'
import { SITE_ORIGIN } from './site-meta'
import { PAGE_SEO } from './seo-pages'

export type Json = Record<string, unknown>

const CONTEXT = 'https://schema.org'

export function organization(): Json {
  return { '@type': 'Organization', name: PRODUCT.name, url: SITE_ORIGIN }
}

/** WebSite and Organization for the home page. No search action and no ratings: we have none to claim. */
export function homeJsonLd(): Json[] {
  return [
    { '@context': CONTEXT, '@type': 'WebSite', name: PRODUCT.name, url: SITE_ORIGIN, description: PAGE_SEO.home.description, inLanguage: 'en' },
    { '@context': CONTEXT, ...organization(), logo: `${SITE_ORIGIN}/icons/icon-512.png`, sameAs: ['https://github.com/vs-githjk/duelwise'] },
  ]
}

/** A head script entry. The `<` is escaped so no text can close the script tag early. */
export function jsonLdScript(data: Json): { type: string; children: string } {
  return { type: 'application/ld+json', children: JSON.stringify(data).replace(/</g, '\\u003c') }
}
