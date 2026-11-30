import { PRODUCT } from '@duelwise/core/src/product'
import type { ReportView } from '../server/report'
import { cardHeadline, cardImageUrl } from './share-card'

/**
 * True only for a report the share image route will really draw: a finished, resigned or abandoned match whose
 * link is on. The route (getCardFacts) answers 404 for the rest, so no page may point a link preview at it.
 * A resigned or abandoned match with a win in it is a logged win that was given up: it has no card.
 */
export function reportShareable(v: ReportView | null | undefined): v is Exclude<ReportView, { status: 'private' }> {
  if (!v || v.status === 'private' || v.status === 'writing' || v.status === 'rejected' || !v.body) return false
  if (v.owner && !v.owner.linkPublic) return false
  if ((v.status === 'resigned' || v.status === 'abandoned') && v.body.outcome === 'win') return false
  return true
}

/** The page head for a report. Anything that is not shareable gets the plain site title and no preview image, with nothing about the match. */
export function reportHeadMeta(page: { view: ReportView; origin: string } | null | undefined): Array<Record<string, string>> {
  const v = page?.view
  if (!page || !reportShareable(v)) return [{ title: PRODUCT.name }, { name: 'robots', content: 'noindex, nofollow' }]
  const title = `${cardHeadline({ game: v.game, level: v.level, outcome: v.body!.outcome })} | ${PRODUCT.name}`
  const image = cardImageUrl(page.origin, v.id)
  return [
    { title },
    { name: 'robots', content: v.mode === 'public' ? 'noindex' : 'noindex, nofollow' },
    { property: 'og:title', content: title },
    { property: 'og:description', content: `${PRODUCT.tagline}` },
    { property: 'og:image', content: image },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:image', content: image },
    { property: 'og:image:alt', content: title },
    { name: 'twitter:image:alt', content: title },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: PRODUCT.tagline },
    { property: 'og:url', content: `${page.origin}/report/${v.id}` },
  ]
}
