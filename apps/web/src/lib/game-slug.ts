import { PRODUCT, type GameId } from '@duelwise/core/src/product'

/** The game whose page address ends in this slug. Plain data, so Bun tests and the SEO files can use it (the registry's version needs Vite). */
export function gameBySlug(slug: string): GameId | null {
  for (const [id, cfg] of Object.entries(PRODUCT.games)) if (cfg.slug === slug) return id as GameId
  return null
}
