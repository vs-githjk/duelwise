import { pageHead, type HeadLink, type HeadMeta } from './site-meta'
import { seoFor } from './seo-copy'
import { jsonLdScript } from './structured-data'
import { breadcrumbJsonLd, videoGameJsonLd } from './structured-data-game'
import { gameBySlug } from './game-slug'

export interface SeoHead {
  meta: HeadMeta[]
  links: HeadLink[]
  scripts?: Array<{ type: string; children: string }>
}

/**
 * The head of a per-game page (play, agents or leaderboard). The routes load this file with a dynamic import in beforeLoad,
 * so the ten games' titles, descriptions and structured data stay out of the first script every page downloads.
 */
export function gameHead(section: 'play' | 'agents' | 'leaderboard', slug: string): SeoHead | null {
  const path = `/${section}/${slug}`
  const seo = seoFor(path)
  const id = gameBySlug(slug)
  if (!seo || !id) return null
  const head = pageHead({ path, ...seo })
  return section === 'play' ? { ...head, scripts: [jsonLdScript(videoGameJsonLd(id)), jsonLdScript(breadcrumbJsonLd(id))] } : head
}
