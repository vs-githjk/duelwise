import { PRODUCT, gameCountWord } from '@duelwise/core/src/product'

/** The public origin. Link previews need an absolute image address, and crawlers only ever read the live site, so this is a constant, not the request host. */
export const SITE_ORIGIN = 'https://duelwise.app'
export const SHARE_TITLE = `${PRODUCT.name}: Can you beat my agents?`
export const SHARE_DESCRIPTION = `${gameCountWord()} games against four AI opponents, from easy Pip to champion Sable. No account needed.`
const SHARE_IMAGE = `${SITE_ORIGIN}/og/duelwise-og.png?v=5`
const SHARE_ALT = 'Duelwise: Can you beat my agents? The Duelwise mark beside the four AI opponents, Pip, Marlow, Vesper and Sable.'

/** The clean public address of a path: always the site origin, never a query string, hash or trailing slash, so tracking tags and ?ref= all collapse to one page. */
export function canonicalUrl(path: string): string {
  const clean = (path.split(/[?#]/)[0] ?? '').replace(/\/+$/, '')
  return `${SITE_ORIGIN}${clean}`
}

export type HeadMeta = Record<string, string>
export interface HeadLink { rel: string; href: string }

/** Site-wide link-preview tags. A route that sets its own title, description or og:image replaces these by name. */
export const shareMeta = (over?: { title?: string; description?: string; url?: string }): HeadMeta[] => {
  const title = over?.title ?? SHARE_TITLE
  const description = over?.description ?? SHARE_DESCRIPTION
  return [
    { name: 'description', content: description },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    ...(over?.url ? [{ property: 'og:url', content: over.url }] : []),
    { property: 'og:image', content: SHARE_IMAGE },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: SHARE_ALT },
    { property: 'og:site_name', content: PRODUCT.name },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: description },
    { name: 'twitter:image', content: SHARE_IMAGE },
    { name: 'twitter:image:alt', content: SHARE_ALT },
  ]
}

/** The head of an indexable page: title, description, og and twitter in step, plus a self-referencing canonical and og:url. */
export function pageHead(p: { path: string; title: string; description: string }): { meta: HeadMeta[]; links: HeadLink[] } {
  const url = canonicalUrl(p.path)
  return {
    meta: [{ title: p.title } as HeadMeta, ...shareMeta({ title: p.title, description: p.description, url })],
    links: [{ rel: 'canonical', href: url }],
  }
}

/** The head of a private or tool page: kept out of search results, no canonical. */
export function noindexHead(title: string): { meta: HeadMeta[]; links: HeadLink[] } {
  return { meta: [{ title } as HeadMeta, { name: 'robots', content: 'noindex' }], links: [] }
}
